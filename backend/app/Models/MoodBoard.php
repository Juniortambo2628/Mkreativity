<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/** One of a job's mood boards. `shared_at`: on the job's link since then; null, only the team sees it. */
class MoodBoard extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    /** How many a job may have. */
    public const MOST = 12;

    /** The name of the first, when a piece is added before any board is. */
    public const FIRST = 'The Look';

    protected $table = 'job_mood_boards';

    protected string $revisionModule = 'mood';

    protected $fillable = ['name', 'shared_at'];

    protected $casts = ['shared_at' => 'datetime'];

    public function items(): HasMany
    {
        return $this->hasMany(MoodItem::class);
    }

    /** The open job's first board, made if there isn't one. */
    public static function starting(): self
    {
        return static::orderBy('id')->first() ?? static::create(['name' => self::FIRST, 'shared_at' => now()]);
    }

    /** The boards on a job's link, whichever job is open. */
    public static function shared(Job $job): Builder
    {
        return static::withoutGlobalScopes()->where('job_id', $job->id)->whereNotNull('shared_at')->orderBy('id');
    }

    public function revisionLabel(): string
    {
        return $this->name;
    }
}
