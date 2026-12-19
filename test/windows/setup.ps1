# Makes a fresh Windows ready for the tests in this folder: Claude Code (native or npm), and nothing in the way of the pictures.
param([string]$claude = 'native')
$ErrorActionPreference = 'Continue'; $ProgressPreference = 'SilentlyContinue'
$env:PSModulePath = [Environment]::GetEnvironmentVariable('PSModulePath', 'Machine')
if ($claude -eq 'npm') { npm.cmd install -g @anthropic-ai/claude-code; claude.cmd --version }
else {
  Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
  $own = "$env:USERPROFILE\.local\bin"; $path = [Environment]::GetEnvironmentVariable('PATH', 'User'); if ($path -notlike "*$own*") { [Environment]::SetEnvironmentVariable('PATH', "$own;$path", 'User') }
  & "$own\claude.exe" --version
}
# the welcome of Windows, that of Edge and that of Chrome
Get-Process WWAHost, UserOOBEBroker, CloudExperienceHostBroker -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
$edge = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'; [void](New-Item $edge -Force); Set-ItemProperty $edge HideFirstRunExperience 1 -Type DWord
$chrome = 'HKLM:\SOFTWARE\Policies\Google\Chrome'; [void](New-Item $chrome -Force); Set-ItemProperty $chrome BrowserSignin 0 -Type DWord
[void](New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\Google\Chrome\User Data"); [void](New-Item -ItemType File -Force "$env:LOCALAPPDATA\Google\Chrome\User Data\First Run")
exit 0
