#Requires -Version 7
# Only the test process started by windows-walkthrough.mjs can be resized here.
param(
    [Parameter(Mandatory)][int] $ProcessId,
    [Parameter(Mandatory)][ValidateSet(1000,1280,1340)][int] $Width,
    [Parameter(Mandatory)][ValidateSet(600,720,836)][int] $Height
)
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or $env:GITHUB_ACTIONS -ne 'true') { throw 'Requires Windows CI' }
$expected = (Resolve-Path (Join-Path $PSScriptRoot '../../build/capture/Argus.exe')).Path
$process = Get-Process -Id $ProcessId
if ($process.Path -ne $expected) { throw 'Not the Argus capture process' }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Linq;

public static class ArgusWindow {
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect { public int left, top, right, bottom; }
    [StructLayout(LayoutKind.Sequential)]
    public struct Monitor { public int size; public Rect screen, work; public uint flags; }
    delegate bool WindowVisitor(IntPtr window, IntPtr arg);
    [DllImport("user32.dll")] static extern bool EnumWindows(WindowVisitor callback, IntPtr arg);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr window, uint flag);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool GetMonitorInfo(IntPtr handle, ref Monitor monitor);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
    [DllImport("user32.dll")] static extern int GetKeyboardLayoutList(int count, [Out] IntPtr[] layouts);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);

    public static object Resize(uint process, int width, int height) {
        // Measure physical pixels without changing any system-wide settings.
        IntPtr context = SetThreadDpiAwarenessContext(new IntPtr(-4));
        if(context == IntPtr.Zero) throw new Exception("No per-monitor DPI context");
        try {
            IntPtr window = IntPtr.Zero;
            EnumWindows((h, ignored) => {
                uint owner;
                GetWindowThreadProcessId(h, out owner);
                Rect r;
                if (owner == process && IsWindowVisible(h) && GetClientRect(h,out r) && r.right >= 600 && r.bottom >= 400) {
                    window = h;
                    return false;
                }
                return true;
            }, IntPtr.Zero);
            if (window == IntPtr.Zero) throw new Exception("Missing visible workbench");
            uint dpi = GetDpiForWindow(window);
            if (dpi == 0) throw new Exception("No window DPI");
            int targetW = (int)Math.Round(width*dpi/96.0);
            int targetH = (int)Math.Round(height*dpi/96.0);
            var info = new Monitor { size = Marshal.SizeOf<Monitor>() };
            if(!GetMonitorInfo(MonitorFromWindow(window,2),ref info)) throw new Exception("No monitor");
            Rect w,c;
            if(!GetClientRect(window,out c) || !GetWindowRect(window,out w)) throw new Exception("Cannot measure");
            var area = info.work;
            // Wails v3.1.0 WM_NCCALCSIZE extends a decorated frameless client by one
            // physical pixel and pads WebView2 by that pixel. Size the visible surface.
            int padding = c.bottom - (w.bottom - w.top);
            if (padding < 0 || padding > 1) throw new Exception("Unexpected Wails frame");

            bool supported = targetW <= area.right-area.left && targetH <= area.bottom-area.top;
            if(supported && !SetWindowPos(window, IntPtr.Zero,area.left,area.top,
                targetW + w.right-w.left-c.right, targetH + w.bottom-w.top-c.bottom + padding,0x14))
                throw new Exception("Cannot resize workbench");
            if(!GetClientRect(window,out c) || !GetWindowRect(window,out w)) throw new Exception("Cannot remeasure");
            var layouts = new IntPtr[GetKeyboardLayoutList(0,null)];
            int count = GetKeyboardLayoutList(layouts.Length,layouts);
            return new {
                supported, dpi = GetDpiForWindow(window),
                win32Client = new[]{c.right,c.bottom},
                paddingBottom = padding,
                physical = new[]{c.right,c.bottom-padding},
                window = w,
                work = area,
                fits = w.left >= area.left && w.top >= area.top && w.right <= area.right && w.bottom <= area.bottom,
                monitors = GetSystemMetrics(80),
                languages = layouts.Take(count).Select(k => (k.ToInt64() & 0xffff).ToString("X4")).Distinct().ToArray(),
                os = Environment.OSVersion.Version.ToString()
            };
        } finally { SetThreadDpiAwarenessContext(context); }
    }
}
'@
[ArgusWindow]::Resize($ProcessId, $Width, $Height) | ConvertTo-Json -Compress -Depth 5
