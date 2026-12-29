/* Розбір команди українською за правилами, просто в браузері: текст → ті самі дії, що приймає GanttApi.check.
 * parseCommand(текст, GanttApi.context()) → { actions, question }. Нічого не змінює і нікуди не надсилає. */
{
const L = '(?<![\\p{L}\\d])', E = '(?![\\p{L}\\d])';                 // межі слова: \b не знає кирилиці
const re = (s, f = 'iu') => new RegExp(L + '(?:' + s + ')' + E, f);
const MON = [['січень', 'січня', 'січні'], ['лютий', 'лютого', 'лютому'], ['березень', 'березня', 'березні'], ['квітень', 'квітня', 'квітні'], ['травень', 'травня', 'травні'], ['червень', 'червня', 'червні'], ['липень', 'липня', 'липні'], ['серпень', 'серпня', 'серпні'], ['вересень', 'вересня', 'вересні'], ['жовтень', 'жовтня', 'жовтні'], ['листопад', 'листопада', 'листопаді'], ['грудень', 'грудня', 'грудні']];
const MONS = MON.flat().join('|'), monOf = w => MON.findIndex(f => f.includes(w.toLowerCase()));
const DAYS = [/^неділ/i, /^понеділ/i, /^вівтор/i, /^серед[аиуі]/i, /^четвер/i, /^п.?ятниц/i, /^субот/i];
const DAYW = "понеділ(?:ок|ка|ку)|вівтор(?:ок|ка|ку)|серед[аиуі]|четвер(?:га|гу)?|п['’ʼ]?ятниц[яіюі]|субот[аиуі]|неділ[яіюі]";
const NUM = { один: 1, одну: 1, одна: 1, два: 2, дві: 2, три: 3, чотири: 4, "п'ять": 5, шість: 6, сім: 7, вісім: 8, "дев'ять": 9, десять: 10 };
const NUMW = '\\d{1,3}|' + Object.keys(NUM).join('|'), num = w => w ? NUM[w.toLowerCase()] || parseInt(w, 10) || 1 : 1;
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const day = s => new Date(s + 'T00:00:00');

/* ---------- дати ---------- */
function findDates(text, ctx) {
  const now = day(ctx.today), out = [];
  const year = (m, d) => { let y = now.getFullYear(); if (new Date(y, m, d) < now) y++; return y; };
  const lead = "(?:(термін\\p{L}*|строк\\p{L}*|дедлайн\\p{L}*|кінець|закінч\\p{L}*|початок|почина\\p{L}*|почати|старт\\p{L}*)[\\s:,—-]*)?(?:(до|по|не пізніше|з|із|від|на|у|в)\\s+)?";
  const eat = (body, make) => {
    for (const m of text.matchAll(re(lead + body, 'giu'))) {
      if (out.some(o => m.index < o.to && m.index + m[0].length > o.at)) continue;
      const v = make(m); if (!v) continue;
      const w = (m[1] || '').toLowerCase(), p = (m[2] || '').toLowerCase();
      const role = /^(поч|старт)/.test(w) || (!w && /^(з|із|від)$/.test(p)) ? 'start' : 'end';
      out.push({ at: m.index, to: m.index + m[0].length, role, ...v });
    }
  };
  eat(`(\\d{1,2})[\\s-]*(?:го|е|те)?\\s+(${MONS})(?:\\s+(\\d{4})(?:\\s*року)?)?`, m => { const mo = monOf(m[4]), d = +m[3]; if (d < 1 || d > 31) return null; return { date: iso(new Date(m[5] ? +m[5] : year(mo, d), mo, d)) }; });
  eat('(\\d{1,2})\\.(\\d{1,2})(?:\\.(\\d{4}))?', m => { const mo = +m[4] - 1, d = +m[3]; if (mo < 0 || mo > 11 || d < 1 || d > 31) return null; return { date: iso(new Date(m[5] ? +m[5] : year(mo, d), mo, d)) }; });
  eat(`(кінця|кінець|середини|середину|початку|початок)\\s+(${MONS})(?:\\s+(\\d{4}))?`, m => { const mo = monOf(m[4]), y = m[5] ? +m[5] : year(mo, 28); return { date: iso(/^кін/i.test(m[3]) ? new Date(y, mo + 1, 0) : new Date(y, mo, /^сер/i.test(m[3]) ? 15 : 1)) }; });
  eat('(післязавтра|завтра|сьогодні)', m => { const d = new Date(now); d.setDate(d.getDate() + { сьогодні: 0, завтра: 1, післязавтра: 2 }[m[3].toLowerCase()]); return { date: iso(d) }; });
  eat(`(?:(наступн\\p{L}*)\\s+)?(${DAYW})`, m => { const k = DAYS.findIndex(r => r.test(m[4])), d = new Date(now); d.setDate(d.getDate() + ((k - d.getDay() + 7) % 7 || 7)); return { date: iso(d) }; });
  eat(`через\\s+(?:(${NUMW})\\s+)?(день|дні|днів|тиждень|тижні|тижнів|місяць|місяці|місяців)`, m => { const d = new Date(now), n = num(m[3]); if (/^д/i.test(m[4])) d.setDate(d.getDate() + n); else if (/^т/i.test(m[4])) d.setDate(d.getDate() + 7 * n); else d.setMonth(d.getMonth() + n); return { date: iso(d) }; });
  eat(`(${MONS})(?:\\s+(\\d{4}))?`, m => {                       // самий місяць: «у березні», «до березня», «з травня»
    if (!m[1] && !m[2]) return null;
    const mo = monOf(m[3]), y = m[4] ? +m[4] : year(mo, 28), p = (m[2] || '').toLowerCase();
    if (/^(у|в|на)$/.test(p) && !m[1]) return { date: iso(new Date(y, mo + 1, 0)), from: iso(new Date(y, mo, 1)) };
    return { date: iso(/^(з|із|від)$/.test(p) || /^(поч|старт)/i.test(m[1] || '') ? new Date(y, mo, 1) : new Date(y, mo + 1, 0)) };
  });
  return out.sort((a, b) => a.at - b.at);
}
const cut = (text, spans) => spans.slice().sort((a, b) => b.at - a.at).reduce((t, s) => t.slice(0, s.at) + ' ' + t.slice(s.to), text);

/* ---------- слова ---------- */
function dist(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
  return p[b.length];
}
const words = s => (s.toLowerCase().replace(/[’ʼ`]/g, "'").match(/[\p{L}\d'-]+/gu) || []);
const STOP = new Set(['і', 'й', 'та', 'в', 'у', 'на', 'до', 'з', 'із', 'за', 'для', 'по', 'від', 'про', 'задачу', 'задача', 'задачі', 'підзадачу', 'підзадача', 'підзадачі', 'напрям', 'напряму', 'розділ', 'розділу', 'як', 'що', 'це', 'будь', 'ласка', 'статус', 'термін', 'терміни', 'строк']);
const key = s => words(s).filter(w => !STOP.has(w) && w.length > 1);
/* однакові слова в різних відмінках або з однією-двома помилками розпізнавання */
function same(a, b) {
  if (a === b) return 1;
  const n = Math.min(a.length, b.length); if (n < 4) return 0;
  let k = 0; while (k < n && a[k] === b[k]) k++;
  if (k >= Math.max(4, Math.max(a.length, b.length) - 3)) return .95;
  const st = w => w.slice(0, Math.max(4, w.length - 2));
  return n >= 6 && dist(st(a), st(b)) <= (n >= 9 ? 2 : 1) ? .7 : 0;
}
function findTask(q, ctx) {
  const Q = key(q); if (!Q.length) return { none: true };
  const list = ctx.tasks.map(t => {
    const T = key(t.title); if (!T.length) return { t, s: 0 };
    let hit = 0; for (const w of Q) hit += Math.max(0, ...T.map(x => same(w, x)));
    let back = 0; for (const x of T) back += Math.max(0, ...Q.map(w => same(w, x)));
    return { t, s: .65 * hit / Q.length + .35 * back / T.length };
  }).sort((a, b) => b.s - a.s);
  const [a, b] = list;
  if (!a || a.s < .5) return { none: true };
  if (b && a.s - b.s < .08) return { many: [a.t, b.t] };
  return { task: a.t };
}

/* ---------- люди: імена у відмінках; схоже слово не стає іменем ---------- */
function forms(name) {
  const n = name.toLowerCase(), r = n.slice(0, -1), z = n.slice(-1);
  if (n.endsWith('ія')) return [n, r + 'ї', r + 'ю', r + 'єю', r + 'є'];
  if (z === 'а') return [n, r + 'и', r + 'і', r + 'у', r + 'ою', r + 'о'];
  if (z === 'я') return [n, r + 'і', r + 'ю', r + 'ею', r + 'єю', r + 'ї', r + 'є'];
  if (z === 'й') return [n, r + 'я', r + 'ю', r + 'єві', r + 'єм', r + 'ї'];
  if (z === 'о') return [n, r + 'а', r + 'у', r + 'ові', r + 'ом'];
  if (z === 'ь') return [n, r + 'я', r + 'ю', r + 'еві', r + 'ем'];
  return [n, n + 'а', n + 'у', n + 'ові', n + 'ом', n + 'е'];
}
function people(text, ctx) {
  const W = words(text), ids = [];
  for (const p of ctx.people) {
    const first = p.name.split(/\s+/)[0]; if (first.length < 3) continue;
    const F = p.id.startsWith('g-') ? null : forms(first);
    const hit = F ? W.some(w => F.includes(w) || (w.length >= 5 && F.some(f => f.length >= 5 && f[0] === w[0] && dist(f, w) <= 1)))
      : key(p.name).every(k => W.some(w => same(w, k)));
    if (hit) ids.push(p.id);
  }
  return ids;
}
const RESP = "(?:відповідальн\\p{L}*|відповідає|відповідати\\p{L}*|виконав\\p{L}*|виконує)";
/* уривок «відповідальна Олена й Тарас» до кінця речення або до наступної частини */
function takePeople(text, ctx) {
  const m = text.match(new RegExp(L + RESP + "(?:\\s+(?:за\\s+(?:це|неї|нього)|на|буде|є))?[\\s:,—-]*([^.,;!?]*(?:,?\\s+(?:і|й|та)\\s+[^.,;!?]*)?)", 'iu'));
  if (m) { const ids = people(m[1], ctx); if (ids.length) return { ids, rest: text.slice(0, m.index) + ' . ' + text.slice(m.index + m[0].length) }; }
  const d = text.match(re("(?:доручи|доручити|признач|призначити|хай|нехай|нагадай)\\s+([\\p{L}'’]+)"));
  if (d) { const ids = people(d[1], ctx); if (ids.length) return { ids, rest: text.slice(0, d.index) + ' ' + text.slice(d.index + d[0].length) }; }
  return { ids: [], rest: text };
}
function tidy(s) {
  s = s.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').replace(/(?:[\s.,;:!?—–-]|(?<!\p{L})(?:і|й|та|до|на|з|в|у|термін|строк|дедлайн)(?=[\s.,;:!?—–-]*$))+$/iu, '').replace(/^[\s.,;:!?—–-]+/, '').replace(/[.;]\s*[.;,]+/g, '.');
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}
const ADD = "(?:будь ласка,?\\s*)?(?:(?:створи|створити|додай|додати|додаймо|запиши|записати|заплануй|запланувати|постав|поставити|зроби)\\s+)?(?:(?:нов\\p{L}*|ще одн\\p{L}*)\\s+)?(?:задач\\p{L}*|підзадач\\p{L}*|напрям\\p{L}*|завдання)";

const VERBS = 'додай створи запиши заплануй видали прибери забери викресли скасуй перенеси зсунь посунь відклади перемісти змісти познач відміть постав признач доручи заверши закрий зміни онови зроби'.split(' ');
window.parseCommand = (raw, ctx) => {
  let text = ' ' + raw.replace(/[’ʼ`]/g, "'").replace(/\s+/g, ' ').trim().replace(/(?<!\p{L})під\s+задач/giu, m => (m[0] === 'П' ? 'П' : 'п') + 'ідзадач') + ' ';
  text = text.trim().replace(/^(додай|додати|створи|створити)\s+((?:до|в|у)\s+(?:задач|напрям|розділ)\p{L}*\s+.+?)\s+((?:нов\p{L}*\s+)?підзадач\p{L}*)\s+(.+)$/iu, '$1 $3 $4 $2');
  /* перше слово модель чує найгірше: «відали» → «видали», «туди задачу» → «додай задачу» */
  text = text.replace(/^[\p{L}']+/u, w => { const l = w.toLowerCase(); return VERBS.includes(l) || l.length < 5 ? w : VERBS.find(v => v.length >= 5 && dist(v, l) === 1) || w; })
    .replace(/^([\p{L}']{3,8})\s+(?=(?:під)?задачу\s)/iu, (m0, w) => VERBS.some(v => v === w.toLowerCase()) || /^(нов|зміни|онови|ще)/iu.test(w) ? m0 : 'додай ');
  const ask = q => ({ actions: [], question: q });
  const pick = q => {
    const r = findTask(q, ctx);
    if (r.many) return { ask: `Яку саме задачу: «${r.many[0].title}» чи «${r.many[1].title}»?` };
    return r.task ? { task: r.task } : { ask: `Не знайшов такої задачі: «${tidy(q) || raw}». Назвіть її так, як на графіку.` };
  };
  let m;

  if ((m = text.match(re('видали|видалити|прибери|прибрати|забери|викресли|скасуй')))) {
    const r = pick((text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).replace(re('будь ласка', 'giu'), ' ')); return r.ask ? ask(r.ask) : { actions: [{ op: 'delete', id: r.task.id }], question: '' };
  }
  if ((m = text.match(re('перенеси|перенести|зсунь|зсунути|посунь|посунути|відклади|відкласти|перемісти|змісти')))) {
    const body = text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length);
    const a = body.match(re(`(?:на\\s+)?(?:(${NUMW})\\s+)?(день|дні|днів|тиждень|тижні|тижнів|місяць|місяці|місяців)`));
    if (a) {
      const back = re('раніше|назад|ближче').test(body), n = num(a[1]);
      const r = pick(body.replace(a[0], ' ').replace(re('раніше|пізніше|назад|вперед|далі|ближче', 'giu'), ' ')); if (r.ask) return ask(r.ask);
      let days = /^д/i.test(a[2]) ? n : /^т/i.test(a[2]) ? 7 * n : 0;
      if (!days) { const s = day(r.task.start), e = new Date(s); e.setMonth(e.getMonth() + (back ? -n : n)); return { actions: [{ op: 'shift', id: r.task.id, days: Math.round((e - s) / 864e5) }], question: '' }; }
      return { actions: [{ op: 'shift', id: r.task.id, days: back ? -days : days }], question: '' };
    }
    const ds = findDates(body, ctx), d = ds[ds.length - 1]; if (!d) return ask('На скільки або на яку дату перенести?');
    const r = pick(cut(body, [d])); if (r.ask) return ask(r.ask);
    const until = re('до|по').test(body.slice(d.at, d.to)) && r.task.end;
    return { actions: [{ op: 'shift', id: r.task.id, days: Math.round((day(d.from || d.date) - day(until ? r.task.end : r.task.start)) / 864e5) }], question: '' };
  }
  if ((m = text.match(re("(?:(?:додай|додати|створи|постав|нова)\\s+)?(?:нову\\s+)?(?:ключов\\p{L}*\\s+точк\\p{L}*|віх[ауи])")))) {
    const body = text.slice(m.index + m[0].length), ds = findDates(body, ctx); if (!ds.length) return ask('На яку дату поставити ключову точку?');
    const title = tidy(cut(body, [ds[ds.length - 1]])); return title ? { actions: [{ op: 'milestone', title, date: ds[ds.length - 1].date }], question: '' } : ask('Як назвати ключову точку?');
  }
  /* «зміни відповідального за X на Марію», «Андрій відповідальний за X» */
  if ((m = text.match(new RegExp("^(?:зміни|змінити|постав|признач)\\p{L}*\\s+відповідальн\\p{L}*\\s+(?:за|на|у|в|для)\\s+(.+)\\s+(?:на|—)\\s+([^,]+)$", 'iu'))) || (m = text.match(new RegExp("^([^,]{3,40}?)\\s+(?:тепер\\s+|буде\\s+)?" + RESP + "\\s+за\\s+(.+)$", 'iu')))) {
    const [task, who] = people(m[2], ctx).length && !people(m[1], ctx).length ? [m[1], m[2]] : [m[2], m[1]], ids = people(who, ctx);
    if (ids.length && !/^(додай|створи|нов)/iu.test(who)) { const r = pick(task); return r.ask ? ask(r.ask) : { actions: [{ op: 'update', id: r.task.id, people: ids }], question: '' }; }
  }
  const isAdd = text.match(new RegExp('^\\s*' + ADD + E + "(?=.*)", 'iu')), explicit = isAdd && re('створи|створити|додай|додати|запиши|записати|заплануй|запланувати|постав|поставити|зроби|нов\\p{L}*|ще одн\\p{L}*').test(isAdd[0]);
  if (!explicit) {
    const st = re("виконан\\p{L}*|завершен\\p{L}*|готов\\p{L}*|зроблен\\p{L}*|закрит\\p{L}*").test(text) || /^(заверши|закрий)/iu.test(text) ? 'done'
      : re('(?:в|у)\\s+роботі|розпочат\\p{L}*|почат[аоу]').test(text) ? 'progress' : re('(?:під\\s+)?ризик\\p{L}*').test(text) ? 'risk' : re('заплановано|запланован\\p{L}*').test(text) ? 'todo' : null;
    const pc = text.match(/(\d{1,3})\s*(?:%|відсотк\p{L}*|процент\p{L}*)/iu);
    const head = /^(познач|відміть|постав|поставити|признач|призначити|зміни|змінити|онови|заверши|закрий|задача|задачу|доручи|зроби)/iu.test(text);
    const who = takePeople(text, ctx);
    let assign = who.ids, rest = who.rest;
    const as = text.match(new RegExp("^(?:постав|признач|призначити|зроби|доручи)\\p{L}*\\s+(.+?)\\s+(?:відповідальн\\p{L}*\\s+)?(?:за|на)\\s+(.+)$", 'iu'));
    if (as && people(as[1], ctx).length) { assign = people(as[1], ctx); rest = as[2]; }
    const ds = findDates(rest, ctx);
    if ((head || st || pc) && (st || pc || assign.length || (ds.length && /^(зміни|змінити|онови|постав)/iu.test(text)))) {
      const q = cut(rest, ds).replace(/\d{1,3}\s*(?:%|відсотк\p{L}*|процент\p{L}*)/giu, ' ')
        .replace(re("познач|відміть|постав|поставити|признач|призначити|зміни|змінити|онови|заверши|закрий|доручи|зроби|статус\\p{L}*|прогрес\\p{L}*|(?:в|у)\\s+роботі|(?:під\\s+)?ризик\\p{L}*|як|виконан\\p{L}*|завершен\\p{L}*|готов\\p{L}*|зроблен\\p{L}*|закрит\\p{L}*|розпочат\\p{L}*|почат[аоу]|заплановано|запланован\\p{L}*|термін\\p{L}*|відповідальн\\p{L}*", 'giu'), ' ');
      const r = pick(q); if (r.ask && head) return ask(r.ask);
      if (!r.ask) {
      const u = { op: 'update', id: r.task.id };
      if (pc) { u.progress = Math.min(100, +pc[1]); u.status = u.progress === 100 ? 'done' : 'progress'; } else if (st) u.status = st;
      if (assign.length) u.people = assign;
      for (const d of ds) { u[d.role] = d.date; if (d.from) u.start = d.from; }
      return { actions: [u], question: '' };
      }
    }
  }

  /* решта: нова задача */
  const sub = isAdd && /підзадач/iu.test(isAdd[0]);
  let body = isAdd ? text.slice(isAdd[0].length) : text, kids = [], parent = null, note = '';
  if ((m = body.match(/(?<!\p{L})бюджет\p{L}*[\s:—-]*[^.;,]*/iu))) { note = tidy(m[0]); body = body.replace(m[0], ' . '); }
  const who = takePeople(body, ctx); body = who.rest.replace(/^\s*(?:(?:мені|нам)\s+)?(?:потрібно|треба|необхідно|не забудь|нагадай(?:\s+мені)?)\s+/iu, '');
  if ((m = body.match(/(?<!\p{L})(?:з|із|зі)\s+(?:[\p{L}'\d]+\s+)?підзадачами[\s:,—-]*(.+)$/iu))) { kids = m[1].split(/\s*[,;.]\s*|\s+(?:і|й|та)\s+/iu).map(tidy).filter(Boolean); body = body.slice(0, m.index); }
  const ds = findDates(body, ctx); body = cut(body, ds);
  if ((m = body.match(/(?<!\p{L})(?:до|в|у)\s+(?:(задач\p{L}*|напрям\p{L}*|розділ\p{L}*)\s+)([^.,;:]+)/iu)) || (sub && (m = body.match(/^[\s:,—-]*(?:до|в|у)\s+()([^.,;:]+?)[\s]*[:—,-]/iu)))) {
    const r = findTask(m[2], ctx); if (r.task) { parent = r.task.id; body = body.replace(m[0], ' '); } else if (sub) return ask(r.many ? `До якої задачі додати: «${r.many[0].title}» чи «${r.many[1].title}»?` : `Не знайшов задачу «${tidy(m[2])}», щоб додати підзадачу.`);
  } else if (sub && (m = body.match(/\s(?:до|в|у)\s+([^.,;:]+)$/iu))) { const r = findTask(m[1], ctx); if (r.task) { parent = r.task.id; body = body.slice(0, m.index); } }
  if (sub && !parent) return ask('До якої задачі додати підзадачу? Скажіть: «додай підзадачу … до задачі …».');
  const title = tidy(body.replace(/\s\.\s/g, ' ')); if (!title) return ask('Як назвати задачу?');
  const a = { op: 'add', key: 'n1', parent, title, people: who.ids, note };
  for (const d of ds) { a[d.role] = d.date; if (d.from) a.start = d.from; }
  return { actions: [a, ...kids.map(k => ({ op: 'add', parent: 'n1', title: k, start: a.start, end: a.end }))], question: '' };
};
}
