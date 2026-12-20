# Ubuntu in WSL for wsl.test.mjs, as somebody has it who works there: a user, Node, Claude Code and a project. On a machine that is thrown away.
$ErrorActionPreference = 'Continue'; $ProgressPreference = 'SilentlyContinue'; $env:WSL_UTF8 = '1'
$env:PSModulePath = [Environment]::GetEnvironmentVariable('PSModulePath', 'Machine')
if ((wsl --list --quiet 2>&1 | Out-String) -notmatch 'Ubuntu') { wsl --install -d Ubuntu --no-launch }
$dir = Split-Path $PSCommandPath; $here = '/mnt/' + $dir.Substring(0, 1).ToLower() + ($dir.Substring(2) -replace '\\', '/') # as Linux sees this folder
wsl -d Ubuntu -u root -e bash "$here/wsl.sh" user
# the welcome that asks for a user name would stand in the first tab
$lx = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss' | ? { $_.GetValue('DistributionName') -eq 'Ubuntu' }
Set-ItemProperty $lx.PSPath RunOOBE 0 -Type DWord; wsl --shutdown; Start-Sleep 3
wsl -d Ubuntu -e bash "$here/wsl.sh" "$here"; exit $LASTEXITCODE
