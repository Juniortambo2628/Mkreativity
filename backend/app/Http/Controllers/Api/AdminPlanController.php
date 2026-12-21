<?php

namespace App\Http\Controllers\Api;

use App\Billing\PlanRules;
use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Job;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Okjt\Kit\Support\ApiResponse;

/**
 * Plans given by hand, for the people who run Mkreativity (superadmins,
 * /admin/plans), until Kevin decides how plans are paid for. Nothing is
 * charged here.
 *
 *   GET /admin/plans                      whether plans are on, and how many accounts are on each
 *   GET /admin/plans/account?email=       the account its owner signs in with, and its jobs
 *   PUT /admin/plans/{account}            { plan, expires_on?, extra_seats }
 *   PUT /admin/plans/jobs/{job}           { paid: true|false }  a job paid for on its own
 */
class AdminPlanController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $counts = Account::all()->countBy(fn (Account $a) => PlanRules::accountPlan($a));

        return $this->successResponse([
            'on' => PlanRules::on(),
            'plans' => collect(config('plans.plans'))->map(fn ($p, $key) => [
                'id' => $key, 'name' => $p['name'], 'per_job' => (bool) ($p['per_job'] ?? false),
                'limits' => $p['limits'], 'accounts' => $counts[$key] ?? 0,
            ])->values(),
            'paid_jobs' => Job::whereNotNull('paid_plan')->count(),
        ]);
    }

    public function find(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => 'required|email|max:255']);
        $account = User::where('email', $data['email'])->first()?->ownedAccount();
        if (! $account) {
            return $this->notFoundResponse('No one with that email owns an account.');
        }

        return $this->successResponse($this->account($account));
    }

    public function update(Request $request, Account $account): JsonResponse
    {
        $accountPlans = collect(config('plans.plans'))->reject(fn ($p) => $p['per_job'] ?? false)->keys()->all();
        $data = $request->validate([
            'plan' => ['required', Rule::in($accountPlans)],
            'expires_on' => 'nullable|date|after:today',
            'extra_seats' => 'integer|min:0|max:500',
        ]);
        $free = $data['plan'] === config('plans.default_plan');
        $account->forceFill([
            'plan' => $data['plan'],
            // The plan runs to the end of that Kenyan day.
            'plan_expires_at' => ! $free && filled($data['expires_on'] ?? null)
                ? Carbon::parse($data['expires_on'], config('app.local_timezone'))->endOfDay()->utc() : null,
            'extra_seats' => $free ? 0 : (int) ($data['extra_seats'] ?? 0),
        ])->save();

        return $this->successResponse($this->account($account->fresh()), 'Plan saved');
    }

    public function job(Request $request, Job $job): JsonResponse
    {
        $data = $request->validate(['paid' => 'required|boolean']);
        $job->forceFill(['paid_plan' => $data['paid'] ? 'payg' : null])->save();

        return $this->successResponse($this->account(Account::findOrFail($job->account_id)), $data['paid'] ? 'Paid as you go' : 'Back on the account’s plan');
    }

    private function account(Account $account): array
    {
        $plan = PlanRules::accountPlan($account);

        return [
            'id' => $account->id,
            'name' => $account->name,
            'plan' => $account->plan ?: config('plans.default_plan'),
            'plan_now' => $plan,
            'plan_name' => PlanRules::name($plan),
            'expires_on' => $account->plan_expires_at?->setTimezone(config('app.local_timezone'))->toDateString(),
            'extra_seats' => (int) $account->extra_seats,
            'used' => [
                'jobs_per_month' => PlanRules::jobsThisMonth($account),
                'seats' => PlanRules::accountUse($account, 'seats'),
                'viewers' => PlanRules::accountUse($account, 'viewers'),
            ],
            'jobs' => Job::where('account_id', $account->id)->orderByDesc('id')->limit(50)->get()->map(fn (Job $j) => [
                'id' => $j->id, 'name' => $j->name, 'started_on' => $j->created_at?->setTimezone(config('app.local_timezone'))->toDateString(), 'paid' => $j->paid_plan === 'payg',
            ]),
        ];
    }
}
