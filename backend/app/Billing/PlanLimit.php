<?php

namespace App\Billing;

use Okjt\Kit\Billing\PlanLimitReached;

/**
 * A plan's limit reached (the kit's PlanLimitReached: 422, reason
 * plan_limit), in Mkreativity's words. Plans are given by hand for now, so
 * the message says who to ask rather than offering an upgrade.
 */
class PlanLimit extends PlanLimitReached
{
    public function __construct(string $limit, int $max, string $plan)
    {
        parent::__construct($limit, $max);
        [$one, $many] = array_pad(explode('|', (string) config("plans.limit_names.$limit", $limit)), 2, null);
        $what = $max === 1 ? $one : ($many ?? $one);
        $this->message = "The {$plan} plan includes {$max} {$what}. To change your plan, ask the Mkreativity team.";
    }
}
