# Setting up Mkreativity's staging site

Staging lives at **https://mkreativity.okjtech.co.ke** on the Hestia VPS
(`102.212.246.224`, Hestia user `dev`), deployed by OKJT's
[deploy-kit](https://github.com/Juniortambo2628/OKJT/tree/main/deploy-kit) on
every push to `main`. This is the part Kevin does once. Everything else
(the workflow, the `.env`, the tests) is in the repository.

## What you need first

* Git and the GitHub CLI, signed in:
  ```powershell
  winget install Git.Git
  ```
  ```powershell
  winget install GitHub.cli
  ```
  ```powershell
  gh auth login
  ```
* `ssh vps1` signing you in to the server as root. Check (it should print `root`):
  ```powershell
  ssh vps1 "whoami"
  ```
* The deploy-kit secret files. Check (it should print `True` three times):
  ```powershell
  Test-Path $HOME\.vps\vps.env, $HOME\.vps\deploy_key, $HOME\.vps\known_hosts
  ```

## Checklist

All in PowerShell on your PC.

1. **DNS.** In cPanel's Zone Editor for `okjtech.co.ke`, add an `A` record
   `mkreativity` pointing at `102.212.246.224`. Check it:
   `nslookup mkreativity.okjtech.co.ke` must show that address. (If a zone
   is ever in Hestia instead, pass `-DnsZone <zone>` in step 3 and the script
   adds the record.)

   **Mailbox.** `okjtech.co.ke` mail is on cPanel, so create the app's mailbox
   there: cPanel → Email Accounts → Create, `mkreativity@okjtech.co.ke`, with a
   strong password without a `'` (single quote). The app sends its emails
   (sign-in codes, signing codes, reminders) through cPanel's mail server,
   which your SPF record already allows.

2. **Clone both repositories** (or update the clones you have with `git pull`):
   ```powershell
   cd $HOME
   ```
   ```powershell
   git clone https://github.com/Juniortambo2628/OKJT.git
   ```
   ```powershell
   git clone https://github.com/Juniortambo2628/Mkreativity.git
   ```
   ```powershell
   cd $HOME\Mkreativity
   ```
   ```powershell
   git checkout handoff/claude-code
   ```
   (After the pull request is merged, use `main` instead.)

3. **Run the setup.** It asks for the email of the first admin account, then
   the mailbox's password (typed hidden; it reaches the server over ssh's
   input, never in a command line or a log).
   ```powershell
   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
   ```
   ```powershell
   .\deploy\setup-staging.ps1 -OkjtDir $HOME\OKJT -SmtpHost mail.okjtech.co.ke
   ```
   Options:
   * `-SmtpUser`: another mailbox address (default `mkreativity@okjtech.co.ke`);
     `-SmtpPort`: another port (default `587`, STARTTLS).
   * Leave out `-SmtpHost` to set up without email for now: emails are then
     only written to the app's log. Add it on any later run.
   * `-MailDomain <domain>`: instead of `-SmtpHost`, a mail domain that is in
     Hestia; the script creates the mailbox on the VPS (`-MailUser` names it).
   * `-DnsZone <zone>`: the zone is in Hestia; add the `A` record there.

   At the end it shows the site's address and the first admin's email and
   password. Keep the password, or change it after you first sign in.

4. **Merge the pull request into `main`.** GitHub Actions runs the tests, then
   deploys. The Deploy job must end with `Verification passed`. Its check goes
   straight to the server's address, so it passes before DNS has spread.

5. **HTTPS, once DNS points at the server.** Nothing to do if step 3 said
   "HTTPS on" (DNS already pointed at the server). If it said "HTTPS is off",
   wait until `nslookup mkreativity.okjtech.co.ke` shows `102.212.246.224`,
   then run:
   ```powershell
   .\deploy\setup-staging.ps1 -SslOnly
   ```
   It turns on Let's Encrypt and the HTTPS redirect, switches the app to
   `APP_ENV=production`, updates `PROD_ENV` and deploys `main` again.

6. **Check:** open https://mkreativity.okjtech.co.ke and
   https://mkreativity.okjtech.co.ke/up, then sign in as the first admin.

Every run is safe to repeat. What is already there is kept, and the app's
key and passwords are never replaced.

## What the setup does

`deploy/setup-staging.ps1` (on your PC):

1. Checks that `gh` is signed in, that `ssh vps1` is root, and that your OKJT
   clone and `$HOME\.vps` files are there, before touching anything.
2. Copies `deploy/bootstrap-vps.sh` to the server with Unix line endings,
   runs it as root, then deletes it from the server.
3. Stores the `.env` the server returns as the `PROD_ENV` secret of
   `Juniortambo2628/Mkreativity`.
4. Runs OKJT's `deploy-kit/local/set-vps-secrets.ps1 -Repos Juniortambo2628/Mkreativity`
   for `VPS_HOST`, `VPS_PORT`, `VPS_USER`, `VPS_SSH_KEY` and `VPS_KNOWN_HOSTS`.

`deploy/bootstrap-vps.sh` (on the server, as root, through Hestia's own commands):

| Step | Command |
|---|---|
| Web domain, without the `www.` alias (it has no DNS; Let's Encrypt would fail on it) | `v-add-web-domain dev mkreativity.okjtech.co.ke`, `v-delete-web-domain-alias …` |
| `A` record (only with `-DnsZone`) | `v-add-dns-record dev okjtech.co.ke mkreativity A 102.212.246.224` |
| Database `dev_mkreativity` and its user, with a new 32-character password | `v-add-database dev mkreativity mkreativity …` |
| Release folders and web root | deploy-kit's `new-site.sh laravel mkreativity.okjtech.co.ke mkreativity` |
| HTTPS, only once the domain resolves to the server | `v-add-letsencrypt-domain`, `v-add-web-domain-ssl-force` |
| Mail: with `-SmtpHost`, the cPanel mailbox's settings; with `-MailDomain`, a new Hestia mailbox (an existing one is never changed); with neither, the settings from an earlier run | `v-add-mail-account …` (Hestia only) |
| The app's `.env`, kept in `private/mkreativity/shared/.env` (600) | |

## Secrets on the repository

| Secret | Set by | Value |
|---|---|---|
| `VPS_HOST`, `VPS_PORT`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS` | `set-vps-secrets.ps1` | the shared deploy-kit values |
| `PROD_ENV` | `setup-staging.ps1` | the server's `.env`, below |

Not needed:
* `KIT_TOKEN`: OKJT is public, so the deploy can read deploy-kit without one.
* `SPA_ENV`: the app calls the API at `/api` on its own domain.

`PROD_ENV` holds:

```
APP_NAME=Mkreativity
APP_ENV=staging                      # production once HTTPS is on
APP_KEY=base64:…                     # made once, then kept
APP_DEBUG=false
APP_URL=http://mkreativity.okjtech.co.ke      # https:// once HTTPS is on
FRONTEND_URL=(same as APP_URL)
APP_TIMEZONE=Africa/Nairobi
DB_CONNECTION=mysql
DB_HOST=localhost
DB_DATABASE=dev_mkreativity
DB_USERNAME=dev_mkreativity          # the same row of v-list-databases dev
DB_PASSWORD=…
SESSION_DOMAIN=mkreativity.okjtech.co.ke
SESSION_SECURE_COOKIE=false          # true once HTTPS is on
SANCTUM_STATEFUL_DOMAINS=mkreativity.okjtech.co.ke
QUEUE_CONNECTION=database
MAIL_MAILER=smtp                     # log without a mailbox
MAIL_HOST=mail.okjtech.co.ke
MAIL_PORT=587
MAIL_USERNAME=mkreativity@okjtech.co.ke
MAIL_PASSWORD='…'                    # in single quotes: read literally
MAIL_FROM_ADDRESS=mkreativity@okjtech.co.ke
OKJT_ADMIN_NAME=Admin
OKJT_ADMIN_EMAIL=…                   # the first admin, made by the first deploy
OKJT_ADMIN_PASSWORD=…
```

Each run writes the `.env` afresh from `deploy/bootstrap-vps.sh`. It keeps
`APP_KEY`, the database password, the first admin and the mail settings, and
copies the result to `PROD_ENV`. To change the mailbox password, run step 3
again with `-SmtpHost`. Any other new setting belongs in `bootstrap-vps.sh`,
so it survives the next run. Never replace `APP_KEY` alone: rotate it
through `APP_PREVIOUS_KEYS`.

## Reminders on WhatsApp

Built and switched off. People are only offered it once all of this is done;
until then every reminder goes by email, as now.

1. **A number for Mkreativity.** A Kenyan line that isn't on WhatsApp now
   (Meta takes it over), added to the OKJTechnologies WhatsApp account in Meta
   Business settings, with the display name Mkreativity. Verify it with the
   code Meta sends, then register it. Never use a client's number.
2. **A payment method** on that WhatsApp account. Meta charges for each
   message.
3. **The six messages.** This prints their words, footer and button to submit
   for approval (category Utility):
   ```bash
   php artisan whatsapp:templates
   ```
4. **A token.** In Business settings → System users, make one for that account
   with `whatsapp_business_messaging`. Never paste it in a chat or an issue.
5. **The two settings.** Add them to `PROD_ENV` and to
   `private/mkreativity/shared/.env` on the server, then run the deploy again:
   ```
   OKJT_WHATSAPP_TOKEN=…
   OKJT_WHATSAPP_PHONE_NUMBER_ID=…
   ```
   A later run of the setup keeps them.
6. **Once Meta has approved all six,** turn on "Reminders on WhatsApp" in the
   console. "At a Glance" then says it's on, and people see "WhatsApp
   Reminders" on Your work.

## If the PowerShell script can't run

Do the same by hand. As root on the server (until the pull request is merged,
put `handoff/claude-code` in place of `main` in the address):

```bash
curl -fsSLo /root/mkreativity-bootstrap.sh https://raw.githubusercontent.com/Juniortambo2628/Mkreativity/main/deploy/bootstrap-vps.sh
```
```bash
bash /root/mkreativity-bootstrap.sh --admin-email you@example.com --smtp-host mail.okjtech.co.ke --smtp-user mkreativity@okjtech.co.ke
```
It waits for the mailbox password on one line; type it and press Enter.

Copy what it prints after the progress messages (from `# Written by` to the
end) into **GitHub → Mkreativity → Settings → Secrets and variables →
Actions → `PROD_ENV`**. Then on your PC:

```powershell
cd $HOME\OKJT
```
```powershell
.\deploy-kit\local\set-vps-secrets.ps1 -Repos Juniortambo2628/Mkreativity
```

## The deploy

`.github/workflows/deploy.yml` runs three checks on every pull request:
* the API's tests;
* the setup scripts' tests (with stand-ins for Hestia, `ssh` and `gh`);
* the app's build.

On `main` it then calls OKJT's `deploy-laravel.yml`:

| Input | Value | Why |
|---|---|---|
| `domain` | `mkreativity.okjtech.co.ke` | staging, until a domain is chosen |
| `app_name` | `mkreativity` | folder `private/mkreativity`, PM2 `mkreativity-queue` / `-scheduler` |
| `app_dir` / `spa_dir` | `backend` / `frontend` | the Laravel API, and the React app built into its `public/` |
| `build_assets` | `false` | the API has no Vite build of its own |
| `queue`, `scheduler` | `true` | emails go through the queue; renewal reminders run daily |
| `seed` | `true` | only makes sure the first admin exists. A password they change is kept. |
| `health_path` | `/up` | Laravel's health check |

Rollback, and everything else about the layout on the server:
[deploy-kit/README.md](https://github.com/Juniortambo2628/OKJT/blob/main/deploy-kit/README.md#rollback-as-dev).
