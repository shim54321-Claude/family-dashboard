// What the kiosk tests share.
import { L, sh, sleep, focus, cmd, dump, APP } from './lib.mjs';
export const PASS='ab+c d&1=ש', b64=t=>Buffer.from(t,'utf8').toString('base64url'), FULLY='de.ozerov.fully', NET='com.netflix.ninja';
export const uid=(sh('shell','dumpsys','package',APP).match(/(?:userId|appId)=(\d+)/)||[])[1];
const uidOf=p=>(sh('shell','dumpsys','package',p).match(/(?:userId|appId)=(\d+)/)||[])[1];
export const sounding=(of=uid)=>sh('shell','dumpsys','audio').split('\n').filter(l=>/AudioPlaybackConfiguration/.test(l)&&l.includes(`u/pid:${of}/`)&&/state:started/.test(l)).length;
export const KAN='com.applicaster.il.ch1', uidNet=uidOf(NET), uidKan=uidOf(KAN);
// like the app's own key on the remote of the TV: it does not go through the phone
export const key=(app,...more)=>sh('shell','am','start','-n',app+(app===FULLY?'/dummy.Fully':'/dummy.Dummy'),...more);
// how long until the board is back in front
export const back=async(most=20)=>{ const t=Date.now(); await sleep(300); while(Date.now()-t<most*1000){ if(focus()===FULLY){ await sleep(400); if(focus()===FULLY) return ((Date.now()-t-400)/1000).toFixed(1)+' s'; } await sleep(100); } return null; };
export const count=()=>Number((dump().match(/closed=(\d+)/)||[0,-1])[1]);
export const fully=(q,p=PASS)=>sh('shell',`printf '${('GET /?'+q+'&type=json&password='+encodeURIComponent(p)).replace(/%/g,'%%')} HTTP/1.0\\r\\n\\r\\n' | nc 127.0.0.1 2323`).replace(/[\s\S]*?\r?\n\r?\n/,'').replace(/\s+/g,' ').slice(0,200);
export const state=()=>JSON.stringify({kiosk:L.beat&&L.beat.kiosk,locked:L.beat&&L.beat.locked,live:L.beat&&L.beat.live,liveState:L.beat&&L.beat.liveState,front:L.beat&&L.beat.front});
export const live=(arg,most=62000)=>cmd('live',{arg,most});
export const stays=async(app,s=5)=>{ for(let i=0;i<s*2;i++){ await sleep(500); if(focus()!==app) return false; } return true; };

