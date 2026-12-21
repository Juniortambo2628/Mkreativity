<?php

/*
 * Mkreativity's plans (App\Billing\PlanRules), in the kit's shape
 * (okjt.billing.plans: name, for, price, period, limits) plus what each plan
 * switches on (features).
 *
 * Off until the `plans` switch is on (config/okjt.php): until then nothing is
 * limited and no one's link is branded. Nothing is sold here: `price` stays
 * null (not for sale through the kit), and plans are given by hand at
 * /admin/plans. Mkreativity never takes payment for them without Kevin's
 * decision on billing.
 *
 * Limits (null = unlimited):
 *   jobs_per_month  jobs an account starts in a Kenyan month (pay as you go jobs aside)
 *   people_per_job  people on one job's list (brand, agency, models, creators, crew)
 *   seats           people who run the account's jobs: owners and editors. Models,
 *                   creators and crew sign from the link and never take a seat.
 *   viewers         people who may look at the account's jobs
 *
 * Signing, your own fee and pay, and the licence check stay free on every plan,
 * and every licence keeps its MKR- number and the line to check it.
 */

// What Pro adds to a job.
$pro = ['renew', 'sign_reminders', 'pay_reminders', 'past_jobs', 'people_you_know'];

return [
    'default_plan' => 'free',

    // TODO(legal review): pricing. These are the proposed prices, in whole
    // shillings, shown nowhere until the review clears them.
    'proposed_prices' => [
        'payg' => ['job' => 1000],
        'pro' => ['month' => 2500, 'year' => 25000, 'extra_seat_month' => 500],
        'studio' => ['month' => 7500, 'year' => 75000, 'extra_seat_month' => 400],
        'creator_pro' => ['month' => 300, 'year' => 3000],
    ],

    'plans' => [
        'free' => [
            'name' => 'Free', 'for' => [], 'price' => null, 'period' => null,
            'limits' => ['jobs_per_month' => 1, 'people_per_job' => 10, 'seats' => 1, 'viewers' => 1],
            'features' => [],
        ],
        // Given to one job (jobs.paid_plan), not to an account.
        'payg' => [
            'name' => 'Pay as you go', 'for' => [], 'price' => null, 'period' => 'one-off', 'per_job' => true,
            'limits' => ['jobs_per_month' => null, 'people_per_job' => null, 'seats' => 2, 'viewers' => 2],
            'features' => $pro,
        ],
        'pro' => [
            'name' => 'Pro', 'for' => [], 'price' => null, 'period' => 1,
            'limits' => ['jobs_per_month' => null, 'people_per_job' => null, 'seats' => 3, 'viewers' => 5],
            'features' => [...$pro, 'branding'],
        ],
        'studio' => [
            'name' => 'Studio', 'for' => [], 'price' => null, 'period' => 1,
            'limits' => ['jobs_per_month' => null, 'people_per_job' => null, 'seats' => 10, 'viewers' => null],
            'features' => [...$pro, 'branding', 'brand_colour'],
        ],
        // For models and creators: their own tax ledger (not built yet); running jobs as on Free.
        'creator_pro' => [
            'name' => 'Creator Pro', 'for' => [], 'price' => null, 'period' => 1,
            'limits' => ['jobs_per_month' => 1, 'people_per_job' => 10, 'seats' => 1, 'viewers' => 1],
            'features' => ['tax_ledger'],
        ],
    ],

    // How limits and features are named in messages.
    'limit_names' => [
        'jobs_per_month' => 'new job a month|new jobs a month',
        'people_per_job' => 'person on a job|people on a job',
        'seats' => 'person running your jobs (owners and editors)|people running your jobs (owners and editors)',
        'viewers' => 'viewer|viewers',
    ],
    'feature_names' => [
        'renew' => 'Renewing a licence in one step',
        'sign_reminders' => 'Reminders to sign',
        'pay_reminders' => 'Pay-by reminders',
        'past_jobs' => 'Starting from a past job',
        'people_you_know' => 'People you know',
        'branding' => 'Your logo and name on the link',
        'brand_colour' => 'Your colour on the link',
        'tax_ledger' => 'The tax ledger',
    ],
];
