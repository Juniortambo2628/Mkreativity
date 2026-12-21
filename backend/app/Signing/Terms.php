<?php

namespace App\Signing;

use App\Models\Extra;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\LicenceVersion;

/**
 * What a licence version freezes, and what each signer is shown from it.
 *
 * A version holds the whole plan: the work, its purpose and usage, everyone
 * on the job with their part, fee and release (what is recorded of them;
 * whether AI copies are asked for is in the work, and each signer answers), the extras (each track, place or artwork,
 * cleared with proof, who chose it and who cleared it), and the wording. A signer is shown their own
 * part: the brand and any agency (who the licence is with), themselves and
 * their own fee. Nobody is shown anyone else's fee, the brand and the
 * agency included (Kevin, 18 December 2026).
 */
class Terms
{
    public const WORK = ['kind', 'shoot_on', 'location', 'brief', 'purpose', 'ai_copies_asked', 'platforms', 'countries', 'usage_starts_on', 'usage_ends_on', 'paid_promotion', 'exclusive', 'renewal_percent'];

    /** What someone is paid again if the brand renews: their whole fee (day rate and usage fee, before tax) times the agreed percentage. */
    public static function renewalFee(array $person, ?int $percent): ?int
    {
        return $percent === null ? null : (int) round((($person['day_rate'] ?? 0) + ($person['usage_fee'] ?? 0)) * $percent / 100);
    }

    public const PARTIES = ['brand', 'agency'];

    /** The plan as it is now, or null with the reason it can't be signed yet. */
    public static function fromPlan(Job $job): array
    {
        $brief = $job->brief()->withoutGlobalScopes()->first();
        if (! $brief || ! $brief->usage_starts_on || ! $brief->usage_ends_on) {
            return [null, 'Write the brief and the usage first, with the dates the work may run.'];
        }
        if (! trim((string) $brief->purpose)) {
            return [null, 'Say what the work is for first, in the brief. Each release names its purpose.'];
        }
        $people = $job->people()->withoutGlobalScopes()->orderBy('id')->get();
        if ($people->isEmpty()) {
            return [null, 'Add the people on the job first.'];
        }
        $unsaid = $people->filter(fn (JobPerson $p) => in_array($p->part, JobPerson::APPEARS, true) && empty($p->media));
        if ($unsaid->isNotEmpty()) {
            return [null, 'Say what is recorded of '.$unsaid->pluck('name')->join(', ', ' and ').' first: photos, video, voice or their name. Each release names it.'];
        }

        $extras = $job->extras()->withoutGlobalScopes()->with(['chosenBy' => fn ($q) => $q->withoutGlobalScopes(), 'clearer:id,name'])->orderBy('id')->get();
        $open = $extras->where('status', '!=', 'clear');
        if ($open->isNotEmpty()) {
            $ask = $open->where('status', 'ask')->count();
            $replace = $open->where('status', 'replace')->count();
            $left = collect([$ask ? "{$ask} to ask about" : null, $replace ? "{$replace} to replace" : null])->filter()->join(' and ');

            return [null, "Clear the extras first: {$left}. Every track, place and artwork needs its proof before anyone signs."];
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
                'tax_percent' => $p->tax_percent, 'pay_by' => $p->pay_by?->format('Y-m-d'),
                'media' => $p->media ?? [],
            // Only once renewed, so versions made before renewals existed stay up to date.
            ] + ($p->renewal_fees ? ['renewal_fees' => $p->renewal_fees] : []))->all(),
            'wording' => LicenceWording::current(),
        ] + ($extras->isEmpty() ? [] : ['extras' => $extras->map(fn (Extra $e) => self::extra($e))->all()]), null];
    }

    /**
     * An extra as a version freezes it. Only when a job has extras: a version
     * made before the extras check, or for a job without any, stays as it was.
     */
    private static function extra(Extra $e): array
    {
        return [
            'kind' => $e->kind, 'name' => $e->name, 'detail' => $e->detail, 'status' => $e->status,
            'chosen_by' => $e->chosenBy ? ['ref' => $e->chosenBy->id, 'name' => $e->chosenBy->name, 'part' => $e->chosenBy->part] : null,
            'cleared_by' => $e->clearer?->name,
            'cleared_at' => $e->cleared_at?->toIso8601String(),
            'proof' => ['file' => $e->proof_name, 'sha256' => $e->proof_sha256, 'link' => $e->proof_link, 'note' => $e->proof_note],
        ];
    }

    /** Whether $document asks its signer about AI copies: when the brand asks, of someone with something recorded. */
    public static function asksAiCopies(array $document): bool
    {
        return ($document['work']['ai_copies_asked'] ?? false) && ! empty($document['you']['media'] ?? []);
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
        // The extras, with who chose each when that's a party or the signer;
        // otherwise only their part. The proof itself stays inside the job.
        if (isset($version->terms['extras'])) {
            $document['extras'] = collect($version->terms['extras'])->map(fn ($e) => [
                'kind' => $e['kind'], 'name' => $e['name'], 'detail' => $e['detail'], 'status' => $e['status'],
                'chosen_by' => $e['chosen_by'] ? (in_array($e['chosen_by']['part'], self::PARTIES, true) || $e['chosen_by']['ref'] === $personId
                    ? ['name' => $e['chosen_by']['name'], 'part' => $e['chosen_by']['part']]
                    : ['name' => null, 'part' => $e['chosen_by']['part']]) : null,
                'cleared_at' => $e['cleared_at'],
                'proof_sha256' => $e['proof']['sha256'],
            ])->all();
        }

        return $document;
    }
}
