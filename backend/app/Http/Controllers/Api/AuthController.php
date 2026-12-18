<?php

namespace App\Http\Controllers\Api;

use App\Models\Account;
use Illuminate\Database\Eloquent\Model;
use Okjt\Kit\Http\Controllers\AuthController as KitAuthController;

/**
 * Signing in, two-step codes, signing up, signing out and who you are: the
 * OKJT kit's. Signing up also makes your account, which you own.
 */
class AuthController extends KitAuthController
{
    protected function registered(Model $user, array $validated): array
    {
        $account = Account::create(['name' => $user->name]);
        $account->members()->attach($user->id, ['role' => config('okjt.accounts.owner_role')]);

        return ['account' => ['id' => $account->id, 'name' => $account->name]];
    }
}
