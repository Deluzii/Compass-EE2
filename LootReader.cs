// English exchange labels only. No frames or arbitrary OCR strings leave this process.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using Windows.Globalization;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using PixelFormat=System.Drawing.Imaging.PixelFormat;

internal class LootReader {
    [StructLayout(LayoutKind.Sequential)] struct Rect {public int L,T,R,B;}
    [StructLayout(LayoutKind.Sequential)] struct Pt {public int X,Y;}
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window,out Rect rect);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window,ref Pt point);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Pt point);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    static readonly JavaScriptSerializer json=new JavaScriptSerializer();
    static readonly Dictionary<string,string> names=new Dictionary<string,string>();
    static readonly Regex quantity=new Regex(@"^\s*(?:[xX×]?\s*(?<num>[0-9]{1,4})\s*[xX×]?\s*)?(?<item>[\p{L}\p{M}0-9'’ .:()\[\]\-]+?)(?:\s*[xX×]\s*(?<end>[0-9]{1,4}))?\s*$");
    static readonly Regex initialZero=new Regex(@"(?i)^0(?=(?:men|rnen|rb))");
    static readonly Regex hasLevel=new Regex(@"^(uncut(?:skill|spirit|support)gem|thaumaturgicflux)(?:level|lvl|lv)?(\d{1,2})$");
    static readonly Regex beforeLevel=new Regex(@"^(?:level|lvl|lv)(\d{1,2})(uncut(?:skill|spirit|support)gem|thaumaturgicflux)$");
    static readonly Dictionary<string,string> glyphs=new Dictionary<string,string>();
    static readonly List<KeyValuePair<string,string>> omens=new List<KeyValuePair<string,string>>();
    static readonly Regex zoneLine=new Regex(@"^\d{4}/\d\d/\d\d .{1,52}\[DEBUG Client \d+\] Generating level (\d+) area ""(\w+)"" with seed (\d+)");
    static OcrEngine engine;
    static long position;
    static string logFile="", mapId="", area="unknown";
    static int lastPid;
    static void Zone(){
        if(!File.Exists(logFile)){area="unknown";return;}
        try {
            using(var f=new FileStream(logFile,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)){
                if(position==f.Length)return;
                if(position>f.Length){position=0;mapId="";area="unknown";}
                f.Position=Math.Max(position,f.Length-524288);
                byte[] data=new byte[f.Length-f.Position];
                int n=f.Read(data,0,data.Length);
                while(n>0&&data[n-1]!=10)n--;
                position=f.Position-data.Length+n;
                foreach(var line in System.Text.Encoding.UTF8.GetString(data,0,n).Split('\n')){
                    if(!line.Contains("] Generating level "))continue;
                    var m=zoneLine.Match(line);
                    if(!m.Success)continue;
                    var z=m.Groups[2].Value;
                    int level=Int32.Parse(m.Groups[1].Value);
                    bool parent=z.StartsWith("Map",StringComparison.OrdinalIgnoreCase)||z.StartsWith("GrandExpedition",StringComparison.OrdinalIgnoreCase);
                    bool sub=Regex.IsMatch(z,"^(Abyss|Breach|Expedition|Ritual|Delirium|Simulacrum|Atziri|Sanctum|Ultimatum|Logbook|Pinnacle)",RegexOptions.IgnoreCase);
                    if(parent || (sub && level>=65)){
                        area="map";
                        if(parent || mapId=="")mapId=z+"-"+m.Groups[3].Value;
                    }else area="other";
                }
            }
        }catch(IOException){area="unknown";}
        catch(UnauthorizedAccessException){area="unknown";}
    }
    static string Key(string text){
        var key=Regex.Replace(text.Normalize(System.Text.NormalizationForm.FormD).ToLowerInvariant(),"[^a-z0-9]","");
        return key.Replace("0rb","orb").Replace("0men","omen").Replace("0rnen","omen")
                  .Replace("ornen","omen").Replace("0f","of");
    }
    static string GlyphKey(string key){
        // Windows can segment a serif W or M into two or more glyphs. Keep
        // these repairs inside the Omen namespace and require a unique match.
        if(key.StartsWith("omenof"))key=key.Replace("nih","wh").Replace("v4nm","wh").Replace("nl","m");
        return key.Replace("rn","m").Replace("vv","w").Replace("0","o").Replace("1","l").Replace("i","l");
    }
    // Only allow a single uncertain glyph after an identifiable Omen prefix.
    // A split, ambiguous or partial name must never guess a different price.
    static bool OneOff(string a,string b){
        if(Math.Abs(a.Length-b.Length)>1)return false;
        int i=0,j=0,changes=0;
        while(i<a.Length && j<b.Length){
            if(a[i]==b[j]){i++;j++;continue;}
            if(++changes>1)return false;
            if(a.Length>=b.Length)i++;
            if(b.Length>=a.Length)j++;
        }
        return changes+a.Length-i+b.Length-j<=1;
    }
    static bool Resolve(string key,out string name){
        if(names.TryGetValue(key,out name))return true;
        if(key.EndsWith("s")&&names.TryGetValue(key.Substring(0,key.Length-1),out name))return true;
        var level=hasLevel.Match(key);
        if(level.Success)return names.TryGetValue(level.Groups[1].Value+"level"+level.Groups[2].Value,out name);
        level=beforeLevel.Match(key);
        if(level.Success)return names.TryGetValue(level.Groups[2].Value+"level"+level.Groups[1].Value,out name);
        if(key.Length<7 || key.Any(Char.IsDigit)&&!key.StartsWith("omenof"))return false;
        if(glyphs.TryGetValue(GlyphKey(key),out name))return name!=null;
        if(key.Length<10||!key.StartsWith("omenof"))return false;
        foreach(var pair in omens){
            if(!OneOff(key,pair.Key))continue;
            if(name!=null)return false;
            name=pair.Value;
        }
        return name!=null;
    }
    static bool Currency(string text,out string name,out int count,out bool bare){
        name=null;count=1;bare=false;
        var stripped=text.Trim(' ','•','○','◆','★','♦','|','*','+','~','[',']','(',')','◊','-');
        // Correct a leading OCR zero before parsing quantities ("0men", "0rb").
        var m=quantity.Match(initialZero.Replace(stripped,"O"));
        if(!m.Success || (m.Groups["num"].Success&&m.Groups["end"].Success))return false;
        var key=Key(m.Groups["item"].Value);
        if(!Resolve(key,out name))return false;
        if(m.Groups["num"].Success)count=Int32.Parse(m.Groups["num"].Value);
        if(m.Groups["end"].Success)count=Int32.Parse(m.Groups["end"].Value);
        bare=!m.Groups["num"].Success&&!m.Groups["end"].Success;
        return count>=1&&count<=9999;
    }
    sealed class Label {
        public string Text,Id;
        public RectangleF Box;
        public Label(string text,RectangleF box){Text=text;Id=Key(text);Box=box;}
        public float X { get {return Box.Left+Box.Width/2;} }
        public float Y { get {return Box.Top+Box.Height/2;} }
        public bool Near(float x,float y,float dx,float dy){
            return Math.Abs(X-x)<=Box.Width/2+dx && Math.Abs(Y-y)<=Box.Height/2+dy;
        }
    }
    static readonly Regex craft=new Regex(@"^(?:(?:Greater |Perfect )?(?:Exalted Orb|Regal Orb|Chaos Orb|Orb of (?:Transmutation|Augmentation))|Vaal Orb|Orb of Alchemy|Scroll of Wisdom)$");
    static readonly Regex boxHint=new Regex(@"str[o0]ngb[o0][xk]|guardedby\d*pack|guardedbyamagic|guardedbyarare|guardedbystream");
    static readonly Regex details=new Regex(@"stacksize|rightclickthis|leftclick|clicktoapply|clicktouse|augment[s5]arare|newrandommodifier|corruptsanitem|modifyingitunpredictably|cannotbemodifiedfurther|applyto[a-z]*strong");
    // Keep only the location of the closest hovered strongbox briefly. The
    // currency tooltip can hide its name from OCR on the following frames.
    sealed class HoverArea {
        RectangleF lastBox;
        PointF lastPointer;
        long expires;
        public void Update(List<Label> context,PointF? pointer,float em,long now){
            if(!pointer.HasValue){expires=0;return;}
            var p=pointer.Value;
            var box=context.Where(h=>boxHint.IsMatch(h.Id)&&h.Near(p.X,p.Y,12*em,20*em))
                .OrderBy(h=>Math.Abs(h.X-p.X)+Math.Abs(h.Y-p.Y)).FirstOrDefault();
            if(box!=null){
                lastBox=box.Box;lastPointer=p;expires=now+2400;
            }else if(now<expires && Math.Abs(p.X-lastPointer.X)<5*em && Math.Abs(p.Y-lastPointer.Y)<4*em){
                context.Add(new Label("Strongbox",lastBox));
            }else expires=0;
        }
    }
    static readonly HoverArea hoverArea=new HoverArea();
    static readonly Stopwatch watch=Stopwatch.StartNew();
    static bool Hover(Label title,string name,bool bare,List<Label> context,PointF? pointer,float em){
        // Tooltip names look just like ground labels. Check nearby lines and the
        // pointer in the same cropped, scaled coordinates as the OCR results.
        bool upgrade=craft.IsMatch(name);
        foreach(var hint in context){
            if(hint.Y>title.Y && hint.Y-title.Y<13*em && hint.Near(title.X,hint.Y,4*em,0) && details.IsMatch(hint.Id))
                return true;
            if(!bare || !upgrade || !boxHint.IsMatch(hint.Id))continue;
            if(pointer.HasValue){
                var p=pointer.Value;
                if(hint.Near(p.X,p.Y,12*em,20*em) && title.Near(p.X,p.Y,13*em,15*em))return true;
            }else if(hint.Near(title.X,title.Y,7*em,10*em))return true;
        }
        // A short hover can cover the entire box label. Defer a plain floating
        // title at the pointer until the cursor moves away. Keep numbered stacks.
        if(bare&&pointer.HasValue&&(name=="Exalted Orb"||name=="Vaal Orb")){
            var p=pointer.Value;
            if(!title.Box.Contains(p) && title.Near(p.X,p.Y,4*em,3*em))return true;
        }
        return false;
    }
    static Dictionary<string,int> Collect(List<Label> lines,PointF? pointer,int height,HashSet<string> ignored,HoverArea memory=null,long now=0){
        var seen=new Dictionary<string,int>();
        var context=lines.Where(l=>boxHint.IsMatch(l.Id)||details.IsMatch(l.Id)).ToList();
        float em=Math.Max(12,height/48f);
        if(memory!=null)memory.Update(context,pointer,em,now);
        foreach(var label in lines){
            string name;int count;bool bare;
            if(!Currency(label.Text,out name,out count,out bare))continue;
            if(Hover(label,name,bare,context,pointer,em)){
                ignored.Add(name);
                continue;
            }
            if(!seen.ContainsKey(name))seen[name]=0;
            seen[name]+=count;
        }
        return seen;
    }
    static List<Label> Recognize(Bitmap frame,bool highContrast=false){
        var lines=new List<Label>();
        int w=frame.Width,h=frame.Height;
        var src=frame.LockBits(new Rectangle(0,0,w,h),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
        var bytes=new byte[w*h*4];
        try{ Marshal.Copy(src.Scan0,bytes,0,bytes.Length); }finally{ frame.UnlockBits(src); }
        // Improve the contrast of white-on-coral NeverSink labels in this
        // private OCR buffer. The same background can also carry black text.
        for(int k=0;k<bytes.Length;k+=4){
            int r=bytes[k+2],g=bytes[k+1],b=bytes[k];
            if(highContrast)
                bytes[k]=bytes[k+1]=bytes[k+2]=(byte)(r+2*g+b>=580?255:0);
            else if(r>=230 && g>=90 && g<=121 && b>=74 && b<=105)
                bytes[k]=bytes[k+1]=bytes[k+2]=79;
        }
        if(engine==null)engine=OcrEngine.TryCreateFromLanguage(new Language("en-US"));
        if(engine==null)throw new InvalidOperationException("ocr");
        using(var bitmap=SoftwareBitmap.CreateCopyFromBuffer(bytes.AsBuffer(),BitmapPixelFormat.Bgra8,w,h,BitmapAlphaMode.Ignore)){
            var result=engine.RecognizeAsync(bitmap).AsTask().GetAwaiter().GetResult();
            foreach(var line in result.Lines){
                string text="";
                var bounds=RectangleF.Empty;
                double last=0;
                foreach(var word in line.Words){
                    var box=word.BoundingRect;
                    if(text.Length>0 && box.X-last>Math.Max(24,box.Height*1.55)){
                        lines.Add(new Label(text,bounds));text="";
                    }
                    var rect=new RectangleF((float)box.X,(float)box.Y,(float)box.Width,(float)box.Height);
                    bounds=text.Length==0?rect:RectangleF.Union(bounds,rect);
                    last=box.X+box.Width;
                    text+=" "+word.Text;
                }
                if(text.Length>0)lines.Add(new Label(text,bounds));
            }
        }
        return lines;
    }
    static Dictionary<string,int> Read(Bitmap frame,PointF? pointer,HashSet<string> ignored){
        var lines=Recognize(frame);
        // Windows occasionally returns only "Omen of". Re-read the exact
        // strip enlarged instead of assigning a value to a partial title.
        int retries=0;
        for(int i=0;i<lines.Count && retries<2;i++){
            var line=lines[i];
            if(!line.Id.StartsWith("omen")||line.Id.StartsWith("omencrest"))continue;
            string name;int count;bool bare;
            if(Currency(line.Text,out name,out count,out bare))continue;
            int em=Math.Max(12,(int)Math.Ceiling(line.Box.Height));
            var region=Rectangle.Intersect(new Rectangle(0,0,frame.Width,frame.Height),
                new Rectangle((int)line.Box.Left-em,(int)line.Box.Top-em,Math.Min(780,32*em),3*em));
            if(region.Width<40||region.Height<16||region.Height>240)continue;
            retries++;
            using(var strip=new Bitmap(region.Width*2,region.Height*2,PixelFormat.Format32bppArgb)){
                using(var g=Graphics.FromImage(strip))g.DrawImage(frame,new Rectangle(0,0,strip.Width,strip.Height),region,GraphicsUnit.Pixel);
                foreach(var hit in Recognize(strip,true)){
                    if(!hit.Id.StartsWith("omenof") || !Currency(hit.Text,out name,out count,out bare))continue;
                    var bounds=new RectangleF(region.Left+hit.Box.Left/2,region.Top+hit.Box.Top/2,hit.Box.Width/2,hit.Box.Height/2);
                    if(Math.Abs(bounds.Left-line.Box.Left)>em || Math.Abs(bounds.Top-line.Box.Top)>.6*em)continue;
                    lines[i]=new Label(hit.Text,bounds);
                    break;
                }
            }
        }
        return Collect(lines,pointer,frame.Height,ignored,hoverArea,watch.ElapsedMilliseconds);
    }
    static object Frame(bool force){
        var win=GetForegroundWindow();
        uint id;
        if(win==IntPtr.Zero||IsIconic(win)||GetWindowThreadProcessId(win,out id)==0)return new {state="inactive"};
        using(var proc=Process.GetProcessById((int)id)){
            if(!Regex.IsMatch(proc.ProcessName,@"^PathOfExile(?:Steam|_x64Steam|_x64|EGS)?$",RegexOptions.IgnoreCase))
                return new {state="inactive"};
            if(id!=lastPid){
                var folder=Path.GetDirectoryName(proc.MainModule.FileName);
                if(!Regex.IsMatch(folder,@"Path of Exile 2(?:\\|$)",RegexOptions.IgnoreCase))return new {state="inactive"};
                logFile=Path.Combine(folder,"logs","Client.txt");
                lastPid=(int)id;position=0;mapId="";area="unknown";
            }
        }
        Zone();
        if(!force && area!="map")return new {state=area};
        var pt=new Pt();Rect rect;
        if(!GetClientRect(win,out rect)||!ClientToScreen(win,ref pt)||rect.R<600||rect.B<360)return new {state="inactive"};
        int x=rect.R*4/100,y=rect.B*9/100,w=rect.R*87/100,h=rect.B*79/100;
        using(var frame=new Bitmap(w,h,PixelFormat.Format32bppArgb)){
            Pt cursor;
            bool hasPointer=GetCursorPos(out cursor);
            using(var g=Graphics.FromImage(frame)){
                if(win!=GetForegroundWindow())return new {state="inactive"};
                g.CopyFromScreen(pt.X+x,pt.Y+y,0,0,new Size(w,h),CopyPixelOperation.SourceCopy);
                if(win!=GetForegroundWindow())return new {state="inactive"};
                // Ignore the on-screen counter and chat region. Ignore the minimap in the top right.
                g.FillRectangle(Brushes.Black,0,0,Math.Max(205,w*14/100),h*57/100);
                g.FillRectangle(Brushes.Black,0,h*53/100,w*32/100,h);
                g.FillRectangle(Brushes.Black,w*85/100,0,w,h*27/100);
            }
            double scale=Math.Min(1.6,Math.Min(1860.0/w,1080.0/h));
            Dictionary<string,int> labels;
            if(scale>=.85&&scale<=1.22)scale=1;
            PointF? pointer=null;
            if(hasPointer)pointer=new PointF((float)((cursor.X-pt.X-x)*scale),(float)((cursor.Y-pt.Y-y)*scale));
            var ignored=new HashSet<string>();
            if(scale!=1){
                using(var scaled=new Bitmap(frame,new Size((int)(w*scale),(int)(h*scale))))labels=Read(scaled,pointer,ignored);
            }else labels=Read(frame,pointer,ignored);
            if(win!=GetForegroundWindow())return new {state="inactive"};
            return new {state="reading",zone=mapId,inMap=area=="map",labels=labels,ignored=ignored.ToArray()};
        }
    }
    static object Test(){
        var failed=new List<string>();
        foreach(var expected in names.Values){
            foreach(var text in new[]{expected,"3x "+expected,expected+" x3"}){
                string actual;int howMany;bool plain;
                if(!Currency(text,out actual,out howMany,out plain)||actual!=expected||howMany!=(text==expected?1:3))
                    failed.Add(text);
            }
        }
        var sample=new List<Label>();
        foreach(var n in new[]{"0men of Light","2x Ornen 0f Whittling","Omen of Dextral Erasurc","OmenofChance",
            "Level 19 Uncut Skill Gem","Uncut Skill Gem (Lvl. 19)","Uncut Skill Gem 19","Thaumaturgic Flux (Level: 12)",
            "Morrigan's Insight","Oisin's Oath","Zarokh's Reliquary Key: Temporalis","Vaal Orb x0","Omen of",
            "Omen of the","Omen of the Incorrect","Uncut Skill Gem (Level 99)","You sold an Omen of Light","Omen Crest Shield"}){
            sample.Add(new Label(n,RectangleF.Empty));
        }
        var corrections=Collect(sample,null,600,new HashSet<string>());
        var filterLabels=new Dictionary<string,int>();
        using(var frame=new Bitmap(1450,820,PixelFormat.Format32bppArgb)){
            using(var g=Graphics.FromImage(frame))
            using(var font=new Font("Georgia",17,FontStyle.Regular)){
                g.Clear(Color.FromArgb(30,32,44));
                Action<int,string,Color,Color> drop=(y,text,fg,bg)=>{
                    int w=(int)Math.Ceiling(g.MeasureString(text,font).Width)+22;
                    using(var brush=new SolidBrush(bg))g.FillRectangle(brush,725-w/2,y,w,39);
                    using(var brush=new SolidBrush(fg))g.DrawString(text,font,brush,736-w/2,y+5);
                };
                var coral=Color.FromArgb(245,105,90);
                drop(45,"Omen of Light",Color.Red,Color.White);
                drop(138,"Omen of Whittling",Color.Red,Color.White);
                drop(231,"Omen of Amelioration",Color.White,coral);
                drop(324,"Omen of the Hunt",Color.Black,coral);
                drop(417,"Omen of the Liege",Color.Black,Color.FromArgb(240,180,100));
                drop(510,"Iron Rune",Color.White,coral);
                drop(603,"Garukhan's Resolve",Color.Red,Color.White);
                drop(696,"Uncut Skill Gem (Level 19)",Color.White,coral);
            }
            filterLabels=Read(frame,null,new HashSet<string>());
        }
        var found=new Dictionary<string,int>();
        using(var frame=new Bitmap(1350,610,PixelFormat.Format32bppArgb)){
            using(var g=Graphics.FromImage(frame))
            using(var font=new Font("Segoe UI",24,FontStyle.Bold)){
                g.Clear(Color.FromArgb(30,32,44));
                Action<int,string,Color,Color> line=(y,text,fg,bg)=>{
                    using(var brush=new SolidBrush(bg))g.FillRectangle(brush,350,y,(int)Math.Ceiling(g.MeasureString(text,font).Width)+28,55);
                    using(var brush=new SolidBrush(fg))g.DrawString(text,font,brush,364,y+5);
                };
                line(40,"2x Divine Orb",Color.Red,Color.White);
                line(160,"Exalted Orb",Color.Black,Color.Orange);
                line(280,"Chaos Orb",Color.White,Color.FromArgb(245,105,90));
                line(390,"Exalted Orb",Color.Black,Color.Orange);
                line(490,"Map with no currency",Color.White,Color.Black);
            }
            found=Read(frame,null,new HashSet<string>());
        }
        var input=new List<Label>();
        foreach(var n in new[]{"3x Divine Orb","Divine Orb x2","2× Chaos Orb","1 Exalted Orb","Greater Exalted Orb","Someone wants 99 Divine Orb","Omen of Light"})
            input.Add(new Label(n,RectangleF.Empty));
        var variants=Collect(input,null,610,new HashSet<string>());
        var hovers=new List<object>();
        foreach(string title in new[]{"Exalted Orb","Vaal Orb"}){
            using(var frame=new Bitmap(1440,810,PixelFormat.Format32bppArgb)){
                using(var g=Graphics.FromImage(frame))
                using(var font=new Font("Segoe UI",22,FontStyle.Bold)){
                    g.Clear(Color.FromArgb(27,31,36));
                    g.DrawString("Arcanist's Strongbox",font,Brushes.Gold,420,170);
                    g.DrawString(title,font,Brushes.Wheat,680,360);
                    g.DrawString("3x "+title,font,Brushes.White,400,495);
                    g.DrawString("Divine Orb",font,Brushes.White,1080,660);
                }
                var ignored=new HashSet<string>();
                var drops=Read(frame,new PointF(565,310),ignored);
                hovers.Add(new {title=title,labels=drops,ignored=ignored.ToArray()});
            }
        }
        var mixed=new List<Label>{
            new Label("Vaal Orb",new RectangleF(200,100,110,25)),
            new Label("Stack Size: 6/20",new RectangleF(150,160,160,20)),
            new Label("Exalted Orb",new RectangleF(520,350,140,25)),
            new Label("2x Exalted Orb",new RectangleF(530,410,140,25)),
            new Label("Vaal Orb",new RectangleF(840,330,110,25))
        };
        var guarded=Collect(mixed,new PointF(550,390),900,new HashSet<string>());
        var away=Collect(mixed,new PointF(1180,590),900,new HashSet<string>());
        var memory=new HoverArea();
        var at=new PointF(480,340);
        var covered=new List<Label>{new Label("Strongbox",new RectangleF(390,260,180,22))};
        Collect(covered,at,900,new HashSet<string>(),memory,100);
        covered[0]=new Label("Vaal Orb",new RectangleF(630,190,115,23));
        var hidden=Collect(covered,at,900,new HashSet<string>(),memory,750);
        var expired=Collect(covered,at,900,new HashSet<string>(),memory,3000);
        var omenTrials=new List<string>();
        var sampleNames=names.Values.Where(n=>n.Contains("Omen")).ToArray();
        for(int palette=0;palette<4;palette++)
        for(int start=0;start<sampleNames.Length;start+=8){
            using(var frame=new Bitmap(1450,820,PixelFormat.Format32bppArgb)){
                using(var g=Graphics.FromImage(frame))
                using(var font=new Font("Georgia",17,FontStyle.Regular)){
                    g.Clear(Color.FromArgb(30,32,44));
                    for(int j=0;j<8 && j+start<sampleNames.Length;j++){
                        string s=sampleNames[j+start];
                        int w=(int)Math.Ceiling(g.MeasureString(s,font).Width)+22;
                        int y=45+j*93;
                        var coral=Color.FromArgb(245,105,90);
                        Color bg=palette==0?Color.White:palette==3?Color.FromArgb(240,180,100):coral;
                        Color fg=palette==0?Color.Red:palette==1?Color.White:Color.Black;
                        using(var brush=new SolidBrush(bg))g.FillRectangle(brush,725-w/2,y,w,39);
                        using(var brush=new SolidBrush(fg))g.DrawString(s,font,brush,736-w/2,y+5);
                    }
                }
                var batch=Read(frame,null,new HashSet<string>());
                foreach(var n in sampleNames.Skip(start).Take(8))if(!batch.ContainsKey(n)||batch[n]!=1)omenTrials.Add(palette+" "+n);
                foreach(var n in batch.Keys.Except(sampleNames.Skip(start).Take(8)))omenTrials.Add("extra "+n);
            }
        }
        return new {catalog=names.Count,failed=failed,corrections=corrections,filter=filterLabels,omens=sampleNames.Length,missed=omenTrials,labels=found,variants=variants,hovers=hovers,guarded=guarded,away=away,hidden=hidden,expired=expired};
    }
    [MTAThread] static void Main(string[] args){
        Console.OutputEncoding=new System.Text.UTF8Encoding(false);
        SetThreadDpiAwarenessContext(new IntPtr(-4));
        foreach(var name in File.ReadAllLines(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"loot.txt"))){
            if(name.Length<=3)continue;
            var key=Key(name);
            names[key]=name;
            if(key.StartsWith("omenof"))omens.Add(new KeyValuePair<string,string>(key,name));
            if(!key.Any(Char.IsDigit)){
                var folded=GlyphKey(key);
                glyphs[folded]=glyphs.ContainsKey(folded)?null:name;
            }
        }
        if(args.Length==1&&args[0]=="--test"){Console.WriteLine(json.Serialize(Test()));return;}
        string cmd;
        while((cmd=Console.ReadLine())!=null){
            try{
                if(cmd!="map"&&cmd!="game")break;
                Console.WriteLine(json.Serialize(Frame(cmd=="game")));
            }catch(InvalidOperationException){ Console.WriteLine("{\"state\":\"ocr\"}"); }
            catch(Exception){Console.WriteLine("{\"state\":\"unavailable\"}");}
        }
    }
}
