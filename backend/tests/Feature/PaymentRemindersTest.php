<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\User;
use App\Notifications\PaymentReminderNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Pay-by reminders (payments:remind): three days before, and once overdue. */
class PaymentRemindersTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $viewer;

    private array $h;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $this->travelTo(Carbon::parse('2027-01-07 07:00', 'Africa/Nairobi'));
        $this->owner = User::create(['name' => 'Owner', 'email' => 'owner@example.com', 'password' => 'secret-password']);
        $this->owner->forceFill(['email_verified_at' => now()])->save();
        Account::create(['name' => 'Owner'])->members()->attach($this->owner->id, ['role' => 'owner']);
        $this->h = ['X-Workspace' => $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug')];
        $this->viewer = User::create(['name' => 'Viewer', 'email' => 'viewer@example.com', 'password' => 'secret-password']);
        $this->viewer->setRoleIn(Job::where('slug', $this->h['X-Workspace'])->first(), 'viewer');
        $add = fn (array $p) => $this->postJson('/api/people', $p, $this->h)->assertCreated();
        $add(['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0]);
        $add(['name' => 'Achieng O.', 'part' => 'model', 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000, 'tax_percent' => 5, 'pay_by' => '2027-01-10']);
        $add(['name' => 'Nia W.', 'part' => 'crew', 'email' => 'nia@example.com', 'day_rate' => 30000, 'usage_fee' => 7000, 'pay_by' => '2027-01-05']);
        $add(['name' => 'Brian K.', 'part' => 'model', 'email' => 'brian@example.com', 'day_rate' => 20000, 'usage_fee' => 0, 'pay_by' => '2027-01-20']);
    }

    private function to(string $email): array
    {
        $got = [];
        Notification::assertSentOnDemand(PaymentReminderNotification::class, function ($n, $c, AnonymousNotifiable $to) use ($email, &$got) {
            if ($to->routes['mail'] === $email) {
                $got[] = $n;
            }

            return true;
        });

        return $got;
    }

    public function test_each_side_hears_what_they_may_see(): void
    {
        $this->artisan('payments:remind')->assertSuccessful();

        // Achieng: due in 3 days. Nia: overdue. Brian: not yet.
        $achieng = $this->to('achieng@example.com');
        $this->assertCount(1, $achieng);
        $this->assertSame([['name' => 'Achieng O.', 'pay_by' => '2027-01-10', 'stage' => 'soon', 'left' => 23750]], $achieng[0]->rows);
        $this->assertStringContainsString('KES 23,750 for Coastal Linen is due to reach you by 10 January 2027.', implode(' ', $achieng[0]->toMail(new AnonymousNotifiable)->introLines));
        $this->assertSame('overdue', $this->to('nia@example.com')[0]->rows[0]['stage']);
        $this->assertSame([], $this->to('brian@example.com'));

        // The brand: who and when, no amounts.
        $brand = $this->to('brand@example.com')[0];
        $this->assertSame([null, null], array_column($brand->rows, 'left'));
        $this->assertStringNotContainsString('KES', implode(' ', $brand->toMail(new AnonymousNotifiable)->introLines));

        // The owner: with the amounts. Viewers: nothing.
        Notification::assertSentTo($this->owner, PaymentReminderNotification::class, fn ($n) => array_column($n->rows, 'left') === [23750, 37000]);
        Notification::assertNotSentTo($this->viewer, PaymentReminderNotification::class);
    }

    public function test_once_per_stage_and_not_once_paid(): void
    {
        $this->artisan('payments:remind');
        $this->artisan('payments:remind');
        $this->assertCount(1, $this->to('achieng@example.com'));
        $this->assertCount(1, $this->to('nia@example.com'));

        // Nia is paid in full; Achieng's date passes unpaid: overdue, once.
        $nia = JobPerson::withoutGlobalScopes()->where('name', 'Nia W.')->first();
        $this->actingAs($this->owner, 'sanctum')->postJson('/api/payments', ['job_person_id' => $nia->id, 'amount' => 37000, 'paid_on' => '2027-01-07', 'method' => 'mpesa'], $this->h)->assertCreated();
        $this->travel(4)->days();
        $this->artisan('payments:remind');
        $achieng = $this->to('achieng@example.com');
        $this->assertSame(['soon', 'overdue'], array_map(fn ($n) => $n->rows[0]['stage'], $achieng));
        $this->assertCount(1, $this->to('nia@example.com'));
    }
}
