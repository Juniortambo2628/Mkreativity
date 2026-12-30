<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * A piece of the job's mood board, shown on the job's link: a photo, a link,
 * a note, a colour palette, a heading or a section, with its place and size.
 * Moving pieces isn't kept in the version history; everything else is.
 */
class MoodItem extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    public const DISK = 'local';

    public const KINDS = ['photo', 'link', 'note', 'palette', 'heading', 'section'];

    public const TONES = ['sand', 'gold', 'rose', 'sage', 'sky', 'plain'];

    protected $table = 'job_mood_items';

    protected string $revisionModule = 'mood';

    protected $fillable = ['kind', 'caption', 'link', 'body', 'colours', 'tone', 'photo_path', 'photo_mime', 'x', 'y', 'w', 'h', 'z', 'added_by'];

    protected $hidden = ['photo_path'];

    protected $casts = ['colours' => 'array', 'x' => 'integer', 'y' => 'integer', 'w' => 'integer', 'h' => 'integer', 'z' => 'integer'];

    public function revisionLabel(): string
    {
        return $this->caption ?: ($this->body ? Str::limit($this->body, 60) : 'A mood board item');
    }

    /** Brought back from the history after its board was deleted (or from before there were several): it goes on the first. */
    protected static function booted(): void
    {
        static::creating(function (self $item) {
            if (! $item->mood_board_id || ! MoodBoard::whereKey($item->mood_board_id)->exists()) {
                $item->mood_board_id = MoodBoard::starting()->id;
            }
        });
    }
}
