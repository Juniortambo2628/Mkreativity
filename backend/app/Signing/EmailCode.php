<?php

namespace App\Signing;

use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\SigningCode;
use App\Notifications\SigningCodeNotification;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;

/**
 * How a signer proves who they are, for now: a six-digit code sent to the
 * email address the job's owner gave for them. Only its hash is kept; it
 * works once, for okjt.auth.login_codes.minutes.
 *
 * TODO(legal review): an accredited advanced e-signature provider may take
 * this step's place. A provider would be another class with send() and
 * check(), and its name in a signature's `method`; the proof record and the
 * fingerprint stay the same.
 */
class EmailCode
{
    public const METHOD = 'email-code';

    public function send(JobPerson $person, LicenceVersion $version, string $jobName, ?string $ip): void
    {
        $recent = SigningCode::where('job_person_id', $person->id)->where('created_at', '>', now()->subMinute())->exists();
        if ($recent) {
            return;
        }
        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        SigningCode::create([
            'job_person_id' => $person->id,
            'licence_version_id' => $version->id,
            'code_hash' => Hash::make($code),
            'expires_at' => now()->addMinutes((int) config('okjt.auth.login_codes.minutes', 10)),
            'requested_ip' => $ip,
        ]);
        Notification::route('mail', $person->email)->notify(new SigningCodeNotification($code, $jobName));
    }

    /** Uses up the code and says whether it was right. */
    public function check(JobPerson $person, LicenceVersion $version, string $code): bool
    {
        $sent = SigningCode::where('job_person_id', $person->id)->where('licence_version_id', $version->id)
            ->whereNull('used_at')->latest('id')->first();
        if (! $sent || ! $sent->expires_at->isFuture() || ! Hash::check(preg_replace('/\D/', '', $code), $sent->code_hash)) {
            return false;
        }
        $sent->forceFill(['used_at' => now()])->save();

        return true;
    }

    /** The address, with most of it hidden: a•••@example.com. */
    public static function masked(string $email): string
    {
        [$name, $domain] = array_pad(explode('@', $email, 2), 2, '');

        return mb_substr($name, 0, 1).'•••@'.$domain;
    }
}
