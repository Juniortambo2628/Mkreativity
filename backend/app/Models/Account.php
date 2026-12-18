<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Okjt\Kit\Accounts\HasTeam;

/** A customer: owns jobs; its people are owners or staff (HasTeam). */
class Account extends Model
{
    use HasTeam;

    protected $fillable = ['name'];
}
