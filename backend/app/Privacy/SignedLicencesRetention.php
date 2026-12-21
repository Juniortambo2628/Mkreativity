<?php

namespace App\Privacy;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Okjt\Kit\Privacy\RetentionRule;

/**
 * Signed licences keep the people's details until seven years after the
 * licence ends (Kevin, 21 December 2026). Then, run daily by okjt:retention,
 * the names come off every version of the job, each signature's proof record
 * loses who signed and from where (name, email, IP, device and the document
 * they were shown), and the people are cleared off the job.
 *
 * What stays: the versions and their fingerprints, when each was signed and
 * how, the parts (brand, model...), fees and dates. So the licence check
 * still answers for the number, without anyone's name.
 *
 * The licence's end is the job's latest version's: a replaced version ends
 * with the one that replaced it. A licence without an end date is kept.
 */
class SignedLicencesRetention implements RetentionRule
{
    public const YEARS = 7;

    public function label(): string
    {
        return 'People’s details on signed licences';
    }

    public function period(): ?string
    {
        return self::YEARS.' years after the licence ends';
    }

    public function due(): int
    {
        return $this->dueJobs()->count();
    }

    public function purge(): int
    {
        $jobs = $this->dueJobs();
        foreach ($jobs as $job) {
            DB::transaction(fn () => $this->clear($job));
        }

        return $jobs->count();
    }

    /** Jobs whose licence ended more than seven years ago (Kenyan days) and still hold someone's details. */
    private function dueJobs(): Collection
    {
        $cutoff = now(config('app.local_timezone'))->subYears(self::YEARS)->toDateString();

        return DB::table('licence_versions as v')
            ->whereRaw('v.number = (select max(l.number) from licence_versions l where l.job_id = v.job_id)')
            ->get(['v.job_id', 'v.terms'])
            ->filter(function ($v) use ($cutoff) {
                $ends = json_decode($v->terms, true)['work']['usage_ends_on'] ?? null;

                return $ends && $ends < $cutoff;
            })
            ->pluck('job_id')
            ->filter(fn ($job) => DB::table('signatures')->where('job_id', $job)->where('name', '!=', PeopleEraser::REMOVED)->exists()
                || DB::table('job_people')->where('job_id', $job)->where('name', '!=', PeopleEraser::REMOVED)->exists())
            ->values();
    }

    private function clear(int $job): void
    {
        DB::table('signatures')->where('job_id', $job)->update([
            'name' => PeopleEraser::REMOVED, 'email' => '', 'document' => '',
            'ip' => null, 'user_agent' => null, 'device' => null, 'updated_at' => now(),
        ]);

        DB::table('licence_versions')->where('job_id', $job)->get(['id', 'terms'])->each(function ($v) {
            $terms = json_decode($v->terms, true);
            foreach ($terms['people'] ?? [] as $i => $person) {
                $terms['people'][$i]['name'] = PeopleEraser::REMOVED;
            }
            foreach ($terms['extras'] ?? [] as $i => $extra) {
                if (isset($extra['chosen_by']['name'])) {
                    $terms['extras'][$i]['chosen_by']['name'] = PeopleEraser::REMOVED;
                }
                if (! empty($extra['cleared_by'])) {
                    $terms['extras'][$i]['cleared_by'] = PeopleEraser::REMOVED;
                }
            }
            DB::table('licence_versions')->where('id', $v->id)->update(['terms' => json_encode($terms)]);
        });

        PeopleEraser::clearPeople(DB::table('job_people')->where('job_id', $job)->pluck('id')->all());
    }
}
