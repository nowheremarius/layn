using System;
using System.IO;
using System.Reflection;
using System.Globalization;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Markup;
using Microsoft.Win32;

class Setup : Window {
    const string Key = @"Software\40307b2d-2981-553e-bbea-70554401ce08";
    static readonly Assembly Assembly = typeof(Setup).Assembly;
    static readonly string Version = Assembly.GetName().Version.ToString(3);
    readonly Grid view;
    readonly TranslateTransform offset = new TranslateTransform();
    readonly TranslateTransform arrow = new TranslateTransform();
    readonly RotateTransform rotation = new RotateTransform();
    bool ru = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="ru";
    bool expanded, busy, done;
    string error, folder;
    T Get<T>(string id) where T:FrameworkElement {return (T)view.FindName(id);}
    Button Btn(string id){return Get<Button>(id);}
    TextBlock Text(string id){return Get<TextBlock>(id);}
    string L(string a,string b){return ru?a:b;}
    bool All {get{return Get<CheckBox>("Everyone").IsChecked==true;}}
    static string Existing(bool all) {
        using(var sub=(all?Registry.LocalMachine:Registry.CurrentUser).OpenSubKey(Key))
            return sub==null?null:sub.GetValue("InstallLocation") as string;
    }
    void ResetFolder(){
        folder=Existing(All)??Path.Combine(All?Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles):
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs"),"Layn");
        SetLocation();
    }
    void SetLocation(){
        Text("Location").Text=folder;
        Btn("Folder").ToolTip=folder;
    }
    static DoubleAnimation Ease(double from,double to,int ms){
        return new DoubleAnimation(from,to,TimeSpan.FromMilliseconds(SystemParameters.ClientAreaAnimation?ms:1)){
            EasingFunction=new CubicEase{EasingMode=EasingMode.EaseOut}};
    }
    void Sweep(int layer,Point start,Point end,int delay,int duration){
        var mask=new LinearGradientBrush{StartPoint=start,EndPoint=end};
        var tail=new GradientStop(Colors.Black,-.19);
        var tip=new GradientStop(Colors.Transparent,0);
        mask.GradientStops.Add(tail);
        mask.GradientStops.Add(tip);
        Get<Image>("Ink"+layer).OpacityMask=mask;
        var a=new DoubleAnimation(-.19,1.15,TimeSpan.FromMilliseconds(duration));
        var b=new DoubleAnimation(0,1.34,TimeSpan.FromMilliseconds(duration));
        a.BeginTime=b.BeginTime=TimeSpan.FromMilliseconds(delay);
        tail.BeginAnimation(GradientStop.OffsetProperty,a);
        tip.BeginAnimation(GradientStop.OffsetProperty,b);
    }
    void Reveal(){
        if(!SystemParameters.ClientAreaAnimation)return;
        Sweep(2,new Point(.32,1),new Point(.98,.56),0,650);
        Sweep(1,new Point(.94,.63),new Point(.62,.44),465,370);
        Sweep(0,new Point(.61,.47),new Point(1,.17),730,680);
        var body=Get<StackPanel>("Body");
        body.BeginAnimation(OpacityProperty,Ease(0,1,510));
        offset.BeginAnimation(TranslateTransform.YProperty,Ease(208,175,650));
    }
    Setup(){
        using(var xml=Assembly.GetManifestResourceStream("layout")) view=(Grid)XamlReader.Load(xml);
        for(int i=0;i<3;i++){
        var bitmap=new BitmapImage();
        using(var art=Assembly.GetManifestResourceStream("ink"+i)){
            bitmap.BeginInit();bitmap.CacheOption=BitmapCacheOption.OnLoad;bitmap.StreamSource=art;bitmap.EndInit();bitmap.Freeze();
        }
        Get<Image>("Ink"+i).Source=bitmap;
        }
        Title="Layn Setup"; WindowStyle=WindowStyle.None; ResizeMode=ResizeMode.NoResize;
        AllowsTransparency=true;Background=Brushes.Transparent; WindowStartupLocation=WindowStartupLocation.CenterScreen;
        double scale=Math.Min(1,Math.Min((SystemParameters.WorkArea.Width-24)/920,(SystemParameters.WorkArea.Height-24)/556));
        Width=920*scale;Height=556*scale;
        Content=new Viewbox{Child=view};
        Text("Version").Text=Version;
#if PREVIEW
        Text("Version").Text+="   /   PREVIEW";
#endif
        Get<StackPanel>("Body").RenderTransform=offset;
        Get<FrameworkElement>("Arrow").RenderTransform=arrow;
        Get<FrameworkElement>("Chevron").RenderTransform=rotation;
        Btn("Action").MouseEnter+=delegate{arrow.BeginAnimation(TranslateTransform.XProperty,Ease(arrow.X,6,180));};
        Btn("Action").MouseLeave+=delegate{arrow.BeginAnimation(TranslateTransform.XProperty,Ease(arrow.X,0,190));};
        Get<Grid>("Handle").MouseLeftButtonDown+=delegate{DragMove();};
        Btn("Minimize").Click+=delegate{WindowState=WindowState.Minimized;};
        Btn("Exit").Click+=delegate{Close();};
        Closing+=(s,e)=>e.Cancel=busy;
        Btn("Language").Click+=delegate{ru=!ru;Refresh();};
        Get<CheckBox>("Everyone").IsChecked=Existing(false)==null && Existing(true)!=null;
        Get<CheckBox>("Everyone").Click+=delegate{ResetFolder();};
        ResetFolder();
        Btn("Folder").Click+=delegate{
            using(var dlg=new System.Windows.Forms.FolderBrowserDialog()){
                dlg.Description=L("Выберите папку для Layn","Choose a folder for Layn");
                dlg.SelectedPath=folder;
                if(dlg.ShowDialog()!=System.Windows.Forms.DialogResult.OK)return;
                string path=dlg.SelectedPath.TrimEnd('\\');
                folder=String.Equals(Path.GetFileName(path),"Layn",StringComparison.OrdinalIgnoreCase)?path:path+@"\Layn";
                SetLocation();
            }
        };
        Btn("Extra").Click+=delegate{
            if(done){Close();return;}
            error=null; expanded=!expanded; Refresh();
        };
        Btn("Action").Click+=async delegate{
            if(done){
#if !PREVIEW
                try {Process.Start(new ProcessStartInfo(Path.Combine(folder,"Layn.exe")){WorkingDirectory=folder});}
                catch(Exception e){MessageBox.Show(e.Message,Title);return;}
#endif
                Close();return;
            }
            await Install();
        };
        KeyDown+=(s,e)=>{if(e.Key==System.Windows.Input.Key.Escape && !busy){if(expanded){expanded=false;Refresh();}else Close();}};
        Loaded+=delegate{Refresh();Reveal();};
    }

    void Refresh(){
        Btn("Exit").IsEnabled=!busy;
        Btn("Exit").ToolTip=busy?L("Дождитесь окончания установки","Wait for setup to finish"):L("Закрыть","Close");
        Btn("Minimize").ToolTip=L("Свернуть","Minimize");
        Btn("Language").Content=ru?"EN":"RU";
        Btn("Language").IsEnabled=!busy;
        Text("Heading").Text=done?L("Layn установлен","Layn is ready"):busy?L("Устанавливаем Layn","Installing Layn"):
            error!=null?L("Проверьте установку","Check setup"):L("Установка Layn","Install Layn");
        Text("Heading").FontSize=expanded||busy||error!=null?39:47;
        Text("Sub").FontSize=error==null?21:17;
        Text("Sub").Text=error??(done?L("Можно приступать к рисованию","Ready for your first stroke"):
            L("Приложение для рисования","Digital painting for Windows"));
        Text("Label").Text=done?L("Открыть Layn","Open Layn"):error!=null?L("Повторить","Try again"):L("Установить","Install");
        Text("Expand").Text=done?L("Закрыть","Close"):expanded?L("Скрыть параметры","Hide options"):L("Параметры установки","Installation options");
        Text("FolderLabel").Text=L("Папка установки","Installation folder");
        Get<CheckBox>("Desktop").Content=L("Создать ярлык на рабочем столе","Create a desktop shortcut");
        Get<CheckBox>("Everyone").Content=L("Установить для всех пользователей","Install for all users");
        Get<StackPanel>("Bar").Visibility=busy?Visibility.Visible:Visibility.Collapsed;
        Btn("Action").Visibility=Btn("Extra").Visibility=busy?Visibility.Collapsed:Visibility.Visible;
        Btn("Action").Margin=new Thickness(2,expanded?25:46,0,0);
        Get<FrameworkElement>("Chevron").Visibility=done?Visibility.Collapsed:Visibility.Visible;
        var options=Get<StackPanel>("Options");
        if(!expanded && options.Visibility==Visibility.Visible && !busy){
            var shrink=Ease(options.ActualHeight,0,290);
            shrink.Completed+=delegate{if(!expanded)options.Visibility=Visibility.Collapsed;};
            options.BeginAnimation(HeightProperty,shrink);
            options.BeginAnimation(OpacityProperty,Ease(1,0,160));
        }else options.Visibility=expanded?Visibility.Visible:Visibility.Collapsed;
        if(expanded){
            options.BeginAnimation(OpacityProperty,Ease(0,1,360));
            options.BeginAnimation(HeightProperty,Ease(0,151,350));
        }
        rotation.BeginAnimation(RotateTransform.AngleProperty,Ease(rotation.Angle,expanded?180:0,270));
        offset.BeginAnimation(TranslateTransform.YProperty,Ease(offset.Y,expanded?92:busy?195:175,350));
        var ink=Get<Grid>("Ink");
        ink.BeginAnimation(OpacityProperty,Ease(ink.Opacity,expanded?.58:1,340));
    }

    void Phase(string label, double percent){
        Text("Sub").Text=label;
        var fill=Get<Border>("Fill");
        var motion=new TranslateTransform();
        fill.RenderTransform=motion;
        fill.BeginAnimation(WidthProperty,null);
        if(percent>=0) fill.Width=370*percent;
        else{
            fill.Width=120;
            var slide=new DoubleAnimation(-120,370,TimeSpan.FromSeconds(1.35)){RepeatBehavior=RepeatBehavior.Forever};
            if(SystemParameters.ClientAreaAnimation)motion.BeginAnimation(TranslateTransform.XProperty,slide);
        }
    }
    async Task Install(){
        if(busy)return;
        error=null;expanded=false;busy=true;Refresh();
        var copy=L("Подготовка файлов","Preparing files");
        var running=L("Распаковка и настройка приложения","Unpacking and configuring Layn");
        var verify=L("Проверка установки","Checking installation");
        try{
#if PREVIEW
            Phase(copy,0);
            for(int i=1;i<=25;i++){await Task.Delay(32);Phase(copy,i/25.0);}
            Phase(running,-1);await Task.Delay(1850);
            Phase(verify,1);await Task.Delay(470);
#else
            if(Process.GetProcessesByName("Layn").Length!=0)
                throw new InvalidOperationException(L("Закройте Layn и повторите попытку.","Close Layn and try again."));
            if(folder.Length>200 || !Path.IsPathRooted(folder) || folder.IndexOfAny(Path.GetInvalidPathChars())>=0 ||
               (Directory.Exists(folder) && Directory.GetFileSystemEntries(folder).Length>0 &&
                !String.Equals(folder,Existing(All),StringComparison.OrdinalIgnoreCase)))
                throw new InvalidOperationException(L("Выберите пустую папку для установки.","Choose an empty installation folder."));
            var args="/S "+(All?"/allusers":"/currentuser")+(Get<CheckBox>("Desktop").IsChecked==true?"":" --no-desktop-shortcut")+" /D="+folder;
            Phase(copy,0);
            var progress=new Progress<double>(p=>Phase(copy,p));
            bool all=All;
            int result=await Task.Run(()=>RunPackage(args,all,progress,()=>Dispatcher.Invoke(()=>Phase(running,-1))));
            Phase(verify,1);
            string exe=Path.Combine(folder,"Layn.exe");
            if(result!=0 || !File.Exists(exe) || !FileVersionInfo.GetVersionInfo(exe).ProductVersion.StartsWith(Version+"."))
                throw new InvalidOperationException(L("Не удалось установить Layn. Проверьте папку и права доступа.","Setup failed. Check the folder and permissions."));
#endif
            done=true;
        }catch(Exception e){
            error=e is System.ComponentModel.Win32Exception && ((System.ComponentModel.Win32Exception)e).NativeErrorCode==1223
                ?L("Установка отменена.","Installation cancelled."):e.Message;
        }finally{
            busy=false;Refresh();
            Get<StackPanel>("Body").BeginAnimation(OpacityProperty,Ease(0,1,400));
        }
    }

#if !PREVIEW
    static int RunPackage(string args,bool all,IProgress<double> progress,Action ready){
        string dir=Path.Combine(Path.GetTempPath(),"Layn-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        string file=Path.Combine(dir,"Layn-Setup.exe");
        try{
            using(var src=Assembly.GetManifestResourceStream("setup"))
            using(var dst=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                var buf=new byte[1024*1024];
                int n;
                while((n=src.Read(buf,0,buf.Length))>0){
                    dst.Write(buf,0,n);
                    if(progress!=null)progress.Report((double)src.Position/src.Length);
                }
            }
            if(ready!=null)ready();
            using(var guard=File.Open(file,FileMode.Open,FileAccess.Read,FileShare.Read))
            using(var hash=System.Security.Cryptography.SHA256.Create()){
                if(BitConverter.ToString(hash.ComputeHash(guard))!=Payload.Digest)
                    throw new IOException("Invalid Layn package");
                using(var child=Process.Start(new ProcessStartInfo(file,args){
                    WorkingDirectory=dir,UseShellExecute=true,Verb=all?"runas":"open"
                })){
                    child.WaitForExit();return child.ExitCode;
                }
            }
        }finally{
            try{File.Delete(file);Directory.Delete(dir);}catch(IOException){}
        }
    }
#else
    void Shot(string path,Stream movie=null){
        view.UpdateLayout();
        var bitmap=new RenderTargetBitmap(920,556,96,96,PixelFormats.Pbgra32);
        bitmap.Render(view);
        if(movie!=null){
            byte[] data=new byte[920*556*4];
            bitmap.CopyPixels(data,920*4,0);
            movie.Write(data,0,data.Length);
            return;
        }
        var encoder=new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(bitmap));
        using(var file=File.Create(path))encoder.Save(file);
    }
    async void Tour(string dir,bool film){
        try {
            ru=true;Refresh();Reveal();
            var timer=Stopwatch.StartNew();
            int state=0,frame=0;
            using(var movie=film?File.Create(Path.Combine(dir,"clip.bgra")):null)
            while(timer.ElapsedMilliseconds<10000){
                double t=timer.Elapsed.TotalSeconds;
                if(state==0&&t>1.6){Shot(Path.Combine(dir,"home.png"));expanded=true;Refresh();state++;}
                if(state==1&&t>3.1){Shot(Path.Combine(dir,"options.png"));expanded=false;Refresh();state++;}
                if(state==2&&t>4){Btn("Action").RaiseEvent(new RoutedEventArgs(Button.ClickEvent));state++;}
                if(state==3&&t>5.55){Shot(Path.Combine(dir,"install.png"));state++;}
                if(state==4&&done&&t>8.3){Shot(Path.Combine(dir,"done.png"));state++;}
                if(film){
                    Shot(null,movie);frame++;
                }
                await Task.Delay(film?Math.Max(1,(int)(frame*1000.0/30-timer.ElapsedMilliseconds)):45);
            }
            ru=false;Refresh();await Task.Delay(480);Shot(Path.Combine(dir,"en.png"));
            File.WriteAllText(Path.Combine(dir,"frames.txt"),frame.ToString());
        }catch(Exception e){File.WriteAllText(Path.Combine(dir,"failure.txt"),e.ToString());}
        Close();
    }
#endif
    [STAThread] static int Main(string[] args){
        try{
#if !PREVIEW
            if(Array.Exists(args,a=>a=="/S" || a=="--updated")) {
                var raw=Environment.CommandLine;
                int start=raw[0]=='"'?raw.IndexOf('"',1)+1:raw.IndexOf(' ');
                return RunPackage(raw.Substring(start).TrimStart(),false,null,null);
            }
#endif
            var app=new Application();
            var window=new Setup();
#if PREVIEW
            if(args.Length>=1){
                window.ShowActivated=false;window.ShowInTaskbar=false;
                window.WindowStartupLocation=WindowStartupLocation.Manual;
                window.Left=-20000;window.Top=-20000;
                window.ContentRendered+=delegate{window.Tour(args[0],args.Length>1);};
            }
#endif
            return app.Run(window);
        }catch(Exception e){
#if PREVIEW
            if(args.Length>0){File.WriteAllText(Path.Combine(args[0],"failure.txt"),e.ToString());return 1;}
#endif
            MessageBox.Show(e.Message,"Layn Setup");return 1;
        }
    }
}
