<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Okjt\Kit\Revisions\RecordsRevisions;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/**
 * Someone on a job, with their part (brand, agency, model, creator, crew) and
 * their fee: a day rate and a usage fee, always apart, any withholding tax
 * the brand deducts, and the day they're paid by. Their release says what is
 * recorded of them (MEDIA); whether AI copies may be made is theirs to say
 * when they sign (Signature::ai_copies). Their part is separate
 * from their role in the dashboard (owner, editor, viewer).
 */
class JobPerson extends Model
{
    use BelongsToWorkspace, RecordsRevisions;

    public const PARTS = ['brand', 'agency', 'model', 'creator', 'crew'];

    protected $table = 'job_people';

    protected string $revisionModule = 'people';

    /** What only those allowed to see the job's fees see (FeeAccessRequest). */
    public const FEE_FIELDS = ['day_rate', 'usage_fee', 'renewal_fees', 'total_fee', 'tax_percent', 'tax_amount', 'net_fee'];

    /** What can be recorded of someone, for their release. */
    public const MEDIA = ['photo', 'video', 'voice', 'name'];

    /** The parts that appear in the work, so their release says what is recorded of them. */
    public const APPEARS = ['model', 'creator'];

    protected $fillable = ['name', 'part', 'role', 'email', 'phone', 'day_rate', 'usage_fee', 'tax_percent', 'pay_by', 'media'];

    protected $appends = ['total_fee', 'tax_amount', 'net_fee'];

    /**
     * Their M-Pesa number: entered by them (PUT /work/{slug}/mpesa), never
     * by the owner, and shown only to them and to those who may see the
     * fees (Payments). Encrypted, and kept out of the version history.
     */
    protected $hidden = ['mpesa_number'];

    protected function casts(): array
    {
        return ['day_rate' => 'integer', 'usage_fee' => 'integer', 'renewal_fees' => 'integer', 'tax_percent' => 'integer', 'pay_by' => 'date:Y-m-d', 'media' => 'array', 'mpesa_number' => 'encrypted'];
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    /** Their whole fee: day rate, usage fee and every renewal since (renewal_fees, set only by renewing). */
    public function getTotalFeeAttribute(): int
    {
        return $this->day_rate + $this->usage_fee + (int) $this->renewal_fees;
    }

    /** The tax deducted, to the nearest shilling. */
    public function getTaxAmountAttribute(): int
    {
        return (int) round($this->total_fee * ($this->tax_percent ?? 0) / 100);
    }

    /** What reaches them. */
    public function getNetFeeAttribute(): int
    {
        return $this->total_fee - $this->tax_amount;
    }

    /**
     * How their payment stands on $today (a Kenyan day, Y-m-d): paid,
     * overdue, part-paid, due, or no-date. $paid is what's been recorded.
     */
    public function paymentStatus(int $paid, string $today): string
    {
        return match (true) {
            $paid >= $this->net_fee => 'paid',
            $this->pay_by && $this->pay_by->toDateString() < $today => 'overdue',
            $paid > 0 => 'part-paid',
            (bool) $this->pay_by => 'due',
            default => 'no-date',
        };
    }

    public function revisionLabel(): string
    {
        return $this->name;
    }

    /** Their M-Pesa number alone doesn't make a new version in the history. */
    public function revisionIgnored(): array
    {
        return ['mpesa_number'];
    }
}
