'use strict';
// The popped out video is a window of the browser engine. It sizes each corner by one direction only, stops at 284 pixels
// and can't be see-through. This small helper lies around that window while it is open and does those three things.
const { spawn } = require('child_process'), path = require('path');
const CODE = String.raw`
using System;using System.Collections.Generic;using System.Drawing;using System.Drawing.Drawing2D;using System.Runtime.InteropServices;using System.Threading;using System.Windows.Forms;
public struct R{public int l,t,r,b;}
public class Top:Form{protected override bool ShowWithoutActivation{get{return true;}}protected override CreateParams CreateParams{get{var c=base.CreateParams;c.ExStyle|=0x08000088;return c;}}
public Top(){FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;AutoScaleMode=AutoScaleMode.None;DoubleBuffered=true;}}
public static class Pip{
delegate bool E(IntPtr h,IntPtr p);delegate void V(IntPtr k,uint e,IntPtr h,int o,int c,uint t,uint m);
[DllImport("user32")]static extern bool EnumWindows(E e,IntPtr p);[DllImport("user32")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);[DllImport("user32")]static extern bool IsWindowVisible(IntPtr h);[DllImport("user32")]static extern bool GetWindowRect(IntPtr h,out R r);
[DllImport("user32")]static extern int GetWindowLong(IntPtr h,int i);[DllImport("user32")]static extern int SetWindowLong(IntPtr h,int i,int v);[DllImport("user32")]static extern bool SetLayeredWindowAttributes(IntPtr h,uint k,byte a,uint f);[DllImport("user32")]static extern bool SetWindowPos(IntPtr h,IntPtr a,int x,int y,int w,int g,uint f);
[DllImport("user32")]static extern IntPtr SetWinEventHook(uint a,uint b,IntPtr m,V v,uint p,uint t,uint f);[DllImport("user32")]static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);[DllImport("user32")]static extern bool PostMessage(IntPtr h,uint m,IntPtr w,IntPtr l);
static IntPtr h;static R r,r0;static Top ring,see,shut,next;static bool canNext;static int edge,level=100,want,gone,hold;static Point p0;static V hook;static uint pid;
static int W{get{return r.r-r.l;}}static int H{get{return r.b-r.t;}}
static IntPtr Find(HashSet<long> not){IntPtr f=IntPtr.Zero;EnumWindows((x,q)=>{uint p;GetWindowThreadProcessId(x,out p);if(p==pid&&IsWindowVisible(x)&&!not.Contains(x.ToInt64())&&(GetWindowLong(x,-16)&0xCF0000)==0xCC0000&&(GetWindowLong(x,-20)&8)!=0){f=x;return false;}return true;},IntPtr.Zero);return f;}
// Edges: 1 left, 2 right, 3 top, 4 top left, 5 top right, 6 bottom, 7 bottom left, 8 bottom right.
static void Drag(int e,int dx,int dy){double w0=r0.r-r0.l,h0=r0.b-r0.t;bool L=e==1||e==4||e==7,T=e>=3&&e<=5,B=e>=6,S=e<=2;double x=L?-dx:dx,y=T?-dy:dy,k=S?x/w0:(e==3||e==6)?y/h0:(x*w0+y*h0)/(w0*w0+h0*h0);
var a=Screen.FromHandle(h).WorkingArea;double f=Math.Max(1+k,48/Math.Min(w0,h0));f=Math.Min(f,Math.Min(a.Width/w0,a.Height/h0));int w=(int)Math.Round(w0*f),g=(int)Math.Round(h0*f);Put(L?r0.r-w:r0.l,T?r0.b-g:r0.t,w,g);want=w;}
static void Put(int x,int y,int w,int g){SetWindowPos(h,IntPtr.Zero,x,y,w,g,0x414);GetWindowRect(h,out r);Place();}
static void Place(){int k=Math.Min(10,Math.Min(W,H)/5),z=W<190?20:30;ring.Bounds=new Rectangle(r.l,r.t,W,H);var g=new Region(new Rectangle(0,0,W,H));g.Exclude(new Rectangle(k,k,W-2*k,H-2*k));ring.Region=g;see.Bounds=new Rectangle(r.l+k+2,r.t+(H-z)/2,z,z);shut.Bounds=new Rectangle(r.r-k-2-z,r.t+(H-z)/2,z,z);next.Bounds=new Rectangle(W<284?r.l+(W-z)/2:r.r-k-2-z,r.t+(H-z)/2,z,z);foreach(var f in new[]{see,shut,next}){var c=new GraphicsPath();c.AddEllipse(0,0,z,z);f.Region=new Region(c);f.Invalidate();}}
static int At(Point p){int k=Math.Max(14,Math.Min(W,H)/6);bool L=p.X<k,Q=p.X>=W-k,T=p.Y<k,B=p.Y>=H-k;return T?(L?4:Q?5:3):B?(L?7:Q?8:6):L?1:2;}
static void See(int v){level=v;int x=GetWindowLong(h,-20);if((x&0x80000)==0)SetWindowLong(h,-20,x|0x80000);SetLayeredWindowAttributes(h,0,(byte)(255*v/100),2);see.Invalidate();}
static void Say(string s){GetWindowRect(h,out r);Console.Out.WriteLine(s+" "+r.l+" "+r.t+" "+W+" "+H+" "+level);Console.Out.Flush();}
static Top Button(string tip,Action<Graphics,int> draw,Action act){var f=new Top{BackColor=Color.FromArgb(28,22,34),Cursor=Cursors.Hand,Opacity=.92};f.Paint+=(s,e)=>{e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;draw(e.Graphics,f.Width);};f.MouseUp+=(s,e)=>{if(e.Button==MouseButtons.Left)act();};new ToolTip().SetToolTip(f,tip);return f;}
public static void Go(uint p,string own,bool nx){canNext=nx;SetThreadDpiAwarenessContext(new IntPtr(-4));pid=p;var not=new HashSet<long>();foreach(var s in own.Split(','))if(s!="")not.Add(long.Parse(s));
for(int i=0;i<60&&h==IntPtr.Zero;i++){h=Find(not);if(h==IntPtr.Zero)Thread.Sleep(100);}if(h==IntPtr.Zero)return;GetWindowRect(h,out r);
ring=new Top{BackColor=Color.Black,Opacity=.01};see=Button("See-through: 100, 75, 50, 25%",(g,z)=>{var q=new RectangleF(z*.24f,z*.24f,z*.52f,z*.52f);using(var n=new Pen(Color.White,z/14f))g.DrawEllipse(n,q);g.FillPie(Brushes.White,q.X,q.Y,q.Width,q.Height,90,360*Math.Max(level,1)/200f);},()=>See(level<=25?100:level-25));
shut=Button("Close",(g,z)=>{using(var n=new Pen(Color.White,z/11f)){g.DrawLine(n,z*.34f,z*.34f,z*.66f,z*.66f);g.DrawLine(n,z*.66f,z*.34f,z*.34f,z*.66f);}},()=>PostMessage(h,0x10,IntPtr.Zero,IntPtr.Zero));
next=Button("Next video",(g,z)=>{g.FillPolygon(Brushes.White,new[]{new PointF(z*.32f,z*.3f),new PointF(z*.6f,z*.5f),new PointF(z*.32f,z*.7f)});g.FillRectangle(Brushes.White,z*.62f,z*.3f,z*.08f,z*.4f);},()=>Say("next"));
ring.MouseDown+=(s,e)=>{if(e.Button!=MouseButtons.Left)return;GetWindowRect(h,out r);r0=r;edge=At(e.Location);p0=Cursor.Position;ring.Capture=true;};
ring.MouseMove+=(s,e)=>{if(edge>0){var c=Cursor.Position;Drag(edge,c.X-p0.X,c.Y-p0.Y);}else{int a=At(e.Location);ring.Cursor=a==4||a==8?Cursors.SizeNWSE:a==5||a==7?Cursors.SizeNESW:a==3||a==6?Cursors.SizeNS:Cursors.SizeWE;}};ring.MouseUp+=(s,e)=>{edge=0;ring.Capture=false;};
ring.Show();var me=ring.Handle;see.Show();shut.Show();next.Show();see.Visible=shut.Visible=next.Visible=false;Place();
// The engine puts its own smallest size back when the video changes: a size you chose stays.
hook=(k,ev,w,o,c,t,m)=>{if(w!=h||o!=0||edge>0)return;R n;GetWindowRect(h,out n);if(n.l==r.l&&n.t==r.t&&n.r==r.r&&n.b==r.b)return;r=n;if(want>0&&want<284&&W>want&&W<=300){int g=Math.Max(1,H*want/W);Put(r.l,r.t,want,g);}else Place();};SetWinEventHook(0x800B,0x800B,IntPtr.Zero,hook,pid,0,0);
var tick=new System.Windows.Forms.Timer{Interval=120};tick.Tick+=(s,e)=>{if(!IsWindowVisible(h)){ring.Visible=see.Visible=shut.Visible=next.Visible=false;if(++gone>10)Application.Exit();return;}gone=0;if(!ring.Visible){ring.Visible=true;Place();}var c=Cursor.Position;bool on=c.X>=r.l&&c.X<r.r&&c.Y>=r.t&&c.Y<r.b&&edge==0;if(hold>0){hold--;on=true;}if(see.Visible!=on){see.Visible=on;}bool x=on&&W<284;if(shut.Visible!=x)shut.Visible=x;if(next.Visible!=(on&&canNext))next.Visible=on&&canNext;foreach(var f in new[]{ring,see,shut,next})if(f.Visible)SetWindowPos(f.Handle,new IntPtr(-1),0,0,0,0,0x13);};tick.Start();
// The browser's end of this line closes when the browser does.
var line=new Thread(()=>{string s;while((s=Console.In.ReadLine())!=null){var a=s.Split(' ');try{ring.Invoke((Action)(()=>{if(a[0]=="drag"){GetWindowRect(h,out r);r0=r;Drag(int.Parse(a[1]),int.Parse(a[2]),int.Parse(a[3]));}if(a[0]=="hover")hold=25;if(a[0]=="see")See(int.Parse(a[1]));Say(a[0]);}));}catch{}}try{ring.Invoke((Action)Application.Exit);}catch{}});line.IsBackground=true;line.Start();Say("open");Application.Run();}}
`;
let proc = null, again = 0;
// pid: the browser. own: its normal windows, so that none of them is taken for the video.
function frame(pid, own = [], next = null) {
  if (proc || process.platform !== 'win32' || Date.now() - again < 300) return proc; again = Date.now();
  const ps = `$ErrorActionPreference='Stop';Add-Type -ReferencedAssemblies System.Windows.Forms,System.Drawing -TypeDefinition ([Console]::In.ReadLine() -replace '\\u0001',[string][char]10);[Pip]::Go(${+pid},'${own.map((x) => BigInt(x)).join()}',$${!!next})`;
  const p = proc = spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  // The button was pressed: the page goes to its next video.
  if (next) p.stdout.on('data', (d) => { if (/^next /m.test(String(d))) next(); });
  p.err = ''; p.stderr.on('data', (d) => { p.err = (p.err + d).slice(-1500); }); p.stdin.on('error', () => {}); p.on('error', () => { if (proc === p) proc = null; }); p.on('exit', () => { if (proc === p) proc = null; }); p.stdin.write(CODE.trim().replace(/\r?\n/g, '\u0001') + '\n', 'utf8'); return p;
}
// What Shift+N does on YouTube. The window stays open, because the player is the same one.
const NEXT = `(()=>{const b=[...document.querySelectorAll('.ytp-next-button,ytmusic-player-bar .next-button,#navigation-button-down button')].find(x=>x.getAttribute('aria-disabled')!=='true'&&!x.disabled&&(x.offsetWidth||x.matches('.ytp-next-button')));if(!b)return false;b.click();return true})()`;
const hasNext = (u) => { try { const x = new URL(u); return /^(www|m|music)\.youtube\.com$/.test(x.hostname) && !/^\/embed/.test(x.pathname); } catch { return false; } };
module.exports = { frame, NEXT, hasNext };
