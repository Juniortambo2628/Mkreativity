<?php

namespace App\Support;

use App\Models\Job;
use App\Models\JobPerson;
use App\Models\User;
use Illuminate\Support\Str;
use InvalidArgumentException;
use Okjt\Kit\Messaging\WhatsApp\WhatsApp;

/**
 * A reminder on WhatsApp as well as by email, only to someone who asked for
 * it: they gave their own number and said yes (PUT /work/whatsapp). The
 * phone an owner typed for them is never used. Nothing goes until the
 * kit's `whatsapp` switch is on and Meta's number is set up. The words are
 * config/whatsapp.php's; the kit sends them in the background and logs them.
 */
class WhatsAppReminder
{
    public function __construct(private WhatsApp $whatsapp)
    {
    }

    public function isReady(): bool
    {
        return $this->whatsapp->isReady();
    }

    /** To someone on a job: their account, or the one with their email that has proved it's theirs. */
    public function toPerson(JobPerson $person, Job $job, string $template, array $values): bool
    {
        $user = $person->user_id
            ? User::find($person->user_id)
            : (filled($person->email) ? User::whereRaw('lower(email) = ?', [Str::lower(trim($person->email))])->first() : null);

        return $this->toUser($user, $job, $template, $values);
    }

    public function toUser(?User $user, Job $job, string $template, array $values): bool
    {
        if (! $user?->email_verified_at || ! $user->whatsapp_agreed_at || ! $user->whatsapp_number || ! $this->isReady()) {
            return false;
        }
        $this->whatsapp->queue($user->whatsapp_number, $template, $values, $template, $job, self::words($template, $values));

        return true;
    }

    /** The message as they read it. */
    public static function words(string $template, array $values): string
    {
        $body = config("whatsapp.templates.{$template}.body") ?? throw new InvalidArgumentException("No WhatsApp template {$template}.");
        foreach (array_values($values) as $i => $value) {
            $body = str_replace('{{'.($i + 1).'}}', (string) $value, $body);
        }

        return $body;
    }
}
