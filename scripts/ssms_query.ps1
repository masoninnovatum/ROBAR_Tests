param([Parameter(Mandatory=$true)][int]$ProcessId,[Parameter(Mandatory=$true)][string]$QueryFile,[Parameter(Mandatory=$true)][string]$Path,[int]$WaitSec=4,[switch]$Paged,[int]$LastRelevantColumn=-1,[string]$ExpectDb="")
# -LastRelevantColumn N (0-based index of the last result column worth showing; -1 = all): paging stops after the first page whose rightmost visible column is >= N, so trailing pages that only carry Id / rowguid / X_rowguid are not captured.
# -Paged: Path is a PREFIX (e.g. ...\1.6); after running, the results grid is paged to the right with the keyboard (F6 to the grid, Ctrl+Home, Right arrows) and every distinct screen is captured as <prefix>a.png, b, c ... (a single page = <prefix>.png).
# Runs ONE read-only SELECT in the already-open SSMS window (pid-scoped) and captures that window. Refuses anything that is not a plain select.
$q = (Get-Content -Raw $QueryFile).Trim()
if ($q -notmatch '^(?i)select\s' -or $q -match '(?i)\b(insert|update|delete|drop|alter|truncate|exec|execute|create|merge|into)\b') { throw "refusing non-select query: $q" }
# SSMS guard (2026-12-03): refuse unless the window title shows an open query editor (e.g. "SQLQuery4.sql - db01.ROBARVAL703 ..."). Without one, the keystrokes below land in Object Explorer and expand tree nodes (this triggered a "create database diagram objects?" prompt). Optional -ExpectDb checks the database name in the title.
$title = (Get-Process -Id $ProcessId).MainWindowTitle
if ($title -notmatch '\.sql\s+-') { throw "SSMS has no query editor open (window title: $title). Open a New Query window first." }
if ($ExpectDb -and $title -notmatch [regex]::Escape($ExpectDb)) { throw "SSMS query window is not connected to $ExpectDb (window title: $title)" }
Add-Type -AssemblyName System.Windows.Forms
Add-Type @"
using System; using System.Runtime.InteropServices;
public class Fg {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, int dx, int dy, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
$h = (Get-Process -Id $ProcessId).MainWindowHandle
# Windows refuses SetForegroundWindow while another app holds focus: Alt tap + attach to the foreground thread + TOPMOST toggle (same technique as bringWindowToForeground in tests/support/bartender.ts)
[Fg]::ShowWindow($h, 9) | Out-Null
$t1 = [Fg]::GetWindowThreadProcessId([Fg]::GetForegroundWindow(), [IntPtr]::Zero); $t2 = [Fg]::GetWindowThreadProcessId($h, [IntPtr]::Zero)
if ($t1 -ne $t2) { [Fg]::AttachThreadInput($t1, $t2, $true) | Out-Null }
[Fg]::SetWindowPos($h, [IntPtr](-1), 0, 0, 0, 0, 0x0003) | Out-Null; [Fg]::SetWindowPos($h, [IntPtr](-2), 0, 0, 0, 0, 0x0003) | Out-Null
[Fg]::BringWindowToTop($h) | Out-Null; [Fg]::SetForegroundWindow($h) | Out-Null
if ($t1 -ne $t2) { [Fg]::AttachThreadInput($t1, $t2, $false) | Out-Null }
Start-Sleep -Milliseconds 800
$fp = 0; [Fg]::GetWindowThreadProcessId([Fg]::GetForegroundWindow(), [ref]$fp) | Out-Null
if ($true) {
  # Real mouse input is always allowed to take the foreground: click a spot of the SSMS editor pane that is really SSMS (WindowFromPoint must resolve to this pid), never anything else.
  $r = New-Object Fg+RECT; [Fg]::GetWindowRect($h, [ref]$r) | Out-Null
  $done = $false
  foreach ($fx in 0.9, 0.8, 0.7, 0.95, 0.6, 0.5) { foreach ($fy in 0.25, 0.2, 0.3) {
    $x = [int]($r.Left + ($r.Right - $r.Left) * $fx); $y = [int]($r.Top + ($r.Bottom - $r.Top) * $fy)
    $pt = New-Object Fg+POINT; $pt.X = $x; $pt.Y = $y
    $root = [Fg]::GetAncestor([Fg]::WindowFromPoint($pt), 2); $pp = 0; [Fg]::GetWindowThreadProcessId($root, [ref]$pp) | Out-Null
    if ($pp -eq $ProcessId) { [Fg]::SetCursorPos($x, $y) | Out-Null; [Fg]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); [Fg]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero); $done = $true; break }
  }; if ($done) { break } }
  Start-Sleep -Milliseconds 700
  [System.Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep -Milliseconds 200
  $fp = 0; [Fg]::GetWindowThreadProcessId([Fg]::GetForegroundWindow(), [ref]$fp) | Out-Null
}
if ($fp -ne $ProcessId) { throw "SSMS (pid $ProcessId) is not the foreground window (foreground pid $fp); not sending keys" }
Set-Clipboard -Value $q
[System.Windows.Forms.SendKeys]::SendWait('^a'); Start-Sleep -Milliseconds 200
[System.Windows.Forms.SendKeys]::SendWait('^v'); Start-Sleep -Milliseconds 400
# 2026-12-03: after the paste the caret sits at the end of a long single-line query and the editor scrolls right (the "select * from ..." start was cut off in CM 1.6 / FD 6.7 shots): go back to the start
[System.Windows.Forms.SendKeys]::SendWait('^{HOME}'); Start-Sleep -Milliseconds 300
[System.Windows.Forms.SendKeys]::SendWait('{F5}'); Start-Sleep -Seconds $WaitSec
$ShotPs = "$PSScriptRoot\..\..\.claude\skills\formal-test-script-execution\scripts\shot-window.ps1"
if (-not $Paged) { & $ShotPs -ProcessId $ProcessId -Path $Path; return }
Add-Type -AssemblyName System.Drawing
# hash of the grid's column-header strip: changes when the grid scrolls horizontally, not when only the selected cell moves
function Strip-Hash {
  $r = New-Object Fg+RECT; [Fg]::GetWindowRect($h, [ref]$r) | Out-Null
  $W = $r.Right - $r.Left; $H = $r.Bottom - $r.Top
  $x0 = [int]($r.Left + $W * 0.36); $w2 = [int]($W * 0.6); $y0 = [int]($r.Top + $H * 0.592); $h2 = [Math]::Max(8, [int]($H * 0.012))
  $bmp = New-Object System.Drawing.Bitmap $w2, $h2; $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($x0, $y0, 0, 0, (New-Object System.Drawing.Size $w2, $h2)); $g.Dispose()
  $ms = New-Object System.IO.MemoryStream; $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Bmp); $bmp.Dispose()
  $md5 = [System.Security.Cryptography.MD5]::Create(); $hash = [BitConverter]::ToString($md5.ComputeHash($ms.ToArray())); $ms.Dispose(); return $hash
}
$script:pages = @(); $letters = 'abcdefghijklmnopqrstuvwxyz'
function Take-Page { $f = "$Path" + $letters[$script:pages.Count] + '.png'; & $ShotPs -ProcessId $ProcessId -Path $f | Out-Null; $script:pages += $f }
# focus the results grid with the keyboard and go to the first cell
[System.Windows.Forms.SendKeys]::SendWait('{F6}'); Start-Sleep -Milliseconds 500
[System.Windows.Forms.SendKeys]::SendWait('^{HOME}'); Start-Sleep -Milliseconds 500
$last = Strip-Hash
Take-Page
# calibrate: presses of Right until the grid scrolls = visible columns p
$p = 0
for ($i = 1; $i -le 80; $i++) {
  [System.Windows.Forms.SendKeys]::SendWait('{RIGHT}'); Start-Sleep -Milliseconds 150
  $now = Strip-Hash; if ($now -ne $last) { $p = $i; break }
}
if ($p -eq 0) { Move-Item -Force $script:pages[0] "$Path.png"; "pages=1"; "$Path.png"; return }
$s = [Math]::Max(1, [int][Math]::Floor(0.7 * $p))
"visible columns ~$p, step $s"
# first page shows columns 0..p-1 (the last one may be cut off): if it already shows the last relevant column completely there is nothing to page
if ($LastRelevantColumn -ge 0 -and ($p - 1) -ge ($LastRelevantColumn + 1)) { Move-Item -Force $script:pages[0] "$Path.png"; "pages=1 (last relevant column $LastRelevantColumn is on the first page)"; "$Path.png"; return }
for ($k = 0; $k -lt $s - 1; $k++) { [System.Windows.Forms.SendKeys]::SendWait('{RIGHT}'); Start-Sleep -Milliseconds 120 }
Start-Sleep -Milliseconds 400
$last = Strip-Hash; Take-Page
# the cursor sits on the rightmost visible column after each scroll: p + s - 1 for the second page, +s for every following one
$right = $p + $s - 1
for ($round = 0; $round -lt 60; $round++) {
  if ($LastRelevantColumn -ge 0 -and $right -ge $LastRelevantColumn) { "stopped after column $right (last relevant column $LastRelevantColumn)"; break }
  for ($k = 0; $k -lt $s; $k++) { [System.Windows.Forms.SendKeys]::SendWait('{RIGHT}'); Start-Sleep -Milliseconds 120 }
  Start-Sleep -Milliseconds 400
  $now = Strip-Hash
  if ($now -eq $last) { break }
  $last = $now; Take-Page; $right += $s
}
"pages=$($script:pages.Count)"
$script:pages
