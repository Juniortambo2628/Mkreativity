<?php

namespace App\Http\Controllers\Api;

use App\Models\Job;
use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\Signature;
use App\Models\User;
use App\Notifications\SignedNotification;
use App\Signing\Canonical;
use App\Signing\Device;
use App\Signing\EmailCode;
use App\Signing\Terms;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;
use Throwable;

/**
 * Signing from the job's link (/j/{token}/sign), without an account:
 *
 *   POST /link/{token}/sign/code  { email, by? }           → a code to that address (or by: "sms", texted to their phone), if it's on the job
 *   POST /link/{token}/sign/open  { email, code }          → their document, its fingerprint, and a ticket
 *   POST /link/{token}/sign       { ticket, document_sha256, agree } → signed, with its proof record
 *
 * Signing quietly makes them an account with that (now proven) address, so
 * their work is waiting when they sign in. It doesn't sign them in or add
 * them to the job's team.
 */
class SigningController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    private const TICKET_MINUTES = 30;

    public function __construct(private EmailCode $method)
    {
    }

    public function code(Request $request, string $token): JsonResponse
    {
        $data = $request->validate(['email' => 'required|email|max:255', 'by' => 'nullable|in:email,sms']);
        [$job, $version] = $this->open($token);
        $by = $data['by'] ?? 'email';

        $person = $this->person($job, $data['email']);
        // Sent to those who've signed too: they can open the link again to read what they signed.
        if ($person) {
            $this->method->send($person, $version, $job->name, $request->ip(), $by);
        }

        return $this->successResponse(['email' => $data['email'], 'by' => $by], $by === 'sms'
            ? 'If that address is on this job with a phone number, a text is on its way. It can take a minute.'
            : 'If that address is on this job, a code is on its way. It can take a minute.');
    }

    public function show(Request $request, string $token): JsonResponse
    {
        $data = $request->validate(['email' => 'required|email', 'code' => 'required|string|max:20']);
        [$job, $version] = $this->open($token);

        $key = 'signing-code:'.$job->id.'|'.Str::lower($data['email']).'|'.$request->ip();
        if (RateLimiter::tooManyAttempts($key, 6)) {
            throw ValidationException::withMessages(['code' => ['Too many tries. Wait '.ceil(RateLimiter::availableIn($key) / 60).' minutes and ask for a new code.']]);
        }
        $person = $this->person($job, $data['email']);
        $sent = $person ? $this->method->check($person, $version, $data['code']) : null;
        if (! $sent) {
            RateLimiter::hit($key, 900);
            throw ValidationException::withMessages(['code' => ['That code isn’t right, or it has run out. Ask for a new one.']]);
        }
        RateLimiter::clear($key);

        $document = Terms::forSigner($version, $job->name, $person->id);
        if (! $document) {
            throw ValidationException::withMessages(['code' => ['You aren’t in this version of the licence yet. Ask the job’s owner to make a new one.']]);
        }
        $signed = $this->signed($version, $person);

        return $this->successResponse([
            'document' => $document,
            'document_sha256' => Canonical::sha256($document),
            'signed_at' => $signed?->signed_at,
            'ai_copies' => $signed?->ai_copies,
            'ticket' => $signed ? null : Crypt::encryptString(json_encode([
                'p' => $person->id, 'v' => $version->id, 'at' => now()->getTimestamp(),
                'x' => now()->addMinutes(self::TICKET_MINUTES)->getTimestamp(),
                'to' => EmailCode::sentTo($person, $sent),
                'by' => $sent->sent_by,
            ])),
        ]);
    }

    public function sign(Request $request, string $token): JsonResponse
    {
        $data = $request->validate([
            'ticket' => 'required|string',
            'document_sha256' => 'required|string|size:64',
            'agree' => 'accepted',
            'ai_copies' => 'boolean',
        ], ['agree.accepted' => 'Tick the box to say you agree.']);
        [$job, $version] = $this->open($token);

        $ticket = $this->ticket($data['ticket']);
        if (! $ticket) {
            return $this->errorResponse('Your code has run out. Ask for a new one to sign.', 419);
        }
        if ($ticket['v'] !== $version->id) {
            return $this->errorResponse('The licence changed while you were reading. Open your link again to read the new version.', 409);
        }
        $person = JobPerson::withoutGlobalScopes()->where('job_id', $job->id)->find($ticket['p']);
        $document = $person ? Terms::forSigner($version, $job->name, $person->id) : null;
        if (! $document) {
            return $this->notFoundResponse('You’re no longer on this job.');
        }
        $json = Canonical::json($document);
        if (! hash_equals(hash('sha256', $json), $data['document_sha256'])) {
            return $this->errorResponse('What you read isn’t the version on the job any more. Open your link again to read it.', 409);
        }

        // Their answer on AI copies, when they were asked: no unless they ticked yes.
        $aiCopies = Terms::asksAiCopies($document) ? (bool) ($data['ai_copies'] ?? false) : null;

        try {
            $signature = DB::transaction(function () use ($job, $version, $person, $document, $json, $ticket, $request, $aiCopies) {
                $user = $this->account($person);

                return Signature::withoutGlobalScopes()->create([
                    'job_id' => $job->id,
                    'licence_version_id' => $version->id,
                    'job_person_id' => $person->id,
                    'user_id' => $user->id,
                    'name' => $document['you']['name'],
                    'part' => $document['you']['part'],
                    'email' => $person->email,
                    'document' => $json,
                    'document_sha256' => hash('sha256', $json),
                    'method' => ($ticket['by'] ?? 'email') === 'sms' ? EmailCode::SMS_METHOD : EmailCode::METHOD,
                    'method_detail' => (($ticket['by'] ?? 'email') === 'sms' ? 'Code texted to ' : 'Code sent to ').$ticket['to'],
                    'verified_at' => now()->setTimestamp($ticket['at']),
                    'signed_at' => now(),
                    'ip' => $request->ip(),
                    'user_agent' => Str::limit((string) $request->userAgent(), 1000, ''),
                    'device' => Device::describe($request->userAgent()),
                    'ai_copies' => $aiCopies,
                ]);
            });
        } catch (UniqueConstraintViolationException) {
            return $this->errorResponse('You’ve already signed this version.', 409);
        }

        $signature->user?->notify(new SignedNotification($signature, $job->name, $version->number));
        CurrentWorkspace::run($job, fn () => $this->notifyAdmin(
            'LicenceSigned', 'Signed', "{$signature->name} signed version {$version->number} of the licence.", 'pen-line', ['link' => '/dashboard/signing'],
        ));

        return $this->createdResponse([
            'signed_at' => $signature->signed_at,
            'document_sha256' => $signature->document_sha256,
            'version' => $version->number,
            'ai_copies' => $signature->ai_copies,
        ], 'Signed. We’ve emailed you a note of it.');
    }

    /** The job behind the link and its version to sign, or a plain 404/422. */
    private function open(string $token): array
    {
        $job = Job::findByLinkToken($token);
        if (! $job || ! $job->isActive()) {
            abort($this->notFoundResponse('This link doesn’t open a job. Ask whoever sent it for a new one.'));
        }
        $version = LicenceVersion::currentFor($job);
        if (! $version) {
            abort($this->errorResponse('There’s nothing to sign on this job yet. The job’s owner will tell you when there is.', 422));
        }

        return [$job, $version];
    }

    private function person(Job $job, string $email): ?JobPerson
    {
        return JobPerson::withoutGlobalScopes()->where('job_id', $job->id)
            ->whereRaw('lower(email) = ?', [Str::lower(trim($email))])->orderBy('id')->first();
    }

    private function signed(LicenceVersion $version, JobPerson $person): ?Signature
    {
        return Signature::withoutGlobalScopes()->where('licence_version_id', $version->id)->where('job_person_id', $person->id)->first();
    }

    private function ticket(string $sealed): ?array
    {
        try {
            $ticket = json_decode(Crypt::decryptString($sealed), true);
        } catch (Throwable) {
            return null;
        }

        return is_array($ticket) && ($ticket['x'] ?? 0) >= now()->getTimestamp() ? $ticket : null;
    }

    /** Their account: found by the address they just proved, or quietly made. */
    private function account(JobPerson $person): User
    {
        $email = Str::lower(trim($person->email));
        $user = User::whereRaw('lower(email) = ?', [$email])->first();
        if (! $user) {
            $user = User::create(['name' => $person->name, 'email' => $email, 'password' => Str::random(64)]);
        }
        if (! $user->email_verified_at) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }
        if ($person->user_id !== $user->id) {
            $person->forceFill(['user_id' => $user->id])->saveQuietly();
        }

        return $user;
    }
}
