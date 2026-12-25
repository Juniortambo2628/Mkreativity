<?php

namespace App\Http\Controllers\Api;

use App\Console\Commands\RemindRenewals;
use App\Http\Controllers\Controller;
use App\Models\Job;
use App\Models\LicenceVersion;
use App\Models\MisuseReport;
use App\Models\RenewalReminder;
use App\Models\Signature;
use App\Signing\EmailCode;
use App\Support\WhatsAppReminder;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;
use Okjt\Kit\Messaging\MessageLog;
use Okjt\Kit\Privacy\ErasureRequest;
use Okjt\Kit\Support\ApiResponse;

/**
 * Mkreativity at a glance, for the people who run it (superadmins, GET
 * /admin/overview): jobs, licences and signatures, renewals coming up,
 * requests to delete someone's details and when they're due, reports of
 * misuse, and texts. Counts, job names and dates only: no one's name,
 * contact or fee.
 */
class AdminOverviewController extends Controller
{
    use ApiResponse;

    public function __invoke(): JsonResponse
    {
        $now = now(config('app.local_timezone'));
        $today = $now->toDateString();
        $month = $now->copy()->startOfMonth()->utc();

        $jobs = Job::all();
        $licences = $jobs->where('status', 'active')->map(function (Job $job) use ($today) {
            $version = LicenceVersion::currentFor($job);
            if (! $version) {
                return null;
            }
            $work = $version->terms['work'] ?? [];
            $people = count($version->terms['people'] ?? []);
            $signed = Signature::withoutGlobalScopes()->where('licence_version_id', $version->id)->count();
            $ends = $work['usage_ends_on'] ?? null;

            return [
                'job' => $job->name,
                'version_id' => $version->id,
                'everyone' => $people > 0 && $signed >= $people,
                'in_force' => $people > 0 && $signed >= $people && ($work['usage_starts_on'] ?? '') <= $today && $ends >= $today,
                'ends_on' => $ends,
                'days_left' => $ends ? (int) Carbon::parse($today)->diffInDays(Carbon::parse($ends), false) : null,
            ];
        })->filter()->values();

        $renewals = $licences->filter(fn ($l) => $l['in_force'] && $l['days_left'] <= RemindRenewals::DAYS_BEFORE)
            ->sortBy('ends_on')->map(fn ($l) => [
                'job' => $l['job'], 'ends_on' => $l['ends_on'], 'days_left' => $l['days_left'],
                'reminded' => RenewalReminder::where('licence_version_id', $l['version_id'])->exists(),
            ])->values();

        $open = ErasureRequest::where('status', ErasureRequest::RECEIVED)->orderBy('due_at')->get();

        return $this->successResponse([
            'jobs' => [
                'active' => $jobs->where('status', 'active')->count(),
                'not_active' => $jobs->where('status', '!=', 'active')->count(),
                'started_this_month' => $jobs->where('created_at', '>=', $month)->count(),
            ],
            'licences' => [
                'in_force' => $licences->where('in_force', true)->count(),
                'waiting' => $licences->where('everyone', false)->count(),
                'signatures_this_month' => Signature::withoutGlobalScopes()->where('signed_at', '>=', $month)->count(),
            ],
            'renewals' => $renewals,
            'requests' => [
                'open' => $open->count(),
                'overdue' => $open->filter->isOverdue()->count(),
                'due' => $open->map(fn (ErasureRequest $r) => ['received_at' => $r->created_at, 'due_at' => $r->due_at, 'overdue' => $r->isOverdue()])->values(),
            ],
            'reports_this_month' => MisuseReport::where('created_at', '>=', $month)->count(),
            'whatsapp' => [
                'ready' => app(WhatsAppReminder::class)->isReady(),
                'sent_this_month' => MessageLog::where('channel', 'whatsapp')->where('status', MessageLog::SENT)->where('created_at', '>=', $month)->count(),
            ],
            'texts' => [
                'ready' => app(EmailCode::class)->textsReady(),
                'sent_this_month' => MessageLog::where('channel', 'sms')->where('status', MessageLog::SENT)->where('created_at', '>=', $month)->count(),
            ],
        ]);
    }
}
