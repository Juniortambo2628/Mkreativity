<?php

namespace App\Notifications;

use App\Models\Signature;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** The signer's own note of what they signed: the version, when, and its fingerprint. */
class SignedNotification extends Notification
{
    public function __construct(public Signature $signature, public string $jobName, public int $version)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $when = $this->signature->signed_at->timezone(config('app.local_timezone'))->format('j F Y, H:i');

        // TODO(legal review): how the signed licence itself is issued (and by whom) waits on the review.
        return (new MailMessage)
            ->subject("You signed for {$this->jobName}")
            ->line("You signed version {$this->version} of the {$this->jobName} licence on {$when}.")
            ->when($this->signature->ai_copies !== null, fn (MailMessage $m) => $m->line($this->signature->ai_copies
                ? 'You said yes to AI copies of your face or voice.'
                : 'You said no to AI copies of your face or voice.'))
            ->line('Its fingerprint (SHA-256) is:')
            ->line($this->signature->document_sha256)
            ->line('Keep this email: the fingerprint shows exactly what you agreed to.');
    }
}
