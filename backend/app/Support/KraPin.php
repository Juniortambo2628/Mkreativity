<?php

namespace App\Support;

/** A KRA PIN: A or P, nine digits, a letter (A123456789B). */
class KraPin
{
    public const PATTERN = '/^\s*[AaPp]\d{9}[A-Za-z]\s*$/';

    public const MESSAGE = 'Write the KRA PIN as it is on the certificate: a letter, nine numbers and a letter, like A123456789B.';

    public static function normalise(?string $pin): ?string
    {
        $pin = strtoupper(trim((string) $pin));

        return $pin === '' ? null : $pin;
    }
}
