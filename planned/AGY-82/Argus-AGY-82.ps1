# Argus #82. Read-only, local, no network or CLI. Requires Windows PowerShell 5.1+.
# The DB query projects diagnostics only. Never forward codex.db or a user profile.
$ErrorActionPreference = 'Stop'
$dbFile = Join-Path $env:USERPROFILE '.argus\db\codex.db'
if (-not (Test-Path -LiteralPath $dbFile -PathType Leaf)) {
    throw '找不到当前 Windows 用户的 Argus 会话库，请在运行 Argus 的用户下执行。'
}
if (-not ('Argus82Reader' -as [type])) {
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
public static class Argus82Reader {
    const string Lib="winsqlite3.dll";
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_open_v2(byte[] path,out IntPtr db,int flags,IntPtr vfs);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_close(IntPtr db);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_prepare_v2(IntPtr db,byte[] sql,int n,out IntPtr stmt,IntPtr tail);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_step(IntPtr stmt);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr sqlite3_column_text(IntPtr stmt,int i);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_column_count(IntPtr stmt);
    [DllImport(Lib,CallingConvention=CallingConvention.Cdecl)] static extern int sqlite3_finalize(IntPtr stmt);
    static byte[] Utf8(string s) {return Encoding.UTF8.GetBytes(s+"\0");}
    public static List<string[]> Query(string path,string sql) {
        var rows=new List<string[]>();
        IntPtr db=IntPtr.Zero, st=IntPtr.Zero;
        try {
            int rc=sqlite3_open_v2(Utf8(path),out db,1,IntPtr.Zero); // SQLITE_OPEN_READONLY
            if (rc!=0) throw new Exception("SQLite open "+rc);
            rc=sqlite3_prepare_v2(db,Utf8(sql),-1,out st,IntPtr.Zero);
            if (rc!=0) throw new Exception("SQLite prepare "+rc+" (requires SQLite JSON support)");
            while ((rc=sqlite3_step(st))==100) {
                var row=new string[sqlite3_column_count(st)];
                // All selected values are ASCII enums, UTC timestamps or numbers.
                for(int i=0;i<row.Length;i++) row[i]=Marshal.PtrToStringAnsi(sqlite3_column_text(st,i));
                rows.Add(row);
            }
            if(rc!=101) throw new Exception("SQLite step "+rc);
            return rows;
        } finally {
            if(st!=IntPtr.Zero) sqlite3_finalize(st);
            if(db!=IntPtr.Zero) sqlite3_close(db);
        }
    }
}
'@
}
$sql = @'
WITH recent AS (
  SELECT e.rowid AS ord,e.session_id,e.execution_id,e.state
  FROM executions e JOIN live_sessions s ON s.id=e.session_id
  WHERE json_extract(s.data,'$.Installation.Agent')='agy'
    AND coalesce(e.task_id,'')=''
    AND coalesce(json_extract(s.data,'$.BatchID'),'')=''
    AND coalesce(json_extract(s.data,'$.Planner'),0)=0
  ORDER BY e.rowid DESC LIMIT 5
), turns AS (
  SELECT r.ord,r.state,r.execution_id,
    max(CASE WHEN json_extract(i.data,'$.Role')='user' THEN json_extract(i.data,'$.ACPReceipt') END) AS p,
    max(CASE WHEN json_extract(i.data,'$.Role')='guide' THEN 1 ELSE 0 END) AS guided,
    max(CASE WHEN json_extract(i.data,'$.Role')='assistant' AND json_extract(i.data,'$.State')='partial' THEN 1 ELSE 0 END) AS partial
  FROM recent r LEFT JOIN live_items i ON r.session_id=i.session AND json_extract(i.data,'$.ExecutionID')=r.execution_id
  GROUP BY r.ord,r.state,r.execution_id
)
SELECT (SELECT occurred_at FROM receipt_events WHERE execution_id=t.execution_id AND kind='ExecutionChanged' ORDER BY seq DESC LIMIT 1),
 state,guided,partial,json_extract(p,'$.Stage'),json_extract(p,'$.Reason'),
 json_extract(p,'$.StopReason'),json_extract(p,'$.Source'),json_extract(p,'$.Process'),
 json_extract(p,'$.Request'),json_extract(p,'$.ElapsedMs'),json_extract(p,'$.TotalMs'),
 json_extract(p,'$.FirstTextMs'),json_extract(p,'$.LastTextMs'),json_extract(p,'$.LastActivityMs'),
 json_extract(p,'$.TextChunks'),json_extract(p,'$.ToolEvents'),json_extract(p,'$.ExitCode')
FROM turns t ORDER BY ord DESC
'@
$names = 'LastEventUTC','State','HasGuide','HasPartial','Stage','Reason','StopReason','Source','Process','Request','ElapsedMs','TotalMs','FirstTextMs','LastTextMs','LastActivityMs','TextChunks','ToolEvents','ExitCode'
$enums = 'queued starting connecting running waiting_input completed failed interrupted removed promoted rejected skipped stopped stopping disconnected ready unverified verified not_applied submit waiting connect receipt idle_timeout timeout local_cancel cancelled empty guide exit auth network rpc protocol max_tokens max_turn_requests refusal other end_turn user_stop remote local transport cleanup eof' -split ' '
$report = @(
    foreach ($row in [Argus82Reader]::Query($dbFile,$sql)) {
        $entry = [ordered]@{}
        for ($i=0; $i -lt $names.Count; $i++) {
            $v=$row[$i]
            if ([string]::IsNullOrEmpty($v)) { continue }
            if ($i -eq 0) {
                if ($v -cmatch '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,9})?Z$') { $entry[$names[$i]]=$v }
            } elseif ($i -in 2,3 -or $i -ge 9) {
                if ($v -cmatch '^-?[0-9]{1,18}$') { $entry[$names[$i]]=[long]$v }
            } elseif ($v -cin $enums) { $entry[$names[$i]]=$v }
        }
        [pscustomobject]$entry
    }
)
if (!$report.Count) { Write-Host '没有找到普通 Antigravity 会话执行记录。请核对 Windows 用户及选用的 Agent。'; return }
$file=Join-Path $PSScriptRoot ('Argus-AGY-82-'+(Get-Date -Format 'yyyyMMdd-HHmmss-fff')+'.json')
$json=ConvertTo-Json -InputObject $report -Depth 4
[IO.File]::WriteAllText($file,$json,[Text.UTF8Encoding]::new($false))
Write-Host $json
Write-Host ('已生成 '+[IO.Path]::GetFileName($file)+'，请先核对内容再分享。')
