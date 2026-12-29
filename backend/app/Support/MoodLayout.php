<?php

namespace App\Support;

/**
 * Where a piece goes on the mood board. The board is 1,600 units wide and as
 * long as it needs to be; the pages scale it to the room they have
 * (frontend/src/mood.js has the same numbers).
 */
class MoodLayout
{
    public const WIDTH = 1600;

    public const LONGEST = 20000;

    /** A piece's size when it's added: [width, height]. */
    public const SIZES = [
        'photo' => [360, 450], 'link' => [360, 180], 'note' => [360, 260],
        'palette' => [560, 240], 'heading' => [760, 120], 'section' => [1560, 700],
    ];

    private const GAP = 20;

    /** A new photo's size, in the photo's own shape. */
    public static function photoSize(string $path): array
    {
        [$w, $h] = @getimagesize($path) ?: [0, 0];
        if (! $w || ! $h) {
            return self::SIZES['photo'];
        }
        $width = $w > $h ? 480 : 360;

        return [$width, (int) max(120, min(900, round($width * $h / $w)))];
    }

    /** Kept on the board, and big enough to pick up. */
    public static function fit(array $p): array
    {
        $w = max(80, min(self::WIDTH, (int) $p['w']));
        $h = max(60, min(3000, (int) $p['h']));

        return ['x' => max(0, min(self::WIDTH - $w, (int) $p['x'])), 'y' => max(0, min(self::LONGEST, (int) $p['y'])), 'w' => $w, 'h' => $h];
    }

    /**
     * The first gap, from the top left, where a piece this size covers nothing.
     *
     * @param  iterable<object>  $others  what's on the board: x, y, w, h, kind
     */
    public static function place(iterable $others, int $w, int $h): array
    {
        $taken = collect($others)->all();
        $bottom = (int) collect($taken)->max(fn ($o) => $o->y + $o->h);
        for ($y = self::GAP; $y < $bottom; $y += 40) {
            for ($x = self::GAP; $x + $w <= self::WIDTH; $x += 40) {
                $free = true;
                foreach ($taken as $o) {
                    if ($x < $o->x + $o->w + self::GAP && $x + $w + self::GAP > $o->x && $y < $o->y + $o->h + self::GAP && $y + $h + self::GAP > $o->y) {
                        $free = false;
                        break;
                    }
                }
                if ($free) {
                    return [$x, $y];
                }
            }
        }

        return [self::GAP, $taken ? $bottom + self::GAP : self::GAP];
    }
}
