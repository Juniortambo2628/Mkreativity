<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * One version of a job's licence: the plan frozen as it was, with its
 * SHA-256. Never changed after it's made; a change to the plan makes a new
 * version, and everyone signs that one.
 */
class LicenceVersion extends Model
{
    use BelongsToWorkspace;

    protected $fillable = ['job_id', 'number', 'terms', 'terms_sha256', 'sha256', 'created_by'];

    protected function casts(): array
    {
        return ['terms' => 'array', 'number' => 'integer'];
    }

    public function signatures(): HasMany
    {
        return $this->hasMany(Signature::class);
    }

    public function maker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** The job's latest version, if it has one. */
    public static function currentFor(Job $job): ?self
    {
        return static::withoutGlobalScopes()->where('job_id', $job->id)->latest('number')->first();
    }
}
