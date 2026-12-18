<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * A track, place or artwork in the work, marked clear, ask or replace.
 * "Clear" needs proof: a file (a permission, a licence), a link, or both.
 * It records who on the job chose it and who cleared it.
 */
class Extra extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    public const KINDS = ['music', 'place', 'artwork'];

    public const STATUSES = ['clear', 'ask', 'replace'];

    /** Where proof files are kept: the private disk, never the public one. */
    public const DISK = 'local';

    protected $table = 'job_extras';

    protected string $revisionModule = 'extras';

    protected $fillable = [
        'kind', 'name', 'detail', 'chosen_by_person_id', 'status',
        'proof_path', 'proof_name', 'proof_mime', 'proof_size', 'proof_sha256', 'proof_link', 'proof_note',
        'cleared_by', 'cleared_at',
    ];

    protected $hidden = ['proof_path'];

    protected function casts(): array
    {
        return ['proof_size' => 'integer', 'cleared_at' => 'datetime'];
    }

    public function chosenBy(): BelongsTo
    {
        return $this->belongsTo(JobPerson::class, 'chosen_by_person_id');
    }

    public function clearer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cleared_by');
    }

    public function hasProof(): bool
    {
        return filled($this->proof_path) || filled($this->proof_link);
    }

    public function revisionLabel(): string
    {
        return $this->name ?: 'An extra';
    }
}
