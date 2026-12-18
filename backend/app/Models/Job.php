<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Str;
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

    public function brief(): HasOne
    {
        return $this->hasOne(Brief::class);
    }

    public function people(): HasMany
    {
        return $this->hasMany(JobPerson::class);
    }

    public function extras(): HasMany
    {
        return $this->hasMany(Extra::class);
    }

    public function callSheet(): HasMany
    {
        return $this->hasMany(CallSheetItem::class)->orderBy('starts_at');
    }

    /** The job's shareable link token: made the first time it's asked for. */
    public function linkToken(): string
    {
        if (! $this->link_token) {
            $this->forceFill(['link_token' => Str::random(40)])->save();
        }

        return $this->link_token;
    }

    /** A new token: the old link stops working. */
    public function resetLinkToken(): string
    {
        $this->forceFill(['link_token' => Str::random(40)])->save();

        return $this->link_token;
    }

    public static function findByLinkToken(string $token): ?self
    {
        return strlen($token) === 40 ? static::where('link_token', $token)->first() : null;
    }
}
