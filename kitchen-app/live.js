/* מסדר את הדף הרשמי של הערוץ כך שהנגן שלו ממלא את המסך, ומפעיל את השידור.
   האפליקציה שבסטיק מריצה את זה בתוך הדף עד שהשידור רץ (גרסה 3 פעם בשנייה, גרסה 4 כמה פעמים בשנייה), ואז כל 4 שניות.
   לכן כל הספירות כאן הן בשניות ולא במספר המבטים.
   אין כאן פריצה של שום דבר: אותו נגן, אותן פרסומות, ואותה לחיצה על "הפעל" שאדם היה לוחץ.
   הסטיק חלש, והדפים כבדים: כאן מודדים מעט, לא משנים עיצוב סתם, ולא נוגעים בשידור שרק מחכה לרשת.
   התשובה: play = משודר, tap = לגעת במסך בנקודה x,y (חלק מהרוחב ומהגובה), wait = עוד לא.
   stage = עד לאן הדף הגיע, ו-how = מאילו אתרים הוא נבנה. שניהם רק כדי לדעת על מה הזמן הולך. */
function shalat(a){
  'use strict';
  const D=document, W=window, H=D.documentElement, ch=a.ch||{}, ON='data-shalat-on', WAY='data-shalat-way', ROOT='data-shalat';
  const S=W.__shalat||(W.__shalat={at:0,now:0,n:0,idle:0,still:0,loud:0,taps:0,tap:-99,back:-99,icon:0,lag:0,due:{deep:2},stage:'read',v:null,t:-1,root:null,way:[],off:[],hosts:[],near:null,k:1,x:0,y:0,rep:''});
  /* כמה שניות עברו מהמבט הקודם */
  const clock=performance.now()/1000, dt=S.n?Math.min(5,Math.max(.01,clock-S.at)):1; S.at=clock; S.now+=dt; S.n++;
  const due=(what,every)=>S.now>=(S.due[what]||0)&&(S.due[what]=S.now+every,true), past=(was,is,x)=>was<x&&is>=x;
  /* מה שבאמת רואים על המסך עכשיו */
  const V=W.visualViewport, seen=V?{x:V.offsetLeft,y:V.offsetTop,w:V.width,h:V.height}:{x:0,y:0,w:innerWidth,h:innerHeight};
  /* המקום והגודל בדף עצמו, בלי ההגדלה שלנו. כך לא צריך לבטל אותה בכל מדידה */
  const box=e=>{ const r=e.getBoundingClientRect(); return {left:(r.left-S.x)/S.k,top:(r.top-S.y)/S.k,width:r.width/S.k,height:r.height/S.k}; };
  const size=e=>{ const r=box(e); return r.width>=200&&r.height>=110?r.width*r.height:0; };
  const say=(s,more)=>{ if(s==='wait'&&(a.age>20000||S.now>25)){ if(!S.rep||due('rep',5)) S.rep=report(); }else S.rep=''; return JSON.stringify(Object.assign({s,note:S.rep,stage:s==='play'?s:S.stage},s==='play'&&a.tell?{how:parts()}:null,more)); };

  /* פרסומת שיושבת בדף ליד הנגן, ולפעמים גדולה ממנו (ערוץ 14). היא אף פעם לא השידור.
     פרסומת שהנגן עצמו מראה לפני השידור היא לא כאן, ובה לא נוגעים */
  const AD='[id*="google_ads" i],[id^="aswift" i],[id^="div-gpt" i],[data-google-query-id],.adsbygoogle,iframe[title*="ad content" i],iframe[src*="safeframe" i],iframe[src*="doubleclick" i],iframe[src*="//ads." i],iframe[src*="outbrain" i],iframe[src*="taboola" i]';
  const advert=e=>!!e.closest(AD), named=e=>!!e.closest('[aria-label*="פרסומת"]'), plays=e=>e.tagName==='IFRAME'&&(e.allowFullscreen||/autoplay|fullscreen/i.test(e.allow||''));

  /* כל הסרטונים, גם במסגרות של אותו אתר וגם בתוך רכיבים סגורים. at = האלמנט שרואים בדף עצמו */
  function videos(){
    const out=[];
    const add=(doc,at)=>{
      for(const v of doc.querySelectorAll('video')) if(!advert(v)) out.push({v,at:at||v});
      for(const f of doc.querySelectorAll('iframe')){ if(advert(f)) continue; try{ if(f.contentDocument&&f.contentDocument.body) add(f.contentDocument,at||f); }catch(x){} }
    };
    add(D,null);
    /* מעבר על כל הדף רק כשלא נמצא כלום, ורק מדי פעם */
    if(!out.length&&!S.hosts.length&&due('deep',4)) for(const e of D.querySelectorAll('*')) if(e.shadowRoot) S.hosts.push(e);
    for(const e of S.hosts) if(e.isConnected&&e.shadowRoot) add(e.shadowRoot,e);
    return out;
  }

  /* הנגן: הסרטון הגדול ביותר, ואיתו כל מה שמונח בדיוק עליו (לחצנים, שלט "לחץ להשמעת קול") */
  function pick(all){
    let best=null;
    for(const x of all){ x.z=size(x.at); if(x.z&&(!best||x.z>best.z||(x.z===best.z&&!x.v.paused&&best.v.paused))) best=x; }
    if(ch.player){ const e=D.querySelector(ch.player); if(e&&size(e)) return {root:e,v:(all.find(x=>e.contains(x.at))||{}).v||null}; }
    if(best) return {root:H.hasAttribute(ON)&&S.root&&S.root.contains(best.at)?S.root:whole(best.at),v:best.v};
    if(H.hasAttribute(ON)&&S.root&&size(S.root)) return {root:S.root,v:null};
    if(due('near',S.near&&S.near.isConnected&&size(S.near)?4:.9)){
      let b=null, bz=0;
      for(const e of D.querySelectorAll('iframe,[class*=player i],[id*=player i],[class*=video i],[id*=video i]')){
        if(advert(e)||named(e)) continue;
        const r=box(e), z=size(e)*(plays(e)?1.5:1), k=r.width/r.height;
        if(z>bz&&k>1.45&&k<2.2&&r.width>=seen.w*.35&&r.width<=seen.w*1.4){ b=e; bz=z; }
      }
      S.near=b;
    }
    return S.near&&{root:S.near.tagName==='IFRAME'?whole(S.near):S.near,v:null};
  }
  function whole(e){
    const r=box(e); let top=e;
    for(let p=e.parentElement;p&&p!==D.body&&p!==H;p=p.parentElement){
      const q=box(p);
      if(q.width>r.width*1.12||q.height>r.height*1.12) break;
      if(size(p)) top=p;
    }
    return top;
  }

  /* עד שהשידור רץ, מה שמסביב לנגן שקוף, והדף נשאר מסודר כמו שהוא. אחרי שהוא רץ, מה שמסביב יורד לגמרי:
     גם סרגל שהאתר מתעקש להראות, וגם העבודה שהדף היה עושה בשבילו */
  function css(){
    if(D.getElementById('shalat-css')) return;
    const e=D.createElement('style'), rest='['+WAY+']>*:not(['+WAY+']):not(['+ROOT+'])'; e.id='shalat-css';
    /* משמאל לימין: בדף עברי מה שיוצא שמאלה נחשב חלק מהדף, והמסך היה זז אליו */
    e.textContent='html['+ROOT+'-fit],html['+ROOT+'-fit] body{direction:ltr!important}html['+ROOT+'-fit]{overflow:hidden!important;background:#000!important;transform-origin:0 0!important}html['+ROOT+'-fit] body{background:#000!important}'
      +'['+WAY+']{visibility:hidden!important}'+rest+'{visibility:hidden!important;opacity:0!important;pointer-events:none!important}html['+ON+'] '+rest+'{display:none!important}'
      +'['+ROOT+']{visibility:visible!important;opacity:1!important}'+(ch.css||'');
    H.appendChild(e);
  }
  function drop(){                                           /* הדף חוזר להיות כמו שהוא */
    H.removeAttribute(ON); H.removeAttribute(ROOT+'-fit'); H.style.removeProperty('transform'); S.k=1; S.x=S.y=0;
    for(const e of S.off) e.style.removeProperty('display'); S.off=[];
    for(const e of S.way) e.removeAttribute(WAY); S.way=[];
    if(S.root){ S.root.removeAttribute(ROOT); S.root.style.removeProperty('direction'); } S.root=null; S.on=false;
  }
  function mark(root){
    if(S.root===root&&S.way.length&&S.way[0]===root.parentElement&&S.way.every(e=>e.isConnected&&e.hasAttribute(WAY))) return;
    drop(); css();
    const way=getComputedStyle(root).direction;
    H.setAttribute(ROOT+'-fit',''); S.root=root; root.setAttribute(ROOT,''); root.style.setProperty('direction',way,'important');
    for(let p=root.parentElement;p&&p!==H;p=p.parentElement){ p.setAttribute(WAY,''); S.way.push(p); }
    root.scrollIntoView({block:'start',behavior:'instant'});
  }
  /* מגדיל ומזיז את כל הדף כך שהנגן יושב בדיוק על המסך. בלי לגעת במבנה של הדף */
  function fit(root){
    if(D.fullscreenElement) return;
    if(W.scrollX||W.scrollY) W.scrollTo({top:0,left:0,behavior:'instant'});
    const r=box(root); if(!(r.width>40&&r.height>40)) return;
    const n=x=>Math.round(x*1000)/1000, k=n(Math.min(seen.w/r.width,seen.h/r.height)), x=n(seen.x+(seen.w-r.width*k)/2-r.left*k), y=n(seen.y+(seen.h-r.height*k)/2-r.top*k);
    if(H.style.transform&&Math.abs(k-S.k)*r.width<1.5&&Math.abs(x-S.x)<1.5&&Math.abs(y-S.y)<1.5) return;
    S.k=k; S.x=x; S.y=y; H.style.setProperty('transform','translate('+x+'px,'+y+'px) scale('+k+')','important');
  }
  /* רק הנגן נשאר. אם הנגן עצמו נעלם בגלל זה, חוזרים אחורה ולא מנסים שוב */
  function alone(){
    if(S.keep||D.fullscreenElement) return;
    if(!H.hasAttribute(ON)){
      H.setAttribute(ON,'');
      if(!size(S.root)){ H.removeAttribute(ON); S.keep=true; return; }
    }
    if(!S.off.length||due('off',10)) for(const p of S.way) for(const e of p.children){
      if(e.hasAttribute(WAY)||e===S.root||/^(STYLE|SCRIPT|LINK|TEMPLATE)$/.test(e.tagName)||getComputedStyle(e).display==='none') continue;
      e.style.setProperty('display','none','important'); S.off.push(e);
    }
    fit(S.root);
  }

  function report(){
    const all=videos().slice(0,3).map(({v,at})=>{ const r=box(at); return Math.round(r.width)+'x'+Math.round(r.height)+(v.paused?' עצור':' רץ')+(v.muted?' מושתק':'')+' מצב '+v.readyState+(v.error?' שגיאה '+v.error.code:''); });
    const frames=[...D.querySelectorAll('iframe')].filter(size).slice(0,3).map(f=>{ const r=box(f); let h=''; try{ h=f.getAttribute('src')?new URL(f.src,location.href).host:''; }catch(e){} return (h||'ריקה')+' '+Math.round(r.width)+'x'+Math.round(r.height); });
    const text=String((S.root||D.body||{}).innerText||'').replace(/\s+/g,' ').trim().slice(0,70);
    return [location.host+location.pathname.slice(0,40),Math.round(seen.w)+'x'+Math.round(seen.h)+(seen.x||seen.y?' מוזז '+Math.round(seen.x)+','+Math.round(seen.y):''),'סרטונים: '+(all.join(', ')||'אין'),frames.length&&'מסגרות: '+frames.join(', '),S.begin&&'נמצא לחצן הפעלה',S.taps&&'נגיעות: '+S.taps,text&&'כתוב: '+text].filter(Boolean).join(' · ');
  }

  /* מאילו אתרים הדף הביא קבצים: כמה, וכמה זמן הם עבדו ברשת. רק השמות, בלי הכתובות */
  function parts(){
    try{
      const all={}; for(const r of performance.getEntriesByType('resource')){ let h=''; try{ h=new URL(r.name).host; }catch(e){ continue; } const x=all[h]||(all[h]=[0,0]); x[0]++; x[1]=Math.max(x[1],r.responseEnd); }
      return Object.entries(all).sort((x,y)=>y[1][0]-x[1][0]).slice(0,40).map(([h,x])=>h+' '+x[0]+'/'+(x[1]/1000).toFixed(1)).join(', ');
    }catch(e){ return ''; }
  }

  /* נגיעה אמיתית, לכל היותר פעם בכמה שניות: נגיעה כפולה הייתה עוצרת את מה שהראשונה הפעילה */
  function tap(e,gap,most){
    if(S.taps>=most||S.now-S.tap<gap) return say('wait');
    const r=e.getBoundingClientRect(); S.tap=S.now; S.taps++; S.mine=false;
    return say('tap',{x:(r.left+r.width/2-seen.x)/seen.w,y:(r.top+r.height/2-seen.y)/seen.h});
  }
  const shown=e=>{ const r=box(e), c=getComputedStyle(e); return r.width>20&&r.height>8&&c.visibility!=='hidden'&&c.display!=='none'; };
  const VOICE=/(להשמעת|להפעלת|הפעל(ת|ה)?) ה?קול|ביטול ה?השתקה|(tap|click) (to|for) (unmute|sound)/i;
  function voice(root){
    for(const e of root.querySelectorAll('*')) if(!e.childElementCount&&e.textContent.length<60&&VOICE.test(e.textContent)&&shown(e)) return e;
    return null;
  }
  /* שידור שנעצר: הלחצן של האתר עצמו, שגם קופץ לרגע הנוכחי */
  const AGAIN=/^[\s▶►⏵]*(ל?חזרה לשידור( ה)?חי|ל?המשך צפייה|המשיכו לצפות)[\s▶►⏵]*$/;
  function again(root){
    const own=ch.again&&D.querySelector(ch.again); if(own&&shown(own)) return own;
    for(const e of root.querySelectorAll('button,a,[role=button]')) if(e.textContent.length<40&&AGAIN.test(e.textContent)&&shown(e)) return e;
    return null;
  }
  const play=v=>{ const r=v.play(); if(r&&r.catch) r.catch(()=>{}); };
  /* טעינה חדשה של הדף, לכל היותר פעם בשלוש דקות */
  const fresh=()=>{ try{ const k='shalat-again'; if(Date.now()-Number(sessionStorage.getItem(k)||0)>180000){ sessionStorage.setItem(k,Date.now()); location.reload(); } }catch(e){} };
  /* שידור שנעצר לבד: קופץ למה שכבר ירד, או לרגע הנוכחי של השידור החי */
  function nudge(v){
    try{
      let to=0; for(let i=0;i<v.buffered.length;i++) if(v.buffered.start(i)>v.currentTime+.05){ to=v.buffered.start(i)+.1; break; }
      if(!to&&v.seekable.length){ const end=v.seekable.end(v.seekable.length-1); if(isFinite(end)&&end-v.currentTime>20) to=end-8; }
      if(to) v.currentTime=to;
    }catch(e){}
    play(v);
  }

  if(!D.body||D.readyState==='loading') return say('wait');
  if(S.stage==='read') S.stage='parts';
  /* כל עוד אין נגן בדף, חיפוש מלא רק פעם בשנייה: מדידות תכופות היו מאטות דף שעוד נבנה */
  if(!S.v&&!S.root&&!D.querySelector('video'+(ch.start?','+ch.start:''))&&!due('full',.9)){ S.lag+=dt; return say('wait'); }
  const step=dt+S.lag; S.lag=0;
  /* רץ, נשמע ובמקום: לא נוגעים בכלום, כדי לא להכביד על הסטיק */
  if(S.on&&S.root&&S.root.isConnected&&S.v&&S.v.isConnected&&!S.v.paused){
    const v=S.v, go=v.currentTime>S.t+.02; S.t=v.currentTime;
    if(go&&!v.muted){ S.still=0; if(due('alone',11)) alone(); else fit(S.root); return say('play'); }
    if(!go){                                                 /* מחכה לרשת. נגיעה עכשיו הייתה עוצרת אותו באמת */
      /* שידור שמת לא חוזר מדחיפה, רק מטעינה חדשה, והיא לוקחת עכשיו כ-5 שניות. בדקה הראשונה ממהרים יותר */
      const was=S.still, soon=S.now<60; S.still+=dt;
      if(soon?past(was,S.still,7):past(was,S.still,10)||past(was,S.still,18)) nudge(v);
      if(past(was,S.still,a.music?40:soon?15:28)) fresh();
      return say(a.music?'play':'wait');
    }
  }
  S.on=false;
  if(S.root&&(!S.root.isConnected||!size(S.root))) drop();
  const p=pick(videos());
  if(!p){                                                    /* אין נגן: משאירים את הדף כמו שהוא, קריא */
    if(S.root) drop();
    if(getComputedStyle(D.body).backgroundColor==='rgba(0, 0, 0, 0)') H.style.setProperty('background','#fff');
    S.idle+=step; return say('wait');
  }
  mark(p.root); fit(p.root); S.stage=!p.v?'frame':p.v.readyState>0?'stream':'player';

  const v=p.v, moved=!!v&&v===S.v&&!v.paused&&v.currentTime>S.t+.02;
  S.v=v; S.t=v?v.currentTime:-1;
  if(moved){
    const e=!a.music&&voice(p.root);                         /* רץ בלי קול, והדף מבקש נגיעה */
    if(e&&S.taps<4) return tap(e,3,4);
    if(v.muted||v.volume<.5){ v.muted=false; v.volume=1; }
    if(!v.muted){ S.idle=S.still=S.taps=0; S.on=true; alone(); return say('play'); }
  }
  if(a.music){ S.idle=S.hush=0; S.heard=true; if((S.loud+=dt)>2) alone(); return say('play'); }   /* נשמע קול מהדף: השידור, או פרסומת לפניו */
  const idle=S.idle; S.loud=0; S.idle+=step;
  /* נגן במסגרת של אתר אחר (ערוץ 14): אי אפשר לראות מה קורה בתוכו. אם הוא כבר נשמע והשתתק, נגיעה עלולה לעצור אותו או ללחוץ על פרסומת, ולכן רק מחכים, ואז טוענים מחדש */
  if(!v&&S.heard){ const was=S.hush||0; S.hush=was+step; if(past(was,S.hush,20)) fresh(); if(S.hush<45) return say('wait'); }
  if(S.idle>=15&&H.hasAttribute(ON)){ S.keep=false; drop(); S.idle=0; return say('wait'); }

  /* פרסומת של הנגן עולה עכשיו מעל השידור: השידור עצמו עצור בכוונה */
  const ad=D.querySelector('.ima-ad-container'); if(ad&&shown(ad)&&S.idle<20) return say('wait');
  if(v&&v.paused&&S.idle>=2&&S.now-S.back>=6){ const e=again(p.root); if(e){ S.back=S.now; S.mine=false; e.click(); return say('wait'); } }

  S.begin=D.querySelector((ch.start?ch.start+',':'')+'.playkit-pre-playback-play-overlay');
  /* דף שמתחיל לבד (ערוץ 12). הפעלה או נגיעה שלנו בזמן שהוא עולה מבלבלות את הנגן שלו, והתמונה נשארת קפואה.
     לכן רק מחכים, ולוחצים על "הפעל" שלו רק אם הוא נשאר על המסך */
  if(ch.self&&S.idle<30){
    S.icon=S.begin&&shown(S.begin)?S.icon+dt:0;
    if(S.icon>=6&&S.now-S.tap>=8&&S.taps<6){ S.tap=S.now; S.taps++; S.begin.click(); }
    return say('wait');
  }
  /* לחצן "הפעל" שמוכר לנו. הוא מופיע רק כשהנגן מוכן, ולכן לוחצים מיד. פעם בלחיצה של הדף ופעם בנגיעה */
  if(S.begin&&box(S.begin).width>20){
    S.icon+=dt; if(S.taps>=8||S.now-S.tap<5||S.icon<.4) return say('wait');
    if(S.taps%2) return tap(S.begin,5,8);
    S.tap=S.now; S.taps++; S.mine=false; S.begin.click(); return say('wait');
  }
  S.icon=0;
  /* כבר הופעל, והתמונה בדרך: לא נוגעים. S.mine = רק אנחנו ביקשנו לנגן, והנגן של האתר אולי עוד מחכה ללחיצה */
  if(v&&!v.paused&&S.idle<25&&(!S.mine||v.readyState>=2||v.buffered.length)) return say('wait');
  if(v&&v.paused&&(v.currentSrc||v.srcObject)&&(past(idle,S.idle,3)||past(idle,S.idle,12))){ S.mine=true; play(v); return say('wait'); }
  /* מסגרת שמותר לה להתחיל לבד מקבלת קודם הזדמנות לעשות את זה */
  if(S.idle>=(ch.start?25:!v&&(plays(p.root)||[...p.root.querySelectorAll('iframe')].some(plays))?12:5)) return tap(p.root,7,ch.start?8:5);   /* כמו לחיצה על "הפעל" באמצע הנגן */
  return say('wait');
}
