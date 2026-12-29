<?php

namespace App\Privacy;

use App\Models\JobPerson;
use App\Models\User;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Okjt\Kit\Privacy\Eraser;
use Okjt\Kit\Privacy\ErasureRequest;

/**
 * Someone's details, deleted at their request (the kit's privacy module runs
 * this after its own ContactMessageEraser, in one transaction).
 *
 * Found by their email or phone: their account, and every place they are on a
 * job, across all jobs. Their name, email, phone, M-Pesa and WhatsApp numbers go, with
 * the history of those changes, their sign-in codes, tokens, sessions and
 * notifications, and the messages sent to them.
 *
 * Kept, and said so in the outcome: the signatures and licence versions they
 * are on. A version freezes the plan and a signature keeps its proof record
 * (CLAUDE.md, "Never change either"), so the brand, the agency and the others
 * on the job can still show what was agreed.
 * They are kept until seven years after the licence ends (Kevin, 21
 * December 2026); then SignedLicencesRetention clears them, for everyone.
 * TODO(legal review): the words the person is given about it.
 *
 * Everything is written with DB::table, so the revisions don't keep a copy.
 */
class PeopleEraser implements Eraser
{
    public const REMOVED = 'Removed at their request';

    public function erase(ErasureRequest $request): ?string
    {
        $email = $request->email ? Str::lower(trim($request->email)) : null;
        $phone = self::phoneKey($request->phone);
        if (! $email && ! $phone) {
            return null;
        }

        $userIds = $email ? DB::table('users')->whereRaw('lower(email) = ?', [$email])->pluck('id')->all() : [];
        $people = $this->people($email, $phone, $userIds);
        $lines = [];
        // Messages are logged by phone, so gather every phone of theirs before it goes.
        $phones = array_filter([$phone]);
        foreach (DB::table('job_people')->whereIn('id', array_keys($people))->pluck('phone') as $p) {
            $phones[] = self::phoneKey($p);
        }
        // Asked by phone alone, a WhatsApp number that matches comes off; the account it's on stays.
        $numbers = 0;
        foreach (DB::table('users')->whereNotNull('whatsapp_number')->get(['id', 'whatsapp_number']) as $u) {
            $key = self::phoneKey(self::decrypt($u->whatsapp_number));
            if (in_array($u->id, $userIds)) {
                $phones[] = $key;
            } elseif ($phone && $key === $phone) {
                DB::table('users')->where('id', $u->id)->update(['whatsapp_number' => null, 'whatsapp_agreed_at' => null, 'updated_at' => now()]);
                $numbers++;
            }
        }
        $phones = array_unique(array_filter($phones));
        if ($numbers) {
            $lines[] = 'their number taken off WhatsApp reminders';
        }

        if ($people) {
            self::clearPeople(array_keys($people));

            $jobs = count(array_unique($people));
            $lines[] = 'their details taken off '.$jobs.' '.($jobs === 1 ? 'job' : 'jobs');
        }

        foreach ($userIds as $id) {
            DB::table('personal_access_tokens')->where('tokenable_type', (new User)->getMorphClass())->where('tokenable_id', $id)->delete();
            DB::table('sessions')->where('user_id', $id)->delete();
            DB::table('login_codes')->where('user_id', $id)->delete();
            DB::table('notifications')->where('notifiable_type', (new User)->getMorphClass())->where('notifiable_id', $id)->delete();
            // What they said about a job's mood board goes with them.
            DB::table('job_mood_comments')->where('user_id', $id)->delete();
            DB::table('job_mood_likes')->where('user_id', $id)->delete();
            DB::table('users')->where('id', $id)->update([
                'name' => self::REMOVED,
                'email' => 'removed-'.$id.'@erased.invalid',
                'email_verified_at' => null,
                'password' => Hash::make(Str::random(40)),
                'remember_token' => null,
                'two_factor_secret' => null,
                'two_factor_recovery_codes' => null,
                'two_factor_confirmed_at' => null,
                'kra_pin' => null,
                'whatsapp_number' => null,
                'whatsapp_agreed_at' => null,
                'current_module' => null,
                'current_path' => null,
                'updated_at' => now(),
            ]);
        }
        if ($userIds) {
            $lines[] = 'their account closed';
            $alone = $this->jobsOnlyTheyRun($userIds);
            if ($alone) {
                $lines[] = $alone.' '.($alone === 1 ? 'job' : 'jobs').' they ran now '.($alone === 1 ? 'has' : 'have').' no owner: add one from the console';
            }
        }

        if ($email) {
            DB::table('password_reset_tokens')->whereRaw('lower(email) = ?', [$email])->delete();
            $reports = DB::table('misuse_reports')->whereRaw('lower(email) = ?', [$email])->update(['email' => null, 'updated_at' => now()]);
            if ($reports) {
                $lines[] = 'their email taken off '.$reports.' '.($reports === 1 ? 'report' : 'reports').' of misuse';
            }
        }
        $sent = DB::table('okjt_message_log')->where(function ($q) use ($email, $phones) {
            if ($email) {
                $q->orWhereRaw('lower(recipient) = ?', [$email]);
            }
            foreach ($phones as $phone) {
                $q->orWhere('recipient', 'like', '%'.$phone);
            }
        })->delete();
        if ($sent) {
            $lines[] = $sent.' '.($sent === 1 ? 'message' : 'messages').' sent to them deleted';
        }

        $signed = DB::table('signatures')->where(function ($q) use ($email, $people) {
            if ($email) {
                $q->orWhereRaw('lower(email) = ?', [$email]);
            }
            if ($people) {
                $q->orWhereIn('job_person_id', array_keys($people));
            }
        })->count();
        if ($signed) {
            $lines[] = $signed.' '.($signed === 1 ? 'signature' : 'signatures').' kept as signed, with '.($signed === 1 ? 'its' : 'their').' proof record, until seven years after the licence ends';
        }

        return $lines ? Str::ucfirst(implode('; ', $lines)) : null;
    }

    /**
     * Take these people's details off their jobs: name, email, phone and
     * M-Pesa number, with that history, their signing codes, and the contact
     * on set if it was them. Their fees and payments stay.
     */
    public static function clearPeople(array $ids): void
    {
        if (! $ids) {
            return;
        }
        DB::table('job_people')->whereIn('id', $ids)->update([
            'name' => self::REMOVED, 'email' => null, 'phone' => null, 'mpesa_number' => null,
            'user_id' => null, 'updated_at' => now(),
        ]);
        DB::table('job_briefs')->whereIn('on_set_contact_id', $ids)->update(['on_set_contact_id' => null]);
        DB::table('signing_codes')->whereIn('job_person_id', $ids)->delete();
        DB::table('revisions')->where('subject_type', (new JobPerson)->getMorphClass())->whereIn('subject_id', $ids)->delete();
    }

    /** The job people this request is about: [id => job id]. */
    private function people(?string $email, ?string $phone, array $userIds): array
    {
        $found = [];
        DB::table('job_people')->select('id', 'job_id', 'email', 'phone', 'mpesa_number', 'user_id')
            ->where('name', '!=', self::REMOVED)->orderBy('id')
            ->each(function ($p) use (&$found, $email, $phone, $userIds) {
                $match = ($email && $p->email && Str::lower(trim($p->email)) === $email)
                    || ($p->user_id && in_array($p->user_id, $userIds))
                    || ($phone && (self::phoneKey($p->phone) === $phone || self::phoneKey(self::decrypt($p->mpesa_number)) === $phone));
                if ($match) {
                    $found[$p->id] = $p->job_id;
                }
            });

        return $found;
    }

    /** Jobs where every owner is someone being erased. */
    private function jobsOnlyTheyRun(array $userIds): int
    {
        return DB::table('job_user')->where('role', 'owner')->whereIn('user_id', $userIds)->pluck('job_id')->unique()
            ->filter(fn ($job) => ! DB::table('job_user')->where('job_id', $job)->where('role', 'owner')->whereNotIn('user_id', $userIds)->exists())
            ->count();
    }

    /** The last nine digits, so "0712 345 678" and "+254712345678" match. */
    public static function phoneKey(?string $phone): ?string
    {
        $digits = preg_replace('/\D/', '', (string) $phone);

        return strlen($digits) >= 9 ? substr($digits, -9) : null;
    }

    private static function decrypt(?string $value): ?string
    {
        try {
            return $value ? Crypt::decryptString($value) : null;
        } catch (\Throwable) {
            return null;
        }
    }
}
