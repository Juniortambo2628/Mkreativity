<?php

namespace App\Http\Controllers\Api;

use App\Models\Brief;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Okjt\Kit\Support\ApiResponse;

/** The current job's brief and usage (viewers may only read; EnforceRole). */
class BriefController extends Controller
{
    use ApiResponse;

    public function show(): JsonResponse
    {
        return $this->successResponse(Brief::first() ?? new Brief(['platforms' => [], 'countries' => []]));
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'kind' => 'nullable|string|max:80',
            'shoot_on' => 'nullable|date',
            'location' => 'nullable|string|max:160',
            'brief' => 'nullable|string|max:10000',
            'platforms' => 'array|max:20',
            'platforms.*' => 'string|max:60',
            'countries' => 'array|max:60',
            'countries.*' => 'string|max:60',
            'usage_starts_on' => 'nullable|date',
            'usage_ends_on' => 'nullable|date|after_or_equal:usage_starts_on',
            'paid_promotion' => 'boolean',
            'exclusive' => 'boolean',
        ], ['usage_ends_on.after_or_equal' => 'The usage has to end on or after the day it starts.']);

        $brief = Brief::first() ?? new Brief;
        $brief->fill($data)->save();

        return $this->successResponse($brief->fresh(), 'Brief saved');
    }
}
