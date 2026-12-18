<?php

namespace App\Http\Controllers\Api;

use App\Models\Brief;
use App\Models\CallSheetItem;
use App\Models\JobPerson;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\ValidationException;
use Okjt\Kit\Support\ApiResponse;

/**
 * The current job's call sheet, in time order, and its contact on set:
 * someone on the job, with a phone, whom everyone on the job can call on
 * the day (viewers may only read; EnforceRole).
 */
class CallSheetController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        return $this->successResponse(CallSheetItem::orderBy('starts_at')->get());
    }

    public function contact(): JsonResponse
    {
        return $this->successResponse(['person_id' => Brief::first()?->on_set_contact_id]);
    }

    public function setContact(Request $request): JsonResponse
    {
        $data = $request->validate(['person_id' => 'nullable|integer']);
        $person = $data['person_id'] ? JobPerson::find($data['person_id']) : null;
        if ($data['person_id'] && ! $person) {
            throw ValidationException::withMessages(['person_id' => ['Choose someone on this job.']]);
        }
        if ($person && ! $person->phone) {
            throw ValidationException::withMessages(['person_id' => ["Add a phone number for {$person->name} first, in People and fees."]]);
        }
        Brief::firstOrNew()->fill(['on_set_contact_id' => $person?->id])->save();

        return $this->successResponse(['person_id' => $person?->id], $person ? "{$person->name} is the contact on set." : 'No contact on set.');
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
