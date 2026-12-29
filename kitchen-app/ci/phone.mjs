// Plays the phone against the app on the emulated TV, over the real line. The code is scanned from the TV's picture.
// First with the app that is on the stick today (version 3), then the new one is installed over it: with [final] it replaces itself from the family's site. No channel is opened here.
import { chromium } from 'playwright-core';
import { page, OUT, APP, T, L, ok, log, sh, sleep, shot, scan, open, join, say, hello, cmd, J, keys, clear, focus, dump, part, end, replace } from './lib.mjs';
const PAGE=process.env.PAGE||'https://g.cohen-family.online/kitchen-test/';
async function phone(){ const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']}); const c=await b.newContext({viewport:{width:390,height:700},deviceScaleFactor:2,hasTouch:true,isMobile:true,locale:'he-IL'}); const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e))); await p.goto(PAGE+'#h='+key); return {b,p,errs}; }

const key=scan('1-scan'); ok('the code on the TV can be scanned',!!key); if(!key) process.exit(1);
await join(key); let first=await hello(); ok('the app of today answers over the real line',first&&first.v===3,JSON.stringify(first)); if(!first) process.exit(1);
await part('today: version 3 on the stick, and the new phone page',async()=>{
  const {b,p,errs}=await phone(); await p.waitForFunction(()=>/מחובר לסטיק/.test(document.getElementById('stateBig').textContent),null,{timeout:20000}); await p.waitForSelector('#news:not([hidden])',{timeout:15000}).catch(()=>{}); ok('page: offers the new version, and everything of today is still on',await p.isVisible('#news')&&!await p.isDisabled('[data-ch=kan11]')&&!await p.isDisabled('[data-do=netflix]')); await p.tap('[data-do=netflix]'); await sleep(2500); ok('page: Netflix opens',focus()==='com.netflix.ninja',focus()); await p.tap('[data-do=down]'); await sleep(500); await p.tap('[data-do=kanbox]'); await sleep(4500); ok('page: from app to app by way of the board, which the page does for this version',focus()==='com.applicaster.il.ch1',focus()); await p.tap('[data-do=board]'); await sleep(2500); ok('page: and the board returns',focus()==='de.ozerov.fully',focus()); await p.screenshot({path:OUT+'/7a-page-v3.png',fullPage:true}); ok('page: no script errors',!errs.length,errs.join(' ')); await b.close();
});
await part('the new version over it',async()=>{
  let v=null; if(process.env.FINAL) v=await replace(4); else{ log('  '+sh('install','-r',process.env.APK).trim().split('\n').pop()); const t=Date.now(); while(Date.now()-t<60000&&!(v&&v.v===4)) v=await hello(1); ok('the same phone keeps working, without a new code',v&&v.v===4,`${((Date.now()-t)/1000).toFixed(1)} s ${JSON.stringify(v)}`); } log('  '+dump()); first=v; sh('shell','monkey','-p','de.ozerov.fully','-c','android.intent.category.LAUNCHER','1'); await sleep(1500);
});
await part('keys and apps',async()=>{
  await sleep(1500); shot('2-phone-connected'); let a=await cmd('netflix'); ok('opens Netflix from the background',a&&a.ok,JSON.stringify(a)+' '+focus());
  await sleep(1500); clear();
  for(const k of ['right','right','down','left','up','ok']){ a=await cmd(k); ok('press '+k,a&&a.ok&&a.step==='done',J(a)); await sleep(250); }
  const d=keys(); log('  the app in front got: '+d.join(' | '));
  ok('arrows and OK reached the app in front',['DPAD_RIGHT','DPAD_DOWN','DPAD_LEFT','DPAD_UP','DPAD_CENTER'].every(k=>d.some(l=>l.includes('KEY KEYCODE_'+k)))&&d.some(l=>l.includes('CLICK')));
  shot('3-netflix'); const t0=Date.now(); const many=await Promise.all(Array.from({length:12},(_,i)=>cmd(i%2?'left':'right'))); ok('12 fast presses all arrive',many.every(x=>x&&x.ok),`all done after ${Date.now()-t0} ms`);
  a=await cmd('right',{exp:Date.now()-60000}); ok('a late press is dropped',a&&a.step==='late',JSON.stringify(a));
  a=await cmd('volup'); ok('volume up',a&&a.ok,JSON.stringify(a)); a=await cmd('voldown'); ok('volume down',a&&a.ok,JSON.stringify(a));
  a=await cmd('board'); ok('brings the board back over Netflix',a&&a.ok&&focus()==='de.ozerov.fully',JSON.stringify(a)+' '+focus()); shot('4-board');
  const same=sh('shell','dumpsys','activity','activities').split('\n').filter(l=>/Hist +#/.test(l)&&l.includes('de.ozerov.fully')); ok('only one board is open',new Set(same.map(l=>(l.match(/ActivityRecord\{(\w+)/)||[])[1])).size===1,String(same.length));
  a=await cmd('back'); ok('Back is refused on the board',a&&!a.ok,JSON.stringify(a));
  a=await cmd('kanbox'); ok('opens Kan BOX',a&&a.ok,JSON.stringify(a)); a=await cmd('back'); ok('Back works in an app',a&&a.ok,JSON.stringify(a)); await sleep(1000); log('  after Back: '+focus());
  await cmd('netflix'); await sleep(800); clear(); const id='same'+Date.now(); await say('cmd',{id,name:'down',exp:0}); await say('cmd',{id,name:'down',exp:0}); await sleep(1500);
  ok('the same press sent twice runs once',keys().filter(l=>l.includes('KEY KEYCODE_DPAD_DOWN')).length===1);
});
await part('the phone page',async()=>{
  const {b,p,errs}=await phone(); await p.waitForFunction(()=>/מחובר לסטיק/.test(document.getElementById('stateBig').textContent),null,{timeout:20000}); const say=async()=>(await p.innerText('#stateBig'))+' / '+(await p.innerText('#stateSmall')); log('  '+await say());
  const top=async()=>(await p.locator('#log li').first().locator('b,span').allInnerTexts()).join(' | ');
  await p.tap('[data-do=netflix]'); await sleep(2500); log('  '+await top()+'  '+await say()); ok('page: Netflix opens',focus()==='com.netflix.ninja'); clear();
  for(const k of ['down','right','ok']){ await p.tap(`[data-do=${k}]`); await sleep(400); } log('  '+await top()); const d=keys(); ok('page: arrows reach the app',d.some(l=>l.includes('DPAD_DOWN'))&&d.some(l=>l.includes('CLICK')),d.join(' | '));
  await p.tap('[data-do=volup]'); await sleep(600); log('  '+await top()); await p.screenshot({path:OUT+'/7-page.png',fullPage:true});
  await p.tap('[data-do=board]'); await sleep(2500); log('  '+await top()+'  '+await say()); ok('page: back to the board',focus()==='de.ozerov.fully'); ok('page: arrows are off on the board',await p.isDisabled('[data-do=ok]')); ok('page: asks for the kiosk password, and shows all the channels',/סיסמת הקיוסק/.test(await p.innerText('#hint'))&&await p.locator('.ch').count()===5&&!await p.isDisabled('[data-ch=kan11]')); ok('page: no script errors',!errs.length,errs.join(' '));
  log('  address: '+p.url().replace(/h=.*/,'h=…')+'  same as in the repo: '+(await p.evaluate(async()=>(await (await fetch(location.pathname,{cache:'no-store'})).text()))===page)); await b.close();
});
await part('sleep and wake',async()=>{ sh('shell','input','keyevent','SLEEP'); await sleep(6000); sh('shell','input','keyevent','WAKEUP'); const t=Date.now(); let r=null; while(!r&&Date.now()-t<60000) r=await hello(1); ok('answers after waking',!!r,`${((Date.now()-t)/1000).toFixed(1)} s`); });
await part('quiet when nobody asks',async()=>{ await sleep(16000); L.beats=0; await sleep(55000); ok('silent without a phone',L.beats===0,L.beats+' beats'); ok('still answers after that',!!(await hello(3))); });
await part('restart of the stick',async()=>{
  sh('reboot'); await sleep(15000); sh('wait-for-device'); const t=Date.now(); while(sh('shell','getprop','sys.boot_completed').trim()!=='1'&&Date.now()-t<240000) await sleep(2000);
  const t1=Date.now(); let r=null; while(!r&&Date.now()-t1<120000) r=await hello(1); ok('works after a restart without touching it',!!r,`${Math.round((Date.now()-t1)/1000)} s after boot  `+JSON.stringify(r)); await sleep(5000); const a=await cmd('netflix'); ok('opens an app after the restart',a&&a.ok,JSON.stringify(a));
});
await part('a new code cuts the old phones',async()=>{
  open(); await sleep(3000); await hello(1); await sleep(1200); shot('5-screen-with-phone'); sh('shell','input','keyevent','DPAD_DOWN'); await sleep(400); sh('shell','input','keyevent','DPAD_CENTER'); await sleep(700); shot('6-sure'); sh('shell','input','keyevent','DPAD_CENTER'); await sleep(5000);
  const k2=scan('6b-new-code'); ok('a new code is shown',!!k2&&k2!==key); ok('the old phone is cut off',(await hello(3))===null); if(k2){ await join(k2); ok('the new code works',!!(await hello(10))); }
});
await end();
