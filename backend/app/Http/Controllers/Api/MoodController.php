<?php

namespace App\Http\Controllers\Api;

use App\Models\Job;
use App\Models\JobPerson;
use App\Models\MoodBoard;
use App\Models\MoodItem;
use App\Support\MoodExamples;
use App\Support\MoodLayout;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The job's mood boards, up to 12, each on the job's link or kept to the
 * team. On a board: photos, links, notes, colour palettes, headings and
 * sections, arranged by the job's owners and editors, several at once. The
 * page asks for the board every few seconds, so each sees what the others
 * move and which piece they're on. It's on the job's link for everyone it's
 * sent to, and each model, creator and crew member marks it as seen from
 * their job page; owners and editors see who has, and who hasn't looked
 * since something was added or changed. Moving a piece doesn't ask them again.
 *
 * Comments and likes are the team's (viewers too), never on the link.
 *
 *   GET    /mood?board={id}&on={item}  the boards, one of them (the first, unless `board` says), who has seen it, who is on it
 *                                   (`on`: the piece you've picked)
 *   POST   /mood                    add a piece (multipart for a photo) to `board`, or the first
 *   POST   /mood/take-off           take several off: { ids }
 *   GET    /mood/examples           boards to start from (App\Support\MoodExamples)
 *   POST   /mood/boards             a new board: { name, shared, example? }
 *   POST   /mood/boards/{board}     its name, and whether it's on the job's link
 *   DELETE /mood/boards/{board}     the board, with everything on it
 *   POST   /mood/arrange            move, resize or restack pieces: { pieces: [{ id, x, y, w, h, z }] }
 *   POST   /mood/{item}             change what a piece says
 *   POST   /mood/{item}/copy        another one like it
 *   POST   /mood/{item}/like        like it, or take your like back
 *   POST   /mood/{item}/comments    say something about it
 *   DELETE /mood/comments/{id}      take a comment back (yours; owners and editors, anyone's)
 *   DELETE /mood/{item}             take it off
 *   GET    /mood/{item}/photo       its photo, for people on the job
 *
 * On the link (public, by its token): GET /link/{token}/mood/{item}.
 * From your job page: POST /work/{slug}/mood-seen (WorkController).
 */
class MoodController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    /** The parts who are asked to look at the board. */
    public const LOOKERS = ['model', 'creator', 'crew'];

    public const MOST = 200;

    /** Someone counts as on the board for this long after their page last asked for it. */
    private const HERE_SECONDS = 15;

    private const PHOTO_TYPES = 'jpg,jpeg,png,webp';

    private const PHOTO_MAX_KB = 5120;

    public function index(Request $request): JsonResponse
    {
        $job = CurrentWorkspace::get();
        $user = $request->user();
        $boards = MoodBoard::withCount('items')->orderBy('id')->get();
        // One that has just been deleted by someone else: the first, not an error every few seconds.
        $board = $boards->firstWhere('id', $request->integer('board')) ?? $boards->first();
        $items = $board ? $board->items()->orderBy('id')->get() : collect();
        $changed = self::lastChange($job);
        $seen = DB::table('job_mood_seen')->where('job_id', $job->id)->pluck('seen_at', 'job_person_id');
        $names = DB::table('users')->whereIn('id', $items->pluck('added_by')->filter())->pluck('name', 'id');
        $likes = DB::table('job_mood_likes')->whereIn('mood_item_id', $items->pluck('id'))->get()->groupBy('mood_item_id');
        $comments = DB::table('job_mood_comments')->leftJoin('users', 'users.id', '=', 'job_mood_comments.user_id')
            ->where('job_mood_comments.job_id', $job->id)->orderBy('job_mood_comments.id')
            ->get(['job_mood_comments.id', 'mood_item_id', 'user_id', 'body', 'job_mood_comments.created_at', 'users.name'])->groupBy('mood_item_id');

        return $this->successResponse([
            'board' => $board?->id,
            'boards' => $boards->map(fn (MoodBoard $b) => self::presentBoard($b) + ['count' => $b->items_count]),
            'items' => $items->map(fn (MoodItem $i) => self::present($i) + [
                'by' => $names[$i->added_by] ?? null,
                'likes' => ($likes[$i->id] ?? collect())->count(),
                'liked' => ($likes[$i->id] ?? collect())->contains('user_id', $user->id),
                'comments' => ($comments[$i->id] ?? collect())->map(fn ($c) => [
                    'id' => $c->id, 'by' => $c->name ?? 'Someone who has left', 'mine' => $c->user_id === $user->id, 'body' => $c->body, 'at' => Carbon::parse($c->created_at)->toIso8601String(),
                ])->values(),
            ]),
            'people' => JobPerson::whereIn('part', self::LOOKERS)->orderBy('name')->get(['id', 'name', 'part'])->map(fn (JobPerson $p) => [
                'name' => $p->name,
                'part' => $p->part,
                'seen_at' => $seen[$p->id] ?? null,
                'up_to_date' => isset($seen[$p->id]) && (! $changed || Carbon::parse($seen[$p->id])->gte($changed)),
            ]),
            'here' => $this->here($job, $user, $board?->id, $request->integer('on')),
            'can_edit' => in_array($user?->role, ['owner', 'editor'], true),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request, null);
        $board = $this->board($request);
        if ($board->items()->count() >= self::MOST) {
            throw ValidationException::withMessages(['kind' => 'A board holds up to '.self::MOST.' pieces. Take something off first, or start another board.']);
        }
        $file = $request->file('photo');
        [$w, $h] = $file ? MoodLayout::photoSize($file->getRealPath()) : MoodLayout::SIZES[$data['kind']];
        // Several photos at once are laid out before they're sent, in their own shape.
        [$w, $h] = isset($data['w'], $data['h']) ? [$data['w'], $data['h']] : [$w, $h];
        $spot = isset($data['x'], $data['y']) ? [$data['x'], $data['y']] : MoodLayout::place($board->items()->get(['id', 'x', 'y', 'w', 'h']), $w, $h);

        $item = new MoodItem(collect($data)->only(['kind', 'caption', 'link', 'body', 'colours', 'tone'])->all()
            + MoodLayout::fit(['x' => $spot[0], 'y' => $spot[1], 'w' => $w, 'h' => $h])
            // A section goes behind what's there, everything else in front.
            + ['z' => $data['kind'] === 'section' ? (int) $board->items()->min('z') - 1 : (int) $board->items()->max('z') + 1, 'added_by' => $request->user()->id]);
        $item->mood_board_id = $board->id;
        if ($file) {
            $item->fill([
                'photo_path' => $file->storeAs('mood/'.CurrentWorkspace::id(), Str::uuid().'.'.strtolower($file->extension()), MoodItem::DISK),
                'photo_mime' => $file->getMimeType(),
            ]);
        }
        $item->save();
        // A board is filled many pieces at a time: the bell says so once.
        if (Cache::add('mood-bell:'.CurrentWorkspace::id(), true, now()->addMinutes(10))) {
            $this->notifyAdmin('MoodAdded', 'Mood board', 'Something new is on the mood board.', 'image', ['link' => self::link($board->id)]);
        }

        return $this->createdResponse(self::present($item), 'On the mood board.');
    }

    public function update(Request $request, MoodItem $item): JsonResponse
    {
        $data = $this->validated($request, $item);
        $item->fill(collect($data)->only(['caption', 'link', 'body', 'colours', 'tone'])->all())->save();

        return $this->successResponse(self::present($item), 'Saved');
    }

    /** Move, resize or restack. The latest move of a piece wins; pieces someone has taken off are passed over. */
    public function arrange(Request $request): JsonResponse
    {
        $data = $request->validate([
            'pieces' => 'required|array|max:'.self::MOST,
            'pieces.*.id' => 'required|integer',
            'pieces.*.x' => 'required|integer|min:0|max:'.MoodLayout::WIDTH,
            'pieces.*.y' => 'required|integer|min:0|max:'.MoodLayout::LONGEST,
            'pieces.*.w' => 'required|integer|min:1|max:'.MoodLayout::WIDTH,
            'pieces.*.h' => 'required|integer|min:1|max:5000',
            'pieces.*.z' => 'required|integer|min:-100000|max:100000',
        ]);
        DB::transaction(function () use ($data) {
            foreach ($data['pieces'] as $p) {
                // Not through the model: `updated_at` stays, so nobody is asked to look again, and the history isn't filled with moves.
                DB::table('job_mood_items')->where('job_id', CurrentWorkspace::id())->where('id', $p['id'])->update(MoodLayout::fit($p) + ['z' => $p['z']]);
            }
        });

        return $this->successResponse(null, 'Arranged');
    }

    public function copy(Request $request, MoodItem $item): JsonResponse
    {
        $there = MoodItem::where('mood_board_id', $item->mood_board_id);
        if ($there->count() >= self::MOST) {
            return $this->errorResponse('A board holds up to '.self::MOST.' pieces. Take something off first, or start another board.', 422);
        }
        $copy = $item->replicate();
        $copy->fill(MoodLayout::fit(['x' => $item->x + 40, 'y' => $item->y + 40, 'w' => $item->w, 'h' => $item->h]) + ['added_by' => $request->user()->id]);
        if ($item->kind !== 'section') {
            $copy->z = (int) $there->max('z') + 1;
        }
        if ($item->photo_path) {
            $copy->photo_path = 'mood/'.CurrentWorkspace::id().'/'.Str::uuid().'.'.pathinfo($item->photo_path, PATHINFO_EXTENSION);
            Storage::disk(MoodItem::DISK)->copy($item->photo_path, $copy->photo_path);
        }
        $copy->save();

        return $this->createdResponse(self::present($copy), 'Copied');
    }

    public function destroy(MoodItem $item): JsonResponse
    {
        $this->remove($item);

        return $this->deletedResponse('Taken off the mood board.');
    }

    /** Several at once. Pieces someone has taken off already are passed over. */
    public function takeOff(Request $request): JsonResponse
    {
        $data = $request->validate(['ids' => 'required|array|max:'.self::MOST, 'ids.*' => 'integer']);
        MoodItem::whereIn('id', $data['ids'])->get()->each(fn (MoodItem $i) => $this->remove($i));

        return $this->deletedResponse('Taken off the mood board.');
    }

    private function remove(MoodItem $item): void
    {
        if ($item->photo_path) {
            Storage::disk(MoodItem::DISK)->delete($item->photo_path);
        }
        $item->delete();
    }

    public function examples(): JsonResponse
    {
        return $this->successResponse(MoodExamples::all());
    }

    public function examplePhoto(string $name): BinaryFileResponse
    {
        abort_unless($path = MoodExamples::photo($name), 404);

        return response()->file($path, ['Content-Type' => 'image/webp', 'Cache-Control' => 'private, max-age=86400']);
    }

    public function storeBoard(Request $request): JsonResponse
    {
        $data = $this->boardData($request, ['example' => ['nullable', Rule::in(MoodExamples::ids())]]);
        if (MoodBoard::count() >= MoodBoard::MOST) {
            throw ValidationException::withMessages(['name' => 'A job can have up to '.MoodBoard::MOST.' boards. Delete one first.']);
        }
        $board = DB::transaction(function () use ($data, $request) {
            $board = MoodBoard::create(['name' => $data['name'], 'shared_at' => $data['shared'] ? now() : null]);
            if ($data['example'] ?? null) {
                MoodExamples::put($data['example'], $board, $request->user()->id);
            }

            return $board;
        });

        return $this->createdResponse(self::presentBoard($board), 'Your new board is ready.');
    }

    public function updateBoard(Request $request, MoodBoard $board): JsonResponse
    {
        $data = $this->boardData($request);
        // Put on the link now: people on the job are asked to look. Already there: they aren't asked again.
        $board->update(['name' => $data['name'], 'shared_at' => $data['shared'] ? ($board->shared_at ?? now()) : null]);

        return $this->successResponse(self::presentBoard($board), 'Saved');
    }

    public function destroyBoard(MoodBoard $board): JsonResponse
    {
        $photos = $board->items()->whereNotNull('photo_path')->pluck('photo_path')->all();
        $board->delete(); // its pieces, and what was said about them, go with it
        Storage::disk(MoodItem::DISK)->delete($photos);

        return $this->deletedResponse('Board deleted.');
    }

    private function boardData(Request $request, array $more = []): array
    {
        return $request->validate(['name' => 'required|string|max:80', 'shared' => 'required|boolean'] + $more, ['name.required' => 'Give the board a name.']);
    }

    /** The board a piece is added to: the one named, else the job's first, made if there isn't one. */
    private function board(Request $request): MoodBoard
    {
        if ($id = $request->integer('board')) {
            return MoodBoard::find($id) ?? throw ValidationException::withMessages(['kind' => 'Someone has deleted this board.']);
        }

        // Several photos arrive at once: they share the board the first of them makes.
        return Cache::lock('mood-first:'.CurrentWorkspace::id(), 10)->block(5, fn () => MoodBoard::starting());
    }

    private static function link(int $board, ?int $item = null): string
    {
        return "/dashboard/mood?section=board-$board".($item ? "&pick=$item" : '');
    }

    public function like(Request $request, MoodItem $item): JsonResponse
    {
        $mine = ['mood_item_id' => $item->id, 'user_id' => $request->user()->id];
        if (! DB::table('job_mood_likes')->where($mine)->delete()) {
            DB::table('job_mood_likes')->insertOrIgnore($mine);
        }

        return $this->successResponse(null);
    }

    public function comment(Request $request, MoodItem $item): JsonResponse
    {
        $data = $request->validate(['body' => 'required|string|max:500'], ['body.required' => 'Write something first.']);
        DB::table('job_mood_comments')->insert(['job_id' => $item->job_id, 'mood_item_id' => $item->id, 'user_id' => $request->user()->id, 'body' => $data['body'], 'created_at' => now(), 'updated_at' => now()]);
        $this->notifyAdmin('MoodComment', 'Mood board', $request->user()->name.' said something about the mood board.', 'message-circle', ['link' => self::link($item->mood_board_id, $item->id)]);

        return $this->createdResponse(null, 'Said.');
    }

    public function uncomment(Request $request, int $comment): JsonResponse
    {
        $found = DB::table('job_mood_comments')->where('job_id', CurrentWorkspace::id())->where('id', $comment);
        $row = $found->first();
        if (! $row) {
            return $this->notFoundResponse('That comment has gone.');
        }
        if ($row->user_id !== $request->user()->id && ! in_array($request->user()->role, ['owner', 'editor'], true)) {
            return $this->errorResponse('You can take back your own comments.', 403);
        }
        $found->delete();

        return $this->deletedResponse('Taken back.');
    }

    public function photo(MoodItem $item): StreamedResponse|JsonResponse
    {
        return self::stream($item);
    }

    /** On the job's link: the photo, for anyone with the link. */
    public function linkPhoto(string $token, int $item): StreamedResponse|JsonResponse
    {
        $job = Job::findByLinkToken($token);
        if (! $job || ! $job->isActive()) {
            return $this->notFoundResponse('This link doesn’t open a job.');
        }
        $found = self::onLink($job)->find($item);

        return $found ? self::stream($found) : $this->notFoundResponse('That isn’t on the mood board.');
    }

    /** The pieces on the job's link: those of the boards that are shared. */
    public static function onLink(Job $job): Builder
    {
        return MoodItem::withoutGlobalScopes()->where('job_id', $job->id)->whereIn('mood_board_id', MoodBoard::shared($job)->reorder()->select('id'));
    }

    /** The boards on the job's link that have something on them. */
    public static function boardsOnLink(Job $job): Collection
    {
        return MoodBoard::shared($job)->whereExists(fn ($q) => $q->from('job_mood_items')->whereColumn('mood_board_id', 'job_mood_boards.id'))->get(['id', 'name']);
    }

    /** When what's on the link last changed: a board put there, or a piece added or changed. (Moving or removing one doesn't ask anyone to look again.) */
    public static function lastChange(Job $job): ?Carbon
    {
        $at = max(self::onLink($job)->max('updated_at'), MoodBoard::shared($job)->reorder()->max('shared_at'));

        return $at ? Carbon::parse($at) : null;
    }

    private static function presentBoard(MoodBoard $b): array
    {
        return ['id' => $b->id, 'name' => $b->name, 'shared' => $b->shared_at !== null];
    }

    /** A piece as people on the job and the link see it: never who added it, or what the team says about it. */
    public static function present(MoodItem $i): array
    {
        return [
            'id' => $i->id,
            'board' => $i->mood_board_id,
            'kind' => $i->kind,
            'caption' => $i->caption,
            'link' => $i->link,
            'body' => $i->body,
            'colours' => $i->colours,
            'tone' => $i->tone,
            'x' => $i->x, 'y' => $i->y, 'w' => $i->w, 'h' => $i->h, 'z' => $i->z,
            'has_photo' => filled($i->photo_path),
            'photo_version' => $i->photo_path ? substr(md5($i->photo_path), 0, 8) : null,
        ];
    }

    /** The others with this board open now, and the piece each has picked. Notes that you are, too. */
    private function here(Job $job, $user, ?int $board, int $on): array
    {
        $key = fn ($id) => "mood-here:{$job->id}:{$id}";
        Cache::put($key($user->id), [$board, $on], self::HERE_SECONDS);
        $others = DB::table('job_user')->join('users', 'users.id', '=', 'job_user.user_id')->where('job_id', $job->id)
            ->where('users.id', '!=', $user->id)->orderBy('users.name')->pluck('users.name', 'users.id');

        return $others->map(fn ($name, $id) => ['id' => $id, 'name' => $name, 'at' => Cache::get($key($id))])
            ->filter(fn ($p) => is_array($p['at']) && $p['at'][0] === $board)->map(fn ($p) => ['id' => $p['id'], 'name' => $p['name'], 'item' => $p['at'][1] ?: null])->values()->all();
    }

    private static function stream(MoodItem $item): StreamedResponse|JsonResponse
    {
        if (! $item->photo_path || ! Storage::disk(MoodItem::DISK)->exists($item->photo_path)) {
            abort(404);
        }

        return Storage::disk(MoodItem::DISK)->response($item->photo_path, null, [
            'Content-Type' => $item->photo_mime, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, max-age=300',
        ]);
    }

    /** What a piece may say, by its kind; `$item` when it's being changed, and keeps its kind. */
    private function validated(Request $request, ?MoodItem $item): array
    {
        // Before the other kinds, a photo or a link was sent without saying which.
        $kind = $item->kind ?? $request->input('kind') ?? ($request->hasFile('photo') || blank($request->input('link')) ? 'photo' : 'link');
        $request->merge(['kind' => $kind]);
        $words = ['photo' => 'nullable', 'link' => 'nullable', 'note' => 'nullable', 'palette' => 'nullable', 'heading' => 'required', 'section' => 'required'];

        $data = $request->validate([
            'kind' => ['required', Rule::in(MoodItem::KINDS)],
            'caption' => ($words[$kind] ?? 'nullable').'|string|max:200',
            'link' => ($kind === 'link' ? 'required' : ($kind === 'photo' ? 'nullable' : 'prohibited')).'|url:https|max:300',
            'body' => ($kind === 'note' ? 'required' : 'prohibited').'|string|max:1000',
            'tone' => ['nullable', Rule::in(MoodItem::TONES)],
            'colours' => ($kind === 'palette' ? 'required' : 'prohibited').'|array|min:1|max:12',
            'colours.*.hex' => ['required', 'regex:/^#[0-9a-f]{6}$/i'],
            'colours.*.name' => 'nullable|string|max:40',
            'photo' => ($kind === 'photo' && ! $item ? 'required|' : 'prohibited|').'file|mimes:'.self::PHOTO_TYPES.'|max:'.self::PHOTO_MAX_KB,
            'x' => 'nullable|integer|min:0|max:'.MoodLayout::WIDTH,
            'y' => 'nullable|integer|min:0|max:'.MoodLayout::LONGEST,
            'w' => 'nullable|integer|min:1|max:'.MoodLayout::WIDTH,
            'h' => 'nullable|integer|min:1|max:5000',
        ], [
            'caption.required' => 'Give it a name.',
            'link.required' => 'It needs a link.',
            'link.url' => 'Write the link in full, starting https://',
            'body.required' => 'Write the note first.',
            'colours.required' => 'Add a colour first.',
            'colours.*.hex.regex' => 'Write each colour as # and six letters or numbers, like #C2A878.',
            'photo.required' => 'Add a photo, or a link to one (a Pinterest board, a reference).',
            'photo.mimes' => 'Add the photo as a JPG, PNG or WebP.',
            'photo.max' => 'The photo can be up to 5 MB.',
        ]);

        return $data + ['caption' => null, 'tone' => null] + ($kind === 'photo' ? ['link' => null] : []);
    }
}
