<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Okjt\Kit\Workspace\BelongsToWorkspace;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * A viewer asking to see the fees on a job. Owners and editors always see
 * them; a viewer sees them once an owner allows it, until it's taken back.
 */
class FeeAccessRequest extends Model
{
    use BelongsToWorkspace;

    protected $fillable = ['user_id', 'status', 'decided_by', 'decided_at'];

    protected function casts(): array
    {
        return ['decided_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** Whether this person may see the current job's fees. */
    public static function allows(?User $user): bool
    {
        $job = CurrentWorkspace::get();
        if (! $user || ! $job) {
            return false;
        }
        if (in_array($user->roleIn($job), [config('okjt.roles.owner'), 'editor'], true)) {
            return true;
        }

        return static::where('user_id', $user->id)->where('status', 'approved')->exists();
    }
}
