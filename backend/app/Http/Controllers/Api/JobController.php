<?php

namespace App\Http\Controllers\Api;

use App\Models\Job;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Okjt\Kit\Support\ApiResponse;

/** Your jobs: the ones you can open (with your role), and starting a new one. */
class JobController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $rows = DB::table('job_user')
            ->join('jobs', 'jobs.id', '=', 'job_user.job_id')
            ->where('job_user.user_id', $request->user()->id)
            ->orderBy('jobs.name')
            ->get(['jobs.id', 'jobs.name', 'jobs.slug', 'jobs.status', 'job_user.role']);

        return $this->successResponse($rows);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate(['name' => 'required|string|max:120']);
        $account = $request->user()->ownedAccount();
        if (! $account) {
            return $this->forbiddenResponse('Only an account\'s owners start new jobs.');
        }

        $slug = Str::slug($validated['name']) ?: Str::lower(Str::random(8));
        while (Job::where('slug', $slug)->exists()) {
            $slug = Str::slug($validated['name']).'-'.Str::lower(Str::random(4));
        }

        $workspace = Job::create(['name' => $validated['name'], 'slug' => $slug, 'status' => 'active', 'account_id' => $account->id]);
        $request->user()->setRoleIn($workspace, config('okjt.roles.owner'));
        $account->shareWithTeam($workspace);

        return $this->createdResponse($workspace->only(['id', 'name', 'slug', 'status']) + ['role' => config('okjt.roles.owner')]);
    }
}
