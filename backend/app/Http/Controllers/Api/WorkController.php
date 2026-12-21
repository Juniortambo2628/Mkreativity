<?php

namespace App\Http\Controllers\Api;

use App\Console\Commands\RemindRenewals;
use App\Models\Brief;
use App\Models\CallSheetItem;
use App\Models\Extra;
use App\Models\FeeAccessRequest;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\Payment;
use App\Models\RenewalReminder;
use App\Models\Signature;
use App\Models\User;
use App\Signing\Terms;
use App\Signing\LicenceNumber;
use App\Support\Ics;
use App\Support\KenyanPhone;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Okjt\Kit\Notifications\NotifiesWorkspace;
use Okjt\Kit\Support\ApiResponse;
use Okjt\Kit\Workspace\CurrentWorkspace;

/**
 * Your work: every job you're on, whether you run it (owner, editor,
 * viewer) or you're in it (someone who signed from its link), and one job
 * in full. Someone in a job sees their own part and fee, never anyone
 * else's; the team sees what the dashboard would show them.
 *
 *   GET /work          your jobs, with the numbers that matter
 *   GET /work/{slug}   one job: the licence, the extras, your fee or everyone's payments, the call sheet, the contact on set
 *   PUT /work/{slug}/mpesa  your M-Pesa number on that job, for the brand to pay you directly
 *   POST /work/{slug}/contact  the contact on set's full number, when someone on the job asks to see it
 *   GET /work/earnings?year=  your earnings statement for a year (CSV): each job's fee, tax and what reached you, and the payments that year
 *   GET /work/{slug}/calendar  the shoot day as a calendar file: the call sheet, and the contact on set (number masked)
 *
 * Both are open routes (no X-Workspace): each job is read in its own workspace.
 */
class WorkController extends Controller
{
    use ApiResponse, NotifiesWorkspace;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $today = $this->today();
        $cards = $this->jobs($user)->map(fn (array $j) => CurrentWorkspace::run($j['job'], fn () => $this->card($j['job'], $j['role'], $j['person'], $today)))->values();

        $persons = JobPerson::withoutGlobalScopes()->where('user_id', $user->id)->pluck('id');
        $year = substr($today, 0, 4);
        $active = $cards->filter(fn ($c) => $c['version'] && $c['starts_on'] && $c['starts_on'] <= $today && $c['ends_on'] >= $today);

        return $this->successResponse([
            'first_name' => strtok(trim($user->name), ' ') ?: $user->name,
            'can_start' => (bool) $user->ownedAccount(),
            'stats' => [
                'earned_this_year' => $persons->isEmpty() ? null : (int) Payment::withoutGlobalScopes()->whereIn('job_person_id', $persons)
                    ->whereBetween('paid_on', ["{$year}-01-01", "{$year}-12-31"])->sum('amount'),
                'active' => $active->count(),
                'renewals_due' => $active->filter(fn ($c) => $c['days_left'] <= RemindRenewals::DAYS_BEFORE)->count(),
                'to_sign' => $cards->filter(fn ($c) => $c['you'] && $c['you']['to_sign'])->count(),
            ],
            'jobs' => $cards->sortBy([
                fn ($a, $b) => ($b['you']['to_sign'] ?? false) <=> ($a['you']['to_sign'] ?? false),
                fn ($a, $b) => ($a['shoot_on'] ?? '9999') <=> ($b['shoot_on'] ?? '9999'),
            ])->values(),
        ]);
    }

    public function show(Request $request, string $slug): JsonResponse
    {
        $user = $request->user();
        $j = $this->jobs($user)->first(fn ($j) => $j['job']->slug === $slug);
        if (! $j) {
            return $this->notFoundResponse('This job isn’t one of yours. Open it from the link you were sent.');
        }
        $job = $j['job'];
        $today = $this->today();

        return $this->successResponse(CurrentWorkspace::run($job, function () use ($job, $j, $user, $today) {
            $card = $this->card($job, $j['role'], $j['person'], $today);
            $version = LicenceVersion::currentFor($job);
            $brief = Brief::first();
            $work = $version ? $version->terms['work'] : ($brief?->only(Terms::WORK) ?? []);
            foreach (['usage_starts_on', 'usage_ends_on', 'shoot_on'] as $d) {
                if (($work[$d] ?? null) instanceof \DateTimeInterface) {
                    $work[$d] = $work[$d]->format('Y-m-d');
                }
            }
            $ends = $work['usage_ends_on'] ?? null;

            $detail = $card + [
                'brief' => $brief?->brief,
                'work' => $work,
                'extras' => Extra::orderBy('id')->get(['kind', 'name', 'status']),
                'renewal' => $version && $ends ? [
                    'ends_on' => $ends,
                    'remind_on' => Carbon::parse($ends)->subDays(RemindRenewals::DAYS_BEFORE)->toDateString(),
                    'reminded_at' => RenewalReminder::where('job_id', $job->id)->whereDate('ends_on', $ends)->value('sent_at'),
                    'percent' => $work['renewal_percent'] ?? null,
                ] : null,
                'call_sheet' => CallSheetItem::orderBy('starts_at')->get(['starts_at', 'ends_at', 'title', 'location', 'notes']),
                // Who to call on the day: for everyone on the job, never on the public link.
                'contact' => $this->contact($brief),
                // The job's link: people on the job sign from it, and owners share it.
                'link' => $j['person'] || $j['role'] === config('okjt.roles.owner') ? $job->linkToken() : null,
            ];

            if ($j['person']) {
                $detail['you'] += $this->yourFee($j['person'], $version, $today);
            }
            if ($j['role']) {
                $detail['team'] = $this->team($user, $version, $today);
            }

            return $detail;
        }));
    }

    /** Your M-Pesa number on this job: yours to enter, for the brand to pay you directly. Mkreativity never holds the money. */
    public function mpesa(Request $request, string $slug): JsonResponse
    {
        $j = $this->jobs($request->user())->first(fn ($j) => $j['job']->slug === $slug);
        if (! $j || ! $j['person']) {
            return $this->notFoundResponse('Only someone in this job can give their M-Pesa number for it.');
        }
        $data = $request->validate(['number' => 'required|string|max:20']);
        $number = KenyanPhone::normalise($data['number']);
        if (! $number) {
            throw ValidationException::withMessages(['number' => ['Write your M-Pesa number as a Kenyan mobile number, like 0712 345 678.']]);
        }

        $person = $j['person'];
        CurrentWorkspace::run($j['job'], function () use ($person, $number) {
            $changed = $person->mpesa_number !== $number;
            $person->forceFill(['mpesa_number' => $number])->save();
            if ($changed) {
                $this->notifyAdmin('MpesaNumberGiven', 'M-Pesa number', "{$person->name} gave the M-Pesa number to pay them on.", 'smartphone', ['link' => '/dashboard/payments']);
            }
        });

        return $this->successResponse(['mpesa' => KenyanPhone::display($number)], 'Saved. The brand pays you on this number, directly.');
    }

    /**
     * Your earnings for a year, for your own records and your tax return: on
     * each job you were paid on that year, your whole fee, the tax the brand
     * deducted, what reaches you, and each payment recorded (date, amount,
     * how). Only your own, across every job you're on, closed ones too.
     */
    public function earnings(Request $request): Response|JsonResponse
    {
        $data = $request->validate(['year' => 'nullable|integer|min:2020|max:2100']);
        $year = (int) ($data['year'] ?? now(config('app.local_timezone'))->year);
        $people = JobPerson::withoutGlobalScopes()->where('user_id', $request->user()->id)
            ->with(['payments' => fn ($q) => $q->withoutGlobalScopes()->whereBetween('paid_on', ["{$year}-01-01", "{$year}-12-31"])->orderBy('paid_on')])
            ->orderBy('id')->get()->filter(fn ($p) => $p->payments->isNotEmpty());
        if ($people->isEmpty()) {
            return $this->errorResponse("No payments to you are recorded for {$year}.", 422);
        }
        $jobs = Job::whereIn('id', $people->pluck('job_id'))->pluck('name', 'id');
        $methods = ['mpesa' => 'M-Pesa', 'bank' => 'Bank', 'cash' => 'Cash', 'cheque' => 'Cheque', 'other' => 'Other'];

        $rows = [["Your earnings on Mkreativity, {$year}"], ['Fees are in Kenyan shillings. Each brand pays you directly; these are the payments the job’s owners recorded.'], [],
            ['Job', 'Your part', 'Whole fee', 'Tax deducted (%)', 'Tax deducted', 'Reaches you', "Paid in {$year}", 'Paid on', 'Amount', 'How', 'Reference']];
        $total = 0;
        foreach ($people as $p) {
            $paid = (int) $p->payments->sum('amount');
            $total += $paid;
            $rows[] = [$jobs[$p->job_id] ?? '', ucfirst($p->part).($p->role ? ", {$p->role}" : ''), $p->total_fee, (int) $p->tax_percent, $p->tax_amount, $p->net_fee, $paid];
            foreach ($p->payments as $pay) {
                $rows[] = ['', '', '', '', '', '', '', $pay->paid_on->format('Y-m-d'), $pay->amount, $methods[$pay->method] ?? $pay->method, (string) $pay->reference];
            }
        }
        $rows[] = [];
        $rows[] = ["Paid to you in {$year}", '', '', '', '', '', $total];

        $csv = "\u{FEFF}".implode("\r\n", array_map(fn ($r) => implode(',', array_map([self::class, 'cell'], $r)), $rows))."\r\n";

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="mkreativity-earnings-'.$year.'.csv"',
        ]);
    }

    /** One CSV cell: quoted when it must be, and never read as a formula by a spreadsheet. */
    private static function cell(mixed $v): string
    {
        $s = (string) $v;
        if ($s !== '' && ! is_int($v) && in_array($s[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            $s = "'".$s;
        }

        return preg_match('/[",\r\n]/', $s) ? '"'.str_replace('"', '""', $s).'"' : $s;
    }

    /**
     * The shoot day for your calendar: one event per call-sheet item (or the
     * shoot day itself, all day, before the call sheet is written), with the
     * contact on set's name and their number masked, as on the shoot day.
     */
    public function calendar(Request $request, string $slug): Response|JsonResponse
    {
        $j = $this->jobs($request->user())->first(fn ($j) => $j['job']->slug === $slug);
        if (! $j) {
            return $this->notFoundResponse('This job isn’t one of yours. Open it from the link you were sent.');
        }
        $job = $j['job'];
        $ics = CurrentWorkspace::run($job, function () use ($job) {
            $brief = Brief::first();
            $items = CallSheetItem::orderBy('starts_at')->get();
            $contact = $this->contact($brief);
            $about = $job->name.($contact ? ". Contact on set: {$contact['name']}, {$contact['phone']} (the full number is on the shoot day page)." : '.');
            $url = rtrim((string) config('app.frontend_url', config('app.url')), '/')."/jobs/{$job->slug}/day";
            $ics = new Ics;
            foreach ($items as $i) {
                $ics->event("mkr-{$job->id}-{$i->id}@mkreativity", "{$i->title} · {$job->name}", $i->starts_at->format('Y-m-d H:i'), $i->ends_at?->format('Y-m-d H:i'),
                    $i->location ?: $brief?->location, trim($about.($i->notes ? "\n".$i->notes : '')), $url);
            }
            if ($items->isEmpty() && $brief?->shoot_on) {
                $ics->event("mkr-{$job->id}-day@mkreativity", "Shoot day · {$job->name}", null, null, $brief->location, $about, $url, $brief->shoot_on->format('Y-m-d'));
            }

            return $items->isEmpty() && ! $brief?->shoot_on ? null : $ics->render();
        });
        if (! $ics) {
            return $this->errorResponse('There’s no shoot day or call sheet on this job yet.', 422);
        }

        return response($ics, 200, [
            'Content-Type' => 'text/calendar; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="'.$job->slug.'-shoot-day.ics"',
        ]);
    }

    /** The contact on set's full number: shown only when someone on the job asks for it ("Show the number"). */
    public function revealContact(Request $request, string $slug): JsonResponse
    {
        $j = $this->jobs($request->user())->first(fn ($j) => $j['job']->slug === $slug);
        if (! $j) {
            return $this->notFoundResponse('This job isn’t one of yours. Open it from the link you were sent.');
        }
        $phone = CurrentWorkspace::run($j['job'], function () {
            $brief = Brief::first();
            $p = $brief?->on_set_contact_id ? JobPerson::find($brief->on_set_contact_id) : null;

            return $p?->phone;
        });
        if (! $phone) {
            return $this->notFoundResponse('There’s no contact on set for this job yet.');
        }

        return $this->successResponse(['phone' => KenyanPhone::display(KenyanPhone::normalise($phone)) ?? $phone]);
    }

    /** The job's contact on set, when there is one: name, part and their phone, masked ("07** *** 902"; Kevin, 18 December 2026). */
    private function contact(?Brief $brief): ?array
    {
        $p = $brief?->on_set_contact_id ? JobPerson::find($brief->on_set_contact_id) : null;

        return $p && $p->phone ? ['name' => $p->name, 'part' => $p->part, 'role' => $p->role, 'phone' => KenyanPhone::masked($p->phone)] : null;
    }

    /** The active jobs $user is on: [job, role in the team or null, their person on the job or null]. */
    private function jobs(User $user): Collection
    {
        $roles = DB::table('job_user')->where('user_id', $user->id)->pluck('role', 'job_id');
        $people = JobPerson::withoutGlobalScopes()->where('user_id', $user->id)->orderBy('id')->get()->unique('job_id')->keyBy('job_id');

        return Job::whereIn('id', $roles->keys()->merge($people->keys())->unique())->where('status', 'active')->orderBy('name')->get()
            ->map(fn (Job $job) => ['job' => $job, 'role' => $roles[$job->id] ?? null, 'person' => $people[$job->id] ?? null]);
    }

    /** What a job's card says: what and where, the licence's dates, and how it stands for you. */
    private function card(Job $job, ?string $role, ?JobPerson $person, string $today): array
    {
        $brief = Brief::first();
        $version = LicenceVersion::currentFor($job);
        $work = $version?->terms['work'] ?? [];
        $starts = $work['usage_starts_on'] ?? $brief?->usage_starts_on?->format('Y-m-d');
        $ends = $work['usage_ends_on'] ?? $brief?->usage_ends_on?->format('Y-m-d');
        $shoot = $brief?->shoot_on?->format('Y-m-d');
        $days = fn (?string $d) => $d ? (int) Carbon::parse($today)->diffInDays(Carbon::parse($d), false) : null;

        $you = null;
        if ($person) {
            $inVersion = $version && collect($version->terms['people'])->contains('ref', $person->id);
            $signedAt = $version ? Signature::where('licence_version_id', $version->id)->where('job_person_id', $person->id)->value('signed_at') : null;
            $you = ['name' => $person->name, 'part' => $person->part, 'role' => $person->role, 'signed_at' => $signedAt, 'to_sign' => $inVersion && ! $signedAt];
        }

        return [
            'slug' => $job->slug,
            'name' => $job->name,
            'kind' => $brief?->kind,
            'location' => $brief?->location,
            'shoot_on' => $shoot,
            'shoot_in' => $days($shoot),
            'starts_on' => $starts,
            'ends_on' => $ends,
            'days_left' => $version ? $days($ends) : null,
            'version' => $version?->number,
            'licence_number' => $version ? LicenceNumber::for($version) : null,
            'role' => $role,
            'you' => $you,
            'signed' => $role && $version ? [
                'count' => Signature::where('licence_version_id', $version->id)->distinct('job_person_id')->count('job_person_id'),
                'of' => count($version->terms['people']),
            ] : null,
            'extras_open' => Extra::where('status', '!=', 'clear')->count(),
        ];
    }

    /** Your own fee: what reaches you, by when, what's been paid, and what a renewal pays you; and your release, as the version has it. */
    private function yourFee(JobPerson $person, ?LicenceVersion $version, string $today): array
    {
        $paid = (int) $person->payments()->sum('amount');
        $inTerms = $version ? collect($version->terms['people'])->firstWhere('ref', $person->id) : null;

        return [
            'day_rate' => $person->day_rate, 'usage_fee' => $person->usage_fee, 'renewal_fees' => $person->renewal_fees, 'tax_percent' => $person->tax_percent,
            'tax_amount' => $person->tax_amount, 'net_fee' => $person->net_fee, 'pay_by' => $person->pay_by?->toDateString(),
            'paid' => $paid, 'payment' => $person->total_fee > 0 ? $person->paymentStatus($paid, $today) : null,
            'renewal_fee' => $inTerms ? Terms::renewalFee($inTerms, $version->terms['work']['renewal_percent'] ?? null) : null,
            'media' => $inTerms['media'] ?? $person->media ?? [],
            'mpesa' => KenyanPhone::display($person->mpesa_number),
            // Their own answer, when they signed a version that asked.
            'ai_copies' => $version ? Signature::withoutGlobalScopes()->where('licence_version_id', $version->id)->where('job_person_id', $person->id)->value('ai_copies') : null,
        ];
    }

    /** What the team sees: who has signed, and how each person's payment stands (amounts if they may see fees). */
    private function team(User $user, ?LicenceVersion $version, string $today): array
    {
        $seesFees = FeeAccessRequest::allows($user);
        $signed = $version ? Signature::where('licence_version_id', $version->id)->pluck('signed_at', 'job_person_id') : collect();
        $inVersion = collect($version?->terms['people'] ?? [])->pluck('ref');

        $people = JobPerson::withSum('payments as paid', 'amount')->orderBy('id')->get()->map(function (JobPerson $p) use ($seesFees, $signed, $inVersion, $today) {
            $paid = (int) $p->paid;
            $row = [
                'name' => $p->name, 'part' => $p->part, 'role' => $p->role,
                'signed_at' => $signed[$p->id] ?? null, 'in_version' => $inVersion->contains($p->id),
                'payment' => $p->total_fee > 0 ? $p->paymentStatus($paid, $today) : null,
                'pay_by' => $p->pay_by?->toDateString(),
            ];

            return $seesFees ? $row + ['net_fee' => $p->net_fee, 'paid' => $paid] : $row;
        });

        return ['sees_fees' => $seesFees, 'people' => $people];
    }

    private function today(): string
    {
        return now(config('app.local_timezone'))->toDateString();
    }
}
