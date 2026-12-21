<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * A place or a person being considered for the job: an option until someone
 * on the job chooses or drops it, which records who and when. A chosen place
 * can become the shoot's place, and a chosen person can join the job.
 */
class ShortlistOption extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    public const KINDS = ['location', 'talent'];

    public const STATUSES = ['option', 'chosen', 'dropped'];

    /** The parts someone on a talent shortlist can join the job as. */
    public const TALENT_PARTS = ['model', 'creator', 'crew'];

    public const DISK = 'local';

    protected $table = 'job_options';

    protected string $revisionModule = 'shortlists';

    protected $fillable = ['kind', 'name', 'part', 'detail', 'link', 'photo_path', 'photo_mime', 'status', 'decision_note', 'added_by', 'decided_by', 'decided_at', 'used_at'];

    protected $hidden = ['photo_path'];

    protected function casts(): array
    {
        return ['decided_at' => 'datetime', 'used_at' => 'datetime'];
    }

    public function adder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'added_by');
    }

    public function decider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }

    public function revisionLabel(): string
    {
        return $this->name ?: 'An option';
    }
}
