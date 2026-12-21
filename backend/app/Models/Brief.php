<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * A job's brief and usage: what the job is, what the work is for (the
 * release's purpose) and whether the brand asks for AI copies, where and for how long the work may run, and the renewal fee (a percentage of each person's whole fee,
 * paid again if the brand renews). One per job.
 */
class Brief extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    protected $table = 'job_briefs';

    protected string $revisionModule = 'brief';

    protected $fillable = [
        'kind', 'shoot_on', 'location', 'brief', 'purpose', 'ai_copies_asked', 'on_set_contact_id',
        'platforms', 'countries', 'usage_starts_on', 'usage_ends_on', 'paid_promotion', 'exclusive',
        'renewal_percent', 'brand_kra_pin',
    ];

    protected function casts(): array
    {
        return [
            'shoot_on' => 'date:Y-m-d',
            'usage_starts_on' => 'date:Y-m-d',
            'usage_ends_on' => 'date:Y-m-d',
            'platforms' => 'array',
            'countries' => 'array',
            'paid_promotion' => 'boolean',
            'exclusive' => 'boolean',
            'ai_copies_asked' => 'boolean',
            'renewal_percent' => 'integer',
        ];
    }

    public function revisionLabel(): string
    {
        return 'The brief';
    }
}
