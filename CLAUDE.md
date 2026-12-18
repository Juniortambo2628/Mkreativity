# Mkreativity

One link and one signed licence for every shoot and brand deal. The brief is
`handoff/HANDOFF.md`; the approved design is `handoff/prototype/`.

## Stack

Built with `create-okjt-app` on the OKJT kit (`Juniortambo2628/OKJT`, read
it there: `CLAUDE.md`, `packages/SPEC.md`, `packages/UPGRADING.md`):
`backend/` Laravel 12 + `okjt/laravel-kit`, `frontend/` React 19 + Vite +
Tailwind 4 on `@okjt/*`. Deployed by deploy-kit to the Hestia VPS (SETUP.md).

* Use the kit as it is. A kit change is its own PR to OKJT, following OKJT's
  `CLAUDE.md` checklist. If you fix or extend a kit piece here, say so in the
  PR as a kit candidate.
* Jobs are the kit's workspace (`Job`, `jobs`, `job_user`). Laravel's queue
  tables are `queue_jobs` / `job_batches` / `failed_jobs` (`config/queue.php`).
* The kit's roles (owner, editor, viewer) say what someone may do. Their part
  on the job (brand, agency, model, creator, crew) is separate, on the people
  of the job.

## Design

* Keep the home page's layout, motion, story copy and type exactly as the
  prototype has them. The other pages share its look.
* One style per shared role, in `frontend/src/ui.js` (titles, huge cards,
  card meta/title/text, panel titles, tags, buttons, stat numbers, radius,
  gutter). No one-off styles.
* Photos go through `P('key')`, so full-size versions swap in without code
  changes.

## Rules

* Work on a branch and open pull requests. Never push to `main`.
* Tests for everything you add: `php artisan test`, the app's build, and
  `deploy/tests/` for the server scripts.
* Never commit secrets. The server's `.env` lives on the server and in the
  `PROD_ENV` secret (SETUP.md).
* No real personal data. Seed and demo data are invented.
* Don't contact anyone, sign up for services or buy anything.
* Payments, sign-in, security headers and personal data: "Needs Kevin" in
  the PR title, and wait for his review.
* Mkreativity never holds money: no wallets, no escrow, no payment collection.
* Waiting on the legal review: the licence and release wording, how
  documents are issued, the assistant "Lu", the event QR consent mode, the
  contract check's advice text, pricing. Stub them behind TODOs.
* Copy: plain, warm, second person, not a sales pitch. British spelling
  ("licence" for the noun).
