<?php

use App\Http\Controllers\Api\AdminOverviewController;
use App\Http\Controllers\Api\AdminPlanController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BriefController;
use App\Http\Controllers\Api\CallSheetController;
use App\Http\Controllers\Api\CollaborationController;
use App\Http\Controllers\Api\ExtraController;
use App\Http\Controllers\Api\FeeAccessController;
use App\Http\Controllers\Api\JobController;
use App\Http\Controllers\Api\JobLinkController;
use App\Http\Controllers\Api\JobPersonController;
use App\Http\Controllers\Api\LicenceCheckController;
use App\Http\Controllers\Api\LicenceController;
use App\Http\Controllers\Api\MoodController;
use App\Http\Controllers\Api\NoteController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\PlanController;
use App\Http\Controllers\Api\RevisionController;
use App\Http\Controllers\Api\SearchController;
use App\Http\Controllers\Api\ShortlistController;
use App\Http\Controllers\Api\SigningController;
use App\Http\Controllers\Api\TeamController;
use App\Http\Controllers\Api\WorkController;
use Illuminate\Support\Facades\Route;
use Okjt\Kit\Http\Controllers\ClientErrorController;
use Okjt\Kit\Http\Controllers\ConsoleController;
use Okjt\Kit\Http\Controllers\EmailVerificationController;
use Okjt\Kit\Http\Controllers\HealthController;
use Okjt\Kit\Http\Controllers\LoginCodeController;
use Okjt\Kit\Http\Controllers\NotificationController;
use Okjt\Kit\Http\Controllers\PrivacyController;
use Okjt\Kit\Http\Controllers\TwoFactorController;
use Okjt\Kit\Http\Middleware\EnforceRole;
use Okjt\Kit\Http\Middleware\EnsureSuperadmin;

/*
 * Without a workspace (see open_routes in config/okjt.php): signing in and
 * up, your account, your jobs, your team, the console.
 * Everything else works on the job the request names (X-Workspace).
 */
Route::middleware('throttle:15,1')->group(function () {
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/verify-2fa', [AuthController::class, 'verify2fa']);
    // Signing in with a code by email: how people whose account came from signing get in.
    Route::post('/login-code', [LoginCodeController::class, 'request'])->middleware('throttle:5,1,login-code');
    Route::post('/login-code/verify', [LoginCodeController::class, 'verify']);
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:5,1,register');
    Route::post('/email/verify', [EmailVerificationController::class, 'verify']);
    Route::post('/email/resend', [EmailVerificationController::class, 'resend']);
    Route::post('/collaborators/accept', [CollaborationController::class, 'accept']);
});

// A job's shareable link: anyone with it sees the plan (no names, contacts or fees).
Route::get('/link/{token}', [JobLinkController::class, 'open'])->middleware('throttle:60,1');
Route::get('/link/{token}/mood/{item}', [MoodController::class, 'linkPhoto'])->whereNumber('item')->middleware('throttle:240,1');
// The logo of the brand running a job, on its link (Pro and Studio).
Route::get('/brand-logo/{account}', [PlanController::class, 'logo'])->middleware('throttle:120,1');
// The public licence check (/verify): anyone with a licence's number.
Route::get('/licences/{number}', [LicenceCheckController::class, 'show'])->middleware('throttle:30,1,licence-check');
Route::post('/licences/{number}/reports', [LicenceCheckController::class, 'report'])->middleware('throttle:3,60,misuse');

// Anyone may ask for their details to be deleted (the kit's privacy module).
Route::post('/erasure-requests', [PrivacyController::class, 'request'])->middleware('throttle:5,60,erasure');

// Errors in someone's browser (frontend/src/errorReports.js), to a log kept 7 days.
Route::post('/client-errors', [ClientErrorController::class, 'store'])->middleware('throttle:30,1,client-errors');
// Signing from it: a code by email, their part, then the signature and its proof record.
Route::post('/link/{token}/sign/code', [SigningController::class, 'code'])->middleware('throttle:6,1,signing-code');
Route::post('/link/{token}/sign/open', [SigningController::class, 'show'])->middleware('throttle:20,1,signing-open');
Route::post('/link/{token}/sign', [SigningController::class, 'sign'])->middleware('throttle:10,1,signing');

Route::middleware(['auth:sanctum', EnforceRole::class])->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', [AuthController::class, 'user']);
    Route::post('/2fa/setup', [TwoFactorController::class, 'setup']);
    Route::post('/2fa/confirm', [TwoFactorController::class, 'confirm']);
    Route::post('/2fa/disable', [TwoFactorController::class, 'disable']);

    // Your work: every job you're on, as the team or as someone in it, and one job in full.
    Route::get('/work', [WorkController::class, 'index']);
    Route::get('/work/earnings', [WorkController::class, 'earnings'])->middleware('throttle:20,1');
    Route::put('/work/kra-pin', [WorkController::class, 'kraPin'])->middleware('throttle:10,1');
    Route::put('/work/whatsapp', [WorkController::class, 'whatsapp'])->middleware('throttle:10,1');
    Route::get('/work/{slug}', [WorkController::class, 'show']);
    Route::post('/work/{slug}/mood-seen', [WorkController::class, 'moodSeen'])->middleware('throttle:20,1');
    Route::put('/work/{slug}/mpesa', [WorkController::class, 'mpesa'])->middleware('throttle:10,1');
    Route::get('/work/{slug}/calendar', [WorkController::class, 'calendar'])->middleware('throttle:20,1');
    Route::post('/work/{slug}/contact', [WorkController::class, 'revealContact'])->middleware('throttle:10,1');
    Route::get('/jobs', [JobController::class, 'index']);
    Route::post('/jobs', [JobController::class, 'store'])->middleware('throttle:10,1,new-workspace');

    // Your plan, and your brand on your jobs' links.
    Route::get('/plan', [PlanController::class, 'show']);
    Route::post('/plan/brand', [PlanController::class, 'brand'])->middleware('throttle:10,1');

    Route::get('/team', [TeamController::class, 'index']);
    Route::post('/team', [TeamController::class, 'invite'])->middleware('throttle:20,1,team');
    Route::put('/team/{user}', [TeamController::class, 'update']);
    Route::delete('/team/{user}', [TeamController::class, 'destroy']);

    // Inside a job: working together, version history, the bell, and its notes.
    Route::post('/collaboration/heartbeat', [CollaborationController::class, 'heartbeat']);
    Route::get('/collaborators', [CollaborationController::class, 'collaborators']);
    Route::middleware(EnforceRole::class.':owner')->group(function () {
        Route::post('/collaborators/invite', [CollaborationController::class, 'invite']);
        Route::patch('/collaborators/{user}/role', [CollaborationController::class, 'updateRole']);
        Route::delete('/collaborators/{user}', [CollaborationController::class, 'remove']);
    });
    // The dashboard's search: the open job's records, and your other jobs by name.
    Route::get('/search', SearchController::class)->middleware('throttle:120,1,search');
    Route::get('/revisions', [RevisionController::class, 'index']);
    Route::post('/revisions/{revision}/restore', [RevisionController::class, 'restore']);
    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/mark-read', [NotificationController::class, 'markAllRead']);

    // The job's plan: brief and usage, call sheet, people and fees, and its link.
    Route::get('/brief', [BriefController::class, 'show']);
    Route::put('/brief', [BriefController::class, 'update']);
    Route::get('/call-sheet', [CallSheetController::class, 'index']);
    Route::get('/call-sheet/contact', [CallSheetController::class, 'contact']);
    Route::put('/call-sheet/contact', [CallSheetController::class, 'setContact']);
    Route::post('/call-sheet', [CallSheetController::class, 'store']);
    Route::put('/call-sheet/{item}', [CallSheetController::class, 'update']);
    Route::delete('/call-sheet/{item}', [CallSheetController::class, 'destroy']);
    Route::get('/people', [JobPersonController::class, 'index']);
    Route::get('/people/known', [JobPersonController::class, 'known']);
    Route::post('/people', [JobPersonController::class, 'store']);
    Route::put('/people/{person}', [JobPersonController::class, 'update']);
    Route::delete('/people/{person}', [JobPersonController::class, 'destroy']);
    Route::get('/fee-access', [FeeAccessController::class, 'show']);
    Route::post('/fee-access', [FeeAccessController::class, 'store'])->middleware('throttle:6,1,fee-access');
    Route::middleware(EnforceRole::class.':owner')->group(function () {
        Route::patch('/fee-access/{feeRequest}', [FeeAccessController::class, 'update']);
        Route::get('/job-link', [JobLinkController::class, 'show']);
        Route::post('/job-link/reset', [JobLinkController::class, 'reset']);
    });

    // Payments: who is paid what and by when, and the record of what was paid (no money moves here).
    Route::get('/payments', [PaymentController::class, 'index']);
    Route::post('/payments', [PaymentController::class, 'store']);
    Route::delete('/payments/{payment}', [PaymentController::class, 'destroy']);

    // The extras check: each track, place or artwork, marked clear, ask or replace.
    Route::get('/extras', [ExtraController::class, 'index']);
    Route::post('/extras', [ExtraController::class, 'store'])->middleware('throttle:30,1,extras');
    Route::post('/extras/{extra}', [ExtraController::class, 'update'])->middleware('throttle:30,1,extras');
    Route::delete('/extras/{extra}', [ExtraController::class, 'destroy']);
    Route::get('/extras/{extra}/proof', [ExtraController::class, 'proof']);

    // Its licence: versions to sign, who has signed, and the proof records.
    Route::get('/licence', [LicenceController::class, 'index']);
    Route::post('/licence', [LicenceController::class, 'store'])->middleware('throttle:10,1,licence');
    Route::post('/licence/remind', [LicenceController::class, 'remind'])->middleware('throttle:10,1,licence');
    Route::post('/licence/renew', [LicenceController::class, 'renew'])->middleware('throttle:10,1,licence');
    Route::get('/licence/signatures/{signature}', [LicenceController::class, 'proof']);

    // Before the shoot: shortlists of places and people, and the mood board.
    Route::get('/shortlists', [ShortlistController::class, 'index']);
    Route::post('/shortlists', [ShortlistController::class, 'store'])->middleware('throttle:30,1,shortlists');
    Route::post('/shortlists/{option}', [ShortlistController::class, 'update'])->middleware('throttle:30,1,shortlists');
    Route::delete('/shortlists/{option}', [ShortlistController::class, 'destroy']);
    Route::post('/shortlists/{option}/decide', [ShortlistController::class, 'decide']);
    Route::post('/shortlists/{option}/use', [ShortlistController::class, 'use']);
    Route::get('/shortlists/{option}/photo', [ShortlistController::class, 'photo']);
    Route::get('/mood', [MoodController::class, 'index']);
    Route::post('/mood', [MoodController::class, 'store'])->middleware('throttle:240,1,mood');
    Route::post('/mood/arrange', [MoodController::class, 'arrange'])->middleware('throttle:240,1,mood-arrange');
    Route::post('/mood/take-off', [MoodController::class, 'takeOff']);
    Route::get('/mood/examples', [MoodController::class, 'examples']);
    Route::get('/mood/examples/{name}/photo', [MoodController::class, 'examplePhoto']);
    Route::post('/mood/boards', [MoodController::class, 'storeBoard'])->middleware('throttle:20,1,mood-boards');
    Route::post('/mood/boards/{board}', [MoodController::class, 'updateBoard'])->whereNumber('board');
    Route::delete('/mood/boards/{board}', [MoodController::class, 'destroyBoard'])->whereNumber('board');
    Route::delete('/mood/comments/{comment}', [MoodController::class, 'uncomment'])->whereNumber('comment');
    Route::post('/mood/{item}', [MoodController::class, 'update'])->whereNumber('item');
    Route::post('/mood/{item}/copy', [MoodController::class, 'copy'])->whereNumber('item')->middleware('throttle:240,1,mood-copy');
    Route::post('/mood/{item}/like', [MoodController::class, 'like'])->whereNumber('item')->middleware('throttle:60,1,mood-like');
    Route::post('/mood/{item}/comments', [MoodController::class, 'comment'])->whereNumber('item')->middleware('throttle:30,1,mood-comment');
    Route::delete('/mood/{item}', [MoodController::class, 'destroy'])->whereNumber('item');
    Route::get('/mood/{item}/photo', [MoodController::class, 'photo'])->whereNumber('item');

    Route::get('/notes', [NoteController::class, 'index']);
    Route::post('/notes', [NoteController::class, 'store']);
    Route::put('/notes/{note}', [NoteController::class, 'update']);
    Route::delete('/notes/{note}', [NoteController::class, 'destroy']);

    Route::prefix('console')->middleware(EnsureSuperadmin::class)->group(function () {
        Route::get('/workspaces', [ConsoleController::class, 'workspaces']);
        Route::patch('/workspaces/{workspace}/status', [ConsoleController::class, 'setStatus']);
        Route::delete('/workspaces/{workspace}', [ConsoleController::class, 'destroyWorkspace']);
        Route::get('/audit', [ConsoleController::class, 'audit']);
    });

    // Mkreativity at a glance, for the people who run it.
    Route::get('/admin/overview', AdminOverviewController::class)->middleware(EnsureSuperadmin::class);

    // Whether Mkreativity is well: database, email, scheduler, last night's backup.
    Route::get('/admin/health', HealthController::class)->middleware(EnsureSuperadmin::class);

    // Plans given by hand, until Kevin decides how they are paid for.
    Route::prefix('admin/plans')->middleware(EnsureSuperadmin::class)->group(function () {
        Route::get('/', [AdminPlanController::class, 'index']);
        Route::get('/account', [AdminPlanController::class, 'find']);
        Route::put('/jobs/{job}', [AdminPlanController::class, 'job']);
        Route::put('/{account}', [AdminPlanController::class, 'update']);
    });

    // Requests to delete someone's details, dealt with by the people who run Mkreativity.
    Route::prefix('admin/privacy')->middleware(EnsureSuperadmin::class)->group(function () {
        Route::get('/', [PrivacyController::class, 'index']);
        Route::post('/erasure-requests', [PrivacyController::class, 'store']);
        Route::post('/erasure-requests/{id}/complete', [PrivacyController::class, 'complete']);
    });
});
