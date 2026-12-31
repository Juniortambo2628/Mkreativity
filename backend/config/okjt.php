<?php

/*
 * Mkreativity's settings for the OKJT kit (okjt/laravel-kit). Only what differs
 * from the kit is here; everything else, and what each setting means, is in
 * vendor/okjt/laravel-kit/config/okjt.php. Lists are replaced whole.
 */
$kit = require base_path('vendor/okjt/laravel-kit/config/okjt.php');

$config = array_replace_recursive($kit, [
    'workspace' => [
        'model' => App\Models\Job::class,
        'foreign_key' => 'job_id',
        'members_table' => 'job_user',
        'folder' => 'jobs',
    ],
    'label' => 'job',
    'auth' => [
        'token_name' => 'mkreativity',
        'welcome' => 'Welcome to Mkreativity — check your inbox to verify your email.',
    ],
    'collaboration' => [
        'token_name' => 'mkreativity',
        'default_role' => 'editor',
        'badge_modules' => ['brief', 'call-sheet', 'people', 'shortlists', 'mood', 'extras', 'payments', 'notes'],
    ],
    'accounts' => [
        'model' => App\Models\Account::class,
        'foreign_key' => 'account_id',
    ],
]);

$config['workspace']['open_routes'] = [
    'api/login',
    'api/logout',
    'api/register',
    'api/user',
    'api/verify-2fa',
    'api/login-code',
    'api/login-code/*',
    'api/email/*',
    'api/2fa/*',
    'api/collaborators/accept',
    'api/jobs',
    'api/work',
    'api/work/*',
    'api/team',
    'api/team/*',
    'api/console/*',
    'api/link/*',
    'api/licences/*',
    'api/erasure-requests',
    'api/client-errors',
    'api/admin/overview',
    'api/admin/health',
    'api/admin/privacy',
    'api/admin/privacy/*',
    'api/admin/plans',
    'api/admin/plans/*',
    'api/plan',
    'api/plan/*',
    'api/brand-logo/*',
];
// Someone's details, deleted at their request: the kit's contact messages,
// then Mkreativity's own (app/Privacy/PeopleEraser.php).
$config['privacy']['erasers'] = [
    Okjt\Kit\Privacy\ContactMessageEraser::class,
    App\Privacy\PeopleEraser::class,
];
// Who hears of a request to delete someone's details.
$config['privacy']['notify_email'] = env('OKJT_PRIVACY_EMAIL') ?: 'dev@okjtech.co.ke';
// How long things are kept: `okjt:retention` deletes what is past its time,
// each night (routes/console.php), and /privacy/requests lists each rule.
$config['privacy']['retention'] = [
    App\Privacy\SignedLicencesRetention::class,
    Okjt\Kit\Messaging\MessageLogRetention::class,
    App\Privacy\HistoryRetention::class,
    App\Privacy\SignInCodesRetention::class,
    App\Privacy\MisuseReportsRetention::class,
    App\Privacy\DroppedOptionsRetention::class,
];
// Signing codes by text (EmailCode): off until Kevin sets up the SMS provider
// (OKJT_SMS_* in the server's .env) and turns this on from the console.
$config['switches']['sms'] = [
    'label' => 'Signing codes by text',
    'description' => 'Signers can get their one-time code by text, to the phone the job has for them, as well as by email.',
    'default' => (bool) env('OKJT_SWITCH_SMS', false),
];
// Reminders on WhatsApp (App\Support\WhatsAppReminder): off until Mkreativity's
// number is set up with Meta (OKJT_WHATSAPP_* in the server's .env), its
// templates are approved (config/whatsapp.php) and this is on from the console.
// Without a token, nothing leaves the server and nobody is offered it.
$config['whatsapp']['gateway'] = filled(env('OKJT_WHATSAPP_TOKEN'))
    ? Okjt\Kit\Messaging\WhatsApp\CloudApiGateway::class
    : Okjt\Kit\Messaging\WhatsApp\LogGateway::class;
$config['switches']['whatsapp'] = [
    'label' => 'Reminders on WhatsApp',
    'description' => 'People can ask for their reminders to sign, to be paid and to renew on WhatsApp as well as by email.',
    'default' => (bool) env('OKJT_SWITCH_WHATSAPP', false),
];
// Plans (config/plans.php): off until the legal review clears pricing. While
// off, nothing is limited and no link is branded. Plans are given by hand at
// /admin/plans; nothing is sold.
$config['billing']['settings_from'] = 'plans';
$config['switches']['plans'] = [
    'label' => 'Plans',
    'description' => 'Each account works within its plan (jobs a month, people on a job, seats and viewers), and Pro and Studio links carry their own logo.',
    'default' => (bool) env('OKJT_SWITCH_PLANS', false),
];
// The nightly backup (routes/console.php), in storage/app/backups: a file only
// the app's own account may read, because everyone's details are in it.
$config['backups']['file_mode'] = 0600;
// The health page (/admin/health): whether the scheduler runs, and whether last
// night's backup was made (26 hours: a day, and some room).
$config['health']['scheduler'] = true;
$config['health']['backup_hours'] = 26;
// Browser errors (storage/logs/client-errors.log, 7 days). Nothing is kept from
// pages whose address is itself a key: a job's link, and the emailed links.
// The same pages are named in frontend/src/errorReports.js.
$config['client_errors']['skip_paths'] = ['j/', 'verify-email', 'accept-invite'];
$config['roles']['all'] = ['owner', 'editor', 'viewer'];
$config['roles']['viewer_writes'] = ['api/fee-access', 'api/logout', 'api/collaboration/heartbeat', 'api/2fa/*', 'api/notifications/mark-read',
    // On the mood board, viewers like and comment; owners and editors arrange it.
    'api/mood/*/like', 'api/mood/*/comments', 'api/mood/comments/*'];

return $config;
