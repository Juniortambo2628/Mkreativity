<#
.SYNOPSIS
  Sets up Mkreativity's staging site on the Hestia VPS and its GitHub secrets,
  in one go. Safe to re-run: what is already there is kept.

.DESCRIPTION
  Run it from PowerShell on your PC, in this repository, on any branch that has
  this file:

    .\deploy\setup-staging.ps1 -OkjtDir $HOME\OKJT

  It:
    1. checks gh is signed in and `ssh vps1` reaches the server as root;
    2. copies deploy/bootstrap-vps.sh to the server (with Unix line endings)
       and runs it as root: the Hestia web domain, the database, deploy-kit's
       new-site.sh, Let's Encrypt once DNS points at the server, and the
       app's .env (kept on the server in private/mkreativity/shared/.env);
    3. stores that .env as the PROD_ENV secret of the GitHub repository;
    4. runs OKJT's deploy-kit/local/set-vps-secrets.ps1 for the five VPS_*
       secrets (it reads $HOME\.vps\vps.env, deploy_key and known_hosts).

  Once DNS for the domain points at the server, run it again with -SslOnly:
  it turns HTTPS on, switches the app to APP_ENV=production, updates
  PROD_ENV and starts a deploy of main.

.PARAMETER OkjtDir
  Your OKJT clone (for set-vps-secrets.ps1). Found by itself at $HOME\OKJT or
  next to this repository.
.PARAMETER SslOnly
  Later runs: skip the VPS_* secrets and deploy main afterwards.
.PARAMETER AdminEmail
  The first admin account's email. Asked for on the first run if not given.
.PARAMETER DnsZone
  If the domain's DNS zone is in Hestia (e.g. okjtech.co.ke), add its A record there too.
.PARAMETER SmtpHost
  The mail server of a mailbox kept elsewhere, e.g. cPanel's mail.okjtech.co.ke.
  Create the mailbox there first; the script asks for its password (typed
  hidden, sent to the server over ssh's input, never in a command line).
.PARAMETER SmtpUser
  That mailbox's address (default mkreativity@okjtech.co.ke).
.PARAMETER MailDomain
  Instead of -SmtpHost: a mail domain in Hestia (e.g. okjtech.co.ke). Creates
  the mailbox <MailUser>@<MailDomain> on the VPS and sends from it.

  With neither, the mail settings from an earlier run are kept, or emails are
  only written to the app's log.
#>
[CmdletBinding()]
param(
  [string]$OkjtDir,
  [switch]$SslOnly,
  [string]$AdminEmail,
  [string]$DnsZone,
  [string]$SmtpHost,
  [string]$SmtpUser = 'mkreativity@okjtech.co.ke',
  [int]$SmtpPort = 587,
  [string]$MailDomain,
  [string]$MailUser = 'mkreativity',
  [string]$Domain = 'mkreativity.okjtech.co.ke',
  [string]$App = 'mkreativity',
  [string]$Repo = 'Juniortambo2628/Mkreativity',
  [string]$SshHost = 'vps1',
  [switch]$SkipVpsSecrets
)

# Native commands (ssh, gh) are checked by their exit codes; 'Stop' would turn
# their stderr into errors on Windows PowerShell 5.1.
$ErrorActionPreference = 'Continue'
# What is piped to ssh (the mailbox password) goes as UTF-8, not 5.1's ASCII.
$OutputEncoding = New-Object System.Text.UTF8Encoding $false

function Step([string]$Text) { Write-Host "`n== $Text" -ForegroundColor Cyan }
function Fail([string]$Text) { Write-Host "!!! $Text" -ForegroundColor Red; exit 1 }

$safe = '^[A-Za-z0-9.@_+-]+$'
foreach ($pair in @(@('Domain', $Domain), @('App', $App), @('Repo', ($Repo -replace '/', '')), @('SshHost', $SshHost),
                    @('AdminEmail', $AdminEmail), @('DnsZone', $DnsZone), @('MailDomain', $MailDomain), @('MailUser', $MailUser),
                    @('SmtpHost', $SmtpHost), @('SmtpUser', $SmtpUser))) {
  if ($pair[1] -and ($pair[1] -notmatch $safe)) { Fail "-$($pair[0]) '$($pair[1])' has characters this script doesn't accept." }
}

$bootstrap = Join-Path $PSScriptRoot 'bootstrap-vps.sh'
if (-not (Test-Path $bootstrap)) { Fail "deploy\bootstrap-vps.sh not found next to this script." }

Step 'Checking your tools'
foreach ($cmd in 'ssh', 'scp', 'gh') {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    if ($cmd -eq 'gh') { Fail 'GitHub CLI not found: winget install GitHub.cli, then gh auth login' }
    Fail "$cmd not found: Settings > System > Optional features > OpenSSH Client"
  }
}
& gh auth status 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { Fail 'GitHub CLI is not signed in: gh auth login' }
Write-Host 'gh is signed in'

$uid = (& ssh -o BatchMode=yes $SshHost 'id -u' | Select-Object -First 1)
if ($LASTEXITCODE -ne 0) { Fail "ssh $SshHost failed. Check that 'ssh $SshHost' signs you in to the server." }
if ("$uid".Trim() -ne '0') { Fail "ssh $SshHost signs in as a user other than root; this setup needs root." }
Write-Host "ssh $SshHost reaches the server as root"

$setVps = $null
if (-not $SslOnly -and -not $SkipVpsSecrets) {
  $candidates = @($OkjtDir, (Join-Path $HOME 'OKJT'), (Join-Path (Split-Path (Split-Path $PSScriptRoot)) 'OKJT')) | Where-Object { $_ }
  foreach ($dir in $candidates) {
    $p = Join-Path $dir 'deploy-kit\local\set-vps-secrets.ps1'
    if (Test-Path $p) { $setVps = $p; break }
  }
  if (-not $setVps) { Fail "OKJT clone not found. Clone it (git clone https://github.com/Juniortambo2628/OKJT.git) and pass -OkjtDir <its folder>." }
  foreach ($f in 'vps.env', 'deploy_key', 'known_hosts') {
    if (-not (Test-Path (Join-Path $HOME ".vps\$f"))) { Fail "Missing $HOME\.vps\$f (see the top of $setVps)." }
  }
  Write-Host "OKJT's set-vps-secrets.ps1: $setVps"
}

if ($SmtpHost -and $MailDomain) { Fail 'Use -SmtpHost (a mailbox kept elsewhere) or -MailDomain (a Hestia mailbox), not both.' }

$smtpPassword = $null
if ($SmtpHost) {
  if ([Console]::IsInputRedirected) {
    $smtpPassword = [Console]::In.ReadLine()
  } else {
    $secure = Read-Host "Password of $SmtpUser (the one you set in cPanel; Enter alone keeps the saved one)" -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $smtpPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
  }
  if ($smtpPassword -and $smtpPassword.Contains("'")) { Fail "The password contains a ' (single quote), which the .env can't hold. Choose another one in cPanel." }
}

if (-not $SslOnly -and -not $AdminEmail) {
  $AdminEmail = (Read-Host 'Email for the first admin account').Trim()
  if ($AdminEmail -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$' -or $AdminEmail -notmatch $safe) { Fail 'That does not look like an email address.' }
}

Step "Setting up $Domain on the server (as root)"
# Unix line endings and no BOM, whatever git did on checkout.
$tmp = Join-Path ([IO.Path]::GetTempPath()) 'mkreativity-bootstrap.sh'
[IO.File]::WriteAllText($tmp, ([IO.File]::ReadAllText($bootstrap) -replace "`r", ''))
& scp -q $tmp "${SshHost}:/root/mkreativity-bootstrap.sh"
$copied = $LASTEXITCODE
Remove-Item $tmp -ErrorAction SilentlyContinue
if ($copied -ne 0) { Fail "Could not copy the setup script to $SshHost." }

$remote = @('bash', '/root/mkreativity-bootstrap.sh', '--domain', $Domain, '--app', $App)
if ($AdminEmail) { $remote += @('--admin-email', $AdminEmail) }
if ($DnsZone)    { $remote += @('--dns-zone', $DnsZone) }
if ($MailDomain) { $remote += @('--mail-domain', $MailDomain, '--mail-user', $MailUser) }
if ($SmtpHost)   { $remote += @('--smtp-host', $SmtpHost, '--smtp-user', $SmtpUser, '--smtp-port', $SmtpPort) }
# The server's messages show here as they happen; only the .env is captured.
# The mailbox password goes on ssh's input, so it is in no command line.
if ($SmtpHost) { $lines = @("$smtpPassword" | & ssh $SshHost ($remote -join ' ')) }
else           { $lines = @(& ssh $SshHost ($remote -join ' ')) }
$smtpPassword = $null
$code = $LASTEXITCODE
& ssh $SshHost 'rm -f /root/mkreativity-bootstrap.sh' | Out-Null
if ($code -ne 0) { Fail 'The server setup stopped (its message is above). Nothing was stored on GitHub.' }
if (-not ($lines | Where-Object { $_ -like 'APP_KEY=base64:*' })) { Fail 'The server setup did not return an .env. Nothing was stored on GitHub.' }
$ssl = if ($lines[0] -match 'ssl=on') { 'on' } else { 'off' }
function EnvValue([string]$Name) { (($lines | Where-Object { $_ -like "$Name=*" } | Select-Object -Last 1) -replace "^$Name=", '') }

Step "Storing the .env as PROD_ENV on $Repo"
& gh secret set PROD_ENV -R $Repo --body (($lines -join "`n") + "`n")
if ($LASTEXITCODE -ne 0) { Fail 'gh could not set PROD_ENV. Do you have admin rights on the repository?' }

if ($setVps) {
  Step "Copying the shared VPS_* secrets to $Repo"
  & $setVps -Repos $Repo
  if (-not $?) { Fail 'set-vps-secrets.ps1 failed (message above).' }
}

if ($SslOnly) {
  Step 'Deploying main with the new settings'
  & gh workflow run deploy.yml -R $Repo --ref main
  if ($LASTEXITCODE -ne 0) { Write-Host "Could not start the deploy; run it from GitHub: Actions > Test and deploy > Run workflow (main)." -ForegroundColor Yellow }
  else { Write-Host "Started. Follow it with: gh run watch -R $Repo" }
}

Step 'Done'
$url = EnvValue 'APP_URL'
Write-Host "Site:        $url (HTTPS $ssl)"
Write-Host "First admin: $(EnvValue 'OKJT_ADMIN_EMAIL')  password $(EnvValue 'OKJT_ADMIN_PASSWORD')"
Write-Host '             (created by the first deploy; change the password after you sign in)'
if ((EnvValue 'MAIL_MAILER') -eq 'smtp') { Write-Host "Emails:      sent from $(EnvValue 'MAIL_FROM_ADDRESS') through $(EnvValue 'MAIL_HOST')" }
else { Write-Host 'Emails:      only written to the app log (add -SmtpHost to send them)' }
if ($ssl -eq 'off') {
  Write-Host ''
  Write-Host "HTTPS is off: $Domain doesn't point at the server yet." -ForegroundColor Yellow
  Write-Host "Once 'nslookup $Domain' shows the server's address, run: .\deploy\setup-staging.ps1 -SslOnly" -ForegroundColor Yellow
}
if (-not $SslOnly) {
  Write-Host ''
  Write-Host 'Next: merge the pull request into main. The deploy must end with "Verification passed".'
}
