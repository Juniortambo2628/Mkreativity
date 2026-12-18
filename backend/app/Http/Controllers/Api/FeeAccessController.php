<?php

namespace App\Http\Controllers\Api;

use App\Models\FeeAccessRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\Rule;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * Seeing a job's fees. Owners and editors see them; viewers ask, and an
 * owner allows or declines (and can take it back later).
 */
class FeeAccessController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    /** Whether you can see the fees, your request if you made one, and (for owners) everyone's requests. */
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $isOwner = $user->roleIn(CurrentWorkspace::get()) === config('okjt.roles.owner');

        return $this->successResponse([
            'can_see' => FeeAccessRequest::allows($user),
            'status' => FeeAccessRequest::where('user_id', $user->id)->value('status'),
            'requests' => $isOwner
                ? FeeAccessRequest::with('user:id,name,email')->orderByRaw("case status when 'pending' then 0 else 1 end")->latest('updated_at')->get(['id', 'user_id', 'status', 'decided_at', 'updated_at'])
                : [],
        ]);
    }

    /** A viewer asks to see the fees. */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (FeeAccessRequest::allows($user)) {
            return $this->errorResponse('You can already see the fees.', 422);
        }

        $ask = FeeAccessRequest::firstOrNew(['user_id' => $user->id]);
        if ($ask->status === 'pending') {
            return $this->successResponse($ask, 'You’ve already asked. The job’s owner will decide.');
        }
        $ask->fill(['status' => 'pending', 'decided_by' => null, 'decided_at' => null])->save();
        $this->notifyAdmin('FeeAccessRequested', 'Asked to see the fees', "{$user->name} would like to see the fees on this job.", 'eye', ['link' => '/dashboard/people']);

        return $this->createdResponse($ask, 'Asked. You’ll see the fees once the job’s owner allows it.');
    }

    /** An owner allows or declines, or takes access back (declined). */
    public function update(Request $request, FeeAccessRequest $feeRequest): JsonResponse
    {
        $data = $request->validate(['status' => ['required', Rule::in(['approved', 'declined'])]]);
        $feeRequest->update($data + ['decided_by' => $request->user()->id, 'decided_at' => now()]);

        return $this->successResponse($feeRequest, $data['status'] === 'approved' ? 'They can now see the fees.' : 'They can’t see the fees.');
    }
}
