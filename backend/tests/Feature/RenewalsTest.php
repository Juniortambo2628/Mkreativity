<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Job;
use App\Models\RenewalReminder;
use App\Models\User;
use App\Notifications\RenewalReminderNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** 30 days before a licence ends, both sides are reminded, with the renewal fee agreed. */
class RenewalsTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private array $h;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $this->at('2026-12-18 10:00');
        $this->owner = $this->person('owner@example.com');
        $slug = $this->actingAs($this->owner, 'sanctum')->postJson('/api/jobs', ['name' => 'Coastal Linen'])->json('data.slug');
        $this->h = ['X-Workspace' => $slug];
    }

    private function at(string $when): void
    {
        $this->travelTo(Carbon::parse($when, 'Africa/Nairobi'));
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

    /** A signed-off plan ending 30 June 2027, renewals at 110% of each whole fee. */
    private function licence(?int $percent = 110): void
    {
        $this->actingAs($this->owner, 'sanctum');
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection', 'platforms' => ['Instagram'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-06-30', 'renewal_percent' => $percent], $this->h)->assertOk();
        $this->postJson('/api/people', ['name' => 'Coastal Linen', 'part' => 'brand', 'email' => 'brand@example.com', 'day_rate' => 0, 'usage_fee' => 0], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Achieng O.', 'part' => 'model', 'media' => ['photo', 'name'], 'email' => 'achieng@example.com', 'day_rate' => 15000, 'usage_fee' => 10000], $this->h)->assertCreated();
        $this->postJson('/api/people', ['name' => 'Nia W.', 'part' => 'crew', 'day_rate' => 30000, 'usage_fee' => 10000], $this->h)->assertCreated();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
    }

    private function sentTo(string $email): ?RenewalReminderNotification
    {
        $found = null;
        Notification::assertSentOnDemand(RenewalReminderNotification::class, function ($n, $channels, $to) use ($email, &$found) {
            if ($to->routes['mail'] === $email) {
                $found = $n;
            }

            return true;
        });

        return $found;
    }

    private function lines(RenewalReminderNotification $n): string
    {
        $mail = $n->toMail(new AnonymousNotifiable);

        return implode("\n", array_merge([$mail->subject], $mail->introLines, $mail->outroLines));
    }

    public function test_both_sides_are_reminded_once_thirty_days_before_the_end(): void
    {
        $this->licence();
        $editor = $this->person('editor@example.com');
        $editor->setRoleIn($this->job(), 'editor');
        $viewer = $this->person('viewer@example.com');
        $viewer->setRoleIn($this->job(), 'viewer');
        $this->getJson('/api/licence', $this->h)->assertJsonPath('data.renewal.remind_on', '2027-05-31')
            ->assertJsonPath('data.renewal.percent', 110)->assertJsonPath('data.renewal.reminded_at', null);

        // 31 days before: not yet.
        $this->at('2027-05-30 08:00');
        $this->artisan('licences:remind-renewals')->assertSuccessful();
        Notification::assertNothingSent();

        // 30 days before, Kenyan morning.
        $this->at('2027-05-31 08:00');
        $this->artisan('licences:remind-renewals')->expectsOutput('Renewal reminders: 4 sent.')->assertSuccessful();

        $model = $this->lines($this->sentTo('achieng@example.com'));
        $this->assertStringContainsString('The Coastal Linen licence ends on 30 June 2027', $model);
        $this->assertStringContainsString('If they renew, you’re paid again: KES 27,500, 110% of your whole fee, as agreed.', $model);

        $brand = $this->lines($this->sentTo('brand@example.com'));
        $this->assertStringContainsString('renew it and pay everyone again, or take the work down', $brand);
        $this->assertStringNotContainsString('KES', $brand, 'The brand on the job sees no one’s fees.');

        Notification::assertSentTo([$this->owner, $editor], RenewalReminderNotification::class, function ($n) {
            return str_contains($this->lines($n), 'KES 71,500 in all.');
        });
        Notification::assertNotSentTo($viewer, RenewalReminderNotification::class);
        $this->assertDatabaseHas('notifications', ['type' => 'RenewalReminded']);

        // Once only.
        $this->at('2027-06-01 08:00');
        $this->artisan('licences:remind-renewals')->expectsOutput('Renewal reminders: 0 sent.');
        $this->assertSame(1, RenewalReminder::count());
        $this->actingAs($this->owner, 'sanctum')->getJson('/api/licence', $this->h)->assertJsonPath('data.renewal.reminded_at', fn ($v) => $v !== null);
    }

    public function test_a_missed_day_still_reminds_and_a_renewal_is_reminded_again(): void
    {
        $this->licence();
        // The scheduler was down for a week: the reminder still goes before the end.
        $this->at('2027-06-07 08:00');
        $this->artisan('licences:remind-renewals')->expectsOutput('Renewal reminders: 3 sent.');

        // Renewed to the end of the year: a new version, reminded again in its turn.
        $this->actingAs($this->owner, 'sanctum')->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection', 'platforms' => ['Instagram'], 'usage_starts_on' => '2027-01-01', 'usage_ends_on' => '2027-12-31', 'renewal_percent' => 110], $this->h)->assertOk();
        $this->postJson('/api/licence', [], $this->h)->assertCreated();
        $this->artisan('licences:remind-renewals')->expectsOutput('Renewal reminders: 0 sent.');
        $this->at('2027-12-01 08:00');
        $this->artisan('licences:remind-renewals')->expectsOutput('Renewal reminders: 3 sent.');
        $this->assertSame(['2027-06-30', '2027-12-31'], RenewalReminder::orderBy('ends_on')->get()->map(fn ($r) => $r->ends_on->toDateString())->all());

        // Past the end, nothing more.
        $this->at('2028-01-02 08:00');
        $this->artisan('licences:remind-renewals')->expectsOutput('Renewal reminders: 0 sent.');
    }

    public function test_no_renewal_fee_agreed_and_suspended_jobs(): void
    {
        $this->licence(null);
        $this->at('2027-05-31 08:00');
        $this->artisan('licences:remind-renewals');
        $this->assertStringContainsString('No renewal fee was agreed in the licence', $this->lines($this->sentTo('achieng@example.com')));
        Notification::assertSentTo($this->owner, RenewalReminderNotification::class, fn ($n) => ! str_contains($this->lines($n), 'KES'));

        // A suspended job isn't reminded.
        RenewalReminder::query()->delete();
        $this->job()->forceFill(['status' => 'suspended'])->save();
        $this->artisan('licences:remind-renewals')->expectsOutput('Renewal reminders: 0 sent.');
    }

    public function test_the_renewal_fee_is_a_whole_percent_and_the_reminder_is_scheduled(): void
    {
        $this->putJson('/api/brief', ['purpose' => 'Example: adverts for the summer collection', 'renewal_percent' => 'lots'], $this->h)->assertUnprocessable()
            ->assertJsonPath('errors.renewal_percent.0', 'Write the renewal fee as a whole percent of each person’s fee, like 110.');

        Artisan::call('schedule:list');
        $this->assertStringContainsString('licences:remind-renewals', Artisan::output());
    }
}
