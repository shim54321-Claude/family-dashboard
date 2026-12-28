// What the kiosk tests share.
import { L, sh, sleep, focus, cmd, APP } from './lib.mjs';
export const PASS='ab+c d&1=ש', b64=t=>Buffer.from(t,'utf8').toString('base64url'), FULLY='de.ozerov.fully', NET='com.netflix.ninja';
export const uid=(sh('shell','dumpsys','package',APP).match(/(?:userId|appId)=(\d+)/)||[])[1];
export const sounding=()=>sh('shell','dumpsys','audio').split('\n').filter(l=>/AudioPlaybackConfiguration/.test(l)&&l.includes(`u/pid:${uid}/`)&&/state:started/.test(l)).length;
export const fully=(q,p=PASS)=>sh('shell',`printf '${('GET /?'+q+'&type=json&password='+encodeURIComponent(p)).replace(/%/g,'%%')} HTTP/1.0\\r\\n\\r\\n' | nc 127.0.0.1 2323`).replace(/[\s\S]*?\r?\n\r?\n/,'').replace(/\s+/g,' ').slice(0,200);
export const state=()=>JSON.stringify({kiosk:L.beat&&L.beat.kiosk,locked:L.beat&&L.beat.locked,live:L.beat&&L.beat.live,liveState:L.beat&&L.beat.liveState,front:L.beat&&L.beat.front});
export const live=(arg,most=62000)=>cmd('live',{arg,most});
export const stays=async(app,s=5)=>{ for(let i=0;i<s*2;i++){ await sleep(500); if(focus()!==app) return false; } return true; };

