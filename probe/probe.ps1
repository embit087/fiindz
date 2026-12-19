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
wsl --status 2>&1 | Out-String
Say 'get windows terminal'
$wt = (Get-Command wt -ErrorAction SilentlyContinue).Source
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
$env:ANTHROPIC_API_KEY = 'sk-ant-api03-made-up-key-for-tests-only-0000000000000000000000'; $env:ANTHROPIC_BASE_URL = 'http://127.0.0.1:4599'; $env:DISABLE_AUTOUPDATER = '1'; $env:CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1'
Start-Process node -ArgumentList 'mock-api.mjs', '4599', "$out\api.log" -WindowStyle Hidden
Start-Sleep 2
Say 'open tabs'
& $wt -w made-up new-tab -d "${p}shop" claude "Please fix the checkout bug"; Start-Sleep 6
& $wt -w made-up new-tab -d "${p}billing" cmd /k claude "Export the invoice list"; Start-Sleep 3
& $wt -w made-up new-tab -d "${p}twins" powershell -NoExit -Command claude; Start-Sleep 3
& $wt -w made-up new-tab -d "${p}twins" powershell -NoExit -Command claude; Start-Sleep 3
& $wt -w made-up new-tab -d "${p}shop" cmd; Start-Sleep 2
& $wt -w made-up new-tab --title "My own name" --suppressApplicationTitle -d "${p}Müller café" claude "The café menu"; Start-Sleep 2
& $wt -w second new-tab -d "${p}Müller café" claude "Say the roadmap and stay busy"
Start-Sleep 25
Shot '1-open'
Get-Process | ? { $_.ProcessName -match 'claude|WindowsTerminal|OpenConsole|^cmd$' } | Format-Table Id, ProcessName, Path -AutoSize | Out-String -Width 200
Say 'session files'
Get-ChildItem "$claudeHome\.claude\sessions\*.json" | % { Get-Content $_ -Raw -Encoding UTF8 }
Get-ChildItem "$claudeHome\.claude\projects" | % Name
Say 'list'
$env:PROBE = "$out\probe.exe"
& node -e "const r=require('child_process').spawnSync(process.env.PROBE,['mark'],{encoding:'utf8'});console.log(r.stdout,r.stderr,r.status,r.error||'')"
Shot '2-after-mark'
Say 'focus'
foreach ($t in "`u{2733} Fix checkout bug", 'My own name') {
  $env:T = $t; & node -e "const r=require('child_process').spawnSync(process.env.PROBE,['focus',process.env.T],{encoding:'utf8'});console.log(process.env.T,r.stdout,r.stderr,r.status)"
  Start-Sleep 1; Shot "3-focus-$($t -replace '[^A-Za-z]','')"
}
Say 'api log'; Get-Content "$out\api.log" | Group-Object | % { "$($_.Count) $($_.Name)" }
exit 0
