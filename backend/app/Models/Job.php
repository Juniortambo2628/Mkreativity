<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Okjt\Kit\Workspace\Workspace;

/** A job: what people work on together (the kit's workspace). Requests name it by its slug. */
class Job extends Model implements Workspace
{
    protected $fillable = ['name', 'slug', 'status', 'account_id'];

    public static function findByKey(?string $key): ?self
    {
        return $key ? static::where('slug', $key)->first() : null;
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    /** jobs have no public pages, so there's nothing to publish. */
    public function isPublished(): bool
    {
        return true;
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class);
    }
}
