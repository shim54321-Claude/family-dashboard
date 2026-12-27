// Plays the phone against the app on the emulated TV, over the real line. The code is scanned from the TV's picture.
import { createClient } from '@supabase/supabase-js';
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
const page=readFileSync(process.argv[2],'utf8'), OUT=process.argv[3], APP='online.cohenfamily.shalat';
const URL_=page.match(/SUPA_URL='([^']+)'/)[1], KEY=page.match(/SUPA_KEY='([^']+)'/)[1];
const run=(c,a,o={})=>execFileSync(c,a,{encoding:'utf8',maxBuffer:1<<27,stdio:['ignore','pipe','pipe'],...o});
const sh=(...a)=>run('adb',a), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const log=(...a)=>{ const t=a.join(' '); console.log(t); appendFileSync(OUT+'/result.txt',t+'\n'); };
const shot=n=>writeFileSync(`${OUT}/${n}.png`,run('adb',['exec-out','screencap','-p'],{encoding:'buffer'}));
const scan=n=>{ shot(n); const x=run('zbarimg',['--raw','-q',`${OUT}/${n}.png`]).match(/#h=([a-z0-9]{20})\s/); return x&&x[1]; };
const open=()=>sh('shell','am','start','-W','-n',APP+'/.MainActivity');
let bad=0; const ok=(name,c,more='')=>{ if(!c) bad++; log((c?'OK   ':'BAD  ')+name+(more?'  '+more:'')); };
const db=createClient(URL_,KEY,{auth:{persistSession:false}});
let ch,beat=null,acks=new Map(),beats=0;
async function join(key){ if(ch) await db.removeChannel(ch); beat=null;
  ch=db.channel('kitchen-tv-'+key,{config:{broadcast:{self:false,ack:false}}}).on('broadcast',{event:'beat'},m=>{beat=m.payload;beats++;}).on('broadcast',{event:'ack'},m=>{ const w=acks.get(m.payload.id); if(w) w(m.payload); });
  await new Promise((r,j)=>{ ch.subscribe(s=>{ if(s==='SUBSCRIBED') r(); else log('phone line',s); }); setTimeout(()=>j(new Error('phone could not join')),20000); }); }
const say=(event,payload)=>ch.send({type:'broadcast',event,payload});
async function hello(tries=20){ for(let i=0;i<tries;i++){ beat=null; await say('hello',{}); for(let k=0;k<10&&!beat;k++) await sleep(150); if(beat) return beat; } return null; }
let n=0; async function cmd(name,exp){ const id='t'+(++n)+Math.random().toString(36).slice(2,8), t0=Date.now(); const p=new Promise(r=>{ acks.set(id,r); setTimeout(()=>r(null),11000); }); await say('cmd',{id,name,exp:exp??0}); const a=await p; return a&&{...a,ms:Date.now()-t0}; }
const keys=()=>sh('logcat','-d','-s','DUMMY:I').split('\n').filter(l=>l.includes('DUMMY')).map(l=>l.replace(/^.*DUMMY *: /,'').trim());
const clear=()=>sh('logcat','-b','main','-c');
const focus=()=>((sh('shell','dumpsys','window').match(/mCurrentFocus=.*/)||[''])[0].match(/u0 ([^/} ]+)/)||[,'?'])[1];
async function part(name,f){ log('== '+name); try{ await f(); }catch(e){ bad++; log('BAD  stopped: '+String(e.message||e).slice(0,300)); } }

const key=scan('1-scan'); ok('the code on the TV can be scanned',!!key); if(!key) process.exit(1);
await join(key); const first=await hello(); ok('the stick app answers over the real line',!!first,JSON.stringify(first)); if(!first) process.exit(1);
await part('keys and apps',async()=>{
  await sleep(1500); shot('2-phone-connected'); let a=await cmd('netflix'); ok('opens Netflix from the background',a&&a.ok,JSON.stringify(a)+' '+focus());
  await sleep(1500); clear();
  for(const k of ['right','right','down','left','up','ok']){ a=await cmd(k); ok('press '+k,a&&a.ok&&a.step==='done',a?a.ms+' ms':'no answer'); await sleep(250); }
  const d=keys(); log('  the app in front got: '+d.join(' | '));
  ok('arrows and OK reached the app in front',['DPAD_RIGHT','DPAD_DOWN','DPAD_LEFT','DPAD_UP','DPAD_CENTER'].every(k=>d.some(l=>l.includes('KEY KEYCODE_'+k)))&&d.some(l=>l.includes('CLICK')));
  shot('3-netflix'); const t0=Date.now(); const many=await Promise.all(Array.from({length:12},(_,i)=>cmd(i%2?'left':'right'))); ok('12 fast presses all arrive',many.every(x=>x&&x.ok),`all done after ${Date.now()-t0} ms`);
  a=await cmd('right',Date.now()-60000); ok('a late press is dropped',a&&a.step==='late',JSON.stringify(a));
  a=await cmd('volup'); ok('volume up',a&&a.ok,JSON.stringify(a)); a=await cmd('voldown'); ok('volume down',a&&a.ok,JSON.stringify(a));
  a=await cmd('board'); ok('brings the board back over Netflix',a&&a.ok&&focus()==='de.ozerov.fully',JSON.stringify(a)+' '+focus()); shot('4-board');
  const same=sh('shell','dumpsys','activity','activities').split('\n').filter(l=>/Hist +#/.test(l)&&l.includes('de.ozerov.fully')); ok('only one board is open',new Set(same.map(l=>(l.match(/ActivityRecord\{(\w+)/)||[])[1])).size===1,String(same.length));
  a=await cmd('back'); ok('Back is refused on the board',a&&!a.ok,JSON.stringify(a));
  a=await cmd('kanbox'); ok('opens Kan BOX',a&&a.ok,JSON.stringify(a)); a=await cmd('back'); ok('Back works in an app',a&&a.ok,JSON.stringify(a)); await sleep(1000); log('  after Back: '+focus());
  await cmd('netflix'); await sleep(800); clear(); const id='same'+Date.now(); await say('cmd',{id,name:'down',exp:0}); await say('cmd',{id,name:'down',exp:0}); await sleep(1500);
  ok('the same press sent twice runs once',keys().filter(l=>l.includes('KEY KEYCODE_DPAD_DOWN')).length===1);
});
await part('the real phone page',async()=>{
  const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}); const c=await b.newContext({viewport:{width:390,height:700},deviceScaleFactor:2,hasTouch:true,isMobile:true,locale:'he-IL'}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  await p.goto('http://localhost:8123/kitchen-test/#h='+key); await p.waitForFunction(()=>/מחוברים/.test(document.getElementById('navBig').textContent),null,{timeout:20000}); const say=async()=>(await p.innerText('#navBig'))+' / '+(await p.innerText('#stateSmall')); log('  '+await say());
  const top=async()=>(await p.locator('#log li').first().locator('b,span').allInnerTexts()).join(' | ');
  await p.tap('[data-do=netflix]'); await sleep(2500); log('  '+await top()+'  '+await say()); ok('page: Netflix opens',focus()==='com.netflix.ninja'); clear();
  for(const k of ['down','right','ok']){ await p.tap(`[data-do=${k}]`); await sleep(400); } log('  '+await top()); const d=keys(); ok('page: arrows reach the app',d.some(l=>l.includes('DPAD_DOWN'))&&d.some(l=>l.includes('CLICK')),d.join(' | '));
  await p.tap('[data-do=volup]'); await sleep(600); log('  '+await top()); await p.screenshot({path:OUT+'/7-page.png',fullPage:true});
  await p.tap('[data-do=board]'); await sleep(2500); log('  '+await top()+'  '+await say()); ok('page: back to the board',focus()==='de.ozerov.fully'); ok('page: arrows are off on the board',await p.isDisabled('[data-do=ok]')); ok('page: no script errors',!errs.length,errs.join(' ')); await b.close();
});
await part('network drop',async()=>{
  sh('shell','svc','wifi','disable'); await sleep(8000); ok('really cut',(await hello(1))===null); sh('shell','svc','wifi','enable');
  const t=Date.now(); let r=null; while(!r&&Date.now()-t<120000) r=await hello(1); ok('comes back by itself',!!r,`${Math.round((Date.now()-t)/1000)} s`);
});
await part('sleep and wake',async()=>{ sh('shell','input','keyevent','SLEEP'); await sleep(6000); sh('shell','input','keyevent','WAKEUP'); const t=Date.now(); let r=null; while(!r&&Date.now()-t<60000) r=await hello(1); ok('answers after waking',!!r,`${((Date.now()-t)/1000).toFixed(1)} s`); });
await part('quiet when nobody asks',async()=>{ await sleep(16000); beats=0; await sleep(55000); ok('silent without a phone',beats===0,beats+' beats'); ok('still answers after that',!!(await hello(3))); });
await part('restart of the stick',async()=>{
  sh('reboot'); await sleep(15000); sh('wait-for-device'); const t=Date.now(); while(sh('shell','getprop','sys.boot_completed').trim()!=='1'&&Date.now()-t<240000) await sleep(2000);
  const t1=Date.now(); let r=null; while(!r&&Date.now()-t1<120000) r=await hello(1); ok('works after a restart without touching it',!!r,`${Math.round((Date.now()-t1)/1000)} s after boot  `+JSON.stringify(r)); await sleep(5000); const a=await cmd('netflix'); ok('opens an app after the restart',a&&a.ok,JSON.stringify(a));
});
await part('a new code cuts the old phones',async()=>{
  open(); await sleep(3000); await hello(1); await sleep(1200); shot('5-screen-with-phone'); sh('shell','input','keyevent','DPAD_DOWN'); await sleep(400); sh('shell','input','keyevent','DPAD_CENTER'); await sleep(700); shot('6-sure'); sh('shell','input','keyevent','DPAD_CENTER'); await sleep(5000);
  const k2=scan('6b-new-code'); ok('a new code is shown',!!k2&&k2!==key); ok('the old phone is cut off',(await hello(3))===null); if(k2){ await join(k2); ok('the new code works',!!(await hello(10))); }
});
const crash=sh('logcat','-b','crash','-d').split('\n').filter(l=>/shalat|Exception/.test(l)); ok('the app never crashed',!crash.length,crash.slice(0,6).join('\n   '));
log(bad?`${bad} PROBLEMS`:'ALL GOOD'); await db.removeAllChannels(); process.exit(bad?1:0);
