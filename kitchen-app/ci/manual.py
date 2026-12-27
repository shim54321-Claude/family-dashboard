# Turns the service on by hand, only with the arrows, the way a person would do it with the remote.
import subprocess, sys, time, xml.etree.ElementTree as E
OUT=sys.argv[1]; NAME='שלט המטבח'
def sh(*a): return subprocess.run(['adb',*a],capture_output=True).stdout
def key(k,n=.7): sh('shell','input','keyevent',k); time.sleep(n)
def shot(n): open(f'{OUT}/m-{n}.png','wb').write(sh('exec-out','screencap','-p'))
def tree():
    for _ in range(5):
        sh('shell','uiautomator','dump','/sdcard/u.xml')
        try: return E.fromstring(sh('exec-out','cat','/sdcard/u.xml').decode('utf8'))
        except Exception: time.sleep(1)
    return E.Element('none')
def words(n): return [m.get('text') for m in n.iter('node') if m.get('text')]
def focus(r):
    for n in r.iter('node'):
        if n.get('focused')=='true': return words(n), n.get('enabled')
    return [], None
log=open(f'{OUT}/manual.txt','w')
def say(*a): print(*a); print(*a,file=log,flush=True)
steps=0; f=([],None)
for steps in range(40):
    f=focus(tree())
    if NAME in f[0]: break
    key('DPAD_DOWN',.3)
say('found after',steps,'presses down:',f); shot(1); key('DPAD_CENTER',2); r=tree(); say('inside:',words(r),'focus',focus(r)); shot(2)
key('DPAD_CENTER',2); r=tree(); say('after OK:',words(r),'focus',focus(r)); shot(3)
for k in ('DPAD_CENTER','DPAD_DOWN','DPAD_CENTER'):
    now=sh('shell','settings','get','secure','enabled_accessibility_services').decode().strip()
    if 'shalat' in now: break
    key(k,2); r=tree(); say('after',k,':',words(r)[:8],'focus',focus(r))
shot(4); say('switched on by hand:','shalat' in sh('shell','settings','get','secure','enabled_accessibility_services').decode())
