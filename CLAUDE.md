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
  prototype has them. The other pages share its look. One change, Kevin's
  (18 December 2026): the "Where it started" section is now "What the
  research found", from the Buni Research Tracker, not Kevin's own story.
  Kevin's second (21 December 2026): on a phone the hero's title, words,
  buttons and numbers fit the first screen (`HERO_BOX`, `HERO_LEAD` in
  `ui.js`), and the top bar's logo is smaller. His third (22 December 2026):
  its cards open dialogs (the kit's `DetailDialog`; `more` on `HugeCard`).
  The four research cards open their context, findings and sources
  (`src/research.js`): only what the Buni Research Tracker says, each source
  named and linked, with a note where a page was only read in part, and
  nobody in a dispute named in our words. The others open the tour.
* The tour (`components/Tour.jsx`): the app's functions on a phone you can
  tap, for people without an account. Each screen says "Example", uses
  invented details and shows only what the app does today; a change to a
  page it shows is a change to its screen. The home page's cards open it at
  their part; the landing pages have it as numbered folder cards (the kit's
  `FolderCard`), with only the topics their readers need (`tour` in
  `landing.js`).
* No capitals anywhere: badges, buttons, menu links, eyebrows and small
  headings are in Title Case. No shadows on cards. A renewal is called
  "Renew Usage Licence". The top bar starts with Home, and the footer's
  maker's mark is the OKJTech logo (Kevin, 22 December 2026).
* The job's dashboard (Kevin, 22 December 2026): every page uses `JobPage`
  (`AdminParts.jsx`): a short top with its figures, then one card that fits
  the screen (only its body scrolls), its sections in the links beside it
  (a row at the top on a phone). What someone can do is on the floating bar,
  never in a card, a row or a form: pick a row and the bar shows its
  actions (`useRowSelection`), and page forms save from it (dialogs keep
  their own Save). Tables (`AdminRecordTable`) never scroll sideways: only
  the columns people need, the rest behind each row's details icon. A page
  whose sections depend on loaded data waits for it before it picks one
  (`Signing.jsx`), so a link to a section works.
* Your work and one job (Kevin, 22 December 2026): a short top (`PageTop
  compact`), then a two-sided row, the kit's `ShowcaseTabs`: the jobs, or
  the job's parts, on the left and the chosen one on the right
  (`ShowcaseRow` and `ShowcaseCard` in `Parts.jsx`: on a laptop one height,
  never taller than the screen, with the middle scrolling; a phone scrolls the
  page). `/jobs/{slug}#extras` opens a part, `#mpesa` the number
  on your fee. Actions are buttons on a laptop (`Actions`) and the floating
  bar on a phone (`PhoneActions`), from one list. Starting a job, your
  earnings and your plan are `DetailDialog`s.
* Dialogs and the search window are white with dark words and icons on the
  dark pages too (Kevin, 29 December 2026; the kit's look, 0.56), two-sided as
  before, with no lines between the header, body, columns and footer. What a
  page writes inside one uses the theme's names (`text-ink`, `text-body`,
  `bg-contrast/5`), never cream, gold or white by hand.
* Longer forms are two-sided too: `FormDialog` (`AdminParts.jsx`), a section
  at a time; the section the server turned down opens and says so. A form
  with one section stays an `AdminModal`.
* What someone signs, and the job's link, are never split into tabs that hide
  a part: everything stays on the page, with links to its parts (`parts` on
  `Phone`), because the signature covers all of it.
* Two buttons only, the hero's: cream filled ("Start a Job") and clear
  outline ("See It on a Phone"); a delete is the outline with a red icon.
  Badges are the outline with a small vertical line for the status (the
  kit's `Badge`). Field labels stay in sentence case.
* The landing pages in the top bar, How it works (`/how-it-works`),
  Models, Creators and Organisers and brands (`/organisers`), are one page
  (`pages/Landing.jsx`) built from the home page's pieces, with their words
  in `src/landing.js`. They say only what the app does today. The licence's
  parts and how a job runs are shared with the home page (`src/story.js`).
* The searches (Kevin, 24 December 2026; the kit's). The top bar's
  (`src/siteSearch.js`) finds the pages, the landing pages' questions, the
  tour and the research; a link such as `/how-it-works#try-pay` or
  `/#research-music` opens that dialog (`useLinkedDialog`). The dashboard's
  finds its pages by name and `keywords` (`dashboard.config.js`): a new page
  needs its own. Since 25 December 2026 it also finds the open job's records
  (people, call sheet, extras, shortlists, mood board, notes) and your other
  jobs by name, from the server (`SearchController`, `src/findRecords.js`):
  only what everyone on the job's team already sees, viewers included. Fees,
  payments, tax, M-Pesa numbers and KRA PINs are never searched or given, and
  no email or phone is given. A record opens its page with its row picked
  (`?pick=`, `usePickedRow`).
* Link previews (25 December 2026): every public page's title, description and
  the picture shared with it (`frontend/public/share.jpg`) are in
  `frontend/src/seo.js`; the build writes them to `seo.json` and Laravel puts
  them in the page (the kit's `PageTags`), with `/sitemap.xml`. A new public
  page needs its own words there. A private link's preview says what kind of
  page it is, never a name, a job or a fee.
* One style per shared role, in `frontend/src/ui.js` (titles, huge cards,
  card meta/title/text, panel titles, tags, buttons, stat numbers, radius,
  gutter). No one-off styles.
* Photos go through `P('key')` (`frontend/src/photos.js`), so full-size
  versions swap in without code changes.
* The deep brown and gold theme (`frontend/okjt.config.js`) is Mkreativity's
  own palette, approved with the prototype. Keep it. The dashboard's dark glass
  is the kit's `@okjt/dashboard/glass.css`, lifted from here: its defaults
  are Mkreativity's colours, so change one here only by setting its variable.
* The shared pieces (status tags, glass panels, rows, page tops, phone
  pages) are in `frontend/src/components/Parts.jsx`; the dashboard's
  (save, outline and quiet buttons, checkboxes) in `AdminParts.jsx`. Use
  them; don't redraw them on a page. Money and dates go through
  `frontend/src/format.js` ("KES 15,000", "3 January 2027").
* Logos: `brand/` holds the sources. On the site's dark pages the light logo
  (white letters) is used everywhere; the dark one is for light backgrounds.

## Decisions

* Signers sign from their link with a one-time code, and that quietly
  creates their account (Kevin, 18 December 2026). A licence version
  freezes the plan and a signature keeps its proof record (who, when,
  device, IP, how, and the SHA-256 of exactly what they were shown). Never
  change either: a change to the plan makes a new version (PR 4). Each
  signer sees the parties (brand, agency), themselves and their own fee,
  never anyone else's, the brand and agency included (Kevin, 18 December 2026).
* A job's one link (`/j/{token}`) shows the plan: brief, usage, call sheet
  and how many people, the call sheet included (Kevin, 18 December 2026).
  Names, contacts and fees stay inside the job. Owners can make a new
  link, which retires the old one.
* Owners and editors see a job's fees. Viewers ask, and an owner allows,
  declines or later takes it back; until then the fees are hidden from
  them everywhere, the version history included (Kevin, 18 December 2026).
* Fees are whole Kenyan shillings, the day rate and the usage fee always
  apart. Each person has the withholding tax the brand deducts (whole
  percent, entered by the owner; the form suggests 5% for someone new) and
  a pay-by date; both go into the
  licence version. Payments are records of what the brand paid directly
  (table `job_payments`; the kit's `payments` is its M-Pesa collection,
  unused). Due dates are Kenyan days (`app.local_timezone`) (PR 5).
* Renewals: the brief holds the renewal fee as a whole percent of each
  person's whole fee (day rate and usage fee, before tax; Kevin's
  choice, 18 December 2026), frozen into the licence version. Each morning (08:00
  Kenyan time, the server's scheduler) `licences:remind-renewals` reminds
  both sides once, 30 days before the signed version's end date: each
  person hears their own renewal fee; the brand and agency get no fees;
  the job's owners and editors get the total (PR 6). Owners and editors
  renew in one step from Signing, once everyone has signed and the plan
  is unchanged: the usage runs on from the day after the old end, each
  person is owed their renewal fee again (kept apart as `renewal_fees`,
  always a percent of the original day rate and usage fee, never
  compounded), payable from the renewal's first day, and a new version
  goes out to sign (PR 14).
* The extras check: each track, place or artwork is marked clear, ask or
  replace. "Clear" needs proof, a file (PDF or photo, up to 10 MB, on the
  private disk, opened by owners and editors only) or an https link. A
  version can't be made while any extra is open (Kevin, 18 December 2026).
  The version records who
  on the job chose each extra and who cleared it, with the proof's SHA-256;
  proof files are never deleted. Signers see the extras, and who chose
  them only when that's a party or themselves; the job's link shows each
  extra's name and how it stands (PR 7).
* Your work (`/jobs`), one job (`/jobs/{slug}`) and the shoot day
  (`/jobs/{slug}/day`) show the jobs someone runs and the jobs they sign
  from a link, never anyone else's. People on a job see their own fee and
  payment only; the team's fees and payments follow the fee rule above.
  The job's link goes only to people on the job and to owners. Call-sheet
  times read as written, in Kenyan time (PR 8).
* The release fields (data protection): the brief says what the work is
  for (its purpose), and the places and period are its usage (platforms,
  countries, dates). Each person says what is recorded of them (photos,
  video, voice, their name). A version can't be made without the purpose,
  or while a model or creator has nothing recorded. The version freezes
  each release; each signer reads their own, never anyone else's.
  AI copies are off: the brief asks for them only if the owner switches it
  on, and then each signer with something recorded ticks yes or leaves it
  at no when they sign (Kevin, 18 December 2026). Their answer is kept
  with their signature, in their email, and shown to owners and editors
  on the Signing page (PR 9).
* The shoot day's phone numbers (personal data): each person enters their
  own M-Pesa number on their job page, never the owner. It's kept
  encrypted, left out of the version history, and read only by them and by
  those who may see the job's fees (Payments), so the brand pays them
  directly; Mkreativity only passes it on. The contact on set is someone on
  the job with a phone, chosen on the Call sheet page; everyone on the job
  sees their name and their number masked ("07** *** 902", Kevin, 18
  December 2026) on the shoot day, never the public link; "Show the
  number" gives people on the job the full one to call (PR 10).
* The licence check (`/verify`): a version's public number is "MKR-" and
  the first ten characters of its SHA-256 ("MKR-53BF5-1B347"), read from the
  fingerprint, so nothing is added to a version. Anyone with it sees whether
  the work may run (in force only once everyone on the version has signed and
  within its dates, Kenyan days; or not yet, ended, or replaced by a newer
  version), the usage, the parties' names and how many people and signatures,
  never anyone else's name, contact or fee. Who issues the document waits on
  the legal review (PR 11).
* Deleting someone's details (`/privacy`): anyone asks with the email or
  phone they used; the people who run Mkreativity (superadmins) deal with
  it within 14 days at `/privacy/requests` (the kit's privacy module, with
  `app/Privacy/PeopleEraser.php`). Their name, email, phone and M-Pesa
  number come off every job, with that history; their account is closed.
  Their fee and payments stay. Signatures and licence versions stay as
  they are (the rule above), and the outcome says so, until seven years
  after the licence ends (Kevin, 21 December 2026): then, for everyone,
  the names come off the versions and the proof records lose who signed
  and from where; the fingerprints, dates, parts and fees stay. Requests
  are emailed to dev@okjtech.co.ke (`OKJT_PRIVACY_EMAIL` overrides).
* What is past its time is deleted each night at 03:00 Kenyan time
  (`okjt:retention`, the rules in `config/okjt.php` privacy.retention):
  licences as above, texts sent after a year, the history of changes
  after 180 days, sign-in and signing codes after a day. Requests to
  delete someone still need a person.
* People you know: adding someone offers the people on the other jobs you
  own or edit (name, part, what they do, email, phone), never their fee,
  release or M-Pesa number; people already on the job and people whose
  details were deleted are left out (PR 14).
* Reporting misuse (`/verify`): anyone checking a licence can say where
  they saw the work. Only the job's owners hear, by email, with the
  reporter's email if given; the bell says where, never who. Reports go
  after a year, and a request to delete someone takes their email off
  (PR 14).
* Signing codes by text: a signer can have the code texted to the phone
  the job has for them, through the kit's SMS (Africa's Talking), only
  once the `sms` switch is on and the provider is set up; until then
  email only. The proof record says how it went, and the code is blanked
  in the message log (PR 14, Needs Kevin).
* At a glance (`/admin`, superadmins): jobs, licences, renewals due,
  requests to delete and their due dates, reports and texts. Counts, job
  names and dates only (PR 14).
* Backups, health and browser errors (Kevin, 30 December 2026), all on our own
  server. Every night at 03:30 Kenyan time, after the clean-up, the whole
  database goes into a zip in `storage/app/backups` that only the app's own
  account may read; the newest 14 are kept, so what is deleted at someone's
  request is gone from them within 14 days. Restoring one brings back what was
  deleted since: do the finished requests at `/privacy/requests` again. Uploaded
  files are not in it. `/admin/health` (superadmins) says whether it was made.
  Errors in someone's browser go to a log for 7 days: the error, the page's
  path and the browser, never a name or an email, and nothing from a page whose
  address is a key (`src/errorReports.js`, and `client_errors.skip_paths`): a
  new page of that kind goes in both.
* Reminders to sign: on Signing, owners and editors email the job's link
  to everyone on the current version still to sign, at most once a day
  each; each reminder is recorded and shown (PR 15).
* Pay-by reminders: each morning (08:10 Kenyan time) `payments:remind`
  reminds three days before someone's pay-by date and once it has passed,
  if what's recorded doesn't cover what reaches them. Each person hears
  their own pay; the brand and agency who and when, no amounts; the job's
  owners and editors the amounts (PR 15).
* Reminders on WhatsApp (26 December 2026): as well as by email, never in
  its place, the reminders to sign, to pay and to renew. Only to someone who
  asked: on Your work they give their own number (kept encrypted, seen only
  by them) and say yes, and can turn it off; the phone an owner typed is
  never used. The messages name the job and the date, never a fee, a person
  or a job's link, because they show on a locked phone. Their words are in
  `backend/config/whatsapp.php` and Meta approves each one, so a change of
  words is a new template. Off until the `whatsapp` switch is on and Meta's
  number is set up (SETUP.md, Needs Kevin).
* Starting from a past job you own or edit copies the brief and usage
  (not their dates), the people (not their fees, tax, pay-by date or
  M-Pesa number; tax back to the suggested 5%) and, given the new shoot
  day, the call sheet moved to it. Never signatures, versions, payments,
  extras or notes (PR 15).
* The shoot day as a calendar file (`/work/{slug}/calendar`): each call
  time in Kenyan time, the place, and the contact on set's name with the
  number masked (PR 15).
* Your earnings (`/work/earnings?year=`): a CSV of your own pay that year,
  set out for a tax return: each payment (by the day it reached you), who
  paid it and their KRA PIN, the tax withheld (worked back from the job's
  rate) and its certificate number; totals by who paid you, to match the
  withholding tax credits on iTax; each job's fees. Your KRA PIN is yours to
  enter, kept encrypted, and on your statement only; the brand's KRA PIN is
  on the brief and the certificate number on each payment, entered by the
  owner (PR 15, PR 16).
* Plans (`config/plans.php`, `app/Billing/PlanRules.php`): Free, Pay as you
  go (one job), Pro, Studio and Creator Pro, as in "Mkreativity: how it could
  earn" (Kevin, 21 December 2026). Off until the `plans` switch is on
  (`OKJT_SWITCH_PLANS`), and while off nothing is limited and no link is
  branded. Once on: new jobs a month and people on a job; seats are the
  people who run an account's jobs (owners and editors), viewers apart, and
  models, creators and crew never count; renewing in one step, reminders to
  sign and to pay, starting from a past job and people you know are Pro's;
  on Pro the account's name and logo are on its jobs' links and signing
  pages, on Studio its colour too, always with "Made with Mkreativity" at
  the foot. Every licence keeps its MKR- number and the line to check it,
  and signing, your own fee and the licence check are free on every plan.
  Plans are given by hand by superadmins at `/admin/plans` (until a date,
  extra seats, a job paid as you go); nothing is sold or charged until
  Kevin decides on billing, and prices wait on the legal review (PR 18).
* Before the shoot (from an agency producer's view, 21 December 2026): what
  used to go back and forth by email after the pre-production meeting.
  Shortlists (`/dashboard/shortlists`): places and people being considered,
  with notes, a link and a photo, each an option until an owner or editor
  chooses or drops it, kept with who and when. A chosen place goes on the
  brief, and a chosen person joins the job at no fee yet (tax at the
  suggested 5%). Dropped options and their photos are deleted 90 days
  later. The mood board (`/dashboard/mood`) is shown on the job's link to
  anyone who has it; models, creators and crew mark it seen from their job
  page, and anything added or changed asks them to look again (moving a
  piece doesn't). Owners and editors see who has. Photos are on the private
  disk (JPG, PNG or WebP, up to 5 MB) (PR 19).
* The mood board is a board to build together (Kevin, 29 December 2026):
  photos, colour palettes, notes, links, headings and sections, dragged into
  place, up to 200. It's 1,600 units wide and every page scales it
  (`src/mood.js`, `app/Support/MoodLayout.php`: the same numbers in both).
  Owners and editors arrange it, several at once: the page asks for the
  board every four seconds, with no paid real-time service, shows who else
  is on it and on which piece, and the latest move wins. Whatever a drag
  does also works from the keyboard and from the bar (Arrange). Moves can be
  undone and aren't in the version history. Viewers like and comment;
  comments and likes are the team's, never on the job's link, and go when
  someone's details are deleted. Photos are made smaller in the browser
  before they're sent, which takes off where they were taken. The link and
  the job page show it as a column to read, and "See the Whole Board" as it
  was arranged (`components/MoodPiece.jsx`).
* Several mood boards (Kevin, 29 December 2026): up to 12 a job, 200 pieces
  each. A board is on the job's link or only the team's (`shared_at`);
  putting one on the link asks people to look, and the link, the job page and
  "who has seen it" only ever know about those. New boards start empty or from
  an example (`MoodExamples.php`, invented, named "Example", photos cut from
  the site's own), which is then theirs to change. Photos go on many at once,
  from the picker, a drop (folders too) or a paste: each has its place straight
  away, three are sent at a time, and one that fails stays to try again
  (`useMoodPhotos.js`). Several pieces are picked with Shift or a box drawn on
  empty board, or "Pick More" on a phone, and move together; double-click
  writes in place. Zoom and Full Screen sit beside the board's name, not on
  the bar: they change how you look, nothing on the board.
* Pages waiting on the legal review show the "Not open yet" page
  (`NotReady`). Examples with invented details say "Example" on the page.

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
