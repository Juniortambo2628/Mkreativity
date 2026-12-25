<?php

namespace App\Http\Controllers\Api;

use App\Billing\PlanRules;
use App\Models\Extra;
use App\Models\Job;
use App\Models\JobPerson;
use App\Console\Commands\RemindRenewals;
use App\Models\LicenceVersion;
use App\Models\RenewalReminder;
use App\Models\Brief;
use App\Models\Signature;
use App\Models\SigningReminder;
use App\Notifications\SigningReminderNotification;
use Illuminate\Support\Facades\Notification;
use App\Signing\Canonical;
use App\Signing\LicenceNumber;
use App\Signing\Terms;
use App\Support\WhatsAppReminder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * The job's licence in the dashboard: its versions, who has signed which,
 * and each signature's proof record.
 *
 *   GET  /licence                         the current version, everyone's signing, older versions
 *   POST /licence                         freeze the plan as a new version (owners and editors)
 *   POST /licence/renew                   renew the signed licence to a new end date (owners and editors)
 *   POST /licence/remind                  email the job's link to everyone still to sign, once a day each (owners and editors)
 *   GET  /licence/signatures/{signature}  a proof record (owners and editors)
 */
class LicenceController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    public function index(): JsonResponse
    {
        $job = $this->job();
        $current = LicenceVersion::with('maker:id,name')->latest('number')->first();
        [$terms, $waiting] = Terms::fromPlan($job);
        $signatures = $current ? $current->signatures()->get()->keyBy('job_person_id') : collect();
        $inVersion = collect($current?->terms['people'] ?? [])->pluck('ref');
        $reminded = $current ? SigningReminder::where('licence_version_id', $current->id)->selectRaw('job_person_id, max(sent_at) as at')
            ->groupBy('job_person_id')->pluck('at', 'job_person_id') : collect();

        return $this->successResponse([
            'current' => $current ? [
                'number' => $current->number,
                // Its public number, for the licence check (/verify).
                'licence_number' => LicenceNumber::for($current),
                'sha256' => $current->sha256,
                'made_at' => $current->created_at,
                'made_by' => $current->maker?->name,
                'out_of_date' => ! $terms || Canonical::sha256($terms) !== $current->terms_sha256,
                'placeholder_wording' => ($current->terms['wording']['status'] ?? null) === 'placeholder',
            ] : null,
            'people' => JobPerson::orderBy('id')->get()->map(fn (JobPerson $p) => [
                'id' => $p->id,
                'name' => $p->name,
                'part' => $p->part,
                'role' => $p->role,
                'has_email' => filled($p->email),
                'in_version' => $inVersion->contains($p->id),
                'signature' => ($s = $signatures->get($p->id)) ? ['id' => $s->id, 'signed_at' => $s->signed_at, 'ai_copies' => $s->ai_copies] : null,
                'reminded_at' => isset($reminded[$p->id]) ? Carbon::parse($reminded[$p->id], 'UTC')->toIso8601String() : null,
            ]),
            'versions' => LicenceVersion::withCount('signatures')->latest('number')->get(['id', 'number', 'sha256', 'created_at'])
                ->map(fn ($v) => ['number' => $v->number, 'sha256' => $v->sha256, 'made_at' => $v->created_at, 'signatures' => $v->signatures_count]),
            'renewal' => $this->renewal($current),
            // Why a version can't be made yet (the brief, the people, or extras still open), or null.
            'waiting_on' => $waiting,
            'extras_open' => Extra::where('status', '!=', 'clear')->count(),
            'can_make' => $this->canWrite(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $job = $this->job();
        [$terms, $why] = Terms::fromPlan($job);
        if (! $terms) {
            return $this->errorResponse($why, 422);
        }
        $current = LicenceVersion::latest('number')->first();
        $termsSha = Canonical::sha256($terms);
        if ($current && $current->terms_sha256 === $termsSha) {
            return $this->errorResponse("Nothing has changed since version {$current->number}.", 422);
        }
        $version = $this->makeVersion($job, $terms, $current, $request->user()->id);
        $number = $version->number;

        return $this->createdResponse(
            ['number' => $version->number, 'sha256' => $version->sha256],
            $current ? "Version {$number} is ready. Everyone signs this one; the earlier signatures stay on record." : 'Version 1 is ready. Send everyone the job’s link to sign.',
        );
    }

    /**
     * Remind everyone on the current version who hasn't signed: an email with
     * the job's link. Someone reminded in the last day is left for now, and
     * someone with no email can't be reached; the answer says how many of each.
     */
    public function remind(Request $request): JsonResponse
    {
        if (! $this->canWrite()) {
            return $this->errorResponse('Only the job’s owners and editors can send reminders.', 403);
        }
        $job = $this->job();
        PlanRules::ensureFeature($job, 'sign_reminders');
        $current = LicenceVersion::latest('number')->first();
        if (! $current) {
            return $this->errorResponse('There’s nothing to sign yet. Make version 1 first.', 422);
        }
        $signed = $current->signatures()->pluck('job_person_id');
        $waiting = JobPerson::whereIn('id', collect($current->terms['people'])->pluck('ref'))->whereNotIn('id', $signed->filter())->get();
        if ($waiting->isEmpty()) {
            return $this->errorResponse("Everyone has signed version {$current->number}.", 422);
        }

        $recent = SigningReminder::where('licence_version_id', $current->id)->where('sent_at', '>', now()->subDay())->pluck('job_person_id');
        $link = rtrim((string) config('app.frontend_url', config('app.url')), '/').'/j/'.$job->linkToken().'/sign';
        $sent = 0;
        foreach ($waiting as $person) {
            if (! filled($person->email) || $recent->contains($person->id)) {
                continue;
            }
            Notification::route('mail', $person->email)->notify(new SigningReminderNotification($job->name, $current->number, $link));
            app(WhatsAppReminder::class)->toPerson($person, $job, 'mkr_sign', [$job->name, $current->number]);
            SigningReminder::create(['job_id' => $job->id, 'licence_version_id' => $current->id, 'job_person_id' => $person->id, 'sent_by' => $request->user()->id, 'sent_at' => now()]);
            $sent++;
        }
        $noEmail = $waiting->filter(fn ($p) => ! filled($p->email))->count();
        $later = $waiting->filter(fn ($p) => filled($p->email) && $recent->contains($p->id))->count();

        $parts = [$sent ? ($sent === 1 ? 'Reminded 1 person.' : "Reminded {$sent} people.") : 'Nobody to remind just now.'];
        if ($later) {
            $parts[] = ($later === 1 ? '1 was' : "{$later} were").' reminded in the last day, so they’re left for now.';
        }
        if ($noEmail) {
            $parts[] = ($noEmail === 1 ? '1 has' : "{$noEmail} have").' no email: add one on People and fees.';
        }

        return $this->successResponse(['sent' => $sent, 'later' => $later, 'no_email' => $noEmail], implode(' ', $parts));
    }

    /**
     * Renew the signed licence in one step: the usage runs on from the day
     * after it ends to the new end date, each person on it is owed their
     * renewal fee (the brief's percent of their day rate and usage fee),
     * due on the first day of the new period, and a new version is made for
     * everyone to sign from the job's link. Only a licence everyone has
     * signed, whose plan hasn't changed since, can be renewed.
     */
    public function renew(Request $request): JsonResponse
    {
        if (! $this->canWrite()) {
            return $this->errorResponse('Only the job’s owners and editors can renew the licence.', 403);
        }
        $job = $this->job();
        PlanRules::ensureFeature($job, 'renew');
        $current = LicenceVersion::latest('number')->first();
        if (! $current) {
            return $this->errorResponse('There’s no licence to renew yet. Make version 1 first.', 422);
        }
        $work = $current->terms['work'];
        $people = collect($current->terms['people']);
        $signed = $current->signatures()->count();
        if ($signed < $people->count()) {
            return $this->errorResponse("Everyone signs version {$current->number} before it can be renewed: {$signed} of {$people->count()} have.", 422);
        }
        if (($work['renewal_percent'] ?? null) === null) {
            return $this->errorResponse('The brief has no renewal fee yet. Add it on Brief and usage, make a new version, and have everyone sign it first.', 422);
        }
        if (empty($work['usage_ends_on'])) {
            return $this->errorResponse('The licence has no end date, so there’s nothing to renew.', 422);
        }
        [$terms] = Terms::fromPlan($job);
        if (! $terms || Canonical::sha256($terms) !== $current->terms_sha256) {
            return $this->errorResponse("The plan has changed since version {$current->number}. Make a new version for that, or undo the change, then renew.", 422);
        }
        $starts = Carbon::parse($work['usage_ends_on'])->addDay()->toDateString();
        $data = $request->validate(
            ['ends_on' => ['required', 'date', 'after:'.$starts]],
            ['ends_on.after' => 'The new end date comes after '.Carbon::parse($starts)->format('j F Y').', when the renewal starts.']
        );

        $version = DB::transaction(function () use ($job, $current, $people, $work, $starts, $data, $request) {
            Brief::firstOrFail()->update(['usage_starts_on' => $starts, 'usage_ends_on' => $data['ends_on']]);
            foreach ($people as $p) {
                $person = JobPerson::find($p['ref']);
                if ($person) {
                    $person->forceFill([
                        'renewal_fees' => $person->renewal_fees + (int) Terms::renewalFee($p, $work['renewal_percent']),
                        'pay_by' => $starts,
                    ])->save();
                }
            }
            [$terms] = Terms::fromPlan($job->fresh());

            return $this->makeVersion($job, $terms, $current, $request->user()->id);
        });

        return $this->createdResponse(
            ['number' => $version->number, 'sha256' => $version->sha256, 'starts_on' => $starts, 'ends_on' => $data['ends_on']],
            "Version {$version->number} renews the licence to ".Carbon::parse($data['ends_on'])->format('j F Y').'. Everyone signs it from the job’s link.',
        );
    }

    /** Freeze $terms as the next version, and tell the team it's ready to sign. */
    private function makeVersion(Job $job, array $terms, ?LicenceVersion $current, int $by): LicenceVersion
    {
        $number = ($current->number ?? 0) + 1;
        $version = LicenceVersion::create([
            'number' => $number,
            'terms' => $terms,
            'terms_sha256' => Canonical::sha256($terms),
            'sha256' => Canonical::sha256(Terms::versionDocument($job->name, $number, $terms)),
            'created_by' => $by,
        ]);
        $this->notifyAdmin('LicenceVersionMade', 'Ready to sign', "Version {$number} of the licence is ready to sign.", 'file-signature', ['link' => '/dashboard/signing']);

        return $version;
    }

    public function proof(Signature $signature): JsonResponse
    {
        if (! $this->canWrite()) {
            return $this->errorResponse('Only the job’s owners and editors can see proof records.', 403);
        }
        $version = $signature->version;

        return $this->successResponse([
            'name' => $signature->name,
            'part' => $signature->part,
            'email' => $signature->email,
            'version' => $version->number,
            'version_sha256' => $version->sha256,
            'document_sha256' => $signature->document_sha256,
            'intact' => $signature->isIntact(),
            'method' => $signature->method,
            'method_detail' => $signature->method_detail,
            'verified_at' => $signature->verified_at,
            'signed_at' => $signature->signed_at,
            'ip' => $signature->ip,
            'device' => $signature->device,
            'user_agent' => $signature->user_agent,
        ]);
    }

    /** When the signed licence ends, the renewal fee agreed, and when everyone is (or was) reminded. */
    private function renewal(?LicenceVersion $current): ?array
    {
        $ends = $current?->terms['work']['usage_ends_on'] ?? null;
        if (! $ends) {
            return null;
        }
        $sent = RenewalReminder::where('job_id', $current->job_id)->whereDate('ends_on', $ends)->first();

        return [
            'ends_on' => $ends,
            // The renewal starts the day after; Renew is offered once everyone has signed.
            'starts_on' => Carbon::parse($ends)->addDay()->toDateString(),
            'all_signed' => $current->signatures()->count() >= count($current->terms['people']),
            'percent' => $current->terms['work']['renewal_percent'] ?? null,
            'remind_on' => Carbon::parse($ends)->subDays(RemindRenewals::DAYS_BEFORE)->toDateString(),
            'reminded_at' => $sent?->sent_at,
        ];
    }

    private function canWrite(): bool
    {
        return in_array(request()->user()?->role, ['owner', 'editor'], true);
    }

    private function job(): Job
    {
        return CurrentWorkspace::get();
    }
}
