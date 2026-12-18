<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * Someone's signature on a licence version, and its proof record: who, when,
 * the device and address it came from, how they proved who they are, and
 * the exact document they were shown with its SHA-256, and their answer on
 * AI copies when they were asked (null when not). Never changed.
 */
class Signature extends Model
{
    use BelongsToWorkspace;

    protected $fillable = [
        'job_id', 'licence_version_id', 'job_person_id', 'user_id', 'name', 'part', 'email',
        'document', 'document_sha256', 'method', 'method_detail', 'verified_at', 'signed_at', 'ip', 'user_agent', 'device', 'ai_copies',
    ];

    protected $hidden = ['document', 'user_agent', 'ip', 'email'];

    protected function casts(): array
    {
        return ['verified_at' => 'datetime', 'signed_at' => 'datetime', 'ai_copies' => 'boolean'];
    }

    public function version(): BelongsTo
    {
        return $this->belongsTo(LicenceVersion::class, 'licence_version_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** The stored document still matches its fingerprint. */
    public function isIntact(): bool
    {
        return hash_equals($this->document_sha256, hash('sha256', $this->document));
    }
}
