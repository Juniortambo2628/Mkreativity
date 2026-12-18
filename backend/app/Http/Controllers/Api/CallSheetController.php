<?php

namespace App\Http\Controllers\Api;

use App\Models\CallSheetItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Okjt\Kit\Support\ApiResponse;

/** The current job's call sheet, in time order (viewers may only read; EnforceRole). */
class CallSheetController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        return $this->successResponse(CallSheetItem::orderBy('starts_at')->get());
    }

    public function store(Request $request): JsonResponse
    {
        return $this->createdResponse(CallSheetItem::create($this->validated($request)), 'Added to the call sheet');
    }

    public function update(Request $request, CallSheetItem $item): JsonResponse
    {
        $item->update($this->validated($request));

        return $this->successResponse($item, 'Saved');
    }

    public function destroy(CallSheetItem $item): JsonResponse
    {
        $item->delete();

        return $this->deletedResponse('Removed from the call sheet');
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'starts_at' => 'required|date',
            'ends_at' => 'nullable|date|after:starts_at',
            'title' => 'required|string|max:160',
            'location' => 'nullable|string|max:160',
            'notes' => 'nullable|string|max:2000',
        ], ['ends_at.after' => 'It has to end after it starts.']);
    }
}
