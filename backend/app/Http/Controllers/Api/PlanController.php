<?php

namespace App\Http\Controllers\Api;

use App\Billing\PlanRules;
use App\Http\Controllers\Controller;
use App\Models\Account;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Okjt\Kit\Support\ApiResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * Your plan (GET /plan), for the owner of an account: what it includes, what
 * is used, and its brand for the links (PUT /plan/brand: name and logo on Pro
 * and Studio, the colour on Studio). The logo is served to anyone opening a
 * job's link (GET /brand-logo/{account}), only while the plan allows it.
 * No prices: they wait on the legal review.
 */
class PlanController extends Controller
{
    use ApiResponse;

    private const DISK = 'local';

    public function show(Request $request): JsonResponse
    {
        $account = $request->user()->ownedAccount();
        if (! $account) {
            return $this->successResponse(['on' => PlanRules::on(), 'plan' => null]);
        }
        $plan = PlanRules::accountPlan($account);
        $limits = collect(['jobs_per_month', 'people_per_job', 'seats', 'viewers'])
            ->mapWithKeys(fn ($l) => [$l => PlanRules::on() ? PlanRules::limit($plan, $l, $account) : null]);

        return $this->successResponse([
            'on' => PlanRules::on(),
            'plan' => [
                'id' => $plan,
                'name' => PlanRules::name($plan),
                'expires_on' => $plan === $account->plan ? $account->plan_expires_at?->setTimezone(config('app.local_timezone'))->toDateString() : null,
                'extra_seats' => (int) $account->extra_seats,
            ],
            'limits' => $limits,
            'used' => [
                'jobs_per_month' => PlanRules::jobsThisMonth($account),
                'seats' => PlanRules::accountUse($account, 'seats'),
                'viewers' => PlanRules::accountUse($account, 'viewers'),
            ],
            'features' => collect(config('plans.feature_names'))->map(fn ($name, $key) => [
                'key' => $key, 'name' => $name, 'included' => PlanRules::accountAllows($account, $key),
            ])->values(),
            'brand' => self::brandOf($account, true),
            'can_brand' => PlanRules::on() && PlanRules::accountAllows($account, 'branding'),
            'can_colour' => PlanRules::on() && PlanRules::accountAllows($account, 'brand_colour'),
        ]);
    }

    public function brand(Request $request): JsonResponse
    {
        $account = $request->user()->ownedAccount();
        if (! $account) {
            return $this->forbiddenResponse('Only an account’s owners set its brand.');
        }
        PlanRules::ensureAccountFeature($account, 'branding');
        $data = $request->validate([
            'name' => 'nullable|string|max:80',
            'accent' => ['nullable', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'logo' => 'nullable|file|mimes:png,jpg,jpeg,webp|max:1024',
            'remove_logo' => 'boolean',
        ], [
            'accent.regex' => 'Write the colour as a hex code, like #C8A24A.',
            'logo.*' => 'The logo must be a PNG, JPG or WebP image of up to 1 MB.',
        ]);
        if (filled($data['accent'] ?? null)) {
            PlanRules::ensureAccountFeature($account, 'brand_colour');
        }

        $account->brand_name = filled($data['name'] ?? null) ? trim($data['name']) : null;
        $account->brand_accent = filled($data['accent'] ?? null) ? strtoupper($data['accent']) : null;
        if ($request->boolean('remove_logo') || $request->hasFile('logo')) {
            if ($account->brand_logo) {
                Storage::disk(self::DISK)->delete($account->brand_logo);
            }
            $account->brand_logo = $request->hasFile('logo') ? $request->file('logo')->store('brands', self::DISK) : null;
        }
        $account->save();

        return $this->successResponse(self::brandOf($account, true), 'Your brand is saved');
    }

    /** Public: the account's logo, while its plan carries it. */
    public function logo(Account $account): Response
    {
        if (! $account->brand_logo || ! PlanRules::on() || ! PlanRules::accountAllows($account, 'branding')
            || ! Storage::disk(self::DISK)->exists($account->brand_logo)) {
            abort(404);
        }

        return Storage::disk(self::DISK)->response($account->brand_logo, null, ['Cache-Control' => 'public, max-age=300']);
    }

    /**
     * What a job's link shows of the brand that runs it: nothing while plans
     * are off or on a plan without branding; the colour only on Studio.
     * $always: the owner's own view, whatever the plan.
     */
    public static function brandOf(?Account $account, bool $always = false): ?array
    {
        if (! $account || (! $always && (! PlanRules::on() || ! PlanRules::accountAllows($account, 'branding')))) {
            return null;
        }
        $colour = $always || PlanRules::accountAllows($account, 'brand_colour');
        if (! $always && ! $account->brand_name && ! $account->brand_logo) {
            return null;
        }

        return [
            'name' => $account->brand_name,
            'logo_url' => $account->brand_logo ? url('/api/brand-logo/'.$account->id).'?v='.substr(md5($account->brand_logo), 0, 8) : null,
            'accent' => $colour ? $account->brand_accent : null,
        ];
    }

    /** The brand on a job's link: its account's, on Pro and Studio. */
    public static function brandForJob(\App\Models\Job $job): ?array
    {
        return PlanRules::jobAllows($job, 'branding') && PlanRules::on() ? self::brandOf(PlanRules::account($job)) : null;
    }
}
