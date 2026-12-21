<?php

namespace App\Privacy;

use App\Models\ShortlistOption;
use Illuminate\Support\Facades\Storage;
use Okjt\Kit\Privacy\RetentionRule;

/**
 * People and places on a shortlist that were dropped, with their photos:
 * 90 days after they were dropped. Someone considered and not chosen
 * shouldn't stay on a job for good.
 */
class DroppedOptionsRetention implements RetentionRule
{
    public const KEEP_DAYS = 90;

    public function label(): string
    {
        return 'Dropped shortlist options and their photos';
    }

    public function period(): ?string
    {
        return '90 days after they’re dropped';
    }

    public function due(): int
    {
        return $this->old()->count();
    }

    public function purge(): int
    {
        $n = 0;
        $this->old()->each(function (ShortlistOption $o) use (&$n) {
            if ($o->photo_path) {
                Storage::disk(ShortlistOption::DISK)->delete($o->photo_path);
            }
            $o->delete();
            $n++;
        });

        return $n;
    }

    private function old()
    {
        return ShortlistOption::withoutGlobalScopes()->where('status', 'dropped')->where('decided_at', '<', now()->subDays(self::KEEP_DAYS));
    }
}
