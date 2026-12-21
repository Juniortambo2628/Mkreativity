<?php

namespace App\Billing;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/** Something the job's plan doesn't include: 422, reason plan_feature. */
class PlanFeature extends RuntimeException
{
    public function __construct(public readonly string $feature, string $plan)
    {
        $what = config("plans.feature_names.$feature", $feature);
        parent::__construct("{$what} comes with Pro and Studio, not the {$plan} plan. To change your plan, ask the Mkreativity team.");
    }

    public function render(): JsonResponse
    {
        return response()->json(['success' => false, 'message' => $this->getMessage(), 'reason' => 'plan_feature', 'feature' => $this->feature], 422);
    }
}
