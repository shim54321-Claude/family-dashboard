// The locked kiosk, the channels and the self-update, with stand-ins for Fully, Netflix and the channels' pages.
import { readFileSync, writeFileSync } from 'node:fs';
import { T, L, ok, log, run, sh, sleep, shot, scan, open, join, hello, cmd, J, keys, clear, focus, dump, part, end, APP, OUT } from './lib.mjs';
import { PASS, b64, FULLY, NET, KAN, uid, uidNet, uidKan, sounding, key as own, back, count, fully, state, live, stays } from './kiosk-lib.mjs';
log('WebView: '+(sh('shell','dumpsys','webviewupdate').match(/Current WebView package.*/)||['none'])[0]+'  uid '+uid);
sh('shell','monkey','-p',FULLY,'-c','android.intent.category.LAUNCHER','1'); await sleep(2500); ok('the pretend board is up',focus()===FULLY,focus());
log('  it answers: '+fully('cmd=deviceInfo')); fully('cmd=unlockKiosk'); open(); await sleep(6000);
const key=scan('k1-scan'); ok('the code on the TV can be scanned',!!key); if(!key) await end(); await join(key); let b=await hello(); ok('version 4 answers',b&&b.v===4,JSON.stringify(b));
await part('locked, and no password was typed',async()=>{
  ok('says so',b.kiosk==='none'&&dump().includes('kiosk=none'),dump()); let a=await cmd('board'); await hello(); ok('the board returns, and nobody says that it is locked',a&&a.ok&&!/נעול/.test(a.note)&&L.beat.locked==null,J(a)); fully('cmd=lockKiosk');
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
const heard=async(step,most=25)=>{ for(let i=0;i<most*5;i++){ const x=L.again.find(e=>e.step===step); if(x) return x; await sleep(200); } return null; };
await part('from one app to another, on a stick with a small memory',async()=>{
  fully('cmd=small'); let a=await cmd('netflix'); a=await cmd('kanbox',{most:30000}); ok('goes by way of the board, and the second stays',a&&a.ok&&/board/.test(a.how)&&await stays(KAN,9),J(a)+' '+focus()); a=await live('kan11'); ok('from an app to a channel',a&&a.ok&&/board/.test(a.how)&&await stays(APP,8),J(a)+' '+focus()); a=await cmd('netflix',{most:30000}); ok('from a channel to an app',a&&a.ok&&/board/.test(a.how)&&await stays(NET,8)&&sounding()===0,J(a)+' '+focus());
  clear(); a=await cmd('netflix'); ok('not when it is already in front',a&&a.ok&&!a.how&&!keys().some(l=>/asked start/.test(l)),J(a)); fully('cmd=small'); await cmd('board'); a=await cmd('netflix'); ok('and not from the board',a&&a.ok&&!/board/.test(a.how)&&a.ms<4000,J(a)); await cmd('board');
  a=await cmd('netflix'); fully('cmd=dead'); await sleep(800); a=await cmd('kanbox',{most:45000}); ok('a kiosk that was closed under the first app: waits until it has come up again, and the second stays',a&&a.ok&&/kiosk started again/.test(a.how)&&await stays(KAN,9),J(a)+' '+keys().filter(l=>/kiosk (is|started|throws)/.test(l)).join(' | ')); await cmd('board');
  await cmd('netflix'); fully('cmd=dead'); await sleep(800); const p=cmd('kanbox',{most:45000}); await sleep(2500); const t=Date.now(); a=await cmd('board',{most:30000}); const r=await p; ok('back to the board while it waits',a&&a.ok&&r&&!r.ok&&focus()===FULLY,`${J(a)} / ${J(r)}`); ok('and nothing pops up later',await stays(FULLY,12),focus());
});
await part('what was closed by itself is opened again',async()=>{
  await cmd('netflix'); await sleep(2500); L.again=[]; let n=count(); fully('cmd=die&after=300'); let w=await heard('wait'), d=await heard('done',30); ok('the kiosk started again over a film: the phone is told, and the film is back',w&&d&&d.ok&&await stays(NET,10),`${J(w)} / ${J(d)}  ${focus()} ${dump()}`); await hello(); ok('and the kiosk is locked',L.beat.locked===true,state());
  own(KAN); let t=await back(); ok('the door works as before',!!t,t); await cmd('board');
  let a=await live('kan11'); await sleep(1500); L.again=[]; fully('cmd=die&after=300'); d=await heard('done',40); await sleep(1500); ok('a channel comes back too, with its sound',d&&d.ok&&d.live==='kan11'&&sounding()===1&&await stays(APP,9),`${J(d)} players ${sounding()} ${focus()}`); a=await cmd('board'); ok('and the board closes it',a&&a.ok&&sounding()===0&&focus()===FULLY,J(a));
  await cmd('netflix'); await sleep(1500); L.again=[]; own(FULLY); await sleep(4000); ok('somebody pressed Home at the TV: it is not opened again',focus()===FULLY&&!L.again.some(e=>e.step==='wait')&&L.again.some(e=>e.step==='same'),JSON.stringify(L.again).slice(0,300)); own(NET); t=await back(); ok('and it may not come back by its own key',!!t,t);
  await cmd('netflix'); await sleep(1500); L.again=[]; a=await cmd('back'); await sleep(3500); log('  after Back: '+focus()+' '+JSON.stringify(L.again)); ok('Back on the phone is not taken for that either',!L.again.length); await cmd('board');
  await cmd('netflix'); await sleep(1500); L.again=[]; fully('cmd=die&after=300'); await heard('wait'); await sleep(700); a=await cmd('board',{most:30000}); ok('whoever goes back to the board in the meantime stays there',a&&a.ok&&await stays(FULLY,13),J(a)+' '+focus()); 
  await cmd('netflix'); await sleep(1500); for(let i=0;i<3;i++){ L.again=[]; fully('cmd=die&after=300'); d=await heard('done',40); log('  time '+(i+1)+': '+J(d)); await sleep(1500); } ok('again and again: after two times it gives up and says so',d&&!d.ok&&/כמה פעמים/.test(d.note)&&focus()===FULLY&&await stays(FULLY,5),J(d)+' '+focus()); await cmd('board');
});
await part('a channel whose page is heavy with things that nobody sees',async()=>{
  await sleep(12500); await hello(); await sleep(1300); let a=await live('fat13'); const slow=a&&a.ms; ok('all of it',a&&a.ok&&/skipped 0/.test(a.how),J(a)); await cmd('board'); await sleep(12500); await hello(); await sleep(1300); a=await live('lean13'); await sleep(1200); shot('k6b-lean'); ok('without them: the picture is here much sooner',a&&a.ok&&/skipped [3-9]/.test(a.how)&&a.ms<slow-3000&&sounding()===1,`${slow} ms, now ${J(a)} players ${sounding()}`); ok('and without waiting for the list',a&&!/ list /.test(' '+a.how),a&&a.how);
  await cmd('board'); a=await live('bare13'); ok('pictures wait until the film runs',a&&a.ok&&/skipped [12]\b/.test(a.how)&&sounding()===1,J(a)); await cmd('board');
});
await part('lock and unlock from the phone',async()=>{
  await cmd('netflix'); let a=await cmd('unlock'); await sleep(500); await hello(); shot('k8b-tv-home'); const home=focus(); ok('unlocks, and the home screen of the TV comes up',a&&a.ok&&L.beat.locked===false&&/מסך הבית פתוח/.test(a.note)&&home!==FULLY&&home!==NET&&home!==APP,J(a)+' '+state()+' focus '+home); ok('and stays',await stays(home,7),focus()); sh('shell','input','keyevent','DPAD_RIGHT'); sh('shell','am','start','-n','com.android.tv.settings/.MainSettings'); await sleep(7000); ok('then the settings can be opened, and stay',focus().includes('settings'),focus()); a=await cmd('board'); await sleep(1000); await hello(); ok('back to the board locks again, and the settings are closed',a&&a.ok&&L.beat.locked===true&&focus()===FULLY,J(a)+' '+focus());
});
const WEB=process.env.WEBDIR, list=()=>JSON.parse(readFileSync(WEB+'/live.json','utf8')), put=l=>writeFileSync(WEB+'/live.json',JSON.stringify(l));
await part('the door: nothing stays that the phone did not open',async()=>{
  // the pretend kiosk goes on allowing whatever it once opened, so here only our app can close it
  let a=await cmd('netflix'); ok('from the phone it stays',a&&a.ok&&await stays(NET,4),J(a)); await cmd('board'); clear(); let n=count(); own(NET); let t=await back(); ok('by its own key on the remote: the board returns',t&&count()===n+1,`after ${t}, closed ${count()-n}`); ok('and it was not the pretend kiosk that did it',!keys().some(l=>/throws out/.test(l)),keys().filter(l=>/throws|asked/.test(l)).join(' | '));
  for(let i=0;i<4;i++){ own(NET); await sleep(500); } await sleep(4000); ok('pressing it again and again does not help',focus()===FULLY,focus()+' closed '+(count()-n));
  a=await cmd('netflix'); ok('the phone still opens it',a&&a.ok&&await stays(NET,4),J(a)); own(KAN); t=await back(); ok('another app over it is closed',!!t,t); own(NET); t=await back(); ok('and the permission of the first has ended',!!t,t);
  const p=cmd('netflix'); await sleep(250); a=await cmd('kanbox'); await p; ok('two quick presses on the phone: the second stays',a&&a.ok&&await stays(KAN,4),J(a)+' '+focus()); a=await cmd('back'); await sleep(1500); await hello(); log('  after Back: '+focus()+'  '+dump()); await cmd('board');
  a=await cmd('unlock'); own(NET); ok('unlocked: everything stays',await stays(NET,7),focus()); a=await cmd('board'); await hello(); ok('back to the board closes and locks',a&&a.ok&&/נעול/.test(a.note)&&L.beat.locked===true&&focus()===FULLY,J(a)+' '+state()); own(NET); t=await back(); ok('and from then on it is closed again',!!t,t);
  fully('cmd=unlockKiosk'); own(NET); ok('unlocked at the TV with the code: stays too',await stays(NET,6),focus()); fully('cmd=lockKiosk'); t=await back(25); ok('locked at the TV while an app is open: the board returns by itself',!!t,t); await hello();
});
await part('what may lie over a film without closing it',async()=>{
  await cmd('netflix'); await sleep(1000); const n=count(); sh('shell','am','broadcast','-n',KAN+'/dummy.Dummy\\$Note'); await sleep(2500); shot('k9-message'); log('  a message is up, in front: '+focus()+'  '+keys().filter(l=>/message/.test(l)).join(' | ')); await sleep(5000); ok('a message of another app',focus()===NET&&count()===n,focus()+' closed '+(count()-n));
  await cmd('volup'); await sleep(2500); ok('the sound bar',focus()===NET&&count()===n);
  sh('shell','settings','put','secure','screensaver_components',KAN+'/dummy.Dummy\\$Saver'); sh('shell','settings','put','secure','screensaver_enabled','1'); let d=''; try{ d=sh('shell','am','start','-W','-n','com.android.systemui/.Somnambulator').replace(/\s+/g,' '); }catch(e){ d=String(e.message).slice(0,200); } await sleep(5000); shot('k10-saver'); const up=keys().some(l=>/screen saver is up/.test(l)); log('  screen saver '+(up?'is up: ':'did not come up: ')+d.trim()+'  in front '+focus()+'  '+dump()); try{ sh('shell','cmd','dreams','stop-dreaming'); }catch(e){} sh('shell','input','keyevent','WAKEUP'); await sleep(3000); ok('the screen saver',focus()===NET&&count()===n,focus()+' closed '+(count()-n));
  sh('shell','am','crash',APP); const t=Date.now(); let r=null; while(!r&&Date.now()-t<60000) r=await hello(1); await sleep(4000); ok('this app starts again in the middle: the film goes on',!!r&&await stays(NET,20),`${((Date.now()-t)/1000).toFixed(0)} s  ${dump()}`); sh('logcat','-b','crash','-c'); await cmd('board'); own(NET); const s=await back(); ok('and the door still works after that',!!s,s);
});
await part('back to the board in the middle of a film',async()=>{
  for(const [name,app,u,how] of [['netflix',NET,uidNet,'listens only to the Pause key'],['kanbox',KAN,uidKan,'listens only when its sound is taken']]){
    await cmd(name); await sleep(800); clear(); own(app,'--ez','film','true'); await sleep(1500); const before=sounding(u); const a=await cmd('board'); await sleep(2500); const after=sounding(u); await hello();
    ok(`an app that goes on playing in the background (${how})`,before===1&&a&&a.ok&&after===0&&focus()===FULLY&&L.beat.locked===true,`${J(a)} players ${before} then ${after}  ${keys().filter(l=>/film|Pause|focus -/.test(l)).join(' | ')}`); }
  await cmd('netflix'); own(NET,'--ez','film','true'); await sleep(1500); own(KAN); const t=await back(); await sleep(2500); ok('also when the door closes it',!!t&&sounding(uidNet)===0,`${t} players ${sounding(uidNet)}`);
});
await part('a kiosk that does not know the main screen of a TV app',async()=>{ fully('cmd=blind'); let a=await cmd('netflix'); ok('gets the exact name, and the app stays',a&&a.ok&&a.ms<3000&&await stays(NET,4),J(a)); fully('cmd=blind'); await cmd('board'); });
await part('changing the code of the kiosk',async()=>{
  clear(); const is=v=>/true/.test(fully('cmd=pinis&value='+v)); ok('before',is('1234')&&!is('58261')); let a=await cmd('code',{arg:'58261'}); ok('changed',a&&a.ok&&is('58261'),J(a)); for(const x of ['12','123456789','12a4','']){ a=await cmd('code',{arg:x}); ok(`refuses "${x}"`,a&&!a.ok,J(a)); } ok('and the last good one stays',is('58261'));
  await hello(); const every=dump()+JSON.stringify(L.beat)+J(a)+run('adb',['logcat','-d','-v','brief']).split('\n').filter(l=>!/DUMMY/.test(l)).join('\n'); ok('the code and the other secrets of the kiosk are in no report',!every.includes('58261')&&!every.includes('secret-license')&&/said=/.test(dump()),dump());
});
await part('apps that are added later, only by a line in the list',async()=>{
  const l=list(), old=JSON.stringify(l); l.apps=[{id:'films',name:'films',app:NET},{id:'exact',name:'exact',app:'com.applicaster.il.ch1',intent:'intent:#Intent;component=com.applicaster.il.ch1/dummy.Dummy;S.page=five;end'},{id:'gone',name:'gone',app:'com.not.here'}]; put(l); await sleep(500);
  await hello(); await sleep(13000); await hello(); await sleep(4000); await hello(); ok('the phone is told which of them is not on the stick',JSON.stringify(L.beat.gone)==='["gone"]',JSON.stringify(L.beat.gone)); let a=await cmd('app',{arg:'films'}); ok('opens by its name in the list',a&&a.ok&&await stays(NET,2),J(a)); a=await cmd('app',{arg:'exact'}); ok('opens an exact page of an app',a&&a.ok&&await stays('com.applicaster.il.ch1',2),J(a)); a=await cmd('app',{arg:'gone'}); ok('one that is not installed is explained',a&&!a.ok,J(a)); a=await cmd('app',{arg:'com.android.tv.settings'}); ok('nothing outside the list',a&&!a.ok,J(a)); await cmd('board'); put(JSON.parse(old));
});
await part('Netflix on what was typed on the phone',async()=>{
  const l=list(), old=JSON.stringify(l); l.find=JSON.parse(readFileSync(process.env.GITHUB_WORKSPACE+'/kitchen-app/live.json','utf8')).find; put(l); await sleep(3500); await hello(); await sleep(1500); clear(); const got=()=>keys().filter(x=>/ASKED/.test(x)).pop()||'(nothing)';
  let a=await cmd('find',{arg:'page',text:'80025678'}); await sleep(500); ok('opens on one title, and stays',a&&a.ok&&/VIEW www\.netflix\.com \/watch\/80025678 .*source=30/.test(got())&&await stays(NET,4),J(a)+' '+got()); let n=count(); a=await cmd('find',{arg:'play',text:'80025678'}); await sleep(500); ok('again, while it is already open',a&&a.ok&&/\/title\/80025678 .*source=30/.test(got())&&await stays(NET,14)&&count()===n,J(a)+' '+got()+' '+dump());
  const hard='הכתר & "שתיים"; #3=?'; a=await cmd('find',{arg:'words',text:hard}); await sleep(500); ok('a name with every kind of sign arrives as it was typed',a&&a.ok&&got().includes('q='+hard+' '),J(a)+' '+got()); await cmd('board'); own(NET); const t=await back(); ok('and after the board returned the permission has ended',!!t,t);
  l.find.push({id:'leads',app:KAN,also:'com.no.such '+NET,intent:'intent:#Intent;component='+KAN+'/dummy.Dummy;S.page={q};end'}); put(l); a=await cmd('find',{arg:'leads',text:'x'}); await sleep(500); own(NET); ok('a search may lead to the app of the film',a&&a.ok&&await stays(NET,6),J(a)+' '+focus()); own(FULLY); await sleep(3000); own(NET); const t2=await back(); ok('but not after the board has returned',!!t2,t2);
  a=await cmd('find',{arg:'words',text:'  '}); ok('nothing typed',a&&!a.ok,J(a)); a=await cmd('find',{arg:'nosuch',text:'x'}); ok('only ways that are in the list',a&&!a.ok,J(a)); put(JSON.parse(old));
});
await part('if a locked kiosk throws out even what it opened itself',async()=>{
  fully('cmd=strict'); let a=await cmd('netflix'); let s=await stays(NET,3); log('  before: '+J(a)+' stays '+s); await cmd('board'); const l=list(); l.kioskAllow=[NET,'com.applicaster.il.ch1',APP]; put(l); await sleep(13000); await hello(); await sleep(5000); await hello(); await sleep(1500);
  log('  the allowed list now: '+(fully('cmd=listSettings').match(/kioskAppWhitelist":"([^"]*)/)||[])[1]); a=await cmd('netflix'); s=await stays(NET,3); ok('the list opens it, and what was there is kept',a&&a.ok&&s&&/com\.kept\.app/.test(fully('cmd=listSettings')),J(a)); a=await live('kan11'); ok('channels too',a&&a.ok&&await stays(APP,3),J(a)); await cmd('board'); fully('cmd=strict'); delete l.kioskAllow; put(l);
});
await part('the page of a channel is closed when the memory runs out',async()=>{
  const page=()=>(sh('shell','ps','-A','-o','PID,NAME').match(/(\d+) \S*sandboxed_process/)||[])[1], seen=[]; const a=await live('oom13'); let last=''; const t=Date.now();
  while(Date.now()-t<100000){ await hello(1); const p=page(), s=(L.beat&&L.beat.liveState)+' '+p; if(s!==last){ seen.push(((Date.now()-t)/1000).toFixed(0)+'s '+s); last=s; } if(L.beat&&L.beat.liveState==='stuck') break; await sleep(300); }
  const pages=new Set(seen.map(s=>s.split(' ')[2]).filter(p=>p&&p!=='undefined')); ok('it is loaded again by itself and plays',a&&a.ok&&pages.size>=2&&seen.filter(s=>/playing/.test(s)).length>=2,`${J(a)} ${seen.join(', ')}`); ok('a second time in a row it stops, and says so',L.beat&&L.beat.liveState==='stuck',state()); const b=await cmd('board'); ok('and the board is one press away',b&&b.ok&&focus()===FULLY,J(b)); sh('logcat','-b','crash','-c');
});
await part('the code that connects phones does not stay on a locked screen',async()=>{ await cmd('board'); await hello(); log('  '+dump()); open(); const t=await back(30); ok('the board returns over it',!!t,t); });
await end();
