# Makes a fresh Windows ready for the tests in this folder: Claude Code (native or npm), the keyboard of a language if one is
# named (zh-TW has Bopomofo), and nothing in the way of the pictures.
param([string]$claude = 'native', [string]$language)
$ErrorActionPreference = 'Continue'; $ProgressPreference = 'SilentlyContinue'
$env:PSModulePath = [Environment]::GetEnvironmentVariable('PSModulePath', 'Machine')
if ($claude -eq 'npm') { npm.cmd install -g @anthropic-ai/claude-code; claude.cmd --version }
else {
  Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression
  $own = "$env:USERPROFILE\.local\bin"; $path = [Environment]::GetEnvironmentVariable('PATH', 'User'); if ($path -notlike "*$own*") { [Environment]::SetEnvironmentVariable('PATH', "$own;$path", 'User') }
  & "$own\claude.exe" --version
}
if ($language) {
  $part = "Language.Basic~~~$language~0.0.1.0"; Wait-Job (Start-Job { Add-WindowsCapability -Online -Name $using:part }) -Timeout 900 | Receive-Job | Out-Null
  $state = (Get-WindowsCapability -Online -Name $part).State; "keyboard for ${language}: $state"; if ("$state" -eq 'Installed' -and $env:GITHUB_ENV) { "KEYBOARD=$language" | Out-File $env:GITHUB_ENV -Append -Encoding utf8 }
}
# the welcome of Windows, that of Edge and that of Chrome
Get-Process WWAHost, UserOOBEBroker, CloudExperienceHostBroker -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
$edge = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'; [void](New-Item $edge -Force); Set-ItemProperty $edge HideFirstRunExperience 1 -Type DWord
$chrome = 'HKLM:\SOFTWARE\Policies\Google\Chrome'; [void](New-Item $chrome -Force); Set-ItemProperty $chrome BrowserSignin 0 -Type DWord
[void](New-Item -ItemType Directory -Force "$env:LOCALAPPDATA\Google\Chrome\User Data"); [void](New-Item -ItemType File -Force "$env:LOCALAPPDATA\Google\Chrome\User Data\First Run")
# The agent of GitHub calls wsl.exe about once a minute. Where WSL is missing, Windows then opens a window that offers to
# install it, and that has the keyboard. Here something that ends at once runs in its place.
if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') {
  $k = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\wsl.exe'; [void](New-Item $k -Force); Set-ItemProperty $k Debugger "$env:SystemRoot\System32\systray.exe"
  Get-Process wsl -ErrorAction SilentlyContinue | Stop-Process -Force
}
exit 0
