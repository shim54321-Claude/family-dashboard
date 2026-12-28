// The locked kiosk, the channels and the self-update, with stand-ins for Fully, Netflix and the channels' pages.
import { readFileSync, writeFileSync } from 'node:fs';
import { T, L, ok, log, run, sh, sleep, shot, scan, open, join, hello, cmd, J, keys, clear, focus, dump, part, end, APP, OUT } from './lib.mjs';
import { PASS, b64, FULLY, NET, uid, sounding, fully, state, live, stays } from './kiosk-lib.mjs';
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
  let a=await cmd('unlock'); await hello(); ok('unlocks',a&&a.ok&&L.beat.locked===false,J(a)+' '+state()); sh('shell','am','start','-n','com.android.tv.settings/.MainSettings'); await sleep(7000); ok('then the settings can be opened, and stay',focus().includes('settings'),focus()); a=await cmd('lock'); await sleep(2500); await hello(); ok('locks again, and the settings are closed',a&&a.ok&&L.beat.locked===true&&focus()===FULLY,J(a)+' '+focus());
});
const WEB=process.env.WEBDIR, list=()=>JSON.parse(readFileSync(WEB+'/live.json','utf8')), put=l=>writeFileSync(WEB+'/live.json',JSON.stringify(l));
await part('apps that are added later, only by a line in the list',async()=>{
  const l=list(), old=JSON.stringify(l); l.apps=[{id:'films',name:'films',app:NET},{id:'exact',name:'exact',app:'com.applicaster.il.ch1',intent:'intent:#Intent;component=com.applicaster.il.ch1/dummy.Dummy;S.page=five;end'},{id:'gone',name:'gone',app:'com.not.here'}]; put(l); await sleep(500);
  let a=await cmd('app',{arg:'films'}); ok('opens by its name in the list',a&&a.ok&&await stays(NET,2),J(a)); a=await cmd('app',{arg:'exact'}); ok('opens an exact page of an app',a&&a.ok&&await stays('com.applicaster.il.ch1',2),J(a)); a=await cmd('app',{arg:'gone'}); ok('one that is not installed is explained',a&&!a.ok,J(a)); a=await cmd('app',{arg:'com.android.tv.settings'}); ok('nothing outside the list',a&&!a.ok,J(a)); await cmd('board'); put(JSON.parse(old));
});
await part('if a locked kiosk throws out even what it opened itself',async()=>{
  fully('cmd=strict'); let a=await cmd('netflix'); let s=await stays(NET,3); log('  before: '+J(a)+' stays '+s); await cmd('board'); const l=list(); l.kioskAllow=[NET,'com.applicaster.il.ch1',APP]; put(l); await sleep(13000); await hello(); await sleep(5000); await hello(); await sleep(1500);
  log('  the allowed list now: '+(fully('cmd=listSettings').match(/kioskAppWhitelist":"([^"]*)/)||[])[1]); a=await cmd('netflix'); s=await stays(NET,3); ok('the list opens it, and what was there is kept',a&&a.ok&&s&&/com\.kept\.app/.test(fully('cmd=listSettings')),J(a)); a=await live('kan11'); ok('channels too',a&&a.ok&&await stays(APP,3),J(a)); await cmd('board'); fully('cmd=strict'); delete l.kioskAllow; put(l);
});
await end();
