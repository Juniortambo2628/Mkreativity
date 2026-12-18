# Tests for deploy/setup-staging.ps1 with stand-ins for ssh, scp, gh and
# OKJT's set-vps-secrets.ps1 (Linux or macOS, PowerShell 7):
#   pwsh deploy/tests/setup-staging.tests.ps1
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot '..' | Resolve-Path
$fails = 0
function Expect([string]$Name, [bool]$Ok) {
  if ($Ok) { Write-Host "  ok    $Name" } else { Write-Host "  FAIL  $Name"; $script:fails++ }
}

function New-Fake([string]$Ssl = 'off', [int]$ServerExit = 0) {
  $t = Join-Path ([IO.Path]::GetTempPath()) ("mkr-" + [guid]::NewGuid())
  $bin = Join-Path $t 'bin'; $okjt = Join-Path $t 'OKJT'; $home_ = Join-Path $t 'home'
  New-Item -ItemType Directory -Force $bin, (Join-Path $okjt 'deploy-kit/local'), (Join-Path $home_ '.vps') | Out-Null
  'vps.env', 'deploy_key', 'known_hosts' | ForEach-Object { Set-Content (Join-Path $home_ ".vps/$_") 'x' }
  $log = Join-Path $t 'calls'
  $stub = @{
    'ssh' = @"
#!/usr/bin/env bash
echo "ssh `$*" >> '$log'
case "`$*" in
  *'id -u'*) echo 0 ;;
  *mkreativity-bootstrap.sh\ --*)
    case "`$*" in *--smtp-host*) IFS= read -r pw; printf '%s' "`$pw" > '$t/stdin' ;; esac
    echo 'server: working' >&2
    [ $ServerExit -ne 0 ] && exit $ServerExit
    printf '# Written by deploy/bootstrap-vps.sh; ssl=$Ssl\nAPP_NAME=Mkreativity\nAPP_KEY=base64:abc=\nAPP_URL=http://mkreativity.okjtech.co.ke\nOKJT_ADMIN_EMAIL=admin@example.test\nOKJT_ADMIN_PASSWORD=pw123\n' ;;
esac
"@
    'scp' = "#!/usr/bin/env bash`necho ""scp `$*"" >> '$log'`ncp ""`$2"" '$t/copied.sh'"
    'gh'  = "#!/usr/bin/env bash`necho ""gh `$*"" >> '$log'`nexit 0"
  }
  foreach ($k in $stub.Keys) { $p = Join-Path $bin $k; [IO.File]::WriteAllText($p, ($stub[$k] -replace "`r", '')); chmod +x $p }
  Set-Content (Join-Path $okjt 'deploy-kit/local/set-vps-secrets.ps1') "param([string[]]`$Repos) Add-Content '$log' ""set-vps-secrets `$Repos"""
  # The scripts as a Windows checkout without .gitattributes would have them: CRLF.
  $deploy = Join-Path $t 'deploy'; New-Item -ItemType Directory $deploy | Out-Null
  Copy-Item (Join-Path $source 'setup-staging.ps1') $deploy
  $sh = [IO.File]::ReadAllText((Join-Path $source 'bootstrap-vps.sh')) -replace "`r", ''
  [IO.File]::WriteAllText((Join-Path $deploy 'bootstrap-vps.sh'), ($sh -replace "`n", "`r`n"))
  @{ Dir = $t; Bin = $bin; Okjt = $okjt; Home = $home_; Log = $log; Script = (Join-Path $deploy 'setup-staging.ps1') }
}

function Invoke-Setup($f, [string[]]$Arguments, [string]$Stdin) {
  $env:PATH = "$($f.Bin)$([IO.Path]::PathSeparator)$env:PATH0"
  $env:HOME = $f.Home
  $out = if ($PSBoundParameters.ContainsKey('Stdin')) { $Stdin | & pwsh -NoProfile -File $f.Script @Arguments 2>&1 | Out-String }
         else { & pwsh -NoProfile -File $f.Script @Arguments 2>&1 | Out-String }
  @{ Code = $LASTEXITCODE; Out = $out; Calls = (Get-Content $f.Log -ErrorAction SilentlyContinue) -join "`n" }
}
$env:PATH0 = $env:PATH; $realHome = $env:HOME

Write-Host 'First run:'
$f = New-Fake
$r = Invoke-Setup $f @('-OkjtDir', $f.Okjt, '-AdminEmail', 'admin@example.test')
Expect 'exits 0' ($r.Code -eq 0)
Expect 'checks root over ssh' ($r.Calls -match "ssh -o BatchMode=yes vps1 id -u")
Expect 'copies the setup script to the server' ($r.Calls -match 'scp -q .* vps1:/root/mkreativity-bootstrap.sh')
Expect 'a CRLF checkout reaches the server with Unix line endings' (-not ([IO.File]::ReadAllText("$($f.Dir)/copied.sh").Contains("`r")))
Expect 'runs it with the domain, app and admin email' ($r.Calls -match 'bash /root/mkreativity-bootstrap.sh --domain mkreativity.okjtech.co.ke --app mkreativity --admin-email admin@example.test')
Expect 'removes it from the server afterwards' ($r.Calls -match 'rm -f /root/mkreativity-bootstrap.sh')
Expect 'sets PROD_ENV from the server .env' ($r.Calls -match 'gh secret set PROD_ENV -R Juniortambo2628/Mkreativity --body # Written')
Expect 'runs set-vps-secrets for the repo' ($r.Calls -match 'set-vps-secrets Juniortambo2628/Mkreativity')
Expect 'starts no deploy' (-not ($r.Calls -match 'gh workflow run'))
Expect 'shows the server messages' ($r.Out -match 'server: working')
Expect 'shows the first admin' ($r.Out -match 'admin@example.test\s+password pw123')
Expect 'says HTTPS waits for DNS' ($r.Out -match 'setup-staging.ps1 -SslOnly')

Write-Host 'With the DNS zone and a mailbox:'
$f = New-Fake
$r = Invoke-Setup $f @('-OkjtDir', $f.Okjt, '-AdminEmail', 'admin@example.test', '-DnsZone', 'okjtech.co.ke', '-MailDomain', 'okjtech.co.ke')
Expect 'passes them on' ($r.Calls -match '--dns-zone okjtech.co.ke --mail-domain okjtech.co.ke --mail-user mkreativity')

Write-Host 'A mailbox kept on cPanel:'
$f = New-Fake
$r = Invoke-Setup $f @('-OkjtDir', $f.Okjt, '-AdminEmail', 'admin@example.test', '-SmtpHost', 'mail.okjtech.co.ke') -Stdin 'pa$$ #word'
Expect 'exits 0' ($r.Code -eq 0)
Expect 'passes the server, the mailbox and the port' ($r.Calls -match '--smtp-host mail.okjtech.co.ke --smtp-user mkreativity@okjtech.co.ke --smtp-port 587')
Expect 'sends the password on ssh input' ((Get-Content -Raw "$($f.Dir)/stdin") -eq 'pa$$ #word')
Expect 'never puts the password in a command line' (-not $r.Calls.Contains('pa$$'))
$f = New-Fake
$r = Invoke-Setup $f @('-OkjtDir', $f.Okjt, '-AdminEmail', 'admin@example.test', '-SmtpHost', 'mail.okjtech.co.ke') -Stdin "it's"
Expect "a password with a ' stops it before the server is touched" ($r.Code -ne 0 -and -not ($r.Calls -match 'bootstrap'))
$f = New-Fake
$r = Invoke-Setup $f @('-OkjtDir', $f.Okjt, '-AdminEmail', 'admin@example.test', '-SmtpHost', 'mail.okjtech.co.ke', '-MailDomain', 'okjtech.co.ke') -Stdin 'x'
Expect '-SmtpHost with -MailDomain stops it' ($r.Code -ne 0 -and -not ($r.Calls -match 'bootstrap'))

Write-Host '-SslOnly, once DNS works:'
$f = New-Fake -Ssl on
$r = Invoke-Setup $f @('-SslOnly')
Expect 'exits 0' ($r.Code -eq 0)
Expect 'asks for no admin email and keeps the one on the server' (-not ($r.Calls -match '--admin-email'))
Expect 'updates PROD_ENV' ($r.Calls -match 'gh secret set PROD_ENV')
Expect 'skips the VPS secrets' (-not ($r.Calls -match 'set-vps-secrets'))
Expect 'deploys main' ($r.Calls -match 'gh workflow run deploy.yml -R Juniortambo2628/Mkreativity --ref main')
Expect 'reports HTTPS on' ($r.Out -match 'HTTPS on')

Write-Host 'Stops safely:'
$f = New-Fake -ServerExit 1
$r = Invoke-Setup $f @('-OkjtDir', $f.Okjt, '-AdminEmail', 'admin@example.test')
Expect 'a failed server setup stops the run' ($r.Code -ne 0)
Expect '...before anything reaches GitHub' (-not ($r.Calls -match 'gh secret set') -and -not ($r.Calls -match 'set-vps-secrets'))
$f = New-Fake
$r = Invoke-Setup $f @('-OkjtDir', (Join-Path $f.Dir 'nowhere'), '-AdminEmail', 'admin@example.test')
Expect 'no OKJT clone stops it before the server is touched' ($r.Code -ne 0 -and -not ($r.Calls -match 'bootstrap'))
$f = New-Fake
$r = Invoke-Setup $f @('-OkjtDir', $f.Okjt, '-AdminEmail', 'a@b.c; rm -rf /')
Expect 'an unsafe value stops it before ssh' ($r.Code -ne 0 -and -not $r.Calls)

$env:PATH = $env:PATH0; $env:HOME = $realHome
Write-Host ''
if ($fails) { Write-Host "$fails failed."; exit 1 } else { Write-Host 'All passed.' }
