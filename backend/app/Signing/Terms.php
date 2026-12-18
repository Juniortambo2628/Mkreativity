<?php

namespace App\Signing;

use App\Models\Job;
use App\Models\JobPerson;
use App\Models\LicenceVersion;

/**
 * What a licence version freezes, and what each signer is shown from it.
 *
 * A version holds the whole plan: the work and its usage, everyone on the
 * job with their part and fee, and the wording. A signer is shown their own
 * part: the brand and any agency (who the licence is with), themselves and
 * their fee. The brand and the agency are shown everyone, as they pay them.
 */
class Terms
{
    public const WORK = ['kind', 'shoot_on', 'location', 'brief', 'platforms', 'countries', 'usage_starts_on', 'usage_ends_on', 'paid_promotion', 'exclusive'];

    public const PARTIES = ['brand', 'agency'];

    /** The plan as it is now, or null with the reason it can't be signed yet. */
    public static function fromPlan(Job $job): array
    {
        $brief = $job->brief()->withoutGlobalScopes()->first();
        if (! $brief || ! $brief->usage_starts_on || ! $brief->usage_ends_on) {
            return [null, 'Write the brief and the usage first, with the dates the work may run.'];
        }
        $people = $job->people()->withoutGlobalScopes()->orderBy('id')->get();
        if ($people->isEmpty()) {
            return [null, 'Add the people on the job first.'];
        }

        $work = [];
        foreach (self::WORK as $field) {
            $value = $brief->{$field};
            $work[$field] = $value instanceof \DateTimeInterface ? $value->format('Y-m-d') : $value;
        }

        return [[
            'work' => $work,
            'people' => $people->map(fn (JobPerson $p) => [
                'ref' => $p->id, 'name' => $p->name, 'part' => $p->part, 'role' => $p->role,
                'day_rate' => $p->day_rate, 'usage_fee' => $p->usage_fee,
            ])->all(),
            'wording' => LicenceWording::current(),
        ], null];
    }

    /** The version as one document: what its fingerprint (sha256) covers. */
    public static function versionDocument(string $jobName, int $number, array $terms): array
    {
        return ['job' => $jobName, 'version' => $number, 'terms' => $terms];
    }

    /** What $person is shown and signs, from $version. Null if they aren't in it. */
    public static function forSigner(LicenceVersion $version, string $jobName, int $personId): ?array
    {
        $people = collect($version->terms['people']);
        $you = $people->firstWhere('ref', $personId);
        if (! $you) {
            return null;
        }
        $named = fn ($p) => ['name' => $p['name'], 'part' => $p['part'], 'role' => $p['role']];

        $document = [
            'licence' => ['job' => $jobName, 'version' => $version->number, 'version_sha256' => $version->sha256],
            'wording' => $version->terms['wording'],
            'work' => $version->terms['work'],
            'parties' => $people->whereIn('part', self::PARTIES)->map($named)->values()->all(),
            'you' => collect($you)->except('ref')->all(),
        ];
        if (in_array($you['part'], self::PARTIES, true)) {
            $document['everyone'] = $people->map(fn ($p) => collect($p)->except('ref')->all())->values()->all();
        }

        return $document;
    }
}
