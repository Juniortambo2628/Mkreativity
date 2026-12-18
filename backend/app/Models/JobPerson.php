<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * Someone on a job, with their part (brand, agency, model, creator, crew) and
 * their fee: a day rate and a usage fee, always apart. Their part is separate
 * from their role in the dashboard (owner, editor, viewer).
 */
class JobPerson extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    public const PARTS = ['brand', 'agency', 'model', 'creator', 'crew'];

    protected $table = 'job_people';

    protected string $revisionModule = 'people';

    protected $fillable = ['name', 'part', 'role', 'email', 'phone', 'day_rate', 'usage_fee'];

    protected $appends = ['total_fee'];

    protected function casts(): array
    {
        return ['day_rate' => 'integer', 'usage_fee' => 'integer'];
    }

    public function getTotalFeeAttribute(): int
    {
        return $this->day_rate + $this->usage_fee;
    }

    public function revisionLabel(): string
    {
        return $this->name;
    }
}
