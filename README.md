# Mkreativity

Mkreativity crosses your T's and dots your I's: one link and one signed licence for every shoot and brand deal, for Kenyan models, creators and the people who book them.

Built by OKJ Technologies on the OKJT kit, with `create-okjt-app`:

* `backend/`: a Laravel 12 API on [okjt/laravel-kit](https://packagist.org/packages/okjt/laravel-kit).
* `frontend/`: a React app on `@okjt/site`, `@okjt/dashboard` and `@okjt/ui`.

The approved design is the clickable prototype in `handoff/prototype/`, and the brief is `handoff/HANDOFF.md`.

* **Roles:** `full` preset: superadmin › account owner / staff › owner / editor / viewer. A brand or an agency is an account, and each job is a workspace.
* **What people work on together:** jobs (`Job`, header `X-Workspace`). Laravel's own queue tables are renamed `queue_jobs` so they don't clash with `jobs`.
* **Features:** console with audit log (superadmin).

## Run it on your computer

```bash
cd backend && cp .env.example .env && composer install && php artisan key:generate
```
```bash
php artisan migrate --seed     # the first user: OKJT_ADMIN_EMAIL / OKJT_ADMIN_PASSWORD in .env
```
```bash
php artisan db:seed --class=DemoJobSeeder    # optional: an invented job to try things with
```
```bash
php artisan serve              # the API on http://127.0.0.1:8000
```
```bash
cd frontend && npm install && npm run dev    # the app on http://localhost:5173 (it calls the API through /api)
```

Emails (verification, invitations) go to `backend/storage/logs/laravel.log` until `MAIL_*` is set in `backend/.env`.

## Checks

```bash
cd backend && php artisan test
```
```bash
cd frontend && npm test && npm run build
```
```bash
cd frontend && npm run e2e    # every page on a phone and a laptop: errors, sideways scrolling, broken words, accessibility (WCAG A and AA)
```

The phone checks need the demo job (`DemoJobSeeder`) and use the API and app above if they're running, or start them. They run on every pull request too.
```bash
bash deploy/tests/bootstrap-vps.test.sh
```
```bash
pwsh deploy/tests/setup-staging.tests.ps1
```

## Where things are

| What | Where |
|---|---|
| Colours and fonts | `frontend/okjt.config.js` (`npm run theme` writes `src/okjt-theme.css`) |
| Public pages: words, links, footer, SEO | `frontend/src/site.config.jsx`, `frontend/src/pages/` |
| Landing pages (how it works, models, creators, organisers and brands) | `frontend/src/pages/Landing.jsx`, words in `frontend/src/landing.js`, shared story in `frontend/src/story.js` |
| Shared pieces, styles, motion, photos | `frontend/src/components/Parts.jsx`, `ui.js`, `motion.jsx`, `photos.js` (`P('key')`) |
| Logo and favicon sources | `brand/` (served copies in `frontend/public/`) |
| Dashboard: sidebar, roles, modules | `frontend/src/dashboard.config.js` |
| Roles, messages, features on the server | `backend/config/okjt.php` (over the kit's `vendor/okjt/laravel-kit/config/okjt.php`) |
| A job's plan: brief, people and fees, call sheet, link | `backend/app/Models/{Brief,JobPerson,CallSheetItem}.php`, `frontend/src/pages/dashboard/`, `frontend/src/pages/JobLink.jsx` |
| Payments: pay-by dates, tax, payment records, pay-by reminders | `backend/app/Models/Payment.php` (table `job_payments`), `backend/app/Http/Controllers/Api/PaymentController.php`, `backend/app/Console/Commands/RemindPayments.php` (`payments:remind`), `frontend/src/pages/dashboard/Payments.jsx` |
| Your earnings for a year (CSV, set out for a tax return; KRA PINs and withholding certificates), the shoot day as a calendar file | `WorkController.php` (`/work/earnings`, `/work/kra-pin`, `/work/{slug}/calendar`), `backend/app/Support/{Ics,KraPin}.php`, `frontend/src/pages/{Work,ShootDay}.jsx`, `frontend/src/download.js` |
| Plans (off until the legal review clears pricing): limits, seats and viewers, Pro features, branding on the link, plans given by hand | `backend/config/plans.php`, `backend/app/Billing/`, `PlanController.php` (`/plan`, `/plan/brand`, `/brand-logo/{account}`), `AdminPlanController.php` (`/admin/plans`), `Api/{Team,Collaboration}Controller.php` (the kit's, with seat checks), `frontend/src/pages/{Work,AdminPlans}.jsx`, `Phone` in `frontend/src/components/Parts.jsx` |
| Before the shoot: shortlists of places and people, and the mood boards | `ShortlistController.php` (`/shortlists`), `MoodController.php` (`/mood`, `/link/{token}/mood/{item}`), `WorkController.php` (`/work/{slug}/mood-seen`), `app/Privacy/DroppedOptionsRetention.php`, `frontend/src/pages/dashboard/{Shortlists,MoodBoard}.jsx`, the board in `frontend/src/mood.js` and `frontend/src/components/{MoodCanvas,MoodPiece,MoodDialogs}.jsx`, adding many photos in `frontend/src/useMoodPhotos.js`, full screen in `frontend/src/useFullScreen.js`, `backend/app/Support/MoodLayout.php`, the examples in `backend/app/Support/MoodExamples.php` (photos in `backend/resources/mood/`), `AuthPhoto` in `AdminParts.jsx` |
| Starting a job from a past one | `JobController.php` (`POST /jobs` with `from`, `shoot_on`), `frontend/src/pages/Work.jsx` |
| Renewals: the renewal fee, the daily 30-day reminder, renewing in one step | `backend/app/Console/Commands/RemindRenewals.php` (scheduled in `routes/console.php`), `backend/app/Notifications/RenewalReminderNotification.php`, `LicenceController.php` (`POST /licence/renew`), `frontend/src/pages/dashboard/Signing.jsx` |
| People you know: adding someone from your other jobs | `JobPersonController.php` (`GET /people/known`), `frontend/src/pages/dashboard/People.jsx` |
| The extras check: clear, ask or replace, with proof | `backend/app/Http/Controllers/Api/ExtraController.php` (proof files on the private disk), `frontend/src/pages/dashboard/Extras.jsx` |
| Your work, one job, shoot day (signed-in pages) | `backend/app/Http/Controllers/Api/WorkController.php`, `frontend/src/pages/{Work,WorkJob,ShootDay}.jsx`, `frontend/src/work.js` |
| The release fields: purpose, what's recorded, AI copies | `backend/app/Signing/Terms.php` (frozen into each version), `SigningController.php` (each signer's answer on AI copies), `frontend/src/licence.js` (`releaseLines`), `frontend/src/pages/dashboard/{Brief,People}.jsx` |
| The shoot day's numbers: your M-Pesa number, the contact on set | `backend/app/Support/KenyanPhone.php`, `WorkController.php` (`PUT /work/{slug}/mpesa`), `CallSheetController.php` (`/call-sheet/contact`), `frontend/src/pages/{WorkJob,ShootDay}.jsx` |
| The public licence check: a licence's number, what anyone with it sees, reporting misuse | `backend/app/Signing/LicenceNumber.php`, `LicenceCheckController.php` (`GET /licences/{number}`, `POST /licences/{number}/reports`), `backend/app/Models/MisuseReport.php`, `frontend/src/pages/Verify.jsx` |
| At a glance, for the people who run Mkreativity | `AdminOverviewController.php` (`GET /admin/overview`), `frontend/src/pages/AdminOverview.jsx` (`/admin`) |
| How long things are kept, deleted each night | `backend/app/Privacy/*Retention.php`, `config/okjt.php` (privacy.retention), `routes/console.php` |
| Deleting someone's details on request | `backend/app/Privacy/PeopleEraser.php` (the kit's privacy module, `config/okjt.php`), `frontend/src/pages/Privacy.jsx`, `PrivacyRequests.jsx` |
| Phone checks: every page on a phone and a laptop | `frontend/e2e/`, `frontend/playwright.config.js` (`npm run e2e`) |
| Signing: licence versions, codes (by email, or by text once the `sms` switch is on), proof records, reminders to sign (`POST /licence/remind`) | `backend/app/Signing/` (`EmailCode.php`), `backend/app/Models/{LicenceVersion,Signature,SigningCode}.php`, `frontend/src/pages/JobSign.jsx`, `frontend/src/pages/dashboard/Signing.jsx` |
| The starter module to copy | Notes: `backend/app/Models/Note.php`, `NoteController.php`, `frontend/src/pages/dashboard/Notes.jsx` |
| Deploying, and the server setup | [SETUP.md](SETUP.md), `.github/workflows/deploy.yml`, `deploy/` |

## Add a module

1. **Server:** a model with `BelongsToWorkspace` and `RecordsRevisions` (`$revisionModule = 'tasks'`), its migration (with `job_id`), a controller, and routes inside the `auth:sanctum` group of `routes/api.php`.
2. **App:** a page in `src/pages/dashboard/`, its route in `App.jsx`, a sidebar item and a `MODULES` entry in `dashboard.config.js`.
