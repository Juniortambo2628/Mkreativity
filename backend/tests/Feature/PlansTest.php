<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Okjt\Kit\Switches\Switches;
use Tests\TestCase;

/** Plans (config/plans.php): off until the switch is on, then each account works within its plan. */
class PlansTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Account $account;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        Notification::fake();
        $this->owner = User::create(['name' => 'Wanjiru', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        $this->account = Account::create(['name' => 'Example Studio']);
        $this->account->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->actingAs($this->owner, 'sanctum');
    }

    private function plans(bool $on = true): void
    {
        Switches::set('plans', $on);
    }

    private function give(string $plan): void
    {
        $this->account->forceFill(['plan' => $plan])->save();
    }

    private function job(string $name = 'Coastal Linen summer'): array
    {
        return ['X-Workspace' => $this->postJson('/api/jobs', ['name' => $name])->assertCreated()->json('data.slug')];
    }

    private function person(array $h, string $name = 'Achieng O.')
    {
        return $this->postJson('/api/people', ['name' => $name, 'part' => 'model', 'day_rate' => 15000, 'usage_fee' => 10000], $h);
    }

    private function invite(array $h, string $email, string $role)
    {
        return $this->postJson('/api/collaborators/invite', ['name' => 'Someone', 'email' => $email, 'role' => $role], $h);
    }

    public function test_while_plans_are_off_nothing_is_limited(): void
    {
        $h = $this->job();
        $this->job('Second job');
        $this->job('Third job');
        for ($i = 0; $i < 11; $i++) {
            $this->person($h, "Model $i")->assertCreated();
        }
        $this->invite($h, 'ed1@example.com', 'editor')->assertCreated();
        $this->invite($h, 'ed2@example.com', 'editor')->assertCreated();
        $this->getJson('/api/plan')->assertOk()->assertJsonPath('data.on', false)->assertJsonPath('data.limits.seats', null);
        $this->getJson('/api/work')->assertJsonPath('data.plans_on', false);
    }

    public function test_free_is_one_new_job_a_month_and_ten_people_on_a_job(): void
    {
        $this->plans();
        $h = $this->job();
        $this->postJson('/api/jobs', ['name' => 'Second job'])->assertStatus(422)
            ->assertJsonPath('reason', 'plan_limit')->assertJsonPath('limit', 'jobs_per_month')
            ->assertJsonPath('message', 'The Free plan includes 1 new job a month. To change your plan, ask the Mkreativity team.');
        for ($i = 0; $i < 10; $i++) {
            $this->person($h, "Model $i")->assertCreated();
        }
        $this->person($h)->assertStatus(422)->assertJsonPath('limit', 'people_per_job');

        // Next month there is room again.
        $this->travel(32)->days();
        $this->postJson('/api/jobs', ['name' => 'Next month'])->assertCreated();
    }

    public function test_seats_count_owners_and_editors_once_and_viewers_apart(): void
    {
        $this->plans();
        $h = $this->job();
        // Free: one seat (the owner) and one viewer.
        $this->invite($h, 'ed@example.com', 'editor')->assertStatus(422)->assertJsonPath('limit', 'seats');
        $this->invite($h, 'viewer@example.com', 'viewer')->assertCreated();
        $this->invite($h, 'viewer2@example.com', 'viewer')->assertStatus(422)->assertJsonPath('limit', 'viewers');
        $viewer = User::where('email', 'viewer@example.com')->first();
        $this->patchJson("/api/collaborators/{$viewer->id}/role", ['role' => 'editor'], $h)->assertStatus(422)->assertJsonPath('limit', 'seats');

        // Pro: three seats, more given by hand.
        $this->give('pro');
        $this->invite($h, 'ed@example.com', 'editor')->assertCreated();
        $this->patchJson("/api/collaborators/{$viewer->id}/role", ['role' => 'editor'], $h)->assertOk();
        $this->invite($h, 'ed2@example.com', 'editor')->assertStatus(422);
        $this->account->forceFill(['extra_seats' => 1])->save();
        $this->invite($h, 'ed2@example.com', 'editor')->assertCreated();
        $this->getJson('/api/plan')->assertJsonPath('data.limits.seats', 4)->assertJsonPath('data.used.seats', 4);

        // Someone already counted takes nothing more on another of the account's jobs.
        $h2 = $this->job('Second job');
        $this->invite($h2, 'ed@example.com', 'editor')->assertCreated();
    }

    public function test_pro_features_wait_for_pro_and_a_job_paid_for_on_its_own_lifts_them(): void
    {
        $this->plans();
        $h = $this->job();
        $this->postJson('/api/licence/remind', [], $h)->assertStatus(422)->assertJsonPath('reason', 'plan_feature')
            ->assertJsonPath('message', 'Reminders to sign comes with Pro and Studio, not the Free plan. To change your plan, ask the Mkreativity team.');
        $this->postJson('/api/licence/renew', [], $h)->assertStatus(422)->assertJsonPath('reason', 'plan_feature');
        $this->getJson('/api/people/known', $h)->assertOk()->assertJsonCount(0, 'data');

        // Pay as you go, given to this job: it no longer counts as the month's job, and has Pro's features.
        Job::where('slug', $h['X-Workspace'])->first()->forceFill(['paid_plan' => 'payg'])->save();
        $this->postJson('/api/licence/remind', [], $h)->assertStatus(422)->assertJsonPath('message', 'There’s nothing to sign yet. Make version 1 first.');
        $this->job('Second job');

        // Starting from a past job is Pro's.
        $this->give('pro');
        $this->postJson('/api/jobs', ['name' => 'Third', 'from' => $h['X-Workspace']])->assertCreated();
        $this->give('free');
        $this->account->forceFill(['plan' => 'pro', 'plan_expires_at' => now()->subDay()])->save();
        $this->getJson('/api/plan')->assertJsonPath('data.plan.id', 'free');
    }

    public function test_branding_is_on_the_link_for_pro_and_the_colour_for_studio(): void
    {
        Storage::fake('local');
        $h = $this->job();
        $token = $this->getJson('/api/job-link', $h)->json('data.token');

        $this->plans();
        $this->postJson('/api/plan/brand', ['name' => 'Example Studio'])->assertStatus(422)->assertJsonPath('reason', 'plan_feature');

        $this->give('pro');
        $this->post('/api/plan/brand', ['name' => 'Example Studio', 'logo' => UploadedFile::fake()->image('logo.png', 200, 80)], ['Accept' => 'application/json'])->assertOk();
        $this->postJson('/api/plan/brand', ['name' => 'Example Studio', 'accent' => '#c8a24a'])->assertStatus(422);
        $brand = $this->getJson("/api/link/$token")->assertOk()->json('data.brand');
        $this->assertSame('Example Studio', $brand['name']);
        $this->assertNull($brand['accent']);
        $this->get(parse_url($brand['logo_url'], PHP_URL_PATH))->assertOk();

        $this->give('studio');
        $this->postJson('/api/plan/brand', ['name' => 'Example Studio', 'accent' => '#c8a24a'])->assertOk();
        $this->getJson("/api/link/$token")->assertJsonPath('data.brand.accent', '#C8A24A');

        // Back on Free, or plans off: Mkreativity's own look again, and the logo isn't served.
        $this->give('free');
        $this->getJson("/api/link/$token")->assertJsonPath('data.brand', null);
        $this->get(parse_url($brand['logo_url'], PHP_URL_PATH))->assertNotFound();
        $this->give('studio');
        $this->plans(false);
        $this->getJson("/api/link/$token")->assertJsonPath('data.brand', null);
    }

    public function test_pay_by_reminders_wait_for_a_plan_that_has_them(): void
    {
        $this->plans();
        $h = $this->job();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 0,
            'pay_by' => now(config('app.local_timezone'))->subDay()->toDateString()], $h)->assertCreated();
        $this->artisan('payments:remind')->assertSuccessful();
        Notification::assertNothingSent();

        $this->give('pro');
        $this->artisan('payments:remind')->assertSuccessful();
        Notification::assertSentOnDemand(\App\Notifications\PaymentReminderNotification::class);
    }

    public function test_superadmins_give_plans_by_hand(): void
    {
        $h = $this->job();
        $this->getJson('/api/admin/plans')->assertForbidden();

        $admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'password' => 'secret-password']);
        $admin->forceFill(['email_verified_at' => now(), 'is_superadmin' => true])->save();
        $this->actingAs($admin, 'sanctum');
        $this->getJson('/api/admin/plans')->assertOk()->assertJsonPath('data.on', false);
        $this->getJson('/api/admin/plans/account?email=nobody@example.com')->assertNotFound();
        $id = $this->getJson('/api/admin/plans/account?email=owner@example.com')->assertOk()->assertJsonPath('data.plan', 'free')->json('data.id');

        $this->putJson("/api/admin/plans/$id", ['plan' => 'payg'])->assertStatus(422);
        $this->putJson("/api/admin/plans/$id", ['plan' => 'pro', 'expires_on' => now()->addYear()->toDateString(), 'extra_seats' => 2])->assertOk()
            ->assertJsonPath('data.plan_now', 'pro')->assertJsonPath('data.extra_seats', 2);
        $job = Job::where('slug', $h['X-Workspace'])->first();
        $this->putJson("/api/admin/plans/jobs/{$job->id}", ['paid' => true])->assertOk()->assertJsonPath('data.jobs.0.paid', true);
        $this->assertSame('payg', $job->fresh()->paid_plan);
    }
}
