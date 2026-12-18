<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Who is paid what and by when, and the record of payments made outside Mkreativity. */
class PaymentsTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    private array $ids = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2027-01-05 10:00', 'Africa/Nairobi'));
        $this->owner = $this->person('owner@example.com');
        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
        foreach ([
            ['name' => 'Coastal Linen', 'part' => 'brand', 'day_rate' => 0, 'usage_fee' => 0],
            ['name' => 'Achieng O.', 'part' => 'model', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10'],
            ['name' => 'Nia W.', 'part' => 'crew', 'role' => 'Photographer', 'day_rate' => 30000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-04'],
            ['name' => 'Brian K.', 'part' => 'model', 'day_rate' => 15000, 'usage_fee' => 10000],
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

    private function row(string $name): array
    {
        return collect($this->getJson('/api/payments', $this->h)->assertOk()->json('data.people'))->firstWhere('name', $name);
    }

    public function test_fees_show_the_tax_and_what_reaches_each_person(): void
    {
        $achieng = collect($this->getJson('/api/people', $this->h)->json('data'))->firstWhere('name', 'Achieng O.');
        $this->assertSame(25000, $achieng['total_fee']);
        $this->assertSame(5, $achieng['tax_percent']);
        $this->assertSame(1250, $achieng['tax_amount']);
        $this->assertSame(23750, $achieng['net_fee']);
        $this->assertSame('2027-01-10', $achieng['pay_by']);

        $this->postJson('/api/people', ['name' => 'X', 'part' => 'crew', 'day_rate' => 1, 'usage_fee' => 1, 'tax_percent' => 5.5], $this->h)
            ->assertUnprocessable()->assertJsonPath('errors.tax_percent.0', 'Write the tax as a whole percent from 0 to 50, like 5.');
    }

    public function test_the_owner_records_payments_and_sees_who_is_still_owed(): void
    {
        $data = $this->getJson('/api/payments', $this->h)->assertOk()->json('data');
        $this->assertSame(['Achieng O.', 'Nia W.', 'Brian K.'], collect($data['people'])->pluck('name')->all(), 'The brand, with no fee, isn’t paid.');
        $this->assertSame(['due', 'overdue', 'no-date'], collect($data['people'])->pluck('status')->all());
        $this->assertSame(1, $data['overdue']);
        $this->assertSame(23750 + 38000 + 25000, $data['totals']['net']);

        $id = $this->ids['Achieng O.'];
        $this->postJson('/api/payments', ['job_person_id' => $id, 'amount' => 20000, 'paid_on' => '2027-01-08', 'method' => 'mpesa', 'reference' => 'QJK2X7PL1M'], $this->h)
            ->assertUnprocessable()->assertJsonPath('errors.paid_on.0', 'The day it was paid can’t be in the future.');
        $this->postJson('/api/payments', ['job_person_id' => $id, 'amount' => 20000, 'paid_on' => '2027-01-05', 'method' => 'mpesa', 'reference' => 'QJK2X7PL1M'], $this->h)
            ->assertCreated()->assertJsonPath('message', 'Payment to Achieng O. recorded.');
        $row = $this->row('Achieng O.');
        $this->assertSame('part-paid', $row['status']);
        $this->assertSame(3750, $row['left']);

        $last = $this->postJson('/api/payments', ['job_person_id' => $id, 'amount' => 3750, 'paid_on' => '2027-01-05', 'method' => 'bank'], $this->h)->assertCreated()->json('data.id');
        $row = $this->row('Achieng O.');
        $this->assertSame('paid', $row['status']);
        $this->assertSame('2027-01-05', $row['paid_on']);
        $this->assertCount(2, $row['payments']);
        $this->assertDatabaseHas('notifications', ['type' => 'PaymentRecorded']);

        // A payment recorded by mistake can be taken off; the history keeps it.
        $this->deleteJson("/api/payments/{$last}", [], $this->h)->assertOk();
        $this->assertSame('part-paid', $this->row('Achieng O.')['status']);
        $this->assertContains('payments', collect($this->getJson('/api/revisions', $this->h)->json('data.data'))->pluck('module')->all());

        // Past the day: still owed is overdue.
        $this->travelTo(Carbon::parse('2027-01-11 09:00', 'Africa/Nairobi'));
        $this->assertSame('overdue', $this->row('Achieng O.')['status']);

        $this->postJson('/api/payments', ['job_person_id' => $id, 'amount' => 0, 'paid_on' => '2027-01-05', 'method' => 'barter'], $this->h)
            ->assertUnprocessable()->assertJsonValidationErrors(['amount', 'method']);
    }

    public function test_viewers_see_who_is_paid_but_not_how_much_and_other_jobs_stay_apart(): void
    {
        $this->postJson('/api/payments', ['job_person_id' => $this->ids['Nia W.'], 'amount' => 38000, 'paid_on' => '2027-01-05', 'method' => 'mpesa', 'reference' => 'QJK2X7PL1M'], $this->h)->assertCreated();
        // One recorded by mistake and taken off. The kit's history lists no values for
        // what was made or taken off (only what an edit changed); RevisionController
        // hides payment amounts from it anyway, should that change.
        $mistake = $this->postJson('/api/payments', ['job_person_id' => $this->ids['Achieng O.'], 'amount' => 1234, 'paid_on' => '2027-01-05', 'method' => 'cash', 'reference' => 'MISTAKE99'], $this->h)->json('data.id');
        $this->deleteJson("/api/payments/{$mistake}", [], $this->h)->assertOk();
        $job = Job::where('slug', $this->h['X-Workspace'])->first();
        $viewer = $this->person('viewer@example.com');
        $viewer->setRoleIn($job, 'viewer');

        $this->actingAs($viewer, 'sanctum');
        $seen = $this->getJson('/api/payments', $this->h)->assertOk();
        $this->assertFalse($seen->json('data.sees_fees'));
        $this->assertNull($seen->json('data.totals'));
        $this->assertSame('paid', collect($seen->json('data.people'))->firstWhere('name', 'Nia W.')['status']);
        foreach (['38000', '23750', 'QJK2X7PL1M', 'net_fee', 'amount'] as $private) {
            $this->assertStringNotContainsString($private, $seen->getContent());
        }
        $this->assertStringNotContainsString('tax_amount', $this->getJson('/api/people', $this->h)->getContent());
        $this->assertStringNotContainsString('38000', $this->getJson('/api/revisions', $this->h)->getContent());
        // Each revision's batch is a random UUID, which can contain "1234" by chance: leave it out.
        $history = preg_replace('/"batch":"[^"]*"/', '', $this->getJson('/api/revisions', $this->h)->getContent());
        foreach (['QJK2X7PL1M', 'MISTAKE99', '1234'] as $private) {
            $this->assertStringNotContainsString($private, $history);
        }
        $this->postJson('/api/payments', ['job_person_id' => $this->ids['Achieng O.'], 'amount' => 1, 'paid_on' => '2027-01-05', 'method' => 'cash'], $this->h)->assertForbidden();

        // Allowed to see the fees: the amounts too.
        $this->postJson('/api/fee-access', [], $this->h);
        $this->actingAs($this->owner, 'sanctum');
        $requestId = $this->getJson('/api/fee-access', $this->h)->json('data.requests.0.id');
        $this->patchJson("/api/fee-access/{$requestId}", ['status' => 'approved'], $this->h)->assertOk();
        $this->actingAs($viewer, 'sanctum')->getJson('/api/payments', $this->h)->assertJsonPath('data.totals.paid', 38000);

        // Another job can't record against this job's people, or see its payments.
        $other = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Other'])->json('data.slug');
        $this->postJson('/api/payments', ['job_person_id' => $this->ids['Achieng O.'], 'amount' => 1, 'paid_on' => '2027-01-05', 'method' => 'cash'], ['X-Workspace' => $other])
            ->assertUnprocessable()->assertJsonPath('errors.job_person_id.0', 'Choose someone on this job.');
        $this->getJson('/api/payments', ['X-Workspace' => $other])->assertJsonCount(0, 'data.people');
    }
}
