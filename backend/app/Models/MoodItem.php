<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/** A photo or a link on the job's mood board, shown on the job's link. */
class MoodItem extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    public const DISK = 'local';

    protected $table = 'job_mood_items';

    protected string $revisionModule = 'mood';

    protected $fillable = ['caption', 'link', 'photo_path', 'photo_mime', 'added_by'];

    protected $hidden = ['photo_path'];

    public function revisionLabel(): string
    {
        return $this->caption ?: 'A mood board item';
    }
}
