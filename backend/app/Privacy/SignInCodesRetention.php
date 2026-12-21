<?php

namespace App\Privacy;

use App\Models\SigningCode;
use Okjt\Kit\Auth\LoginCode;
use Okjt\Kit\Privacy\RetentionRule;

/** Sign-in and signing codes, used or not, a day after they were sent. */
class SignInCodesRetention implements RetentionRule
{
    public function label(): string
    {
        return 'Sign-in and signing codes';
    }

    public function period(): ?string
    {
        return '1 day after they were sent';
    }

    public function due(): int
    {
        return (new LoginCode)->prunable()->withoutGlobalScopes()->count() + (new SigningCode)->prunable()->withoutGlobalScopes()->count();
    }

    public function purge(): int
    {
        return (new LoginCode)->prunable()->withoutGlobalScopes()->delete() + (new SigningCode)->prunable()->withoutGlobalScopes()->delete();
    }
}
