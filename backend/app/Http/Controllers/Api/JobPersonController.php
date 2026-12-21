<?php

namespace App\Http\Controllers\Api;

use App\Billing\PlanRules;
use App\Models\FeeAccessRequest;
use App\Models\Job;
use App\Models\JobPerson;
use App\Privacy\PeopleEraser;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\Rule;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;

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

    /**
     * People you know: everyone on the other jobs you own or edit, so you can
     * add them without typing their details again. Their name, part, what they
     * do and how to reach them, as last written on one of your jobs; never a
     * fee, a release or an M-Pesa number, which belong to each job. Anyone
     * already on this job, or whose details were deleted at their request, is
     * left out. Viewers don't add people, so they get no one.
     */
    public function known(Request $request): JsonResponse
    {
        $user = $request->user();
        $job = CurrentWorkspace::get();
        if (! in_array($user->role, ['owner', 'editor'], true) || ! PlanRules::jobAllows($job, 'people_you_know')) {
            return $this->successResponse([]);
        }
        $jobs = DB::table('job_user')->where('user_id', $user->id)->whereIn('role', ['owner', 'editor'])
            ->where('job_id', '!=', $job->id)->pluck('job_id');
        $names = Job::whereIn('id', $jobs)->pluck('name', 'id');
        $here = JobPerson::get(['name', 'email', 'phone'])->map(fn ($p) => self::key($p))->flip();

        $known = JobPerson::withoutGlobalScopes()->whereIn('job_id', $names->keys())
            ->where('name', '!=', PeopleEraser::REMOVED)->orderByDesc('id')
            ->get(['id', 'job_id', 'name', 'part', 'role', 'email', 'phone'])
            ->unique(fn ($p) => self::key($p))
            ->reject(fn ($p) => $here->has(self::key($p)))
            ->sortBy(fn ($p) => mb_strtolower($p->name))
            ->map(fn ($p) => ['key' => 'p'.$p->id, 'name' => $p->name, 'part' => $p->part, 'role' => $p->role,
                'email' => $p->email, 'phone' => $p->phone, 'last_job' => $names[$p->job_id] ?? null])
            ->values();

        return $this->successResponse($known);
    }

    /** One person across jobs: their email, or else their name and phone. */
    private static function key(JobPerson $p): string
    {
        return $p->email ? 'e:'.mb_strtolower(trim($p->email))
            : 'n:'.mb_strtolower(trim($p->name)).'|'.preg_replace('/\D/', '', (string) $p->phone);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        PlanRules::ensurePeople(CurrentWorkspace::get());

        return $this->createdResponse(JobPerson::create($data), 'Added to the job');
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
        ], [
            'phone.regex' => 'Write the phone number with digits, like 0712 345 678.',
            'tax_percent.*' => 'Write the tax as a whole percent from 0 to 50, like 5.',
        ]);
        $data['tax_percent'] = (int) ($data['tax_percent'] ?? 0);
        // In the order MEDIA lists them, so the same release always reads the same.
        $data['media'] = array_values(array_intersect(JobPerson::MEDIA, $data['media'] ?? []));

        return $data;
    }
}
