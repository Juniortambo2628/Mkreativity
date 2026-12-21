<?php

namespace App\Privacy;

use Okjt\Kit\Privacy\RetentionRule;
use Okjt\Kit\Revisions\Revision;

/** The history of changes (okjt.revisions.keep_days, the kit's 180 days). It holds old names, emails and phones. */
class HistoryRetention implements RetentionRule
{
    public function label(): string
    {
        return 'The history of changes';
    }

    public function period(): ?string
    {
        return (int) config('okjt.revisions.keep_days', 180).' days after the change';
    }

    public function due(): int
    {
        return (new Revision)->prunable()->withoutGlobalScopes()->count();
    }

    public function purge(): int
    {
        return (new Revision)->prunable()->withoutGlobalScopes()->delete();
    }
}
