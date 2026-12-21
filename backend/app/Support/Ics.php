<?php

namespace App\Support;

/**
 * A calendar file (RFC 5545) with a few events. Times are given as Kenyan
 * wall-clock times ("2027-01-03 07:30", as the call sheet has them) and
 * written in UTC, so every calendar shows them at the right moment.
 */
class Ics
{
    /** @var list<string> */
    private array $lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mkreativity//Shoot day//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];

    public function event(string $uid, string $title, ?string $starts, ?string $ends, ?string $location = null, ?string $description = null, ?string $url = null, ?string $allDay = null): self
    {
        $utc = fn (string $t) => \Illuminate\Support\Carbon::parse($t, config('app.local_timezone'))->utc()->format('Ymd\THis\Z');
        $this->lines[] = 'BEGIN:VEVENT';
        $this->lines[] = 'UID:'.$uid;
        $this->lines[] = 'DTSTAMP:'.now()->utc()->format('Ymd\THis\Z');
        if ($allDay) {
            $this->lines[] = 'DTSTART;VALUE=DATE:'.str_replace('-', '', $allDay);
        } else {
            $this->lines[] = 'DTSTART:'.$utc($starts);
            $this->lines[] = 'DTEND:'.$utc($ends ?: $starts);
        }
        $this->lines[] = 'SUMMARY:'.self::text($title);
        if ($location) {
            $this->lines[] = 'LOCATION:'.self::text($location);
        }
        if ($description) {
            $this->lines[] = 'DESCRIPTION:'.self::text($description);
        }
        if ($url) {
            $this->lines[] = 'URL:'.$url;
        }
        $this->lines[] = 'END:VEVENT';

        return $this;
    }

    public function render(): string
    {
        return implode("\r\n", array_map([self::class, 'fold'], [...$this->lines, 'END:VCALENDAR']))."\r\n";
    }

    /** Commas, semicolons, backslashes and line breaks escaped, as the format asks. */
    public static function text(string $s): string
    {
        return str_replace(["\\", ';', ',', "\r\n", "\n"], ['\\\\', '\;', '\,', '\n', '\n'], $s);
    }

    /** Lines longer than 75 bytes continue on the next, after a space, never inside a character. */
    public static function fold(string $line): string
    {
        $out = '';
        $width = 0;
        foreach (mb_str_split($line) as $ch) {
            $bytes = strlen($ch);
            if ($width + $bytes > 75) {
                $out .= "\r\n ";
                $width = 1;
            }
            $out .= $ch;
            $width += $bytes;
        }

        return $out;
    }
}
