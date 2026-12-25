<?php

namespace App\Console\Commands;

use App\Billing\PlanRules;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\PaymentReminder;
use App\Models\User;
use App\Notifications\PaymentReminderNotification;
use App\Signing\Terms;
use App\Support\WhatsAppReminder;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * Daily: pay-by reminders, in Kenyan days. Three days before someone's
 * pay-by date ("soon"), and once it has passed ("overdue"), if what has
 * been recorded doesn't cover what reaches them. Each once per person,
 * pay-by date and stage. Each person hears about their own pay; the brand
 * and agency get who and when (no amounts); the job's owners and editors
 * get the amounts too. Whoever asked for it hears on WhatsApp as well, with
 * no amounts and no names (App\Support\WhatsAppReminder).
 */
class RemindPayments extends Command
{
    public const DAYS_BEFORE = 3;

    protected $signature = 'payments:remind';

    protected $description = 'Remind about pay-by dates three days before, and once they pass';

    public function handle(WhatsAppReminder $whatsapp): int
    {
        $today = now(config('app.local_timezone'))->toDateString();
        $soon = now(config('app.local_timezone'))->addDays(self::DAYS_BEFORE)->toDateString();
        $sent = 0;

        Job::where('status', 'active')->orderBy('id')->each(function (Job $job) use ($today, $soon, $whatsapp, &$sent) {
            // Pay-by reminders come with Pro and Studio (and pay as you go jobs) once plans are on.
            if (! PlanRules::jobAllows($job, 'pay_reminders')) {
                return;
            }
            $rows = [];
            $people = JobPerson::withoutGlobalScopes()->with('payments')->where('job_id', $job->id)
                ->whereNotIn('part', Terms::PARTIES)->whereNotNull('pay_by')->orderBy('id')->get();
            foreach ($people as $person) {
                $payBy = $person->pay_by->toDateString();
                $left = $person->net_fee - (int) $person->payments->sum('amount');
                $stage = match (true) {
                    $left <= 0 => null,
                    $payBy < $today => 'overdue',
                    $payBy === $soon => 'soon',
                    default => null,
                };
                if (! $stage || PaymentReminder::where(['job_person_id' => $person->id, 'stage' => $stage])->whereDate('pay_by', $payBy)->exists()) {
                    continue;
                }
                PaymentReminder::create(['job_id' => $job->id, 'job_person_id' => $person->id, 'pay_by' => $payBy, 'stage' => $stage, 'sent_at' => now()]);
                $row = ['name' => $person->name, 'pay_by' => $payBy, 'stage' => $stage, 'left' => $left];
                $rows[] = $row;
                if (filled($person->email)) {
                    $link = rtrim((string) config('app.frontend_url', config('app.url')), '/').'/jobs/'.$job->slug;
                    Notification::route('mail', $person->email)->notify(new PaymentReminderNotification('person', $job->name, [$row], $link));
                    $whatsapp->toPerson($person, $job, $stage === 'overdue' ? 'mkr_pay_late' : 'mkr_pay_soon', [$job->name, $person->pay_by->format('j F Y')]);
                    $sent++;
                }
            }
            if (! $rows) {
                return;
            }

            $count = count($rows).(count($rows) === 1 ? ' payment' : ' payments');
            // The brand and agency on the job: who and when, no amounts.
            $blind = array_map(fn ($r) => ['left' => null] + $r, $rows);
            JobPerson::withoutGlobalScopes()->where('job_id', $job->id)->whereIn('part', Terms::PARTIES)->whereNotNull('email')->get()
                ->each(function (JobPerson $p) use ($job, $blind, $count, $whatsapp, &$sent) {
                    Notification::route('mail', $p->email)->notify(new PaymentReminderNotification('brand', $job->name, $blind));
                    $whatsapp->toPerson($p, $job, 'mkr_team_pay', [$job->name, $count]);
                    $sent++;
                });
            // The job's owners and editors: with the amounts.
            $link = rtrim((string) config('app.frontend_url', config('app.url')), '/').'/dashboard/payments';
            $team = DB::table(config('okjt.workspace.members_table'))->where(CurrentWorkspace::column(), $job->id)
                ->whereIn('role', [config('okjt.roles.owner'), 'editor'])->pluck('user_id');
            foreach (User::whereIn('id', $team)->get() as $user) {
                $user->notify(new PaymentReminderNotification('brand', $job->name, $rows, $link));
                $whatsapp->toUser($user, $job, 'mkr_team_pay', [$job->name, $count]);
                $sent++;
            }
        });

        $this->info("Payment reminders: {$sent} sent.");

        return self::SUCCESS;
    }
}
