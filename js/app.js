/* Графік із голосом — діаграма Ганта з голосовими командами, демонстраційна версія.
 * Без збірки: відкрийте index.html. Дані зберігаються в localStorage браузера,
 * перенесення між комп’ютерами — експорт та імпорт JSON. */
(() => {
'use strict';

const KEY = 'gantt-voice-demo/v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (n, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${window.ICONS[n] || ''}</svg>`;
const clone = o => JSON.parse(JSON.stringify(o));
const uid = p => p + '-' + Math.random().toString(36).slice(2, 9);

/* avatar colours: [background, text] */
const PAL = [
  ['#DCE8D3', '#3C5A3C'], ['#F3E3C3', '#7A5A1E'], ['#D8E4EE', '#2F4F66'], ['#EBDCE8', '#6B3F63'],
  ['#F6D9D3', '#8F3E32'], ['#D5EAE5', '#2C5D53'], ['#E6E1F2', '#4B437A'], ['#F1EAC9', '#6A5B1A'],
  ['#E3E7E1', '#4A4F4C'], ['#CFE0C6', '#2F4A2C'], ['#F5E1CF', '#7A4A22'], ['#DDE6F0', '#34506E']
];
const KINDS = { prio: 'Першочергово', dev: 'Розробка → тестування', build: 'Виконання', ongoing: 'Постійно', group: 'Група підзадач' };
const BARCLS = { prio: 'p', dev: 'f', build: 'w', ongoing: 'o', group: 'g' };
const STATUS = { todo: ['Заплановано', 'b-grey'], progress: ['У роботі', 'b-yel'], done: ['Виконано', 'b-green'], risk: ['Під ризиком', 'b-red'] };
const PTYPE = { staff: 'Команда', exec: 'Керівництво', advisor: 'Радник', part: 'За сумісництвом', group: 'Група людей', ext: 'Зовнішній' };
const MON = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];
const MONL = ['січень', 'лютий', 'березень', 'квітень', 'травень', 'червень', 'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'];
const VIEWS = { gantt: ['gantt', 'Загальний графік', 'Графік'], list: ['list', 'Список задач', 'Задачі'], people: ['users', 'Люди', 'Люди'], settings: ['flag', 'Ключові точки й дані', 'Дані'] };

let S = null;
const ui = { view: 'gantt', sel: null, open: new Set(), q: '', who: new Set(), drawer: null, saved: null, report: null };

/* ---------------- storage ---------------- */
const NO_TITLE = 'Без назви';
function normTask(t) {
  t.title = String(t.title == null ? '' : t.title).trim() || NO_TITLE;
  t.children = Array.isArray(t.children) ? t.children : [];
  t.people = Array.isArray(t.people) ? t.people : [];
  if (!KINDS[t.kind]) t.kind = 'build';
  if (!STATUS[t.status]) t.status = 'todo';
  t.progress = Math.max(0, Math.min(100, +t.progress || 0));
  t.children.forEach(normTask);
}
function normalize() {
  S.project = Object.assign({ name: 'Проєкт', start: '2027-01', end: '2028-07' }, S.project || {});
  S.people = Array.isArray(S.people) ? S.people : [];
  S.milestones = Array.isArray(S.milestones) ? S.milestones : [];
  S.tasks = Array.isArray(S.tasks) ? S.tasks : [];
  S.tasks.forEach(normTask);
  S.trash = Array.isArray(S.trash) ? S.trash.filter(x => x && x.task) : [];
  S.trash.forEach(x => normTask(x.task));
  S.milestones.forEach(m => { m.title = String(m.title == null ? '' : m.title).trim() || NO_TITLE; });
}
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) S = JSON.parse(raw); } catch (e) { S = null; }
  if (!S || !Array.isArray(S.tasks)) S = clone(window.SEED);
  normalize();
  try {
    const u = JSON.parse(localStorage.getItem(KEY + ':ui') || 'null');
    if (u) { ui.open = new Set(u.open || []); if (VIEWS[u.view]) ui.view = u.view; ui.report = u.report || null; }
  } catch (e) { /* ignore */ }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); ui.saved = new Date(); } catch (e) { toast('Не вдалося зберегти: ' + e.message); }
  const el = $('#saved'); if (el) el.textContent = savedText();
}
function saveUi() { try { localStorage.setItem(KEY + ':ui', JSON.stringify({ open: [...ui.open], view: ui.view, report: ui.report })); } catch (e) { /* ignore */ } }
function savedText() {
  if (!ui.saved) return 'Дані зберігаються в цьому браузері';
  const d = ui.saved; return 'Збережено о ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

/* ---------------- tree ---------------- */
function walk(list, fn, depth = 0, parent = null) {
  list.forEach((t, i) => { fn(t, depth, parent, i, list); if (t.children.length) walk(t.children, fn, depth + 1, t); });
}
function locate(id, list = S.tasks, parent = null, path = []) {
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t.id === id) return { t, parent, list, i, path };
    if (t.children.length) { const r = locate(id, t.children, t, [...path, t]); if (r) return r; }
  }
  return null;
}
const allTasks = () => { const a = []; walk(S.tasks, t => a.push(t)); return a; };
const topOf = id => { const r = locate(id); return r ? (r.path[0] || r.t) : null; };

/* ---------------- dates ---------------- */
const ym = s => { const [y, m] = String(s).split('-').map(Number); return { y, m: m - 1 }; };
function nMonths() { const a = ym(S.project.start), b = ym(S.project.end); return Math.max(1, (b.y - a.y) * 12 + b.m - a.m + 1); }
function pos(iso, endOfDay) {
  if (!iso) return 0;
  const d = new Date(iso + 'T00:00:00'); if (isNaN(d)) return 0;
  const a = ym(S.project.start);
  const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return (d.getFullYear() - a.y) * 12 + d.getMonth() - a.m + (d.getDate() - 1 + (endOfDay ? 1 : 0)) / dim;
}
function dates(t) {
  if (t.kind === 'group' && t.children.length) {
    let st = null, en = null, on = false;
    t.children.forEach(c => { const d = dates(c); if (d.start && (!st || d.start < st)) st = d.start; if (d.ongoing) on = true; else if (d.end && (!en || d.end > en)) en = d.end; });
    return { start: st, end: en, ongoing: on };
  }
  return { start: t.start, end: t.end, ongoing: !!t.ongoing };
}
function prog(t) {
  if (t.status === 'done') return 100;
  if (t.children.length) return Math.round(t.children.reduce((s, c) => s + prog(c), 0) / t.children.length);
  return t.progress || 0;
}
function fmtRange(d) {
  if (!d.start) return 'без дат';
  const a = new Date(d.start + 'T00:00:00');
  const A = MON[a.getMonth()] + ' ' + a.getFullYear();
  if (d.ongoing) return 'з ' + A + ', постійно';
  if (!d.end) return A;
  const b = new Date(d.end + 'T00:00:00');
  if (a.getFullYear() === b.getFullYear()) return a.getMonth() === b.getMonth() ? A : MON[a.getMonth()] + ' – ' + MON[b.getMonth()] + ' ' + b.getFullYear();
  return A + ' – ' + MON[b.getMonth()] + ' ' + b.getFullYear();
}
const fmtDate = iso => { if (!iso) return '—'; const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };
const fmtMonth = s => { const a = ym(s); return MONL[a.m] + ' ' + a.y; };
const todayIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/* ---------------- people ---------------- */
const person = id => S.people.find(p => p.id === id);
function ava(p, cls = '') {
  const [bg, fg] = PAL[(p.color || 0) % PAL.length];
  return `<span class="ava${p.type === 'group' ? ' grp' : ''}${cls ? ' ' + cls : ''}" style="background:${bg};color:${fg}" title="${esc(p.name)}${p.role ? ' — ' + esc(p.role) : ''}">${esc(p.initials || '?')}</span>`;
}
function avas(ids, max = 4) {
  const ps = ids.map(person).filter(Boolean);
  if (!ps.length) return '';
  let h = ps.slice(0, max).map(p => ava(p)).join('');
  if (ps.length > max) h += `<span class="ava more" title="${esc(ps.slice(max).map(p => p.name).join(', '))}">+${ps.length - max}</span>`;
  return `<span class="avs">${h}</span>`;
}
function initialsOf(name) {
  const w = String(name).trim().split(/[\s·.,-]+/).filter(Boolean);
  if (!w.length) return '?';
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
}

/* ---------------- filtering ---------------- */
const filtering = () => !!(ui.q.trim() || ui.who.size);
function selfMatch(t) {
  const q = ui.q.trim().toLowerCase();
  if (q && !(t.title + ' ' + (t.bar || '') + ' ' + (t.note || '')).toLowerCase().includes(q)) return false;
  if (ui.who.size && !t.people.some(id => ui.who.has(id))) return false;
  return true;
}
function visibleRows() {
  const out = [], f = filtering();
  const hit = new Map();
  const has = t => { if (hit.has(t.id)) return hit.get(t.id); const r = selfMatch(t) || t.children.some(has); hit.set(t.id, r); return r; };
  const rec = (list, depth) => list.forEach(t => {
    if (f && !has(t)) return;
    out.push({ t, depth, dim: f && !selfMatch(t) });
    if (t.children.length && (f || ui.open.has(t.id))) rec(t.children, depth + 1);
  });
  rec(S.tasks, 0);
  return out;
}

/* ---------------- shell ---------------- */
function render() {
  const nav = Object.entries(VIEWS).map(([k, [ic, lab, short]]) => {
    const n = k === 'list' ? allTasks().length : k === 'people' ? S.people.length : k === 'settings' ? S.milestones.length : '';
    return `<button class="it${ui.view === k ? ' on' : ''}" data-act="nav" data-v="${k}">${icon(ic)}<span class="lg">${lab}</span><span class="sm">${short}</span>${n !== '' ? `<span class="n">${n}</span>` : ''}</button>`;
  }).join('');
  $('#app').innerHTML = `<div class="app${ui.drawer ? ' has-drawer' : ''}">
    <aside class="side">
      <p class="sign">Greenville</p>
      <nav class="nav">${nav}</nav>
      <div class="data nav">
        <p class="h">Дані</p>
        <button class="it" data-act="export">${icon('download')}<span>Експорт JSON</span></button>
        <button class="it" data-act="import">${icon('upload')}<span>Імпорт JSON</span></button>
        <p class="hint">Демодані. Зміни зберігаються лише в цьому браузері.</p>
        <p class="made">${window.MADE}</p>
      </div>
    </aside>
    <main class="main">
      <div class="crumbs"><p class="sign">Greenville</p><span class="pn">${esc(S.project.name)}</span>${icon('chev', 'sep')}<b>${VIEWS[ui.view][1]}</b><span class="saved" id="saved">${savedText()}</span><button class="btn sm rep-btn" data-act="report" title="Звіт за задачами для людей за період">${icon('doc')}Звіт</button></div>
      <div class="content" id="content"></div>
    </main>
    <div id="drawer-slot"></div>
  </div>`;
  renderMain();
  renderDrawer();
}
function renderMain() {
  const c = $('#content'); if (!c) return;
  const sx = c.scrollLeft, sy = c.scrollTop;
  c.innerHTML = ui.view === 'gantt' ? viewGantt() : ui.view === 'list' ? viewList() : ui.view === 'people' ? viewPeople() : viewSettings();
  c.scrollLeft = sx; c.scrollTop = sy;
  const cnt = { list: allTasks().length, people: S.people.length, settings: S.milestones.length };
  document.querySelectorAll('.nav .it[data-v]').forEach(b => { const n = b.querySelector('.n'); if (n && cnt[b.dataset.v] !== undefined) n.textContent = cnt[b.dataset.v]; });
}

function header(title, sub, acts = '') {
  return `<div class="ah"><div><h3>${title}</h3><p class="sub">${sub}</p></div><div class="acts">${acts}</div></div>`;
}
function toolbar() {
  const chips = S.people.map(p => `<button class="chip${ui.who.has(p.id) ? ' on' : ''}" data-act="who" data-pid="${p.id}">${ava(p)}</button>`).join('');
  return `<div class="toolbar">
    <label class="search">${icon('search')}<input id="q" type="text" placeholder="Пошук задач" value="${esc(ui.q)}"></label>
    <div class="chips"><span class="lbl">Люди:</span>${chips}${ui.who.size ? '<button class="clr" data-act="whoclr">скинути</button>' : ''}</div>
    <span class="sp"></span>
    <button class="btn sm" data-act="expand">${icon('expand')}Розгорнути все</button>
    <button class="btn sm" data-act="collapse">${icon('chev')}Згорнути</button>
  </div>`;
}

/* ---------------- gantt ---------------- */
function viewGantt() {
  const n = nMonths(), a = ym(S.project.start);
  const at = m => `calc(100% * ${m} / ${n})`;
  let grid = '', head = '';
  for (let i = 0; i < n; i++) {
    const m = (a.m + i) % 12, y = a.y + Math.floor((a.m + i) / 12);
    grid += `<span class="${m === 0 && i > 0 ? 'y' : ''}"></span>`;
    head += `<span class="mo" style="left:${at(i)}">${MON[m]}</span>`;
    if (m === 0 || i === 0) head += `<span class="yr" style="left:${at(i)}">${y}</span>`;
  }
  const clamp = v => Math.max(0, Math.min(n, v));
  const free = S.milestones.filter(m => m.date);
  const msRow = `<div class="g-row g-ms"><div class="g-lab"><p class="t">Ключові точки</p></div><div class="g-tr">${free.filter(m => !m.taskId).map(m => {
    const x = clamp(pos(m.date)), dr = drag && drag.id === m.id ? ' drag' : ''; return `<span class="mk${dr}" data-drag="ms" data-id="${m.id}" style="left:${at(x)}" title="${esc(fmtDate(m.date))} · перетягніть, щоб змінити дату"></span><span class="ml${x > n - 4 ? ' end' : ''}" data-drag="ms" data-id="${m.id}" style="left:${at(x)}">${esc(m.title)}</span>`;
  }).join('')}</div></div>`;
  const vlines = free.filter(m => !m.taskId).map(m => `<div class="vline" style="left:calc(var(--lab) + (100% - var(--lab)) * ${clamp(pos(m.date))} / ${n})"></div>`).join('');
  const t0 = pos(todayIso());
  const today = t0 >= 0 && t0 <= n ? `<div class="today" style="left:calc(var(--lab) + (100% - var(--lab)) * ${t0} / ${n})"><span>сьогодні</span></div>` : '';

  const rows = visibleRows();
  const body = rows.map(r => ganttRow(r, n, at, clamp)).join('');
  const count = allTasks().length;
  return header('Загальний графік',
    `${fmtMonth(S.project.start)} – ${fmtMonth(S.project.end)} · ${S.tasks.length} напрямів, ${count} задач і підзадач`,
    `<button class="btn pri" data-act="addtop">${icon('plus')}Напрям</button>`)
    + seedBanner()
    + toolbar()
    + `<div class="gt" style="--n:${n}"><div class="g-grid">${grid}</div>
        <div class="g-row g-head"><div class="g-lab">Напрям / задача</div><div class="g-tr">${head}</div></div>
        ${msRow}${body || '<div class="empty">Нічого не знайдено</div>'}${vlines}${today}</div>
      <div class="legend"><span><i style="background:var(--prio)"></i>першочергово</span><span><i style="background:linear-gradient(90deg,var(--bar),#DCE5D6)"></i>розробка, далі тестування</span><span><i style="background:var(--bar)"></i>виконання</span><span><i style="background:var(--bar3)"></i>постійно</span><span><i class="g"></i>група підзадач</span><span><i class="mk"></i>ключова точка</span><span class="sp" style="flex:1"></span><span class="hint-drag">Тягніть смугу — зсув дат, край смуги — початок чи кінець, Alt — без прилипання до місяців, ⌘Z — скасувати</span></div>`;
}
function ganttRow({ t, depth, dim }, n, at, clamp) {
  const kids = t.children.length, open = filtering() || ui.open.has(t.id);
  const d = dates(t), p = prog(t);
  const s = clamp(pos(d.start)), e = d.ongoing ? n : clamp(d.end ? pos(d.end, true) : s + 0.5);
  let cls = BARCLS[t.kind] || 'w';
  if (cls === 'g' && !kids) cls = 'w';
  const sub = depth > 0 && cls !== 'g' ? ' sub' : '';
  const txt = cls !== 'g' && t.bar ? `<span class="bt">${esc(t.bar)}</span>` : '';
  const pg = cls !== 'g' && p > 0 && p < 100 ? `<span class="pg" style="width:${p}%"></span>` : '';
  const hd = cls === 'g' ? '' : '<span class="hd l" data-h="start" title="Тягніть, щоб змінити початок"></span>' + (d.ongoing ? '' : '<span class="hd r" data-h="end" title="Тягніть, щоб змінити кінець"></span>');
  const dr = drag && drag.id === t.id ? ' drag' : '';
  const bar = d.start ? `<div class="bar ${cls}${sub}${d.ongoing ? ' on' : ''} ${t.status}${dr}" data-drag="bar" data-id="${t.id}" title="${esc(t.title)} · ${esc(fmtRange(d))}" style="left:calc(${at(s)} + 1px); width:calc(${at(Math.max(e - s, 0.15))} - 2px)">${txt}${pg}${hd}</div>` : '';
  const mks = S.milestones.filter(m => m.taskId === t.id && m.date).map(m => {
    const x = clamp(pos(m.date)); return `<span class="tmk${drag && drag.id === m.id ? ' drag' : ''}" data-drag="ms" data-id="${m.id}" style="left:${at(x)}" title="${esc(m.title)} · ${esc(fmtDate(m.date))}"></span><span class="tml" style="left:${at(x)}">${esc(m.title)}</span>`;
  }).join('');
  const car = kids ? `<button class="car${open ? ' open' : ''}" data-act="toggle" data-id="${t.id}" title="${open ? 'Згорнути' : 'Розгорнути'}">${icon('chev')}</button>` : '<span class="car-sp"></span>';
  const sl = [fmtRange(d)];
  if (kids) sl.push(kids + ' ' + plural(kids, 'підзадача', 'підзадачі', 'підзадач'));
  if (p > 0) sl.push(p + '%');
  return `<div class="g-row d${Math.min(depth, 1)}${ui.sel === t.id ? ' sel' : ''}${dim ? ' dim' : ''}">
    <div class="g-lab" style="padding-left:${4 + depth * 18}px">${car}<span class="sd ${t.status}" title="${STATUS[t.status][0]}"></span>
      <div class="lt" data-act="open" data-id="${t.id}" title="${esc(t.title)}"><p class="t">${esc(t.title)}</p><p class="d">${esc(sl.join(' · '))}</p></div>
      ${avas(t.people, 3)}<button class="addc" data-act="addsub" data-id="${t.id}" title="Додати підзадачу">${icon('plus')}</button></div>
    <div class="g-tr">${bar}${mks}</div></div>`;
}
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

/* ---------------- list ---------------- */
function viewList() {
  const rows = visibleRows();
  const body = rows.map(({ t, depth, dim }) => {
    const kids = t.children.length, open = filtering() || ui.open.has(t.id), d = dates(t), p = prog(t);
    const car = kids ? `<button class="car${open ? ' open' : ''}" data-act="toggle" data-id="${t.id}">${icon('chev')}</button>` : '<span class="car-sp"></span>';
    return `<tr class="${ui.sel === t.id ? 'sel' : ''}${dim ? ' dim' : ''}">
      <td><div class="nm" style="padding-left:${depth * 22}px">${car}<span class="sd ${t.status}"></span><div class="lt" data-act="open" data-id="${t.id}"><p class="t"${depth === 0 ? ' style="font-weight:600"' : ''}>${esc(t.title)}</p>${t.bar ? `<p class="d">${esc(t.bar)}</p>` : ''}</div></div></td>
      <td><span class="badge b-grey">${KINDS[t.kind]}</span></td>
      <td><span class="badge ${STATUS[t.status][1]}">${STATUS[t.status][0]}</span></td>
      <td class="dt">${d.start ? fmtDate(d.start) : '—'}</td>
      <td class="dt">${d.ongoing ? 'постійно' : d.end ? fmtDate(d.end) : '—'}</td>
      <td class="dt"><span class="pbar"><i style="width:${p}%"></i></span>${p}%</td>
      <td>${avas(t.people, 5)}</td></tr>`;
  }).join('');
  return header('Список задач', 'Усі напрями, задачі й підзадачі з термінами, статусом і відповідальними',
    `<button class="btn pri" data-act="addtop">${icon('plus')}Напрям</button>`)
    + toolbar()
    + `<table class="tbl"><colgroup><col><col style="width:190px"><col style="width:130px"><col style="width:110px"><col style="width:110px"><col style="width:150px"><col style="width:150px"></colgroup>
      <thead><tr><th>Задача</th><th>Тип</th><th>Статус</th><th>Початок</th><th>Кінець</th><th>Прогрес</th><th>Люди</th></tr></thead>
      <tbody>${body || '<tr><td colspan="7" class="empty">Нічого не знайдено</td></tr>'}</tbody></table>`;
}

/* ---------------- people ---------------- */
function viewPeople() {
  const tasks = allTasks();
  const cards = S.people.map(p => {
    const mine = tasks.filter(t => t.people.includes(p.id));
    const tops = [...new Set(mine.map(t => topOf(t.id)).filter(Boolean))];
    return `<div class="card pcard">
      <div class="top">${ava(p, 'lg')}<div><p class="n">${esc(p.name)}</p><p class="r">${esc(p.role || '')}</p>${p.email ? `<p class="r">${esc(p.email)}</p>` : ''}</div></div>
      <div class="meta"><span class="badge b-grey">${PTYPE[p.type] || 'Інше'}</span><span class="badge ${mine.length ? 'b-green' : 'b-grey'}">${mine.length} ${plural(mine.length, 'задача', 'задачі', 'задач')}</span></div>
      ${tops.length ? `<p class="tl"><b>Напрями:</b> ${tops.map(t => esc(t.title)).join(', ')}</p>` : '<p class="tl" style="color:var(--faint)">Ще не призначено на задачі</p>'}
      <div class="acts"><button class="btn sm" data-act="showp" data-pid="${p.id}">${icon('gantt')}На графіку</button><button class="btn sm" data-act="report" data-pid="${p.id}">${icon('doc')}Звіт</button><button class="btn sm" data-act="editp" data-pid="${p.id}">${icon('edit')}Змінити</button><button class="btn sm icon danger" data-act="delp" data-pid="${p.id}" title="Видалити">${icon('trash')}</button></div>
    </div>`;
  }).join('');
  return header('Люди', 'Учасники проєкту й групи. Призначайте їх на напрями і підзадачі в картці задачі',
    `<button class="btn pri" data-act="addp">${icon('plus')}Людина</button>`)
    + `<div class="pp-grid">${cards}<button class="card pcard add" data-act="addp">${icon('plus')}Додати людину або групу</button></div>`;
}

/* ---------------- settings ---------------- */
function viewSettings() {
  const taskOpts = sel => '<option value="">— на рядку «Ключові точки» —</option>' + allTasks().map(t => `<option value="${t.id}"${t.id === sel ? ' selected' : ''}>${esc(t.title)}</option>`).join('');
  const ms = S.milestones.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))).map(m => `<tr>
      <td><input class="inp" type="date" value="${esc(m.date || '')}" data-m="date" data-id="${m.id}"></td>
      <td><input class="inp" type="text" value="${esc(m.title)}" data-m="title" data-id="${m.id}"></td>
      <td><select class="inp" data-m="taskId" data-id="${m.id}">${taskOpts(m.taskId)}</select></td>
      <td><button class="btn sm icon danger" data-act="delm" data-id="${m.id}" title="Видалити">${icon('trash')}</button></td></tr>`).join('');
  return header('Ключові точки й дані', 'Межі графіка, ключові точки, резервні копії')
    + `<div class="sect" style="margin-top:6px"><h4>Проєкт</h4><div class="row-f">
        <label style="flex:1; min-width:280px">Назва<input class="inp" type="text" value="${esc(S.project.name)}" data-p="name"></label>
        <label>Графік з<input class="inp" type="month" value="${esc(S.project.start)}" data-p="start"></label>
        <label>по<input class="inp" type="month" value="${esc(S.project.end)}" data-p="end"></label></div></div>
      <div class="sect"><h4>Ключові точки</h4>
        <table class="tbl"><colgroup><col style="width:170px"><col><col style="width:340px"><col style="width:60px"></colgroup>
        <thead><tr><th>Дата</th><th>Назва</th><th>Де показувати</th><th></th></tr></thead><tbody>${ms}</tbody></table>
        <div style="margin-top:12px"><button class="btn sm" data-act="addm">${icon('plus')}Ключова точка</button></div></div>
      <div class="sect"><h4>Дані</h4>
        <p class="hint2" style="margin-bottom:12px">Усе зберігається в цьому браузері (localStorage). Для резервної копії або передачі колегам — експорт у JSON; імпорт замінює поточні дані.</p>
        <div class="row-f"><button class="btn" data-act="export">${icon('download')}Експорт JSON</button><button class="btn" data-act="import">${icon('upload')}Імпорт JSON</button><button class="btn danger" data-act="reset">${icon('reset')}Повернути початкові дані</button></div></div>`
      + trashSection() + `<p class="made in-page">${window.MADE}</p>`;
}
/* sections of the original plan that are no longer on the chart */
const missingSeed = () => window.SEED.tasks.filter(t => !locate(t.id));
function seedBanner() {
  const hide = new Set(S.seedHidden || []);
  const miss = missingSeed().filter(t => !hide.has(t.id));
  if (!miss.length) return '';
  return `<div class="seed-ban">${icon('reset')}<span>${miss.length > 1 ? 'Розділів' : 'Розділу'} ${miss.map(t => `«${esc(t.title)}»`).join(', ')} з початкового плану немає на графіку.</span>
    ${miss.map(t => `<button class="btn sm pri" data-act="seedback" data-id="${t.id}">Повернути «${esc(t.title)}»</button>`).join('')}
    <button class="btn sm" data-act="seedhide">Не нагадувати</button></div>`;
}
function restoreSeed(id) {
  const k = window.SEED.tasks.findIndex(t => t.id === id); if (k < 0 || locate(id)) return;
  pushHistory(JSON.stringify(S));
  const t = clone(window.SEED.tasks[k]);
  const clash = new Set(); walk(S.tasks, x => clash.add(x.id));
  const strip = x => { x.children = (x.children || []).filter(c => !clash.has(c.id)).map(strip); return x; };
  strip(t); normTask(t);
  // after the nearest section that stands before it in the original plan
  let at = 0;
  for (let j = k - 1; j >= 0; j--) { const i = S.tasks.findIndex(x => x.id === window.SEED.tasks[j].id); if (i >= 0) { at = i + 1; break; } }
  S.tasks.splice(at, 0, t);
  ui.open.add(t.id); ui.sel = t.id; ui.view = 'gantt';
  save(); saveUi(); render();
  toast(`Повернуто розділ «${t.title}» з початкових даних`, true, 10000);
}
function trashSection() {
  const miss = missingSeed();
  const seedBlock = miss.length ? `<div class="sect" id="seedmiss"><h4>Розділи з початкового плану, яких немає на графіку · ${miss.length}</h4>
    <p class="hint2" style="margin-bottom:12px">Їх видалили раніше. «Повернути» ставить розділ на його місце з усіма підзадачами.</p>
    <table class="tbl"><colgroup><col><col style="width:160px"></colgroup><tbody>${miss.map(t => {
      let n = 0; walk(t.children || [], () => n++);
      return `<tr><td><b>${esc(t.title)}</b>${n ? `<span class="hint2"> · ${n} ${plural(n, 'підзадача', 'підзадачі', 'підзадач')}</span>` : ''}</td>
        <td><button class="btn sm" data-act="seedback" data-id="${t.id}">${icon('reset')}Повернути</button></td></tr>`; }).join('')}</tbody></table></div>` : '';
  return trashList() + seedBlock;
}
function trashList() {
  const fmtAt = iso => { const d = new Date(iso); return isNaN(d) ? '' : fmtDate(isoOf(d)) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const rows = S.trash.map(e => {
    let n = 0; walk([e.task], () => n++);
    return `<tr><td>${esc(fmtAt(e.at))}</td><td><b>${esc(e.task.title)}</b>${n > 1 ? `<span class="hint2"> · і ${n - 1} ${plural(n - 1, 'підзадача', 'підзадачі', 'підзадач')}</span>` : ''}</td>
      <td class="hint2">${e.parentTitle ? esc(e.parentTitle) : 'окремий напрям'}</td>
      <td><button class="btn sm" data-act="restore" data-id="${e.id}">${icon('reset')}Відновити</button></td></tr>`;
  }).join('');
  return `<div class="sect" id="trash"><h4>Видалені задачі${S.trash.length ? ` · ${S.trash.length}` : ''}</h4>
    <p class="hint2" style="margin-bottom:12px">Тут лишаються останні ${TRASH_MAX} видалених задач разом із підзадачами. «Відновити» повертає задачу на її колишнє місце.</p>
    ${S.trash.length ? `<table class="tbl"><colgroup><col style="width:150px"><col><col style="width:260px"><col style="width:140px"></colgroup>
      <thead><tr><th>Коли</th><th>Задача</th><th>Була в</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <div style="margin-top:12px"><button class="btn sm danger" data-act="trashclr">${icon('trash')}Очистити назавжди</button></div>` : '<p class="hint2">Нічого не видаляли.</p>'}</div>`;
}

/* ---------------- drawer: task ---------------- */
function renderDrawer() {
  const slot = $('#drawer-slot'); if (!slot) return;
  const app = $('.app'); if (app) app.classList.toggle('has-drawer', !!ui.drawer);
  if (!ui.drawer) { slot.innerHTML = ''; return; }
  const r = locate(ui.drawer);
  if (!r) { ui.drawer = null; ui.sel = null; slot.innerHTML = ''; if (app) app.classList.remove('has-drawer'); return; }
  const t = r.t, d = dates(t), grp = t.kind === 'group' && t.children.length, p = prog(t);
  const path = r.path.length ? r.path.map(x => `<button data-act="open" data-id="${x.id}"><b>${esc(x.title)}</b></button>`).join(' › ') : 'Напрям верхнього рівня';
  const pick = S.people.map(pp => `<button class="pk${t.people.includes(pp.id) ? ' on' : ''}" data-act="ptog" data-pid="${pp.id}" title="${esc(pp.role || '')}">${ava(pp)}${esc(pp.name)}</button>`).join('');
  const subs = t.children.map(c => { const cd = dates(c); return `<button class="si" data-act="open" data-id="${c.id}"><span class="sd ${c.status}"></span><span class="tx">${esc(c.title)}</span>${avas(c.people, 3)}<span class="pd">${esc(fmtRange(cd))}</span></button>`; }).join('');
  const first = r.i === 0, last = r.i === r.list.length - 1;
  slot.innerHTML = `<aside class="drawer">
    <div class="dh"><p class="path">${path}</p><button class="btn sm icon" data-act="close" title="Закрити (Esc)">${icon('x')}</button></div>
    <div class="db">
      <label class="fx">Назва<input class="title" type="text" data-f="title" value="${esc(t.title)}"></label>
      <label class="fx">Текст на смузі графіка<input type="text" data-f="bar" value="${esc(t.bar || '')}" placeholder="необов’язково"></label>
      <div class="two">
        <label class="fx">Тип<select data-f="kind">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}"${k === t.kind ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="fx">Статус<select data-f="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${k === t.status ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label>
      </div>
      ${grp ? `<p class="hint2">Терміни групи рахуються з підзадач: ${esc(fmtRange(d))}.</p>` : `<div class="two">
        <label class="fx">Початок<input type="date" data-f="start" value="${esc(t.start || '')}"></label>
        <label class="fx">Кінець<input type="date" data-f="end" value="${esc(t.end || '')}"${t.ongoing ? ' disabled' : ''}></label>
      </div>
      <label class="chk"><input type="checkbox" data-f="ongoing"${t.ongoing ? ' checked' : ''}>Постійно, без кінцевого строку</label>`}
      <label class="fx"><span class="fl"><span>Прогрес</span><b id="pv">${p}%</b></span><input type="range" min="0" max="100" step="5" data-f="progress" value="${p}"${t.children.length || t.status === 'done' ? ' disabled' : ''}>
        ${t.children.length ? '<span class="hint2">Рахується як середнє підзадач</span>' : ''}</label>
      <div class="fx">Люди на задачі<div class="pick">${pick}<button class="pk" data-act="addp" data-assign="1" style="padding-left:11px; color:var(--sage)">${icon('plus')}Нова</button></div></div>
      <label class="fx">Нотатки<textarea rows="4" data-f="note" placeholder="Деталі, рішення, посилання">${esc(t.note || '')}</textarea></label>
      <div class="fx"><span class="fl"><span>Підзадачі${t.children.length ? ' · ' + t.children.length : ''}</span></span>
        ${subs ? `<div class="sub-list">${subs}</div>` : ''}
        <div><button class="btn sm" data-act="addsub" data-id="${t.id}">${icon('plus')}Підзадача</button></div></div>
    </div>
    <div class="df">
      <button class="btn sm icon" data-act="up" title="Вище"${first ? ' disabled' : ''}>${icon('up')}</button>
      <button class="btn sm icon" data-act="down" title="Нижче"${last ? ' disabled' : ''}>${icon('down')}</button>
      <button class="btn sm icon" data-act="indent" title="Зробити підзадачею попередньої"${first ? ' disabled' : ''}>${icon('indent')}</button>
      <button class="btn sm icon" data-act="outdent" title="Підняти на рівень вище"${r.parent ? '' : ' disabled'}>${icon('outdent')}</button>
      <span class="sp"></span>
      <button class="btn sm danger" data-act="del">${icon('trash')}Видалити</button>
    </div></aside>`;
}
function openTask(id, focus) {
  ui.drawer = id; ui.sel = id;
  const r = locate(id); if (r) r.path.forEach(x => ui.open.add(x.id));
  saveUi(); renderMain(); renderDrawer();
  if (focus) { const i = $('.drawer input.title'); if (i) { i.focus(); i.select(); } }
}
function addTask(parentId) {
  let list = S.tasks, base = { start: S.project.start + '-01', end: null };
  const parent = parentId ? locate(parentId) : null;
  if (parent) {
    list = parent.t.children;
    const d = dates(parent.t); base = { start: d.start, end: d.end || null };
    ui.open.add(parentId);
  }
  const t = { id: uid('t'), title: parentId ? 'Нова підзадача' : 'Новий напрям', kind: parent ? (parent.t.kind === 'group' ? 'build' : parent.t.kind) : 'build',
    status: 'todo', progress: 0, start: base.start, end: base.end || addMonths(base.start, 1), people: [], children: [] };
  if (!parentId) { t.kind = 'build'; }
  list.push(t); normTask(t); save(); openTask(t.id, true);
}
function addMonths(iso, k) { const d = new Date(iso + 'T00:00:00'); d.setMonth(d.getMonth() + k, 0); return d.toISOString().slice(0, 10); }
const TRASH_MAX = 30;
function delTask(id) {
  if (!locate(id)) return;
  const t0 = locate(id).t;
  let n = 0; walk([t0], () => n++);
  const subs = t0.children.map(c => c.title);
  const msg = n > 1
    ? `Видалити ${t0.children.length && !locate(id).parent ? 'напрям' : 'задачу'} «${t0.title}» разом з усіма ${n - 1} ${plural(n - 1, 'підзадачею', 'підзадачами', 'підзадачами')}?`
    : `Видалити «${t0.title}»?`;
  const detail = subs.length ? 'Буде видалено також: ' + subs.slice(0, 6).join(' · ') + (subs.length > 6 ? ` та ще ${subs.length - 6}` : '') : '';
  confirmBox(msg, n > 1 ? `Видалити всі ${n}` : 'Видалити', () => {
    const r = locate(id); if (!r) return; // look the task up again: the data may have changed meanwhile
    const before = JSON.stringify(S);
    const ids = new Set(); walk([r.t], x => ids.add(x.id));
    const links = S.milestones.filter(m => ids.has(m.taskId)).map(m => [m.id, m.taskId]);
    pushHistory(before);
    r.list.splice(r.i, 1);
    S.milestones.forEach(m => { if (ids.has(m.taskId)) m.taskId = null; });
    S.trash.unshift({ id: uid('d'), at: new Date().toISOString(), parentId: r.parent ? r.parent.id : null, parentTitle: r.parent ? r.parent.title : '', index: r.i, links, task: r.t });
    S.trash.length = Math.min(S.trash.length, TRASH_MAX);
    // close the card: it must not jump to the parent, where the same button would delete the whole section
    ui.drawer = null; ui.sel = r.parent ? r.parent.id : null;
    save(); render();
    toast(`Видалено «${r.t.title}»${n > 1 ? ` і ${n - 1} ${plural(n - 1, 'підзадачу', 'підзадачі', 'підзадач')}` : ''}`, true, 12000);
  }, { detail, safe: n > 1 });
}
/* deleted tasks stay in S.trash (saved and exported with the data) and come back to their old place */
function restoreTrash(did) {
  const k = S.trash.findIndex(x => x.id === did); if (k < 0) return;
  const e = S.trash[k];
  const clash = []; walk([e.task], x => { if (locate(x.id)) clash.push(x.title); });
  if (clash.length) { toast('Ця задача вже є на графіку'); S.trash.splice(k, 1); save(); renderMain(); return; }
  pushHistory(JSON.stringify(S));
  const par = e.parentId ? locate(e.parentId) : null;
  const list = par ? par.t.children : S.tasks;
  list.splice(Math.min(e.index, list.length), 0, e.task);
  (e.links || []).forEach(([mid, tid]) => { const m = S.milestones.find(x => x.id === mid); if (m && !m.taskId) m.taskId = tid; });
  S.trash.splice(k, 1);
  if (par) { ui.open.add(e.parentId); par.path.forEach(x => ui.open.add(x.id)); }
  extendAncestors(e.task.id);
  ui.sel = e.task.id;
  save(); saveUi(); render();
  toast(`Відновлено «${e.task.title}»${e.parentId && !par ? ' (колишнього розділу вже немає — додано окремим напрямом)' : ''}`, true);
}
function move(id, how) {
  const r = locate(id); if (!r) return;
  const { list, i, t, parent } = r;
  const before = JSON.stringify(S);
  if (how === 'up' && i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]];
  else if (how === 'down' && i < list.length - 1) [list[i + 1], list[i]] = [list[i], list[i + 1]];
  else if (how === 'indent' && i > 0) { list.splice(i, 1); list[i - 1].children.push(t); ui.open.add(list[i - 1].id); }
  else if (how === 'outdent' && parent) {
    const pr = locate(parent.id); list.splice(i, 1); pr.list.splice(pr.i + 1, 0, t);
  } else return;
  pushHistory(before); extendAncestors(id);
  save(); saveUi(); renderMain(); renderDrawer();
}

/* ---------------- person modal ---------------- */
function personModal(id, assign) {
  const p = id ? person(id) : { name: '', initials: '', role: '', type: 'staff', color: S.people.length % PAL.length };
  let autoIni = !id;
  const sw = PAL.map((c, i) => `<button type="button" class="${i === (p.color % PAL.length) ? 'on' : ''}" data-c="${i}"><span class="ava md" style="background:${c[0]};color:${c[1]}">${esc(p.initials || 'АБ')}</span></button>`).join('');
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<form class="modal">
    <h4>${id ? 'Змінити' : 'Нова людина або група'}</h4>
    <label class="fx">Ім’я або назва групи<input type="text" name="name" value="${esc(p.name)}" required></label>
    <div class="two"><label class="fx">Ініціали в кружечку<input type="text" name="initials" maxlength="3" value="${esc(p.initials)}"></label>
      <label class="fx">Тип<select name="type">${Object.entries(PTYPE).map(([k, v]) => `<option value="${k}"${k === p.type ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <label class="fx">Роль<input type="text" name="role" value="${esc(p.role || '')}" placeholder="Напр. керівник відділу продажів"></label>
    <label class="fx">Пошта для звітів<input type="email" name="email" value="${esc(p.email || '')}" placeholder="name@company.com"></label>
    <div class="fx">Колір<div class="sw">${sw}</div></div>
    <div class="foot"><button type="button" class="btn" data-x>Скасувати</button><button class="btn pri">${id ? 'Зберегти' : 'Додати'}</button></div></form>`;
  document.body.appendChild(ov);
  const f = ov.querySelector('form'), nm = f.elements.name, ini = f.elements.initials;
  let color = p.color % PAL.length;
  const paintSw = () => ov.querySelectorAll('.sw .ava').forEach(a => { a.textContent = ini.value || 'АБ'; a.classList.toggle('grp', f.elements.type.value === 'group'); });
  nm.addEventListener('input', () => { if (autoIni) { ini.value = initialsOf(nm.value); paintSw(); } });
  ini.addEventListener('input', () => { autoIni = false; paintSw(); });
  f.elements.type.addEventListener('change', paintSw);
  ov.querySelectorAll('.sw button').forEach(b => b.addEventListener('click', () => { color = +b.dataset.c; ov.querySelectorAll('.sw button').forEach(x => x.classList.toggle('on', x === b)); }));
  const close = () => ov.remove();
  ov.querySelector('[data-x]').addEventListener('click', close);
  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  f.addEventListener('submit', e => {
    e.preventDefault();
    const v = { name: nm.value.trim(), initials: (ini.value.trim() || initialsOf(nm.value)).slice(0, 3), role: f.elements.role.value.trim(), email: f.elements.email.value.trim(), type: f.elements.type.value, color };
    if (!v.name) return;
    if (id) Object.assign(p, v);
    else {
      const np = Object.assign({ id: uid('p') }, v); S.people.push(np);
      if (assign && ui.drawer) { const r = locate(ui.drawer); if (r) r.t.people.push(np.id); }
    }
    save(); close(); render(); toast(id ? 'Збережено' : 'Додано: ' + v.name);
  });
  paintSw(); nm.focus();
}
function delPerson(id) {
  const p = person(id); if (!p) return;
  const n = allTasks().filter(t => t.people.includes(id)).length;
  confirmBox(`Видалити «${p.name}»?${n ? ` Людину буде знято з ${n} ${plural(n, 'задачі', 'задач', 'задач')}.` : ''}`, 'Видалити', () => {
    pushHistory(JSON.stringify(S));
    walk(S.tasks, t => { t.people = t.people.filter(x => x !== id); });
    S.people = S.people.filter(x => x.id !== id); ui.who.delete(id);
    save(); render();
  });
}

/* ---------------- dialogs ---------------- */
function confirmBox(msg, yes, fn, opt = {}) {
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="modal"><h4>${esc(msg)}</h4>${opt.detail ? `<p class="cf-detail">${esc(opt.detail)}</p>` : ''}${opt.safe ? '<p class="cf-note">Видалене можна повернути: «Скасувати» у повідомленні знизу, ⌘Z або «Ключові точки й дані» → «Видалені задачі».</p>' : ''}<div class="foot"><button class="btn" data-x>Скасувати</button><button class="btn danger" data-y>${esc(yes)}</button></div></div>`;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('[data-x]').onclick = close;
  ov.querySelector('[data-y]').onclick = () => { close(); fn(); };
  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  ov.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  // for a large deletion the safe button gets the focus, so Enter does not delete
  ov.querySelector(opt.safe ? '[data-x]' : '[data-y]').focus();
}
let toastT;
function toast(msg, canUndo, ms) {
  let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
  el.innerHTML = esc(msg) + (canUndo && hist.length ? '<button data-act="undo">Скасувати</button>' : '');
  clearTimeout(toastT); toastT = setTimeout(() => el.remove(), ms || (canUndo ? 6000 : 2200));
}

/* ---------------- import / export ---------------- */
async function exportJson() {
  const ok = await window.saveFile('gantt-' + todayIso() + '.json', JSON.stringify(S, null, 2), 'application/json');
  toast(ok ? 'Файл збережено' : 'Завантаження недоступне в цьому вікні');
}
$('#importFile').addEventListener('change', e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  file.text().then(txt => {
    const data = JSON.parse(txt);
    if (!data || !Array.isArray(data.tasks) || !Array.isArray(data.people)) throw new Error('у файлі немає задач і людей');
    confirmBox(`Замінити поточні дані вмістом «${file.name}»?`, 'Замінити', () => {
      pushHistory(JSON.stringify(S)); S = data; normalize(); ui.drawer = null; ui.sel = null; ui.who.clear(); save(); render(); toast('Дані імпортовано');
    });
  }).catch(err => toast('Не вдалося імпортувати: ' + err.message));
});

/* ---------------- history (Cmd/Ctrl+Z) ---------------- */
const hist = [];
function pushHistory(snapshot) { hist.push(snapshot); if (hist.length > 50) hist.shift(); }
function undo() {
  const snap = hist.pop();
  if (!snap) { toast('Немає що скасувати'); return; }
  S = JSON.parse(snap); normalize();
  if (ui.drawer && !locate(ui.drawer)) { ui.drawer = null; ui.sel = null; }
  save(); render(); toast('Скасовано');
}

/* ---------------- dates arithmetic ---------------- */
const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const parseIso = s => new Date(s + 'T00:00:00');
const addDays = (iso, k) => { if (!iso) return iso; const d = parseIso(iso); d.setDate(d.getDate() + k); return isoOf(d); };
const daysBetween = (a, b) => Math.round((parseIso(b) - parseIso(a)) / 864e5);
const firstDay = () => S.project.start + '-01';
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
/* shift by whole months keeping the day; the last day of a month stays the last day for ends */
function shiftMonths(iso, k, isEnd) {
  const d = parseIso(iso), day = d.getDate(), last = day === daysIn(d.getFullYear(), d.getMonth());
  const t = new Date(d.getFullYear(), d.getMonth() + k, 1), nd = daysIn(t.getFullYear(), t.getMonth());
  return isoOf(new Date(t.getFullYear(), t.getMonth(), isEnd && last ? nd : Math.min(day, nd)));
}
const lastDay = () => { const b = ym(S.project.end); return isoOf(new Date(b.y, b.m + 1, 0)); };
/* chart position (months from the chart start) → date of that day boundary; sticks to month borders */
function dateAtPos(p, free) {
  const a = ym(S.project.start), m = Math.floor(p);
  const dim = new Date(a.y, a.m + m + 1, 0).getDate();
  let day = Math.round((p - m) * dim);
  if (!free) { if (day <= 2) day = 0; else if (day >= dim - 2) day = dim; }
  return isoOf(new Date(a.y, a.m + m, 1 + day));
}
/* a parent that is not a group of subtasks grows to cover its subtasks */
function extendAncestors(id) {
  const r = locate(id); if (!r) return;
  let child = r.t;
  for (let k = r.path.length - 1; k >= 0; k--) {
    const a = r.path[k];
    if (!(a.kind === 'group' && a.children.length)) {
      const cd = dates(child);
      if (cd.start && a.start && cd.start < a.start) a.start = cd.start;
      if (!a.ongoing && !cd.ongoing && cd.end && a.end && cd.end > a.end) a.end = cd.end;
    }
    child = a;
  }
}

/* ---------------- drag on the chart ---------------- */
let drag = null, dragFrame = 0;
function tip(x, y, html) {
  let el = $('.dtip'); if (!el) { el = document.createElement('div'); el.className = 'dtip'; document.body.appendChild(el); }
  el.innerHTML = html; el.style.left = x + 'px'; el.style.top = y + 'px';
}
const hideTip = () => { const el = $('.dtip'); if (el) el.remove(); };
function dragRange() {
  if (drag.kind === 'ms') return `<b>${esc(drag.m.title)}</b> · ${fmtDate(drag.m.date)}`;
  const d = dates(drag.t);
  const r = d.ongoing ? `з ${fmtDate(d.start)}, постійно` : `${fmtDate(d.start)} – ${fmtDate(d.end)}`;
  let extra = '';
  if (drag.mode === 'move') { const sh = drag.shift || { k: 0 }, k = sh.k; extra = k ? ` · ${k > 0 ? '+' : '−'}${Math.abs(k)} ${sh.byMonths ? 'міс.' : 'дн.'}` : ''; }
  else if (!d.ongoing) { const k = daysBetween(d.start, d.end) + 1; extra = ` · ${k} дн.`; }
  return `<b>${esc(drag.t.title)}</b><br>${r}${extra}`;
}
function applyDrag(dm, free) {
  const n = drag.n, cl = v => Math.max(0, Math.min(n, v));
  if (drag.kind === 'ms') { drag.m.date = dateAtPos(cl(pos(drag.date0) + dm), free); return; }
  // back to the state at pointerdown, then apply the shift
  drag.snap.forEach((v, id) => { v.t.start = v.start; v.t.end = v.end; });
  drag.anc.forEach(v => { v.t.start = v.start; v.t.end = v.end; });
  drag.ms0.forEach((date, id) => { const m = S.milestones.find(x => x.id === id); if (m) m.date = date; });
  const t = drag.t, d0 = drag.d0;
  if (drag.mode === 'move') {
    // near the same day of another month → whole months (1st → 1st, month end → month end), else exact days
    const cand = dateAtPos(cl(pos(d0.start) + dm), true);
    let byMonths = false, k;
    if (!free) {
      const c = parseIso(cand), s0 = parseIso(d0.start);
      const mm = (c.getFullYear() - s0.getFullYear()) * 12 + c.getMonth() - s0.getMonth();
      let best = null;
      [mm - 1, mm, mm + 1].forEach(km => { const dd = Math.abs(daysBetween(cand, shiftMonths(d0.start, km))); if (!best || dd < best.dd) best = { km, dd }; });
      if (best.dd <= 4) { byMonths = true; k = best.km; }
    }
    if (byMonths) {
      while (shiftMonths(d0.start, k) < firstDay()) k++;
      if (!d0.ongoing && d0.end) while (k > -240 && shiftMonths(d0.end, k, true) > lastDay()) k--;
    } else {
      k = Math.max(daysBetween(d0.start, cand), daysBetween(d0.start, firstDay()));
      if (!d0.ongoing && d0.end) k = Math.min(k, daysBetween(d0.end, lastDay()));
    }
    const sh = (iso, isEnd) => byMonths ? shiftMonths(iso, k, isEnd) : addDays(iso, k);
    drag.shift = { byMonths, k };
    drag.snap.forEach(v => { if (v.start) v.t.start = sh(v.start); if (v.end) v.t.end = sh(v.end, true); });
    drag.ms0.forEach((date, id) => { const m = S.milestones.find(x => x.id === id); if (m) m.date = sh(date); });
  } else if (drag.mode === 'start') {
    let st = dateAtPos(cl(pos(t.start) + dm), free);
    if (t.end && !t.ongoing && st > t.end) st = t.end;
    t.start = st;
  } else if (drag.mode === 'end') {
    let en = addDays(dateAtPos(cl(pos(t.end, true) + dm), free), -1);
    if (en < t.start) en = t.start;
    t.end = en;
  }
  extendAncestors(t.id);
}
function paintDrag() {
  dragFrame = 0;
  renderMain(); renderDrawer();
}
document.addEventListener('pointerdown', e => {
  if (e.button !== 0 || drag) return;
  const el = e.target.closest('[data-drag]'); if (!el) return;
  const tr = el.closest('.g-tr'); if (!tr) return;
  e.preventDefault();
  const n = nMonths(), id = el.dataset.id;
  const st = { kind: el.dataset.drag, id, n, x0: e.clientX, mw: tr.getBoundingClientRect().width / n, moved: false, before: JSON.stringify(S) };
  if (st.kind === 'ms') {
    st.mode = 'ms'; st.m = S.milestones.find(x => x.id === id); if (!st.m) return;
    st.date0 = st.m.date;
  } else {
    const r = locate(id); if (!r) return;
    st.t = r.t; st.d0 = dates(r.t);
    st.mode = (e.target.closest('.hd') || {}).dataset?.h || 'move';
    st.snap = new Map(); walk([r.t], x => st.snap.set(x.id, { t: x, start: x.start, end: x.end }));
    if (st.mode !== 'move') { st.snap = new Map([[r.t.id, { t: r.t, start: r.t.start, end: r.t.end }]]); }
    st.anc = r.path.map(a => ({ t: a, start: a.start, end: a.end }));
    st.ms0 = new Map(st.mode === 'move' ? S.milestones.filter(m => m.taskId && st.snap.has(m.taskId)).map(m => [m.id, m.date]) : []);
  }
  drag = st;
  document.body.classList.add('dragging', 'drag-' + st.mode);
});
document.addEventListener('pointermove', e => {
  if (!drag) return;
  const dx = e.clientX - drag.x0;
  if (!drag.moved && Math.abs(dx) < 4) return;
  drag.moved = true;
  applyDrag(dx / drag.mw, e.altKey);
  tip(e.clientX, e.clientY, dragRange());
  if (!dragFrame) dragFrame = requestAnimationFrame(paintDrag);
});
function endDrag() {
  const d = drag; drag = null;
  document.body.classList.remove('dragging', 'drag-move', 'drag-start', 'drag-end', 'drag-ms');
  hideTip(); if (dragFrame) { cancelAnimationFrame(dragFrame); dragFrame = 0; }
  return d;
}
document.addEventListener('pointerup', () => {
  if (!drag) return;
  const d = endDrag();
  if (!d.moved) { if (d.kind === 'bar') openTask(d.id); return; }
  if (JSON.stringify(S) === d.before) { renderMain(); renderDrawer(); return; }
  pushHistory(d.before); save(); renderMain(); renderDrawer();
  if (d.kind === 'ms') toast(`«${d.m.title}» — ${fmtDate(d.m.date)}`, true);
  else { const r = dates(d.t); toast(`«${d.t.title}»: ${r.ongoing ? 'з ' + fmtDate(r.start) + ', постійно' : fmtDate(r.start) + ' – ' + fmtDate(r.end)}`, true); }
});
function cancelDrag() {
  const d = endDrag();
  S = JSON.parse(d.before); normalize(); renderMain(); renderDrawer();
}
document.addEventListener('pointercancel', () => { if (drag) cancelDrag(); });

/* ---------------- report ---------------- */
const reportApi = {
  state: () => S, today: todayIso, firstDay, person, people: () => S.people, allTasks, dates, prog,
  path: id => { const r = locate(id); return r ? r.path.map(x => x.title) : []; },
  statusName: k => (STATUS[k] || STATUS.todo)[0],
  colors: p => PAL[(p.color || 0) % PAL.length],
  ava: p => ava(p), icon, toast: m => toast(m),
  uiReport: () => ui.report, saveReport: r => { ui.report = r; saveUi(); }
};
window.__reportApi = reportApi; /* for checks from the browser console */

/* ---------------- events ---------------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  const act = el.dataset.act, id = el.dataset.id, pid = el.dataset.pid;
  switch (act) {
    case 'nav': ui.view = el.dataset.v; saveUi(); render(); break;
    case 'toggle': if (!filtering()) { ui.open.has(id) ? ui.open.delete(id) : ui.open.add(id); saveUi(); renderMain(); } break;
    case 'open': openTask(id); break;
    case 'close': ui.drawer = null; ui.sel = null; renderMain(); renderDrawer(); break;
    case 'addtop': addTask(null); break;
    case 'addsub': addTask(id); break;
    case 'expand': walk(S.tasks, t => { if (t.children.length) ui.open.add(t.id); }); saveUi(); renderMain(); break;
    case 'collapse': ui.open.clear(); saveUi(); renderMain(); break;
    case 'who': ui.who.has(pid) ? ui.who.delete(pid) : ui.who.add(pid); renderMain(); break;
    case 'whoclr': ui.who.clear(); renderMain(); break;
    case 'ptog': { const r = locate(ui.drawer); if (!r) break; const a = r.t.people; const k = a.indexOf(pid); k >= 0 ? a.splice(k, 1) : a.push(pid); save(); renderMain(); renderDrawer(); break; }
    case 'del': delTask(ui.drawer); break;
    case 'up': case 'down': case 'indent': case 'outdent': move(ui.drawer, act); break;
    case 'addp': personModal(null, el.dataset.assign === '1'); break;
    case 'editp': personModal(pid); break;
    case 'delp': delPerson(pid); break;
    case 'showp': ui.who = new Set([pid]); ui.view = 'gantt'; saveUi(); render(); break;
    case 'addm': S.milestones.push({ id: uid('m'), title: 'Нова ключова точка', date: S.project.start + '-01', taskId: null }); save(); renderMain(); break;
    case 'delm': S.milestones = S.milestones.filter(m => m.id !== id); save(); renderMain(); break;
    case 'undo': undo(); break;
    case 'restore': restoreTrash(id); break;
    case 'seedback': restoreSeed(id); break;
    case 'seedhide': S.seedHidden = [...new Set([...(S.seedHidden || []), ...missingSeed().map(t => t.id)])]; save(); renderMain(); toast('Повернути можна в «Ключові точки й дані»'); break;
    case 'trashclr': confirmBox(`Остаточно видалити ${S.trash.length} ${plural(S.trash.length, 'задачу', 'задачі', 'задач')} з кошика? Повернути їх уже не вийде.`, 'Очистити', () => { pushHistory(JSON.stringify(S)); S.trash = []; save(); renderMain(); toast('Кошик очищено', true); }, { safe: true }); break;
    case 'report': window.Report.open(reportApi, pid); break;
    case 'export': exportJson(); break;
    case 'import': $('#importFile').click(); break;
    case 'reset': confirmBox('Повернути демонстраційні дані? Усі зміни буде втрачено.', 'Повернути', () => {
      pushHistory(JSON.stringify(S)); S = clone(window.SEED); normalize(); ui.drawer = null; ui.sel = null; ui.who.clear(); ui.open.clear(); save(); render(); toast('Початкові дані відновлено');
    }); break;
  }
});

function onField(e, final) {
  const el = e.target;
  if (el.id === 'q') { ui.q = el.value; renderMain(); const q = $('#q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); return; }
  if (el.dataset.p) { // project settings
    const k = el.dataset.p, v = el.value.trim();
    if (!v) return;
    if (k !== 'name' && !final) return;
    S.project[k] = v;
    if (S.project.start > S.project.end) S.project.end = S.project.start;
    save(); if (k === 'name') { const c = $('.crumbs .pn'); if (c) c.textContent = v; } else renderMain();
    return;
  }
  if (el.dataset.m) {
    const m = S.milestones.find(x => x.id === el.dataset.id); if (!m) return;
    if (el.dataset.m === 'title' && !keepTitle(el, m, final)) return;
    m[el.dataset.m] = el.value || (el.dataset.m === 'taskId' ? null : m[el.dataset.m]);
    if (el.dataset.m === 'title' && !final) { save(); return; }
    save(); if (final) renderMain();
    return;
  }
  const f = el.dataset.f; if (!f || !ui.drawer) return;
  const r = locate(ui.drawer); if (!r) return;
  const t = r.t;
  if (f === 'ongoing') { t.ongoing = el.checked; if (!t.ongoing && !t.end) t.end = addMonths(t.start || S.project.start + '-01', 2); extendAncestors(t.id); }
  else if (f === 'progress') { t.progress = +el.value; const pv = $('#pv'); if (pv) pv.textContent = el.value + '%'; if (t.progress === 100 && final) t.status = 'done'; else if (t.progress > 0 && t.status === 'todo' && final) t.status = 'progress'; }
  else if (f === 'status') { t.status = el.value; if (t.status === 'done') t.progress = 100; }
  else if (f === 'start' || f === 'end') {
    if (!el.value) return;
    t[f] = el.value;
    if (t.end && t.start && t.end < t.start) { if (f === 'start') t.end = t.start; else t.start = t.end; }
    extendAncestors(t.id);
  }
  else if (f === 'title') { if (!keepTitle(el, t, final)) return; t.title = final ? el.value.trim() : el.value; }
  else t[f] = el.value;
  save(); renderMain();
  if (final && ['kind', 'status', 'ongoing', 'start', 'end', 'progress'].includes(f)) renderDrawer();
}
/* a task or key point never goes without a title: an empty field keeps the last one */
function keepTitle(el, o, final) {
  const ok = !!el.value.trim();
  el.classList.toggle('invalid', !ok);
  if (!ok && final) { el.value = o.title; el.classList.remove('invalid'); toast('Назва не може бути порожньою'); }
  return ok;
}
document.addEventListener('input', e => { if (e.target.type !== 'date' && e.target.type !== 'month' && e.target.tagName !== 'SELECT' && e.target.type !== 'checkbox') onField(e, false); });
document.addEventListener('change', e => { if (e.target.id !== 'importFile') onField(e, true); });
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && (e.key === 'z' || e.key === 'я' || e.code === 'KeyZ')) {
    const tg = e.target; if (tg.matches && tg.matches('input, textarea, select')) return;
    e.preventDefault(); undo(); return;
  }
  if (e.key === 'Escape' && drag) { cancelDrag(); return; }
  if (e.key !== 'Escape') return;
  const ov = $('.ov'); if (ov) { ov.remove(); return; }
  if (ui.drawer) { ui.drawer = null; ui.sel = null; renderMain(); renderDrawer(); }
});

/* ---------------- voice commands: the only way js/voice.js changes the data ---------------- */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const okDate = v => typeof v === 'string' && ISO.test(v) && !isNaN(parseIso(v)) && isoOf(parseIso(v)) === v;
window.GanttApi = {
  /* what the command parser may know: no notes, no other fields */
  context() {
    const tasks = [];
    walk(S.tasks, (t, depth, parent) => { const d = dates(t); tasks.push({ id: t.id, title: t.title, parent: parent ? parent.id : null, start: d.start, end: d.ongoing ? null : d.end, status: t.status }); });
    return { today: todayIso(), from: firstDay(), to: S.project.end, people: S.people.map(p => ({ id: p.id, name: p.name, role: p.role })), tasks };
  },
  /* raw actions → checked ones with a description; anything that does not fit the data is dropped with a reason */
  check(raw) {
    const good = [], bad = [];
    const names = ids => ids.map(i => person(i).name).join(', ');
    for (const a of Array.isArray(raw) ? raw.slice(0, 20) : []) {
      if (!a || typeof a !== 'object') continue;
      const r = a.id ? locate(String(a.id)) : null, title = typeof a.title === 'string' ? a.title.trim().slice(0, 200) : '';
      const ppl = Array.isArray(a.people) ? [...new Set(a.people.map(String))].filter(person) : null;
      const st = STATUS[a.status] ? a.status : null, pr = Number.isFinite(a.progress) ? Math.max(0, Math.min(100, Math.round(a.progress))) : null;
      let start = okDate(a.start) ? a.start : null, end = okDate(a.end) ? a.end : null;
      const lines = [];
      if (a.op === 'add') {
        if (!title) { bad.push('Нова задача без назви'); continue; }
        const par = a.parent ? locate(String(a.parent)) : null, key = typeof a.key === 'string' ? a.key : null;
        const parKey = !par && a.parent && good.some(g => g.op === 'add' && g.key === String(a.parent)) ? String(a.parent) : null;
        const guess = !start || !end;
        if (!start) { const t = todayIso(), f = par ? dates(par.t).start || firstDay() : firstDay(); start = end ? (end < (t > f ? t : f) ? end : (t > f ? t : f)) : (t > f ? t : f); }
        if (!end) end = addDays(start, 13);
        if (end < start) end = start;
        lines.push(['Де', par ? par.t.title : parKey ? good.find(g => g.key === parKey).title : 'новий напрям'], ['Термін', fmtDate(start) + ' – ' + fmtDate(end) + (guess ? ' · уточніть' : '')], ['Люди', ppl && ppl.length ? names(ppl) : 'не вказано']);
        if (st && st !== 'todo') lines.push(['Статус', STATUS[st][0]]);
        if (typeof a.note === 'string' && a.note.trim()) lines.push(['Нотатка', a.note.trim().slice(0, 500)]);
        good.push({ op: 'add', key, parent: par ? par.t.id : parKey, title, start, end, people: ppl || [], status: st || 'todo', progress: pr || 0, note: typeof a.note === 'string' ? a.note.trim().slice(0, 500) : '', head: par || parKey ? 'Нова підзадача' : 'Новий напрям', lines });
      } else if (a.op === 'update') {
        if (!r) { bad.push('Не знайшов задачу для зміни'); continue; }
        const t = r.t, set = {}, grp = t.kind === 'group' && t.children.length;
        if (title && title !== t.title) { set.title = title; lines.push(['Назва', title]); }
        if (!grp && (start || end)) {
          const s2 = start || t.start, e2 = end || (t.ongoing ? null : t.end);
          set.start = s2; if (e2) { set.end = e2 < s2 ? s2 : e2; if (end) set.ongoing = false; }
          lines.push(['Термін', fmtDate(set.start) + ' – ' + (set.end ? fmtDate(set.end) : 'постійно')]);
        } else if (grp && (start || end)) bad.push(`Терміни «${t.title}» рахуються з підзадач`);
        if (ppl) { set.people = ppl; lines.push(['Люди', ppl.length ? names(ppl) : 'нікого']); }
        if (st) { set.status = st; lines.push(['Статус', STATUS[st][0]]); }
        if (pr !== null && !t.children.length) { set.progress = pr; lines.push(['Прогрес', pr + '%']); }
        if (typeof a.note === 'string' && a.note.trim()) { set.note = [t.note, a.note.trim().slice(0, 500)].filter(Boolean).join('\n'); lines.push(['Нотатка', a.note.trim().slice(0, 500)]); }
        if (!lines.length) continue;
        good.push({ op: 'update', id: t.id, title: t.title, set, head: 'Зміна', lines });
      } else if (a.op === 'shift') {
        const k = Math.round(Number(a.days));
        if (!r || !k || Math.abs(k) > 730) { bad.push('Не зрозумів, що або на скільки перенести'); continue; }
        const d = dates(r.t);
        good.push({ op: 'shift', id: r.t.id, title: r.t.title, days: k, head: 'Перенесення', lines: [['Було', fmtDate(d.start) + (d.end && !d.ongoing ? ' – ' + fmtDate(d.end) : '')], ['Стане', fmtDate(addDays(d.start, k)) + (d.end && !d.ongoing ? ' – ' + fmtDate(addDays(d.end, k)) : '')], ...(r.t.children.length ? [['Разом із', 'усіма підзадачами']] : [])] });
      } else if (a.op === 'delete') {
        if (!r) { bad.push('Не знайшов задачу для видалення'); continue; }
        let n = -1; walk([r.t], () => n++);
        good.push({ op: 'delete', id: r.t.id, title: r.t.title, head: 'Видалення', danger: true, lines: n ? [['Разом із', n + ' ' + plural(n, 'підзадачею', 'підзадачами', 'підзадачами')]] : [] });
      } else if (a.op === 'milestone') {
        const date = okDate(a.date) ? a.date : null;
        if (!title || !date) { bad.push('Для ключової точки потрібні назва й дата'); continue; }
        good.push({ op: 'milestone', title, date, head: 'Ключова точка', lines: [['Дата', fmtDate(date)]] });
      }
    }
    return { good, bad };
  },
  apply(list) {
    pushHistory(JSON.stringify(S));
    const made = {}; let last = null;
    for (const a of list) {
      if (a.op === 'milestone') { S.milestones.push({ id: uid('m'), title: a.title, date: a.date, taskId: null }); continue; }
      if (a.op === 'add') {
        const par = a.parent ? locate(made[a.parent] || a.parent) : null;
        const t = { id: uid('t'), title: a.title, kind: 'build', status: a.status, progress: a.status === 'done' ? 100 : a.progress, start: a.start, end: a.end, people: a.people.slice(), note: a.note, children: [] };
        (par ? par.t.children : S.tasks).push(t); normTask(t); extendAncestors(t.id);
        if (a.key) made[a.key] = t.id; last = t.id; continue;
      }
      const r = locate(a.id); if (!r) continue;
      if (a.op === 'update') { Object.assign(r.t, a.set); if (r.t.status === 'done') r.t.progress = 100; extendAncestors(r.t.id); last = r.t.id; }
      else if (a.op === 'shift') { walk([r.t], x => { x.start = addDays(x.start, a.days); x.end = addDays(x.end, a.days); }); extendAncestors(r.t.id); last = r.t.id; }
      else if (a.op === 'delete') {
        const ids = new Set(); walk([r.t], x => ids.add(x.id));
        const links = S.milestones.filter(m => ids.has(m.taskId)).map(m => [m.id, m.taskId]);
        r.list.splice(r.i, 1); S.milestones.forEach(m => { if (ids.has(m.taskId)) m.taskId = null; });
        S.trash.unshift({ id: uid('d'), at: new Date().toISOString(), parentId: r.parent ? r.parent.id : null, parentTitle: r.parent ? r.parent.title : '', index: r.i, links, task: r.t });
        S.trash.length = Math.min(S.trash.length, TRASH_MAX);
        if (ui.drawer && ids.has(ui.drawer)) ui.drawer = null;
      }
    }
    const r = last && locate(last);
    if (r) { r.path.forEach(x => ui.open.add(x.id)); ui.sel = last; }
    if (list.some(a => a.op !== 'milestone') && ui.view !== 'gantt' && ui.view !== 'list') ui.view = 'gantt';
    save(); saveUi(); render();
    const row = r && document.querySelector('.g-row.sel, .tbl tr.sel'); if (row) { const c = $('#content'), x = c.scrollLeft; row.scrollIntoView({ block: 'center' }); c.scrollLeft = x; }
    toast(list.length === 1 ? `Готово: «${list[0].title}»` : `Готово: змін ${list.length}`, true, 12000);
  },
  icon, esc
};

load();
render();
})();
