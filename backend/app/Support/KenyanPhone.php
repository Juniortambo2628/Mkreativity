<?php

namespace App\Support;

/**
 * Kenyan mobile numbers, as people write them ("0712 345 678",
 * "+254 712 345 678", "254712345678") and as Mkreativity keeps them
 * ("254712345678"). Mobile numbers start 07 or 01 after the 0.
 */
class KenyanPhone
{
    /** The number as 2547XXXXXXXX or 2541XXXXXXXX, or null if it isn't a Kenyan mobile number. */
    public static function normalise(?string $written): ?string
    {
        $digits = preg_replace('/\D/', '', (string) $written);
        $local = match (true) {
            strlen($digits) === 12 && str_starts_with($digits, '254') => substr($digits, 3),
            strlen($digits) === 10 && str_starts_with($digits, '0') => substr($digits, 1),
            strlen($digits) === 9 => $digits,
            default => null,
        };

        return $local && preg_match('/^[17]\d{8}$/', $local) ? '254'.$local : null;
    }

    /**
     * A phone number with all but its last three digits hidden, as the
     * prototype shows the contact on set: "0712 345 902" as "07** *** 902".
     * The first two stay for a Kenyan mobile (07 or 01), none otherwise.
     */
    public static function masked(?string $written): ?string
    {
        if (! $written) {
            return null;
        }
        $shown = self::display(self::normalise($written)) ?? $written;
        $kenyan = (bool) self::normalise($written);
        $digits = preg_match_all('/\d/', $shown);
        $seen = 0;

        return preg_replace_callback('/\d/', function ($m) use (&$seen, $digits, $kenyan) {
            $seen++;

            return ($kenyan && $seen <= 2) || $seen > $digits - 3 ? $m[0] : '*';
        }, $shown);
    }

    /** "254712345678" as "0712 345 678". */
    public static function display(?string $number): ?string
    {
        if (! $number || ! preg_match('/^254(\d{3})(\d{3})(\d{3})$/', $number, $m)) {
            return $number;
        }

        return "0{$m[1]} {$m[2]} {$m[3]}";
    }
}
