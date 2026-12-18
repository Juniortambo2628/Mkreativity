<?php

namespace App\Http\Controllers\Api;

use App\Models\Note;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Okjt\Kit\Support\ApiResponse;

/** The starter module's API: the current workspace's notes (viewers may only read; EnforceRole). */
class NoteController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        return $this->successResponse(Note::latest('updated_at')->get());
    }

    public function store(Request $request): JsonResponse
    {
        return $this->createdResponse(Note::create($this->validated($request)), 'Note added');
    }

    public function update(Request $request, Note $note): JsonResponse
    {
        $note->update($this->validated($request));

        return $this->successResponse($note, 'Note saved');
    }

    public function destroy(Note $note): JsonResponse
    {
        $note->delete();

        return $this->deletedResponse('Note deleted');
    }

    private function validated(Request $request): array
    {
        return $request->validate(['title' => 'required|string|max:160', 'body' => 'nullable|string|max:10000']);
    }
}
