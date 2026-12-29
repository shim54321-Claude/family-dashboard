// What both tests use: adb, pictures, and a phone on the real line.
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
export const page=readFileSync(process.argv[2],'utf8'), OUT=process.argv[3], APP='online.cohenfamily.shalat', RESULT=process.argv[4]||'result.txt';
const URL_=page.match(/SUPA_URL='([^']+)'/)[1], KEY=page.match(/SUPA_KEY='([^']+)'/)[1];
export const run=(c,a,o={})=>execFileSync(c,a,{encoding:'utf8',maxBuffer:1<<27,stdio:['ignore','pipe','pipe'],...o});
export const sh=(...a)=>run('adb',a), sleep=ms=>new Promise(r=>setTimeout(r,ms));
export const log=(...a)=>{ const t=a.join(' '); console.log(t); appendFileSync(OUT+'/'+RESULT,t+'\n'); };
export const shot=n=>writeFileSync(`${OUT}/${n}.png`,run('adb',['exec-out','screencap','-p'],{encoding:'buffer'}));
export const scan=n=>{ shot(n); try{ const x=run('zbarimg',['--raw','-q',`${OUT}/${n}.png`]).match(/#h=([a-z0-9]{20})\s/); return x&&x[1]; }catch(e){ return null; } };
export const open=(...more)=>sh('shell','am','start','-W','-n',APP+'/.MainActivity',...more);
export const T={bad:0}; export const ok=(name,c,more='')=>{ if(!c) T.bad++; log((c?'OK   ':'BAD  ')+name+(more?'  '+more:'')); };
export const db=createClient(URL_,KEY,{auth:{persistSession:false}});
let ch; const acks=new Map(); export const L={beat:null,beats:0,again:[]};
export async function join(key){ if(ch) await db.removeChannel(ch); L.beat=null;
  ch=db.channel('kitchen-tv-'+key,{config:{broadcast:{self:false,ack:false}}}).on('broadcast',{event:'beat'},m=>{L.beat=m.payload;L.beats++;}).on('broadcast',{event:'again'},m=>L.again.push(m.payload)).on('broadcast',{event:'ack'},m=>{ if(m.payload.step==='got') return; const w=acks.get(m.payload.id); if(w) w(m.payload); });
  await new Promise((r,j)=>{ ch.subscribe(s=>{ if(s==='SUBSCRIBED') r(); else log('phone line',s); }); setTimeout(()=>j(new Error('phone could not join')),20000); }); }
export const say=(event,payload)=>ch.send({type:'broadcast',event,payload});
export async function hello(tries=20){ for(let i=0;i<tries;i++){ L.beat=null; await say('hello',{}); for(let k=0;k<10&&!L.beat;k++) await sleep(150); if(L.beat) return L.beat; } return null; }
let n=0; export async function cmd(name,{exp=0,arg,text,most=14000}={}){ const id='t'+(++n)+Math.random().toString(36).slice(2,8), t0=Date.now(); const p=new Promise(r=>{ acks.set(id,r); setTimeout(()=>r(null),most); }); await say('cmd',{id,name,arg,text,exp}); const a=await p; return a&&{...a,ms:Date.now()-t0}; }
export const J=a=>a?`${a.ok?'yes':'no'} ${a.step==='done'?'':a.step+' '}"${a.note}" ${a.ms===undefined?'':a.ms+' ms'}${a.how?' ['+a.how+']':''}`:'no answer';
export const keys=()=>sh('logcat','-d','-s','DUMMY:I').split('\n').filter(l=>l.includes('DUMMY')).map(l=>l.replace(/^.*DUMMY *: /,'').trim());
export const clear=()=>sh('logcat','-b','main','-c');
export const focus=()=>((sh('shell','dumpsys','window').match(/mCurrentFocus=.*/)||[''])[0].match(/u0 ([^/} ]+)/)||[,'?'])[1];
export const dump=()=>(sh('shell','dumpsys','activity','service',`${APP}/${APP}.RemoteService`).match(/shalat v=.*/)||['(no service)'])[0].trim();
// who has the focus on the TV, and what is written there
export function screen(){ sh('shell','uiautomator','dump','/sdcard/u.xml'); const x=run('adb',['exec-out','cat','/sdcard/u.xml']), stack=[]; let f=null; const all=[];
  for(const m of x.matchAll(/<node ([^>]*?)(\/?)>|<\/node>/g)){ if(m[0]==='</node>'){ stack.pop(); continue; } const n={text:(m[1].match(/ text="([^"]*)"/)||[,''])[1],focus:/ focused="true"/.test(m[1]),in:[]}; if(n.text){ all.push(n.text); for(const p of stack) p.in.push(n.text); } if(n.focus) f=n; if(!m[2]) stack.push(n); }
  return {all,focus:f?[f.text,...f.in].filter(Boolean).join(' / '):''}; }
// the app replaces itself, and the phone says yes to what Google asks on the TV, with its own arrows. Returns the first word of the new version
export async function replace(to){
  const t=Date.now(), time=()=>((Date.now()-t)/1000).toFixed(1)+' s', up=cmd('update',{most:180000}); let v=null, asked=0; const keysUsed=[], NAME={DPAD_DOWN:'down',DPAD_UP:'up',DPAD_LEFT:'left',DPAD_RIGHT:'right',DPAD_CENTER:'ok'};
  const tap=async k=>{ const a=await cmd(NAME[k],{most:5000}); keysUsed.push(NAME[k]+(a&&a.ok?'':' (not accepted: '+J(a)+')')); };
  while(Date.now()-t<180000&&!(v&&v.v===to)){
    if(/vending|packageinstaller|gms/.test(focus())&&asked<4){ asked++; await sleep(1500); let s=screen(); shot('u2-question-'+asked); log(`  ${time()} the TV asks: ${s.all.join(' | ')}   focus: ${s.focus}`);
      for(const want of [/more details/i,/install anyway/i]){ let found=want.test(s.focus); for(const k of ['DPAD_DOWN','DPAD_DOWN','DPAD_DOWN','DPAD_DOWN','DPAD_UP','DPAD_UP','DPAD_UP','DPAD_UP','DPAD_UP','DPAD_UP','DPAD_LEFT','DPAD_RIGHT']){ if(found) break; await tap(k); await sleep(400); s=screen(); found=want.test(s.focus); } log(`   ${want}: ${found?'reached':'not reached'}, focus: ${s.focus}`); if(!found) break; await tap('DPAD_CENTER'); await sleep(1500); if(/more/.test(String(want))){ s=screen(); shot('u3-more'); log('   now: '+s.all.join(' | ')+'   focus: '+s.focus); } }
      log('   pressed on the phone: '+keysUsed.join(', ')); }
    v=await hello(1);
  }
  const r=await Promise.race([up,sleep(200)]); ok(`version ${to} answers, with the same code`,v&&v.v===to,`${time()}  the TV asked ${asked} times  ${J(r)}  ${JSON.stringify(v)}`); return v;
}
export async function part(name,f){ log('== '+name); try{ await f(); }catch(e){ T.bad++; log('BAD  stopped: '+String(e.message||e).slice(0,400)); } }
export async function end(){ const crash=sh('logcat','-b','crash','-d').split('\n').filter(l=>/shalat|Exception|at online/.test(l)); ok('the app never crashed',!crash.length,crash.slice(0,12).join('\n   ')); log(T.bad?`${T.bad} PROBLEMS`:'ALL GOOD'); await db.removeAllChannels(); process.exit(T.bad?1:0); }
