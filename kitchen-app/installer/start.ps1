#==PS==
# Installs the small remote app on the kitchen stick, over the home Wi-Fi.
# On this computer it changes nothing: it downloads two files to a temporary folder and deletes them at the end.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor 3072

$App      = 'online.cohenfamily.shalat'
$Service  = "$App/$App.RemoteService"
$AppUrl   = '@APPURL@'
$AppSum   = '@APPSUM@'
$ToolsUrl = 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip'   # Google's own tool for installing on Android
$Folder   = Join-Path $env:LOCALAPPDATA 'ShalatMitbach'
$Adb      = Join-Path $Folder 'platform-tools\adb.exe'
$env:ADB_MDNS_OPENSCREEN = '1'
$script:Calls = 0
$script:Clicked = $false
$script:Skipped = $false
$script:Report = ''

# ---- the window ----
$form = New-Object System.Windows.Forms.Form
$form.Text = 'התקנת שלט המטבח'
$form.ClientSize = New-Object System.Drawing.Size(640, 424)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.TopMost = $true
$form.RightToLeft = 'Yes'
$form.BackColor = [System.Drawing.Color]::White
function New-Part([string]$Kind, [int]$Top, [int]$Height, [single]$Size, [string]$Style = 'Regular') {
    $part = New-Object "System.Windows.Forms.$Kind"
    $part.SetBounds(30, $Top, 580, $Height)
    $part.Font = New-Object System.Drawing.Font('Segoe UI', $Size, [System.Drawing.FontStyle]$Style)
    $form.Controls.Add($part)
    return $part
}
$head = New-Part 'Label' 24 44 20 'Bold'
$body = New-Part 'Label' 74 132 13
$head.UseMnemonic = $false; $body.UseMnemonic = $false
$code = New-Part 'TextBox' 210 50 22 'Bold'
$place = New-Part 'TextBox' 270 40 16
foreach ($box in $code, $place) { $box.RightToLeft = 'No'; $box.TextAlign = 'Center' }
$next = New-Part 'Button' 326 48 14 'Bold'
$next.FlatStyle = 'Flat'; $next.BackColor = [System.Drawing.Color]::FromArgb(24, 33, 30); $next.ForeColor = [System.Drawing.Color]::White
$next.Add_Click({ $script:Clicked = $true })
$form.AcceptButton = $next
$secret = New-Part 'TextBox' 212 50 20
$secret.UseSystemPasswordChar = $true; $secret.RightToLeft = 'No'; $secret.TextAlign = 'Center'
$skip = New-Part 'Button' 380 34 11
$skip.FlatStyle = 'Flat'; $skip.FlatAppearance.BorderSize = 0; $skip.Text = 'לדלג על הסיסמה'
$skip.Add_Click({ $script:Skipped = $true; $script:Clicked = $true })

function Stop-Here { try { $null = Start-Process -FilePath $Adb -ArgumentList 'kill-server' -WindowStyle Hidden -Wait } catch { }; Clear-Folder; exit 0 }
function Clear-Folder { for ($i = 0; $i -lt 5 -and (Test-Path -LiteralPath $Folder); $i++) { Start-Sleep -Milliseconds 400; Remove-Item -LiteralPath $Folder -Recurse -Force -ErrorAction SilentlyContinue } }
function Wait-Ms([int]$Ms) {
    $end = [DateTime]::UtcNow.AddMilliseconds($Ms)
    do {
        [System.Windows.Forms.Application]::DoEvents()
        if ($form.IsDisposed -or -not $form.Visible) { Stop-Here }
        Start-Sleep -Milliseconds 25
    } while ([DateTime]::UtcNow -lt $end)
}
function Show-Text([string]$Title, [string]$Text) {
    $head.Text = $Title; $body.Text = $Text
    foreach ($part in $code, $place, $next, $secret, $skip) { $part.Visible = $false }
    Wait-Ms 30
}
function Wait-Click([string]$Label) {
    $next.Text = $Label; $next.Visible = $true; $script:Clicked = $false
    while (-not $script:Clicked) { Wait-Ms 40 }
    $next.Visible = $false
}

# ---- Google's tool ----
function Adb([string]$Arguments, [int]$Seconds = 30) {
    $script:Calls++
    $out = Join-Path $Folder "out-$($script:Calls).txt"
    $p = Start-Process -FilePath $env:ComSpec -ArgumentList "/c `"`"$Adb`" $Arguments > `"$out`" 2>&1`"" -WindowStyle Hidden -PassThru
    $end = [DateTime]::UtcNow.AddSeconds($Seconds)
    while (-not $p.HasExited -and [DateTime]::UtcNow -lt $end) { Wait-Ms 40 }
    if (-not $p.HasExited) { $null = Start-Process -FilePath "$env:SystemRoot\System32\taskkill.exe" -ArgumentList "/pid $($p.Id) /t /f" -WindowStyle Hidden -Wait }
    if (-not (Test-Path -LiteralPath $out)) { return '' }
    $file = [IO.File]::Open($out, 'Open', 'Read', 'ReadWrite')
    try { return (New-Object IO.StreamReader($file, [Text.Encoding]::UTF8)).ReadToEnd().Trim() } finally { $file.Dispose() }
}
function Get-File([string]$Url, [string]$To) {
    $task = (New-Object Net.WebClient).DownloadFileTaskAsync($Url, $To)
    while (-not $task.IsCompleted) { Wait-Ms 60 }
    if ($task.IsFaulted) { throw $task.Exception.GetBaseException() }
}
# What the app on the stick says about the kiosk: ok, wrong, silent, none, or nothing while it is still starting
function Get-Kiosk { $script:Report = Adb "-s `"$stick`" shell dumpsys activity service $Service" 10; if ($script:Report -match 'shalat v=\d+ .*kiosk=(\w+)') { return $Matches[1] } }
function Wait-Kiosk([int]$Seconds) {
    $end = [DateTime]::UtcNow.AddSeconds($Seconds)
    do { $state = Get-Kiosk; if ($state -and $state -ne 'new') { return $state }; Wait-Ms 700 } while ([DateTime]::UtcNow -lt $end)
}
# The stick, if it is connected. Only a Xiaomi TV device is accepted, never a phone or another computer
function Get-Stick {
    foreach ($line in (Adb 'devices') -split "`r?`n") {
        if ($line -match '^(.+?)\s+device\s*$') {
            $id = $Matches[1]
            if ((Adb "-s `"$id`" shell getprop ro.product.model" 10) -match '^MiTV') { return $id }
        }
    }
}
function Find-Address([string]$Kind) {
    $m = [regex]::Match((Adb 'mdns services' 10), "_adb-tls-$Kind\._tcp\.?\s+(\d+\.\d+\.\d+\.\d+:\d+)")
    if ($m.Success) { return $m.Groups[1].Value }
}

try {
    $form.Show(); $form.Activate()
    Show-Text 'רגע, מכין את ההתקנה' 'מוריד מגוגל את הכלי שמתקין אפליקציות על הסטיק. זה לוקח פחות מדקה.'
    $null = New-Item -ItemType Directory -Force -Path $Folder
    if (-not (Test-Path -LiteralPath $Adb)) {
        $zip = Join-Path $Folder 'tools.zip'
        Get-File $ToolsUrl $zip
        Expand-Archive -LiteralPath $zip -DestinationPath $Folder -Force
        $sign = Get-AuthenticodeSignature -LiteralPath $Adb
        if ($sign.Status -ne 'Valid' -or $sign.SignerCertificate.Subject -notmatch 'O=Google LLC') { throw 'The tool is not signed by Google' }
    }
    $apk = Join-Path $Folder 'shalat.apk'
    Get-File $AppUrl $apk
    if ((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne $AppSum) { throw 'The app file is not the expected one' }
    Show-Text 'מחפש את הסטיק' 'המחשב והסטיק צריכים להיות על אותו Wi-Fi.'
    $null = Adb 'start-server'
    $stick = $null
    for ($i = 0; $i -lt 4 -and -not $stick; $i++) { Wait-Ms 1200; $stick = Get-Stick }

    $again = ''
    $askPlace = $false
    while (-not $stick) {
        $text = $again + 'כתוב כאן את 6 הספרות שמופיעות עכשיו בטלוויזיה.'
        if ($askPlace) { $text += "`nבשורה השנייה כתוב את מה שמופיע שם מתחת ל-IP address & Port." }
        Show-Text 'הקוד מהטלוויזיה' $text
        $code.Text = ''; $code.Visible = $true; $place.Visible = $askPlace; $null = $code.Focus()
        Wait-Click 'להמשיך'
        $digits = $code.Text -replace '\D', ''
        $typed = $place.Text -replace '\s', ''
        if ($digits.Length -ne 6) { $again = "צריך בדיוק 6 ספרות.`n"; continue }
        Show-Text 'מתחבר לסטיק' 'עוד כמה שניות.'
        $where = $null
        for ($i = 0; $i -lt 4 -and -not $where; $i++) { $where = Find-Address 'pairing'; if (-not $where) { Wait-Ms 900 } }
        if ($askPlace -and $typed -match '^\d+\.\d+\.\d+\.\d+:\d+$') { $where = $typed }
        if (-not $where) { $askPlace = $true; $again = "לא מצאתי את הסטיק לבד.`n"; continue }
        $answer = Adb "pair $where $digits" 25
        if ($answer -notmatch 'Successfully paired') {
            $askPlace = $true
            $again = "הקוד לא התקבל. סגור את חלון הקוד בטלוויזיה, פתח אותו שוב, וכתוב את הקוד החדש.`n"
            continue
        }
        for ($i = 0; $i -lt 10 -and -not $stick; $i++) {
            Wait-Ms 1200
            $stick = Get-Stick
            if (-not $stick -and $i -gt 1) { $to = Find-Address 'connect'; if ($to) { $null = Adb "connect $to" 10; $stick = Get-Stick } }
        }
        while (-not $stick) {
            Show-Text 'עוד מספר אחד' "הקוד התקבל. עכשיו סגור בטלוויזיה את חלון הקוד.`nבעמוד Wireless debugging מופיע IP address & Port. כתוב אותו כאן."
            $place.Text = ''; $place.Visible = $true; $null = $place.Focus()
            Wait-Click 'להמשיך'
            $typed = $place.Text -replace '\s', ''
            if ($typed -match '^\d+\.\d+\.\d+\.\d+:\d+$') { Show-Text 'מתחבר לסטיק' 'עוד כמה שניות.'; $null = Adb "connect $typed" 10; Wait-Ms 800; $stick = Get-Stick }
        }
    }

    Show-Text 'מתקין על הסטיק' "עוד כמה שניות.`nאם מופיעה שאלה בטלוויזיה, אשר אותה."
    $on = "-s `"$stick`""
    $before = (Adb "$on shell pm path $App" 10) -match 'package:'
    $answer = Adb "$on install -r `"$apk`"" 120
    if ($answer -match 'UPDATE_INCOMPATIBLE') { $null = Adb "$on uninstall $App" 60; $answer = Adb "$on install -r `"$apk`"" 120 }   # an older copy of this same app
    if ($answer -notmatch 'Success') { throw "install: $answer" }
    $null = Adb "$on shell appops set $App ACCESS_RESTRICTED_SETTINGS allow"
    $null = Adb "$on shell appops set $App REQUEST_INSTALL_PACKAGES allow"   # lets the app replace itself with its own next version
    # switch the remote on, and keep whatever other services are already on
    $list = Adb "$on shell settings get secure enabled_accessibility_services"
    if ($list -notmatch '/') { $list = '' }
    if ($list -notmatch [regex]::Escape($App)) {
        $all = (@($list, $Service) | Where-Object { $_ }) -join ':'
        $null = Adb "$on shell settings put secure enabled_accessibility_services $all"
    }
    $null = Adb "$on shell settings put secure accessibility_enabled 1"
    $ready = (Adb "$on shell settings get secure enabled_accessibility_services") -match [regex]::Escape($App)
    $null = Adb "$on shell am start -n $App/.MainActivity"

    # The kiosk's own password. With it a locked kiosk lets the remote open Netflix and the channels. It goes only to the stick
    $kiosk = if ($ready) { Wait-Kiosk 15 }
    $again = ''
    while ($ready -and $kiosk -ne 'ok') {
        Show-Text 'הסיסמה של הקיוסק' ($again + "כתוב את הסיסמה שאיתה אתה נכנס לדף הניהול של הקיוסק. זה לא קוד היציאה שמקלידים בטלוויזיה.`nהיא נשמרת רק על הסטיק. בזכותה נטפליקס והערוצים יעבדו גם כשהמסך נעול.")
        $secret.Text = ''; $secret.Visible = $true; $skip.Visible = $true; $script:Skipped = $false; $null = $secret.Focus()
        Wait-Click 'להמשיך'
        if ($script:Skipped) { break }
        $typed = $secret.Text; $secret.Text = ''
        if (-not $typed) { $again = "עוד לא כתבת סיסמה.`n"; continue }
        Show-Text 'בודק את הסיסמה' 'עוד כמה שניות.'
        $safe = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($typed)).TrimEnd('=').Replace('+', '-').Replace('/', '_')
        $typed = ''
        $null = Adb "$on shell am start -n $App/.MainActivity --es kiosk $safe"
        Wait-Ms 1200
        $kiosk = Wait-Kiosk 20
        if ($kiosk -eq 'silent') { $again = "הקיוסק לא ענה לבדיקה. אפשר לנסות שוב, או לדלג.`n" }
        elseif ($kiosk -ne 'ok') { $again = "הסיסמה לא התקבלה. נסה שוב.`n" }
        if ($kiosk -ne 'ok' -and $script:Report -match 'said=(\S.*)') { $again += "(הקיוסק ענה: $($Matches[1].Trim().Substring(0, [Math]::Min(60, $Matches[1].Trim().Length))))`n" }
    }
    $null = Adb "$on shell settings put global adb_wifi_enabled 0" 10

    $rest = if ($kiosk -eq 'ok') { '' } else { "`nבלי הסיסמה, כשהמסך נעול ייפתח רק הלוח. אפשר להריץ את הקובץ שוב מתי שנוח." }
    if (-not $ready) { Show-Text 'השלט מותקן, וצריך להדליק אותו' "בטלוויזיה לחץ על `"פתיחת ההגדרות`", בחר `"שלט המטבח`", ואז Enable ואז OK.`nאחר כך חזור אחורה, ויופיע קוד מרובע לסריקה עם הטלפון." }
    elseif ($before) { Show-Text 'השלט מעודכן' "פתח בטלפון את דף השלט, כמו קודם. אין צורך לסרוק שוב את הקוד.`nלחץ שם `"חזרה ללוח`". זה גם נועל את המסך.$rest" }
    else { Show-Text 'השלט מותקן' "עכשיו מופיע בטלוויזיה קוד מרובע.`nפתח את המצלמה בטלפון, כוון אותה לקוד, ולחץ על הקישור שמופיע.$rest" }
    Wait-Click 'סיום'
    $form.Close()
    Stop-Here
} catch {
    $why = $_.Exception.Message
    if ($form.IsDisposed -or -not $form.Visible) { Stop-Here }
    Show-Text 'משהו לא הסתדר' "צלם לי את החלון הזה ונמשיך משם.`n`n$why"
    Wait-Click 'סגירה'
    $form.Close()
    Stop-Here
}
