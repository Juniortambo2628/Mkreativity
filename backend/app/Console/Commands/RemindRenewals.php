<?php

namespace App\Console\Commands;

use App\Models\Job;
use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\RenewalReminder;
use App\Models\User;
use App\Notifications\RenewalReminderNotification;
use App\Signing\Terms;
use App\Support\WhatsAppReminder;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * Daily: 30 days before a job's licence ends, remind both sides. The end
 * date and the renewal fee are the signed version's (what was agreed), not
 * the plan's. Each person paid on the job hears what renewing pays them;
 * the brand and agency hear what to decide; the job's owners and editors
 * also get the total. Once per end date: a renewed licence (a new end date)
 * is reminded again in its turn. Whoever asked for it hears on WhatsApp as
 * well, with no fees (App\Support\WhatsAppReminder).
 */
class RemindRenewals extends Command
{
    use NotifiesWorkspace;

    public const DAYS_BEFORE = 30;

    protected $signature = 'licences:remind-renewals';

    protected $description = 'Remind everyone on a job 30 days before its licence ends';

    public function handle(): int
    {
        $today = now(config('app.local_timezone'))->toDateString();
        $until = now(config('app.local_timezone'))->addDays(self::DAYS_BEFORE)->toDateString();
        $sent = 0;

        Job::where('status', 'active')->orderBy('id')->each(function (Job $job) use ($today, $until, &$sent) {
            $version = LicenceVersion::currentFor($job);
            $ends = $version?->terms['work']['usage_ends_on'] ?? null;
            if (! $ends || $ends < $today || $ends > $until) {
                return;
            }
            if (RenewalReminder::where('job_id', $job->id)->whereDate('ends_on', $ends)->exists()) {
                return;
            }
            $sent += $this->remind($job, $version, $ends);
        });

        $this->info("Renewal reminders: {$sent} sent.");

        return self::SUCCESS;
    }

    private function remind(Job $job, LicenceVersion $version, string $ends): int
    {
        $whatsapp = app(WhatsAppReminder::class);
        $about = [$job->name, Carbon::parse($ends)->format('j F Y')];
        $percent = $version->terms['work']['renewal_percent'] ?? null;
        $people = collect($version->terms['people']);
        $current = JobPerson::withoutGlobalScopes()->where('job_id', $job->id)->whereNotNull('email')->get()->keyBy('id');
        $emails = 0;

        $total = 0;
        foreach ($people as $p) {
            $fee = Terms::renewalFee($p, $percent);
            $total += $fee ?? 0;
            $to = $current->get($p['ref']);
            if (! $to || in_array($p['part'], Terms::PARTIES, true)) {
                continue;
            }
            Notification::route('mail', $to->email)->notify(new RenewalReminderNotification('person', $job->name, $ends, $percent, $fee));
            $whatsapp->toPerson($to, $job, 'mkr_renewal', $about);
            $emails++;
        }

        // The brand side: the brand and agency on the job (no fees), and the job's owners and editors (the total).
        foreach ($people->whereIn('part', Terms::PARTIES) as $p) {
            if ($to = $current->get($p['ref'])) {
                Notification::route('mail', $to->email)->notify(new RenewalReminderNotification('brand', $job->name, $ends, $percent));
                $whatsapp->toPerson($to, $job, 'mkr_team_renewal', $about);
                $emails++;
            }
        }
        $link = rtrim((string) config('app.frontend_url', config('app.url')), '/').'/dashboard/signing';
        $team = DB::table(config('okjt.workspace.members_table'))->where(CurrentWorkspace::column(), $job->id)
            ->whereIn('role', [config('okjt.roles.owner'), 'editor'])->pluck('user_id');
        foreach (User::whereIn('id', $team)->get() as $user) {
            $user->notify(new RenewalReminderNotification('brand', $job->name, $ends, $percent, $percent === null ? null : $total, $link));
            $whatsapp->toUser($user, $job, 'mkr_team_renewal', $about);
            $emails++;
        }

        RenewalReminder::create(['job_id' => $job->id, 'licence_version_id' => $version->id, 'ends_on' => $ends, 'emails' => $emails, 'sent_at' => now()]);
        CurrentWorkspace::run($job, fn () => $this->notifyAdmin(
            'RenewalReminded', 'Renewal reminder sent', 'The licence ends on '.$about[1].'. Everyone on the job has been reminded.', 'calendar-clock', ['link' => '/dashboard/signing'],
        ));

        return $emails;
    }
}
