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
        $this->job('Coastal Linen', ['name' => 'Achieng O.', 'role' => 'Lead', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5], [['2026-12-30', 10000], ['2027-01-10', 13750, 'KRAWHT0001']], true, 'Coastal Linen Ltd', 'p051234567x');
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

    private function job(string $name, array $person, array $payments, bool $hers, ?string $brand = null, ?string $pin = null): void
    {
        $h = ['X-Workspace' => $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => $name])->json('data.slug')];
        if ($brand) {
            $this->postJson('/api/people', ['name' => $brand, 'part' => 'brand', 'day_rate' => 0, 'usage_fee' => 0], $h)->assertCreated();
            $this->putJson('/api/brief', ['brand_kra_pin' => $pin], $h)->assertOk();
        }
        $id = $this->postJson('/api/people', $person + ['part' => 'model'], $h)->assertCreated()->json('data.id');
        foreach ($payments as $pay) {
            [$on, $amount] = $pay;
            $this->travelTo(Carbon::parse("{$on} 10:00", 'Africa/Nairobi'));
            $this->postJson('/api/payments', ['job_person_id' => $id, 'amount' => $amount, 'paid_on' => $on, 'method' => 'mpesa', 'reference' => 'QX'.$amount, 'wht_certificate' => $pay[2] ?? null], $h)->assertCreated();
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

    public function test_it_sets_out_your_own_pay_that_year_for_your_tax_return(): void
    {
        $this->actingAs($this->achieng, 'sanctum')->putJson('/api/work/kra-pin', ['kra_pin' => ' a123456789b '])->assertOk()->assertJsonPath('data.kra_pin', 'A123456789B');
        $res = $this->statement()->assertOk()->assertHeader('Content-Type', 'text/csv; charset=utf-8');
        $this->assertStringContainsString('filename="mkreativity-earnings-2027.csv"', $res->headers->get('Content-Disposition'));
        $lines = explode("\r\n", ltrim($res->getContent(), "\u{FEFF}"));

        $this->assertContains('Prepared for,Achieng O.', $lines);
        $this->assertContains('Your KRA PIN,A123456789B', $lines);
        // 13,750 received at 5% withheld is 14,474 before tax; 20,000 at 0% is 20,000.
        $this->assertContains('Before tax,34474', $lines);
        $this->assertContains('Tax withheld by those who paid you,724', $lines);
        $this->assertContains('Received,33750', $lines);
        $this->assertContains('Coastal Linen Ltd,P051234567X,14474,724,13750,KRAWHT0001', $lines);
        $this->assertContains('The brand on =Savannah Tea,not given,20000,0,20000,', $lines);
        $this->assertContains('2027-01-10,Coastal Linen,Coastal Linen Ltd,P051234567X,"Model, Lead",14474,5,724,13750,M-Pesa,QX13750,KRAWHT0001', $lines);
        // A job name that starts like a formula is kept as text.
        $this->assertContains("2027-02-01,'=Savannah Tea,The brand on =Savannah Tea,not given,Model,20000,0,0,20000,M-Pesa,QX20000,", $lines);
        // The fees, day rate and usage fee apart, and what came before this year.
        $this->assertContains('Coastal Linen,"Model, Lead",15000,10000,0,25000,5,1250,23750,10000,13750,0', $lines);
        $body = $res->getContent();
        $this->assertStringNotContainsString('Rift Coffee', $body);
        $this->assertStringNotContainsString('Brian', $body);
        $this->assertStringNotContainsString('2026-12-30', $body);
    }

    public function test_another_year_and_a_year_with_nothing(): void
    {
        $lines = explode("\r\n", $this->statement(2026)->assertOk()->getContent());
        $this->assertContains('Received,10000', $lines);
        $this->assertContains('Your KRA PIN,not given: add it under Your earnings on Your work', $lines);
        $this->statement(2025)->assertStatus(422)->assertJsonPath('message', 'No payments to you are recorded for 2025.');
    }

    public function test_kra_pins_are_checked_and_yours_is_kept_encrypted(): void
    {
        $this->actingAs($this->achieng, 'sanctum')->putJson('/api/work/kra-pin', ['kra_pin' => '12345'])->assertStatus(422)->assertJsonValidationErrors('kra_pin');
        $this->putJson('/api/work/kra-pin', ['kra_pin' => 'A123456789B'])->assertOk();
        $this->assertNotSame('A123456789B', \DB::table('users')->where('id', $this->achieng->id)->value('kra_pin'));
        $this->assertSame('A123456789B', $this->getJson('/api/work')->json('data.kra_pin'));
        $this->putJson('/api/work/kra-pin', ['kra_pin' => ''])->assertOk();
        $this->assertNull($this->achieng->fresh()->kra_pin);

        $h = ['X-Workspace' => $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Lake Juice'])->json('data.slug')];
        $this->putJson('/api/brief', ['brand_kra_pin' => 'not a pin'], $h)->assertStatus(422)->assertJsonValidationErrors('brand_kra_pin');
    }
}
