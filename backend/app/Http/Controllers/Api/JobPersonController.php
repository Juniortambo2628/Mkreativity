<?php

namespace App\Http\Controllers\Api;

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

    public function index(): JsonResponse
    {
        return $this->successResponse(JobPerson::orderByRaw("case part when 'brand' then 1 when 'agency' then 2 when 'model' then 3 when 'creator' then 4 else 5 end")->orderBy('name')->get());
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
        return $request->validate([
            'name' => 'required|string|max:120',
            'part' => ['required', Rule::in(JobPerson::PARTS)],
            'role' => 'nullable|string|max:80',
            'email' => 'nullable|email|max:255',
            'phone' => ['nullable', 'string', 'max:32', 'regex:/^[0-9 +()-]{7,}$/'],
            'day_rate' => 'required|integer|min:0|max:100000000',
            'usage_fee' => 'required|integer|min:0|max:100000000',
        ], ['phone.regex' => 'Write the phone number with digits, like 0712 345 678.']);
    }
}
