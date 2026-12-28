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
let ch; const acks=new Map(); export const L={beat:null,beats:0};
export async function join(key){ if(ch) await db.removeChannel(ch); L.beat=null;
  ch=db.channel('kitchen-tv-'+key,{config:{broadcast:{self:false,ack:false}}}).on('broadcast',{event:'beat'},m=>{L.beat=m.payload;L.beats++;}).on('broadcast',{event:'ack'},m=>{ if(m.payload.step==='got') return; const w=acks.get(m.payload.id); if(w) w(m.payload); });
  await new Promise((r,j)=>{ ch.subscribe(s=>{ if(s==='SUBSCRIBED') r(); else log('phone line',s); }); setTimeout(()=>j(new Error('phone could not join')),20000); }); }
export const say=(event,payload)=>ch.send({type:'broadcast',event,payload});
export async function hello(tries=20){ for(let i=0;i<tries;i++){ L.beat=null; await say('hello',{}); for(let k=0;k<10&&!L.beat;k++) await sleep(150); if(L.beat) return L.beat; } return null; }
let n=0; export async function cmd(name,{exp=0,arg,text,most=14000}={}){ const id='t'+(++n)+Math.random().toString(36).slice(2,8), t0=Date.now(); const p=new Promise(r=>{ acks.set(id,r); setTimeout(()=>r(null),most); }); await say('cmd',{id,name,arg,text,exp}); const a=await p; return a&&{...a,ms:Date.now()-t0}; }
export const J=a=>a?`${a.ok?'yes':'no'} ${a.step==='done'?'':a.step+' '}"${a.note}" ${a.ms} ms`:'no answer';
export const keys=()=>sh('logcat','-d','-s','DUMMY:I').split('\n').filter(l=>l.includes('DUMMY')).map(l=>l.replace(/^.*DUMMY *: /,'').trim());
export const clear=()=>sh('logcat','-b','main','-c');
export const focus=()=>((sh('shell','dumpsys','window').match(/mCurrentFocus=.*/)||[''])[0].match(/u0 ([^/} ]+)/)||[,'?'])[1];
export const dump=()=>(sh('shell','dumpsys','activity','service',`${APP}/${APP}.RemoteService`).match(/shalat v=.*/)||['(no service)'])[0].trim();
export async function part(name,f){ log('== '+name); try{ await f(); }catch(e){ T.bad++; log('BAD  stopped: '+String(e.message||e).slice(0,400)); } }
export async function end(){ const crash=sh('logcat','-b','crash','-d').split('\n').filter(l=>/shalat|Exception|at online/.test(l)); ok('the app never crashed',!crash.length,crash.slice(0,12).join('\n   ')); log(T.bad?`${T.bad} PROBLEMS`:'ALL GOOD'); await db.removeAllChannels(); process.exit(T.bad?1:0); }
