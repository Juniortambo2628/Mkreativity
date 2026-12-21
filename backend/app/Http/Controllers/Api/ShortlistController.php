<?php

namespace App\Http\Controllers\Api;

use App\Billing\PlanRules;
use App\Models\Brief;
use App\Models\JobPerson;
use App\Models\ShortlistOption;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Shortlists: the places and people being considered for the job, in one
 * place instead of an email chain. Each is an option until someone on the
 * job chooses it or drops it; the job keeps who decided and when. A chosen
 * place can become the shoot's place on the brief, and a chosen person can
 * join the job (People and fees).
 *
 *   GET    /shortlists                       the options, by kind
 *   POST   /shortlists                       add one, with a photo (multipart)
 *   POST   /shortlists/{option}              change one (multipart, so POST)
 *   DELETE /shortlists/{option}              take one off
 *   POST   /shortlists/{option}/decide       { status: chosen | dropped | option, note? }
 *   POST   /shortlists/{option}/use          the place onto the brief, or the person onto the job
 *   GET    /shortlists/{option}/photo        its photo, for people on the job
 */
class ShortlistController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    private const PHOTO_TYPES = 'jpg,jpeg,png,webp';

    private const PHOTO_MAX_KB = 5120;

    public function index(Request $request): JsonResponse
    {
        $options = ShortlistOption::with(['adder:id,name', 'decider:id,name'])->orderBy('id')->get();

        return $this->successResponse([
            'options' => $options->map(fn (ShortlistOption $o) => $this->present($o)),
            'can_edit' => $this->canWrite($request),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $option = $this->save(new ShortlistOption(['added_by' => $request->user()->id]), $request);

        return $this->createdResponse($this->present($option), "{$option->name} is on the shortlist.");
    }

    public function update(Request $request, ShortlistOption $option): JsonResponse
    {
        return $this->successResponse($this->present($this->save($option, $request)), 'Saved');
    }

    public function destroy(ShortlistOption $option): JsonResponse
    {
        if ($option->photo_path) {
            Storage::disk(ShortlistOption::DISK)->delete($option->photo_path);
        }
        $option->delete();

        return $this->deletedResponse('Taken off the shortlist.');
    }

    public function decide(Request $request, ShortlistOption $option): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(ShortlistOption::STATUSES)],
            'note' => 'nullable|string|max:300',
        ]);
        $open = $data['status'] === 'option';
        $option->fill([
            'status' => $data['status'],
            'decision_note' => $open ? null : ($data['note'] ?? null),
            'decided_by' => $open ? null : $request->user()->id,
            'decided_at' => $open ? null : now(),
        ])->save();

        if ($data['status'] === 'chosen') {
            $what = $option->kind === 'location' ? 'place' : 'person';
            $this->notifyAdmin('OptionChosen', 'Chosen', "{$request->user()->name} chose {$option->name} as the {$what}.", 'circle-check', ['link' => '/dashboard/shortlists']);
        }
        $said = match ($data['status']) {
            'chosen' => "{$option->name} is chosen.",
            'dropped' => "{$option->name} is dropped.",
            default => "{$option->name} is an option again.",
        };

        return $this->successResponse($this->present($option->load(['adder:id,name', 'decider:id,name'])), $said);
    }

    public function use(ShortlistOption $option): JsonResponse
    {
        if ($option->status !== 'chosen') {
            return $this->errorResponse('Choose it first.', 422);
        }
        if ($option->kind === 'location') {
            $brief = Brief::first() ?? new Brief;
            $brief->location = Str::limit($option->name, 255, '');
            $brief->save();
            $said = "{$option->name} is the shoot’s place on the brief.";
        } else {
            if (JobPerson::whereRaw('lower(name) = ?', [Str::lower($option->name)])->exists()) {
                return $this->errorResponse("{$option->name} is already on the job.", 422);
            }
            PlanRules::ensurePeople(CurrentWorkspace::get());
            JobPerson::create(['name' => $option->name, 'part' => $option->part ?: 'model', 'day_rate' => 0, 'usage_fee' => 0, 'tax_percent' => 5]);
            $said = "{$option->name} is on the job. Add their fee and contacts on People and fees.";
        }
        $option->forceFill(['used_at' => now()])->save();

        return $this->successResponse($this->present($option->load(['adder:id,name', 'decider:id,name'])), $said);
    }

    public function photo(ShortlistOption $option): StreamedResponse|JsonResponse
    {
        if (! $option->photo_path || ! Storage::disk(ShortlistOption::DISK)->exists($option->photo_path)) {
            return $this->notFoundResponse('There’s no photo for this one.');
        }

        return Storage::disk(ShortlistOption::DISK)->response($option->photo_path, null, [
            'Content-Type' => $option->photo_mime, 'X-Content-Type-Options' => 'nosniff', 'Cache-Control' => 'private, max-age=300',
        ]);
    }

    private function save(ShortlistOption $option, Request $request): ShortlistOption
    {
        $data = $request->validate([
            'kind' => ['required', Rule::in(ShortlistOption::KINDS)],
            'name' => 'required|string|max:120',
            'part' => ['nullable', Rule::in(ShortlistOption::TALENT_PARTS)],
            'detail' => 'nullable|string|max:500',
            'link' => 'nullable|url:https|max:300',
            'photo' => 'nullable|file|mimes:'.self::PHOTO_TYPES.'|max:'.self::PHOTO_MAX_KB,
            'remove_photo' => 'boolean',
        ], [
            'kind.*' => 'Choose a place or a person.',
            'name.required' => 'Write the place or the person’s name.',
            'link.url' => 'Write the link in full, starting https://',
            'photo.mimes' => 'Add the photo as a JPG, PNG or WebP.',
            'photo.max' => 'The photo can be up to 5 MB.',
        ]);
        if ($option->exists && $option->kind !== $data['kind']) {
            throw ValidationException::withMessages(['kind' => 'A place stays a place and a person a person. Add it again instead.']);
        }
        $data['part'] = $data['kind'] === 'talent' ? ($data['part'] ?? 'model') : null;
        $option->fill(collect($data)->only(['kind', 'name', 'part', 'detail', 'link'])->all());

        if ($request->boolean('remove_photo') || $request->hasFile('photo')) {
            if ($option->photo_path) {
                Storage::disk(ShortlistOption::DISK)->delete($option->photo_path);
            }
            $option->fill(['photo_path' => null, 'photo_mime' => null]);
        }
        if ($file = $request->file('photo')) {
            $option->fill([
                'photo_path' => $file->storeAs('shortlists/'.CurrentWorkspace::id(), Str::uuid().'.'.strtolower($file->extension()), ShortlistOption::DISK),
                'photo_mime' => $file->getMimeType(),
            ]);
        }
        $option->save();

        return $option->load(['adder:id,name', 'decider:id,name']);
    }

    private function present(ShortlistOption $o): array
    {
        return [
            'id' => $o->id,
            'kind' => $o->kind,
            'name' => $o->name,
            'part' => $o->part,
            'detail' => $o->detail,
            'link' => $o->link,
            'has_photo' => filled($o->photo_path),
            'photo_version' => $o->photo_path ? substr(md5($o->photo_path), 0, 8) : null,
            'status' => $o->status,
            'decision_note' => $o->decision_note,
            'added_by' => $o->adder?->name,
            'decided_by' => $o->status === 'option' ? null : $o->decider?->name,
            'decided_at' => $o->decided_at,
            'used_at' => $o->used_at,
            'created_at' => $o->created_at,
        ];
    }

    private function canWrite(Request $request): bool
    {
        return in_array($request->user()?->role, ['owner', 'editor'], true);
    }
}
