/* ============================================================
   כרטיס "מבחנים והגשות" במסך "היום" (13.12.2026, מוקאפ שאושר)
   טבלה: board_items  (kid_id, kind, title, due_date, prep_days, done_at)
   סוגים: exam 📝 · submission 📂 · reading 📖 · birthday 🎂 · note ⭐
   - הוספה ועריכה: ילד, סוג, מקצוע/נושא, תאריך, ומבחן — כמה ימים לפני להציג "להתכונן"
   - רשימה: הקרובים קודם; הגשה/קריאה — "בוצע"; כל פריט — עריכה ומחיקה (עם אישור)
   - יומן Google: אחרי שמירה מופיע כפתור שפותח אירוע מוכן ביומן
   ============================================================ */
const TZ = 'Asia/Jerusalem';
const KINDS = [
  { k: 'exam', ic: '📝', name: 'מבחן', ph: 'מקצוע — למשל חשבון' },
  { k: 'submission', ic: '📂', name: 'הגשה', ph: 'מקצוע — למשל תורה' },
  { k: 'reading', ic: '📖', name: 'קריאה', ph: 'למשל יומן קריאה' },
  { k: 'birthday', ic: '🎂', name: 'יום הולדת', ph: 'למשל יום הולדת נועה' },
  { k: 'note', ic: '⭐', name: 'הערה', ph: 'למשל להביא תחפושת' },
  { k: 'bnei_akiva', ic: '<img src="img/bnei-akiva.png" alt="" class="itlogo">', name: 'בני עקיבא', ph: 'למשל פעולה' },
  { k: 'oz', ic: '<img src="img/oz.png" alt="" class="itlogo">', name: 'עוז', ph: 'למשל פעולה' },
];
const isYouth = k => k === 'oz' || k === 'bnei_akiva';
const PREP = [[null, 'בלי'], [1, 'יום לפני'], [2, 'יומיים'], [3, '3 ימים'], [7, 'שבוע']];
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const stays = k => k === 'submission' || k === 'reading';
function dateText(iso, until) {
  const [y, m, d] = iso.split('-').map(Number);
  return (until ? 'עד ' : '') + DAYS[new Date(y, m - 1, d).getDay()] + ' ' + d + '.' + m;
}
function calUrl(kid, it) {
  const kind = KINDS.find(x => x.k === it.kind) || KINDS[4];
  const [y, m, d] = it.due_date.split('-').map(Number);
  const a = new Date(y, m - 1, d), b = new Date(y, m - 1, d + 1);
  const f = t => t.getFullYear() + String(t.getMonth() + 1).padStart(2, '0') + String(t.getDate()).padStart(2, '0');
  const text = `${isYouth(it.kind) ? '' : kind.ic + ' '}${kid ? kid.name + ' – ' : ''}${kind.name}: ${it.title}`;
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(text) +
    '&dates=' + f(a) + '/' + f(b) + '&ctz=' + encodeURIComponent(TZ) +
    '&details=' + encodeURIComponent('מלוח המבחנים בבית');
}

const CSS = `
.itcard h2{margin:0 0 10px}
.itlogo{height:1.3em;width:auto;vertical-align:middle}
.ittimewrap.hidden{display:none}
.itkids,.itkinds,.itprep{display:flex;gap:6px;flex-wrap:wrap}
.itkid{flex:1;min-width:70px;background:var(--card);color:var(--c);border:2px solid var(--line);font-weight:900;padding:10px 6px}
.itkid.on{background:var(--c);border-color:var(--c);color:#FFFFFF}
.itkind,.itp{flex:1;min-width:64px;min-height:44px;background:var(--card);color:var(--ink);border:1px solid var(--line);font-size:15px;padding:6px 8px}
.itkind.on,.itp.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.itrow{display:flex;gap:8px}.itrow>*{flex:1}
.itsave{width:100%;margin-top:12px}
.itcal{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:10px;padding:6px 6px 6px 12px;border-radius:12px;
  background:color-mix(in srgb,var(--ok) 14%,var(--card));color:var(--ok);font-weight:800}
.itcal a{min-height:44px;display:flex;align-items:center;padding:0 12px;border-radius:10px;background:var(--card);color:var(--kid1);text-decoration:none;border:1px solid var(--line)}
.itcal.hidden,.itprepwrap.hidden,.itedit.hidden{display:none}
.itlist{margin-top:14px;display:flex;flex-direction:column;gap:6px}
.itli{display:flex;align-items:center;gap:8px;border:1px solid var(--line);border-inline-start:5px solid var(--c);border-radius:12px;padding:6px 8px}
.itli .ic{font-size:20px}
.itli .tx{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.25}
.itli .tx b{font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.itli .tx span{font-size:12.5px;color:var(--ink-soft)}
.itli .tx span.late{color:var(--alert,#9C6B1F);font-weight:800}
.itli button{min-height:40px;padding:6px 10px;font-size:13.5px;flex:none}
.itli .ok{background:var(--ok);color:#fff;border:0}
.itempty{color:var(--ink-faint);font-size:14px;padding:6px 0}
.itedit{font-size:13px;color:var(--ink-soft);margin-top:8px}
.itedit button{min-height:36px;padding:4px 10px;font-size:13px;margin-inline-start:6px}
`;

export async function mountItemsCard(el, { db, kids, ask, toast }) {
  if (!el) return;
  if (!document.getElementById('itcss')) { const s = document.createElement('style'); s.id = 'itcss'; s.textContent = CSS; document.head.appendChild(s); }
  const KIDS = (kids || []).filter(k => k.show_schedule !== false);
  const st = { kid: KIDS[0] ? KIDS[0].id : null, kind: 'exam', prep: 7, editing: null, items: [] };

  el.className = 'card itcard';
  el.innerHTML = `
    <h2>📝 מבחנים והגשות</h2>
    <div class="itkids" id="itKids"></div>
    <label>מה</label>
    <div class="itkinds" id="itKinds"></div>
    <label for="itTitle" id="itTitleLbl">מקצוע</label>
    <input id="itTitle" maxlength="40" autocomplete="off">
    <label for="itDate" id="itDateLbl">תאריך</label>
    <input id="itDate" type="date">
    <div class="ittimewrap hidden" id="itTimeWrap"><label for="itTime">שעה (לא חובה)</label><input id="itTime" type="time"></div>
    <div class="itprepwrap" id="itPrepWrap">
      <label>להציג "להתכונן" מ־</label>
      <div class="itprep" id="itPrep"></div>
    </div>
    <div class="itedit hidden" id="itEditBar">עורכים פריט קיים <button type="button" class="ghost" id="itCancel">ביטול עריכה</button></div>
    <button type="button" class="itsave" id="itSave">שמירה</button>
    <div class="itcal hidden" id="itCal"><span id="itCalTxt">נשמר ✓</span><a id="itCalA" href="#" target="_blank" rel="noopener">הוספה ליומן Google</a></div>
    <div class="itlist" id="itList"></div>`;
  const $ = id => el.querySelector('#' + id);

  function renderForm() {
    $('itKids').innerHTML = KIDS.map(k => `<button type="button" class="itkid${st.kid === k.id ? ' on' : ''}" aria-pressed="${st.kid === k.id}" data-k="${k.id}" style="--c:${esc(k.color)}">${esc(k.name)}</button>`).join('');
    $('itKinds').innerHTML = KINDS.map(x => `<button type="button" class="itkind${st.kind === x.k ? ' on' : ''}" aria-pressed="${st.kind === x.k}" data-t="${x.k}">${x.ic} ${x.name}</button>`).join('');
    $('itPrep').innerHTML = PREP.map(([v, t]) => `<button type="button" class="itp${st.prep === v ? ' on' : ''}" data-p="${v === null ? '' : v}">${t}</button>`).join('');
    const kind = KINDS.find(x => x.k === st.kind);
    $('itTitle').placeholder = kind.ph;
    $('itTitleLbl').textContent = st.kind === 'exam' || st.kind === 'submission' ? 'מקצוע' : 'מה כתוב בלוח';
    $('itDateLbl').textContent = stays(st.kind) ? 'עד מתי' : 'תאריך';
    $('itPrepWrap').classList.toggle('hidden', st.kind !== 'exam');
    $('itTimeWrap').classList.toggle('hidden', !isYouth(st.kind));
    $('itEditBar').classList.toggle('hidden', !st.editing);
    $('itSave').textContent = st.editing ? 'שמירת השינוי' : 'שמירה';
    $('itKids').querySelectorAll('[data-k]').forEach(b => b.onclick = () => { st.kid = +b.dataset.k; renderForm(); });
    $('itKinds').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { st.kind = b.dataset.t; renderForm(); });
    $('itPrep').querySelectorAll('[data-p]').forEach(b => b.onclick = () => { st.prep = b.dataset.p === '' ? null : +b.dataset.p; renderForm(); });
  }

  async function load() {
    const from = new Date(); from.setDate(from.getDate() - 60);
    const { data, error } = await db.from('board_items').select('*')
      .gte('due_date', new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(from)).is('done_at', null)
      .order('due_date', { ascending: true });
    if (error) { $('itList').innerHTML = '<div class="itempty">לא הצלחתי לטעון את הרשימה</div>'; return; }
    const today = todayIso();
    st.items = (data || []).filter(x => stays(x.kind) || x.due_date >= today);
    renderList();
  }
  function renderList() {
    const today = todayIso();
    if (!st.items.length) { $('itList').innerHTML = '<div class="itempty">אין פריטים קרובים</div>'; return; }
    $('itList').innerHTML = st.items.map(x => {
      const kid = KIDS.find(k => k.id === x.kid_id) || { name: '', color: '#888' };
      const kind = KINDS.find(t => t.k === x.kind) || KINDS[4];
      const late = stays(x.kind) && x.due_date < today;
      const prep = x.kind === 'exam' && x.prep_days != null ? ` · להתכונן ${x.prep_days === 7 ? 'שבוע' : x.prep_days === 1 ? 'יום' : x.prep_days + ' ימים'} לפני` : '';
      return `<div class="itli" style="--c:${esc(kid.color)}"><span class="ic">${kind.ic}</span>` +
        `<div class="tx"><b>${esc(kid.name)} · ${esc(x.title)}</b><span class="${late ? 'late' : ''}">${dateText(x.due_date, stays(x.kind))}${x.at_time ? ' ' + String(x.at_time).slice(0, 5) : ''}${late ? ' · באיחור' : ''}${prep}</span></div>` +
        (stays(x.kind) ? `<button type="button" class="ok" data-done="${x.id}">בוצע</button>` : '') +
        `<button type="button" class="ghost" data-edit="${x.id}">עריכה</button>` +
        `<button type="button" class="ghost" data-del="${x.id}" aria-label="מחיקה">✕</button></div>`;
    }).join('');
    $('itList').querySelectorAll('[data-done]').forEach(b => b.onclick = () => markDone(+b.dataset.done));
    $('itList').querySelectorAll('[data-edit]').forEach(b => b.onclick = () => startEdit(+b.dataset.edit));
    $('itList').querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(+b.dataset.del));
  }
  async function audit(intent, action, prev, next, result) {
    try { await db.from('audit_log').insert({ intent, entity: 'board_items', action, previous_value: prev, new_value: next, verification_result: result, source: 'daily.html' }); } catch (_) { }
  }
  function startEdit(id) {
    const x = st.items.find(i => i.id === id); if (!x) return;
    st.editing = id; st.kid = x.kid_id; st.kind = x.kind; st.prep = x.prep_days;
    $('itTitle').value = x.title; $('itDate').value = x.due_date; $('itTime').value = x.at_time ? String(x.at_time).slice(0, 5) : '';
    $('itCal').classList.add('hidden');
    renderForm(); $('itTitle').focus();
  }
  function resetForm() { st.editing = null; $('itTitle').value = ''; $('itDate').value = ''; $('itTime').value = ''; renderForm(); }
  $('itCancel').onclick = resetForm;

  $('itSave').onclick = async () => {
    const title = $('itTitle').value.trim(), due = $('itDate').value;
    if (!st.kid) { toast('בחרו ילד', true); return; }
    if (!title) { toast('כתבו מקצוע או נושא', true); return; }
    if (!due) { toast('בחרו תאריך', true); return; }
    const row = { kid_id: st.kid, kind: st.kind, title, due_date: due, prep_days: st.kind === 'exam' ? st.prep : null, at_time: isYouth(st.kind) && $('itTime').value ? $('itTime').value : null, updated_at: new Date().toISOString() };
    try {
      let saved;
      if (st.editing) {
        const prev = st.items.find(i => i.id === st.editing);
        const ok = await ask('לשמור את השינוי?', `${title} · ${dateText(due, stays(st.kind))}`, { danger: false, yes: 'שמירה' });
        if (!ok) return;
        const { data, error } = await db.from('board_items').update(row).eq('id', st.editing).select().single();
        if (error) throw error; saved = data;
        await audit('edit board item (daily)', 'update', prev, data, 'ok');
      } else {
        const { data, error } = await db.from('board_items').insert(row).select().single();
        if (error) throw error; saved = data;
        await audit('add board item (daily)', 'insert', null, data, 'ok');
      }
      const kid = KIDS.find(k => k.id === saved.kid_id);
      $('itCalA').href = calUrl(kid, saved);
      $('itCalTxt').textContent = st.editing ? 'עודכן ✓' : 'נשמר ✓';
      $('itCal').classList.remove('hidden');
      toast('נשמר');
      resetForm(); await load();
    } catch (e) { console.error(e); toast('השמירה נכשלה', true); }
  };

  async function markDone(id) {
    const x = st.items.find(i => i.id === id); if (!x) return;
    const kid = KIDS.find(k => k.id === x.kid_id) || {};
    if (!await ask('לסמן שבוצע?', `${kid.name || ''} · ${x.title} — ייעלם מהלוח`, { danger: false, yes: 'בוצע' })) return;
    const { data, error } = await db.from('board_items').update({ done_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', id).select().single();
    if (error) { toast('לא נשמר', true); return; }
    await audit('mark board item done (daily)', 'update', x, data, 'ok');
    toast('סומן ✓'); await load();
  }
  async function del(id) {
    const x = st.items.find(i => i.id === id); if (!x) return;
    const kid = KIDS.find(k => k.id === x.kid_id) || {};
    if (!await ask('למחוק?', `${kid.name || ''} · ${x.title} · ${dateText(x.due_date, stays(x.kind))}`, { yes: 'מחיקה' })) return;
    const { error } = await db.from('board_items').delete().eq('id', id);
    if (error) { toast('המחיקה נכשלה', true); return; }
    await audit('delete board item (daily)', 'delete', x, null, 'ok');
    if (st.editing === id) resetForm();
    toast('נמחק'); await load();
  }

  renderForm();
  await load();
}
