/* ============================================================
   לשונית "חופשות" בלוח הבקרה (6.12.2026, מוקאפ שאושר).
   - כרטיס מצב, רשימת החופשות עם מתג, "+ חופש משלנו"
   - שבוע החופש כמו בלוח: "+" לכל יום, לחיצה על אירוע = עריכה
   - נרות רק בימי חנוכה, עם "חזרה לאוטומטי"
   נתונים:
     school_calendar (kind='vacation')      חופשות רשמיות
     settings.vacation_board_manual (JSON)  [{id,mode:'on',from,to,label,disabled}] חופש משלנו
                                            [{mode:'off',from,to,ref}]               חופשה רשמית מוסתרת
     vacation_plan                          אירועים (event) ושינויי הדלקה (candle)
   ============================================================ */
const TZ = 'Asia/Jerusalem', LAT = 32.0702, LON = 35.0542;
const NER = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי', 'שמיני'];
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DAYS_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const HEB_EN = new Intl.DateTimeFormat('en-u-ca-hebrew-nu-latn', { day: 'numeric', month: 'long' });
const HEB_HE = new Intl.DateTimeFormat('he-u-ca-hebrew-nu-latn', { day: 'numeric', month: 'long' });
const CLOCK = new Intl.DateTimeFormat('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const GEM = [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'], [30, 'ל'], [20, 'כ'], [10, 'י'],
  [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']];
const HOLIDAY_OK = /^(Erev (Pesach|Sukkot|Shavuot|Rosh Hashana|Yom Kippur)|Pesach (I|II|III|IV|V|VI|VII)\b|Sukkot|Shavuot|Rosh Hashana( \d+| II)$|Yom Kippur|Shmini Atzeret|Simchat Torah|Purim$|Shushan Purim$|Ta'anit Esther|Tzom Gedaliah|Asara B'Tevet|Tzom Tammuz|Tish'a B'Av|Erev Tish'a B'Av|Tu BiShvat|Lag BaOmer|Yom HaShoah|Yom HaZikaron|Yom HaAtzma'ut|Yom Yerushalayim)/;

const esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const stripNikud = s => String(s || '').replace(/[֑-ֽֿ-ׇ]/g, '');
const noon = d => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
const addD = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d, 12); };
const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const sundayOf = d => addD(d, -d.getDay());
const dm = d => `${d.getDate()}.${d.getMonth() + 1}`;
function rangeText(from, to) {
  const a = parse(from), b = parse(to || from);
  if (from === (to || from)) return dm(a);
  return a.getMonth() === b.getMonth() ? `${a.getDate()}–${dm(b)}` : `${dm(a)}–${dm(b)}`;
}
function gematriya(n) {
  let out = '', rest = n;
  while (rest > 0) {
    if (rest === 15) { out += 'טו'; break; }
    if (rest === 16) { out += 'טז'; break; }
    const [v, l] = GEM.find(([x]) => x <= rest); out += l; rest -= v;
  }
  return out.length === 1 ? out + '׳' : out.slice(0, -1) + '״' + out.slice(-1);
}
function hebDM(d) {
  const p = HEB_EN.formatToParts(noon(d));
  return { day: parseInt((p.find(x => x.type === 'day') || {}).value, 10), month: String((p.find(x => x.type === 'month') || {}).value || '') };
}
function hebMonthHe(d) {
  const p = HEB_HE.formatToParts(noon(d));
  return stripNikud((p.find(x => x.type === 'month') || {}).value || '').replace(/^ב/, '');
}
const hebShort = d => gematriya(hebDM(d).day) + ' ב' + hebMonthHe(d);
function chanukahK(d) {
  for (let k = 0; k <= 8; k++) { const x = hebDM(addD(d, -k)); if (/^Kislev/.test(x.month) && x.day === 24) return k; }
  return -1;
}
function rcTag(d) {
  const x = hebDM(d);
  if (x.day === 30) return 'ראש חודש ' + hebMonthHe(addD(d, 1)) + ' · יום א׳';
  if (x.day === 1 && !/^Tishri/.test(x.month)) { const p = hebDM(addD(d, -1)); return 'ראש חודש ' + hebMonthHe(d) + (p.day === 30 ? ' · יום ב׳' : ''); }
  return '';
}
const vacTitle = name => name ? (/^ה?חופש/.test(name) ? name : 'חופש ' + name) : 'לוח חופש';

let hebcal = null;
async function loadHebcal() { if (hebcal) return hebcal; try { hebcal = await import('https://esm.sh/@hebcal/core@5'); } catch (e) { hebcal = null; } return hebcal; }
function holidayTags(d) {
  if (!hebcal) return [];
  try {
    const { HebrewCalendar, flags } = hebcal;
    const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const want = flags.CHAG | flags.EREV | flags.CHOL_HAMOED | flags.MINOR_HOLIDAY | flags.MINOR_FAST | flags.MAJOR_FAST | flags.MODERN_HOLIDAY;
    const out = [];
    for (const ev of HebrewCalendar.calendar({ start: s, end: s, il: true })) {
      const desc = ev.getDesc(), f = ev.getFlags();
      if (!(f & want) || (f & flags.CHANUKAH_CANDLES) || (f & flags.ROSH_CHODESH) || !HOLIDAY_OK.test(desc)) continue;
      let t;
      if (/^Pesach (II|III|IV|V|VI) \(CH''M\)$/.test(desc)) t = 'חול המועד פסח';
      else if (/^Sukkot (II|III|IV|V|VI) \(CH''M\)$/.test(desc)) t = 'חול המועד סוכות';
      else if (/Hoshana Raba/.test(desc)) t = 'הושענא רבה';
      else if (desc === 'Shmini Atzeret') t = 'שמיני עצרת · שמחת תורה';
      else if (desc === 'Pesach I') t = 'פסח';
      else if (desc === 'Pesach VII') t = 'שביעי של פסח';
      else if (desc === 'Sukkot I') t = 'סוכות';
      else if (/^Rosh Hashana \d+$/.test(desc)) t = 'ראש השנה';
      else if (desc === 'Rosh Hashana II') t = 'ראש השנה · יום ב׳';
      else if (desc === 'Shavuot') t = 'שבועות';
      else t = stripNikud(ev.render('he') || '').trim();
      if (t && !out.includes(t)) out.push(t);
    }
    return out;
  } catch (e) { return []; }
}
function sunsetHM(d) {
  if (!hebcal) return '';
  try {
    const { Zmanim, Location } = hebcal;
    const t = new Zmanim(new Location(LAT, LON, true, TZ, 'Custom', 'IL'), noon(d), false).sunset();
    return t && !isNaN(t.getTime()) ? CLOCK.format(t) : '';
  } catch (e) { return ''; }
}
function theme(name) {
  const n = name || '';
  if (n.includes('חנוכה')) return { bg: '#1F3A6B', acc: '#F2C35B', soft: '#C9D6EE', icon: 'MENORAH' };
  if (n.includes('פסח')) return { bg: '#6B1E2E', acc: '#F2C35B', soft: '#EBCBD1', icon: 'img/holiday-pesach.png' };
  if (n.includes('סוכות')) return { bg: '#2D5A4A', acc: '#F2C35B', soft: '#CFE3D6', icon: 'img/holiday-sukkot.png' };
  if (n.includes('פורים')) return { bg: '#4B2E83', acc: '#F5B8D0', soft: '#DCD2F0', icon: 'img/holiday-purim.png' };
  if (/החופש הגדול|חופש גדול|קיץ/.test(n)) return { bg: '#1D5C7A', acc: '#FFC46B', soft: '#CBE3EE', icon: 'img/holiday-summer.png' };
  return { bg: '#1D5C7A', acc: '#FFC46B', soft: '#CBE3EE', icon: '' };
}
function menorah(lit, w, color) {
  const xs = [6, 14, 22, 30, 44, 52, 60, 68];
  let s = `<svg width="${w}" height="${Math.round(w * 52 / 74)}" viewBox="0 0 74 52" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">` +
    '<path d="M37 18v24M6 26a31 18 0 0 0 62 0M14 26a23 13 0 0 0 46 0M22 26a15 8 0 0 0 30 0M30 26a7 4 0 0 0 14 0M25 50h24M37 42v8"/>';
  xs.forEach((x, i) => {
    s += `<path d="M${x} 26v-4"/>`;
    if (i >= 8 - lit) s += `<path d="M${x} 21v-6" stroke-width="2.8"/><path d="M${x} 8c-1.6 2-1.6 3.4 0 4.4 1.6-1 1.6-2.4 0-4.4z" fill="${color}"/>`;
  });
  return s + `<path d="M37 18v-6" stroke-width="2.8"/><path d="M37 2c-1.6 2-1.6 3.4 0 4.4 1.6-1 1.6-2.4 0-4.4z" fill="${color}"/></svg>`;
}
function iconHtml(name, w, color) {
  const th = theme(name);
  if (th.icon === 'MENORAH') { const k = chanukahK(parse(todayIso())); return menorah(k >= 1 && k <= 8 ? k : 0, w, color || th.acc); }
  return th.icon ? `<img src="${th.icon}" alt="" style="height:${Math.round(w * .9)}px;width:auto">` : '';
}
const CANDLE = '<svg width="15" height="20" viewBox="0 0 14 20" fill="none" stroke="#9A6A08" stroke-width="1.6" aria-hidden="true"><rect x="4" y="8" width="6" height="11" rx="1"/><path d="M7 1.5c-1.4 1.8-1.4 3 0 3.9 1.4-.9 1.4-2.1 0-3.9z" fill="#E0A93B" stroke="none"/></svg>';
const PEN = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M11 2.5l2.5 2.5L6 12.5H3.5V10z"/></svg>';

const CSS = `
.va .va-sw,.va-sheet .va-sw,.va .va-dates,.va .va-back,.va-sheet .lnk{min-height:0}
.va .va-sw:hover,.va .va-dates:hover{opacity:1}
.va{display:flex;flex-direction:column;gap:14px}
.va h2{margin:0}
.va .va-status{border-radius:18px;padding:14px 16px;display:flex;flex-direction:column;gap:10px;color:#fff}
.va .va-st{display:flex;align-items:center;gap:12px}
.va .va-st .k{font-size:14px;font-weight:700;opacity:.85}
.va .va-st .n{font-family:var(--font-display);font-size:23px;font-weight:900;line-height:1.15}
.va .va-st .s{font-size:15px;opacity:.85}
.va .va-go{border:0;border-radius:12px;padding:11px;font-weight:800;font-size:16px;width:100%;cursor:pointer}
.va .va-empty{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px;color:var(--ink-soft)}
.va .va-hrow{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.va .va-hrow small{font-size:13px;color:var(--ink-soft)}
.va .va-list{background:var(--card);border:1px solid var(--line);border-radius:16px;overflow:hidden}
.va .va-row{display:flex;align-items:center;gap:10px;padding:12px 14px;border-top:1px solid var(--line);cursor:pointer}
.va .va-row:first-child{border-top:0}
.va .va-row.off .va-nm{opacity:.55}
.va .va-nm{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;align-items:flex-start}
.va .va-nm b{font-size:17px;font-weight:800}
.va .va-now{font-size:12px;font-weight:800;background:#F2C35B;color:#1F3A6B;border-radius:999px;padding:0 8px;margin-inline-start:6px}
.va .va-own{font-size:12px;font-weight:700;color:var(--ink-soft);margin-inline-start:6px}
.va .va-dates{display:inline-flex;align-items:center;gap:5px;font-size:14px;font-weight:700;color:#1F5FA8;background:#EEF4FB;border:0;border-radius:8px;padding:2px 9px;cursor:pointer;font-family:inherit}
body.night .va .va-dates{background:#1C2A3A;color:#8FB8E8}
.va .va-num{direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums}
.va .va-sw{flex:none;width:46px;height:28px;border-radius:999px;background:#C9D1CD;position:relative;border:0;padding:0;cursor:pointer}
.va .va-sw::after{content:'';position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:right .15s}
.va .va-sw[aria-checked="true"]{background:#2E7D52}
.va .va-sw[aria-checked="true"]::after{right:21px}
.va .va-sep{width:1px;height:30px;background:var(--line)}
.va .va-chev{color:#A9B3AE;font-size:22px;line-height:1}
.va .va-add{border:1.5px dashed #AEB8B3;border-radius:14px;padding:13px;text-align:center;font-weight:800;font-size:16px;background:transparent;color:var(--ink);width:100%;cursor:pointer;font-family:inherit}
.va .va-hint{font-size:13px;color:var(--ink-soft);line-height:1.5}
/* שבוע */
.va .va-back{background:none;border:0;padding:0;color:#1F5FA8;font-weight:700;font-size:15px;cursor:pointer;align-self:flex-start;font-family:inherit}
.va .va-wt{display:flex;align-items:center;gap:10px}
.va .va-wt .n{font-family:var(--font-display);font-size:24px;font-weight:900;line-height:1.1}
/* 6.12.2026: מעבר שבוע — שורת "שבוע X מתוך Y", ומתחתיה שני כפתורים עם מילים (במקום חצים) */
.va .va-nav{display:flex;flex-direction:column;align-items:stretch;gap:8px;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:10px}
.va .va-nav b{font-family:var(--font-display);font-size:17px;text-align:center}
.va .va-navbtns{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.va .va-navbtns button{min-height:44px;border-radius:10px;border:1px solid var(--line);background:var(--soft);color:var(--ink);font-size:15px;font-weight:800;padding:8px 10px;cursor:pointer;font-family:inherit}
.va .va-day{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 14px;display:flex;flex-direction:column;gap:8px}
.va .va-day.today{border-color:transparent;box-shadow:inset 0 0 0 2.5px #F2C35B}
.va .va-day.past{opacity:.6}
.va .va-day.school{background:var(--soft)}
.va .va-dn{font-family:var(--font-display);font-size:20px;font-weight:900}
.va .va-dn span{font-size:17px;font-weight:800;color:#9A6A08}
body.night .va .va-dn span{color:#F2C35B}
.va .va-dd{display:flex;align-items:center;gap:8px;font-size:14px;color:var(--ink-soft)}
.va .va-badge{margin-inline-start:auto;font-size:12px;font-weight:800;background:var(--ink);color:var(--card);border-radius:8px;padding:1px 9px}
.va .va-tags{display:flex;flex-wrap:wrap;gap:6px}
.va .va-tag{font-size:13px;font-weight:800;background:#E4ECFA;color:#1F3A6B;border-radius:999px;padding:1px 10px}
.va .va-tag.gold{background:#FBEFD0;color:#9A6A08}
.va .va-tag.muted{background:var(--line);color:var(--ink-soft)}
.va .va-tag i{font-style:normal;font-weight:600;opacity:.7}
.va .va-ev{display:flex;align-items:center;gap:10px;background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:9px 12px;cursor:pointer;text-align:right;width:100%;font-family:inherit;color:inherit}
.va .va-ev .t{font-family:var(--font-display);font-weight:800;font-size:16px;flex:none;direction:ltr;unicode-bidi:isolate}
.va .va-ev .b{flex:1;min-width:0;line-height:1.3}
.va .va-ev .b div:first-child{font-size:16px;font-weight:700}
.va .va-ev .x{font-size:13px;color:var(--ink-soft)}
.va .va-kids{display:flex;gap:4px;flex-wrap:wrap;margin-top:3px}
.va .va-kid{font-size:13px;font-weight:800;border-radius:999px;padding:1px 10px}
.va .va-cn{display:flex;align-items:center;gap:10px;background:#FFF1CF;border:1.5px solid #E9C46A;border-radius:12px;padding:9px 12px;cursor:pointer;text-align:right;width:100%;font-family:inherit;color:#5C3D05}
body.night .va .va-cn{background:#2A2214;border-color:#6B5320;color:#E8D3A3}
.va .va-cn .h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.va .va-cn .h b{font-family:var(--font-display);font-weight:800;font-size:16px;color:#9A6A08}
body.night .va .va-cn .h b{color:#F2C35B}
.va .va-cn .m{font-size:12px;font-weight:800;color:#8E611B;background:#F6E3B4;border-radius:999px;padding:0 8px}
.va .va-cn .a{font-size:12px;font-weight:700;opacity:.75}
.va .va-cn .p{font-size:15px;font-weight:700}
.va .va-cn .x{font-size:13px}
.va .va-plus{border:1.5px dashed #C3CBC7;border-radius:12px;padding:8px;text-align:center;font-size:15px;font-weight:800;color:var(--ink-soft);background:transparent;width:100%;cursor:pointer;font-family:inherit}
/* חלונית */
.va-sheet-bg{position:fixed;inset:0;background:rgba(22,33,30,.45);z-index:95;display:flex;align-items:flex-end;justify-content:center}
.va-sheet{width:100%;max-width:560px;max-height:92vh;overflow:auto;background:var(--card);color:var(--ink);border-radius:22px 22px 0 0;padding:10px 18px 22px;box-shadow:0 -6px 24px rgba(0,0,0,.18);display:flex;flex-direction:column;gap:12px;box-sizing:border-box}
.va-sheet .grab{align-self:center;width:44px;height:5px;border-radius:3px;background:#D5DBD8}
.va-sheet .tt{font-family:var(--font-display);font-size:21px;font-weight:900;display:flex;align-items:center;gap:8px}
.va-sheet .st{font-size:14px;color:var(--ink-soft);margin-top:-8px}
.va-sheet label{margin:0 0 4px}
.va-sheet .two{display:flex;gap:10px}
.va-sheet .two>div{flex:1;min-width:0}
.va-sheet .auto{background:#FFF1CF;border:1.5px solid #E9C46A;border-radius:12px;padding:9px 12px;font-size:15px;color:#5C3D05}
body.night .va-sheet .auto{background:#2A2214;border-color:#6B5320;color:#E8D3A3}
.va-sheet .kp{display:flex;gap:6px;flex-wrap:wrap}
.va-sheet .kp button{border-radius:999px;padding:5px 14px;font-size:15px;font-weight:700;background:transparent;color:var(--ink-soft);border:1px solid var(--line)}
.va-sheet .kp button.on{font-weight:800;border-width:2px}
.va-sheet .kp button{min-height:40px}
.va-sheet .btns{display:flex;gap:10px}
.va-sheet .btns .p{flex:1}
.va-sheet .lnk{background:none;border:0;font-weight:800;font-size:15px;padding:4px;cursor:pointer;font-family:inherit}
.va-sheet .lnk.del{color:var(--danger,#A33)}
.va-sheet .lnk.blue{color:#1F5FA8}
.va-sheet .swrow{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:16px;font-weight:700}
.va-sheet .va-sw{flex:none;width:46px;height:28px;border-radius:999px;background:#C9D1CD;position:relative;border:0;padding:0;cursor:pointer}
.va-sheet .va-sw::after{content:'';position:absolute;top:3px;right:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:right .15s}
.va-sheet .va-sw[aria-checked="true"]{background:#2E7D52}
.va-sheet .va-sw[aria-checked="true"]::after{right:21px}
/* כרטיס קטן במסך "היום" */
.vac-mini{border-radius:16px;padding:12px 14px;display:flex;align-items:center;gap:12px;text-decoration:none}
.vac-mini .b{flex:1;min-width:0;line-height:1.25}
.vac-mini .k{font-size:13px;font-weight:700;opacity:.8}
.vac-mini .n{font-family:var(--font-display);font-size:19px;font-weight:900}
.vac-mini .s{font-size:13px;opacity:.8}
.vac-mini .go{flex:none;border-radius:10px;padding:8px 12px;font-weight:800;font-size:15px;white-space:nowrap}
`;
function injectCss() { if (document.getElementById('va-css')) return; const s = document.createElement('style'); s.id = 'va-css'; s.textContent = CSS; document.head.appendChild(s); }

/* ---------- נתונים משותפים ---------- */
async function fetchCore(db) {
  const [c, s] = await Promise.all([
    db.from('school_calendar').select('*').eq('kind', 'vacation').order('start_date'),
    db.from('settings').select('*').eq('key', 'vacation_board_manual'),
  ]);
  let manual = [];
  try { manual = JSON.parse(((s.data || [])[0] || {}).value || '[]'); if (!Array.isArray(manual)) manual = []; } catch (e) { manual = []; }
  manual = manual.filter(m => m && m.from);
  manual.forEach((m, i) => { if (m.mode === 'on' && !m.id) m.id = 'own-' + m.from + '-' + i; });
  return { cal: (c.data || []), manual };
}
function vacationsOf(core, t, includePast) {
  const off = id => core.manual.some(m => m.mode === 'off' && String(m.ref) === String(id));
  const list = core.cal.map(r => ({ kind: 'official', id: r.id, name: r.event || '', from: r.start_date, to: r.end_date || r.start_date, on: !off(r.id) }))
    .concat(core.manual.filter(m => m.mode === 'on').map(m => ({ kind: 'own', id: m.id, name: m.label || '', from: m.from, to: m.to || m.from, on: !m.disabled })));
  return list.filter(v => includePast || v.to >= t).sort((a, b) => a.from.localeCompare(b.from) || (a.kind === 'official' ? -1 : 1));
}
function statusOf(list, t) {
  const now = list.find(v => v.on && v.kind === 'official' && v.from <= t && v.to >= t) || list.find(v => v.on && v.from <= t && v.to >= t);
  if (now) return { now: true, v: now };
  const next = list.find(v => v.on && v.from > t);
  return next ? { now: false, v: next } : null;
}

/* ---------- כרטיס קטן במסך "היום" ----------
   מחזיר את המצב ({now, v} או null), כדי שמסך "היום" יעלה את הכרטיס לראש המסך בימי חופש */
export async function mountVacCard(host, { db, href = 'control.html#vac' }) {
  injectCss();
  const t = todayIso();
  let st = null;
  try { const core = await fetchCore(db); st = statusOf(vacationsOf(core, t), t); } catch (e) { st = null; }
  await loadHebcal();
  if (!st) {
    host.innerHTML = `<a class="vac-mini" href="${href}" style="background:var(--card);border:1px solid var(--line);color:var(--ink)"><div class="b"><div class="k">חופשות</div><div class="n">אין חופשות קרובות</div></div><span class="go" style="border:1px solid var(--line)">לחופשות ›</span></a>`;
    return null;
  }
  const v = st.v, th = theme(v.name);
  if (st.now) {
    const k = chanukahK(parse(t));
    const sub = `<span class="va-num" style="direction:ltr;unicode-bidi:isolate">${rangeText(v.from, v.to)}</span>` + (k >= 1 && k <= 8 ? ` · נר ${NER[k - 1]}` : '');
    host.innerHTML = `<a class="vac-mini" href="${href}-week" style="background:${th.bg};color:#fff">${iconHtml(v.name, 40)}<div class="b"><div class="k">עכשיו בלוח</div><div class="n">${esc(vacTitle(v.name))}</div><div class="s">${sub}</div></div><span class="go" style="background:${th.acc};color:${th.bg}">לשבוע החופש ›</span></a>`;
  } else {
    const days = Math.round((parse(v.from) - parse(t)) / 86400000);
    host.innerHTML = `<a class="vac-mini" href="${href}" style="background:var(--card);border:1px solid var(--line);color:var(--ink)"><span style="font-size:26px">🗓️</span><div class="b"><div class="k">החופש הבא</div><div class="n">${esc(v.name || 'חופש משלנו')}</div><div class="s"><span style="direction:ltr;unicode-bidi:isolate">${rangeText(v.from, v.to)}</span> · ${days === 1 ? 'מחר' : 'עוד ' + days + ' ימים'}</div></div><span class="go" style="border:1px solid var(--line)">לחופשות ›</span></a>`;
  }
  return st;
}

/* ---------- הלשונית המלאה ---------- */
export function mountVacAdmin(host, opts) {
  injectCss();
  const { db, ask, toast } = opts;
  const src = opts.src || 'control.html';
  const S = { core: { cal: [], manual: [] }, plan: [], kids: [], view: 'list', vac: null, week: null, ready: false };

  async function audit(intent, entity, action, prev, next) {
    try { await db.from('audit_log').insert({ intent, entity, action, previous_value: prev ?? null, new_value: next ?? null, verification_result: 'ok', source: src }); } catch (e) { }
  }
  async function load() {
    await loadHebcal();
    const [core, p, k] = await Promise.all([
      fetchCore(db),
      db.from('vacation_plan').select('*').order('date'),
      db.from('kids').select('name,color,bg,order_index').order('order_index'),
    ]);
    S.core = core; S.plan = p.data || []; S.kids = k.data || []; S.ready = true;
  }
  async function saveManual(next, intent) {
    const t = todayIso();
    const clean = next.filter(m => (m.to || m.from) >= t);
    const prev = JSON.stringify(S.core.manual), value = JSON.stringify(clean);
    const { error } = await db.from('settings').upsert({ key: 'vacation_board_manual', value });
    if (error) { toast('לא נשמר', true); return false; }
    await audit(intent, 'settings', 'update', { vacation_board_manual: prev }, { vacation_board_manual: value });
    S.core.manual = clean; return true;
  }

  /* ----- רשימה ----- */
  function renderList() {
    const t = todayIso(), list = vacationsOf(S.core, t), st = statusOf(list, t);
    let h = '<div class="va">';
    if (st) {
      const th = theme(st.v.name), k = chanukahK(parse(t));
      const sub = st.now
        ? `<span class="va-num">${rangeText(st.v.from, st.v.to)}</span> · היום יום ${DAYS[parse(t).getDay()]}${k >= 1 && k <= 8 ? ', נר ' + NER[k - 1] : ''}`
        : `<span class="va-num">${rangeText(st.v.from, st.v.to)}</span>`;
      h += `<div class="va-status" style="background:${th.bg}"><div class="va-st">${iconHtml(st.v.name, 46)}<div>` +
        `<div class="k">${st.now ? 'מוצג עכשיו בלוח' : 'החופש הבא'}</div><div class="n">${esc(vacTitle(st.v.name))}</div><div class="s">${sub}</div></div></div>` +
        `<button type="button" class="va-go" data-week="${esc(st.v.kind + ':' + st.v.id)}" style="background:${th.acc};color:${th.bg}">לשבוע החופש ›</button></div>`;
    } else {
      h += '<div class="va-empty">אין חופשות קרובות. אפשר להוסיף "חופש משלנו" למטה.</div>';
    }
    h += `<div class="va-hrow"><h2>החופשות של השנה</h2><small>מתג דולק = מוצג בלוח</small></div>`;
    if (list.length) {
      h += '<div class="va-list">' + list.map(v => {
        const isNow = v.from <= t && v.to >= t && v.on;
        return `<div class="va-row${v.on ? '' : ' off'}" data-week="${esc(v.kind + ':' + v.id)}">` +
          `<div class="va-nm"><b>${esc(v.name || 'חופש משלנו')}${isNow ? '<span class="va-now">עכשיו</span>' : ''}${v.kind === 'own' ? '<span class="va-own">· משלנו</span>' : ''}</b>` +
          `<button type="button" class="va-dates" data-edit="${esc(v.kind + ':' + v.id)}" aria-label="עריכת התאריכים של ${esc(v.name)}"><span class="va-num">${rangeText(v.from, v.to)}</span>${PEN}</button></div>` +
          `<button type="button" class="va-sw" role="switch" aria-checked="${v.on}" aria-label="מוצג בלוח: ${esc(v.name)}" data-sw="${esc(v.kind + ':' + v.id)}"></button>` +
          `<span class="va-sep"></span><span class="va-chev">‹</span></div>`;
      }).join('') + '</div>';
    }
    h += `<button type="button" class="va-add" data-own>+ חופש משלנו</button>` +
      `<div class="va-hint">לימים שאינם חופשה רשמית — ימי גשם, חופש משפחתי. מופיע ברשימה עם מתג משלו.</div></div>`;
    host.innerHTML = h;
    host.querySelectorAll('[data-week]').forEach(el => el.onclick = e => { if (e.target.closest('[data-edit],[data-sw]')) return; openWeek(el.dataset.week); });
    host.querySelectorAll('[data-edit]').forEach(el => el.onclick = e => { e.stopPropagation(); vacSheet(findVac(el.dataset.edit)); });
    host.querySelectorAll('[data-sw]').forEach(el => el.onclick = e => { e.stopPropagation(); toggleVac(findVac(el.dataset.sw)); });
    host.querySelector('[data-own]').onclick = () => vacSheet(null);
  }
  function findVac(key) {
    const [kind, ...rest] = String(key).split(':'); const id = rest.join(':');
    return vacationsOf(S.core, todayIso(), true).find(v => v.kind === kind && String(v.id) === id) || null;
  }
  async function toggleVac(v) {
    if (!v) return;
    const turnOff = v.on, label = vacTitle(v.name), range = rangeText(v.from, v.to);
    if (turnOff && !(await ask('הסתרה מהלוח', `להסתיר את ${label} (${range}) מהלוח? בימים האלה הלוח יציג את מערכת השעות הרגילה.`, { danger: true, yes: 'הסתרה' }))) return;
    let next;
    if (v.kind === 'official') {
      next = turnOff ? [...S.core.manual, { mode: 'off', from: v.from, to: v.to, ref: v.id }] : S.core.manual.filter(m => !(m.mode === 'off' && String(m.ref) === String(v.id)));
    } else {
      next = S.core.manual.map(m => m.id === v.id ? { ...m, disabled: turnOff } : m);
      if (!turnOff) next = next.map(m => { if (m.id === v.id) { const c = { ...m }; delete c.disabled; return c; } return m; });
    }
    if (await saveManual(next, `vacation ${turnOff ? 'hide' : 'show'} on board: ${v.name}`)) { toast(turnOff ? 'הוסתר · הלוח יתעדכן תוך דקה' : 'מוצג · הלוח יתעדכן תוך דקה'); render(); }
  }

  /* ----- חלונית ----- */
  function sheet({ title, sub, body, primary, onPrimary, link, linkCls, onLink, onOpen }) {
    const bg = document.createElement('div'); bg.className = 'va-sheet-bg';
    bg.innerHTML = `<div class="va-sheet" role="dialog" aria-modal="true"><span class="grab"></span><div><div class="tt">${title}</div></div>` +
      (sub ? `<div class="st">${sub}</div>` : '') + body +
      `<div class="btns"><button type="button" class="p" data-p>${esc(primary)}</button><button type="button" class="ghost" data-c>ביטול</button></div>` +
      (link ? `<button type="button" class="lnk ${linkCls || 'del'}" data-l>${esc(link)}</button>` : '') + '</div>';
    const close = () => bg.remove();
    bg.onclick = e => { if (e.target === bg) close(); };
    bg.querySelector('[data-c]').onclick = close;
    bg.querySelector('[data-p]').onclick = async () => { const b = bg.querySelector('[data-p]'); b.disabled = true; try { if ((await onPrimary(bg)) !== false) close(); } finally { b.disabled = false; } };
    if (link) bg.querySelector('[data-l]').onclick = async () => { if ((await onLink(bg)) !== false) close(); };
    document.body.appendChild(bg);
    if (onOpen) onOpen(bg);
    return bg;
  }
  const q = (bg, sel) => bg.querySelector(sel);
  function swHtml(on, id) { return `<button type="button" class="va-sw" role="switch" aria-checked="${on}" id="${id}"></button>`; }
  function wireSw(bg, id) { const b = q(bg, '#' + id); b.onclick = () => b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true'); }

  function vacSheet(v) {
    const isNew = !v, own = isNew || v.kind === 'own';
    const body = `<div><label>שם${own ? ' (רשות)' : ''} · מופיע בכותרת הלוח</label><input type="text" id="vaName" value="${esc(v ? v.name : '')}" placeholder="${own ? 'למשל: ימי גשם' : ''}"></div>` +
      `<div class="two"><div><label>מתאריך</label><input type="date" id="vaFrom" value="${esc(v ? v.from : todayIso())}"></div><div><label>עד תאריך</label><input type="date" id="vaTo" value="${esc(v ? v.to : todayIso())}"></div></div>` +
      `<div class="swrow"><span>מוצג בלוח</span>${swHtml(v ? v.on : true, 'vaOn')}</div>`;
    sheet({
      title: isNew ? 'חופש משלנו' : 'עריכת חופשה', sub: isNew ? 'לימים שאינם חופשה רשמית' : (own ? 'חופש משלנו' : 'חופשה מלוח משרד החינוך'),
      body, primary: isNew ? 'הוספה' : 'שמירה',
      link: own && !isNew ? 'מחיקת החופש' : '', onLink: async () => {
        if (!(await ask('מחיקת חופש', `למחוק את ${vacTitle(v.name)} (${rangeText(v.from, v.to)})?`, { yes: 'מחיקה' }))) return false;
        if (await saveManual(S.core.manual.filter(m => m.id !== v.id), 'delete own vacation: ' + v.name)) { toast('נמחק'); render(); return true; }
        return false;
      },
      onOpen: bg => wireSw(bg, 'vaOn'),
      onPrimary: async bg => {
        const name = q(bg, '#vaName').value.trim(), from = q(bg, '#vaFrom').value, to = q(bg, '#vaTo').value || from;
        const on = q(bg, '#vaOn').getAttribute('aria-checked') === 'true';
        if (!from) { toast('בחרו תאריך התחלה', true); return false; }
        if (to < from) { toast('תאריך הסיום לפני ההתחלה', true); return false; }
        if (!own && !name) { toast('כתבו שם לחופשה', true); return false; }
        if (isNew) {
          const m = { id: 'own-' + Date.now(), mode: 'on', from, to, label: name }; if (!on) m.disabled = true;
          if (await saveManual([...S.core.manual, m], 'add own vacation: ' + name)) { toast('נוסף'); render(); return true; }
          return false;
        }
        if (own) {
          const next = S.core.manual.map(m => { if (m.id !== v.id) return m; const c = { ...m, from, to, label: name }; if (on) delete c.disabled; else c.disabled = true; return c; });
          if (await saveManual(next, 'edit own vacation: ' + name)) { toast('נשמר'); render(); return true; }
          return false;
        }
        // חופשה רשמית: עדכון התאריכים/השם + מתג
        const row = S.core.cal.find(r => String(r.id) === String(v.id));
        if (row && (row.event !== name || row.start_date !== from || (row.end_date || row.start_date) !== to)) {
          const { data, error } = await db.from('school_calendar').update({ event: name, start_date: from, end_date: to }).eq('id', row.id).select().single();
          if (error || !data) { toast('לא נשמר', true); return false; }
          await audit('edit vacation dates: ' + name, 'school_calendar', 'update', row, data);
          S.core.cal = S.core.cal.map(r => r.id === data.id ? data : r);
        }
        let next = S.core.manual.filter(m => !(m.mode === 'off' && String(m.ref) === String(v.id)));
        if (!on) next.push({ mode: 'off', from, to, ref: v.id });
        if (JSON.stringify(next) !== JSON.stringify(S.core.manual) && !(await saveManual(next, 'vacation board switch: ' + name))) return false;
        toast('נשמר'); render(); return true;
      },
    });
  }

  function kidsPick(sel) {
    return '<div><label>של מי (רשות)</label><div class="kp">' + S.kids.map(k =>
      `<button type="button" data-kid="${esc(k.name)}" class="${sel.includes(k.name) ? 'on' : ''}" style="${sel.includes(k.name) ? `color:${esc(k.color)};background:${esc(k.bg || '#fff')};border-color:${esc(k.color)}` : ''}">${sel.includes(k.name) ? '✓ ' : ''}${esc(k.name)}</button>`).join('') + '</div></div>';
  }
  function wireKids(bg) {
    q(bg, '.kp').querySelectorAll('button').forEach(b => b.onclick = () => {
      const k = S.kids.find(x => x.name === b.dataset.kid); const on = !b.classList.contains('on');
      b.classList.toggle('on', on); b.textContent = (on ? '✓ ' : '') + k.name;
      b.style.cssText = on ? `color:${k.color};background:${k.bg || '#fff'};border-color:${k.color}` : '';
    });
  }
  const splitKids = s => String(s || '').split(/\s*[,/]\s*|\s+ו(?=[א-ת])/).map(x => x.trim()).filter(Boolean);

  function eventSheet(dateIso, row) {
    const isNew = !row, d = parse(dateIso);
    const body = `<div class="two"><div><label>יום</label><input type="date" id="vaDate" value="${esc(row ? row.date : dateIso)}"></div>` +
      `<div><label>שעה (רשות)</label><input type="time" id="vaTime" value="${esc(row && row.time ? String(row.time).slice(0, 5) : '')}"></div></div>` +
      `<div><label>מה</label><input type="text" id="vaAct" value="${esc(row ? row.activity : '')}" placeholder="למשל: פארק מים"></div>` +
      `<div><label>פרטים (רשות)</label><input type="text" id="vaNote" value="${esc(row ? row.note || '' : '')}" placeholder="שורה קטנה מתחת"></div>` + kidsPick(row ? splitKids(row.kid) : []);
    sheet({
      title: isNew ? 'אירוע חדש' : 'עריכת אירוע', sub: isNew ? `יום ${DAYS[d.getDay()]} ${dm(d)} כבר ממולא — אפשר לשנות` : '',
      body, primary: isNew ? 'הוספה' : 'שמירה', onOpen: bg => { wireKids(bg); if (isNew) setTimeout(() => q(bg, '#vaAct').focus(), 50); },
      link: isNew ? '' : 'מחיקת האירוע', onLink: async () => {
        if (!(await ask('מחיקה מלוח החופש', `למחוק את "${row.activity}" מיום ${DAYS_SHORT[parse(row.date).getDay()]} ${dm(parse(row.date))}?`, { yes: 'מחיקה' }))) return false;
        const { error } = await db.from('vacation_plan').delete().eq('id', row.id);
        if (error) { toast('המחיקה נכשלה', true); return false; }
        await audit('delete vacation board row', 'vacation_plan', 'delete', row, null);
        S.plan = S.plan.filter(x => x.id !== row.id); toast('נמחק'); render(); return true;
      },
      onPrimary: async bg => {
        const date = q(bg, '#vaDate').value, time = q(bg, '#vaTime').value || null, activity = q(bg, '#vaAct').value.trim(), note = q(bg, '#vaNote').value.trim() || null;
        const kid = [...q(bg, '.kp').querySelectorAll('button.on')].map(b => b.dataset.kid).join(', ') || null;
        if (!date) { toast('בחרו יום', true); return false; }
        if (!activity) { toast('כתבו מה האירוע', true); return false; }
        const rec = { date, time, activity, activity_type: 'event', note, kid };
        if (isNew) {
          const { data, error } = await db.from('vacation_plan').insert(rec).select().single();
          if (error || !data) { toast('לא נשמר', true); return false; }
          await audit('add vacation board row', 'vacation_plan', 'insert', null, data);
          S.plan.push(data); toast('נוסף · על הלוח תוך דקה'); render(); return true;
        }
        const { data, error } = await db.from('vacation_plan').update(rec).eq('id', row.id).select().single();
        if (error || !data) { toast('לא נשמר', true); return false; }
        await audit('edit vacation board row', 'vacation_plan', 'update', row, data);
        S.plan = S.plan.map(x => x.id === data.id ? data : x); toast('נשמר'); render(); return true;
      },
    });
  }

  function candleAuto(d) {
    const dow = d.getDay();
    if (dow === 5) return { time: '', place: 'לפני נרות שבת', text: 'לפני נרות שבת' };
    if (dow === 6) return { time: '', place: 'אחרי צאת השבת', text: 'אחרי צאת השבת' };
    const s = sunsetHM(d);
    return { time: s, place: 'בבית', text: (s ? s + ' (שקיעה) · ' : '') + 'בבית' };
  }
  function candleSheet(dateIso) {
    const d = parse(dateIso), k = chanukahK(d), ner = NER[k];
    const row = S.plan.find(r => r.date === dateIso && r.activity_type === 'candle');
    const auto = candleAuto(d);
    const body = `<div class="auto"><b>אוטומטי:</b> ${esc(auto.text)}</div>` +
      `<div class="two"><div><label>שעה (ריק = אוטומטי)</label><input type="time" id="vaCTime" value="${esc(row && row.time ? String(row.time).slice(0, 5) : '')}"></div>` +
      `<div style="flex:2"><label>מקום (ריק = ${esc(auto.place)})</label><input type="text" id="vaCPlace" value="${esc(row ? row.activity || '' : '')}" placeholder="${esc(auto.place)}"></div></div>` +
      `<div><label>פרטים (רשות)</label><input type="text" id="vaCNote" value="${esc(row ? row.note || '' : '')}" placeholder="למשל: הסבים מגיעים"></div>`;
    sheet({
      title: `${CANDLE} הדלקת נר ${ner}`, sub: `יום ${DAYS[d.getDay()]} ${dm(d)} · מופיע בלוח בתחתית היום`, body, primary: 'שמירה',
      link: row ? 'חזרה לאוטומטי' : '', linkCls: 'blue', onLink: async () => {
        if (!(await ask('חזרה לאוטומטי', `להחזיר את הדלקת נר ${ner} לשעה ולמקום האוטומטיים?`, { danger: false, yes: 'חזרה לאוטומטי' }))) return false;
        const { error } = await db.from('vacation_plan').delete().eq('id', row.id);
        if (error) { toast('לא נשמר', true); return false; }
        await audit('candle back to auto', 'vacation_plan', 'delete', row, null);
        S.plan = S.plan.filter(x => x.id !== row.id); toast('חזר לאוטומטי'); render(); return true;
      },
      onPrimary: async bg => {
        const time = q(bg, '#vaCTime').value || null, place = q(bg, '#vaCPlace').value.trim(), note = q(bg, '#vaCNote').value.trim() || null;
        if (!time && !place && !note) {
          if (!row) return true;
          const { error } = await db.from('vacation_plan').delete().eq('id', row.id);
          if (error) { toast('לא נשמר', true); return false; }
          await audit('candle back to auto', 'vacation_plan', 'delete', row, null);
          S.plan = S.plan.filter(x => x.id !== row.id); toast('חזר לאוטומטי'); render(); return true;
        }
        const rec = { date: dateIso, time, activity: place, activity_type: 'candle', note, kid: null };
        if (row) {
          const { data, error } = await db.from('vacation_plan').update(rec).eq('id', row.id).select().single();
          if (error || !data) { toast('לא נשמר', true); return false; }
          await audit('edit candle lighting', 'vacation_plan', 'update', row, data);
          S.plan = S.plan.map(x => x.id === data.id ? data : x);
        } else {
          const { data, error } = await db.from('vacation_plan').insert(rec).select().single();
          if (error || !data) { toast('לא נשמר', true); return false; }
          await audit('change candle lighting', 'vacation_plan', 'insert', null, data);
          S.plan.push(data);
        }
        toast('נשמר · על הלוח תוך דקה'); render(); return true;
      },
    });
  }

  /* ----- שבוע ----- */
  function openWeek(key) {
    const v = typeof key === 'string' ? findVac(key) : key; if (!v) return;
    const t = todayIso();
    S.vac = v; S.view = 'week';
    S.week = (v.from <= t && v.to >= t) ? sundayOf(parse(t)) : sundayOf(parse(v.from));
    render(); host.scrollIntoView({ block: 'start' });
  }
  function dayHtml(d, t) {
    const iso = isoOf(d), v = S.vac, inVac = iso >= v.from && iso <= v.to, k = chanukahK(d), dow = d.getDay();
    const cls = ['va-day']; if (iso === t) cls.push('today'); else if (iso < t) cls.push('past'); if (!inVac) cls.push('school');
    let h = `<div class="${cls.join(' ')}" data-iso="${iso}"><div><div class="va-dn">${DAYS[dow]}${k >= 1 && k <= 8 ? ` <span>· נר ${NER[k - 1]}</span>` : ''}</div>` +
      `<div class="va-dd"><span><span class="va-num">${dm(d)}</span> · ${esc(hebShort(d))}</span>${iso === t ? '<span class="va-badge">היום</span>' : ''}</div></div>`;
    const tags = [];
    if (!inVac && dow !== 6) tags.push(['muted', 'לא בחופש', false]);
    const rc = rcTag(d); if (rc) tags.push(['', rc, true]);
    if (k === 8) tags.push(['gold', 'זאת חנוכה', true]);
    holidayTags(d).forEach(x => tags.push(['', x, true]));
    if (tags.length) h += '<div class="va-tags">' + tags.map(([c, x, a]) => `<span class="va-tag ${c}">${esc(x)}${a ? '<i> · אוטומטי</i>' : ''}</span>`).join('') + '</div>';
    S.plan.filter(r => r.date === iso && r.activity_type !== 'candle').sort((a, b) => String(a.time || '').localeCompare(String(b.time || ''))).forEach(r => {
      const kids = splitKids(r.kid).map(n => { const kk = S.kids.find(x => x.name === n); return `<span class="va-kid" style="color:${esc(kk ? kk.color : 'inherit')};background:${esc(kk ? kk.bg || '#eee' : '#eee')}">${esc(n)}</span>`; }).join('');
      h += `<button type="button" class="va-ev" data-ev="${r.id}">${r.time ? `<span class="t">${esc(String(r.time).slice(0, 5))}</span>` : ''}<div class="b"><div>${esc(r.activity)}</div>` +
        (r.note ? `<div class="x">${esc(r.note)}</div>` : '') + (kids ? `<div class="va-kids">${kids}</div>` : '') + `</div><span class="va-chev">‹</span></button>`;
    });
    if (k >= 0 && k <= 7) {
      const row = S.plan.find(r => r.date === iso && r.activity_type === 'candle'), auto = candleAuto(d);
      const time = row && row.time ? String(row.time).slice(0, 5) : auto.time;
      const place = row && row.activity ? row.activity : auto.place;
      const line = (time && dow !== 5 && dow !== 6) || (row && row.time) ? `<span class="va-num">${esc(time)}</span> · ${esc(place)}` : esc(place);
      h += `<button type="button" class="va-cn" data-cn="${iso}">${CANDLE}<div class="b" style="flex:1;min-width:0;line-height:1.3"><div class="h"><b>הדלקת נר ${NER[k]}</b>${row ? '<span class="m">שונה ידנית</span>' : '<span class="a">אוטומטי</span>'}</div>` +
        `<div class="p">${line}</div>${row && row.note ? `<div class="x">${esc(row.note)}</div>` : ''}</div><span class="va-chev">‹</span></button>`;
    }
    h += `<button type="button" class="va-plus" data-add="${iso}">+ הוספה ליום ${DAYS[dow]}</button></div>`;
    return h;
  }
  /* 6.12.2026: "שבוע 2 מתוך 10 · 4–10.7" ומתחתיו "→ השבוע הקודם" / "השבוע הבא ←".
     כפתור מופיע רק כשיש לאן לעבור; בחופש של שבוע אחד אין כפתורים בכלל. */
  function navHtml(first, last, end) {
    const W = 7 * 86400000;
    const total = Math.round((last - first) / W) + 1, idx = Math.round((S.week - first) / W) + 1;
    const range = S.week.getMonth() === end.getMonth() ? `${S.week.getDate()}–${dm(end)}` : `${dm(S.week)}–${dm(end)}`;
    const title = total > 1 ? `שבוע ${idx} מתוך ${total} · <span class="va-num">${range}</span>` : `<span class="va-num">${range}</span>`;
    const hasPrev = S.week > first, hasNext = S.week < last;
    const btns = (hasPrev || hasNext)
      ? '<div class="va-navbtns">' +
        (hasPrev ? '<button type="button" data-prev>→ השבוע הקודם</button>' : '<span></span>') +
        (hasNext ? '<button type="button" data-next>השבוע הבא ←</button>' : '<span></span>') + '</div>'
      : '';
    return `<div class="va-nav"><b>${title}</b>${btns}</div>`;
  }
  function renderWeek() {
    const v = S.vac, t = todayIso();
    const first = sundayOf(parse(v.from)), last = sundayOf(parse(v.to));
    if (S.week < first) S.week = first; if (S.week > last) S.week = last;
    const th = theme(v.name), end = addD(S.week, 6);
    let h = `<div class="va"><button type="button" class="va-back" data-back>› חזרה לחופשות</button>` +
      `<div class="va-wt">${iconHtml(v.name, 40, th.bg)}<div><div class="n">${esc(vacTitle(v.name))}</div><div class="va-hint">לחיצה על אירוע = עריכה · ״+ הוספה״ = אירוע חדש</div></div></div>` +
      navHtml(first, last, end);
    for (let i = 0; i < 7; i++) h += dayHtml(addD(S.week, i), t);
    h += '</div>';
    host.innerHTML = h;
    host.querySelector('[data-back]').onclick = () => { S.view = 'list'; render(); };
    const prev = host.querySelector('[data-prev]'), next = host.querySelector('[data-next]');
    if (prev) prev.onclick = () => { S.week = addD(S.week, -7); render(); };
    if (next) next.onclick = () => { S.week = addD(S.week, 7); render(); };
    host.querySelectorAll('[data-add]').forEach(b => b.onclick = () => eventSheet(b.dataset.add, null));
    host.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => eventSheet(null, S.plan.find(r => String(r.id) === b.dataset.ev)));
    host.querySelectorAll('[data-cn]').forEach(b => b.onclick = () => candleSheet(b.dataset.cn));
  }
  function render() {
    if (!S.ready) { host.innerHTML = '<div class="va"><div class="va-empty">טוען…</div></div>'; return; }
    if (S.view === 'week' && S.vac) {
      const fresh = findVac(S.vac.kind + ':' + S.vac.id); if (fresh) S.vac = fresh;
      renderWeek();
    } else renderList();
  }
  async function refresh() { await load(); render(); }
  const ready = refresh();
  return {
    ready, refresh,
    async openCurrentWeek() { await ready; const t = todayIso(); const st = statusOf(vacationsOf(S.core, t), t); if (st) openWeek(st.v); },
    showList() { S.view = 'list'; render(); },
  };
}
