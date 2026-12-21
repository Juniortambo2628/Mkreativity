<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Okjt\Kit\Accounts\HasTeam;

/**
 * A customer: owns jobs; its people are owners or staff (HasTeam). Its plan
 * (plan, plan_expires_at, extra_seats) is given by hand at /admin/plans, and
 * on Pro and Studio its brand (name, logo, colour) is on its jobs' links.
 */
class Account extends Model
{
    use HasTeam;

    protected $fillable = ['name'];

    protected $hidden = ['brand_logo'];

    protected function casts(): array
    {
        return ['plan_expires_at' => 'datetime', 'extra_seats' => 'integer'];
    }
}
