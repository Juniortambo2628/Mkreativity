<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * A note that someone on the job was paid: how much, when, how, and the
 * reference. The brand pays them directly; Mkreativity never holds or moves
 * money.
 */
class Payment extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    public const METHODS = ['mpesa', 'bank', 'cash', 'cheque', 'other'];

    // Not the kit's `payments` (its M-Pesa collection, which Mkreativity doesn't use).
    protected $table = 'job_payments';

    protected string $revisionModule = 'payments';

    protected $fillable = ['job_person_id', 'amount', 'paid_on', 'method', 'reference', 'wht_certificate', 'recorded_by'];

    protected function casts(): array
    {
        return ['amount' => 'integer', 'paid_on' => 'date:Y-m-d'];
    }

    public function person(): BelongsTo
    {
        return $this->belongsTo(JobPerson::class, 'job_person_id');
    }

    public function revisionLabel(): string
    {
        return 'Payment to '.($this->person?->name ?? 'someone');
    }
}
