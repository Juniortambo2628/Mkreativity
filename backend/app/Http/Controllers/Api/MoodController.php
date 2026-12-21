<?php

namespace App\Http\Controllers\Api;

use App\Models\Job;
use App\Models\JobPerson;
use App\Models\MoodItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The mood board: photos and links that show the look of the work, in the
 * job instead of in emails. It's on the job's link for everyone it's sent
 * to, and each model, creator and crew member marks it as seen from their
 * job page; owners and editors see who has, and who hasn't looked since it
 * last changed.
 *
 *   GET    /mood               the board, and who has seen it
 *   POST   /mood               add a photo or a link (multipart)
 *   POST   /mood/{item}        change its caption or link
 *   DELETE /mood/{item}        take it off
 *   GET    /mood/{item}/photo  its photo, for people on the job
 *
 * On the link (public, by its token): GET /link/{token}/mood/{item}.
 * From your job page: POST /work/{slug}/mood-seen (WorkController).
 */
class MoodController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    /** The parts who are asked to look at the board. */
    public const LOOKERS = ['model', 'creator', 'crew'];

    private const PHOTO_TYPES = 'jpg,jpeg,png,webp';

    private const PHOTO_MAX_KB = 5120;

    public function index(Request $request): JsonResponse
    {
        $job = CurrentWorkspace::get();
        $items = MoodItem::orderBy('id')->get();
        $changed = self::lastChange($job);
        $seen = DB::table('job_mood_seen')->where('job_id', $job->id)->pluck('seen_at', 'job_person_id');

        return $this->successResponse([
            'items' => $items->map(fn (MoodItem $i) => self::present($i)),
            'people' => JobPerson::whereIn('part', self::LOOKERS)->orderBy('name')->get(['id', 'name', 'part'])->map(fn (JobPerson $p) => [
                'name' => $p->name,
                'part' => $p->part,
                'seen_at' => $seen[$p->id] ?? null,
                'up_to_date' => isset($seen[$p->id]) && (! $changed || Carbon::parse($seen[$p->id])->gte($changed)),
            ]),
            'can_edit' => in_array($request->user()?->role, ['owner', 'editor'], true),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request, true);
        if (! $request->hasFile('photo') && blank($data['link'] ?? null)) {
            throw ValidationException::withMessages(['photo' => 'Add a photo, or a link to one (a Pinterest board, a reference).']);
        }
        $item = new MoodItem(['caption' => $data['caption'] ?? null, 'link' => $data['link'] ?? null, 'added_by' => $request->user()->id]);
        if ($file = $request->file('photo')) {
            $item->fill([
                'photo_path' => $file->storeAs('mood/'.CurrentWorkspace::id(), Str::uuid().'.'.strtolower($file->extension()), MoodItem::DISK),
                'photo_mime' => $file->getMimeType(),
            ]);
        }
        $item->save();
        $this->notifyAdmin('MoodAdded', 'Mood board', 'Something new is on the mood board.', 'image', ['link' => '/dashboard/mood']);

        return $this->createdResponse(self::present($item), 'On the mood board.');
    }

    public function update(Request $request, MoodItem $item): JsonResponse
    {
        $data = $this->validated($request, false);
        if (! $item->photo_path && blank($data['link'] ?? null)) {
            throw ValidationException::withMessages(['link' => 'Without a photo, it needs a link.']);
        }
        $item->fill(['caption' => $data['caption'] ?? null, 'link' => $data['link'] ?? null])->save();

        return $this->successResponse(self::present($item), 'Saved');
    }

    public function destroy(MoodItem $item): JsonResponse
    {
        if ($item->photo_path) {
            Storage::disk(MoodItem::DISK)->delete($item->photo_path);
        }
        $item->delete();

        return $this->deletedResponse('Taken off the mood board.');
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

    /** When the board last changed: an item added or changed. (A removal doesn't ask anyone to look again.) */
    public static function lastChange(Job $job): ?Carbon
    {
        $at = MoodItem::withoutGlobalScopes()->where('job_id', $job->id)->max('updated_at');

        return $at ? Carbon::parse($at) : null;
    }

    /** The board as people on the job and the link see it; photos through $photoUrl. */
    public static function present(MoodItem $i): array
    {
        return [
            'id' => $i->id,
            'caption' => $i->caption,
            'link' => $i->link,
            'has_photo' => filled($i->photo_path),
            'photo_version' => $i->photo_path ? substr(md5($i->photo_path), 0, 8) : null,
        ];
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

    private function validated(Request $request, bool $new): array
    {
        return $request->validate([
            'caption' => 'nullable|string|max:200',
            'link' => 'nullable|url:https|max:300',
            'photo' => ($new ? 'nullable|' : 'prohibited|').'file|mimes:'.self::PHOTO_TYPES.'|max:'.self::PHOTO_MAX_KB,
        ], [
            'link.url' => 'Write the link in full, starting https://',
            'photo.mimes' => 'Add the photo as a JPG, PNG or WebP.',
            'photo.max' => 'The photo can be up to 5 MB.',
        ]);
    }
}
