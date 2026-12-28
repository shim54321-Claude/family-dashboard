/* מסדר את הדף הרשמי של הערוץ כך שהנגן שלו ממלא את המסך, ומפעיל את השידור.
   האפליקציה שבסטיק מריצה את זה בתוך הדף פעם בשנייה, עד שהשידור רץ, ואז כל 4 שניות.
   אין כאן פריצה של שום דבר: אותו נגן, אותן פרסומות, ואותה לחיצה על "הפעל" שאדם היה לוחץ.
   התשובה: play = משודר, tap = לגעת במסך בנקודה x,y (חלק מהרוחב ומהגובה), wait = עוד לא. */
function shalat(a){
  'use strict';
  const D=document, W=window, H=D.documentElement, ch=a.ch||{};
  const S=W.__shalat||(W.__shalat={n:0,idle:0,taps:0,tap:-9,v:null,t:-1,root:null});
  S.n++;
  const box=e=>e.getBoundingClientRect();
  /* מה שבאמת רואים על המסך עכשיו */
  const V=W.visualViewport, seen=V?{x:V.offsetLeft,y:V.offsetTop,w:V.width,h:V.height}:{x:0,y:0,w:innerWidth,h:innerHeight};
  const size=e=>{ const r=box(e); return r.width>=200&&r.height>=110?r.width*r.height:0; };
  const say=(s,more)=>JSON.stringify(Object.assign({s,note:s==='wait'&&(a.age>20000||S.n>25)?report():''},more));

  /* כל הסרטונים, גם בתוך רכיבים סגורים וגם במסגרות של אותו אתר. at = האלמנט שרואים בדף עצמו */
  function videos(doc,at,out){
    for(const e of doc.querySelectorAll('video,iframe,*')){
      if(e.tagName==='VIDEO') out.push({v:e,at:at||e});
      else if(e.tagName==='IFRAME'){ try{ if(e.contentDocument&&e.contentDocument.body) videos(e.contentDocument,at||e,out); }catch(x){} }
      else if(e.shadowRoot) videos(e.shadowRoot,at||e,out);
    }
    return out;
  }

  /* הנגן: הסרטון הגדול ביותר, ואיתו כל מה שמונח בדיוק עליו (לחצנים, שלט "לחץ להשמעת קול") */
  function pick(){
    const all=videos(D,null,[]).map(x=>({...x,z:size(x.at)}));
    let best=null;
    for(const x of all) if(x.z&&(!best||x.z>best.z||(x.z===best.z&&!x.v.paused&&best.v.paused))) best=x;
    if(ch.player){ const e=D.querySelector(ch.player); if(e&&size(e)) return {root:e,v:(all.find(x=>e.contains(x.at))||{}).v||null}; }
    if(best) return {root:whole(best.at),v:best.v};
    let b=null, bz=0;
    for(const e of D.querySelectorAll('iframe,[class*=player i],[id*=player i],[class*=video i],[id*=video i]')){
      const r=box(e), z=size(e), k=r.width/r.height;
      if(z>bz&&k>1.45&&k<2.2&&r.width>=seen.w*.35&&r.width<=seen.w*1.4){ b=e; bz=z; }
    }
    return b&&{root:b.tagName==='IFRAME'?whole(b):b,v:null};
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

  /* מגדיל ומזיז את כל הדף כך שהנגן יושב בדיוק על המסך, ומסתיר את השאר. בלי לגעת במבנה של הדף */
  function css(){
    let e=D.getElementById('shalat-css');
    if(!e){
      e=D.createElement('style'); e.id='shalat-css';
      /* משמאל לימין: בדף עברי מה שיוצא שמאלה נחשב חלק מהדף, והמסך היה זז אליו */
      e.textContent='html,body{direction:ltr!important}html{overflow:hidden!important;background:#000!important;transform-origin:0 0!important}body{background:#000!important}'
        +'body,body *:not([data-shalat]):not([data-shalat] *){visibility:hidden!important}[data-shalat]{visibility:visible!important;opacity:1!important}'+(ch.css||'');
      H.appendChild(e);
    }
    return e;
  }
  function fit(root,was){
    if(D.fullscreenElement){ if(was) H.style.setProperty('transform',was,'important'); return; }
    if(S.root!==root){
      if(S.root) S.root.removeAttribute('data-shalat');
      S.root=root; css().disabled=true; const way=getComputedStyle(root).direction; css().disabled=false;
      root.setAttribute('data-shalat',''); root.style.setProperty('direction',way,'important');
      root.scrollIntoView({block:'start',behavior:'instant'});
    }
    if(W.scrollX||W.scrollY) W.scrollTo({top:0,left:0,behavior:'instant'});
    const r=box(root), k=Math.min(seen.w/r.width,seen.h/r.height), n=x=>Math.round(x*1000)/1000;
    H.style.setProperty('transform','translate('+n(seen.x+(seen.w-r.width*k)/2-r.left*k)+'px,'+n(seen.y+(seen.h-r.height*k)/2-r.top*k)+'px) scale('+n(k)+')','important');
  }

  function report(){
    const all=videos(D,null,[]).slice(0,3).map(({v,at})=>{ const r=box(at); return Math.round(r.width)+'x'+Math.round(r.height)+(v.paused?' עצור':' רץ')+(v.muted?' מושתק':'')+' מצב '+v.readyState+(v.error?' שגיאה '+v.error.code:''); });
    const frames=[...D.querySelectorAll('iframe')].filter(size).slice(0,3).map(f=>{ const r=box(f); let h=''; try{ h=new URL(f.src,location.href).host; }catch(e){} return (h||'ריקה')+' '+Math.round(r.width)+'x'+Math.round(r.height); });
    const text=String((S.root||D.body||{}).innerText||'').replace(/\s+/g,' ').trim().slice(0,70);
    return [location.host+location.pathname.slice(0,40),Math.round(seen.w)+'x'+Math.round(seen.h)+(seen.x||seen.y?' מוזז '+Math.round(seen.x)+','+Math.round(seen.y):''),'סרטונים: '+(all.join(', ')||'אין'),frames.length&&'מסגרות: '+frames.join(', '),S.taps&&'נגיעות: '+S.taps,text&&'כתוב: '+text].filter(Boolean).join(' · ');
  }

  /* נגיעה אמיתית, לכל היותר פעם בכמה שניות: נגיעה כפולה הייתה עוצרת את מה שהראשונה הפעילה */
  function tap(e,gap,most){
    if(S.taps>=most||S.n-S.tap<gap) return say('wait');
    const r=box(e); S.tap=S.n; S.taps++;
    return say('tap',{x:(r.left+r.width/2-seen.x)/seen.w,y:(r.top+r.height/2-seen.y)/seen.h});
  }
  const VOICE=/(להשמעת|להפעלת|הפעל(ת|ה)?) ה?קול|ביטול ה?השתקה|(tap|click) (to|for) (unmute|sound)/i;
  function voice(root){
    for(const e of root.querySelectorAll('*')) if(!e.childElementCount&&e.textContent.length<60&&VOICE.test(e.textContent)){
      const r=box(e); if(r.width>20&&r.height>8&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none') return e;
    }
    return null;
  }

  if(!D.body||D.readyState==='loading') return say('wait');
  /* רץ, נשמע ובמקום: לא נוגעים בכלום, כדי לא להכביד על הסטיק */
  if(S.on&&S.root&&S.root.isConnected&&S.v&&S.v.isConnected&&!S.v.paused&&!S.v.muted&&S.v.currentTime>S.t+.1){
    const r=box(S.root); if(Math.abs(r.left+r.right-2*seen.x-seen.w)<6&&Math.abs(r.top+r.bottom-2*seen.y-seen.h)<6&&(Math.abs(r.width-seen.w)<4||Math.abs(r.height-seen.h)<4)){ S.t=S.v.currentTime; return say('play'); }
  }
  S.on=false;
  /* מודדים את הדף כמו שהוא, בלי ההסתרה */
  if(S.root&&!S.root.isConnected) S.root=null;
  const style=css(), was=H.style.transform;
  style.disabled=true; H.style.removeProperty('transform');
  const p=pick();
  if(!p){                                                    /* אין נגן: משאירים את הדף כמו שהוא, קריא */
    if(getComputedStyle(D.body).backgroundColor==='rgba(0, 0, 0, 0)') H.style.setProperty('background','#fff');
    S.idle++; return say('wait');
  }
  style.disabled=false; fit(p.root,was);

  const v=p.v, moved=!!v&&v===S.v&&!v.paused&&v.currentTime>S.t+.1;
  S.v=v; S.t=v?v.currentTime:-1;
  if(moved){
    const e=!a.music&&voice(p.root);                         /* רץ בלי קול, והדף מבקש נגיעה */
    if(e&&S.taps<4) return tap(e,3,4);
    if(v.muted||v.volume<.5){ v.muted=false; v.volume=1; }
    if(!v.muted){ S.idle=0; S.taps=0; S.on=true; return say('play'); }
  }
  if(a.music){ S.idle=0; return say('play'); }               /* נשמע קול מהדף: השידור, או פרסומת לפניו */
  S.idle++;
  if(v&&v.paused&&(v.currentSrc||v.srcObject)&&S.idle===3){ const r=v.play(); if(r&&r.catch) r.catch(()=>{}); return say('wait'); }
  if(ch.start&&S.idle>=3){ const e=D.querySelector(ch.start); if(e) return tap(e,6,5); }
  if(S.idle>=5) return tap(p.root,7,5);                      /* כמו לחיצה על "הפעל" באמצע הנגן */
  return say('wait');
}
