<?php

namespace App\Http\Controllers\Api;

use App\Billing\PlanRules;
use App\Models\Brief;
use App\Models\CallSheetItem;
use App\Models\Job;
use App\Models\JobPerson;
use Illuminate\Support\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * Your jobs: the ones you can open (with your role), and starting a new one,
 * empty or from a past job you own or edit (`from`, its slug). From a past
 * job come the brief and usage (not their dates), the people (name, part,
 * what they do, contacts and what's recorded of them; not their fees, tax,
 * pay-by date or M-Pesa number) and, given the new shoot day (`shoot_on`),
 * the call sheet moved to it. Never signatures, versions, payments, extras
 * or notes.
 */
class JobController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $rows = DB::table('job_user')
            ->join('jobs', 'jobs.id', '=', 'job_user.job_id')
            ->where('job_user.user_id', $request->user()->id)
            ->orderBy('jobs.name')
            ->get(['jobs.id', 'jobs.name', 'jobs.slug', 'jobs.status', 'job_user.role']);

        return $this->successResponse($rows);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:120',
            'from' => 'nullable|string|max:255',
            'shoot_on' => 'nullable|date',
        ]);
        $from = null;
        if (! empty($validated['from'])) {
            $from = Job::where('slug', $validated['from'])->first();
            $role = $from ? DB::table('job_user')->where('job_id', $from->id)->where('user_id', $request->user()->id)->value('role') : null;
            if (! in_array($role, [config('okjt.roles.owner'), 'editor'], true)) {
                throw ValidationException::withMessages(['from' => ['Choose one of the jobs you own or edit.']]);
            }
        }
        $account = $request->user()->ownedAccount();
        if (! $account) {
            return $this->forbiddenResponse('Only an account\'s owners start new jobs.');
        }
        PlanRules::ensureNewJob($account);
        if ($from) {
            PlanRules::ensureAccountFeature($account, 'past_jobs');
        }

        $slug = Str::slug($validated['name']) ?: Str::lower(Str::random(8));
        while (Job::where('slug', $slug)->exists()) {
            $slug = Str::slug($validated['name']).'-'.Str::lower(Str::random(4));
        }

        $workspace = Job::create(['name' => $validated['name'], 'slug' => $slug, 'status' => 'active', 'account_id' => $account->id]);
        $request->user()->setRoleIn($workspace, config('okjt.roles.owner'));
        $account->shareWithTeam($workspace);
        if ($from) {
            DB::transaction(fn () => $this->copy($from, $workspace, $validated['shoot_on'] ?? null));
        }

        return $this->createdResponse($workspace->only(['id', 'name', 'slug', 'status']) + ['role' => config('okjt.roles.owner')]);
    }

    private function copy(Job $from, Job $to, ?string $shootOn): void
    {
        $brief = Brief::withoutGlobalScopes()->where('job_id', $from->id)->first();
        $people = JobPerson::withoutGlobalScopes()->where('job_id', $from->id)->orderBy('id')->get();
        $items = CallSheetItem::withoutGlobalScopes()->where('job_id', $from->id)->orderBy('starts_at')->get();

        CurrentWorkspace::run($to, function () use ($brief, $people, $items, $shootOn) {
            if ($brief || $shootOn) {
                Brief::create(($brief ? $brief->only(['kind', 'location', 'brief', 'purpose', 'ai_copies_asked', 'platforms', 'countries', 'paid_promotion', 'exclusive', 'renewal_percent']) : [])
                    + ['shoot_on' => $shootOn]);
            }
            foreach ($people as $p) {
                // New people's tax starts at the suggested 5%, as on People and fees.
                JobPerson::create($p->only(['name', 'part', 'role', 'email', 'phone', 'media']) + ['day_rate' => 0, 'usage_fee' => 0, 'tax_percent' => 5]);
            }
            $oldDay = $brief?->shoot_on?->toDateString() ?? $items->first()?->starts_at?->toDateString();
            if ($shootOn && $oldDay) {
                $shift = (int) Carbon::parse($oldDay)->diffInDays(Carbon::parse($shootOn), false);
                foreach ($items as $i) {
                    CallSheetItem::create($i->only(['title', 'location', 'notes']) + [
                        'starts_at' => $i->starts_at?->copy()->addDays($shift),
                        'ends_at' => $i->ends_at?->copy()->addDays($shift),
                    ]);
                }
            }
        });
    }
}
