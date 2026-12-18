<?php

namespace App\Notifications;

use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** The code someone signs a job's licence with. */
class SigningCodeNotification extends Notification
{
    public function __construct(public string $code, public string $jobName)
    {
    }

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $minutes = (int) config('okjt.auth.login_codes.minutes', 10);

        return (new MailMessage)
            ->subject("Your code to sign for {$this->jobName}")
            ->line("Use this code to open and sign your part of the {$this->jobName} licence:")
            ->line("**{$this->code}**")
            ->line("It works once, for {$minutes} minutes. If you didn’t ask for it, you can ignore this email.");
    }
}
