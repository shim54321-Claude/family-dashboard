// The locked kiosk, the channels and the self-update, with stand-ins for Fully, Netflix and the channels' pages.
import { readFileSync } from 'node:fs';
import { T, L, ok, log, run, sh, sleep, shot, scan, open, join, hello, cmd, J, keys, clear, focus, dump, part, end, APP, OUT } from './lib.mjs';
const PASS='ab+c d&1=ש', b64=t=>Buffer.from(t,'utf8').toString('base64url'), FULLY='de.ozerov.fully', NET='com.netflix.ninja';
const uid=(sh('shell','dumpsys','package',APP).match(/(?:userId|appId)=(\d+)/)||[])[1];
const sounding=()=>sh('shell','dumpsys','audio').split('\n').filter(l=>/AudioPlaybackConfiguration/.test(l)&&l.includes(`u/pid:${uid}/`)&&/state:started/.test(l)).length;
const fully=(q,p=PASS)=>sh('shell',`printf '${('GET /?'+q+'&type=json&password='+encodeURIComponent(p)).replace(/%/g,'%%')} HTTP/1.0\\r\\n\\r\\n' | nc 127.0.0.1 2323`).replace(/[\s\S]*?\r?\n\r?\n/,'').replace(/\s+/g,' ').slice(0,200);
const state=()=>JSON.stringify({kiosk:L.beat&&L.beat.kiosk,locked:L.beat&&L.beat.locked,live:L.beat&&L.beat.live,liveState:L.beat&&L.beat.liveState,front:L.beat&&L.beat.front});
const live=(arg,most=62000)=>cmd('live',{arg,most});
const stays=async(app,s=5)=>{ for(let i=0;i<s*2;i++){ await sleep(500); if(focus()!==app) return false; } return true; };

log('WebView: '+(sh('shell','dumpsys','webviewupdate').match(/Current WebView package.*/)||['none'])[0]+'  uid '+uid);
sh('shell','monkey','-p',FULLY,'-c','android.intent.category.LAUNCHER','1'); await sleep(2500); ok('the pretend board is up',focus()===FULLY,focus());
log('  it answers: '+fully('cmd=deviceInfo')); fully('cmd=unlockKiosk'); open(); await sleep(6000);
const key=scan('k1-scan'); ok('the code on the TV can be scanned',!!key); if(!key) await end(); await join(key); let b=await hello(); ok('version 2 answers',b&&b.v===2,JSON.stringify(b));
await part('locked, and no password was typed',async()=>{
  ok('says so',b.kiosk==='none'&&dump().includes('kiosk=none'),dump()); let a=await cmd('lock'); ok('cannot lock without it',a&&!a.ok,J(a)); await cmd('board'); fully('cmd=lockKiosk');
  a=await cmd('netflix'); const s=await stays(NET,3); ok('the locked kiosk throws Netflix out, as on the real stick',!s&&focus()===FULLY,J(a)+' then '+focus());
});
await part('the installer hands over the password',async()=>{
  open('--es','kiosk',b64('wrong one')); await sleep(2500); ok('a wrong one is noticed',dump().includes('kiosk=wrong'),dump()); let a=await cmd('unlock'); ok('and explained on the phone',a&&!a.ok,J(a));
  open('--es','kiosk',b64(PASS)); await sleep(2500); ok('the right one works, with signs, a space and Hebrew',/kiosk=ok locked=true/.test(dump()),dump()); ok('it is not in any report',!dump().includes('ab+c')&&!dump().includes(b64(PASS))); await hello(); log('  '+state());
});
await part('locked, with the password',async()=>{
  await cmd('board'); let a=await cmd('netflix'); ok('Netflix opens and stays',a&&a.ok&&await stays(NET),J(a)+' '+focus()); clear(); await cmd('right'); a=await cmd('ok'); await sleep(300); ok('arrows work in it',keys().some(l=>l.includes('CLICK')),keys().join(' | '));
  a=await cmd('kanbox'); ok('Kan BOX opens over it and stays',a&&a.ok&&await stays('com.applicaster.il.ch1'),J(a)); a=await cmd('board'); ok('the board returns',a&&a.ok&&focus()===FULLY,J(a));
  fully('cmd=deaf'); a=await cmd('netflix'); ok('opens also when the kiosk says yes and does nothing',a&&a.ok&&focus()===NET,J(a)); fully('cmd=deaf'); await cmd('board');
});
await part('channels, while locked',async()=>{
  let a=await live('kan11'); await sleep(1500); shot('k2-kan11'); ok('Kan 11 plays with sound',a&&a.ok&&L.beat.liveState==='playing'&&sounding()>0,J(a)+' '+state()+' players '+sounding()); ok('and stays',await stays(APP)); shot('k3-kan11-later');
  ok('still one player',sounding()===1,String(sounding())); a=await cmd('right'); a=await cmd('volup'); ok('volume works over it',a&&a.ok,J(a));
  a=await live('reshet13'); await sleep(1500); shot('k4-13-ad'); await sleep(6000); shot('k5-13'); ok('13: starts with a press on Play, and goes on after the advert',a&&a.ok&&sounding()===1&&L.beat.liveState==='playing',J(a)+' players '+sounding());
  a=await live('keshet12'); await sleep(2000); shot('k6-12'); log('  the page: '+dump()); ok('12: a player inside a frame of another site',a&&a.ok&&sounding()===1,J(a)+' players '+sounding()); await sleep(9000); ok('it was not paused by a second touch',sounding()===1); await hello(); log('  '+state()+'  '+dump());
  const first=live('hinuchit'); await sleep(700); a=await live('kan11'); const f=await first; ok('a second press replaces the first',f&&!f.ok&&/הוחלף/.test(f.note)&&a&&a.ok,J(f)+' / '+J(a));
  a=await cmd('back'); await sleep(1500); ok('Back returns to the board, and the sound stops',a&&a.ok&&focus()===FULLY&&sounding()===0,J(a)+' '+focus()+' players '+sounding()); await hello(); ok('no channel is reported',L.beat.live==='',state()); shot('k7-board');
  a=await live('now14'); shot('k8-none'); ok('a page without a broadcast is reported with details',a&&!a.ok&&/127\.0\.0\.1:8123\/none\.html/.test(a.note),J(a)); a=await cmd('ok'); log('  OK over it: '+J(a)); await cmd('board');
  a=await live('makan33'); ok('a missing page too',a&&!a.ok,J(a)); a=await live('nosuch'); ok('an unknown channel is refused',a&&!a.ok,J(a)); await cmd('board');
  const p=live('kan11'); await sleep(1200); await cmd('board'); const r=await p; ok('back to the board before it started',r&&!r.ok&&focus()===FULLY,J(r)); await sleep(3000); ok('it does not pop up later',focus()===FULLY&&sounding()===0,focus());
  await live('kan11'); a=await cmd('netflix'); await sleep(1500); ok('from a channel straight to Netflix',a&&a.ok&&focus()===NET&&sounding()===0,J(a)+' players '+sounding()); a=await live('kan11'); ok('and from Netflix straight to a channel',a&&a.ok&&focus()===APP,J(a)); await cmd('board');
});
await part('lock and unlock from the phone',async()=>{
  let a=await cmd('unlock'); await hello(); ok('unlocks',a&&a.ok&&L.beat.locked===false,J(a)+' '+state()); sh('shell','am','start','-n','com.android.tv.settings/.MainSettings'); await sleep(2500); ok('then the settings can be opened',focus().includes('settings'),focus()); a=await cmd('lock'); await sleep(2500); await hello(); ok('locks again, and the settings are closed',a&&a.ok&&L.beat.locked===true&&focus()===FULLY,J(a)+' '+focus());
});
const texts=()=>{ sh('shell','uiautomator','dump','/sdcard/u.xml'); return [...run('adb',['exec-out','cat','/sdcard/u.xml']).matchAll(/<node [^>]*>/g)].map(m=>m[0]).filter(n=>/text="[^"]+"/.test(n)||/focused="true"/.test(n)).map(n=>(n.match(/text="([^"]*)"/)||[])[1]+(/focused="true"/.test(n)?' <focus>':'')+(/clickable="true"/.test(n)?' *':'')); };
await part('replaces itself with a newer version',async()=>{
  const t=Date.now(); const up=cmd('update',{most:90000}); let v=null, n=0, seen='', asked=false;
  while(Date.now()-t<90000&&!(v&&v.v===3)){
    const f=focus(); if(f!==seen){ seen=f; log(`  ${((Date.now()-t)/1000).toFixed(1)} s: in front ${f}`); }
    if(/vending|packageinstaller|gms/.test(f)&&n<6){ n++; asked=true; shot('k9-question-'+n); log('   the question: '+texts().join(' | ')); await sleep(2500); if(process.env.ANSWER) for(const k of process.env.ANSWER.split(' ')){ const a=await cmd(k); log('   '+k+': '+J(a)); await sleep(500); } await sleep(2500); }
    v=await hello(1);
  }
  const a=await Promise.race([up,sleep(100)]); ok('version 3 answers, with the same code and password',v&&v.v===3&&(await hello()),`${((Date.now()-t)/1000).toFixed(1)} s  asked on the screen: ${asked}  ack ${J(a)}  ${JSON.stringify(v)}`); await sleep(4000); await hello(); shot('k9-after-update'); ok('the kiosk is locked again',L.beat&&L.beat.kiosk==='ok'&&L.beat.locked===true,dump()+'  front '+focus());
  const c=await live('kan11'); ok('channels work in it',c&&c.ok,J(c)); await cmd('board'); const d=await cmd('update'); ok('nothing newer',d&&d.ok&&/מעודכן/.test(d.note),J(d));
});
await part('restart of the stick',async()=>{
  sh('reboot'); await sleep(15000); sh('wait-for-device'); const t=Date.now(); while(sh('shell','getprop','sys.boot_completed').trim()!=='1'&&Date.now()-t<240000) await sleep(2000); sh('reverse','tcp:8123','tcp:8123'); sh('reverse','tcp:8124','tcp:8124');
  sh('shell','monkey','-p',FULLY,'-c','android.intent.category.LAUNCHER','1'); let r=null; while(!r&&Date.now()-t<240000) r=await hello(1); ok('connected again without touching it',!!r); await sleep(14000); await hello(2); await sleep(2500); await hello(2); ok('and knows the kiosk',L.beat&&L.beat.kiosk==='ok',state()); const a=await live('kan11'); ok('a channel after the restart',a&&a.ok,J(a));
});
await end();
