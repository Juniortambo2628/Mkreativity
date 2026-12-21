<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** A pay-by reminder sent (payments:remind): once per person, pay-by date and stage. */
class PaymentReminder extends Model
{
    public $timestamps = false;

    protected $fillable = ['job_id', 'job_person_id', 'pay_by', 'stage', 'sent_at'];

    protected $casts = ['pay_by' => 'date', 'sent_at' => 'datetime'];
}
