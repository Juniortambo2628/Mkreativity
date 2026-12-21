<?php

namespace App\Http\Controllers\Api;

use App\Billing\PlanRules;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Okjt\Kit\Http\Controllers\CollaborationController as KitCollaborationController;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * The kit's people working on a job, within the job's plan: an owner or
 * editor takes a seat, a viewer a viewer's place, unless they already have
 * one. Models, creators and crew sign from the link and are never counted.
 */
class CollaborationController extends KitCollaborationController
{
    public function invite(Request $request): JsonResponse
    {
        $role = $request->input('role', config('okjt.collaboration.default_role'));
        if (is_string($role)) {
            $userId = config('okjt.user_model')::where('email', (string) $request->input('email'))->value('id');
            PlanRules::ensureRole(CurrentWorkspace::get(), $userId, $role);
        }

        return parent::invite($request);
    }

    public function updateRole(Request $request, mixed $user): JsonResponse
    {
        $role = $request->input('role');
        if (is_string($role)) {
            PlanRules::ensureRole(CurrentWorkspace::get(), (int) ($user instanceof Model ? $user->getKey() : $user), $role);
        }

        return parent::updateRole($request, $user);
    }
}
