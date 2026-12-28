// The app replaces itself with a newer version, from the phone. Google may ask about it on the TV.
import { T, L, ok, log, run, sh, sleep, shot, scan, open, join, hello, cmd, J, focus, dump, part, end, APP } from './lib.mjs';
import { PASS, b64, FULLY, fully, state, live } from './kiosk-lib.mjs';
// who has the focus on the TV, and what is written there
function screen(){ sh('shell','uiautomator','dump','/sdcard/u.xml'); const x=run('adb',['exec-out','cat','/sdcard/u.xml']), stack=[]; let f=null; const all=[];
  for(const m of x.matchAll(/<node ([^>]*?)(\/?)>|<\/node>/g)){ if(m[0]==='</node>'){ stack.pop(); continue; } const n={text:(m[1].match(/ text="([^"]*)"/)||[,''])[1],focus:/ focused="true"/.test(m[1]),in:[]}; if(n.text){ all.push(n.text); for(const p of stack) p.in.push(n.text); } if(n.focus) f=n; if(!m[2]) stack.push(n); }
  return {all,focus:f?[f.text,...f.in].filter(Boolean).join(' / '):''}; }
if(process.env.ONLYUPDATE) await sleep(150000); // Google's own check starts only a few minutes after the TV does
sh('shell','monkey','-p',FULLY,'-c','android.intent.category.LAUNCHER','1'); await sleep(2500); fully('cmd=unlockKiosk'); await sleep(2500); open(); await sleep(5000); const key=scan('u1-scan'); if(!key){ ok('scan',false); await end(); } await join(key); await hello(); open('--es','kiosk',b64(PASS)); await sleep(2500); await cmd('board'); let a=await cmd('board'); await hello(); ok('ready: version 3, locked',a&&a.ok&&L.beat.v===3&&L.beat.locked===true,state());
await part('replaces itself with a newer version',async()=>{
  const t=Date.now(), time=()=>((Date.now()-t)/1000).toFixed(1)+' s', up=cmd('update',{most:120000}); let v=null, asked=0, keysUsed=[];
  while(Date.now()-t<120000&&!(v&&v.v===4)){
    if(/vending|packageinstaller|gms/.test(focus())&&asked<4){ asked++; await sleep(1500); let s=screen(); shot('u2-question-'+asked); log(`  ${time()} the TV asks: ${s.all.join(' | ')}   focus: ${s.focus}`);
      for(const want of [/more details/i,/install anyway/i]){ let found=want.test(s.focus); for(const k of ['DPAD_DOWN','DPAD_DOWN','DPAD_DOWN','DPAD_DOWN','DPAD_UP','DPAD_UP','DPAD_UP','DPAD_UP','DPAD_UP','DPAD_UP','DPAD_LEFT','DPAD_RIGHT']){ if(found) break; sh('shell','input','keyevent',k); keysUsed.push(k); await sleep(400); s=screen(); found=want.test(s.focus); } log(`   ${want}: ${found?'reached':'not reached'}, focus: ${s.focus}`); if(!found) break; sh('shell','input','keyevent','DPAD_CENTER'); keysUsed.push('OK'); await sleep(1500); if(/more/.test(String(want))){ s=screen(); shot('u3-more'); log('   now: '+s.all.join(' | ')+'   focus: '+s.focus); } }
      log('   keys: '+keysUsed.join(' ')); }
    v=await hello(1);
  }
  const r=await Promise.race([up,sleep(200)]); ok('version 4 answers, with the same code',v&&v.v===4,`${time()}  the TV asked ${asked} times  ${J(r)}  ${JSON.stringify(v)}`); await sleep(5000); await hello(); shot('u4-after'); ok('the kiosk is locked again, with the same password',L.beat&&L.beat.kiosk==='ok'&&L.beat.locked===true,dump()+'  front '+focus());
  await cmd('board'); const c=await live('kan11'); ok('channels work in it',c&&c.ok,J(c)); await cmd('board'); const d=await cmd('update'); ok('nothing newer',d&&d.ok&&/מעודכן/.test(d.note),J(d));
});
await part('restart of the stick',async()=>{
  sh('reboot'); await sleep(15000); sh('wait-for-device'); const t=Date.now(); while(sh('shell','getprop','sys.boot_completed').trim()!=='1'&&Date.now()-t<240000) await sleep(2000); sh('reverse','tcp:8123','tcp:8123'); sh('reverse','tcp:8124','tcp:8124');
  sh('shell','monkey','-p',FULLY,'-c','android.intent.category.LAUNCHER','1'); let r=null; while(!r&&Date.now()-t<240000) r=await hello(1); ok('connected again without touching it',!!r); for(let i=0;i<6&&!(L.beat&&L.beat.kiosk==='ok');i++){ if(focus()!==FULLY) sh('shell','monkey','-p',FULLY,'-c','android.intent.category.LAUNCHER','1'); await sleep(14000); await hello(2); await sleep(2500); await hello(2); } ok('and knows the kiosk',L.beat&&L.beat.kiosk==='ok',state()); const a=await live('kan11'); ok('a channel after the restart',a&&a.ok,J(a));
});
await end();
