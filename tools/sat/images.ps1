# Step 2: cuts each question and its explanation out of the PDF pages (Windows 10+, nothing to install).
param([string]$Pdfs,[string]$Jobs,[string]$Out,[int]$Shard=0,[int]$Shards=1,[string]$Only='')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime,System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;using System.Collections.Generic;using System.Drawing;using System.Drawing.Imaging;using System.IO;using System.Runtime.InteropServices;
public class Page{
 public int W,H;public byte[] G;public bool Color;int[] C;
 public Page(Stream s){using(var b=new Bitmap(s)){W=b.Width;H=b.Height;var d=b.LockBits(new Rectangle(0,0,W,H),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);var p=new byte[W*H*4];Marshal.Copy(d.Scan0,p,0,p.Length);b.UnlockBits(d);
  G=new byte[W*H];for(int i=0;i<W*H;i++){int x=p[i*4],y=p[i*4+1],z=p[i*4+2];G[i]=(byte)((x*29+y*150+z*77)>>8);if(Math.Max(x,Math.Max(y,z))-Math.Min(x,Math.Min(y,z))>40)Color=true;}}
  C=new int[W*(H+1)];for(int y=0;y<H;y++)for(int x=0;x<W;x++)C[(y+1)*W+x]=C[y*W+x]+255-G[y*W+x];}
 public int[] Mark(int x,int y,int w,int h){var m=new int[w+1];m[w]=h;for(int i=0;i<w;i++)m[i]=C[(y+h)*W+x+i]-C[y*W+x+i];return m;}
 // Compares ink per column, so a sub-pixel vertical shift does not matter.
 public int Find(int[] m,int x,int from){int w=m.Length-1,h=m[w],best=-1;double sum=0,low=.16;for(int i=0;i<w;i++)sum+=m[i];
  for(int y=from;y+h<H;y++){double d=0;for(int i=0;i<w&&d<low*sum;i++)d+=Math.Abs(C[(y+h)*W+x+i]-C[y*W+x+i]-m[i]);if(d<low*sum){low=d/sum;best=y;}}return best;}
 bool Ink(int y){for(int x=20;x<W-20;x++)if(G[y*W+x]<200)return true;return false;}
 public int[] Trim(int a,int b){while(a<b&&!Ink(a))a++;while(b>a&&!Ink(b-1))b--;return a==b?null:new[]{Math.Max(0,a-3),Math.Min(H,b+3)};}
 public int Right(int a,int b){for(int x=W-1;x>0;x--)for(int y=a;y<b;y++)if(G[y*W+x]<200)return x+1;return 0;}
}
public static class Cutter{
 public static void Save(List<Page> pages,List<int[]> parts,string file){
  const int left=36,gap=22;int w=0,h=-gap;foreach(var p in parts){w=Math.Max(w,pages[p[0]].Right(p[1],p[2])+8-left);h+=p[2]-p[1]+gap;}
  using(var b=new Bitmap(w,h,PixelFormat.Format8bppIndexed)){var pal=b.Palette;for(int i=0;i<256;i++)pal.Entries[i]=Color.FromArgb(i,i,i);b.Palette=pal;
   var d=b.LockBits(new Rectangle(0,0,w,h),ImageLockMode.WriteOnly,PixelFormat.Format8bppIndexed);var o=new byte[d.Stride*h];for(int i=0;i<o.Length;i++)o[i]=255;int at=0;
   foreach(var p in parts){var g=pages[p[0]];for(int y=p[1];y<p[2];y++,at++)for(int x=0;x<w&&x+left<g.W;x++)o[at*d.Stride+x]=(byte)(g.G[y*g.W+x+left]/17*17);at+=gap;}
   Marshal.Copy(o,0,d.Scan0,o.Length);b.UnlockBits(d);b.Save(file,ImageFormat.Png);}}
}
'@
[void][Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
[void][Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
[void][Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$ops=[System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1}
$gen=($ops|?{$_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'})[0]
$act=($ops|?{$_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'})[0]
function Wait-Op($o,$t){$k=$gen.MakeGenericMethod($t).Invoke($null,@($o));$k.Wait();$k.Result}
$docs=@{}
function Get-Doc($name){if(-not $docs[$name]){$f=Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync("$Pdfs\$name.pdf")) ([Windows.Storage.StorageFile]);$docs[$name]=Wait-Op ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($f)) ([Windows.Data.Pdf.PdfDocument])};$docs[$name]}
function Get-Page($name,$n){
 $p=(Get-Doc $name).GetPage($n-1);$s=New-Object Windows.Storage.Streams.InMemoryRandomAccessStream;$o=New-Object Windows.Data.Pdf.PdfPageRenderOptions;$o.DestinationWidth=$script:width
 $act.Invoke($null,@($p.RenderToStreamAsync($s,$o))).Wait();$r=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($s.GetInputStreamAt(0))
 $page=New-Object Page($r);$r.Dispose();$s.Dispose();$p.Dispose();$page
}
# The API scales by the display setting; ask for whatever yields 1500 real pixels.
$script:width=1200;$probe=Get-Page 'Math' 1;$script:width=[int](1200*1500/$probe.W);$first=Get-Page 'Math' 1
if([Math]::Abs($first.W-1500) -gt 2){throw "Unexpected page width $($first.W)"}
$markQ=$first.Mark(44,311,90,23);$markA=$first.Mark(44,669,160,23);$markR=$first.Mark(44,739,94,21)
New-Item -ItemType Directory -Force "$Out\q","$Out\r"|Out-Null
$n=-1;$made=0;$bad=0
foreach($line in Get-Content $Jobs){
 $n++;if($n%$Shards -ne $Shard){continue}
 $subject,$id,$start,$count=$line.Split(' ')
 if($Only -and $Only.Split(',') -notcontains $id){continue}
 if((Test-Path "$Out\q\$id.png") -and (Test-Path "$Out\r\$id.png")){continue}
 $pages=New-Object 'System.Collections.Generic.List[Page]';$q=New-Object 'System.Collections.Generic.List[int[]]';$r=New-Object 'System.Collections.Generic.List[int[]]'
 $state='head';$color=$false
 for($i=0;$i -lt [int]$count;$i++){
  $g=Get-Page $subject ([int]$start+$i);$pages.Add($g);$y=0;if($g.Color){$color=$true}
  if($state -eq 'head'){$y=$g.Find($markQ,44,270);if($y -lt 0){break};$y+=23;$state='q'}
  # A few pages print no "Correct Answer" line; their question ends at the explanation.
  if($state -eq 'q'){$a=$g.Find($markA,44,$y);if($a -lt 0){$a=$g.Find($markR,44,$y)-23;if($a -lt 0){$a=-1}};$e=if($a -lt 0){$g.H}else{$a};$t=$g.Trim($y,$e);if($t){$q.Add([int[]]@($i,$t[0],$t[1]))};if($a -ge 0){$state='a';$y=$a+23}}
  if($state -eq 'a'){$a=$g.Find($markR,44,$y);if($a -ge 0){$state='r';$y=$a+21}}
  if($state -eq 'r'){$t=$g.Trim($y,$g.H);if($t){$r.Add([int[]]@($i,$t[0],$t[1]))}}
 }
 if($state -ne 'r' -or !$q.Count -or !$r.Count){$bad++;"BAD $line state=$state";continue}
 if($color){"COLOR $line"}
 [Cutter]::Save($pages,$r,"$Out\r\$id.png");[Cutter]::Save($pages,$q,"$Out\q\$id.png");$made++
}
"shard $Shard made $made bad $bad"
