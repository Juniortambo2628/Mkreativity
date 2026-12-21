<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Okjt\Kit\Workspace\BelongsToWorkspace;

/** Someone on a version was reminded to sign (POST /licence/remind): at most once a day each. */
class SigningReminder extends Model
{
    use BelongsToWorkspace;

    public $timestamps = false;

    protected $fillable = ['job_id', 'licence_version_id', 'job_person_id', 'sent_by', 'sent_at'];

    protected $casts = ['sent_at' => 'datetime'];
}
