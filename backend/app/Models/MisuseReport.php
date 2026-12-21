<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Someone checking a licence (/verify) saw the work running where it may not:
 * where, what they noticed, and an email to answer them if they gave one.
 * Their email goes only to the job's owners; reports are deleted after a year
 * (MisuseReportsRetention) or when they ask (PeopleEraser).
 */
class MisuseReport extends Model
{
    public const KEEP_DAYS = 365;

    protected $fillable = ['job_id', 'licence_version_id', 'where', 'note', 'email'];
}
