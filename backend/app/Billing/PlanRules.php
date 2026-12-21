<?php

namespace App\Billing;

use App\Models\Account;
use App\Models\Job;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Okjt\Kit\Billing\Plans;
use Okjt\Kit\Switches\Switches;

/**
 * What each account (and each job) may do on its plan (config/plans.php,
 * read through the kit's Plans). Everything here answers "yes, no limit"
 * while the `plans` switch is off.
 *
 * An account is on the plan given to it by hand (accounts.plan) until
 * plan_expires_at, then on Free. A job is on its account's plan, or on Pay as
 * you go when that job was paid for on its own (jobs.paid_plan) and its
 * account is on Free or Creator Pro. A pay as you go job counts its seats and
 * viewers on its own, and doesn't count towards the month's new jobs.
 *
 * Kit candidate: the kit's Plans::current() only knows okjt.billing.enabled,
 * which also opens checkout; a project switch for "plans apply, nothing is
 * sold" would let this use it directly.
 */
class PlanRules
{
    public const SWITCH = 'plans';

    /** The plans whose features a pay as you go job lifts. */
    private const LIFTED_BY_JOB = ['free', 'creator_pro'];

    public static function on(): bool
    {
        return Switches::on(self::SWITCH);
    }

    /** The plan the account is on now (a key of config/plans.php). */
    public static function accountPlan(?Account $account): string
    {
        $free = config('plans.default_plan', 'free');
        if (! $account || ! $account->plan || ! self::plan($account->plan) || (self::plan($account->plan)['per_job'] ?? false)) {
            return $free;
        }
        if ($account->plan_expires_at && $account->plan_expires_at->isPast()) {
            return $free;
        }

        return $account->plan;
    }

    /** The plan a job works on. */
    public static function jobPlan(Job $job): string
    {
        $plan = self::accountPlan(self::account($job));
        if ($job->paid_plan && self::plan($job->paid_plan) && in_array($plan, self::LIFTED_BY_JOB, true)) {
            return $job->paid_plan;
        }

        return $plan;
    }

    public static function plan(string $key): ?array
    {
        return Plans::all()[$key] ?? null;
    }

    /** null = no limit (always, while plans are off). */
    public static function limit(string $plan, string $limit, ?Account $account = null): ?int
    {
        if (! self::on()) {
            return null;
        }
        $max = self::plan($plan)['limits'][$limit] ?? null;
        if ($max !== null && $limit === 'seats' && $account && ! (self::plan($plan)['per_job'] ?? false)) {
            $max += (int) $account->extra_seats;
        }

        return $max;
    }

    public static function jobAllows(Job $job, string $feature): bool
    {
        return ! self::on() || in_array($feature, self::plan(self::jobPlan($job))['features'] ?? [], true);
    }

    public static function accountAllows(?Account $account, string $feature): bool
    {
        return ! self::on() || in_array($feature, self::plan(self::accountPlan($account))['features'] ?? [], true);
    }

    public static function account(Job $job): ?Account
    {
        return $job->account_id ? Account::find($job->account_id) : null;
    }

    // ---- Checks before adding something -------------------------------------

    /** Before starting a new job for the account. */
    public static function ensureNewJob(Account $account): void
    {
        $max = self::limit(self::accountPlan($account), 'jobs_per_month');
        if ($max !== null && self::jobsThisMonth($account) >= $max) {
            throw new PlanLimit('jobs_per_month', $max, self::name(self::accountPlan($account)));
        }
    }

    /** Before adding $adding people to the job's list. */
    public static function ensurePeople(Job $job, int $adding = 1): void
    {
        $plan = self::jobPlan($job);
        $max = self::limit($plan, 'people_per_job');
        if ($max !== null && DB::table('job_people')->where('job_id', $job->id)->count() + $adding > $max) {
            throw new PlanLimit('people_per_job', $max, self::name($plan));
        }
    }

    /**
     * Before giving $userId (null: someone new) the role $role on $job. Owners
     * and editors take a seat, viewers a viewer's place; someone already
     * counted takes nothing more.
     */
    public static function ensureRole(Job $job, ?int $userId, string $role): void
    {
        $plan = self::jobPlan($job);
        self::ensureRoom($plan, self::account($job), self::people($job, self::limitFor($role)), $userId, $role);
    }

    /** The same for a team member given $role across the account's jobs. */
    public static function ensureAccountRole(Account $account, ?int $userId, string $role): void
    {
        $jobs = Job::where('account_id', $account->id)->whereNull('paid_plan')->pluck('id');
        self::ensureRoom(self::accountPlan($account), $account, self::accountPeople($jobs, self::limitFor($role)), $userId, $role);
    }

    private static function limitFor(string $role): string
    {
        return in_array($role, [config('okjt.roles.owner'), 'editor'], true) ? 'seats' : 'viewers';
    }

    private static function ensureRoom(string $plan, ?Account $account, $people, ?int $userId, string $role): void
    {
        $limit = self::limitFor($role);
        $max = self::limit($plan, $limit, $account);
        if ($max === null || ($userId !== null && $people->contains($userId))) {
            return;
        }
        if ($people->count() + 1 > $max) {
            throw new PlanLimit($limit, $max, self::name($plan));
        }
    }

    /** Before using a feature on a job. */
    public static function ensureFeature(Job $job, string $feature): void
    {
        if (! self::jobAllows($job, $feature)) {
            throw new PlanFeature($feature, self::name(self::jobPlan($job)));
        }
    }

    public static function ensureAccountFeature(?Account $account, string $feature): void
    {
        if (! self::accountAllows($account, $feature)) {
            throw new PlanFeature($feature, self::name(self::accountPlan($account)));
        }
    }

    // ---- What is used -------------------------------------------------------

    /** New jobs started this Kenyan month, pay as you go jobs aside. */
    public static function jobsThisMonth(Account $account): int
    {
        $start = now(config('app.local_timezone'))->startOfMonth()->utc();

        return Job::where('account_id', $account->id)->whereNull('paid_plan')->where('created_at', '>=', $start)->count();
    }

    /**
     * The people counted for $limit (seats or viewers) where $job counts them:
     * on the job alone when it's pay as you go, else across the account's jobs
     * that aren't. Someone who runs one job and views another takes a seat only.
     */
    public static function people(Job $job, string $limit)
    {
        $perJob = self::plan(self::jobPlan($job))['per_job'] ?? false;
        $jobs = $perJob || ! $job->account_id
            ? collect([$job->id])
            : Job::where('account_id', $job->account_id)->whereNull('paid_plan')->pluck('id');

        return self::accountPeople($jobs, $limit);
    }

    /** Seats or viewers across the account's jobs (pay as you go jobs aside). */
    public static function accountUse(Account $account, string $limit): int
    {
        return self::accountPeople(Job::where('account_id', $account->id)->whereNull('paid_plan')->pluck('id'), $limit)->count();
    }

    private static function accountPeople($jobIds, string $limit)
    {
        $running = [config('okjt.roles.owner'), 'editor'];
        $rows = DB::table('job_user')->whereIn('job_id', $jobIds);
        $seats = (clone $rows)->whereIn('role', $running)->distinct()->pluck('user_id');
        if ($limit === 'seats') {
            return $seats;
        }

        return $rows->where('role', 'viewer')->whereNotIn('user_id', $seats)->distinct()->pluck('user_id');
    }

    public static function name(string $plan): string
    {
        return self::plan($plan)['name'] ?? Str::headline($plan);
    }
}
