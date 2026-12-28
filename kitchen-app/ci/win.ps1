# Runs the installer on a real Windows, with a stand-in for Google's tool, and presses its buttons like a person.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
$Out = "$env:GITHUB_WORKSPACE\out"; $null = New-Item -ItemType Directory -Force $Out, C:\fake
$Folder = "$env:LOCALAPPDATA\ShalatMitbach"
function Say($t) { Write-Host $t; [IO.File]::AppendAllText("$Out\windows.txt", "$t`r`n", [Text.Encoding]::UTF8) }
$script:Bad = 0
function Ok($name, $good, $more = '') { if (-not $good) { $script:Bad++ }; Say ("$(if ($good) { 'OK  ' } else { 'BAD ' }) $name  $more") }
Add-Type -OutputType ConsoleApplication -OutputAssembly C:\fake\adb.exe -TypeDefinition @'
using System; using System.IO; using System.Text;
class P { static string G(string n){ var f="C:\\fake\\"+n; return File.Exists(f)?File.ReadAllText(f).Trim():""; } static void S(string n,string v){ File.WriteAllText("C:\\fake\\"+n,v); }
 static void Main(string[] a){ var s=string.Join(" ",a); File.AppendAllText("C:\\fake\\log.txt",s+"\r\n"); var mode=G("mode"); var o=Console.Out;
  if(s=="devices"){ o.WriteLine("List of devices attached"); o.WriteLine("R5CX1234\tdevice"); if(G("state")=="on") o.WriteLine("adb-TEST (2)._adb-tls-connect._tcp\tdevice"); return; }
  if(s=="mdns services"){ o.WriteLine("List of discovered mdns services"); if(mode=="mdns") o.WriteLine("adb-TEST\t_adb-tls-pairing._tcp\t10.0.0.22:37123"); return; }
  if(a[0]=="pair"){ if(a[1]=="10.0.0.22:37123"&&a[2]=="123456"){ o.WriteLine("Successfully paired to "+a[1]+" [guid=adb-TEST]"); S("state",mode=="mdns"?"on":"paired"); } else { Console.Error.WriteLine("Failed: Unable to start pairing client."); Environment.Exit(1);} return; }
  if(a[0]=="connect"){ if(a[1]=="10.0.0.22:41234"&&G("state")=="paired"){ S("state","on"); o.WriteLine("connected to "+a[1]); } else o.WriteLine("failed to connect to "+a[1]); return; }
  if(s.Contains("getprop ro.product.model")){ o.WriteLine(s.Contains("R5CX")?"SM-S921B":"MiTV-AFMU1"); return; }
  if(s.Contains(" install ")){ o.WriteLine("Performing Streamed Install"); o.WriteLine(File.Exists(a[a.Length-1])?"Success":"adb: failed to stat"); return; }
  if(s.Contains("pm path")){ if(G("installed")=="yes") o.WriteLine("package:/data/app/x/base.apk"); return; }
  if(s.Contains("--es kiosk ")){ var v=a[a.Length-1].Replace('-','+').Replace('_','/'); while(v.Length%4!=0) v+="="; var t=Encoding.UTF8.GetString(Convert.FromBase64String(v)); S("kiosk",t=="ab+c d&1=\u05e9?"?(mode=="deaf"?"silent":"ok"):"wrong"); o.WriteLine("Starting: Intent { cmp=x (has extras) }"); return; }
  if(s.Contains("dumpsys activity service")){ var k=G("kiosk"); o.WriteLine("SERVICE x\r\n  Client:\r\n    shalat v=2 line=true kiosk="+(k==""?"none":k)+" locked=null front= live=: said="+(k=="wrong"?"HTTP/1.1 200 OK {\"status\":\"Error\",\"statustext\":\"Please login\"}":"")); return; }
  if(s.Contains("settings get secure enabled")){ var l=G("list"); o.WriteLine(l==""?"null":l); return; }
  if(s.Contains("settings put secure enabled")){ if(mode!="stubborn") S("list",a[a.Length-1]); return; } } }
'@
function Win { $c = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::NameProperty, 'התקנת שלט המטבח'); [Windows.Automation.AutomationElement]::RootElement.FindFirst('Children', $c) }
function Parts { $w = Win; if (-not $w) { return @() }; @($w.FindAll('Descendants', [Windows.Automation.Condition]::TrueCondition) | Where-Object { -not $_.Current.IsOffscreen }) }
function Texts { @(Parts | ForEach-Object { $_.Current.Name }) -join ' | ' }
function Wait-Text($pattern, $sec = 40) { $end = (Get-Date).AddSeconds($sec); do { try { $t = Texts } catch { $t = '' }; if ($t -match $pattern) { return $true }; Start-Sleep -Milliseconds 200 } while ((Get-Date) -lt $end); Say "   waited for '$pattern', there is: $t"; return $false }
function Type-In($n, $text) { for ($k = 0; $k -lt 40; $k++) { if (@(Parts | Where-Object { $_.Current.ControlType -eq [Windows.Automation.ControlType]::Edit }).Count -gt $n) { break }; Start-Sleep -Milliseconds 200 }; $e = @(Parts | Where-Object { $_.Current.ControlType -eq [Windows.Automation.ControlType]::Edit } | Sort-Object { $_.Current.BoundingRectangle.Top })[$n]; try { $e.GetCurrentPattern([Windows.Automation.ValuePattern]::Pattern).SetValue($text) } catch { $script:Raw = "$($_.Exception.Message)"; $null = [W.N]::SendMessage([IntPtr]$e.Current.NativeWindowHandle, 0xC, [IntPtr]::Zero, $text) } }
function Skip-It { $b = @(Parts | Where-Object { $_.Current.Name -match 'לדלג' -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button })[0]; $b.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); Start-Sleep -Milliseconds 300 }
function Press { for ($k = 0; $k -lt 40; $k++) { if (@(Parts | Where-Object { $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button -and $_.Current.Name -match 'להמשיך|סיום|סגירה' }).Count) { break }; Start-Sleep -Milliseconds 200 }; $b = @(Parts | Where-Object { $_.Current.ControlType -eq [Windows.Automation.ControlType]::Button -and $_.Current.Name -match 'להמשיך|סיום|סגירה' })[0]; $b.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); Start-Sleep -Milliseconds 300 }
Add-Type -Name N -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr h); [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, string l);'
function Close-It {
    $w = Win; $h = [IntPtr]$w.Current.NativeWindowHandle; Say "   window $h class $($w.Current.ClassName) enabled $([W.N]::IsWindowEnabled($h))"
    $x = @(Parts | Where-Object { $_.Current.Name -eq 'Close' })[0]; if ($x) { try { $x.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke() } catch { Say "   X: $($_.Exception.Message)" } }; Start-Sleep 2; if (-not (Win)) { Say '   closed by its X'; return }
    Shot 'x'; $null = [W.N]::PostMessage($h, 0x10, [IntPtr]::Zero, [IntPtr]::Zero); Start-Sleep 2; Say "   after WM_CLOSE there is a window: $([bool](Win))"
}
function Shot($n) { Start-Sleep -Milliseconds 300; $r = (Win).Current.BoundingRectangle; $b = New-Object Drawing.Bitmap([int]$r.Width, [int]$r.Height); $g = [Drawing.Graphics]::FromImage($b); $g.CopyFromScreen([int]$r.X, [int]$r.Y, 0, 0, $b.Size); $b.Save("$Out\w-$n.png"); $g.Dispose(); $b.Dispose() }
function Start-It($file, $mode, $state = '', $list = '', [bool]$fake = $true) {
    Remove-Item C:\fake\log.txt, C:\fake\state, C:\fake\list, C:\fake\kiosk, $Folder -Recurse -Force -ErrorAction SilentlyContinue
    [IO.File]::WriteAllText('C:\fake\mode', $mode); [IO.File]::WriteAllText('C:\fake\state', $state); [IO.File]::WriteAllText('C:\fake\list', $list)
    if ($fake) { $null = New-Item -ItemType Directory -Force "$Folder\platform-tools"; Copy-Item C:\fake\adb.exe "$Folder\platform-tools\adb.exe" }
    Start-Process cmd.exe -ArgumentList "/c `"$file`"" -PassThru
}
function Finish($p) { if (-not $p.WaitForExit(20000)) { Ok 'the window closes' $false; Say ('   ' + (Texts)); Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(adb|cmd|powershell|conhost)' } | ForEach-Object { Say "      $($_.ProcessId) < $($_.ParentProcessId)  $($_.CommandLine)".Substring(0, [Math]::Min(200, "      $($_.ProcessId) < $($_.ParentProcessId)  $($_.CommandLine)".Length)) }; Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq $p.Id -and $_.Name -eq 'powershell.exe' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }; Start-Sleep 1; Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } else { Ok 'closed, and left nothing on the computer' (-not (Test-Path $Folder)) } }
function Log { if (Test-Path C:\fake\log.txt) { Get-Content C:\fake\log.txt } }

[IO.File]::WriteAllText('C:\fake\shalat.apk', 'stand-in'); $here = "$env:GITHUB_WORKSPACE\kitchen-app\installer"
python "$here\build.py" C:\fake\shalat.apk C:\fake\START-test.cmd 'file:///C:/fake/shalat.apk'
$S = 'online.cohenfamily.shalat/online.cohenfamily.shalat.RemoteService'; $Secret = "ab+c d&1=$([char]0x5e9)?"

Say '== the usual way: the stick is found by itself'
$p = Start-It C:\fake\START-test.cmd 'mdns' '' 'com.other/com.other.Svc'
Ok 'asks for the code' (Wait-Text '6 הספרות'); Shot 1; Type-In 0 '12345'; Press; Ok 'too short a code is noticed' (Wait-Text 'בדיוק 6'); Type-In 0 '111111'; Press; Ok 'a wrong code is noticed' (Wait-Text 'לא התקבל'); Shot 2
Type-In 0 '123 456'; Press; Ok 'asks for the password of the kiosk' (Wait-Text 'הסיסמה של הקיוסק'); Shot 3a; Press; Ok 'an empty one is noticed' (Wait-Text 'עוד לא כתבת'); Type-In 0 'wrong'; Press; Ok 'a wrong one is noticed, with the answer of the kiosk' (Wait-Text '(?s)לא התקבלה.*Please login'); Shot 3b
Type-In 0 $Secret; Shot 3c; Press; Ok 'installed' (Wait-Text 'השלט מותקן'); Shot 3; $left = @(Get-ChildItem $Folder -Recurse -File | Where-Object { $_.Extension -ne '.exe' -and [IO.File]::ReadAllText($_.FullName).Contains('ab+c') } | ForEach-Object { $_.Name }); Ok 'the password is not left in the window or in a file' (-not ((Texts) -match 'ab\+c') -and -not $left.Count) "$left"; Say ('   ' + (Texts)); $l = Log; $l | ForEach-Object { Say "      $_" }
Ok 'lets the app update itself' ([bool]($l -match 'REQUEST_INSTALL_PACKAGES allow')); Ok 'the network installation is closed at the end' ($l[-1] -match 'adb_wifi_enabled 0'); Ok 'keeps the other service' ((Get-Content C:\fake\list) -eq "com.other/com.other.Svc:$S"); Ok 'never touches the phone' (-not ($l | Where-Object { $_ -match 'R5CX' -and $_ -notmatch 'getprop' })); Press; Finish $p

Say '== the stick is not found by itself'
$p = Start-It C:\fake\START-test.cmd 'nomdns'
$null = Wait-Text '6 הספרות'; Type-In 0 '123456'; Press; Ok 'asks for the address' (Wait-Text 'IP address &? ?Port'); Shot 4; Type-In 0 '123456'; Type-In 1 '10.0.0.22:37123'; Press; Ok 'asks for the second number' (Wait-Text 'עוד מספר אחד' 60); Shot 5
Type-In 0 '10.0.0.22:41234'; Press; $null = Wait-Text 'הסיסמה של הקיוסק'; Skip-It; Ok 'the password can be skipped, and says what that means' (Wait-Text '(?s)השלט מותקן.*בלי הסיסמה'); Shot 5b; Ok 'switched on' ((Get-Content C:\fake\list) -eq $S); Press; Finish $p

Say '== already connected before, and the switch is refused'
$p = Start-It C:\fake\START-test.cmd 'stubborn' 'on'
Ok 'no code needed, and says how to switch it on' (Wait-Text 'צריך להדליק'); Shot 6; Press; Finish $p

Say '== the evening case: version 1 is on the stick, this computer is already known to it'
[IO.File]::WriteAllText('C:\fake\installed', 'yes'); $p = Start-It C:\fake\START-test.cmd 'mdns' 'on' $S
Ok 'no code needed, straight to the password' (Wait-Text 'הסיסמה של הקיוסק'); Type-In 0 $Secret; Press; Ok 'updated, without a new scan' (Wait-Text '(?s)השלט מעודכן.*אין צורך לסרוק'); Shot 8; Ok 'the service was left as it is' (-not ((Log) -match 'settings put secure enabled')); Press; Finish $p
Say '== the kiosk does not answer'
$p = Start-It C:\fake\START-test.cmd 'deaf' 'on' $S
$null = Wait-Text 'הסיסמה של הקיוסק'; Type-In 0 $Secret; Press; Ok 'says so' (Wait-Text 'לא ענה לבדיקה'); Shot 9; Skip-It; Ok 'and goes on' (Wait-Text '(?s)השלט מעודכן.*בלי הסיסמה'); Press; Finish $p; Remove-Item C:\fake\installed

Say '== closed in the middle'
$p = Start-It C:\fake\START-test.cmd 'nomdns'
$null = Wait-Text '6 הספרות'; Close-It; Finish $p; Ok 'told the tool to stop' ((Log) -contains 'kill-server')

Say '== a changed app file'
[IO.File]::WriteAllText('C:\fake\shalat.apk', 'something else'); $p = Start-It C:\fake\START-test.cmd 'mdns'
Ok 'refuses to install it' (Wait-Text 'משהו לא הסתדר'); Shot 7; Ok 'nothing was sent' (-not (Log)); Press; Finish $p
[IO.File]::WriteAllText('C:\fake\shalat.apk', 'stand-in')

Say '== the final file, with the app from its real address'
python "$here\build.py" "$env:GITHUB_WORKSPACE\kitchen-app\shalat.apk" C:\fake\START-shalat.cmd $env:APPURL; Say ('   file: ' + (Get-FileHash C:\fake\START-shalat.cmd).Hash)
$p = Start-It C:\fake\START-shalat.cmd 'mdns'
$null = Wait-Text '6 הספרות'; Type-In 0 '123456'; Press; $null = Wait-Text 'הסיסמה של הקיוסק'; Type-In 0 $Secret; Press; Ok 'downloaded, checked and installed' (Wait-Text 'השלט מותקן'); Press; Finish $p

Say "== with Google's real tool, and no stick around"
$p = Start-It C:\fake\START-test.cmd 'x' '' '' $false
Ok 'downloads it and asks for the code' (Wait-Text '6 הספרות' 120); Say ('   ' + (& "$Folder\platform-tools\adb.exe" version)[1]); $sig = Get-AuthenticodeSignature "$Folder\platform-tools\adb.exe"; Say "   signature: $($sig.Status) $($sig.SignerCertificate.Subject)"; Say ('   mdns: ' + ((& "$Folder\platform-tools\adb.exe" mdns check 2>&1) -join ' '))
Type-In 0 '123456'; Press; Ok 'says it was not found' (Wait-Text 'לא מצאתי' 60); Close-It; Finish $p; Start-Sleep 1; Ok 'the tool is not left running' (-not (Get-Process adb -ErrorAction SilentlyContinue))

Say '== virus check of the real file'
$mp = "$env:ProgramFiles\Windows Defender\MpCmdRun.exe"; if (Test-Path $mp) { $r = (& $mp -Scan -ScanType 3 -File C:\fake\START-shalat.cmd -DisableRemediation 2>&1) -join ' '; Say "   $LASTEXITCODE  $r" }
Say $(if ($script:Bad) { "$($script:Bad) PROBLEMS" } else { 'ALL GOOD' })
exit 0
