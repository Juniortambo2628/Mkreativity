<?php

namespace App\Http\Controllers\Api;

use App\Models\Job;
use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\MoodItem;
use App\Signing\EmailCode;
use Illuminate\Http\JsonResponse;
use Illuminate\Routing\Controller;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * The job's one shareable link (/j/{token}). Anyone with it sees the plan:
 * the brief, its purpose, the usage, the call sheet, the extras and how many people are
 * on the job.
 * Names, contacts and fees stay inside the job. Whether there's a version
 * of the licence to sign is shown too; someone on the job opens their own
 * part and signs it with a code (SigningController).
 */
class JobLinkController extends Controller
{
    use ApiResponse;

    /** The current job's link (owners only). */
    public function show(): JsonResponse
    {
        return $this->successResponse(['token' => $this->job()->linkToken()]);
    }

    /** A new link: the old one stops working (owners only). */
    public function reset(): JsonResponse
    {
        return $this->successResponse(['token' => $this->job()->resetLinkToken()], 'New link made. The old one no longer works.');
    }

    /** The public view of the job behind a link. */
    public function open(string $token): JsonResponse
    {
        $job = Job::findByLinkToken($token);
        if (! $job || ! $job->isActive()) {
            return $this->notFoundResponse('This link doesn’t open a job. Ask whoever sent it for a new one.');
        }

        $brief = $job->brief;
        $parts = $job->people()->get(['part', 'role'])->groupBy('part')->map->count();

        return $this->successResponse([
            'name' => $job->name,
            'brief' => $brief?->only(['kind', 'shoot_on', 'location', 'brief', 'purpose', 'platforms', 'countries', 'usage_starts_on', 'usage_ends_on', 'paid_promotion', 'exclusive']),
            'call_sheet' => $job->callSheet()->get(['starts_at', 'ends_at', 'title', 'location', 'notes']),
            // The extras and how they stand; who chose them and the proof stay inside the job.
            'extras' => $job->extras()->orderBy('id')->get(['kind', 'name', 'status']),
            // The mood boards on the link, and what's on them: photos come from /link/{token}/mood/{item}.
            'mood_boards' => MoodController::boardsOnLink($job),
            'mood' => MoodController::onLink($job)->orderBy('id')->get()->map(fn (MoodItem $i) => MoodController::present($i)),
            'people' => collect(JobPerson::PARTS)->mapWithKeys(fn ($p) => [$p => $parts[$p] ?? 0]),
            // texts: the code can also be texted (the kit's sms switch is on and its provider set up).
            'signing' => ['version' => LicenceVersion::currentFor($job)?->number, 'texts' => app(EmailCode::class)->textsReady()],
            // The brand running the job (Pro and Studio, once plans are on); "Made with Mkreativity" stays.
            'brand' => PlanController::brandForJob($job),
        ]);
    }

    private function job(): Job
    {
        return CurrentWorkspace::get();
    }
}
