#!/usr/bin/env bash
# ==============================================================================
# Mkreativity: one-time (and safe to re-run) server setup on the Hestia VPS.
# Run as ROOT. deploy/setup-staging.ps1 copies it to the server and runs it;
# by hand:
#
#   bash bootstrap-vps.sh [--domain D] [--app A] [--user dev]
#                         [--dns-zone okjtech.co.ke]
#                         [--mail-domain okjtech.co.ke --mail-user mkreativity]
#                         [--smtp-host mail.okjtech.co.ke --smtp-user mkreativity@okjtech.co.ke
#                          [--smtp-port 587]  < password-on-stdin]
#                         [--admin-email you@example.com]
#
# Does, skipping whatever is already there:
#   1. the Hestia web domain (no www. alias: it has no DNS, and Let's Encrypt
#      would fail on it), and, with --dns-zone, its A record in Hestia's DNS;
#   2. the MySQL database dev_<app> and its user;
#   3. deploy-kit's new-site.sh: private/<app>/{releases,shared}, web root link;
#   4. Let's Encrypt and the HTTPS redirect, once the domain resolves here;
#   5. with --mail-domain, a mailbox in Hestia for the app's emails; or, with
#      --smtp-host, a mailbox kept elsewhere (e.g. cPanel), its password read
#      from the first line of stdin so it never appears in a command line;
#      with neither, the mail settings already in shared/.env are kept;
#   6. the app's .env, written to private/<app>/shared/.env (600) and printed
#      on stdout, so the caller can store it as the PROD_ENV secret.
#
# Everything human-readable goes to stderr; stdout carries only the .env.
# Secrets already in shared/.env (APP_KEY, passwords) are kept, never rotated.
# ==============================================================================
set -euo pipefail

DOMAIN=mkreativity.okjtech.co.ke
APP=mkreativity
HUSER=dev
DNS_ZONE=""
MAIL_DOMAIN=""
MAIL_USER=""
ADMIN_EMAIL=""
SMTP_HOST=""
SMTP_USER=""
SMTP_PORT=587
while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain)      DOMAIN="$2"; shift 2 ;;
    --app)         APP="$2"; shift 2 ;;
    --user)        HUSER="$2"; shift 2 ;;
    --dns-zone)    DNS_ZONE="$2"; shift 2 ;;
    --mail-domain) MAIL_DOMAIN="$2"; shift 2 ;;
    --mail-user)   MAIL_USER="$2"; shift 2 ;;
    --admin-email) ADMIN_EMAIL="$2"; shift 2 ;;
    --smtp-host)   SMTP_HOST="$2"; shift 2 ;;
    --smtp-user)   SMTP_USER="$2"; shift 2 ;;
    --smtp-port)   SMTP_PORT="$2"; shift 2 ;;
    *) echo "Unknown option $1" >&2; exit 2 ;;
  esac
done

# Overridable for the tests in deploy/tests/; never set these on the server.
HOME_ROOT="${HOME_ROOT:-/home}"
NEW_SITE_SH="${NEW_SITE_SH:-}"
NEW_SITE_URL="${NEW_SITE_URL:-https://raw.githubusercontent.com/Juniortambo2628/OKJT/main/deploy-kit/server/new-site.sh}"
SERVER_IP="${SERVER_IP:-}"
export PATH="$PATH:/usr/local/hestia/bin"

say()  { printf '%s\n' "$*" >&2; }
step() { printf '\n--- %s ---\n' "$*" >&2; }
die()  { printf '!!! %s\n' "$*" >&2; exit 1; }
secret() { tr -dc 'A-Za-z0-9' < /dev/urandom | head -c "${1:-32}" || true; }

[[ $EUID -eq 0 || "${ALLOW_NON_ROOT:-}" == 1 ]] || die "Run as root (ssh vps1)."
[[ "$DOMAIN" =~ ^[a-z0-9.-]+$ && "$APP" =~ ^[a-z0-9-]+$ ]] || die "Bad --domain or --app."
[[ -z "$MAIL_DOMAIN" || -n "$MAIL_USER" ]] || die "--mail-domain needs --mail-user."
[[ -z "$MAIL_DOMAIN" || -z "$SMTP_HOST" ]] || die "Use --mail-domain (a Hestia mailbox) or --smtp-host (one kept elsewhere), not both."
[[ -z "$SMTP_HOST" || ( "$SMTP_HOST" =~ ^[A-Za-z0-9.-]+$ && "$SMTP_USER" =~ ^[^@[:space:]\'\"]+@[A-Za-z0-9.-]+$ && "$SMTP_PORT" =~ ^[0-9]+$ ) ]] \
  || die "--smtp-host needs a host name, --smtp-user an email address and --smtp-port a number."
for c in v-list-web-domain v-add-web-domain v-list-database v-add-database v-add-letsencrypt-domain; do
  command -v "$c" >/dev/null || die "$c not found: is this the Hestia server?"
done

WEB="$HOME_ROOT/$HUSER/web/$DOMAIN"
SHARED="$WEB/private/$APP/shared"
DB="${HUSER}_${APP//-/_}"
ENV_FILE="$SHARED/.env"

# A value from the existing shared/.env, so re-runs keep secrets.
old() { [[ -f "$ENV_FILE" ]] && sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | sed "s/^'\\(.*\\)'$/\\1/" || true; }

step "1. Web domain $DOMAIN"
if v-list-web-domain "$HUSER" "$DOMAIN" >/dev/null 2>&1; then
  say "already in Hestia"
else
  v-add-web-domain "$HUSER" "$DOMAIN" "" yes >&2
  say "added"
fi
v-delete-web-domain-alias "$HUSER" "$DOMAIN" "www.$DOMAIN" no >/dev/null 2>&1 \
  && say "removed the www.$DOMAIN alias" || true

if [[ -n "$DNS_ZONE" ]]; then
  RECORD="${DOMAIN%."$DNS_ZONE"}"
  [[ "$RECORD" != "$DOMAIN" ]] || die "$DOMAIN is not inside --dns-zone $DNS_ZONE."
  IP="${SERVER_IP:-$(hostname -I | awk '{print $1}')}"
  if ! v-list-dns-domain "$HUSER" "$DNS_ZONE" >/dev/null 2>&1; then
    say "!!! $DNS_ZONE is not a DNS zone in Hestia: add the A record at your registrar instead."
  elif v-list-dns-records "$HUSER" "$DNS_ZONE" plain | awk -v r="$RECORD" '$2==r && $3=="A"' | grep -q .; then
    say "DNS: $RECORD.$DNS_ZONE already has an A record"
  else
    v-add-dns-record "$HUSER" "$DNS_ZONE" "$RECORD" A "$IP" >&2
    say "DNS: added A $RECORD.$DNS_ZONE -> $IP"
  fi
fi

step "2. Database $DB"
DB_PASSWORD="$(old DB_PASSWORD)"
if v-list-database "$HUSER" "$DB" >/dev/null 2>&1; then
  if [[ -z "$DB_PASSWORD" ]]; then
    DB_PASSWORD="$(secret 32)"
    v-change-database-password "$HUSER" "$DB" "$DB_PASSWORD" >&2
    say "already there; its password was unknown here, so it was reset"
  else
    say "already there; keeping the password in shared/.env"
  fi
else
  DB_PASSWORD="${DB_PASSWORD:-$(secret 32)}"
  # Hestia prefixes the names with the user: "$APP" becomes dev_<app>.
  v-add-database "$HUSER" "${APP//-/_}" "${APP//-/_}" "$DB_PASSWORD" mysql >&2
  say "added (database and user $DB)"
fi

step "3. Release folders and web root (deploy-kit new-site.sh)"
if [[ -z "$NEW_SITE_SH" ]]; then
  NEW_SITE_SH=/root/new-site.sh
  curl -fsSL "$NEW_SITE_URL" -o "$NEW_SITE_SH"
fi
bash "$NEW_SITE_SH" laravel "$DOMAIN" "$APP" "$HUSER" >&2

step "4. HTTPS"
SSL=off
IP="${SERVER_IP:-$(hostname -I | awk '{print $1}')}"
RESOLVED="$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1{print $1}' || true)"
if v-list-web-domain "$HUSER" "$DOMAIN" json 2>/dev/null | grep -q '"SSL": *"yes"'; then
  SSL=on; say "already on"
elif [[ "$RESOLVED" == "$IP" ]]; then
  if v-add-letsencrypt-domain "$HUSER" "$DOMAIN" "" no >&2; then
    v-add-web-domain-ssl-force "$HUSER" "$DOMAIN" >&2 || true
    SSL=on; say "Let's Encrypt certificate and HTTPS redirect on"
  else
    say "!!! Let's Encrypt failed; the site stays on http for now. Re-run later."
  fi
else
  say "skipped: $DOMAIN resolves to '${RESOLVED:-nothing}', not $IP. Add the DNS record, wait, re-run."
fi

if [[ -n "$SMTP_HOST" ]]; then
  step "5. Mailbox $SMTP_USER on $SMTP_HOST"
  SMTP_PASSWORD=""
  IFS= read -r SMTP_PASSWORD || true
  SMTP_PASSWORD="${SMTP_PASSWORD%$'\r'}"
  if [[ -z "$SMTP_PASSWORD" && "$(old MAIL_HOST)" == "$SMTP_HOST" && "$(old MAIL_USERNAME)" == "$SMTP_USER" ]]; then
    SMTP_PASSWORD="$(old MAIL_PASSWORD)"
    say "no password given: keeping the one in shared/.env"
  fi
  [[ -n "$SMTP_PASSWORD" ]] || die "No password for $SMTP_USER: send it on the first line of stdin."
  [[ "$SMTP_PASSWORD" != *"'"* ]] || die "The mailbox password contains a ' (single quote), which the .env can't hold. Choose another password in cPanel."
  say "using it (password not shown)"
fi

if [[ -n "$MAIL_DOMAIN" ]]; then
  step "5. Mailbox $MAIL_USER@$MAIL_DOMAIN"
  MAIL_PASSWORD="$(old MAIL_PASSWORD)"
  if ! v-list-mail-domain "$HUSER" "$MAIL_DOMAIN" >/dev/null 2>&1; then
    die "$MAIL_DOMAIN is not a mail domain in Hestia."
  elif v-list-mail-account "$HUSER" "$MAIL_DOMAIN" "$MAIL_USER" >/dev/null 2>&1; then
    [[ -n "$MAIL_PASSWORD" ]] || die "$MAIL_USER@$MAIL_DOMAIN exists and its password isn't in shared/.env. Pick another --mail-user; this script never changes an existing mailbox's password."
    say "already there"
  else
    MAIL_PASSWORD="$(secret 24)"
    v-add-mail-account "$HUSER" "$MAIL_DOMAIN" "$MAIL_USER" "$MAIL_PASSWORD" >&2
    say "added"
  fi
fi

step "6. The app's .env"
APP_KEY="$(old APP_KEY)"
[[ -n "$APP_KEY" ]] || APP_KEY="base64:$(head -c 32 /dev/urandom | base64)"
ADMIN_EMAIL="${ADMIN_EMAIL:-$(old OKJT_ADMIN_EMAIL)}"
ADMIN_PASSWORD="$(old OKJT_ADMIN_PASSWORD)"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-$(secret 20)}"
if [[ $SSL == on ]]; then SCHEME=https; APP_ENV=production; SECURE=true
else SCHEME=http; APP_ENV=staging; SECURE=false; fi
URL="$SCHEME://$DOMAIN"

{
  echo "# Written by deploy/bootstrap-vps.sh on $(date -u +%Y-%m-%dT%H:%MZ); ssl=$SSL"
  echo "APP_NAME=Mkreativity"
  echo "APP_ENV=$APP_ENV"
  echo "APP_KEY=$APP_KEY"
  echo "APP_DEBUG=false"
  echo "APP_URL=$URL"
  echo "FRONTEND_URL=$URL"
  echo "APP_LOCALE=en"
  echo "APP_FALLBACK_LOCALE=en"
  echo "APP_FAKER_LOCALE=en_GB"
  echo "APP_TIMEZONE=Africa/Nairobi"
  echo "LOG_CHANNEL=daily"
  echo "LOG_LEVEL=info"
  echo "DB_CONNECTION=mysql"
  echo "DB_HOST=localhost"
  echo "DB_PORT=3306"
  echo "DB_DATABASE=$DB"
  echo "DB_USERNAME=$DB"
  echo "DB_PASSWORD=$DB_PASSWORD"
  echo "SESSION_DRIVER=database"
  echo "SESSION_DOMAIN=$DOMAIN"
  echo "SESSION_SECURE_COOKIE=$SECURE"
  echo "SANCTUM_STATEFUL_DOMAINS=$DOMAIN"
  echo "CACHE_STORE=database"
  echo "QUEUE_CONNECTION=database"
  echo "FILESYSTEM_DISK=local"
  if [[ -n "$SMTP_HOST" ]]; then
    echo "MAIL_MAILER=smtp"
    echo "MAIL_HOST=$SMTP_HOST"
    echo "MAIL_PORT=$SMTP_PORT"
    echo "MAIL_USERNAME=$SMTP_USER"
    # In single quotes: the .env reads them literally ($, #, spaces).
    echo "MAIL_PASSWORD='$SMTP_PASSWORD'"
    echo "MAIL_FROM_ADDRESS=$SMTP_USER"
  elif [[ -n "$MAIL_DOMAIN" ]]; then
    echo "MAIL_MAILER=smtp"
    echo "MAIL_HOST=localhost"
    echo "MAIL_PORT=587"
    echo "MAIL_USERNAME=$MAIL_USER@$MAIL_DOMAIN"
    echo "MAIL_PASSWORD='$MAIL_PASSWORD'"
    echo "MAIL_FROM_ADDRESS=$MAIL_USER@$MAIL_DOMAIN"
  elif [[ "$(old MAIL_MAILER)" == smtp ]]; then
    # Set up on an earlier run: keep it.
    echo "MAIL_MAILER=smtp"
    echo "MAIL_HOST=$(old MAIL_HOST)"
    echo "MAIL_PORT=$(old MAIL_PORT)"
    echo "MAIL_USERNAME=$(old MAIL_USERNAME)"
    echo "MAIL_PASSWORD='$(old MAIL_PASSWORD)'"
    echo "MAIL_FROM_ADDRESS=$(old MAIL_FROM_ADDRESS)"
  else
    echo "# No mailbox yet: emails are written to the log. Re-run with --smtp-host or --mail-domain."
    echo "MAIL_MAILER=log"
    echo "MAIL_FROM_ADDRESS=no-reply@$DOMAIN"
  fi
  echo "MAIL_FROM_NAME=Mkreativity"
  echo "OKJT_ADMIN_NAME=Admin"
  echo "OKJT_ADMIN_EMAIL=${ADMIN_EMAIL:-admin@$DOMAIN}"
  echo "OKJT_ADMIN_PASSWORD=$ADMIN_PASSWORD"
  # Messages, once Kevin has set them up (SETUP.md): kept from an earlier .env.
  for name in OKJT_SMS_ENV OKJT_SMS_USERNAME OKJT_SMS_API_KEY OKJT_SMS_SENDER_ID OKJT_WHATSAPP_TOKEN OKJT_WHATSAPP_PHONE_NUMBER_ID; do
    value="$(old "$name")"
    [[ -z "$value" ]] || echo "$name='$value'"
  done
} > "$SHARED/.env.new"
chown "$HUSER:$HUSER" "$SHARED/.env.new" 2>/dev/null || true
chmod 600 "$SHARED/.env.new"
mv -f "$SHARED/.env.new" "$ENV_FILE"
say "written to $ENV_FILE (600)"

cat "$ENV_FILE"
say ""
say "Done: $DOMAIN, database $DB, https $SSL."
