$ErrorActionPreference = 'Continue'
$out = "$PWD\out"; New-Item -ItemType Directory -Force $out | Out-Null
function Say($t) { Write-Host "`n=== $t" }
function Shot($name) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try { $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size); $bmp.Save("$out\$name.png") } catch { Write-Host "no screenshot: $_" }
}
Say 'system'
[Environment]::OSVersion.VersionString; (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').ProductName + ' ' + (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').DisplayVersion
"arch $env:PROCESSOR_ARCHITECTURE  user interactive $([Environment]::UserInteractive)  session $((Get-Process -Id $PID).SessionId)  elevated $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrators'))"
"ps $($PSVersionTable.PSVersion)"
Get-ChildItem C:\Windows\Microsoft.NET\Framework*\v4.0.30319\csc.exe | % FullName
Say 'windows terminal there?'
Get-Command wt -ErrorAction SilentlyContinue | Format-List Source, Version
Get-AppxPackage *WindowsTerminal* | Format-List Name, Version, InstallLocation
Say 'webview2, edge'
Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\ClientState\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' -ErrorAction SilentlyContinue | Format-List EBWebView, pv
Say 'get windows terminal'
$wt = (Get-Command wt -ErrorAction SilentlyContinue).Source
if (-not $wt) { $pk = Get-AppxPackage *WindowsTerminal*; Add-AppxPackage -DisableDevelopmentMode -Register "$($pk.InstallLocation)\AppxManifest.xml"; Start-Sleep 3; $wt = "$env:LOCALAPPDATA\Microsoft\WindowsApps\wt.exe"; "alias there: $(Test-Path $wt)"; if (-not (Test-Path $wt)) { $wt = $null } }
if (-not $wt) {
  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
  $v = '1.25.3521.0'
  Invoke-WebRequest "https://github.com/microsoft/terminal/releases/download/v$v/Microsoft.WindowsTerminal_${v}_$arch.zip" -OutFile wt.zip
  Expand-Archive wt.zip C:\wt -Force; $wt = (Get-ChildItem C:\wt -Recurse -Filter wt.exe)[0].FullName
}
"using $wt"
Say 'helper'
$fw = (Get-ChildItem C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe).DirectoryName
Measure-Command { & "$fw\csc.exe" /nologo /target:winexe /optimize /out:"$out\probe.exe" /lib:"$fw\WPF" /r:UIAutomationClient.dll /r:UIAutomationTypes.dll /r:WindowsBase.dll Probe.cs | Out-Host } | % TotalMilliseconds
Say 'claude code, native'
$p = 'C:\made up\'; $claudeHome = $env:USERPROFILE
node home.mjs $claudeHome "${p}shop" "${p}billing" "${p}Müller café" "${p}twins"
Invoke-WebRequest https://claude.ai/install.ps1 -OutFile install.ps1; powershell -ExecutionPolicy Bypass -File install.ps1 | Out-Host
$env:PATH = "$env:USERPROFILE\.local\bin;$env:PATH"
Get-Command claude -All -ErrorAction SilentlyContinue | % Source; claude --version
[Environment]::SetEnvironmentVariable('PATH', "$env:USERPROFILE\.local\bin;" + [Environment]::GetEnvironmentVariable('PATH', 'User'), 'User')
$env:ANTHROPIC_API_KEY = 'sk-ant-api03-made-up-key-for-tests-only-0000000000000000000000'; $env:ANTHROPIC_BASE_URL = 'http://127.0.0.1:4599'; $env:DISABLE_AUTOUPDATER = '1'; $env:CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1'
foreach ($n in 'ANTHROPIC_API_KEY','ANTHROPIC_BASE_URL','DISABLE_AUTOUPDATER','CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC') { [Environment]::SetEnvironmentVariable($n, [Environment]::GetEnvironmentVariable($n), 'User') }
Start-Process node -ArgumentList 'mock-api.mjs', '4599', "$out\api.log" -WindowStyle Hidden
Start-Sleep 2
Say 'in the way'
Get-Process | ? MainWindowHandle -ne 0 | Format-Table Id, ProcessName, MainWindowTitle -AutoSize | Out-String -Width 160
Get-Process WWAHost, UserOOBEBroker, CloudExperienceHostBroker -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 2; Shot '0-desktop'
Say 'fragment'
$frag = "$env:LOCALAPPDATA\Microsoft\Windows Terminal\Fragments\fiindz"; New-Item -ItemType Directory -Force $frag | Out-Null
Set-Content "$frag\fiindz.json" '{"actions":[{"command":{"action":"moveTab","window":"fiindz-a"},"name":"fiindz: move this tab to group a","id":"fiindz.moveA"}]}' -Encoding utf8
function Run { $env:ARGS_ = ConvertTo-Json @($args) -Compress; node -e "const r=require('child_process').spawnSync(process.env.PROBE,JSON.parse(process.env.ARGS_),{encoding:'utf8',timeout:60000});console.log(r.stdout,r.stderr,r.status)" }
$env:PROBE = "$out\probe.exe"
Say 'open tabs'
& $wt -w made-up new-tab -d "${p}shop" claude "Please fix the checkout bug"; Start-Sleep 6
& $wt -w made-up new-tab -d "${p}billing" cmd /k claude "Export the invoice list"; Start-Sleep 3
& $wt -w made-up new-tab --title "My own name" --suppressApplicationTitle -d "${p}Müller café" claude "The café menu"; Start-Sleep 3
& $wt -w made-up new-tab --title "My own name" --suppressApplicationTitle -d "${p}twins" claude; Start-Sleep 3
& $wt -w made-up new-tab -d "${p}shop" cmd; Start-Sleep 3
& $wt -w second new-tab -d "${p}twins" claude "Say the roadmap"
Start-Sleep 20
Shot '1-open'
Say 'bench'; Run bench
Say 'dump'; Run dump 'My own name'; Run dump 'cmd'
Say 'list'; Run list
$named = Get-CimInstance Win32_Process -Filter "Name='claude.exe'" | ? { $_.CommandLine -match 'menu' } | Select -First 1
Say "ring on $($named.ProcessId)"; Run ring "$($named.ProcessId)"
Say 'focus'; Run focus "`u{2733} Export invoices as PDF"; Shot '2-focus'
Say 'palette'; Run palette "`u{2733} Fix checkout bug" 'fiindz: move this tab to group a'; Shot '3-palette'
Run palette "`u{2733} Export invoices as PDF" 'fiindz: move this tab to group a'; Shot '4-palette'
Say 'close'; Run close "`u{2733} Draft the roadmap" dump; Shot '5-close'
Say 'wsl'
$env:WSL_UTF8 = '1'
wsl --version; wsl --status
$a = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'amd64' }
wsl --install -d Ubuntu --no-launch 2>&1 | Select -Last 5
wsl -l -v
wsl -d Ubuntu -u root -- uname -a
exit 0
