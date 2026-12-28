# Walks the TV's own settings to wireless debugging, writes down the exact names in English and in Hebrew,
# then pairs like the laptop will and runs the installer's commands over that connection.
import subprocess, sys, time, re, xml.etree.ElementTree as E
OUT,APK=sys.argv[1],sys.argv[2]; P='online.cohenfamily.shalat'
log=open(f'{OUT}/menus.txt','w')
def say(*a): print(*a,flush=True); print(*a,file=log,flush=True)
def adb(*a,t=40):
    try: r=subprocess.run(['adb',*a],capture_output=True,timeout=t); return (r.stdout+r.stderr).decode('utf8','replace').strip()
    except subprocess.TimeoutExpired: return 'TIMEOUT'
S=lambda *a:adb('-s','emulator-5554',*a)
def key(k,n=.35): S('shell','input','keyevent',k); time.sleep(n)
def shot(n): open(f'{OUT}/s-{n}.png','wb').write(subprocess.run(['adb','-s','emulator-5554','exec-out','screencap','-p'],capture_output=True).stdout)
def tree():
    for _ in range(5):
        S('shell','uiautomator','dump','/sdcard/u.xml'); x=subprocess.run(['adb','-s','emulator-5554','exec-out','cat','/sdcard/u.xml'],capture_output=True).stdout
        try: return E.fromstring(x.decode('utf8'))
        except Exception: time.sleep(1)
    return E.Element('none')
def words(n): return [m.get('text') for m in n.iter('node') if m.get('text')]
def focus():
    for n in tree().iter('node'):
        if n.get('focused')=='true': return words(n)
    return []
def go(*names,n=45):
    last=None; same=0; seen=[]
    for _ in range(n):
        f=focus()
        if any(x.lower() in ' '.join(f).lower() for x in names): return f
        same=same+1 if f==last else 0; last=f
        if not seen or seen[-1]!=f[:1]: seen.append(f[:1])
        if same>3: break
        key('DPAD_DOWN')
    say('   NOT FOUND',names,'passed',seen); return None
def page(name): time.sleep(1.2); w=words(tree()); say(f'[{name}]',' | '.join(w)); shot(name); return w
def walk(tag,build,system,about,dev,wireless):
    S('shell','am','force-stop','com.android.tv.settings'); S('shell','am','start','-W','-a','android.settings.SETTINGS'); time.sleep(3); page(tag+'-1-settings')
    f=go(*system); say('  ->',f); key('DPAD_CENTER',1.5); page(tag+'-2-system')
    f=go(*about); say('  ->',f); key('DPAD_CENTER',1.5); page(tag+'-3-about')
    f=go(*build); say('  ->',f)
    if f:
        for _ in range(7): key('DPAD_CENTER',.25)
    page(tag+'-4-after-7'); key('BACK',1.2); f=go(*dev); say('  ->',f); key('DPAD_CENTER',1.5); page(tag+'-5-developer')
    f=go(*wireless); say('  ->',f); shot(tag+'-6-wireless-row'); key('DPAD_CENTER',2); return page(tag+'-7-wireless')
S('shell','svc','wifi','enable'); time.sleep(4); S('shell','am','start','-W','-a','android.settings.SETTINGS'); time.sleep(3); go('Network & Internet'); key('DPAD_CENTER',5); page('en-0-network'); f=go('AndroidWifi'); say('  ->',f); key('DPAD_CENTER',3); page('en-0-saved'); f=go('Connect',n=3); say('  ->',f); key('DPAD_CENTER',12); page('en-0-wifi'); say(S('shell','cmd','wifi','status')[:200])
S('shell','settings','put','global','development_settings_enabled','0')
w=walk('en',['Android TV OS build','Build'],['System','Device Preferences'],['About'],['Developer options'],['Wireless debugging'])
f=go('Enabled'); say('  ->',f); key('DPAD_CENTER',3); page('en-8-after-switch'); say('  focus',focus())
f=go('Allow',n=6) ; say('  ->',f)
if f: key('DPAD_CENTER',3)
page('en-9-on'); say('  focus',focus()); f=go('Pair device with pairing code','pairing code'); say('  ->',f); key('DPAD_CENTER',3); w=page('en-10-code'); text=' '.join(w)
say('wireless debugging is',S('shell','settings','get','global','adb_wifi_enabled'))
m=re.search(r'\b(\d{6})\b',text); q=re.search(r'\d+\.\d+\.\d+\.\d+:(\d+)',text); say('code',bool(m),'port',bool(q))
if m and q:
    say(S('forward','tcp:40111','tcp:'+q[1])); say('pair:',adb('pair','localhost:40111',m[1])); time.sleep(2); w=page('en-11-paired'); a=re.findall(r'\d+\.\d+\.\d+\.\d+:(\d+)',' '.join(w)); say('ports on the page',a)
    if a:
        S('forward','tcp:40112','tcp:'+a[0]); say(adb('connect','localhost:40112')); time.sleep(2); say(adb('devices')); T=lambda *x:adb('-s','localhost:40112',*x)
        say('model:',T('shell','getprop','ro.product.model')); say('install:',T('install','-r',APK,t=120)); say('allow:',T('shell','appops','set',P,'ACCESS_RESTRICTED_SETTINGS','allow'))
        say('list before:',T('shell','settings','get','secure','enabled_accessibility_services')); T('shell','settings','put','secure','enabled_accessibility_services',f'{P}/{P}.RemoteService'); T('shell','settings','put','secure','accessibility_enabled','1'); say('list after:',T('shell','settings','get','secure','enabled_accessibility_services'))
        say('open:',T('shell','am','start','-n',P+'/.MainActivity')); time.sleep(6); shot('en-12-app'); say('switch off:',T('shell','settings','put','global','adb_wifi_enabled','0')); time.sleep(3); say(adb('devices'))
S('shell','cmd','locale','set-app-locales','com.android.tv.settings','--locales','iw-IL'); S('shell','settings','put','global','development_settings_enabled','0'); time.sleep(1)
walk('he',['Build'],['מערכת','העדפות מכשיר'],['מידע','פרטים','אודות','על '],['למפתחים','מפתח'],['ניפוי באגים אלחוטי','אלחוטי'])
