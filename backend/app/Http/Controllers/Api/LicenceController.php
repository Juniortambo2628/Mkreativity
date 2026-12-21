<?php

namespace App\Http\Controllers\Api;

use App\Models\Extra;
use App\Models\Job;
use App\Models\JobPerson;
use App\Console\Commands\RemindRenewals;
use App\Models\LicenceVersion;
use App\Models\RenewalReminder;
use App\Models\Signature;
use App\Signing\Canonical;
use App\Signing\LicenceNumber;
use App\Signing\Terms;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Routing\Controller;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * The job's licence in the dashboard: its versions, who has signed which,
 * and each signature's proof record.
 *
 *   GET  /licence                         the current version, everyone's signing, older versions
 *   POST /licence                         freeze the plan as a new version (owners and editors)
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
        $number = ($current->number ?? 0) + 1;
        $version = LicenceVersion::create([
            'number' => $number,
            'terms' => $terms,
            'terms_sha256' => $termsSha,
            'sha256' => Canonical::sha256(Terms::versionDocument($job->name, $number, $terms)),
            'created_by' => $request->user()->id,
        ]);
        $this->notifyAdmin('LicenceVersionMade', 'Ready to sign', "Version {$number} of the licence is ready to sign.", 'file-signature', ['link' => '/dashboard/signing']);

        return $this->createdResponse(
            ['number' => $version->number, 'sha256' => $version->sha256],
            $current ? "Version {$number} is ready. Everyone signs this one; the earlier signatures stay on record." : 'Version 1 is ready. Send everyone the job’s link to sign.',
        );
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
