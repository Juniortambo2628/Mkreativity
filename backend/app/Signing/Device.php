<?php

namespace App\Signing;

/** A short, readable name for the device behind a user agent: "Chrome on Android". */
class Device
{
    private const BROWSERS = [
        'Edg' => 'Edge', 'OPR' => 'Opera', 'SamsungBrowser' => 'Samsung Internet',
        'CriOS' => 'Chrome', 'Chrome' => 'Chrome', 'FxiOS' => 'Firefox', 'Firefox' => 'Firefox', 'Safari' => 'Safari',
    ];

    private const SYSTEMS = [
        'Android' => 'Android', 'iPhone' => 'iPhone', 'iPad' => 'iPad', 'Windows' => 'Windows',
        'Macintosh' => 'Mac', 'CrOS' => 'ChromeOS', 'Linux' => 'Linux',
    ];

    public static function describe(?string $userAgent): string
    {
        $browser = self::first(self::BROWSERS, $userAgent ?? '');
        $system = self::first(self::SYSTEMS, $userAgent ?? '');

        return match (true) {
            $browser && $system => "{$browser} on {$system}",
            (bool) $browser => $browser,
            (bool) $system => $system,
            default => 'Unknown device',
        };
    }

    private static function first(array $names, string $userAgent): ?string
    {
        foreach ($names as $needle => $name) {
            if (str_contains($userAgent, $needle)) {
                return $name;
            }
        }

        return null;
    }
}
