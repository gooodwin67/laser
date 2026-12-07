param([string]$BrowserProfile)
$ErrorActionPreference = 'Stop'
if (-not ('LaserLabWindow' -as [type])) {
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class LaserLabWindow {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
}
"@
}
$foreground = [LaserLabWindow]::GetForegroundWindow()
[uint32]$foregroundProcessId = 0
[void][LaserLabWindow]::GetWindowThreadProcessId($foreground, [ref]$foregroundProcessId)
$process = Get-CimInstance Win32_Process -Filter "ProcessId = $foregroundProcessId"
$profileArgument = '--user-data-dir="?'+ [regex]::Escape($BrowserProfile) + '(?:"|\s|$)'
if ($process.Name -ne 'msedge.exe' -or $process.CommandLine -notmatch $profileArgument) {
    throw 'Laser Lab is not the active window.'
}
$keyboard = New-Object -ComObject WScript.Shell
$keyboard.SendKeys('{F11}')
