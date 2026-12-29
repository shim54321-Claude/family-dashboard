// The app replaces itself with a newer version, from the phone. Google may ask about it on the TV.
import { L, ok, sh, sleep, shot, scan, open, join, hello, cmd, J, focus, dump, part, end, replace } from './lib.mjs';
import { PASS, b64, FULLY, fully, state, live } from './kiosk-lib.mjs';
if(process.env.ONLYUPDATE) await sleep(150000); // Google's own check starts only a few minutes after the TV does
sh('shell','monkey','-p',FULLY,'-c','android.intent.category.LAUNCHER','1'); await sleep(2500); fully('cmd=unlockKiosk'); await sleep(2500); open(); await sleep(5000); const key=scan('u1-scan'); if(!key){ ok('scan',false); await end(); } await join(key); await hello(); open('--es','kiosk',b64(PASS)); await sleep(2500); await cmd('board'); let a=await cmd('board'); await hello(); ok('ready: version 4, locked',a&&a.ok&&L.beat.v===4&&L.beat.locked===true,state());
await part('replaces itself with a newer version',async()=>{
  await replace(5); await sleep(5000); await hello(); shot('u4-after'); ok('the kiosk is locked again, with the same password',L.beat&&L.beat.kiosk==='ok'&&L.beat.locked===true,dump()+'  front '+focus());
  await cmd('board'); const c=await live('kan11'); ok('channels work in it',c&&c.ok,J(c)); await cmd('board'); const d=await cmd('update'); ok('nothing newer',d&&d.ok&&/מעודכן/.test(d.note),J(d));
});
await part('restart of the stick',async()=>{
  sh('reboot'); await sleep(15000); sh('wait-for-device'); const t=Date.now(); while(sh('shell','getprop','sys.boot_completed').trim()!=='1'&&Date.now()-t<240000) await sleep(2000); sh('reverse','tcp:8123','tcp:8123'); sh('reverse','tcp:8124','tcp:8124');
  sh('shell','monkey','-p',FULLY,'-c','android.intent.category.LAUNCHER','1'); let r=null; while(!r&&Date.now()-t<240000) r=await hello(1); ok('connected again without touching it',!!r); for(let i=0;i<6&&!(L.beat&&L.beat.kiosk==='ok');i++){ if(focus()!==FULLY) sh('shell','monkey','-p',FULLY,'-c','android.intent.category.LAUNCHER','1'); await sleep(14000); await hello(2); await sleep(2500); await hello(2); } ok('and knows the kiosk',L.beat&&L.beat.kiosk==='ok',state()); const a=await live('kan11'); ok('a channel after the restart',a&&a.ok,J(a));
});
await end();
