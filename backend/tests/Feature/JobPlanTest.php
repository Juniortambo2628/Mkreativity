<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A job's plan: brief and usage, call sheet, people and fees, and its shareable link. */
class JobPlanTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->person('owner@example.com');
        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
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

    private function plan(): void
    {
        $this->putJson('/api/brief', [
            'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03', 'location' => 'Diani', 'brief' => 'The summer lookbook.',
            'platforms' => ['Instagram', 'TikTok', 'Website'], 'countries' => ['Kenya'],
            'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30', 'paid_promotion' => true, 'exclusive' => false,
        ], $this->h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'email' => 'achieng@example.com', 'phone' => '0712 345 678', 'day_rate' => 15000, 'usage_fee' => 10000], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'day_rate' => 30000, 'usage_fee' => 10000], $this->h)->assertCreated();
        $this->postJson('/api/call-sheet', ['starts_at' => '2027-01-03 09:00', 'ends_at' => '2027-01-03 10:00', 'title' => 'Look 2: linen shirts', 'location' => 'Beach terrace'], $this->h)->assertCreated();
        $this->postJson('/api/call-sheet', ['starts_at' => '2027-01-03 07:30', 'title' => 'Hair and make-up', 'location' => 'Villa 2'], $this->h)->assertCreated();
    }

    public function test_the_owner_plans_a_job_and_every_change_is_kept(): void
    {
        $this->plan();

        $this->getJson('/api/brief', $this->h)->assertOk()
            ->assertJsonPath('data.usage_ends_on', '2027-06-30')
            ->assertJsonPath('data.platforms', ['Instagram', 'TikTok', 'Website'])
            ->assertJsonPath('data.paid_promotion', true);
        $this->getJson('/api/people', $this->h)->assertOk()
            ->assertJsonPath('data.0.name', 'Achieng O.')
            ->assertJsonPath('data.0.day_rate', 15000)
            ->assertJsonPath('data.0.usage_fee', 10000)
            ->assertJsonPath('data.0.total_fee', 25000);
        $this->getJson('/api/call-sheet', $this->h)->assertOk()
            ->assertJsonPath('data.0.title', 'Hair and make-up')
            ->assertJsonPath('data.0.starts_at', '2027-01-03T07:30');

        $modules = collect($this->getJson('/api/revisions', $this->h)->json('data.data'))->pluck('module')->unique()->sort()->values()->all();
        $this->assertSame(['brief', 'call-sheet', 'people'], $modules);
    }

    public function test_it_says_plainly_what_is_wrong(): void
    {
        $this->putJson('/api/brief', ['usage_starts_on' => '2027-06-30', 'usage_ends_on' => '2027-01-01'], $this->h)
            ->assertUnprocessable()->assertJsonPath('errors.usage_ends_on.0', 'The usage has to end on or after the day it starts.');
        $this->postJson('/api/people', ['name' => 'X', 'part' => 'boss', 'day_rate' => 1, 'usage_fee' => 1], $this->h)
            ->assertUnprocessable()->assertJsonValidationErrors('part');
        $this->postJson('/api/people', ['name' => 'X', 'part' => 'model', 'phone' => 'call me', 'day_rate' => -5, 'usage_fee' => 1], $this->h)
            ->assertUnprocessable()->assertJsonValidationErrors(['phone', 'day_rate']);
        $this->postJson('/api/call-sheet', ['starts_at' => '2027-01-03 10:00', 'ends_at' => '2027-01-03 09:00', 'title' => 'Late'], $this->h)
            ->assertUnprocessable()->assertJsonPath('errors.ends_at.0', 'It has to end after it starts.');
    }

    public function test_viewers_only_read_and_other_jobs_stay_apart(): void
    {
        $this->plan();
        $viewer = $this->person('viewer@example.com');
        $viewer->setRoleIn($this->job(), 'viewer');
        $this->actingAs($viewer, 'sanctum')->getJson('/api/people', $this->h)->assertOk()->assertJsonCount(2, 'data');
        $this->putJson('/api/brief', ['kind' => 'Mine now'], $this->h)->assertForbidden();
        $this->postJson('/api/people', ['name' => 'Me', 'part' => 'model', 'day_rate' => 1, 'usage_fee' => 1], $this->h)->assertForbidden();

        $stranger = $this->person('stranger@example.com');
        $this->actingAs($stranger, 'sanctum')->getJson('/api/people', $this->h)->assertForbidden();

        // Someone else's job can't reach this job's people by id.
        $other = $this->postJson('/api/jobs', ['name' => 'Another job'])->json('data.slug');
        $id = $this->job()->people()->first()->id;
        $this->putJson("/api/people/{$id}", ['name' => 'Taken', 'part' => 'model', 'day_rate' => 1, 'usage_fee' => 1], ['X-Workspace' => $other])->assertNotFound();
        $this->getJson('/api/people', ['X-Workspace' => $other])->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_the_link_shows_the_plan_but_no_names_contacts_or_fees(): void
    {
        $this->plan();
        $token = $this->getJson('/api/job-link', $this->h)->assertOk()->json('data.token');
        $this->assertSame(40, strlen($token));
        $this->assertSame($token, $this->getJson('/api/job-link', $this->h)->json('data.token'));

        $this->app['auth']->forgetGuards();
        $res = $this->withHeaders(['Authorization' => ''])->getJson("/api/link/{$token}")->assertOk()
            ->assertJsonPath('data.name', 'Coastal Linen')
            ->assertJsonPath('data.brief.location', 'Diani')
            ->assertJsonPath('data.call_sheet.0.title', 'Hair and make-up')
            ->assertJsonPath('data.people.model', 1)
            ->assertJsonPath('data.people.crew', 1);
        $body = $res->getContent();
        foreach (['Achieng', 'Nia W.', 'achieng@example.com', '0712', '15000', '25000', 'day_rate'] as $private) {
            $this->assertStringNotContainsString($private, $body);
        }
    }

    public function test_only_owners_see_or_change_the_link_and_a_new_one_retires_the_old(): void
    {
        $old = $this->getJson('/api/job-link', $this->h)->json('data.token');
        $editor = $this->person('editor@example.com');
        $editor->setRoleIn($this->job(), 'editor');
        $this->actingAs($editor, 'sanctum')->getJson('/api/job-link', $this->h)->assertForbidden();
        $this->postJson('/api/job-link/reset', [], $this->h)->assertForbidden();

        $new = $this->actingAs($this->owner, 'sanctum')->postJson('/api/job-link/reset', [], $this->h)->assertOk()->json('data.token');
        $this->assertNotSame($old, $new);
        $this->getJson("/api/link/{$old}")->assertNotFound();
        $this->getJson("/api/link/{$new}")->assertOk();
        $this->getJson('/api/link/short')->assertNotFound();

        $this->job()->forceFill(['status' => 'suspended'])->save();
        $this->getJson("/api/link/{$new}")->assertNotFound();
    }

    public function test_the_demo_job_can_be_loaded_twice(): void
    {
        config(['admin.email' => 'owner@example.com']);
        $this->seed(\Database\Seeders\DemoJobSeeder::class);
        $this->seed(\Database\Seeders\DemoJobSeeder::class);

        $job = Job::where('slug', 'coastal-linen-demo')->first();
        $this->assertSame('owner', $this->owner->roleIn($job));
        $this->assertSame(4, $job->people()->count());
        $this->assertSame(4, $job->callSheet()->count());
        $this->assertSame('Diani', $job->brief->location);
    }

    public function test_viewers_ask_to_see_the_fees_and_an_owner_decides(): void
    {
        $this->plan();
        $this->putJson('/api/people/'.$this->job()->people()->first()->id, ['name' => 'Achieng O.', 'part' => 'model', 'day_rate' => 18000, 'usage_fee' => 12000], $this->h)->assertOk();
        $viewer = $this->person('viewer@example.com');
        $viewer->setRoleIn($this->job(), 'viewer');
        $editor = $this->person('editor@example.com');
        $editor->setRoleIn($this->job(), 'editor');

        // A viewer sees everyone, but no fees: not in the list, not in the history.
        $this->actingAs($viewer, 'sanctum');
        $people = $this->getJson('/api/people', $this->h)->assertOk()->assertJsonPath('data.0.name', 'Achieng O.');
        $this->assertArrayNotHasKey('day_rate', $people->json('data.0'));
        $this->assertArrayNotHasKey('total_fee', $people->json('data.0'));
        $history = $this->getJson('/api/revisions?module=people', $this->h)->assertOk()->getContent();
        $this->assertStringNotContainsString('day_rate', $history);
        $this->assertStringNotContainsString('18000', $history);
        $this->assertStringContainsString('Achieng O.', $history);
        $this->getJson('/api/fee-access', $this->h)->assertJsonPath('data.can_see', false)->assertJsonPath('data.status', null)->assertJsonPath('data.requests', []);

        // They ask; asking again doesn't ask twice; they can't decide for themselves.
        $this->postJson('/api/fee-access', [], $this->h)->assertCreated();
        $this->postJson('/api/fee-access', [], $this->h)->assertOk();
        $ask = \App\Models\FeeAccessRequest::first();
        $this->assertSame('pending', $ask->status);
        $this->patchJson("/api/fee-access/{$ask->id}", ['status' => 'approved'], $this->h)->assertForbidden();
        $this->assertDatabaseHas('notifications', ['type' => 'FeeAccessRequested', 'notifiable_id' => $this->owner->id]);

        // Editors already see the fees.
        $this->actingAs($editor, 'sanctum')->getJson('/api/people', $this->h)->assertJsonPath('data.0.day_rate', 18000);
        $this->postJson('/api/fee-access', [], $this->h)->assertStatus(422);

        // The owner sees the request and allows it.
        $this->actingAs($this->owner, 'sanctum')->getJson('/api/fee-access', $this->h)
            ->assertJsonPath('data.requests.0.status', 'pending')->assertJsonPath('data.requests.0.user.name', 'Viewer');
        $this->patchJson("/api/fee-access/{$ask->id}", ['status' => 'approved'], $this->h)->assertOk();
        $this->actingAs($viewer, 'sanctum')->getJson('/api/people', $this->h)->assertJsonPath('data.0.total_fee', 30000);
        $this->assertStringContainsString('day_rate', $this->getJson('/api/revisions?module=people', $this->h)->getContent());

        // And can take it back.
        $this->actingAs($this->owner, 'sanctum')->patchJson("/api/fee-access/{$ask->id}", ['status' => 'declined'], $this->h)->assertOk();
        $this->assertArrayNotHasKey('day_rate', $this->actingAs($viewer, 'sanctum')->getJson('/api/people', $this->h)->json('data.0'));
        $this->getJson('/api/fee-access', $this->h)->assertJsonPath('data.status', 'declined');
        $this->postJson('/api/fee-access', [], $this->h)->assertCreated();
    }
}
