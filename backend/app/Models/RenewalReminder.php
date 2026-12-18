<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A note that everyone on a job was reminded its licence ends on `ends_on`: once per end date. */
class RenewalReminder extends Model
{
    protected $fillable = ['job_id', 'licence_version_id', 'ends_on', 'emails', 'sent_at'];

    protected function casts(): array
    {
        return ['ends_on' => 'date:Y-m-d', 'sent_at' => 'datetime', 'emails' => 'integer'];
    }
}
