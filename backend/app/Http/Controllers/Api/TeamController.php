<?php

namespace App\Http\Controllers\Api;

use App\Billing\PlanRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Okjt\Kit\Http\Controllers\TeamController as KitTeamController;

/**
 * The kit's team, within the account's plan: someone given a role across the
 * account's jobs takes a seat (owner or editor) or a viewer's place, unless
 * they already have one.
 */
class TeamController extends KitTeamController
{
    public function invite(Request $request): JsonResponse
    {
        $this->checkPlan($request, null);

        return parent::invite($request);
    }

    public function update(Request $request, mixed $user): JsonResponse
    {
        $this->checkPlan($request, (int) ($user instanceof \Illuminate\Database\Eloquent\Model ? $user->getKey() : $user));

        return parent::update($request, $user);
    }

    private function checkPlan(Request $request, ?int $userId): void
    {
        $account = $this->teamAccount($request);
        $role = $request->input(config('okjt.accounts.fields.role'));
        if (! $account || ! is_string($role)) {
            return;
        }
        $userId ??= config('okjt.user_model')::where('email', (string) $request->input('email'))->value('id');
        PlanRules::ensureAccountRole($account, $userId, $role);
    }
}
