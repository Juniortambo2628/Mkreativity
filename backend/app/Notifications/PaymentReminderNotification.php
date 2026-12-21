<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Carbon;

/**
 * A pay-by reminder. Someone paid on the job hears about their own pay
 * only. The brand side gets the list: the brand and agency without amounts
 * (they see no one's fee), the job's owners and editors with them.
 * Mkreativity never holds or moves the money: the brand pays directly.
 */
class PaymentReminderNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @param  string  $side  'person' or 'brand'
     * @param  list<array{name: string, pay_by: string, stage: string, left: ?int}>  $rows  for a person, one row (theirs)
     */
    public function __construct(public string $side, public string $jobName, public array $rows, public ?string $link = null)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $day = fn (string $d) => Carbon::parse($d)->format('j F Y');
        $kes = fn (int $n) => 'KES '.number_format($n);

        if ($this->side === 'person') {
            $r = $this->rows[0];
            $amount = $r['left'] !== null ? $kes($r['left']) : 'Your pay';
            $mail = (new MailMessage)->subject($r['stage'] === 'overdue' ? "Your pay for {$this->jobName} is late" : "Your pay for {$this->jobName} is due on {$day($r['pay_by'])}");
            $mail->line($r['stage'] === 'overdue'
                ? "{$amount} for {$this->jobName} was due by {$day($r['pay_by'])}, and no payment has been recorded yet. The job’s owners have been told too."
                : "{$amount} for {$this->jobName} is due to reach you by {$day($r['pay_by'])}.");

            return $mail->line('The brand pays you directly; Mkreativity never holds the money. If you’ve been paid, tell the job’s owner so they can record it.')
                ->when($this->link, fn (MailMessage $m) => $m->action('Open the job', $this->link));
        }

        $late = collect($this->rows)->where('stage', 'overdue')->count();
        $mail = (new MailMessage)->subject($late ? "Payments for {$this->jobName} are late" : "Payments for {$this->jobName} are due soon");
        $mail->line($late ? 'These payments are past their pay-by date, or due within three days:' : 'These payments are due within three days:');
        foreach ($this->rows as $r) {
            $when = $r['stage'] === 'overdue' ? 'was due by '.$day($r['pay_by']) : 'is due by '.$day($r['pay_by']);
            $mail->line("{$r['name']}: ".($r['left'] !== null ? $kes($r['left']).' ' : '')."{$when}.");
        }

        return $mail->line('The brand pays each person directly. Once a payment is made, record it on the job’s Payments page.')
            ->when($this->link, fn (MailMessage $m) => $m->action('Open Payments', $this->link));
    }
}
