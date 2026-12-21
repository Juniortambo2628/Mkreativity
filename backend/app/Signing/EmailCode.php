<?php

namespace App\Signing;

use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\SigningCode;
use App\Notifications\SigningCodeNotification;
use App\Support\KenyanPhone;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Okjt\Kit\Messaging\MessageLog;
use Okjt\Kit\Messaging\Sms\Sms;
use Throwable;

/**
 * How a signer proves who they are, for now: a six-digit code sent to the
 * email address the job's owner gave for them, or, if they choose and texts
 * are on (the kit's `sms` switch and its provider), texted to the phone the
 * job has for them. Only its hash is kept; it works once, for
 * okjt.auth.login_codes.minutes. A text's code is blanked in the message log.
 *
 * TODO(legal review): an accredited advanced e-signature provider may take
 * this step's place. A provider would be another class with send() and
 * check(), and its name in a signature's `method`; the proof record and the
 * fingerprint stay the same.
 */
class EmailCode
{
    public const METHOD = 'email-code';

    public const SMS_METHOD = 'sms-code';

    public function __construct(private Sms $sms)
    {
    }

    /** Texts can be offered: the switch is on and the provider is set up. */
    public function textsReady(): bool
    {
        return $this->sms->isReady();
    }

    /** The phone a text would go to, if they have one we can text. */
    public static function textable(JobPerson $person): ?string
    {
        return Sms::number($person->phone);
    }

    /** $by is "email" or "sms"; a text goes only when texts are ready and they have a phone. */
    public function send(JobPerson $person, LicenceVersion $version, string $jobName, ?string $ip, string $by = 'email'): void
    {
        if ($by === 'sms' && (! $this->textsReady() || ! self::textable($person))) {
            return;
        }
        $recent = SigningCode::where('job_person_id', $person->id)->where('created_at', '>', now()->subMinute())->exists();
        if ($recent) {
            return;
        }
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        SigningCode::create([
            'job_person_id' => $person->id,
            'licence_version_id' => $version->id,
            'code_hash' => Hash::make($code),
            'sent_by' => $by,
            'expires_at' => now()->addMinutes((int) config('okjt.auth.login_codes.minutes', 10)),
            'requested_ip' => $ip,
        ]);
        if ($by === 'sms') {
            $this->text($person, $code, $jobName);
        } else {
            Notification::route('mail', $person->email)->notify(new SigningCodeNotification($code, $jobName));
        }
    }

    private function text(JobPerson $person, string $code, string $jobName): void
    {
        $minutes = (int) config('okjt.auth.login_codes.minutes', 10);
        $body = fn (string $c) => "Your Mkreativity code to sign for {$jobName}: {$c}. It works once, for {$minutes} minutes. If you didn't ask for it, ignore this text.";
        try {
            $this->sms->send($person->phone, $body($code), 'signing_code', $person);
        } catch (Throwable $e) {
            Log::warning('Signing code text not sent: '.$e->getMessage());
        } finally {
            // The kit keeps every text's body for a year; a code never stays in it.
            MessageLog::where('event', 'signing_code')->where('subject_id', $person->id)->where('body', $body($code))
                ->update(['body' => $body('••••••')]);
        }
    }

    /** Uses up the code: the code they were sent, if it was right, or null. */
    public function check(JobPerson $person, LicenceVersion $version, string $code): ?SigningCode
    {
        $sent = SigningCode::where('job_person_id', $person->id)->where('licence_version_id', $version->id)
            ->whereNull('used_at')->latest('id')->first();
        if (! $sent || ! $sent->expires_at->isFuture() || ! Hash::check(preg_replace('/\D/', '', $code), $sent->code_hash)) {
            return null;
        }
        $sent->forceFill(['used_at' => now()])->save();

        return $sent;
    }

    /** Where the code went, with most of it hidden, for the proof record. */
    public static function sentTo(JobPerson $person, SigningCode $sent): string
    {
        return $sent->sent_by === 'sms' ? (string) KenyanPhone::masked($person->phone) : self::masked($person->email);
    }

    /** The address, with most of it hidden: a•••@example.com. */
    public static function masked(string $email): string
    {
        [$name, $domain] = array_pad(explode('@', $email, 2), 2, '');

        return mb_substr($name, 0, 1).'•••@'.$domain;
    }
}
