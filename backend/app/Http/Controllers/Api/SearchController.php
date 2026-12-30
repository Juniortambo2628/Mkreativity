<?php

namespace App\Http\Controllers\Api;

use App\Models\CallSheetItem;
use App\Models\Extra;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\MoodItem;
use App\Models\Note;
use App\Models\ShortlistOption;
use App\Privacy\PeopleEraser;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * The dashboard's search, over the records of the job that is open (GET
 * /search?q=achieng): its people, call sheet, extras, shortlists, mood board
 * and notes, and the names of your other jobs. A record matches when it holds
 * every word.
 *
 * It gives only what everyone on the job's team already sees on those pages,
 * viewers included. Fees, payments, tax, M-Pesa numbers and KRA PINs are
 * neither searched nor given, and someone's email finds them but isn't given.
 */
class SearchController extends Controller
{
    use ApiResponse;

    /** The most of each kind. */
    private const EACH = 8;

    public function __invoke(Request $request): JsonResponse
    {
        $query = trim((string) ($request->validate(['q' => 'nullable|string|max:100'])['q'] ?? ''));
        if (mb_strlen($query) < 2) {
            return $this->successResponse([]);
        }

        $jobs = Job::where('id', '!=', CurrentWorkspace::id())->where('status', 'active')
            ->whereIn('id', DB::table('job_user')->where('user_id', $request->user()->id)->select('job_id'));

        return $this->successResponse(collect([
            'person' => $this->find(JobPerson::where('name', '!=', PeopleEraser::REMOVED), ['name', 'role', 'email'], $query)
                ->map(fn ($p) => ['id' => $p->id, 'title' => $p->name, 'part' => $p->part, 'text' => $p->role]),
            'call' => $this->find(CallSheetItem::query(), ['title', 'location', 'notes'], $query)
                ->map(fn ($c) => ['id' => $c->id, 'title' => $c->title, 'at' => $c->starts_at?->format('Y-m-d\TH:i'), 'text' => $c->location]),
            'extra' => $this->find(Extra::query(), ['name', 'detail'], $query)
                ->map(fn ($e) => ['id' => $e->id, 'title' => $e->name, 'kind' => $e->kind, 'status' => $e->status]),
            'option' => $this->find(ShortlistOption::query(), ['name', 'detail'], $query)
                ->map(fn ($o) => ['id' => $o->id, 'title' => $o->name, 'kind' => $o->kind, 'status' => $o->status]),
            'mood' => $this->find(MoodItem::query(), ['caption', 'body'], $query)
                ->map(fn ($m) => ['id' => $m->id, 'board' => $m->mood_board_id, 'title' => $m->caption ?: Str::limit((string) $m->body, 60)]),
            'note' => $this->find(Note::query(), ['title', 'body'], $query)
                ->map(fn ($n) => ['id' => $n->id, 'title' => $n->title]),
            'job' => $this->find($jobs, ['name'], $query)
                ->map(fn ($j) => ['id' => $j->id, 'title' => $j->name, 'slug' => $j->slug]),
        ])->flatMap(fn ($found, $type) => $found->map(fn ($r) => ['type' => $type] + $r))->values());
    }

    /** The newest records with every word of the query somewhere in `$fields`. */
    private function find(Builder $records, array $fields, string $query)
    {
        foreach (preg_split('/\s+/u', $query, -1, PREG_SPLIT_NO_EMPTY) as $word) {
            $records->whereAny($fields, 'like', "%{$word}%");
        }

        return $records->latest('id')->limit(self::EACH)->get()->toBase();
    }
}
