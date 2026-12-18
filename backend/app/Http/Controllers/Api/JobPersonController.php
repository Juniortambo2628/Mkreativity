<?php

namespace App\Http\Controllers\Api;

use App\Models\FeeAccessRequest;
use App\Models\JobPerson;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\Rule;
use Okjt\Kit\Support\ApiResponse;

/** The people on the current job: their part and their fee (viewers may only read; EnforceRole). */
class JobPersonController extends Controller
{
    use ApiResponse;

    /** Viewers who haven't been allowed to see the fees get everyone without them (FeeAccessController). */
    public function index(Request $request): JsonResponse
    {
        $people = JobPerson::orderByRaw("case part when 'brand' then 1 when 'agency' then 2 when 'model' then 3 when 'creator' then 4 else 5 end")->orderBy('name')->get();
        if (! FeeAccessRequest::allows($request->user())) {
            $people->each->makeHidden(JobPerson::FEE_FIELDS);
        }

        return $this->successResponse($people);
    }

    public function store(Request $request): JsonResponse
    {
        return $this->createdResponse(JobPerson::create($this->validated($request)), 'Added to the job');
    }

    public function update(Request $request, JobPerson $person): JsonResponse
    {
        $person->update($this->validated($request));

        return $this->successResponse($person, 'Saved');
    }

    public function destroy(JobPerson $person): JsonResponse
    {
        $person->delete();

        return $this->deletedResponse('Removed from the job');
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'part' => ['required', Rule::in(JobPerson::PARTS)],
            'role' => 'nullable|string|max:80',
            'email' => 'nullable|email|max:255',
            'phone' => ['nullable', 'string', 'max:32', 'regex:/^[0-9 +()-]{7,}$/'],
            'day_rate' => 'required|integer|min:0|max:100000000',
            'usage_fee' => 'required|integer|min:0|max:100000000',
            'tax_percent' => 'nullable|integer|min:0|max:50',
            'pay_by' => 'nullable|date',
            'media' => 'array|max:4',
            'media.*' => ['distinct', Rule::in(JobPerson::MEDIA)],
            'ai_copies' => 'boolean',
        ], [
            'phone.regex' => 'Write the phone number with digits, like 0712 345 678.',
            'tax_percent.*' => 'Write the tax as a whole percent from 0 to 50, like 5.',
        ]);
        $data['tax_percent'] = (int) ($data['tax_percent'] ?? 0);
        // In the order MEDIA lists them, so the same release always reads the same.
        $data['media'] = array_values(array_intersect(JobPerson::MEDIA, $data['media'] ?? []));
        // AI copies are off unless the owner records a yes.
        $data['ai_copies'] = (bool) ($data['ai_copies'] ?? false);

        return $data;
    }
}
