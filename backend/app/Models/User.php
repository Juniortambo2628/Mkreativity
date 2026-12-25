<?php

namespace App\Models;

use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Okjt\Kit\Accounts\HasAccounts;
use Okjt\Kit\Auth\VerifyEmail;
use Okjt\Kit\Workspace\HasWorkspaceRoles;

/**
 * Someone who signs in to Mkreativity. Their role is per job
 * (HasWorkspaceRoles: `role` is their role in the current one), and they own or work for accounts (HasAccounts).
 * `is_superadmin` marks the people who run the platform.
 */
class User extends Authenticatable implements MustVerifyEmail
{
    use HasAccounts, HasApiTokens, HasFactory, HasWorkspaceRoles, Notifiable;

    protected $fillable = ['name', 'email', 'password', 'role'];

    protected $hidden = ['password', 'remember_token', 'two_factor_secret', 'two_factor_recovery_codes', 'kra_pin', 'whatsapp_number', 'whatsapp_agreed_at'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_superadmin' => 'boolean',
            'kra_pin' => 'encrypted',
            'whatsapp_number' => 'encrypted',
            'whatsapp_agreed_at' => 'datetime',
            'two_factor_confirmed_at' => 'datetime',
            'last_active_at' => 'datetime',
            'invite_accepted_at' => 'datetime',
        ];
    }

    /** The kit's verification email: a signed link to the app's /verify-email page. */
    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new VerifyEmail);
    }
}
