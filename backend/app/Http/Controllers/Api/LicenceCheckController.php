<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Job;
use App\Models\LicenceVersion;
use App\Models\MisuseReport;
use App\Models\User;
use App\Notifications\MisuseReportNotification;
use App\Models\Signature;
use App\Signing\LicenceNumber;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Workspace\CurrentWorkspace;
use Okjt\Kit\Support\ApiResponse;

/**
 * The public licence check (GET /licences/{number}): for a media house,
 * platform or printer about to run the work. It says whether the licence is
 * signed and in force, where and until when the work may run, and how many
 * people are on it, from the version exactly as it was frozen. No personal
 * details: no names, contacts or fees, only the parties (brand, agency).
 *
 * POST /licences/{number}/reports: someone who saw the work running where it
 * may not tells the job's owners, by email and in the dashboard.
 */
class LicenceCheckController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    public function show(string $number): JsonResponse
    {
        [$version, $job] = $this->find($number);
        if (! $version) {
            return $this->notFoundResponse(self::NOT_FOUND);
        }

        return $this->successResponse($this->check($version, $job));
    }

    /** Someone tells the job's owners where they saw the work. Owners only: their email is in it. */
    public function report(Request $request, string $number): JsonResponse
    {
        [$version, $job] = $this->find($number);
        if (! $version) {
            return $this->notFoundResponse(self::NOT_FOUND);
        }
        $data = $request->validate([
            'where' => 'required|string|max:300',
            'note' => 'nullable|string|max:1000',
            'email' => 'nullable|email|max:255',
        ], [
            'where.required' => 'Say where you saw it: a link, or the place and the day.',
            'email.email' => 'Check the email: it doesn’t look complete.',
        ]);
        $report = MisuseReport::create($data + ['job_id' => $job->id, 'licence_version_id' => $version->id]);
        $check = $this->check($version, $job);

        $link = rtrim((string) config('app.frontend_url', config('app.url')), '/').'/dashboard/signing';
        $owners = DB::table(config('okjt.workspace.members_table'))->where(CurrentWorkspace::column(), $job->id)
            ->where('role', config('okjt.roles.owner'))->pluck('user_id');
        foreach (User::whereIn('id', $owners)->get() as $owner) {
            $owner->notify(new MisuseReportNotification($report, $job->name, $check['number'], $check['status'], $link));
        }
        CurrentWorkspace::run($job, fn () => $this->notifyAdmin(
            'MisuseReported', 'Someone reported the work', "Someone checking licence {$check['number']} saw the work at ".\Illuminate\Support\Str::limit($report->where, 120).'. The details are in your email.', 'flag', ['link' => '/dashboard/signing'],
        ));

        return $this->createdResponse(null, 'Thank you. The job’s owners have it, and they’ll take it from here.');
    }

    private const NOT_FOUND = 'There’s no licence with that number. Check it against the one you were given, letter by letter.';

    /** @return array{0: ?LicenceVersion, 1: ?Job} */
    private function find(string $number): array
    {
        $version = LicenceNumber::find($number);
        $job = $version ? Job::find($version->job_id) : null;

        return $version && $job && $job->isActive() ? [$version, $job] : [null, null];
    }

    private function check(LicenceVersion $version, Job $job): array
    {
        $terms = $version->terms;
        $work = $terms['work'] ?? [];
        $people = collect($terms['people'] ?? []);
        $signatures = Signature::withoutGlobalScopes()->where('licence_version_id', $version->id)->get(['job_person_id', 'name', 'part', 'ai_copies']);
        // Someone's signature, also once they've been taken off the job (the
        // proof stays, without the link to them): then by the frozen name and part.
        $signatureOf = fn (array $p) => $signatures->first(fn ($s) => $s->job_person_id === $p['ref'])
            ?? $signatures->first(fn ($s) => $s->job_person_id === null && $s->name === $p['name'] && $s->part === $p['part']);
        $signed = $people->map($signatureOf)->filter();
        $signedRefs = $people->filter(fn ($p) => $signatureOf($p))->pluck('ref');
        $latest = LicenceVersion::currentFor($job);
        $today = now(config('app.local_timezone'))->toDateString();
        $everyone = $people->isNotEmpty() && $people->every(fn ($p) => $signedRefs->contains($p['ref']));

        $status = match (true) {
            $latest && $latest->id !== $version->id => 'replaced',
            ! $everyone => 'unsigned',
            ($work['usage_ends_on'] ?? '') < $today => 'ended',
            ($work['usage_starts_on'] ?? '') > $today => 'not_started',
            default => 'valid',
        };

        return [
            'number' => LicenceNumber::for($version),
            'status' => $status,
            'version' => $version->number,
            'made_at' => $version->created_at,
            'fingerprint' => $version->sha256,
            'parties' => $people->whereIn('part', ['brand', 'agency'])->map(fn ($p) => ['part' => $p['part'], 'name' => $p['name']])->values(),
            'work' => collect($work)->only(['kind', 'shoot_on', 'platforms', 'countries', 'usage_starts_on', 'usage_ends_on', 'paid_promotion', 'exclusive']),
            'people' => [
                'parts' => $people->countBy('part'),
                'total' => $people->count(),
                'signed' => $people->filter(fn ($p) => $signedRefs->contains($p['ref']))->count(),
            ],
            // Only how many said yes, when the brief asked; never who.
            'ai_copies' => ($work['ai_copies_asked'] ?? false) ? ['asked' => true, 'yes' => $signed->where('ai_copies', true)->count()] : ['asked' => false],
            'extras' => collect($terms['extras'] ?? [])->count(),
            // TODO(legal review): who issues the documents, and how that's named here.
            'draft_wording' => ($terms['wording']['status'] ?? null) === 'placeholder',
        ];
    }
}
