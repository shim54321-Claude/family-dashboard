"""Runs live.js the way the app on the stick does (version 3 every second, with "fast" like version 4: every 0.3 seconds. While playing every 4), on a slowed-down browser,
against pretend channel pages. Checks: it plays with sound, fills the screen, nothing else of the page is seen, and nobody pauses it."""
import json, sys, threading, time, http.server, functools, os, io
from playwright.sync_api import sync_playwright
from PIL import Image
ROOT='/home/claude/tv/repo/kitchen-app'; OUT='/tmp/live2'; os.makedirs(OUT,exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
    def handle(self):
        try: super().handle()
        except (ConnectionError,BrokenPipeError): pass
for port in (8123,8124):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),functools.partial(H,directory=ROOT+'/ci/live')); threading.Thread(target=s.serve_forever,daemon=True).start()
JS=open(sys.argv[2] if len(sys.argv)>2 and sys.argv[2].endswith('.js') else ROOT+'/live.js',encoding='utf-8').read()
slow=float(sys.argv[1]) if len(sys.argv)>1 else 1
B='http://127.0.0.1:8123/'
pages=[('kan',{'url':B+'kan.html'},14),('mako-frame',{'url':B+'mako.html'},20),('ad13',{'url':B+'ad13.html'},22),('slow13',{'url':B+'slow13.html','start':'.playkit-pre-playback-play-overlay'},45),('stall12',{'url':B+'stall12.html'},45),('dead',{'url':B+'stall12.html#dead'},40),('dead-late',{'url':B+'stall12.html#late'},112),('ad14',{'url':B+'ad14.html'},36),('ad14-plain',{'url':B+'ad14.html#plain'},30),('ad14-ask',{'url':B+'ad14.html#ask'},46),('ad14-dead',{'url':B+'ad14.html#dead'},62),('none',{'url':B+'none.html'},30)]
pages[-1:-1]=[('self12',{'url':B+'self12.html','self':True,'start':'.playIcon','again':'#backToLiveButton button'},40),('self12-icon',{'url':B+'self12.html#icon','self':True,'start':'.playIcon','again':'#backToLiveButton button'},45),('self12-pause',{'url':B+'self12.html#pause','self':True,'start':'.playIcon','again':'#backToLiveButton button'},60),('self12-ad',{'url':B+'self12.html#ad','self':True,'start':'.playIcon','again':'#backToLiveButton button'},60)]
SOUND="[...document.querySelectorAll('video')].some(v=>!v.paused&&!v.muted&&v.readyState>1)&&!(window.stalled&&window.stalled())"
LOOK=.3 if 'fast' in sys.argv else 1
if 'bare' in sys.argv: pages=[(n,{'url':c['url']},t) for n,c,t in pages]   # as the list was before
only=[x for x in sys.argv[2:] if not x.endswith('.js') and x not in ('bare','fast')]; bad=0
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required','--no-proxy-server'])
    for name,c,T in pages:
        if only and name not in only: continue
        pg=b.new_context(viewport={'width':960,'height':539},has_touch=True).new_page(); er=[]; pg.on('pageerror',lambda e:er.append(str(e)[:200])); pg.goto(c['url'])
        cdp=pg.context.new_cdp_session(pg); cdp.send('Emulation.setCPUThrottlingRate',{'rate':slow})
        log=[]; seen=[]; told=''; res=None; began=time.time(); cost=[]; last={}; playing=False; n=0; hidden=0
        time.sleep(.4 if LOOK<1 else 1.5)
        while time.time()-began<T:
            n+=1; music=False
            for f in pg.frames:
                try: music=music or f.evaluate(SOUND)
                except Exception: pass
            t0=time.time()
            try: r=json.loads(pg.evaluate("(function(){const t=performance.now();try{"+JS+"\nconst r=JSON.parse(shalat("+json.dumps({'n':n,'age':int((t0-began)*1000),'music':music,'tell':res is None,'ch':c})+"));r.ms=performance.now()-t;return JSON.stringify(r)}catch(e){return JSON.stringify({s:'err',note:String(e.stack)})}})()"))
            except Exception:   # the page is just being loaded again
                time.sleep(.3); continue
            cost.append(r.get('ms',0)); log.append(r['s'][0]); last=r; told=told or r.get('how','')
            if r.get('stage') and r['stage'] not in [s for s,_ in seen]: seen.append((r['stage'],time.time()-began))
            if r['s']=='err': print(r); bad+=1; break
            if r['s']=='tap': pg.touchscreen.tap(r['x']*960,r['y']*539)
            if r['s']=='play': playing=True; at=time.time(); res=res or round(time.time()-began,1)
            elif playing and time.time()-at>15: playing=False
            time.sleep(4 if playing else LOOK)
        fill=pg.evaluate("()=>{const e=document.querySelector('[data-shalat]'); if(!e) return null; const r=e.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom].map(Math.round)}")
        still=any(f.evaluate(SOUND) for f in pg.frames)
        im=Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); im.save(f'{OUT}/{name}.png')
        pink=sum(1 for p in im.resize((240,135)).get_flattened_data() if abs(p[0]-255)<9 and abs(p[1]-106)<9 and abs(p[2]-61)<9)/(240*135)
        clicks=pg.evaluate("window.clicks?window.clicks():null"); loads=pg.evaluate("window.loads?window.loads():null")
        ok=(res is not None and still and fill and abs(fill[0])<8 and abs(fill[2]-960)<8 and pink<.002 and (clicks is None or clicks<=(0 if name.startswith('ad14') else 1+(name=='self12-pause')))) if name!='none' else res is None
        ok=ok and (loads is None or loads==(2 if name in ('dead','dead-late','ad14-dead') else 1))
        bad+=not ok or bool(er)
        cost.sort(); stages=[]
        for s,w in seen: stages.append(f'{s} {w:.1f}')
        print('OK ' if ok else 'BAD',name.ljust(11),__import__('re').sub(r'(.)\1{5,}',lambda m:m[1]+str(len(m[0]))+' ',''.join(log)),'| started',res,'| stages',', '.join(stages),'| from',told,'| fill',fill,'| sound',still,'| other things seen %.1f%%'%(pink*100),'| presses',clicks,'| loads',loads,'| ms per look: middle %.0f, worst %.0f'%(cost[len(cost)//2],cost[-1]),'|',last.get('note','')[:200],er or '')
        pg.context.close()
    b.close()
print('ALL GOOD' if not bad else f'{bad} PROBLEMS')
