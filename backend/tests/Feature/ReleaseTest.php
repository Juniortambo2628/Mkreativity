<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\User;
use App\Notifications\SigningCodeNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * The release fields: the purpose (in the brief), what is recorded of each
 * person, and AI copies, off unless the owner records a yes. A version
 * freezes them, and each signer reads their own.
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
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection', 'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $this->h)->assertOk();

        // The model and the creator appear in the work; the brand and the crew don't have to.
        $this->postJson('/api/licence', [], $this->h)->assertUnprocessable()
            ->assertJsonPath('message', 'Say what is recorded of Achieng O. and Juma M. first: photos, video, voice or their name. Each release names it.');
        $this->update('Achieng O.', ['media' => ['name', 'photo']]);
        $this->postJson('/api/licence', [], $this->h)->assertUnprocessable()
            ->assertJsonPath('message', 'Say what is recorded of Juma M. first: photos, video, voice or their name. Each release names it.');

        // Only the four kinds, each once.
        $this->update('Juma M.', []);
        $this->putJson("/api/people/{$this->ids['Juma M.']}", ['name' => 'Juma M.', 'part' => 'creator', 'day_rate' => 1, 'usage_fee' => 1, 'media' => ['fingerprints']], $this->h)->assertUnprocessable()->assertJsonValidationErrors('media.0');
        $this->putJson("/api/people/{$this->ids['Juma M.']}", ['name' => 'Juma M.', 'part' => 'creator', 'day_rate' => 1, 'usage_fee' => 1, 'media' => ['voice', 'voice']], $this->h)->assertUnprocessable();
        $this->update('Juma M.', ['media' => ['voice', 'video'], 'ai_copies' => true]);

        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $terms = LicenceVersion::withoutGlobalScopes()->first()->terms;
        $this->assertSame('Example: adverts for the summer collection', $terms['work']['purpose']);
        $people = collect($terms['people'])->keyBy('name');
        // In the same order whatever order they were chosen in, and AI copies off unless said.
        $this->assertSame(['photo', 'name'], $people['Achieng O.']['media']);
        $this->assertFalse($people['Achieng O.']['ai_copies']);
        $this->assertSame(['video', 'voice'], $people['Juma M.']['media']);
        $this->assertTrue($people['Juma M.']['ai_copies']);
        $this->assertSame([], $people['Nia W.']['media']);
        $this->assertFalse($people['Nia W.']['ai_copies']);

        // A changed release is a changed plan: a new version.
        $this->update('Achieng O.', ['media' => ['photo', 'name'], 'ai_copies' => true]);
        $this->getJson('/api/licence', $this->h)->assertJsonPath('data.current.out_of_date', true);
    }

    public function test_each_signer_reads_their_own_release_and_the_link_shows_the_purpose_only(): void
    {
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection', 'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $this->h)->assertOk();
        $this->update('Achieng O.', ['media' => ['photo', 'name']]);
        $this->update('Juma M.', ['media' => ['video', 'voice'], 'ai_copies' => true]);
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->app['auth']->forgetGuards();

        $link = $this->getJson("/api/link/{$this->token}")->assertOk()
            ->assertJsonPath('data.brief.purpose', 'Example: adverts for the summer collection');
        $this->assertStringNotContainsString('media', $link->getContent());
        $this->assertStringNotContainsString('ai_copies', $link->getContent());

        $doc = $this->open('achieng@example.com');
        $this->assertSame('Example: adverts for the summer collection', $doc['work']['purpose']);
        $this->assertSame(['photo', 'name'], $doc['you']['media']);
        $this->assertFalse($doc['you']['ai_copies']);
        // Juma's yes to AI copies is his own: nobody else is shown it.
        $this->assertStringNotContainsString('voice', json_encode($doc));
        $this->assertStringNotContainsString('true', json_encode($doc['you']));

        $this->assertTrue($this->open('juma@example.com')['you']['ai_copies']);
    }

    /** Open the signing page as $email, with the code the email would carry. */
    private function open(string $email): array
    {
        $this->postJson("/api/link/{$this->token}/sign/code", ['email' => $email])->assertOk();
        $code = null;
        Notification::assertSentOnDemand(SigningCodeNotification::class, function ($n, $channels, AnonymousNotifiable $to) use ($email, &$code) {
            if ($to->routes['mail'] === $email) {
                $code = $n->code;
            }

            return true;
        });

        return $this->postJson("/api/link/{$this->token}/sign/open", ['email' => $email, 'code' => $code])->assertOk()->json('data.document');
    }
}
