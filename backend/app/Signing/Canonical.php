<?php

namespace App\Signing;

/**
 * One way to write a document as bytes, so its SHA-256 is the same every
 * time: JSON with every object's keys sorted, no escaped slashes or
 * letters, no spaces.
 */
class Canonical
{
    public static function json(array $value): string
    {
        return json_encode(self::sorted($value), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    }

    public static function sha256(array $value): string
    {
        return hash('sha256', self::json($value));
    }

    private static function sorted(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }
        $value = array_map(self::sorted(...), $value);
        if (! array_is_list($value)) {
            ksort($value, SORT_STRING);
        }

        return $value;
    }
}
