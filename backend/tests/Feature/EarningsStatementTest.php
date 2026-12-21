<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\JobPerson;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

/** Your earnings statement for a year (GET /work/earnings). */
class EarningsStatementTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $achieng;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2027-03-01 09:00', 'Africa/Nairobi'));
        $this->owner = $this->user('owner@example.com', 'Owner');
        $this->achieng = $this->user('achieng@example.com', 'Achieng O.');
        $this->job('Coastal Linen', ['name' => 'Achieng O.', 'role' => 'Lead', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5], [['2026-12-30', 10000], ['2027-01-10', 13750]], true);
        $this->job('=Savannah Tea', ['name' => 'Achieng O.', 'day_rate' => 20000, 'usage_fee' => 0, 'tax_percent' => 0], [['2027-02-01', 20000]], true);
        // Someone else's pay on a job she's not on.
        $this->job('Rift Coffee', ['name' => 'Brian K.', 'day_rate' => 50000, 'usage_fee' => 0, 'tax_percent' => 0], [['2027-02-01', 50000]], false);
    }

    private function user(string $email, string $name): User
    {
        $u = User::create(['name' => $name, 'email' => $email, 'password' => 'secret-password']);
        $u->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => $name])->members()->attach($u->id, ['role' => 'owner']);

        return $u;
    }

    private function job(string $name, array $person, array $payments, bool $hers): void
    {
        $h = ['X-Workspace' => $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => $name])->json('data.slug')];
        $id = $this->postJson('/api/people', $person + ['part' => 'model'], $h)->assertCreated()->json('data.id');
        foreach ($payments as [$on, $amount]) {
            $this->travelTo(Carbon::parse("{$on} 10:00", 'Africa/Nairobi'));
            $this->postJson('/api/payments', ['job_person_id' => $id, 'amount' => $amount, 'paid_on' => $on, 'method' => 'mpesa', 'reference' => 'QX'.$amount], $h)->assertCreated();
        }
        $this->travelTo(Carbon::parse('2027-03-01 09:00', 'Africa/Nairobi'));
        if ($hers) {
            JobPerson::withoutGlobalScopes()->whereKey($id)->update(['user_id' => $this->achieng->id]);
        }
    }

    private function statement(?int $year = null): \Illuminate\Testing\TestResponse
    {
        $this->app['auth']->forgetGuards();

        return $this->actingAs($this->achieng, 'sanctum')->get('/api/work/earnings'.($year ? "?year={$year}" : ''), ['Accept' => 'application/json']);
    }

    public function test_it_lists_your_own_jobs_and_payments_that_year(): void
    {
        $res = $this->statement()->assertOk()->assertHeader('Content-Type', 'text/csv; charset=utf-8');
        $this->assertStringContainsString('filename="mkreativity-earnings-2027.csv"', $res->headers->get('Content-Disposition'));
        $lines = explode("\r\n", ltrim($res->getContent(), "\u{FEFF}"));

        $this->assertSame('Job,Your part,Whole fee,Tax deducted (%),Tax deducted,Reaches you,Paid in 2027,Paid on,Amount,How,Reference', $lines[3]);
        $this->assertSame('Coastal Linen,"Model, Lead",25000,5,1250,23750,13750', $lines[4]);
        $this->assertSame(',,,,,,,2027-01-10,13750,M-Pesa,QX13750', $lines[5]);
        // A job name that starts like a formula is kept as text.
        $this->assertSame("'=Savannah Tea,Model,20000,0,0,20000,20000", $lines[6]);
        $this->assertContains('Paid to you in 2027,,,,,,33750', $lines);
        $body = $res->getContent();
        $this->assertStringNotContainsString('Rift Coffee', $body);
        $this->assertStringNotContainsString('2026-12-30', $body);
    }

    public function test_another_year_and_a_year_with_nothing(): void
    {
        $lines = explode("\r\n", $this->statement(2026)->assertOk()->getContent());
        $this->assertContains('Paid to you in 2026,,,,,,10000', $lines);
        $this->statement(2025)->assertStatus(422)->assertJsonPath('message', 'No payments to you are recorded for 2025.');
    }
}
