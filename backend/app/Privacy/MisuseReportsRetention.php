<?php

namespace App\Privacy;

use App\Models\MisuseReport;
use Okjt\Kit\Privacy\RetentionRule;

/** Reports of misuse from the licence check, which may hold the reporter's email: a year. */
class MisuseReportsRetention implements RetentionRule
{
    public function label(): string
    {
        return 'Reports of misuse from the licence check';
    }

    public function period(): ?string
    {
        return 'A year after they’re sent';
    }

    public function due(): int
    {
        return $this->old()->count();
    }

    public function purge(): int
    {
        return $this->old()->delete();
    }

    private function old()
    {
        return MisuseReport::where('created_at', '<', now()->subDays(MisuseReport::KEEP_DAYS));
    }
}
