<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** A reminder to sign, sent by the job's owner or editor: the job's link, and nothing about anyone else. */
class SigningReminderNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(public string $jobName, public int $version, public string $link)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject("Your signature for {$this->jobName}")
            ->line("Version {$this->version} of the {$this->jobName} licence is waiting for your signature.")
            ->line('Open the job’s link, read your part and your fee, and sign with a code sent to this address. It takes a few minutes.')
            ->action('Read and sign', $this->link)
            ->line('If something in it isn’t right, tell the job’s owner before you sign.');
    }
}
