# Mkreativity: handoff to Claude Code

Paste everything below the line into a new Claude Code session with
`Juniortambo2628/Mkreativity` attached. This folder (`prototype/`, `brand/`
and this file) should already be in the repo at `handoff/`. If it isn't, ask
Kevin for `mkreativity-handoff.zip`.

**Where it stands now (23 December 2026).** The app is live, and has grown
past this brief and the prototype. What it does today, and the decisions
behind it, are in `CLAUDE.md`; where that differs from this file or the
prototype, `CLAUDE.md` wins. The prototype still sets the home page's layout,
motion and look.

| Part | In the prototype | In the app now |
|---|---|---|
| Home page | Story and cards | The same, with "What the research found", and cards that open the research and a tour of the app on a phone |
| Public pages | Home, licence check | Also How it works, Models, Creators, Organisers and brands, each with the tour |
| A job | One screen | Your work, one job and the shoot day; the job's link; a dashboard for the brief, people and fees, call sheet, shortlists, mood board, extras, signing, payments and notes |
| Signing | An example | One-time codes, licence versions, proof records, reminders, renewing in one step |
| Payments | An example | Records of what the brand paid, tax, pay-by reminders, a yearly earnings statement |
| Licence check | An example | Real licence numbers, and reporting misuse |
| Personal data | Not covered | Requests to delete, and automatic deletion on a schedule |
| Plans | Not covered | Built, and switched off until pricing is decided |
| Look | Capitals, coloured tags | Title Case, two buttons, outline tags with a small line, no card shadows |
| Waiting on the legal review | Shown as examples | Licence wording, who issues documents, Lu, event QR consent, the contract check's advice, pricing |

---

You're picking up **Mkreativity**, a product by Kevin (OKJTechnologies), in
`Juniortambo2628/Mkreativity`. A designed, clickable prototype already exists.
Your job is to turn it into the real app on Kevin's OKJT stack, and to set up
deployment with his deploy-kit so that he does as little by hand as possible.

Start by reading this whole prompt and the files it points to. Then come back
with **one** message: your plan, and a short list of what you need from Kevin.
Don't write code before that message is agreed.

## What Mkreativity is

Most shoots and brand deals in Kenya are agreed in chats and calls. Who appears,
where the work runs, for how long and who pays is rarely written down.
Mkreativity gives every shoot or brand deal **one link and one signed licence**.
Everyone on the job (models, creators, crew, the brand and any agency) sees the
same plan and signs on their phone. The licence has three parts: the people,
the work, and the extras (music, locations, artwork). It says where the work may
run, for how long and for what pay. Before it ends, both sides are reminded, so
the brand renews and pays again, or the work comes down. **Mkreativity never
holds money**: the brand pays each person directly and Mkreativity keeps the
record.

Users: models, creators, photographers and crew, brands, agencies and organisers,
media houses checking a licence, and an advocate's practice that approves the
wording and issues the documents.

## What's in `handoff/`

- `prototype/`: Vite + React + Tailwind v4, built on the OKJT kit packages
  (`@okjt/ui`, `@okjt/site`, `@okjt/dashboard`, `@okjt/companion`) and
  framer-motion. It was built as a single-file mockup with `MemoryRouter`.
  - `src/ui.js`: **the one style per shared role** (titles, huge cards, card
    meta/title/text, panel titles, tags, buttons, stat numbers, radius, gutter).
    Every page uses these. Keep this rule: one style per component, no one-offs.
  - `src/motion.jsx`: the shared pieces. `HugeCard` (the one huge card),
    `SectionTitle`, `LiveHero`, `CardDeck` (3D deck over giant text),
    `CardRail` (horizontal rail), `StackCards` (pinned stack with clickable
    strips at the top and bottom), `TallPairs`, `FlyThrough`, `ExpandCard`,
    `Reveal`, `BlurWords`, `CountUp`, `Stagger`. Still mode for `?shot=1` and
    `prefers-reduced-motion`.
  - `src/Screens.jsx`: every route: `/` (home page), `/app` (your work),
    `/app/jobs/coastal-linen` (one job), `/app/practice` (practice review),
    `/sign`, `/check`, `/renew`, `/day` (phone screens), `/verify` (public
    licence check). The prototype menu (bottom left) is for demos only; drop it.
  - `src/index.css`: theme, frosted glass (`.frost`, `.frost-strong`), motion CSS.
  - `src/photos/`: **placeholders** (small Canva previews). Full-size versions
    will come later; keep the `P('key')` lookup so they swap in without code
    changes.
  - `package.json` points at the kit with `file:../juniortambo2628/OKJT/...`
    paths from the mockup workspace. Replace these with however OKJT projects
    install the kit today (see below).
- `brand/`: Kevin's logo files. They are opaque PNGs on solid black or white.
  The prototype uses a transparent cut-out of `logo-2.png`
  (`prototype/src/static/mkreativity-logo-light.png`). Make proper transparent
  SVG or PNG versions, light and dark, and a favicon that reads at 32 px.

**The design is approved.** Keep the home page's layout, motion, story copy
and type exactly. The other pages already share its look. Kevin especially
likes: the huge cards (the "How a job runs" size is the reference), the frosted
glass, and the "Who's on the job" stack with its clickable strips.

## The OKJT stack: read these first

In `Juniortambo2628/OKJT` on `main` (read them there; don't copy the kit into
this repo):

- `CLAUDE.md`: the kit's rules. If you need to change a kit package, follow its
  checklist in a separate PR to OKJT. Otherwise use the kit as it is.
- `packages/SPEC.md`, `packages/CONSOLIDATION_PLAN.md`, `packages/UPGRADING.md`
- `packages/create-app` (`create-okjt-app`): the installer for new projects.
  Use it if it fits, rather than wiring things by hand.
- `packages/laravel-kit` (`okjt/laravel-kit`): auth, workspaces and roles,
  revisions, billing, security headers.
- Projects already built fully on the kit: **Naoa** and **Najenga**. Use them
  as references for structure.

Pick the stack row from the deploy-kit table that fits. Kevin's own site runs a
Laravel API with a separate Vite/React SPA on one domain (`spa_dir`). That is
probably right here too, since the prototype is already a Vite/React app, but
confirm it from the kit docs and say why.

## Deployment: find out how much you can do yourself

Read `deploy-kit/README.md`, `deploy-kit/MIGRATION_PROMPT.md`, `DEPLOYMENT.md`,
`.github/workflows/deploy-laravel.yml` and `deploy-next.yml`, and the worked
examples (OKJT's own `.github/workflows/deploy.yml`, and `Juniortambo2628/TFE`).

Then **work out exactly which steps you can do autonomously from this session,
using only what the kit provides, and which genuinely need Kevin**. The goal is
the smallest possible list for him. For example:

- You can probably: write the CI workflow (tests, then the reusable deploy
  workflow), choose `app_name`, `health_path` and `spa_dir`, write the `.env`
  template and say exactly what goes in the `PROD_ENV` and `SPA_ENV` secrets,
  add the SPA catch-all route, and add tests.
- Kevin probably has to: add the web domain and database in Hestia, run
  `deploy-kit/server/new-site.sh` as root (`ssh vps1`), run
  `deploy-kit/local/set-vps-secrets.ps1 -Repos Juniortambo2628/Mkreativity`
  on his PC, paste the env secrets, set DNS, turn on SSL in Hestia, and add
  `KIT_TOKEN` if OKJT is private.
- **Check each of those assumptions against the kit and say which hold.** If the
  kit can already do one of "Kevin's" steps (for example over the deploy key,
  through a workflow, or by a script he only has to run once), move it to your
  side and say how.

Give Kevin his part as **one numbered checklist with copy-paste commands and
exact values**, in the order he should do it, and put the same list in
`SETUP.md` in the repo. Ask everything you need in one go, not drip by drip.

Domain: none is chosen yet, and the name hasn't been checked against the
business-name and trademark registers. Propose a staging address on Kevin's
existing domain (like `mkreativity.okjtech.co.ke`, following how TFE uses
`tfe.okjtech.co.ke`) so nothing waits on buying a domain.

## What to build first (none of this depends on the legal review)

An advocate is reviewing the legal side. Build only what works the same
whatever he says:

1. The public site: the home page and the public licence check (`/verify`),
   ported from the prototype as they are.
2. Accounts and roles on a job: brand, agency, models, creators, crew (use
   laravel-kit's workspaces and roles).
3. A job: one shareable link with the brief, call sheet, people, usage
   (platforms, countries, dates) and fee per person, split into day rate and
   usage fee.
4. Signing with a **proof record** (who, when, device, IP, SHA-256 of the exact
   document version). Keep the final signing step swappable: a one-time code
   for now, with room for an accredited advanced e-signature provider later.
5. Payment due dates and payment records. **No money moves through
   Mkreativity**: no wallets, no escrow, no payment collection.
6. Renewal reminders: 30 days before a licence ends, both sides are notified,
   with the agreed renewal fee.
7. The extras check: each track, location or artwork is marked clear, ask or
   replace, and "clear" needs proof. The licence records who chose it and who
   cleared it.
8. The shoot-day page and the signed-in pages (your work, one job), using the
   prototype's design.
9. Release fields for data protection: purpose, media, places and period, with
   AI copies **off by default**.

**Do not build yet** (it waits on the legal review): the final licence and
release wording, how documents are issued (Mkreativity versus an advocate's
practice), the plain-language assistant "Lu" going live, the event and venue
QR consent mode, the contract check's advice text, and anything about pricing
or partnership. Stub them behind clear TODOs where the UI needs a placeholder.

## Rules

- Work on a branch and open pull requests. Don't push to `main`.
- Tests for everything you add, in the project's own suite.
- Never commit secrets. `.env` goes in GitHub secrets via the kit's process.
- No real personal data. Seed and demo data are invented, like the prototype's.
- Don't contact anyone, sign up for services, or buy anything. Ask Kevin.
- Payments, sign-in, security headers and personal data: flag them in the PR
  title ("Needs Kevin") and wait for his review, as OKJT's `CLAUDE.md` asks.
- Keep the voice of the copy: plain, warm, second person, not a sales pitch.
  Use British spelling ("licence" for the noun).

## Your first message back

1. The stack you chose and why (two or three lines).
2. The repo layout you'll create.
3. Your build order for the first PRs.
4. **Deployment: what you'll do yourself, and Kevin's checklist** (numbered,
   with commands and values), plus anything the kit can't do that you'd suggest
   adding to it.
5. Any question you can't answer from the repo and the kit.
