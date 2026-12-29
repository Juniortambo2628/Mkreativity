<?php

namespace App\Http\Controllers\Api;

use App\Models\Job;
use App\Models\JobPerson;
use App\Models\MoodItem;
use App\Support\MoodLayout;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The mood board: photos, links, notes, colour palettes, headings and
 * sections, arranged by the job's owners and editors, several at once. The
 * page asks for the board every few seconds, so each sees what the others
 * move and which piece they're on. It's on the job's link for everyone it's
 * sent to, and each model, creator and crew member marks it as seen from
 * their job page; owners and editors see who has, and who hasn't looked
 * since something was added or changed. Moving a piece doesn't ask them again.
 *
 * Comments and likes are the team's (viewers too), never on the link.
 *
 *   GET    /mood?on={item}          the board, who has seen it, who is on it (`on`: the piece you've picked)
 *   POST   /mood                    add a piece (multipart for a photo)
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
        $items = MoodItem::orderBy('id')->get();
        $changed = self::lastChange($job);
        $seen = DB::table('job_mood_seen')->where('job_id', $job->id)->pluck('seen_at', 'job_person_id');
        $names = DB::table('users')->whereIn('id', $items->pluck('added_by')->filter())->pluck('name', 'id');
        $likes = DB::table('job_mood_likes')->whereIn('mood_item_id', $items->pluck('id'))->get()->groupBy('mood_item_id');
        $comments = DB::table('job_mood_comments')->leftJoin('users', 'users.id', '=', 'job_mood_comments.user_id')
            ->where('job_mood_comments.job_id', $job->id)->orderBy('job_mood_comments.id')
            ->get(['job_mood_comments.id', 'mood_item_id', 'user_id', 'body', 'job_mood_comments.created_at', 'users.name'])->groupBy('mood_item_id');

        return $this->successResponse([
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
            'here' => $this->here($job, $user, $request->integer('on')),
            'can_edit' => in_array($user?->role, ['owner', 'editor'], true),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request, null);
        if (MoodItem::count() >= self::MOST) {
            throw ValidationException::withMessages(['kind' => 'The board holds up to '.self::MOST.' pieces. Take something off first.']);
        }
        $file = $request->file('photo');
        [$w, $h] = $file ? MoodLayout::photoSize($file->getRealPath()) : MoodLayout::SIZES[$data['kind']];
        $spot = isset($data['x'], $data['y']) ? [$data['x'], $data['y']] : MoodLayout::place(MoodItem::get(['id', 'x', 'y', 'w', 'h']), $w, $h);

        $item = new MoodItem(collect($data)->only(['kind', 'caption', 'link', 'body', 'colours', 'tone'])->all()
            + MoodLayout::fit(['x' => $spot[0], 'y' => $spot[1], 'w' => $w, 'h' => $h])
            // A section goes behind what's there, everything else in front.
            + ['z' => $data['kind'] === 'section' ? (int) MoodItem::min('z') - 1 : (int) MoodItem::max('z') + 1, 'added_by' => $request->user()->id]);
        if ($file) {
            $item->fill([
                'photo_path' => $file->storeAs('mood/'.CurrentWorkspace::id(), Str::uuid().'.'.strtolower($file->extension()), MoodItem::DISK),
                'photo_mime' => $file->getMimeType(),
            ]);
        }
        $item->save();
        // A board is filled many pieces at a time: the bell says so once.
        if (Cache::add('mood-bell:'.CurrentWorkspace::id(), true, now()->addMinutes(10))) {
            $this->notifyAdmin('MoodAdded', 'Mood board', 'Something new is on the mood board.', 'image', ['link' => '/dashboard/mood']);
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
        if (MoodItem::count() >= self::MOST) {
            return $this->errorResponse('The board holds up to '.self::MOST.' pieces. Take something off first.', 422);
        }
        $copy = $item->replicate();
        $copy->fill(MoodLayout::fit(['x' => $item->x + 40, 'y' => $item->y + 40, 'w' => $item->w, 'h' => $item->h]) + ['added_by' => $request->user()->id]);
        if ($item->kind !== 'section') {
            $copy->z = (int) MoodItem::max('z') + 1;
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
        if ($item->photo_path) {
            Storage::disk(MoodItem::DISK)->delete($item->photo_path);
        }
        $item->delete();

        return $this->deletedResponse('Taken off the mood board.');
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
        $this->notifyAdmin('MoodComment', 'Mood board', $request->user()->name.' said something about the mood board.', 'message-circle', ['link' => '/dashboard/mood?pick='.$item->id]);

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
        $found = MoodItem::withoutGlobalScopes()->where('job_id', $job->id)->find($item);

        return $found ? self::stream($found) : $this->notFoundResponse('That isn’t on the mood board.');
    }

    /** When the board last changed: an item added or changed. (Moving or removing one doesn't ask anyone to look again.) */
    public static function lastChange(Job $job): ?Carbon
    {
        $at = MoodItem::withoutGlobalScopes()->where('job_id', $job->id)->max('updated_at');

        return $at ? Carbon::parse($at) : null;
    }

    /** A piece as people on the job and the link see it: never who added it, or what the team says about it. */
    public static function present(MoodItem $i): array
    {
        return [
            'id' => $i->id,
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

    /** The others with the board open now, and the piece each has picked. Notes that you are, too. */
    private function here(Job $job, $user, int $on): array
    {
        $key = fn ($id) => "mood-here:{$job->id}:{$id}";
        Cache::put($key($user->id), $on, self::HERE_SECONDS);
        $others = DB::table('job_user')->join('users', 'users.id', '=', 'job_user.user_id')->where('job_id', $job->id)
            ->where('users.id', '!=', $user->id)->orderBy('users.name')->pluck('users.name', 'users.id');

        return $others->map(fn ($name, $id) => ['id' => $id, 'name' => $name, 'item' => Cache::get($key($id))])
            ->filter(fn ($p) => $p['item'] !== null)->map(fn ($p) => ['item' => $p['item'] ?: null] + $p)->values()->all();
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
