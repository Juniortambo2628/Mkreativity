<?php

namespace App\Signing;

use App\Models\LicenceVersion;

/**
 * A licence version's public number, for the licence check (/verify):
 * "MKR-" and the first ten characters of the version's SHA-256 fingerprint,
 * in two groups ("MKR-3FA9C-01B2E"). It is read from the fingerprint, so
 * nothing is added to a signed version, and it can't be guessed by counting.
 * Anyone with the number can check the licence; it shows no personal details.
 */
final class LicenceNumber
{
    private const LENGTH = 10;

    public static function for(LicenceVersion $version): string
    {
        $hex = strtoupper(substr($version->sha256, 0, self::LENGTH));

        return 'MKR-'.substr($hex, 0, 5).'-'.substr($hex, 5);
    }

    /** The version a number names, however it was typed (spaces, dashes, case), or null. */
    public static function find(string $typed): ?LicenceVersion
    {
        $plain = strtolower(preg_replace('/[^a-z0-9]/i', '', $typed));
        if (str_starts_with($plain, 'mkr')) {
            $plain = substr($plain, 3);
        }
        if (! preg_match('/^[0-9a-f]{'.self::LENGTH.'}$/', $plain)) {
            return null;
        }

        return LicenceVersion::withoutGlobalScopes()->where('sha256', 'like', $plain.'%')->oldest('id')->first();
    }
}
