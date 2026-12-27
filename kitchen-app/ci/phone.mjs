// Plays the phone against the app on the emulated TV, over the real line.
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
const page=readFileSync(process.argv[2],'utf8'), OUT=process.argv[3];
const URL_=page.match(/SUPA_URL='([^']+)'/)[1], KEY=page.match(/SUPA_KEY='([^']+)'/)[1];
const sh=(...a)=>execFileSync('adb',a,{encoding:'utf8',maxBuffer:1<<26}); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const log=(...a)=>{ const t=a.join(' '); console.log(t); appendFileSync(OUT+'/result.txt',t+'\n'); };
const shot=n=>{ writeFileSync(`${OUT}/${n}.png`,execFileSync('adb',['exec-out','screencap','-p'],{maxBuffer:1<<27})); };
const prefs=()=>{ const x=sh('shell','cat','/data/data/online.cohenfamily.shalat/shared_prefs/shalat.xml'); return x.match(/name="key">([a-z0-9]{20})</)[1]; };
let bad=0; const ok=(name,c,more='')=>{ if(!c) bad++; log((c?'OK   ':'BAD  ')+name+(more?'  '+more:'')); };
const db=createClient(URL_,KEY,{auth:{persistSession:false}});
let ch,beat=null,acks=new Map(),beats=0;
async function join(key){ if(ch) await db.removeChannel(ch); beat=null;
  ch=db.channel('kitchen-tv-'+key,{config:{broadcast:{self:false,ack:false}}}).on('broadcast',{event:'beat'},m=>{beat=m.payload;beats++;}).on('broadcast',{event:'ack'},m=>{ const w=acks.get(m.payload.id); if(w) w(m.payload); });
  await new Promise((r,j)=>{ ch.subscribe(s=>{ if(s==='SUBSCRIBED') r(); else log('phone line',s); }); setTimeout(()=>j(new Error('phone could not join')),20000); }); }
const say=(event,payload)=>ch.send({type:'broadcast',event,payload});
async function hello(tries=20){ for(let i=0;i<tries;i++){ beat=null; await say('hello',{}); for(let k=0;k<10&&!beat;k++) await sleep(150); if(beat) return beat; } return null; }
let n=0; async function cmd(name,exp){ const id='t'+(++n)+Math.random().toString(36).slice(2,8), t0=Date.now(); const p=new Promise(r=>{ acks.set(id,r); setTimeout(()=>r(null),11000); }); await say('cmd',{id,name,exp:exp??0}); const a=await p; return a&&{...a,ms:Date.now()-t0}; }
const dummy=()=>sh('logcat','-d','-s','DUMMY:I').split('\n').filter(l=>l.includes('DUMMY')).map(l=>l.replace(/^.*DUMMY *: /,'').trim());
const clear=()=>sh('logcat','-c');
const focus=()=>(sh('shell','dumpsys','window').match(/mCurrentFocus=.*/)||[''])[0];

const key=prefs(); await join(key);
const b=await hello(); ok('the stick app answers over the real line',!!b,JSON.stringify(b)); if(!b){ log('stop'); process.exit(1); }
await sleep(1500); shot('2-phone-connected');
let a=await cmd('netflix'); ok('opens Netflix from the background',a&&a.ok,JSON.stringify(a)+' '+focus());
await sleep(1500); clear();
for(const k of ['right','right','down','left','up','ok']){ a=await cmd(k); ok('press '+k,a&&a.ok&&a.step==='done',a?a.ms+' ms':'no answer'); await sleep(250); }
let d=dummy(); log('  Netflix stand-in got: '+d.join(' | '));
ok('arrows and OK reached the app in front',['DPAD_RIGHT','DPAD_DOWN','DPAD_LEFT','DPAD_UP','DPAD_CENTER'].every(k=>d.some(l=>l.includes('KEY KEYCODE_'+k)))&&d.some(l=>l.includes('CLICK')));
shot('3-netflix'); clear();
const t0=Date.now(); const many=await Promise.all(Array.from({length:12},(_,i)=>cmd(i%2?'left':'right'))); ok('12 fast presses all arrive',many.every(x=>x&&x.ok),`all done after ${Date.now()-t0} ms`);
a=await cmd('right',Date.now()-60000); const skew=Date.now()-b.t; ok('a late press is dropped',a&&a.step==='late',JSON.stringify(a));
a=await cmd('volup'); ok('volume up',a&&a.ok,JSON.stringify(a)); a=await cmd('voldown'); ok('volume down',a&&a.ok,JSON.stringify(a));
a=await cmd('board'); ok('brings the board back over Netflix',a&&a.ok,JSON.stringify(a)+' '+focus()); shot('4-board');
a=await cmd('back'); ok('Back is refused on the board',a&&!a.ok,JSON.stringify(a));
a=await cmd('kanbox'); ok('opens Kan BOX',a&&a.ok,JSON.stringify(a)); a=await cmd('back'); ok('Back works in an app',a&&a.ok,JSON.stringify(a)); await sleep(800); log('  after Back: '+focus());
// the same press twice runs once
clear(); await cmd('netflix'); await sleep(800); clear(); const same='same'+Date.now(); await say('cmd',{id:same,name:'down',exp:0}); await say('cmd',{id:same,name:'down',exp:0}); await sleep(1500);
ok('the same press sent twice runs once',dummy().filter(l=>l.includes('KEY KEYCODE_DPAD_DOWN')).length===1);
// wi-fi drop
sh('shell','svc','wifi','disable'); sh('shell','svc','data','disable'); await sleep(8000); sh('shell','svc','wifi','enable'); sh('shell','svc','data','enable'); const t1=Date.now(); let back=null; while(!back&&Date.now()-t1<120000) back=await hello(1); ok('comes back by itself after the network drops',!!back,`${Math.round((Date.now()-t1)/1000)} s`);
// long rest: quiet when no phone is open
beats=0; await sleep(70000); ok('silent when no phone asks',beats===0,beats+' beats'); ok('still answers after a minute of quiet',!!(await hello(3)));
// new code cuts old phones
sh('shell','am','start','-n','online.cohenfamily.shalat/.MainActivity'); await sleep(2500); shot('5-screen-with-phone'); 
sh('shell','input','keyevent','DPAD_DOWN'); await sleep(300); sh('shell','input','keyevent','DPAD_CENTER'); await sleep(600); shot('6-sure'); sh('shell','input','keyevent','DPAD_CENTER'); await sleep(6000);
const key2=prefs(); ok('a new code is made',key2!==key); ok('the old phone is cut off',(await hello(3))===null); await join(key2); ok('the new code works',!!(await hello(10)));
// restart of the stick app
sh('shell','am','force-stop','online.cohenfamily.shalat'); await sleep(1500); log('  services after force stop: '+sh('shell','settings','get','secure','enabled_accessibility_services').trim());
log(bad?`${bad} PROBLEMS`:'ALL GOOD'); await db.removeAllChannels(); process.exit(bad?1:0);
