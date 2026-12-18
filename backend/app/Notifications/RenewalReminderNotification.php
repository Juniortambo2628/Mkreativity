<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Carbon;

/**
 * The reminder 30 days before a licence ends. Someone on the job hears what
 * renewing pays them; the brand side hears what to decide, and those who
 * may see the job's fees get the total.
 */
class RenewalReminderNotification extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @param  string  $side  'person' (paid on the job) or 'brand' (the brand, the agency, the job's owners and editors)
     * @param  int|null  $fee  for a person: what renewing pays them; for the brand side: the total, or null when not shown
     */
    public function __construct(
        public string $side,
        public string $jobName,
        public string $endsOn,
        public ?int $percent,
        public ?int $fee = null,
        public ?string $link = null,
    ) {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $ends = Carbon::parse($this->endsOn)->format('j F Y');
        $kes = fn (int $n) => 'KES '.number_format($n);
        $mail = (new MailMessage)->subject("The {$this->jobName} licence ends on {$ends}");

        if ($this->side === 'person') {
            $mail->line("Your licence for {$this->jobName} ends on {$ends}. After that, the work comes down unless the brand renews it.");
            $mail->line($this->fee !== null
                ? "If they renew, you’re paid again: {$kes($this->fee)}, {$this->percent}% of your whole fee, as agreed."
                : 'No renewal fee was agreed in the licence, so a renewal is agreed afresh.');

            return $mail->line('You don’t need to do anything now. You’ll be asked to sign if it’s renewed.');
        }

        $mail->line("The licence for {$this->jobName} ends on {$ends}. Before then, renew it and pay everyone again, or take the work down.");
        if ($this->percent !== null) {
            $mail->line("The renewal fee agreed is {$this->percent}% of each person’s whole fee (day rate and usage fee)".($this->fee !== null ? ", {$kes($this->fee)} in all." : '.'));
        }
        if ($this->link) {
            $mail->action('Open the job', $this->link);
        }

        return $mail->line('Mkreativity never holds money: you pay each person directly.');
    }
}
