<?php

namespace Database\Seeders;

use App\Models\Account;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * The first person who can sign in: a superadmin, verified, from
 * OKJT_ADMIN_EMAIL / OKJT_ADMIN_PASSWORD in .env (config/admin.php).
 *
 * Safe to run on every deploy (the workflow does, with seed: true): a person
 * who is already there keeps the password they chose; only a new one gets
 * OKJT_ADMIN_PASSWORD. No demo data here: that comes in its own seeder.
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $email = config('admin.email');
        $password = config('admin.password');
        if (! $email || ! $password) {
            $this->command?->warn('Set OKJT_ADMIN_EMAIL and OKJT_ADMIN_PASSWORD in .env to create the first user.');

            return;
        }

        $user = User::firstOrNew(['email' => $email]);
        if (! $user->exists) {
            $user->forceFill([
                'name' => config('admin.name'),
                'password' => $password,
                'role' => config('okjt.roles.owner'),
                'email_verified_at' => now(),
            ]);
        }
        $user->forceFill(['is_superadmin' => true])->save();

        if (! $user->ownedAccount()) {
            Account::create(['name' => $user->name])->members()->attach($user->id, ['role' => config('okjt.accounts.owner_role')]);
        }
    }
}
