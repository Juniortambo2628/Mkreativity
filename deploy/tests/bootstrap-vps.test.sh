#!/usr/bin/env bash
# Tests for deploy/bootstrap-vps.sh, with stand-ins for Hestia's v-* commands
# and deploy-kit's new-site.sh. Run: bash deploy/tests/bootstrap-vps.test.sh
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SCRIPT="$HERE/../bootstrap-vps.sh"
FAILS=0
pass() { printf '  ok    %s\n' "$1"; }
fail() { printf '  FAIL  %s\n' "$1"; FAILS=$((FAILS + 1)); }
expect() { if eval "$2"; then pass "$1"; else fail "$1"; fi; }

# A fake server: $T/home/dev/web/<domain>, a state folder, and v-* stubs that
# log each call and answer from the state folder.
setup() {
  T="$(mktemp -d)"; BIN="$T/bin"; ST="$T/state"; mkdir -p "$BIN" "$ST"
  export HOME_ROOT="$T/home" STATE="$ST" ALLOW_NON_ROOT=1 SERVER_IP=203.0.113.7
  export PATH="$BIN:$PATH" NEW_SITE_SH="$BIN/new-site.sh"
  stub() { printf '#!/usr/bin/env bash\necho "%s $*" >> "$STATE/calls"\n%s\n' "$1" "$2" > "$BIN/$1"; chmod +x "$BIN/$1"; }
  stub v-list-web-domain       '[[ -f "$STATE/web" ]] || exit 3; [[ "${3:-}" == json ]] && { [[ -f "$STATE/ssl" ]] && echo "\"SSL\": \"yes\"" || echo "\"SSL\": \"no\""; }; exit 0'
  stub v-add-web-domain        'touch "$STATE/web"; mkdir -p "$HOME_ROOT/$1/web/$2/public_html" "$HOME_ROOT/$1/web/$2/private"'
  stub v-delete-web-domain-alias 'exit 0'
  stub v-list-database         '[[ -f "$STATE/db" ]] || exit 3'
  stub v-add-database          'touch "$STATE/db"'
  stub v-change-database-password 'exit 0'
  stub v-add-letsencrypt-domain 'touch "$STATE/ssl"'
  stub v-add-web-domain-ssl-force 'exit 0'
  stub v-list-dns-domain       '[[ -f "$STATE/zone" ]] || exit 3'
  stub v-list-dns-records      'cat "$STATE/records" 2>/dev/null || true'
  stub v-add-dns-record        'echo "1 $3 $4 $5" >> "$STATE/records"'
  stub v-list-mail-domain      '[[ -f "$STATE/maildomain" ]] || exit 3'
  stub v-list-mail-account     '[[ -f "$STATE/mailbox" ]] || exit 3'
  stub v-add-mail-account      'touch "$STATE/mailbox"'
  stub getent                  '[[ -f "$STATE/resolves" ]] && echo "203.0.113.7 STREAM x"; exit 0'
  stub new-site.sh             'mkdir -p "$HOME_ROOT/$4/web/$2/private/$3/shared" "$HOME_ROOT/$4/web/$2/private/$3/releases"'
  ENV="$T/home/dev/web/mkreativity.okjtech.co.ke/private/mkreativity/shared/.env"
}
run() { bash "$SCRIPT" "$@" > "$T/out" 2> "$T/err"; }
val() { sed -n "s/^$1=//p" "$2"; }

echo "First run, DNS not ready yet:"
setup
run --admin-email admin@example.test; code=$?
expect "exits 0" "[[ $code == 0 ]]"
expect "adds the web domain" "grep -q '^v-add-web-domain dev mkreativity.okjtech.co.ke' $ST/calls"
expect "drops the www alias" "grep -q 'v-delete-web-domain-alias dev mkreativity.okjtech.co.ke www.mkreativity.okjtech.co.ke' $ST/calls"
expect "adds the database dev_mkreativity" "grep -q '^v-add-database dev mkreativity mkreativity ' $ST/calls"
expect "runs new-site.sh laravel" "grep -q '^new-site.sh laravel mkreativity.okjtech.co.ke mkreativity dev' $ST/calls"
expect "skips Let's Encrypt" "! grep -q v-add-letsencrypt-domain $ST/calls"
expect "stdout is exactly the .env" "cmp -s $T/out $ENV"
expect ".env is 600" "[[ \$(stat -c %a $ENV) == 600 ]]"
expect "staging on http" "[[ \$(val APP_ENV $ENV) == staging && \$(val APP_URL $ENV) == http://mkreativity.okjtech.co.ke ]]"
expect "marks ssl=off" "grep -q 'ssl=off' $ENV"
expect "database names match" "[[ \$(val DB_DATABASE $ENV) == dev_mkreativity && \$(val DB_USERNAME $ENV) == dev_mkreativity ]]"
expect "an APP_KEY" "[[ \$(val APP_KEY $ENV) == base64:* ]]"
expect "emails to the log" "[[ \$(val MAIL_MAILER $ENV) == log ]]"
expect "admin email kept" "[[ \$(val OKJT_ADMIN_EMAIL $ENV) == admin@example.test ]]"
expect "no double quotes (PowerShell-safe)" "! grep -q '\"' $ENV"
expect "ASCII only" "! LC_ALL=C grep -q '[^ -~]' $ENV"
KEY="$(val APP_KEY "$ENV")"; DBP="$(val DB_PASSWORD "$ENV")"; ADM="$(val OKJT_ADMIN_PASSWORD "$ENV")"

echo "Second run, DNS now resolves:"
expect "no message settings before they are set up" "! grep -qE '^OKJT_(SMS|WHATSAPP)_' $ENV"
printf '%s\n' 'OKJT_WHATSAPP_TOKEN=EAAexample' "OKJT_WHATSAPP_PHONE_NUMBER_ID='123456'" >> "$ENV"
touch "$ST/resolves"; : > "$ST/calls"
run; code=$?
expect "exits 0" "[[ $code == 0 ]]"
expect "doesn't add the domain or database again" "! grep -qE '^v-add-(web-domain|database) ' $ST/calls"
expect "doesn't reset the database password" "! grep -q v-change-database-password $ST/calls"
expect "turns on Let's Encrypt and the redirect" "grep -q v-add-letsencrypt-domain $ST/calls && grep -q v-add-web-domain-ssl-force $ST/calls"
expect "production on https" "[[ \$(val APP_ENV $ENV) == production && \$(val APP_URL $ENV) == https://mkreativity.okjtech.co.ke && \$(val SESSION_SECURE_COOKIE $ENV) == true ]]"
expect "keeps APP_KEY, DB and admin passwords" "[[ \$(val APP_KEY $ENV) == '$KEY' && \$(val DB_PASSWORD $ENV) == '$DBP' && \$(val OKJT_ADMIN_PASSWORD $ENV) == '$ADM' ]]"
expect "keeps the WhatsApp settings" "grep -qx \"OKJT_WHATSAPP_TOKEN='EAAexample'\" $ENV && grep -qx \"OKJT_WHATSAPP_PHONE_NUMBER_ID='123456'\" $ENV"
expect "keeps the admin email" "[[ \$(val OKJT_ADMIN_EMAIL $ENV) == admin@example.test ]]"

echo "Third run, SSL already on:"
: > "$ST/calls"; run
expect "doesn't request another certificate" "! grep -q v-add-letsencrypt-domain $ST/calls"
expect "still production" "[[ \$(val APP_ENV $ENV) == production ]]"

echo "DNS zone and mailbox in Hestia:"
setup; touch "$ST/zone" "$ST/maildomain"
run --dns-zone okjtech.co.ke --mail-domain okjtech.co.ke --mail-user mkreativity; code=$?
expect "exits 0" "[[ $code == 0 ]]"
expect "adds the A record" "grep -q '^v-add-dns-record dev okjtech.co.ke mkreativity A 203.0.113.7' $ST/calls"
expect "adds the mailbox" "grep -q '^v-add-mail-account dev okjtech.co.ke mkreativity ' $ST/calls"
expect "sends by SMTP from it" "[[ \$(val MAIL_MAILER $ENV) == smtp && \$(val MAIL_USERNAME $ENV) == mkreativity@okjtech.co.ke && -n \$(val MAIL_PASSWORD $ENV) ]]"
: > "$ST/calls"; run --dns-zone okjtech.co.ke --mail-domain okjtech.co.ke --mail-user mkreativity
expect "re-run adds no second A record" "! grep -q v-add-dns-record $ST/calls"
expect "re-run keeps the mailbox" "! grep -q v-add-mail-account $ST/calls"

echo "A mailbox kept elsewhere (cPanel):"
setup
printf 'pa$$ #word\r\n' | bash "$SCRIPT" --smtp-host mail.okjtech.co.ke --smtp-user mkreativity@okjtech.co.ke > "$T/out" 2> "$T/err"; code=$?
expect "exits 0" "[[ $code == 0 ]]"
expect "creates no Hestia mailbox" "! grep -q v-add-mail-account $ST/calls"
expect "sends through that server" "[[ \$(val MAIL_MAILER $ENV) == smtp && \$(val MAIL_HOST $ENV) == mail.okjtech.co.ke && \$(val MAIL_PORT $ENV) == 587 ]]"
expect "from that mailbox" "[[ \$(val MAIL_USERNAME $ENV) == mkreativity@okjtech.co.ke && \$(val MAIL_FROM_ADDRESS $ENV) == mkreativity@okjtech.co.ke ]]"
expect "the password from stdin, in single quotes, without the Windows line end" "grep -qx \"MAIL_PASSWORD='pa\\\$\\\$ #word'\" $ENV"
expect "never shows the password in its messages" "! grep -q 'pa\\\$\\\$' $T/err"
DOTENV="$HERE/../../backend/vendor/autoload.php"
if [[ -f "$DOTENV" ]]; then
  READ="$(php -r 'require $argv[1]; echo Dotenv\Dotenv::parse(file_get_contents($argv[2]))["MAIL_PASSWORD"];' "$DOTENV" "$ENV")"
  if [[ "$READ" == 'pa$$ #word' ]]; then pass "Laravel's .env reader gets the password back exactly"; else fail "Laravel's .env reader gets the password back exactly (got: $READ)"; fi
else
  fail "Laravel's .env reader gets the password back exactly (run composer install in backend/ first)"
fi
: > "$ST/calls"; run
expect "a later run without mail options keeps it" "[[ \$(val MAIL_HOST $ENV) == mail.okjtech.co.ke ]] && grep -qx \"MAIL_PASSWORD='pa\\\$\\\$ #word'\" $ENV"
printf '' | bash "$SCRIPT" --smtp-host mail.okjtech.co.ke --smtp-user mkreativity@okjtech.co.ke > "$T/out" 2> "$T/err"; code=$?
expect "the same mailbox with no password keeps the one it has" "[[ $code == 0 ]] && grep -qx \"MAIL_PASSWORD='pa\\\$\\\$ #word'\" $ENV"
setup
printf '' | bash "$SCRIPT" --smtp-host mail.okjtech.co.ke --smtp-user mkreativity@okjtech.co.ke > "$T/out" 2> "$T/err"; code=$?
expect "a new mailbox with no password stops the run" "[[ $code != 0 ]]"
setup
printf "it's\n" | bash "$SCRIPT" --smtp-host mail.okjtech.co.ke --smtp-user mkreativity@okjtech.co.ke > "$T/out" 2> "$T/err"; code=$?
expect "a password with a single quote stops the run" "[[ $code != 0 ]] && grep -q 'single quote' $T/err"
setup; touch "$ST/maildomain"
run --mail-domain okjtech.co.ke --mail-user x --smtp-host mail.okjtech.co.ke --smtp-user x@okjtech.co.ke; code=$?
expect "--mail-domain and --smtp-host together stop the run" "[[ $code != 0 ]]"

echo "Refuses what it mustn't do:"
setup; touch "$ST/maildomain" "$ST/mailbox"
run --mail-domain okjtech.co.ke --mail-user kevin; code=$?
expect "an existing mailbox it has no password for stops the run" "[[ $code != 0 ]] && grep -q 'never changes an existing mailbox' $T/err"
setup; run --dns-zone example.org; code=$?
expect "a domain outside the zone stops the run" "[[ $code != 0 ]]"
setup; run --domain 'bad domain'; code=$?
expect "a bad domain stops the run" "[[ $code != 0 ]]"
setup; touch "$ST/web" "$ST/db"; mkdir -p "$T/home/dev/web/mkreativity.okjtech.co.ke/public_html"; run; code=$?
expect "a database whose password isn't known gets a new one" "[[ $code == 0 ]] && grep -q v-change-database-password $ST/calls"

echo
[[ $FAILS == 0 ]] && { echo "All passed."; exit 0; } || { echo "$FAILS failed."; exit 1; }
