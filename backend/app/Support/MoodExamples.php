<?php

namespace App\Support;

use App\Models\MoodBoard;
use App\Models\MoodItem;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Mood boards to start from. Each is a real board once chosen: its pieces and
 * photos (resources/mood, cut from the site's own pictures) are copied onto
 * the job, to change or take off. Invented, and named "Example".
 */
class MoodExamples
{
    /** Each section: its name, its colour and what's on it: [kind, ...]. */
    private const BOARDS = [
        'sea' => ['Golden Hour by the Sea', 'Linen, low sun and wet sand.', [
            ['Light and Mood', 'plain', [
                ['photo', 'beach-walk', 'Walking, never posing'], ['photo', 'beach-sky', 'The sky we’re waiting for'], ['note', 'gold', 'The light', "Low sun only. On set by 5pm, wrapped by 6:45.\n\nWarm on the face, cool in the shadows."], ['photo', 'beach-water', null], ['photo', 'beach-prints', 'Long shadows, wet sand'],
            ]],
            ['Colours and Styling', 'sand', [
                ['palette', 'Sea, sand and linen', ['#F4EDE1' => 'Linen', '#D9B88F' => 'Sand', '#C98B5A' => 'Golden hour', '#24414A' => 'Deep water']], ['photo', 'beach-shirt', 'Loose linen, sleeves rolled'], ['note', 'plain', 'Wear', "Off-white and oat linen\nBare feet\nNo logos, no sunglasses"], ['note', 'rose', 'Leave out', 'Bright swimwear, beach balls, anything that shines.'],
            ]],
        ]],
        'city' => ['The City After Dark', 'Blue hour, warm lamps, one strong piece of jewellery.', [
            ['Places and Light', 'plain', [
                ['photo', 'roof-team', 'The rooftop, just after sunset'], ['photo', 'night-trails', 'Movement in the background'], ['photo', 'roof-skyline', null], ['note', 'sky', 'The light', 'Blue hour behind, one warm lamp in front. We have about 25 minutes of it.'], ['photo', 'roof-lamp', 'The lamp can be in the shot'],
            ]],
            ['Styling and Colours', 'plain', [
                ['photo', 'roof-beads', 'The beadwork leads'], ['palette', 'Dusk and amber', ['#1B2440' => 'Blue hour', '#D8892F' => 'Lamp', '#B4562B' => 'Copper', '#E9D8BE' => 'Skin and stone']], ['photo', 'night-poster', 'How it could look on a billboard'], ['note', 'gold', 'Hair and make-up', "Clean skin with a warm glow\nHair close to the head\nLet the necklace do the talking"],
            ]],
        ]],
        'studio' => ['Studio, Warm and Plain', 'One light, one colour, plenty of empty space.', [
            ['The Set', 'plain', [
                ['photo', 'studio-set', 'Leave room for the words on the right'], ['photo', 'studio-light', 'One big soft light'], ['note', 'sand', 'The set', "Brown paper backdrop\nOne softbox, high and to the left\nNothing else in the frame"], ['photo', 'studio-dress', 'Full length, weight on one leg'],
            ]],
            ['Colours and Poses', 'sand', [
                ['palette', 'Rust on brown', ['#2A1A10' => 'Backdrop', '#A8531F' => 'Rust', '#E0A15A' => 'Light', '#F3E6D3' => 'Paper']], ['note', 'plain', 'Poses', "Slow turns, hands loose\nLook away from the camera\nThree full length, three close"], ['note', 'sage', 'Fabric', 'Something that moves: a wide leg, a long sleeve.'], ['photo', 'desk-prints', 'Pick from contact sheets, together'],
            ]],
        ]],
        'creator' => ['At Home With a Creator', 'Friendly, close and real, filmed on a phone.', [
            ['How It Feels', 'plain', [
                ['photo', 'desk-creator', 'Talking to a friend, not a crowd'], ['photo', 'desk-ring', 'It’s fine to see the ring light'], ['note', 'rose', 'The voice', 'Say it in your own words. One take you like beats ten perfect ones.'], ['photo', 'desk-city', 'Evening, city lights on'], ['photo', 'desk-notes', null],
            ]],
            ['The Film', 'plain', [
                ['note', 'gold', 'Shots', "1. Hello, straight to camera\n2. Hands and product, close\n3. Using it, no talking\n4. What you’d tell a friend"], ['photo', 'desk-phone', 'Hands, close and warm'], ['palette', 'Evening at home', ['#2B211B' => 'Wood', '#C7803D' => 'Lamp', '#F2D9B0' => 'Ring light', '#3B4454' => 'Window']], ['note', 'sky', 'Shape', 'Upright, 30 to 45 seconds, captions on.'],
            ]],
        ]],
        'sound' => ['In the Recording Studio', 'Dark wood, warm lamps and someone lost in the music.', [
            ['Light and Mood', 'plain', [
                ['photo', 'sound-room', 'Lost in it, not looking up'], ['photo', 'sound-desk', 'Hands on the desk'], ['photo', 'sound-lamp', 'Small warm lamps'], ['note', 'gold', 'The light', 'Only the lamps that are already there. Let the corners go dark.'], ['photo', 'sound-mic', 'The microphone, close'],
            ]],
            ['Colours and Sound', 'plain', [
                ['palette', 'Lamps and wood', ['#1A110B' => 'Dark wood', '#8A4B22' => 'Panels', '#E09A3E' => 'Lamp', '#2F8F6B' => 'Meter green']], ['note', 'sage', 'Sound', "Room tone between takes\nThe chair, the switches, the breath before the first line"], ['note', 'plain', 'Wear', 'Dark knitwear, headphones round the neck.'],
            ]],
        ]],
    ];

    /** @return array<int, array> each example with its pieces laid out, to look at before choosing. */
    public static function all(): array
    {
        return collect(self::BOARDS)->map(fn ($b, $id) => ['id' => $id, 'name' => $b[0], 'about' => $b[1], 'items' => self::pieces($id)])->values()->all();
    }

    public static function ids(): array
    {
        return array_keys(self::BOARDS);
    }

    public static function photo(string $name): ?string
    {
        $path = resource_path("mood/$name.webp");

        return preg_match('/^[a-z-]+$/', $name) && is_file($path) ? $path : null;
    }

    /** Put an example's pieces and photos on a board. */
    public static function put(string $id, MoodBoard $board, ?int $by): void
    {
        foreach (self::pieces($id) as $piece) {
            $item = new MoodItem(collect($piece)->except(['id', 'photo'])->all() + ['added_by' => $by]);
            $item->mood_board_id = $board->id;
            if ($piece['photo']) {
                $item->photo_path = 'mood/'.$board->job_id.'/'.Str::uuid().'.webp';
                $item->photo_mime = 'image/webp';
                Storage::disk(MoodItem::DISK)->put($item->photo_path, file_get_contents(self::photo($piece['photo'])));
            }
            $item->save();
        }
    }

    /** Laid out in four columns, the shortest first, as Tidy It Up does (frontend/src/mood.js). */
    private static function pieces(string $id): array
    {
        [$top, $n, $placed] = [20, 0, []];
        $blank = ['caption' => null, 'link' => null, 'body' => null, 'colours' => null, 'tone' => null, 'photo' => null];
        foreach (self::BOARDS[$id][2] as [$name, $tone, $inside]) {
            $section = ['id' => ++$n, 'kind' => 'section', 'caption' => $name, 'tone' => $tone, 'x' => 20, 'y' => $top, 'w' => 1560, 'h' => 0, 'z' => 0] + $blank;
            $ends = array_fill(0, 4, $top + 110);
            $on = [];
            foreach ($inside as $p) {
                $piece = match ($p[0]) {
                    'photo' => ['photo' => $p[1], 'caption' => $p[2]],
                    'note' => ['tone' => $p[1], 'caption' => $p[2], 'body' => $p[3]],
                    'palette' => ['caption' => $p[1], 'colours' => collect($p[2])->map(fn ($name, $hex) => compact('hex', 'name'))->values()->all()],
                };
                $h = match ($p[0]) {
                    'photo' => self::height($p[1]),
                    'note' => 130 + 36 * collect(explode("\n", $p[3]))->sum(fn ($line) => max(1, (int) ceil(mb_strlen($line) / 24))),
                    'palette' => 300,
                };
                $col = array_search(min($ends), $ends, true);
                $on[] = $piece + ['id' => ++$n, 'kind' => $p[0], 'x' => 60 + $col * 375, 'y' => $ends[$col], 'w' => 355, 'h' => $h, 'z' => $n] + $blank;
                $ends[$col] += $h + 20;
            }
            $section['h'] = max($ends) + 20 - $top;
            $placed = [...$placed, $section, ...$on];
            $top += $section['h'] + 20;
        }

        return $placed;
    }

    private static function height(string $photo): int
    {
        [$w, $h] = getimagesize(self::photo($photo));

        return (int) round(355 * $h / $w);
    }
}
