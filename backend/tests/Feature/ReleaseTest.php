<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\Signature;
use App\Models\User;
use App\Notifications\SigningCodeNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * The release fields: the purpose (in the brief), what is recorded of each
 * person, and AI copies: asked for only when the brief says so, and then
 * each signer's own answer, no unless they tick yes. A version freezes the
 * release, and each signer reads their own.
 */
class ReleaseTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    private string $token;

    private array $ids = [];

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $this->owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
        $this->token = $this->getJson('/api/job-link', $this->h)->json('data.token');

        $this->putJson('/api/brief', ['platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $this->h)->assertOk();
        foreach ([
            ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0],
            ['name' => 'Achieng O.', 'part' => 'model', 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000],
            ['name' => 'Juma M.', 'part' => 'creator', 'email' => 'juma@example.com', 'day_rate' => 20000, 'usage_fee' => 10000],
            ['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'email' => 'nia@example.com', 'day_rate' => 30000, 'usage_fee' => 7000],
        ] as $p) {
            $this->ids[$p['name']] = $this->postJson('/api/people', $p, $this->h)->assertCreated()->json('data.id');
        }
    }

    private function update(string $name, array $release): void
    {
        $p = JobPerson::withoutGlobalScopes()->find($this->ids[$name]);
        $this->putJson("/api/people/{$p->id}", ['name' => $p->name, 'part' => $p->part, 'email' => $p->email, 'day_rate' => $p->day_rate, 'usage_fee' => $p->usage_fee] + $release, $this->h)->assertOk();
    }

    public function test_a_version_waits_for_the_purpose_and_what_is_recorded_of_each_person_who_appears(): void
    {
        $this->postJson('/api/licence', [], $this->h)->assertUnprocessable()
            ->assertJsonPath('message', 'Say what the work is for first, in the brief. Each release names its purpose.');
        $this->brief();

        // The model and the creator appear in the work; the brand and the crew don't have to.
        $this->postJson('/api/licence', [], $this->h)->assertUnprocessable()
            ->assertJsonPath('message', 'Say what is recorded of Achieng O. and Juma M. first: photos, video, voice or their name. Each release names it.');
        $this->update('Achieng O.', ['media' => ['name', 'photo']]);
        $this->postJson('/api/licence', [], $this->h)->assertUnprocessable()
            ->assertJsonPath('message', 'Say what is recorded of Juma M. first: photos, video, voice or their name. Each release names it.');

        // Only the four kinds, each once.
        $this->putJson("/api/people/{$this->ids['Juma M.']}", ['name' => 'Juma M.', 'part' => 'creator', 'day_rate' => 1, 'usage_fee' => 1, 'media' => ['fingerprints']], $this->h)->assertUnprocessable()->assertJsonValidationErrors('media.0');
        $this->putJson("/api/people/{$this->ids['Juma M.']}", ['name' => 'Juma M.', 'part' => 'creator', 'day_rate' => 1, 'usage_fee' => 1, 'media' => ['voice', 'voice']], $this->h)->assertUnprocessable();
        $this->update('Juma M.', ['media' => ['voice', 'video']]);

        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $terms = LicenceVersion::withoutGlobalScopes()->first()->terms;
        $this->assertSame('Example: adverts for the summer collection', $terms['work']['purpose']);
        // AI copies aren't asked for unless the brief says so.
        $this->assertFalse($terms['work']['ai_copies_asked']);
        $people = collect($terms['people'])->keyBy('name');
        // In the same order whatever order they were chosen in.
        $this->assertSame(['photo', 'name'], $people['Achieng O.']['media']);
        $this->assertSame(['video', 'voice'], $people['Juma M.']['media']);
        $this->assertSame([], $people['Nia W.']['media']);
        $this->assertArrayNotHasKey('ai_copies', $people['Achieng O.']);

        // A changed release is a changed plan: a new version.
        $this->brief(['ai_copies_asked' => true]);
        $this->getJson('/api/licence', $this->h)->assertJsonPath('data.current.out_of_date', true);
    }

    public function test_each_signer_answers_on_ai_copies_and_no_unless_they_tick_yes(): void
    {
        $this->brief(['ai_copies_asked' => true]);
        $this->update('Achieng O.', ['media' => ['photo', 'name']]);
        $this->update('Juma M.', ['media' => ['video', 'voice']]);
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();

        $link = $this->getJson("/api/link/{$this->token}")->assertOk()
            ->assertJsonPath('data.brief.purpose', 'Example: adverts for the summer collection');
        $this->assertStringNotContainsString('media', $link->getContent());

        // Achieng signs without ticking: no.
        $open = $this->open('achieng@example.com');
        $doc = $open['document'];
        $this->assertSame('Example: adverts for the summer collection', $doc['work']['purpose']);
        $this->assertTrue($doc['work']['ai_copies_asked']);
        $this->assertSame(['photo', 'name'], $doc['you']['media']);
        $this->assertStringNotContainsString('voice', json_encode($doc));
        $this->sign($open)->assertJsonPath('data.ai_copies', false);

        // Juma ticks yes.
        $this->sign($this->open('juma@example.com'), ['ai_copies' => true])->assertJsonPath('data.ai_copies', true);

        // Nia has nothing recorded, so she isn't asked: her answer stays empty even if one is sent.
        $this->sign($this->open('nia@example.com'), ['ai_copies' => true])->assertJsonPath('data.ai_copies', null);

        $this->assertSame(
            ['Achieng O.' => false, 'Juma M.' => true, 'Nia W.' => null],
            Signature::withoutGlobalScopes()->orderBy('id')->pluck('ai_copies', 'name')->all(),
        );
        // Opening again (a new code, a few minutes on) shows their own answer; the owners see each answer by the signature.
        $this->travel(2)->minutes();
        $this->assertTrue($this->open('juma@example.com')['ai_copies']);
        $people = collect($this->actingAs($this->owner, 'sanctum')->getJson('/api/licence', $this->h)->json('data.people'))->keyBy('name');
        $this->assertTrue($people['Juma M.']['signature']['ai_copies']);
        $this->assertFalse($people['Achieng O.']['signature']['ai_copies']);
    }

    public function test_when_ai_copies_are_not_asked_nobody_can_say_yes(): void
    {
        $this->brief();
        $this->update('Achieng O.', ['media' => ['photo']]);
        $this->update('Juma M.', ['media' => ['video']]);
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();

        $this->sign($this->open('achieng@example.com'), ['ai_copies' => true])->assertJsonPath('data.ai_copies', null);
        $this->assertNull(Signature::withoutGlobalScopes()->first()->ai_copies);
    }

    private function brief(array $more = []): void
    {
        $this->actingAs($this->owner, 'sanctum')->putJson('/api/brief', array_merge(['purpose' => 'Example: adverts for the summer collection', 'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $more), $this->h)->assertOk();
    }

    private function sign(array $open, array $more = []): TestResponse
    {
        return $this->postJson("/api/link/{$this->token}/sign", array_merge(['ticket' => $open['ticket'], 'document_sha256' => $open['document_sha256'], 'agree' => true], $more))->assertCreated();
    }

    /** Open the signing page as $email, with the code the email would carry. */
    private function open(string $email): array
    {
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => $email])->assertOk();
        $code = null;
        Notification::assertSentOnDemand(SigningCodeNotification::class, function ($n, $channels, AnonymousNotifiable $to) use ($email, &$code) {
            if ($to->routes['mail'] === $email) {
                // The latest code for this address.
                $code = $n->code;
            }

            return true;
        });

        return $this->postJson("/api/link/{$this->token}/sign/open", ['email' => $email, 'code' => $code])->assertOk()->json('data');
    }
}
