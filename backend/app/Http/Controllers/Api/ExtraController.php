<?php

namespace App\Http\Controllers\Api;

use App\Models\Extra;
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
 * The extras check: each track, place or artwork in the work, marked clear,
 * ask or replace. "Clear" needs proof, and records who cleared it and when.
 *
 *   GET    /extras                the extras and how they stand
 *   POST   /extras                add one (owners and editors)
 *   POST   /extras/{extra}        change one, with a proof file if there is one (multipart, so POST)
 *   DELETE /extras/{extra}        take one off (kept in the history)
 *   GET    /extras/{extra}/proof  the proof file (owners and editors)
 *
 * Proof files are kept on the private disk and never deleted: an older
 * licence version may name one by its fingerprint.
 */
class ExtraController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    /** What a proof file may be: a PDF or a photo of the permission. Never SVG or HTML. */
    private const PROOF_TYPES = 'pdf,jpg,jpeg,png,webp';

    private const PROOF_MAX_KB = 10240;

    public function index(Request $request): JsonResponse
    {
        $extras = Extra::with(['chosenBy:id,name,part', 'clearer:id,name'])->orderBy('id')->get();

        return $this->successResponse([
            'extras' => $extras->map(fn (Extra $e) => $this->present($e)),
            'counts' => collect(Extra::STATUSES)->mapWithKeys(fn ($s) => [$s => $extras->where('status', $s)->count()]),
            'can_edit' => $this->canWrite($request),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $extra = $this->save(new Extra, $request);
        $this->notifyAdmin('ExtraAdded', 'Extra added', "{$extra->name} was added to the extras.", 'music', ['link' => '/dashboard/extras']);

        return $this->createdResponse($this->present($extra), $this->said($extra, true));
    }

    public function update(Request $request, Extra $extra): JsonResponse
    {
        $wasClear = $extra->status === 'clear';
        $extra = $this->save($extra, $request);
        if ($extra->status === 'clear' && ! $wasClear) {
            $this->notifyAdmin('ExtraCleared', 'Extra cleared', "{$extra->name} is clear, with proof.", 'circle-check', ['link' => '/dashboard/extras']);
        }

        return $this->successResponse($this->present($extra), $this->said($extra, false));
    }

    public function destroy(Extra $extra): JsonResponse
    {
        $extra->delete();

        return $this->deletedResponse('Taken off the extras. It stays in the version history.');
    }

    public function proof(Request $request, Extra $extra): StreamedResponse|JsonResponse
    {
        if (! $this->canWrite($request)) {
            return $this->errorResponse('Only the job’s owners and editors can open the proof.', 403);
        }
        if (! $extra->proof_path || ! Storage::disk(Extra::DISK)->exists($extra->proof_path)) {
            return $this->notFoundResponse('There’s no proof file for this one.');
        }

        return Storage::disk(Extra::DISK)->download($extra->proof_path, $extra->proof_name, [
            'Content-Type' => $extra->proof_mime,
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function save(Extra $extra, Request $request): Extra
    {
        $data = $request->validate([
            'kind' => ['required', Rule::in(Extra::KINDS)],
            'name' => 'required|string|max:120',
            'detail' => 'nullable|string|max:500',
            'chosen_by_person_id' => ['nullable', 'integer', CurrentWorkspace::exists('job_people')],
            'status' => ['required', Rule::in(Extra::STATUSES)],
            'proof' => 'nullable|file|mimes:'.self::PROOF_TYPES.'|max:'.self::PROOF_MAX_KB,
            'proof_link' => 'nullable|url:https|max:300',
            'proof_note' => 'nullable|string|max:500',
        ], [
            'kind.*' => 'Choose music, a place or artwork.',
            'name.required' => 'Write what it is: the track, the place or the artwork.',
            'chosen_by_person_id.exists' => 'Choose someone on this job.',
            'proof.mimes' => 'Attach the proof as a PDF or a photo (JPG, PNG or WebP).',
            'proof.max' => 'The proof can be up to 10 MB.',
            'proof_link.url' => 'Write the link in full, starting https://',
        ]);

        // A different track or place isn't cleared by the old one's proof.
        $renamed = $extra->exists && ($extra->kind !== $data['kind'] || $extra->name !== $data['name']);
        $newProof = $request->hasFile('proof') || ($data['proof_link'] ?? null) !== $extra->proof_link;
        if ($renamed && ! $newProof) {
            $extra->fill(['proof_path' => null, 'proof_name' => null, 'proof_mime' => null, 'proof_size' => null, 'proof_sha256' => null, 'proof_link' => null, 'proof_note' => null]);
            $data['proof_link'] = null;
        }

        $extra->fill(collect($data)->except('proof')->all());
        if ($file = $request->file('proof')) {
            $path = $file->storeAs('extras/'.CurrentWorkspace::id(), Str::uuid().'.'.strtolower($file->extension()), Extra::DISK);
            $extra->fill([
                'proof_path' => $path,
                'proof_name' => Str::limit($file->getClientOriginalName(), 150, ''),
                'proof_mime' => $file->getMimeType(),
                'proof_size' => $file->getSize(),
                'proof_sha256' => hash_file('sha256', $file->getRealPath()),
            ]);
        }

        if ($extra->status === 'clear') {
            if (! $extra->hasProof()) {
                throw ValidationException::withMessages(['proof' => 'To mark it clear, attach the proof: the permission or licence, or a link to it.']);
            }
            if (! $extra->cleared_at || $extra->isDirty(['status', 'proof_sha256', 'proof_link'])) {
                $extra->fill(['cleared_by' => $request->user()->id, 'cleared_at' => now()]);
            }
        } else {
            $extra->fill(['cleared_by' => null, 'cleared_at' => null]);
        }
        $extra->save();

        return $extra->load(['chosenBy:id,name,part', 'clearer:id,name']);
    }

    private function said(Extra $extra, bool $new): string
    {
        return match ($extra->status) {
            'clear' => "{$extra->name} is clear.",
            'replace' => "{$extra->name} is marked to replace.",
            default => $new ? "{$extra->name} added. Ask, then attach the proof to clear it." : 'Saved.',
        };
    }

    private function present(Extra $e): array
    {
        return [
            'id' => $e->id,
            'kind' => $e->kind,
            'name' => $e->name,
            'detail' => $e->detail,
            'status' => $e->status,
            'chosen_by' => $e->chosenBy ? ['id' => $e->chosenBy->id, 'name' => $e->chosenBy->name, 'part' => $e->chosenBy->part] : null,
            'cleared_by' => $e->status === 'clear' ? $e->clearer?->name : null,
            'cleared_at' => $e->cleared_at,
            'proof' => $e->hasProof() ? [
                'file' => $e->proof_path ? ['name' => $e->proof_name, 'size' => $e->proof_size, 'sha256' => $e->proof_sha256] : null,
                'link' => $e->proof_link,
                'note' => $e->proof_note,
            ] : ($e->proof_note ? ['file' => null, 'link' => null, 'note' => $e->proof_note] : null),
        ];
    }

    private function canWrite(Request $request): bool
    {
        return in_array($request->user()?->role, ['owner', 'editor'], true);
    }
}
