# Runs a program on its own invisible Windows desktop, so tests never show up on your screen. If that desktop can't be made, nothing runs.
param([string]$CommandLine, [string]$Dir)
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class Quiet {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct SI { public int cb; public string r, desktop, title; public int x,y,xs,ys,xc,yc,fill,flags; public short show, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr p, t; public int pid, tid; }
  [StructLayout(LayoutKind.Sequential)] struct JB { public long a, b; public uint flags; public UIntPtr c, d; public uint e; public UIntPtr f; public uint g, h; public ulong i1,i2,i3,i4,i5,i6; public UIntPtr m1,m2,m3,m4; }
  [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr CreateDesktop(string n, IntPtr a, IntPtr b, int f, uint acc, IntPtr s);
  [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)] static extern bool CreateProcess(string a, string c, IntPtr p, IntPtr t, bool inh, uint f, IntPtr env, string dir, ref SI si, out PI pi);
  [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int n);
  [DllImport("kernel32.dll")] static extern bool SetHandleInformation(IntPtr h, uint m, uint f);
  [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
  [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out int c);
  [DllImport("kernel32.dll")] static extern uint ResumeThread(IntPtr h);
  [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr a, IntPtr n);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr j, int c, ref JB i, int l);
  public static int Run(string cmd, string dir) {
    string name = "b553test" + System.Diagnostics.Process.GetCurrentProcess().Id;
    if (CreateDesktop(name, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero) == IntPtr.Zero) { Console.Error.WriteLine("no hidden desktop"); return 90; }
    SI si = new SI(); si.cb = Marshal.SizeOf(si); si.desktop = name; si.flags = 0x100; si.o = GetStdHandle(-11); si.e = GetStdHandle(-12); si.i = IntPtr.Zero;
    SetHandleInformation(si.o, 1, 1); SetHandleInformation(si.e, 1, 1); PI pi;
    if (!CreateProcess(null, cmd, IntPtr.Zero, IntPtr.Zero, true, 0x08000004, IntPtr.Zero, dir, ref si, out pi)) { Console.Error.WriteLine("could not start"); return 91; }
    IntPtr j = CreateJobObject(IntPtr.Zero, IntPtr.Zero); JB jb = new JB(); jb.flags = 0x2000; SetInformationJobObject(j, 9, ref jb, Marshal.SizeOf(jb)); AssignProcessToJobObject(j, pi.p); // everything stops with this script
    ResumeThread(pi.t); WaitForSingleObject(pi.p, 0xFFFFFFFF); int c; GetExitCodeProcess(pi.p, out c); return c;
  }
}
'@
exit [Quiet]::Run($CommandLine, $Dir)
