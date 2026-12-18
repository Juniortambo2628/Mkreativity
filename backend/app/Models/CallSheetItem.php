<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/** One line of a job's call sheet: when, what and where. */
class CallSheetItem extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    protected string $revisionModule = 'call-sheet';

    protected $fillable = ['starts_at', 'ends_at', 'title', 'location', 'notes'];

    protected function casts(): array
    {
        return ['starts_at' => 'datetime:Y-m-d\TH:i', 'ends_at' => 'datetime:Y-m-d\TH:i'];
    }

    public function revisionLabel(): string
    {
        return $this->title;
    }
}
