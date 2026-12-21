<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\Signature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Renewing a signed licence in one step (POST /licence/renew). */
class RenewTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    private const BRIEF = ['purpose' => 'Example: adverts', 'kind' => 'Photo shoot', 'shoot_on' => '2027-01-03',
        'platforms' => ['Instagram'], 'countries' => ['Kenya'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30', 'renewal_percent' => 40];

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2027-06-01 09:00', 'Africa/Nairobi'));
        $this->owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
        $this->putJson('/api/brief', self::BRIEF, $this->h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10'], $this->h)->assertCreated();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
    }

    private function signAll(): void
    {
        $version = LicenceVersion::withoutGlobalScopes()->latest('number')->first();
        foreach ($version->terms['people'] as $p) {
            Signature::withoutGlobalScopes()->forceCreate([
                'job_id' => $version->job_id, 'licence_version_id' => $version->id, 'job_person_id' => $p['ref'],
                'name' => $p['name'], 'part' => $p['part'], 'email' => 'someone@example.com',
                'document' => '{}', 'document_sha256' => str_repeat('a', 64), 'method' => 'email_code',
                'verified_at' => now(), 'signed_at' => now(),
            ]);
        }
    }

    private function renew(string $ends = '2027-12-31')
    {
        return $this->postJson('/api/licence/renew', ['ends_on' => $ends], $this->h);
    }

    private function model(): JobPerson
    {
        return JobPerson::withoutGlobalScopes()->where('part', 'model')->first();
    }

    public function test_renewing_runs_the_usage_on_adds_each_renewal_fee_and_makes_a_version_to_sign(): void
    {
        $this->signAll();
        $this->getJson('/api/licence', $this->h)->assertJsonPath('data.renewal.all_signed', true)->assertJsonPath('data.renewal.starts_on', '2027-07-01');

        $this->renew()->assertCreated()->assertJsonPath('data.number', 2)->assertJsonPath('data.starts_on', '2027-07-01')
            ->assertJsonPath('message', 'Version 2 renews the licence to 31 December 2027. Everyone signs it from the job’s link.');

        $version = LicenceVersion::withoutGlobalScopes()->latest('number')->first();
        $this->assertSame(['2027-07-01', '2027-12-31'], [$version->terms['work']['usage_starts_on'], $version->terms['work']['usage_ends_on']]);
        $model = collect($version->terms['people'])->firstWhere('part', 'model');
        $this->assertSame(10000, $model['renewal_fees'], '40% of 25,000');
        $this->assertSame([15000, 10000], [$model['day_rate'], $model['usage_fee']], 'the original fees stay as they were');
        $this->assertArrayNotHasKey('renewal_fees', collect($version->terms['people'])->firstWhere('part', 'brand'), 'nothing owed, nothing added');

        $person = $this->model();
        $this->assertSame([35000, '2027-07-01'], [$person->total_fee, $person->pay_by->toDateString()]);
        $this->getJson('/api/licence', $this->h)->assertJsonPath('data.current.out_of_date', false)->assertJsonPath('data.renewal.all_signed', false);

        // Paid for the shoot already: what's left is the renewal, after tax.
        $this->postJson('/api/payments', ['job_person_id' => $person->id, 'amount' => 23750, 'paid_on' => '2027-01-09', 'method' => 'mpesa'], $this->h)->assertCreated();
        $row = collect($this->getJson('/api/payments', $this->h)->json('data.people'))->firstWhere('part', 'model');
        $this->assertSame([9500, 'part-paid', '2027-07-01'], [$row['left'], $row['status'], $row['pay_by']]);
    }

    public function test_a_second_renewal_is_a_percent_of_the_original_fee_not_of_the_first_renewal(): void
    {
        $this->signAll();
        $this->renew()->assertCreated();
        $this->signAll();
        $this->renew('2028-06-30')->assertCreated()->assertJsonPath('data.starts_on', '2028-01-01');
        $this->assertSame(20000, $this->model()->renewal_fees);
    }

    public function test_only_a_licence_everyone_signed_with_its_plan_unchanged_and_a_renewal_fee_can_be_renewed(): void
    {
        $this->renew()->assertStatus(422)->assertJsonPath('message', 'Everyone signs version 1 before it can be renewed: 0 of 2 have.');
        $this->signAll();
        $this->renew('2027-06-30')->assertStatus(422)->assertJsonValidationErrors(['ends_on' => 'The new end date comes after 1 July 2027, when the renewal starts.']);

        $this->putJson('/api/people/'.$this->model()->id, ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo'], 'email' => 'achieng@example.com', 'day_rate' => 16000, 'usage_fee' => 10000], $this->h)->assertOk();
        $this->renew()->assertStatus(422)->assertJsonPath('message', 'The plan has changed since version 1. Make a new version for that, or undo the change, then renew.');
        $this->assertSame(1, LicenceVersion::withoutGlobalScopes()->count());
        $this->assertSame(0, $this->model()->renewal_fees);
    }

    public function test_without_a_renewal_fee_on_the_brief_it_says_so(): void
    {
        $this->putJson('/api/brief', ['renewal_percent' => null] + self::BRIEF, $this->h)->assertOk();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->signAll();
        $this->renew()->assertStatus(422)->assertJsonPath('message', 'The brief has no renewal fee yet. Add it on Brief and usage, make a new version, and have everyone sign it first.');
    }

    public function test_viewers_cannot_renew(): void
    {
        $this->signAll();
        $viewer = User::create(['name' => 'Viewer', 'email' => 'viewer@example.com', 'password' => 'secret-password']);
        $viewer->forceFill(['email_verified_at' => now()])->save();
        $viewer->setRoleIn(\App\Models\Job::withoutGlobalScopes()->first(), 'viewer');
        $this->app['auth']->forgetGuards();
        $this->actingAs($viewer, 'sanctum')->postJson('/api/licence/renew', ['ends_on' => '2027-12-31'], $this->h)->assertForbidden();
    }
}
