/* ============================================================
   כרטיס "הודעה לשבת" במסך "היום" (25.12.2026, מוקאפ שאושר)
   מכינים מראש הודעות, מתכונים או תמונות לשבת/חג הקרובים, כל אחת בשעות שלה.
   הנתונים: schedule_overrides, scope='full', עם start_time/end_time — אותה טבלה
   של "כיסוי ללוח", ולכן מה שנשמר כאן מופיע גם שם, ולהפך.
   הלוח מציג במצב שבת רק הודעות שהוגדרו להן שעות (index.html).
   ============================================================ */
const TZ = 'Asia/Jerusalem', LAT = 32.0702, LON = 35.0542;
const WD = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const isoOf = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const hmOf = d => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
const hm = v => v ? String(v).slice(0, 5) : '';
const utc = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const addDays = (iso, n) => { const d = utc(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const wday = iso => WD[utc(iso).getUTCDay()];
const dm = iso => { const p = iso.split('-'); return (+p[2]) + '.' + (+p[1]); };
const strip = s => String(s || '').replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, '');

/* השבת או החג הקרובים (כולל זה שנמשך עכשיו) — אותו חישוב כמו בלוח */
export async function nextOccasion(now = new Date(), overrides = []) {
  try {
    const { HebrewCalendar, Location, flags } = await import('https://esm.sh/@hebcal/core@5');
    const loc = new Location(LAT, LON, true, TZ, 'Custom', 'IL');
    const day = n => new Date(now.getTime() + n * 86400000);
    const evs = HebrewCalendar.calendar({ start: day(-4), end: day(14), location: loc, il: true, candlelighting: true, sedrot: true });
    const wins = []; let open = null;
    for (const ev of evs) {
      if (!ev.eventTime) continue;
      if (ev.getDesc() === 'Candle lighting') { if (!open) open = ev.eventTime; }
      else if (ev.getDesc() === 'Havdalah' && open) {
        const last = wins[wins.length - 1];
        if (last && open - last.out < 3600000) last.out = ev.eventTime; else wins.push({ in: open, out: ev.eventTime });
        open = null;
      }
    }
    const w = wins.find(x => x.out.getTime() + 30 * 60000 > now.getTime());
    if (w) {
      const first = isoOf(w.in), last = isoOf(w.out), days = [];
      for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
      const names = evs.filter(e => !e.eventTime).map(e => ({ iso: isoOf(e.getDate().greg()), e }))
        .filter(x => x.iso > first && x.iso <= last && ((flags.CHAG && (x.e.getFlags() & flags.CHAG)) || (x.e.getFlags() & flags.PARSHA_HASHAVUA)))
        .map(x => strip(x.e.render('he')).replace(/\s*\d{4}$/, '')).filter((n, i, a) => a.indexOf(n) === i);
      const o = overrides.find(x => x.date === first && x.candle_time);
      return { days, candles: o ? hm(o.candle_time) : hmOf(w.in), name: names.join(' · ') };
    }
  } catch (e) { console.warn('hebcal unavailable', e); }
  /* בלי ספריית הלוח העברי — יום שישי ושבת הקרובים */
  let d = isoOf(now); const g = utc(d).getUTCDay();
  d = addDays(d, g === 6 ? -1 : 5 - g);
  return { days: [d, addDays(d, 1)], candles: null, name: '' };
}

const CSS = `
.shm{display:flex;flex-direction:column;gap:10px}
.card.shm h2{margin:0}
#shabbatMsg{scroll-margin-top:96px}
.shm .sub{font-size:14px;color:var(--ink-soft);margin-top:-6px}
.shm label,.shm .lb{margin:6px 0 0;font-size:13px;font-weight:700;color:var(--ink-soft)}
.shm h3{font-family:var(--font-display);font-size:15.5px;font-weight:800;margin-top:6px}
.shmseg{display:flex;flex-wrap:wrap;gap:3px;background:var(--soft);border-radius:12px;padding:3px}
.shmseg button{flex:1;min-width:92px;min-height:44px;padding:6px;border-radius:9px;background:transparent;color:var(--ink-soft);font-family:var(--font-display);font-size:14.5px}
.shmseg button.on{background:var(--ink);color:var(--bg)}
.shmtimes{display:flex;gap:10px}.shmtimes>div{flex:1;min-width:0}
.shmtimes input{text-align:center;font-size:18px;font-weight:700}
.shmchips{display:flex;gap:8px;flex-wrap:wrap}
.shmchips button{min-height:44px;padding:0 14px;border-radius:999px;background:var(--card);color:var(--ink);border:1px solid var(--edge);font-size:15px}
.shmgap{border:1.5px dashed var(--line);border-radius:12px;padding:9px 14px;font-size:14px;font-weight:600;color:var(--ink-soft)}
.shmit{display:flex;align-items:center;gap:8px;background:var(--soft);border-radius:12px;padding:12px 14px}
.shmit .tx{flex:1;min-width:0}
.shmit b{display:block;font-family:var(--font-display);font-size:16.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.shmit .kd{font-size:13.5px;color:var(--ink-soft)}
.shmit .hr{font-family:var(--font-display);font-weight:800;font-size:18px}
.shmprev{aspect-ratio:16/9;border:1px solid var(--line);border-radius:10px;background:var(--bg);padding:9px 12px;overflow:hidden;display:flex;flex-direction:column;gap:6px;font-size:14px;line-height:1.45}
.shmprev .top{display:flex;justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:4px;font-family:var(--font-display);font-size:12px;font-weight:700;flex-shrink:0}
.shmprev .pb{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:4px}
.shmprev .pb.pic{align-items:center;text-align:center}
.shmprev img{flex:1;min-height:0;max-width:100%;object-fit:contain}
.shmprev .ttl,.shmprev .rcttl{font-family:var(--font-display);font-weight:900;font-size:19px;line-height:1.2}
.shmprev .rccols{display:flex;gap:10px;font-size:11.5px;line-height:1.35}
.shmprev .rcing{flex:0 0 36%}.shmprev .rcsteps{flex:1;min-width:0}
.shmprev .rch{font-weight:800}.shmprev .rcs{display:flex;gap:5px}.shmprev .rcn{font-weight:800}
.shm .w{width:100%}
.shm .hide{display:none!important}
`;
const PH = 'מג׳דרה\nמצרכים:\n500 גר׳ עדשים ירוקות\n6 בצלים גדולים\nהכנה:\nלבשל את העדשים 18 דקות\nלטגן את הבצל עד חום כהה';
const PEN = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4L16 5l3 3L8 19Z"/></svg>';
const BIN = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';

export function mountShabbatMsg(el, { db, bucket, ask, toast, parse, renderRecipe, get, set }) {
  if (!el) return null;
  if (!document.getElementById('shmcss')) { const s = document.createElement('style'); s.id = 'shmcss'; s.textContent = CSS; document.head.appendChild(s); }
  el.className = 'card shm';
  let occ = null, f = null, base = '', busy = false;      /* f = הטופס הפתוח, או null כשמוצגת הרשימה */
  const q = s => el.querySelector(s);
  const inOcc = o => o.scope === 'full' && !o.kid && occ.days.includes(o.date) && (o.start_time || o.end_time);
  const rowsOf = d => get().filter(o => inOcc(o) && o.date === d).sort((a, b) => hm(a.start_time).localeCompare(hm(b.start_time)));
  const dirty = () => !!f && JSON.stringify(f) !== base;
  const titleOf = o => {
    const p = parse(o.note);
    if (p.kind === 'recipe') return p.title || 'מתכון';
    if (p.kind === 'list') return p.title.replace(/\s*:$/, '');
    return p.kind === 'text' ? p.text.split('\n')[0] : 'תמונה';
  };
  const kindOf = o => o.image_url ? (o.note ? 'תמונה עם כיתוב' : 'תמונה') : parse(o.note).kind === 'recipe' ? 'מתכון' : 'טקסט';
  const hours = o => o.start_time && o.end_time ? hm(o.start_time) + ' עד ' + hm(o.end_time)
    : o.start_time ? 'מ-' + hm(o.start_time) : 'עד ' + hm(o.end_time);
  const head = () => `<h2>הודעה לשבת</h2><div class="sub">${esc([occ.name, wday(occ.days[0]) + ' ' + dm(occ.days[0]) + ' עד ' + wday(occ.days[occ.days.length - 1]) + ' ' + dm(occ.days[occ.days.length - 1])].filter(Boolean).join(' · '))}</div>`;

  function list() {
    const any = occ.days.some(d => rowsOf(d).length);
    let h = head() + '<button type="button" class="w" data-new>הודעה חדשה</button>';
    if (!any) h += '<div class="shmgap">עוד אין הודעות. בשבת יוצגו זמני התפילה כרגיל.</div>';
    else occ.days.forEach((d, i) => {
      const rows = rowsOf(d); if (!rows.length) return;
      h += `<h3>${wday(d)} ${dm(d)}</h3>`;
      if (i === 0 && hm(rows[0].start_time) > '12:00') h += '<div class="shmgap">12:00 – מסך שבת עולה, זמני התפילה</div>';
      rows.forEach((o, j) => {
        h += `<div class="shmit"><div class="tx"><b>${esc(titleOf(o))}</b><div class="kd">${kindOf(o)}</div><div class="hr">${hours(o)}</div></div>` +
          `<button type="button" class="iconbtn" data-edit="${o.id}" aria-label="עריכה: ${esc(titleOf(o))}">${PEN}</button>` +
          `<button type="button" class="iconbtn del" data-del="${o.id}" aria-label="מחיקה: ${esc(titleOf(o))}">${BIN}</button></div>`;
        const next = rows[j + 1], end = hm(o.end_time);
        if (end && !(next && hm(next.start_time) <= end) && !(i === 0 && end < '12:00')) h += `<div class="shmgap">${end} – חזרה לזמני התפילה</div>`;
      });
    });
    if (any) h += '<div class="sub" style="margin:0">הכול עולה ויורד לבד לפי השעות. אין צורך לגעת בטלפון בשבת.</div>';
    el.innerHTML = h;
    q('[data-new]').onclick = () => openForm();
    el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openForm(get().find(o => String(o.id) === b.dataset.edit)));
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(get().find(o => String(o.id) === b.dataset.del)));
  }

  function defaults(day) {
    const i = occ.days.indexOf(day);
    return i === 0 ? ['13:00', '16:00'] : ['09:00', '11:00'];
  }
  function openForm(o) {
    if (o) f = { id: o.id, mode: o.image_url ? 'pic' : 'text', note: o.note || '', image: o.image_url || null, day: o.date, from: hm(o.start_time), to: hm(o.end_time) };
    else {
      const today = isoOf(new Date()), day = occ.days.includes(today) ? today : occ.days[0], [from, to] = defaults(day);
      f = { id: null, mode: 'text', note: '', image: null, day, from, to };
    }
    base = JSON.stringify(f); form(); el.scrollIntoView({ block: 'start' });
  }

  function form() {
    const today = isoOf(new Date());
    el.innerHTML = head() + `
      <div class="lb">מה להציג</div>
      <div class="shmseg" role="group" aria-label="מה להציג">
        <button type="button" data-mode="text" aria-pressed="${f.mode === 'text'}" class="${f.mode === 'text' ? 'on' : ''}">טקסט או מתכון</button>
        <button type="button" data-mode="pic" aria-pressed="${f.mode === 'pic'}" class="${f.mode === 'pic' ? 'on' : ''}">תמונה</button></div>
      <div class="${f.mode === 'pic' ? '' : 'hide'}">
        <button type="button" class="ghost w" data-pick>${f.image ? 'החלפת התמונה' : 'בחירת תמונה'}</button>
        <input type="file" accept="image/*" id="shmFile" class="hide" aria-label="בחירת תמונה"></div>
      <label for="shmNote">${f.mode === 'pic' ? 'כיתוב מתחת לתמונה (רשות)' : 'הטקסט'}</label>
      <textarea id="shmNote" rows="${f.mode === 'pic' ? 2 : 7}" placeholder="${f.mode === 'pic' ? 'למשל: לצאת מהבית ב-10:45' : esc(PH)}">${esc(f.note)}</textarea>
      <div class="sub ${f.mode === 'pic' ? 'hide' : ''}" style="margin:0">למתכון: שורת "מצרכים:" ואחריה שורת "הכנה:". יש קישור למתכון? שולחים אותו לקלוד בצ׳אט, והוא מסדר ומעלה.</div>
      <div class="lb">מתי</div>
      <div class="shmseg" role="group" aria-label="באיזה יום">${occ.days.map(d => `<button type="button" data-day="${d}" aria-pressed="${f.day === d}" class="${f.day === d ? 'on' : ''}">${wday(d)} ${dm(d)}</button>`).join('')}</div>
      <div class="shmtimes"><div><label for="shmFrom">משעה</label><input type="time" id="shmFrom" value="${f.from}"></div>
        <div><label for="shmTo">עד שעה</label><input type="time" id="shmTo" value="${f.to}"></div></div>
      <div class="shmchips">
        ${occ.candles && f.day === occ.days[0] ? '<button type="button" data-candles>עד הדלקת נרות</button>' : ''}
        ${f.day === today ? '<button type="button" data-now>להציג מעכשיו</button>' : ''}</div>
      <div class="lb">כך זה ייראה על הלוח</div>
      <div class="shmprev" id="shmPrev"></div>
      <button type="button" class="w" data-save>${f.id ? 'שמירת השינויים' : 'הוספה ללוח'}</button>
      <button type="button" class="ghost w" data-cancel>ביטול</button>`;
    el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { f.mode = b.dataset.mode; form(); });
    el.querySelectorAll('[data-day]').forEach(b => b.onclick = () => {
      const [a, z] = defaults(f.day);                       /* השעות מתחלפות רק אם עוד לא נגעו בהן */
      if (!f.id && f.from === a && f.to === z) [f.from, f.to] = defaults(b.dataset.day);
      f.day = b.dataset.day; form();
    });
    q('#shmNote').oninput = e => { f.note = e.target.value; preview(); };
    q('#shmFrom').oninput = e => { f.from = e.target.value; preview(); };
    q('#shmTo').oninput = e => { f.to = e.target.value; preview(); };
    q('[data-pick]').onclick = () => q('#shmFile').click();
    q('#shmFile').onchange = e => upload(e.target.files[0]);
    if (q('[data-candles]')) q('[data-candles]').onclick = () => { f.to = occ.candles; form(); };
    if (q('[data-now]')) q('[data-now]').onclick = () => { f.from = hmOf(new Date()); form(); };
    q('[data-save]').onclick = save;
    q('[data-cancel]').onclick = async () => {
      if (dirty() && !await ask('לצאת בלי לשמור?', 'מה שכתבת בהודעה לשבת לא יישמר.', { yes: 'לצאת' })) return;
      f = null; list();
    };
    preview();
  }

  function preview() {
    const box = q('#shmPrev'); if (!box) return;
    box.innerHTML = `<div class="top"><span>${f.day === occ.days[0] ? 'ערב ' + (utc(occ.days[occ.days.length - 1]).getUTCDay() === 6 && occ.days.length === 2 ? 'שבת' : 'חג') : 'יום ' + wday(f.day)} ${esc(f.from)}</span><span>${occ.candles ? 'הדלקת נרות ' + occ.candles : ''}</span></div>`;
    const pb = document.createElement('div'); pb.className = 'pb'; box.appendChild(pb);
    const b = f.mode === 'pic' ? pb : pb.appendChild(document.createElement('div'));
    const add = (c, t) => { const d = document.createElement('div'); d.className = c; d.textContent = t; b.appendChild(d); };
    if (f.mode === 'pic') {
      b.classList.add('pic');
      if (f.image) { const i = new Image(); i.alt = ''; i.src = f.image; b.appendChild(i); } else add('', 'עוד לא נבחרה תמונה');
      if (f.note.trim()) add('ttl2', f.note.trim());
      return;
    }
    const p = parse(f.note);
    if (p.kind === 'recipe') renderRecipe(b, p);
    else if (p.kind === 'list') { add('ttl', p.title); p.items.forEach(t => add('', '• ' + t)); }
    else if (p.kind === 'text') { add('ttl', p.text); b.firstChild.style.whiteSpace = 'pre-line'; }
    else add('', 'כאן יופיע הטקסט');
    /* כמו בלוח: טקסט ארוך מוקטן עד שהכול נכנס */
    for (let z = 1; z > 0.35 && b.getBoundingClientRect().height > pb.clientHeight; z -= 0.05) b.style.zoom = z.toFixed(2);
  }

  async function upload(file) {
    if (!file || busy) return;
    const mine = f; busy = true; toast('מעלה תמונה…');
    try {
      const name = 'cover-' + Date.now() + '-' + file.name.replace(/[^\w.\-]/g, '_');
      const { error } = await db.storage.from(bucket).upload(name, file, { contentType: file.type });
      if (error) throw error;
      mine.image = db.storage.from(bucket).getPublicUrl(name).data.publicUrl;
      if (f === mine) form();
      toast('התמונה הועלתה');
    } catch (e) { toast('העלאת התמונה נכשלה', true); console.error(e); } finally { busy = false; }
  }

  async function save() {
    if (busy) return;
    const note = f.note.trim() || null, image = f.mode === 'pic' ? f.image : null;
    if (f.mode === 'pic' && !image) { toast('בחרו תמונה', true); return; }
    if (!note && !image) { toast('כתבו מה להציג', true); return; }
    if (!f.from || !f.to) { toast('בחרו שעת התחלה ושעת סיום', true); return; }
    if (f.to <= f.from) { toast('שעת הסיום צריכה להיות אחרי שעת ההתחלה', true); return; }
    const hit = rowsOf(f.day).find(o => o.id !== f.id && (hm(o.start_time) || '00:00') < f.to && (hm(o.end_time) || '24:00') > f.from);
    if (hit) { toast('בשעות האלה כבר מוכנה הודעה: ' + titleOf(hit), true); return; }
    const row = { date: f.day, kid: null, note, scope: 'full', image_url: image, start_time: f.from, end_time: f.to };
    busy = true;
    try {
      const t = db.from('schedule_overrides');
      const r = f.id ? await t.update(row).eq('id', f.id).select() : await t.insert({ ...row, group_id: crypto.randomUUID() }).select();
      if (r.error || !r.data || !r.data.length) throw r.error || new Error('no row saved');
      const was = f.id; f = null;
      set(get().filter(o => o.id !== r.data[0].id).concat(r.data));
      list(); toast(was ? 'עודכן' : 'נוסף ללוח');
    } catch (e) { toast('השמירה נכשלה', true); console.error(e); } finally { busy = false; }
  }

  async function del(o) {
    if (!o || !await ask('מחיקת הודעה', 'למחוק את "' + titleOf(o) + '" של ' + wday(o.date) + ', ' + hours(o) + '?', { yes: 'מחיקה' })) return;
    try {
      const { error } = await db.from('schedule_overrides').delete().eq('id', o.id);
      if (error) throw error;
      set(get().filter(x => x.id !== o.id)); list(); toast('נמחק');
    } catch (e) { toast('המחיקה נכשלה', true); console.error(e); }
  }

  (async () => {
    let zo = [];
    try { zo = (await db.from('zmanim_overrides').select('*')).data || []; } catch (e) { /* בלי דריסות */ }
    occ = await nextOccasion(new Date(), zo); list();
  })();
  return { refresh() { if (occ && !f) list(); }, dirty };
}
