<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\LicenceVersion;
use App\Models\MisuseReport;
use App\Models\Signature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Okjt\Kit\Privacy\ErasureRequest;
use Tests\TestCase;

/** Mkreativity at a glance, for superadmins (GET /admin/overview). */
class AdminOverviewTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2027-06-10 09:00', 'Africa/Nairobi'));
        $this->owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->admin = User::create(['name' => 'Admin', 'email' => 'admin@example.com', 'password' => 'secret-password']);
        $this->admin->forceFill(['email_verified_at' => now(), 'is_superadmin' => true])->save();
    }

    /** A job whose licence runs from $starts to $ends, signed by everyone or not. */
    private function job(string $name, string $starts, string $ends, bool $signed): void
    {
        $h = ['X-Workspace' => $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => $name])->json('data.slug')];
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => $starts,
            'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => $starts, 'usage_ends_on' => $ends], $h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000], $h)->assertCreated();
        $this->postJson('/api/licence', [], $h)->assertCreated();
        if ($signed) {
            $v = LicenceVersion::withoutGlobalScopes()->latest('id')->first();
            $p = $v->terms['people'][0];
            Signature::withoutGlobalScopes()->forceCreate(['job_id' => $v->job_id, 'licence_version_id' => $v->id, 'job_person_id' => $p['ref'],
                'name' => $p['name'], 'part' => $p['part'], 'email' => 'achieng@example.com', 'document' => '{}', 'document_sha256' => str_repeat('a', 64),
                'method' => 'email-code', 'verified_at' => now(), 'signed_at' => now()]);
        }
    }

    public function test_it_counts_jobs_licences_renewals_requests_and_reports_without_personal_details(): void
    {
        $this->job('Coastal Linen', '2027-01-01', '2027-06-30', true);   // in force, ends in 20 days
        $this->job('Savannah Tea', '2027-01-01', '2027-12-31', true);    // in force, not due
        $this->job('Rift Coffee', '2027-07-01', '2027-12-31', false);    // waiting on signatures
        ErasureRequest::create(['name' => 'Example', 'email' => 'someone@example.com']);
        ErasureRequest::create(['name' => 'Example', 'email' => 'late@example.com'])->forceFill(['due_at' => now()->subDay()])->save();
        $v = LicenceVersion::withoutGlobalScopes()->first();
        MisuseReport::create(['job_id' => $v->job_id, 'licence_version_id' => $v->id, 'where' => 'Example: a poster', 'email' => 'reporter@example.com']);

        $res = $this->actingAs($this->admin, 'sanctum')->getJson('/api/admin/overview')->assertOk();
        $res->assertJsonPath('data.jobs.active', 3)
            ->assertJsonPath('data.jobs.started_this_month', 3)
            ->assertJsonPath('data.licences.in_force', 2)
            ->assertJsonPath('data.licences.waiting', 1)
            ->assertJsonPath('data.licences.signatures_this_month', 2)
            ->assertJsonPath('data.renewals', [['job' => 'Coastal Linen', 'ends_on' => '2027-06-30', 'days_left' => 20, 'reminded' => false]])
            ->assertJsonPath('data.requests.open', 2)
            ->assertJsonPath('data.requests.overdue', 1)
            ->assertJsonPath('data.reports_this_month', 1)
            ->assertJsonPath('data.texts.ready', false)
            ->assertJsonPath('data.whatsapp', ['ready' => false, 'sent_this_month' => 0]);

        $body = $res->getContent();
        foreach (['achieng', 'someone@', 'late@', 'reporter@', 'Achieng O.'] as $personal) {
            $this->assertStringNotContainsStringIgnoringCase($personal, $body);
        }
    }

    public function test_only_superadmins_see_it(): void
    {
        $this->actingAs($this->owner, 'sanctum')->getJson('/api/admin/overview')->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/admin/overview')->assertUnauthorized();
    }
}
