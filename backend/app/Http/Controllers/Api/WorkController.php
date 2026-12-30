<?php

namespace App\Http\Controllers\Api;

use App\Billing\PlanRules;
use App\Console\Commands\RemindRenewals;
use App\Models\Brief;
use App\Models\CallSheetItem;
use App\Models\Extra;
use App\Models\FeeAccessRequest;
use App\Models\Job;
use App\Models\JobPerson;
use App\Models\LicenceVersion;
use App\Models\MoodItem;
use App\Models\Payment;
use App\Models\RenewalReminder;
use App\Models\Signature;
use App\Models\User;
use App\Signing\LicenceNumber;
use App\Signing\Terms;
use App\Support\Ics;
use App\Support\KenyanPhone;
use App\Support\KraPin;
use App\Support\WhatsAppReminder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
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
 *   GET /work/earnings?year=  your earnings statement for a year (CSV), set out for your tax return
 *   PUT /work/kra-pin         your KRA PIN, for that statement
 *   PUT /work/whatsapp        reminders on WhatsApp: your number and your yes, or neither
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
            // Your plan (Your plan on /jobs), once plans are on.
            'plans_on' => PlanRules::on(),
            'kra_pin' => $user->kra_pin,
            // Reminders on WhatsApp: whether they can be asked for, and your number once you have.
            'whatsapp' => ['ready' => app(WhatsAppReminder::class)->isReady(), 'number' => KenyanPhone::display($user->whatsapp_number)],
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
                // The mood board (photos through the job's link) and whether you've seen it since it last changed.
                'mood' => $this->mood($job, $j['person']),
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

    /** You've looked at the job's mood board (POST /work/{slug}/mood-seen). */
    public function moodSeen(Request $request, string $slug): JsonResponse
    {
        $j = $this->jobs($request->user())->first(fn ($j) => $j['job']->slug === $slug);
        if (! $j || ! $j['person']) {
            return $this->notFoundResponse('Only someone in this job can mark its mood board as seen.');
        }
        DB::table('job_mood_seen')->updateOrInsert(['job_person_id' => $j['person']->id], ['job_id' => $j['job']->id, 'seen_at' => now()]);

        return $this->successResponse($this->mood($j['job'], $j['person']), 'Thanks. Whoever runs the job can see you’ve looked.');
    }

    private function mood(Job $job, ?JobPerson $person): array
    {
        $items = MoodController::onLink($job)->orderBy('id')->get();
        $seen = $person ? DB::table('job_mood_seen')->where('job_person_id', $person->id)->value('seen_at') : null;
        $changed = MoodController::lastChange($job);

        return [
            'boards' => MoodController::boardsOnLink($job),
            'items' => $items->map(fn (MoodItem $i) => MoodController::present($i)),
            'asked' => $person && in_array($person->part, MoodController::LOOKERS, true) && $items->isNotEmpty(),
            'seen_at' => $seen,
            'up_to_date' => $seen && (! $changed || Carbon::parse($seen)->gte($changed)),
        ];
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
     * Your earnings for a year, for your records and your tax return. Only
     * your own pay, across every job you're on, closed ones too, counted by
     * the day each payment reached you (Kenyan days). It sets out what a
     * return asks for: each payment, who paid it and their KRA PIN, the tax
     * they withheld and its certificate number; the totals by who paid you
     * (to match the withholding tax credits on iTax); and the fees on each job.
     */
    public function earnings(Request $request): Response|JsonResponse
    {
        $data = $request->validate(['year' => 'nullable|integer|min:2020|max:2100']);
        $user = $request->user();
        $year = (int) ($data['year'] ?? now(config('app.local_timezone'))->year);
        $people = JobPerson::withoutGlobalScopes()->where('user_id', $user->id)
            ->with(['payments' => fn ($q) => $q->withoutGlobalScopes()->orderBy('paid_on')->orderBy('id')])
            ->orderBy('id')->get()->filter(fn ($p) => $p->payments->contains(fn ($pay) => $pay->paid_on->year === $year));
        if ($people->isEmpty()) {
            return $this->errorResponse("No payments to you are recorded for {$year}.", 422);
        }
        $jobs = Job::whereIn('id', $people->pluck('job_id'))->get()->keyBy('id');
        $methods = ['mpesa' => 'M-Pesa', 'bank' => 'Bank', 'cash' => 'Cash', 'cheque' => 'Cheque', 'other' => 'Other'];
        $missing = 'not given';

        $payments = [];
        $byPayer = [];
        $fees = [];
        foreach ($people as $p) {
            $job = $jobs[$p->job_id] ?? null;
            [$payer, $payerPin] = $job ? CurrentWorkspace::run($job, fn () => [
                JobPerson::where('part', 'brand')->orderBy('id')->value('name'),
                Brief::value('brand_kra_pin'),
            ]) : [null, null];
            $payer = $payer ?: 'The brand on '.($job?->name ?? 'this job');
            $rate = min(99, max(0, (int) $p->tax_percent));
            $before = 0;
            $paidInYear = 0;
            foreach ($p->payments as $pay) {
                if ($pay->paid_on->year < $year) {
                    $before += $pay->amount;
                }
                if ($pay->paid_on->year !== $year) {
                    continue;
                }
                // What you received is after the tax the brand withheld, so the
                // amount before tax is worked back from the rate on the job.
                $gross = (int) round($pay->amount * 100 / (100 - $rate));
                $tax = $gross - $pay->amount;
                $paidInYear += $pay->amount;
                $payments[] = [$pay->paid_on->format('Y-m-d'), $job?->name ?? '', $payer, $payerPin ?: $missing, $this->partLabel($p), $gross, $rate, $tax, $pay->amount,
                    $methods[$pay->method] ?? $pay->method, (string) $pay->reference, $pay->wht_certificate ?: ($rate ? $missing : '')];
                $key = strtolower($payer).'|'.$payerPin;
                $byPayer[$key] ??= [$payer, $payerPin ?: $missing, 0, 0, 0, []];
                $byPayer[$key][2] += $gross;
                $byPayer[$key][3] += $tax;
                $byPayer[$key][4] += $pay->amount;
                if ($pay->wht_certificate) {
                    $byPayer[$key][5][] = $pay->wht_certificate;
                }
            }
            $fees[] = [$job?->name ?? '', $this->partLabel($p), $p->day_rate, $p->usage_fee, (int) $p->renewal_fees, $p->total_fee, $rate, $p->tax_amount, $p->net_fee,
                $before, $paidInYear, max(0, $p->net_fee - $before - $paidInYear)];
        }
        usort($payments, fn ($a, $b) => $a[0] <=> $b[0]);
        $sum = fn (int $i) => array_sum(array_column($payments, $i));

        $rows = [
            ["Your earnings on Mkreativity, {$year}"],
            ['Prepared for', $user->name],
            ['Your KRA PIN', $user->kra_pin ?: 'not given: add it under Your earnings on Your work'],
            ['Period', "1 January to 31 December {$year}, by the day each payment reached you"],
            ['Made on', now(config('app.local_timezone'))->format('j F Y')],
            ['Amounts are in Kenyan shillings. Each brand pays you directly; these are the payments recorded on each job.'],
            [],
            ['Totals for the year'],
            ['Before tax', $sum(5)],
            ['Tax withheld by those who paid you', $sum(7)],
            ['Received', $sum(8)],
            [],
            ['By who paid you (to check against the withholding tax credits on iTax)'],
            ['Paid by', 'Their KRA PIN', 'Before tax', 'Tax withheld', 'Received', 'Withholding certificates'],
            ...array_map(fn ($r) => [$r[0], $r[1], $r[2], $r[3], $r[4], implode('; ', array_unique($r[5]))], array_values($byPayer)),
            [],
            ['Each payment'],
            ['Paid on', 'Job', 'Paid by', 'Their KRA PIN', 'Your part', 'Before tax', 'Tax withheld (%)', 'Tax withheld', 'Received', 'How', 'Reference', 'Withholding certificate'],
            ...$payments,
            [],
            ['Your fees on these jobs'],
            ['Job', 'Your part', 'Day rate', 'Usage fee', 'Renewal fees', 'Whole fee', 'Tax withheld (%)', 'Tax withheld', 'Reaches you', 'Received before '.$year, "Received in {$year}", 'Still to come'],
            ...$fees,
            [],
            ['How these are worked out'],
            ['Each payment records what reached you. The amount before tax is worked back from the withholding tax rate on the job, to the shilling: received × 100 ÷ (100 − rate).'],
            ['The withholding certificates the brands get from KRA are the record that counts: check these figures against them, and ask the brand for any certificate that’s missing.'],
        ];
        // TODO(legal review): any wording that reads as tax advice waits on the review; this states only how the figures are made.

        $csv = "\u{FEFF}".implode("\r\n", array_map(fn ($r) => implode(',', array_map([self::class, 'cell'], $r)), $rows))."\r\n";

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="mkreativity-earnings-'.$year.'.csv"',
        ]);
    }

    /** Your KRA PIN, for your earnings statement: yours to enter, kept encrypted, and never shown to anyone else. */
    public function kraPin(Request $request): JsonResponse
    {
        $data = $request->validate(['kra_pin' => ['nullable', 'string', 'regex:'.KraPin::PATTERN]], ['kra_pin.regex' => KraPin::MESSAGE]);
        $pin = KraPin::normalise($data['kra_pin'] ?? null);
        $request->user()->forceFill(['kra_pin' => $pin])->save();

        return $this->successResponse(['kra_pin' => $pin], $pin ? 'Saved. It goes on your earnings statement.' : 'Taken off.');
    }

    /**
     * Your reminders on WhatsApp: your own number, and your yes to being
     * reminded on it (Meta asks for it, and when). No number turns them off
     * and takes the number off. Yours to enter, kept encrypted.
     */
    public function whatsapp(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate(['number' => 'nullable|string|max:20', 'agree' => 'boolean']);
        if (blank($data['number'] ?? null)) {
            $user->forceFill(['whatsapp_number' => null, 'whatsapp_agreed_at' => null])->save();

            return $this->successResponse(['number' => null], 'Turned off, and your number is taken off. Your reminders still come by email.');
        }
        if (! app(WhatsAppReminder::class)->isReady()) {
            return $this->errorResponse('Reminders on WhatsApp aren’t open yet. Yours still come by email.', 422);
        }
        $number = KenyanPhone::normalise($data['number']);
        if (! $number) {
            throw ValidationException::withMessages(['number' => ['Write your WhatsApp number as a Kenyan mobile number, like 0712 345 678.']]);
        }
        if (! ($data['agree'] ?? false)) {
            throw ValidationException::withMessages(['agree' => ['Tick this to get your reminders on WhatsApp.']]);
        }
        $user->forceFill(['whatsapp_number' => $number, 'whatsapp_agreed_at' => now()])->save();

        return $this->successResponse(['number' => KenyanPhone::display($number)], 'Saved. Your next reminder comes on WhatsApp as well as by email.');
    }

    private function partLabel(JobPerson $p): string
    {
        return ucfirst($p->part).($p->role ? ", {$p->role}" : '');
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
