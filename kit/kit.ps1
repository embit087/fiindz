$ErrorActionPreference = 'Continue'; $ProgressPreference = 'SilentlyContinue'
$env:PSModulePath = [Environment]::GetEnvironmentVariable('PSModulePath', 'Machine')
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false; $OutputEncoding = [Console]::OutputEncoding
$env:PATH = "$env:USERPROFILE\.local\bin;$env:PATH"
foreach ($v in 'ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL', 'DISABLE_AUTOUPDATER', 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC') { Set-Item "env:$v" ([Environment]::GetEnvironmentVariable($v, 'User')) }
$claude = "$env:USERPROFILE\.local\bin\claude.exe"; $made = 'C:\made up\'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace Win -Name Api -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
'@
function Say($t) { Write-Host "`n=== $t" }
function Shot($name) {
  $b = [System.Windows.Forms.SystemInformation]::VirtualScreen; $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height; $g = [System.Drawing.Graphics]::FromImage($bmp)
  try { $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size); $bmp.Save("$env:OUT\$name.png") } catch { Write-Host "no screenshot: $_" }
}
function Front { $s = New-Object Text.StringBuilder 300; [void][Win.Api]::GetWindowText([Win.Api]::GetForegroundWindow(), $s, 300); $s.ToString() }
function HideRunner { Get-Process | ? { $_.MainWindowTitle -match 'hosted-compute|HostedCompute|wsl\.exe$' } | % { [void][Win.Api]::ShowWindow($_.MainWindowHandle, 6) } }
function Api { if (-not (Get-NetTCPConnection -LocalPort 4599 -State Listen -ErrorAction SilentlyContinue)) { Start-Process node -ArgumentList 'C:\mock\mock-api.mjs', '4599', 'C:\mock\api.log' -WindowStyle Hidden; Start-Sleep 1 } }
function CloseAll { Get-Process claude -ErrorAction SilentlyContinue | Stop-Process -Force; Get-Process OpenConsole -ErrorAction SilentlyContinue | ? { $_.Id -ne $script:keep } | % { } }
# keys for the window in front: K '{DOWN}' '{ENTER}', T 'some text'
function K { foreach ($k in $args) { [System.Windows.Forms.SendKeys]::SendWait($k); Start-Sleep -Milliseconds 250 } }
function T($text) { [System.Windows.Forms.SendKeys]::SendWait(($text -replace '([+^%~(){}\[\]])', '{$1}')); Start-Sleep -Milliseconds 300 }
# a command in a window of its own, as a person would type it
function Window($dir, $cmd) { wt -w new new-tab -d $dir powershell -NoLogo -NoExit; Start-Sleep 4; T $cmd; K '{ENTER}' }
function Want($what, $ok) { if ($ok) { Write-Host "PASS  $what" } else { Write-Host "FAIL  $what"; $script:failed++ } }
function Until($seconds, $test) { $end = (Get-Date).AddSeconds($seconds); do { if (& $test) { return $true }; Start-Sleep -Milliseconds 200 } while ((Get-Date) -lt $end); $false }
function Plain($t) { $t -replace '^[^\p{L}\p{N}]+', '' }
function Tabs { $x = fiindz tty --json | ConvertFrom-Json; foreach ($t in $x) { $t } }
function Helper { $exe = (Get-ChildItem "$env:USERPROFILE\.cache\fiindz\windows\*\fiindz.exe" | Select -First 1).FullName; $o = cmd /c "`"$exe`" $($args -join ' ')"; $o }
function CloseTabs($match) { $ids = @(Tabs | ? { $_.title -match $match } | % { $_.tty -replace 'pane', '' }); if ($ids.Count) { [void](Helper close @ids) } }
function OpenSeven {
  wt -w made-up new-tab -d "${made}shop" $claude "Please fix the checkout bug"; Start-Sleep 5
  wt -w made-up new-tab -d "${made}billing" cmd /k $claude "Export the invoice list"; Start-Sleep 3
  wt -w made-up new-tab -d "${made}twins" powershell -NoLogo -NoExit -Command claude; Start-Sleep 2
  wt -w made-up new-tab -d "${made}twins" powershell -NoLogo -NoExit -Command claude; Start-Sleep 2
  wt -w made-up new-tab -d "${made}shop" cmd; Start-Sleep 2
  wt -w made-up new-tab --title 'My own name' --suppressApplicationTitle -d "${made}Müller café" $claude "Is the menu of the café 北 ok"; Start-Sleep 3
  wt -w second new-tab -d "${made}Müller café" $claude "Write the roadmap"; Start-Sleep 7
}
