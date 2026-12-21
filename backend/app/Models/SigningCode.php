<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

/** A code sent to someone to sign with: only its hash is kept. Pruned a day after it was made. */
class SigningCode extends Model
{
    use Prunable;

    protected $fillable = ['job_person_id', 'licence_version_id', 'code_hash', 'sent_by', 'expires_at', 'used_at', 'requested_ip'];

    protected function casts(): array
    {
        return ['expires_at' => 'datetime', 'used_at' => 'datetime'];
    }

    public function prunable(): Builder
    {
        return static::where('created_at', '<', now()->subDay());
    }
}
