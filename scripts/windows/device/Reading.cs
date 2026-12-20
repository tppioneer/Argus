// Read only the disposable profile of the device walkthrough, without sqlite extensions.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

public static class ArgusReading {
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)]
    static extern int sqlite3_open_v2(byte[] path, out IntPtr db, int flags, IntPtr vfs);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)]
    static extern int sqlite3_prepare16_v2(IntPtr db, [MarshalAs(UnmanagedType.LPWStr)] string sql,
        int bytes, out IntPtr stmt, IntPtr tail);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)]
    static extern int sqlite3_step(IntPtr stmt);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)]
    static extern IntPtr sqlite3_column_text16(IntPtr stmt, int column);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)]
    static extern int sqlite3_finalize(IntPtr stmt);
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    [DllImport("winsqlite3.dll", CallingConvention=CallingConvention.Cdecl)]
    static extern int sqlite3_close(IntPtr db);

    public static string[] Rows(string path) {
        IntPtr db = IntPtr.Zero, stmt = IntPtr.Zero;
        try {
            // SQLITE_OPEN_READONLY. Use one snapshot across sessions and messages.
            if (sqlite3_open_v2(Encoding.UTF8.GetBytes(path + "\0"),out db,1,IntPtr.Zero)!=0)
                throw new Exception("Cannot open device profile");
            const string query = "SELECT 's'||data FROM mock_sessions UNION ALL SELECT 'm'||data FROM mock_messages";
            if (sqlite3_prepare16_v2(db,query,-1,out stmt,IntPtr.Zero)!=0)
                throw new Exception("Cannot prepare device query");
            var rows = new List<string>();
            int rc;
            while ((rc=sqlite3_step(stmt))==100)
                rows.Add(Marshal.PtrToStringUni(sqlite3_column_text16(stmt,0)));
            if (rc!=101) throw new Exception("Cannot read device sample");
            return rows.ToArray();
        } finally {
            if (stmt!=IntPtr.Zero) sqlite3_finalize(stmt);
            if (db!=IntPtr.Zero) sqlite3_close(db);
        }
    }
}
