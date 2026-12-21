<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\LicenceVersion;
use App\Models\Signature;
use App\Models\User;
use App\Notifications\SigningReminderNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Reminding everyone still to sign (POST /licence/remind). */
class SigningRemindersTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $this->owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->h = ['X-Workspace' => $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug')];
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03',
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30'], $this->h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Nia W.', 'part' => 'crew', 'day_rate' => 30000, 'usage_fee' => 7000], $this->h)->assertCreated();
    }

    private function signBrand(): void
    {
        $v = LicenceVersion::withoutGlobalScopes()->latest('id')->first();
        $p = $v->terms['people'][0];
        Signature::withoutGlobalScopes()->forceCreate(['job_id' => $v->job_id, 'licence_version_id' => $v->id, 'job_person_id' => $p['ref'],
            'name' => $p['name'], 'part' => $p['part'], 'email' => 'brand@example.com', 'document' => '{}', 'document_sha256' => str_repeat('a', 64),
            'method' => 'email-code', 'verified_at' => now(), 'signed_at' => now()]);
    }

    public function test_it_emails_the_link_to_those_still_to_sign_once_a_day(): void
    {
        $this->postJson('/api/licence/remind', [], $this->h)->assertStatus(422)->assertJsonPath('message', 'There’s nothing to sign yet. Make version 1 first.');
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->signBrand();

        $this->postJson('/api/licence/remind', [], $this->h)->assertOk()
            ->assertJsonPath('data', ['sent' => 1, 'later' => 0, 'no_email' => 1])
            ->assertJsonPath('message', 'Reminded 1 person. 1 has no email: add one on People and fees.');
        $token = Job::where('slug', $this->h['X-Workspace'])->first()->linkToken();
        Notification::assertSentOnDemandTimes(SigningReminderNotification::class, 1);
        Notification::assertSentOnDemand(SigningReminderNotification::class, fn ($n, $c, AnonymousNotifiable $to) => $to->routes['mail'] === 'achieng@example.com'
            && $n->version === 1 && str_ends_with($n->link, "/j/{$token}/sign"));

        $people = collect($this->getJson('/api/licence', $this->h)->json('data.people'))->keyBy('name');
        $this->assertNotNull($people['Achieng O.']['reminded_at']);
        $this->assertNull($people['Coastal Linen']['reminded_at']);

        // Again the same day: left for now.
        $this->postJson('/api/licence/remind', [], $this->h)->assertOk()->assertJsonPath('data.later', 1)
            ->assertJsonPath('message', 'Nobody to remind just now. 1 was reminded in the last day, so they’re left for now. 1 has no email: add one on People and fees.');
        Notification::assertSentOnDemandTimes(SigningReminderNotification::class, 1);

        $this->travel(25)->hours();
        $this->postJson('/api/licence/remind', [], $this->h)->assertOk()->assertJsonPath('data.sent', 1);
        Notification::assertSentOnDemandTimes(SigningReminderNotification::class, 2);
    }

    public function test_viewers_cant_and_a_fully_signed_version_needs_none(): void
    {
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $viewer = User::create(['name' => 'Viewer', 'email' => 'viewer@example.com', 'password' => 'secret-password']);
        $viewer->setRoleIn(Job::where('slug', $this->h['X-Workspace'])->first(), 'viewer');
        $this->actingAs($viewer, 'sanctum')->postJson('/api/licence/remind', [], $this->h)->assertForbidden();

        $v = LicenceVersion::withoutGlobalScopes()->latest('id')->first();
        foreach ($v->terms['people'] as $p) {
            Signature::withoutGlobalScopes()->forceCreate(['job_id' => $v->job_id, 'licence_version_id' => $v->id, 'job_person_id' => $p['ref'],
                'name' => $p['name'], 'part' => $p['part'], 'email' => 'x@example.com', 'document' => '{}', 'document_sha256' => str_repeat('a', 64),
                'method' => 'email-code', 'verified_at' => now(), 'signed_at' => now()]);
        }
        $this->actingAs($this->owner, 'sanctum')->postJson('/api/licence/remind', [], $this->h)->assertStatus(422)
            ->assertJsonPath('message', 'Everyone has signed version 1.');
        Notification::assertNothingSent();
    }
}
