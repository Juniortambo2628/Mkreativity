<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Extra;
use App\Models\Job;
use App\Models\LicenceVersion;
use App\Models\User;
use App\Notifications\SigningCodeNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** The extras check: each track, place or artwork marked clear, ask or replace, and "clear" needs proof. */
class ExtrasTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    private array $ids = [];

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        Storage::fake('local');
        Storage::fake('public');
        $this->owner = $this->person('owner@example.com');
        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection', 'platforms' => ['Instagram'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $this->h)->assertOk();
        foreach ([
            ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0],
            ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo', 'name'], 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000],
            ['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'email' => 'nia@example.com', 'day_rate' => 30000, 'usage_fee' => 10000],
        ] as $p) {
            $this->ids[$p['name']] = $this->postJson('/api/people', $p, $this->h)->assertCreated()->json('data.id');
        }
    }

    private function person(string $email): User
    {
        $user = User::create(['name' => ucfirst(strtok($email, '@')), 'email' => $email, 'password' => 'secret-password']);
        $user->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => $user->name])->members()->attach($user->id, ['role' => 'owner']);

        return $user;
    }

    private function job(): Job
    {
        return Job::where('slug', $this->h['X-Workspace'])->first();
    }

    private function letter(): UploadedFile
    {
        return UploadedFile::fake()->createWithContent('Beach house permission.pdf', "%PDF-1.4\nExample permission from the owner.\n%%EOF");
    }

    private function house(array $more = []): array
    {
        return array_merge(['kind' => 'place', 'name' => 'A private beach house', 'detail' => 'Diani, in every look', 'chosen_by_person_id' => $this->ids['Coastal Linen'], 'status' => 'ask'], $more);
    }

    public function test_clear_needs_proof_and_records_who_cleared_it(): void
    {
        $added = $this->postJson('/api/extras', $this->house(), $this->h)->assertCreated()
            ->assertJsonPath('data.status', 'ask')->assertJsonPath('data.chosen_by.name', 'Coastal Linen')->assertJsonPath('data.cleared_by', null);
        $id = $added->json('data.id');

        // Clear, but no proof.
        $this->postJson("/api/extras/{$id}", $this->house(['status' => 'clear']), $this->h)->assertUnprocessable()
            ->assertJsonPath('errors.proof.0', 'To mark it clear, attach the proof: the permission or licence, or a link to it.');
        $this->assertSame('ask', Extra::find($id)->status);

        // Clear, with the owner's permission attached.
        $this->travelTo('2027-01-02 09:00');
        $this->post("/api/extras/{$id}", $this->house(['status' => 'clear', 'proof' => $this->letter(), 'proof_note' => 'Signed by the owner']), $this->h + ['Accept' => 'application/json'])->assertOk()
            ->assertJsonPath('data.status', 'clear')->assertJsonPath('data.cleared_by', 'Owner')
            ->assertJsonPath('data.proof.file.name', 'Beach house permission.pdf')
            ->assertJsonPath('data.proof.file.sha256', hash('sha256', "%PDF-1.4\nExample permission from the owner.\n%%EOF"));
        $extra = Extra::find($id);
        $this->assertSame($this->owner->id, $extra->cleared_by);
        $this->assertStringStartsWith('extras/'.$this->job()->id.'/', $extra->proof_path);
        Storage::disk('local')->assertExists($extra->proof_path);
        $this->assertEmpty(Storage::disk('public')->allFiles(), 'Proof never lands on the public disk.');
        $this->assertArrayNotHasKey('proof_path', $this->getJson('/api/extras', $this->h)->json('data.extras.0'));

        // Saving again without changes keeps who cleared it and when.
        $editor = $this->person('editor@example.com');
        $editor->setRoleIn($this->job(), 'editor');
        $this->travelTo('2027-01-03 09:00');
        $this->actingAs($editor, 'sanctum')->postJson("/api/extras/{$id}", $this->house(['status' => 'clear', 'proof_note' => 'Signed by the owner']), $this->h)->assertOk()
            ->assertJsonPath('data.cleared_by', 'Owner');
        $this->assertSame('2027-01-02', Extra::find($id)->cleared_at->toDateString());

        // Owners and editors open the proof; viewers can't.
        $this->get("/api/extras/{$id}/proof", $this->h)->assertOk()->assertDownload('Beach house permission.pdf')->assertHeader('X-Content-Type-Options', 'nosniff');
        $viewer = $this->person('viewer@example.com');
        $viewer->setRoleIn($this->job(), 'viewer');
        $this->actingAs($viewer, 'sanctum')->getJson("/api/extras/{$id}/proof", $this->h)->assertForbidden();
        $this->getJson('/api/extras', $this->h)->assertOk()->assertJsonPath('data.can_edit', false)->assertJsonPath('data.counts.clear', 1);
        $this->postJson('/api/extras', $this->house(), $this->h)->assertForbidden();

        // A different place isn't cleared by the old one's proof.
        $this->actingAs($this->owner, 'sanctum')->postJson("/api/extras/{$id}", $this->house(['name' => 'A hotel terrace', 'status' => 'clear']), $this->h)->assertUnprocessable();
        $this->postJson("/api/extras/{$id}", $this->house(['name' => 'A hotel terrace', 'status' => 'ask']), $this->h)->assertOk()
            ->assertJsonPath('data.proof', null)->assertJsonPath('data.cleared_at', null);
    }

    public function test_proof_is_a_pdf_photo_or_https_link_and_other_jobs_stay_apart(): void
    {
        $id = $this->postJson('/api/extras', ['kind' => 'music', 'name' => 'Pwani Breeze', 'status' => 'ask'], $this->h)->assertCreated()->json('data.id');
        $json = $this->h + ['Accept' => 'application/json'];
        $this->post("/api/extras/{$id}", ['kind' => 'music', 'name' => 'Pwani Breeze', 'status' => 'clear', 'proof' => UploadedFile::fake()->createWithContent('x.svg', '<svg onload="alert(1)"/>')], $json)
            ->assertUnprocessable()->assertJsonPath('errors.proof.0', 'Attach the proof as a PDF or a photo (JPG, PNG or WebP).');
        $this->post("/api/extras/{$id}", ['kind' => 'music', 'name' => 'Pwani Breeze', 'status' => 'clear', 'proof' => UploadedFile::fake()->create('big.pdf', 11000, 'application/pdf')], $json)
            ->assertUnprocessable()->assertJsonPath('errors.proof.0', 'The proof can be up to 10 MB.');
        $this->postJson("/api/extras/{$id}", ['kind' => 'music', 'name' => 'Pwani Breeze', 'status' => 'clear', 'proof_link' => 'http://example.com/licence'], $this->h)
            ->assertUnprocessable()->assertJsonPath('errors.proof_link.0', 'Write the link in full, starting https://');
        $this->postJson("/api/extras/{$id}", ['kind' => 'music', 'name' => 'Pwani Breeze', 'status' => 'clear', 'proof_link' => 'https://example.com/commercial-music/pwani-breeze'], $this->h)
            ->assertOk()->assertJsonPath('data.status', 'clear')->assertJsonPath('data.proof.file', null);
        $this->postJson('/api/extras', ['kind' => 'sculpture', 'name' => 'x', 'status' => 'ask'], $this->h)->assertUnprocessable()->assertJsonPath('errors.kind.0', 'Choose music, a place or artwork.');

        // Marking it to replace takes the clearance back.
        $this->postJson("/api/extras/{$id}", ['kind' => 'music', 'name' => 'Pwani Breeze', 'status' => 'replace'], $this->h)->assertOk()->assertJsonPath('data.cleared_by', null);

        // Someone on another job can't see or touch it, or choose people from here.
        $other = $this->person('other@example.com');
        $slug = $this->actingAs($other, 'sanctum')->postJson('/api/jobs', ['name' => 'Savanna Sneakers'])->json('data.slug');
        $this->getJson('/api/extras', ['X-Workspace' => $slug])->assertOk()->assertJsonCount(0, 'data.extras');
        $this->postJson("/api/extras/{$id}", ['kind' => 'music', 'name' => 'Mine now', 'status' => 'ask'], ['X-Workspace' => $slug])->assertNotFound();
        $this->postJson('/api/extras', ['kind' => 'music', 'name' => 'x', 'status' => 'ask', 'chosen_by_person_id' => $this->ids['Achieng O.']], ['X-Workspace' => $slug])
            ->assertUnprocessable()->assertJsonPath('errors.chosen_by_person_id.0', 'Choose someone on this job.');
        $this->getJson("/api/extras/{$id}/proof", ['X-Workspace' => $slug])->assertNotFound();
    }

    public function test_the_licence_waits_for_the_extras_and_records_them(): void
    {
        // A job with no extras signs as before, and its version has no extras in it.
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->assertArrayNotHasKey('extras', LicenceVersion::withoutGlobalScopes()->first()->terms);

        $song = $this->postJson('/api/extras', ['kind' => 'music', 'name' => 'Pwani Breeze', 'chosen_by_person_id' => $this->ids['Nia W.'], 'status' => 'ask'], $this->h)->json('data.id');
        $this->postJson('/api/extras', $this->house(['status' => 'replace']), $this->h)->assertCreated();
        $this->postJson('/api/licence', [], $this->h)->assertUnprocessable()
            ->assertJsonPath('message', 'Clear the extras first: 1 to ask about and 1 to replace. Every track, place and artwork needs its proof before anyone signs.');
        $this->getJson('/api/licence', $this->h)->assertJsonPath('data.current.out_of_date', true)->assertJsonPath('data.extras_open', 2)
            ->assertJsonPath('data.waiting_on', 'Clear the extras first: 1 to ask about and 1 to replace. Every track, place and artwork needs its proof before anyone signs.');

        // The house is replaced by another place; both are cleared.
        Extra::where('status', 'replace')->first()->delete();
        $this->travelTo('2027-01-02 09:00');
        $this->post('/api/extras', $this->house(['status' => 'clear', 'proof' => $this->letter()]), $this->h + ['Accept' => 'application/json'])->assertCreated();
        $this->postJson("/api/extras/{$song}", ['kind' => 'music', 'name' => 'Pwani Breeze', 'chosen_by_person_id' => $this->ids['Nia W.'], 'status' => 'clear', 'proof_link' => 'https://example.com/licence/pwani'], $this->h)->assertOk();
        $this->postJson('/api/licence', [], $this->h)->assertCreated()->assertJsonPath('data.number', 2);

        $terms = LicenceVersion::withoutGlobalScopes()->where('number', 2)->first()->terms;
        $this->assertSame(['Pwani Breeze', 'A private beach house'], array_column($terms['extras'], 'name'));
        $this->assertSame('Nia W.', $terms['extras'][0]['chosen_by']['name']);
        $this->assertSame('Owner', $terms['extras'][1]['cleared_by']);
        $this->assertSame(hash('sha256', "%PDF-1.4\nExample permission from the owner.\n%%EOF"), $terms['extras'][1]['proof']['sha256']);

        // A model sees the extras, who chose each when that's the brand, and only the part of anyone else.
        $this->app['auth']->forgetGuards();
        $token = $this->actingAs($this->owner, 'sanctum')->getJson('/api/job-link', $this->h)->json('data.token');
        $this->app['auth']->forgetGuards();
        $this->postJson("/api/link/{$token}/sign/code", ['email' => 'achieng@example.com'])->assertOk();
        $code = null;
        Notification::assertSentOnDemand(SigningCodeNotification::class, function ($n, $c, AnonymousNotifiable $to) use (&$code) {
            $code = $to->routes['mail'] === 'achieng@example.com' ? $n->code : $code;

            return true;
        });
        $open = $this->postJson("/api/link/{$token}/sign/open", ['email' => 'achieng@example.com', 'code' => $code])->assertOk();
        $extras = $open->json('data.document.extras');
        $this->assertSame(['name' => null, 'part' => 'crew'], $extras[0]['chosen_by']);
        $this->assertSame(['name' => 'Coastal Linen', 'part' => 'brand'], $extras[1]['chosen_by']);
        foreach (['Nia W.', 'Owner', 'example.com/licence', 'Beach house permission'] as $private) {
            $this->assertStringNotContainsString($private, $open->getContent());
        }

        // The job's link shows the extras and how they stand, nothing more.
        $link = $this->getJson("/api/link/{$token}")->assertOk();
        $this->assertSame([['kind' => 'music', 'name' => 'Pwani Breeze', 'status' => 'clear'], ['kind' => 'place', 'name' => 'A private beach house', 'status' => 'clear']], $link->json('data.extras'));
    }
}
