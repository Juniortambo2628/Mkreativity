<?php

namespace App\Notifications;

use App\Models\MisuseReport;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** To the job's owners: someone checking the licence saw the work running where it may not. */
class MisuseReportNotification extends Notification
{
    public function __construct(public MisuseReport $report, public string $jobName, public string $number, public string $status, public string $link)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $how = [
            'valid' => 'The licence is in force, so check the work runs only where and how it allows.',
            'unsigned' => 'Not everyone has signed this licence yet, so the work shouldn’t be running.',
            'ended' => 'This licence has ended, so the work shouldn’t be running unless it was renewed.',
            'not_started' => 'This licence hasn’t started yet, so the work shouldn’t be running.',
            'replaced' => 'A newer version replaced this licence: check which one the work runs under.',
        ][$this->status] ?? null;

        return (new MailMessage)
            ->subject("Someone reported the {$this->jobName} work")
            ->line("Someone checking licence {$this->number} saw the work here:")
            ->line($this->report->where)
            ->when($this->report->note, fn (MailMessage $m) => $m->line('What they said: '.$this->report->note))
            ->when($how, fn (MailMessage $m) => $m->line($how))
            ->line($this->report->email
                ? "You can answer them at {$this->report->email}."
                : 'They didn’t leave an email, so there’s no one to answer.')
            ->action('Open the job', $this->link)
            ->line('Mkreativity passes reports on as they come; it doesn’t check them.');
    }
}
