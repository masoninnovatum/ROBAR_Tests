param([Parameter(Mandatory=$true)][int]$ProcessId)
# Brings the top-level window of $ProcessId to the foreground with a REAL mouse click on an empty spot of its tab strip / title bar (pid-checked with WindowFromPoint,
# never any other app). Needed because SSMS keeps the foreground after an SSMS capture and the next OS capture of the browser would show SSMS on top of it.
Add-Type @"
using System; using System.Runtime.InteropServices;
public class Fg2 {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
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
function Fg-Pid { $p = 0; [Fg2]::GetWindowThreadProcessId([Fg2]::GetForegroundWindow(), [ref]$p) | Out-Null; return $p }
if ((Fg-Pid) -eq $ProcessId) { "already foreground"; return }
[Fg2]::ShowWindow($h, 9) | Out-Null
$r = New-Object Fg2+RECT; [Fg2]::GetWindowRect($h, [ref]$r) | Out-Null
$done = $false
# empty part of the tab strip (right of the tab, left of the window buttons), then the title bar
foreach ($dx in 400, 500, 600, 300, 700) { foreach ($dy in 14, 18, 10) {
  $x = $r.Left + $dx; $y = $r.Top + $dy
  $pt = New-Object Fg2+POINT; $pt.X = $x; $pt.Y = $y
  $root = [Fg2]::GetAncestor([Fg2]::WindowFromPoint($pt), 2); $pp = 0; [Fg2]::GetWindowThreadProcessId($root, [ref]$pp) | Out-Null
  if ($pp -eq $ProcessId) { [Fg2]::SetCursorPos($x, $y) | Out-Null; [Fg2]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); [Fg2]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero); $done = $true; break }
}; if ($done) { break } }
Start-Sleep -Milliseconds 700
if ((Fg-Pid) -ne $ProcessId) { throw "pid $ProcessId did not become the foreground window (foreground pid $(Fg-Pid))" }
"fronted"
