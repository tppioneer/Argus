#Requires -Version 7
# Runs only on the disposable GitHub desktop. No registry update, DPI or language change.
param([switch]$CheckDeviceKit, [switch]$Live)
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or $env:GITHUB_ACTIONS -ne 'true') { throw 'Requires Windows CI' }
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class TestDesktop {
    // Display members of DEVMODEW (wingdi.h).
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct Mode {
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string device;
        public ushort spec,driver,size,extra;
        public uint fields;
        public int x,y;
        public uint orientation,fixedOutput;
        public short color,duplex,yResolution,ttOption,collate;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string form;
        public ushort logPixels;
        public uint bits,width,height,flags,hz,icmMethod,icmIntent,media,dither,reserved1,reserved2,panningW,panningH;
    }
    [DllImport("user32.dll", CharSet=CharSet.Unicode)]
    static extern bool EnumDisplaySettings(string display, int index, ref Mode mode);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)]
    static extern int ChangeDisplaySettings(ref Mode mode, uint flags);
    static Mode initial = new Mode { size = (ushort)Marshal.SizeOf<Mode>() };
    static bool changed;
    const uint SizeFields = 0x00080000 | 0x00100000;
    public static void Prepare() {
        if (!EnumDisplaySettings(null,-1,ref initial)) throw new Exception("Cannot query display mode");
        Console.WriteLine("Initial display {0}x{1}",initial.width,initial.height);
        if (initial.width>=1340 && initial.height>=900) return;
        Mode candidate = new Mode {size=initial.size}, best = new Mode();
        for(int i=0; EnumDisplaySettings(null,i,ref candidate); i++) {
            if(candidate.width<1340 || candidate.height<900 || candidate.bits!=initial.bits) continue;
            if(best.width!=0 && candidate.width*candidate.height >= best.width*best.height) continue;
            var test = candidate;
            test.fields = SizeFields;
            if(ChangeDisplaySettings(ref test,2)==0) best=test; // CDS_TEST
        }
        if (best.width==0) { Console.WriteLine("No larger supported desktop mode."); return; }
        changed = ChangeDisplaySettings(ref best,0)==0;
        Console.WriteLine("Temporary display {0}x{1} applied: {2}",best.width,best.height,changed);
    }
    public static void Restore() {
        if(!changed) return;
        initial.fields=SizeFields;
        if(ChangeDisplaySettings(ref initial,0)!=0) throw new Exception("Cannot restore runner resolution");
        Console.WriteLine("Restored original desktop mode.");
    }
}
'@
try {
    if ($env:RUNNER_ENVIRONMENT -eq 'github-hosted') { [TestDesktop]::Prepare() }
    if ($CheckDeviceKit) {
        $kit = Join-Path $PSScriptRoot '../../build/device'
        $evidence = Join-Path $PSScriptRoot '../../build/native-display'
        New-Item -ItemType Directory -Force -Path $evidence | Out-Null
        powershell.exe -NoProfile -NonInteractive -File (Join-Path $kit 'Check-Argus.ps1') -Smoke
        if ($LASTEXITCODE -ne 0) { throw 'Device kit startup failed' }
        Copy-Item -LiteralPath (Join-Path $kit 'startup.json') -Destination $evidence
    }
    $journey = if ($Live) { '--live' } else { '--native-display' }
    & node (Join-Path $PSScriptRoot '../../frontend/scripts/windows-walkthrough.mjs') $journey
    if ($LASTEXITCODE -ne 0) { throw "Windows journey failed ($LASTEXITCODE)" }
} finally {
    [TestDesktop]::Restore()
}
