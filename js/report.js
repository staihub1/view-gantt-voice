/* Звіт за задачами: хто, за який період, що прострочено, що завершується, що починається, що триває.
 * Звіт — HTML з інлайн-стилями: однаково виглядає у вікні, у файлі, у друці та в листі. */
(() => {
'use strict';

const SECT = [
  { k: 'overdue', t: 'Прострочено', fg: '#AD5447', bg: '#FBEAE7', hint: 'строк минув, задача не позначена виконаною' },
  { k: 'due', t: 'Строк завершення в цей період', fg: '#94742E', bg: '#FFF3DE' },
  { k: 'start', t: 'Починаються', fg: '#4A7049', bg: '#EAF1E6' },
  { k: 'active', t: 'Тривають', fg: '#4A5A47', bg: '#EEF2EB' },
  { k: 'ongoing', t: 'Постійні', fg: '#5F6661', bg: '#F0F3F0' }
];
const KINDS = [['week', 'Тиждень'], ['2weeks', '2 тижні'], ['month', 'Місяць'], ['quarter', 'Квартал']];
const FONT = "-apple-system, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif";

/* ---------- dates ---------- */
const parseIso = s => new Date(s + 'T00:00:00');
const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const addDays = (iso, k) => { const d = parseIso(iso); d.setDate(d.getDate() + k); return isoOf(d); };
const fmt = iso => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };
const mondayOf = iso => { const d = parseIso(iso); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return isoOf(d); };
function range(kind, anchor) {
  const a = parseIso(anchor);
  if (kind === 'week') { const f = mondayOf(anchor); return [f, addDays(f, 6)]; }
  if (kind === '2weeks') { const f = mondayOf(anchor); return [f, addDays(f, 13)]; }
  if (kind === 'month') return [isoOf(new Date(a.getFullYear(), a.getMonth(), 1)), isoOf(new Date(a.getFullYear(), a.getMonth() + 1, 0))];
  const q = Math.floor(a.getMonth() / 3) * 3;
  return [isoOf(new Date(a.getFullYear(), q, 1)), isoOf(new Date(a.getFullYear(), q + 3, 0))];
}
function shift(st, dir) {
  if (st.kind === 'week') return range('week', addDays(st.from, 7 * dir));
  if (st.kind === '2weeks') return range('2weeks', addDays(st.from, 14 * dir));
  if (st.kind === 'month' || st.kind === 'quarter') {
    const a = parseIso(st.from); a.setDate(1); a.setMonth(a.getMonth() + (st.kind === 'month' ? 1 : 3) * dir);
    return range(st.kind, isoOf(a));
  }
  const len = Math.round((parseIso(st.to) - parseIso(st.from)) / 864e5) + 1;
  return [addDays(st.from, len * dir), addDays(st.to, len * dir)];
}

/* ---------- data ---------- */
function collect(api, st) {
  const S = api.state(), F = st.from, T = st.to, today = api.today();
  const ids = st.who === 'all' ? S.people.map(p => p.id) : st.who.filter(id => api.person(id));
  const people = ids.map(api.person);
  const tasks = api.allTasks();
  const rows = people.map(p => {
    const sec = { overdue: [], due: [], start: [], active: [], ongoing: [] };
    tasks.filter(t => t.people.includes(p.id)).forEach(t => {
      const d = api.dates(t); if (!d.start) return;
      const done = t.status === 'done';
      if (done && !st.done) return;
      const end = d.ongoing ? null : d.end;
      let k = null;
      if (end && end < F) { if (!done && end < today) k = 'overdue'; }
      else if (d.start > T) k = null;
      else if (d.ongoing) k = st.ongoing ? 'ongoing' : null;
      else if (end && end <= T) k = 'due';
      else if (d.start >= F) k = 'start';
      else k = 'active';
      if (k) sec[k].push({ t, d });
    });
    Object.values(sec).forEach(list => list.sort((a, b) => String(a.d.end || '9').localeCompare(String(b.d.end || '9')) || String(a.d.start).localeCompare(String(b.d.start))));
    const n = Object.values(sec).reduce((s, l) => s + l.length, 0);
    return { p, sec, n };
  });
  const ms = S.milestones.filter(m => m.date && m.date >= F && m.date <= T).sort((a, b) => a.date.localeCompare(b.date));
  return { S, F, T, rows, ms, today };
}

/* ---------- html (inline styles, email-safe) ---------- */
const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function taskMeta(api, x) {
  const { t, d } = x, path = api.path(t.id);
  const when = d.ongoing ? `з ${fmt(d.start)}, постійно` : `${fmt(d.start)} – ${fmt(d.end)}`;
  const bits = [path.length ? path.join(' › ') : 'напрям', when, api.statusName(t.status)];
  const pr = api.prog(t); if (pr > 0) bits.push(pr + '%');
  return bits.join(' · ');
}
function reportHtml(api, st) {
  const R = collect(api, st);
  const ava = p => { const [bg, fg] = api.colors(p); return `<div style="width:36px;height:36px;border-radius:${p.type === 'group' ? '10px' : '50%'};background:${bg};color:${fg};font-size:13px;font-weight:700;text-align:center;line-height:36px;">${E(p.initials || '?')}</div>`; };
  let h = `<div style="font-family:${FONT};color:#3A3F3C;max-width:780px;">
  <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#698778;font-weight:700;">Greenville</div>
  <div style="font-size:25px;font-weight:600;color:#2B2E2C;margin:6px 0 4px;">Звіт за задачами</div>
  <div style="font-size:14px;color:#7E8481;line-height:1.5;">Період: <b style="color:#2B2E2C;">${fmt(R.F)} – ${fmt(R.T)}</b> · ${E(R.S.project.name)} · сформовано ${fmt(R.today)}</div>`;
  if (R.ms.length) {
    h += `<div style="margin-top:18px;padding:12px 14px;border-radius:12px;background:#F4F8F1;border:1px solid #D3DFCC;">
      <div style="font-size:13px;font-weight:700;color:#3C5A3C;margin-bottom:4px;">Ключові точки періоду</div>
      ${R.ms.map(m => `<div style="font-size:14px;color:#2B2E2C;margin-top:3px;">● ${fmt(m.date)} — ${E(m.title)}</div>`).join('')}</div>`;
  }
  const withTasks = R.rows.filter(r => r.n), empty = R.rows.filter(r => !r.n);
  if (withTasks.length > 1) {
    const th = s => `<th style="text-align:left;font-weight:400;color:#7E8481;font-size:12.5px;padding:7px 10px;background:#F6F6F4;">${s}</th>`;
    const td = (v, c) => `<td style="padding:7px 10px;border-bottom:1px solid #EDF0ED;font-size:13.5px;${c && v ? 'color:' + c + ';font-weight:600;' : 'color:#3A3F3C;'}">${v || '—'}</td>`;
    h += `<table style="border-collapse:collapse;width:100%;margin-top:20px;"><tr>${th('Хто')}${th('Прострочено')}${th('Завершуються')}${th('Починаються')}${th('Тривають')}${st.ongoing ? th('Постійні') : ''}</tr>
      ${withTasks.map(r => `<tr><td style="padding:7px 10px;border-bottom:1px solid #EDF0ED;font-size:13.5px;color:#2B2E2C;font-weight:500;">${E(r.p.name)}</td>${td(r.sec.overdue.length, '#AD5447')}${td(r.sec.due.length, '#94742E')}${td(r.sec.start.length)}${td(r.sec.active.length)}${st.ongoing ? td(r.sec.ongoing.length) : ''}</tr>`).join('')}</table>`;
  }
  withTasks.forEach(r => {
    h += `<div style="margin-top:26px;padding-top:18px;border-top:1px solid #E3E7E1;">
      <table role="presentation" style="border-collapse:collapse;"><tr><td style="padding:0 12px 0 0;vertical-align:middle;">${ava(r.p)}</td>
      <td style="vertical-align:middle;"><div style="font-size:17px;font-weight:600;color:#2B2E2C;">${E(r.p.name)}</div>${r.p.role ? `<div style="font-size:13px;color:#7E8481;margin-top:1px;">${E(r.p.role)}</div>` : ''}</td></tr></table>`;
    SECT.forEach(s => {
      const list = r.sec[s.k]; if (!list.length) return;
      h += `<div style="margin-top:14px;"><span style="display:inline-block;padding:3px 10px;border-radius:11px;background:${s.bg};color:${s.fg};font-size:12.5px;font-weight:600;">${s.t} · ${list.length}</span>${s.hint ? `<span style="font-size:12px;color:#9AA09B;margin-left:8px;">${s.hint}</span>` : ''}</div>`;
      list.forEach(x => {
        const others = x.t.people.filter(id => id !== r.p.id).map(api.person).filter(Boolean).map(p => p.name);
        h += `<div style="margin:8px 0 0;padding:3px 0 3px 12px;border-left:3px solid ${s.fg};">
          <div style="font-size:14.5px;font-weight:600;color:#2B2E2C;line-height:1.35;">${E(x.t.title)}</div>
          <div style="font-size:12.5px;color:#7E8481;margin-top:2px;line-height:1.4;">${E(taskMeta(api, x))}</div>
          ${others.length ? `<div style="font-size:12.5px;color:#3A3F3C;margin-top:2px;">Разом з: ${E(others.join(', '))}</div>` : ''}
          ${st.notes && x.t.note ? `<div style="font-size:12.5px;color:#3A3F3C;margin-top:4px;line-height:1.45;white-space:pre-wrap;">${E(x.t.note)}</div>` : ''}</div>`;
      });
    });
    h += '</div>';
  });
  if (!withTasks.length) h += `<div style="margin-top:26px;padding:18px;border-radius:12px;background:#F6F6F4;font-size:14px;color:#7E8481;">У цей період задач немає${st.who === 'all' ? '' : ' для вибраних людей'}.</div>`;
  else if (empty.length) h += `<div style="margin-top:24px;font-size:13px;color:#9AA09B;">Без задач у цей період: ${E(empty.map(r => r.p.name).join(', '))}.</div>`;
  h += '</div>';
  return { html: h, R };
}
function reportText(api, st) {
  const R = collect(api, st);
  const L = [`Звіт за задачами: ${fmt(R.F)} – ${fmt(R.T)}`, R.S.project.name, ''];
  if (R.ms.length) { L.push('Ключові точки періоду:'); R.ms.forEach(m => L.push(`  ● ${fmt(m.date)} — ${m.title}`)); L.push(''); }
  const withTasks = R.rows.filter(r => r.n);
  withTasks.forEach(r => {
    L.push(r.p.name.toUpperCase() + (r.p.role ? ' — ' + r.p.role : ''));
    SECT.forEach(s => {
      const list = r.sec[s.k]; if (!list.length) return;
      L.push(`${s.t}:`);
      list.forEach(x => L.push(`  • ${x.t.title} (${taskMeta(api, x)})`));
    });
    L.push('');
  });
  if (!withTasks.length) L.push('У цей період задач немає.');
  return L.join('\n');
}
const fileDoc = (title, html) => `<!DOCTYPE html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${E(title)}</title><style>body{margin:36px;background:#FFFFFF;}@media print{body{margin:0;}@page{margin:16mm;}}</style></head><body>${html}</body></html>`;

/* ---------- actions ---------- */
async function copyRich(html, text) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    return true;
  } catch (e) {
    const div = document.createElement('div');
    div.innerHTML = html; div.style.cssText = 'position:fixed;left:-10000px;top:0;background:#fff;';
    document.body.appendChild(div);
    const r = document.createRange(); r.selectNodeContents(div);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    let ok = false; try { ok = document.execCommand('copy'); } catch (er) { ok = false; }
    sel.removeAllRanges(); div.remove();
    return ok;
  }
}
async function saveFile(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}
window.saveFile = saveFile;
const download = (name, doc) => saveFile(name, doc, 'text/html');
function printDoc(doc) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(f);
  f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
  f.srcdoc = doc;
}

/* mailto: recipients with an address, the report as text (long ones go through the clipboard) */
function mailUrl(api, st, subject) {
  const ps = (st.who === 'all' ? api.people() : st.who.map(api.person)).filter(Boolean);
  const to = ps.map(p => p.email).filter(Boolean).map(encodeURIComponent).join(',').replace(/%40/g, '@');
  const text = reportText(api, st);
  const body = text.length <= 1800 ? text : `Звіт за ${fmt(st.from)} – ${fmt(st.to)} скопійовано в буфер обміну — вставте його сюди (⌘V або Ctrl+V).`;
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/* ---------- modal ---------- */
function open(api, pid) {
  const saved = api.uiReport() || {};
  const anchor = api.today() < api.firstDay() ? api.firstDay() : api.today();
  const st = {
    who: pid ? [pid] : (saved.who === 'all' || !Array.isArray(saved.who) || !saved.who.length ? 'all' : saved.who.filter(id => api.person(id))),
    kind: saved.kind || 'week', ongoing: saved.ongoing !== false, done: !!saved.done, notes: saved.notes !== false
  };
  if (Array.isArray(st.who) && !st.who.length) st.who = 'all';
  if (st.kind === 'custom') st.kind = 'week';
  [st.from, st.to] = range(st.kind, anchor);

  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<div class="modal rep-modal" role="dialog" aria-label="Звіт за задачами">
    <div class="rp-side">
      <div class="rp-h"><h4>Звіт за задачами</h4><button class="btn sm icon" data-r="close" title="Закрити (Esc)">${api.icon('x')}</button></div>
      <div class="fx"><span class="fl"><span>Для кого</span><button class="lnk" data-r="all"></button></span><div class="pick rp-who"></div></div>
      <div class="fx">Період<div class="seg">${KINDS.map(([k, v]) => `<button data-r="kind" data-k="${k}">${v}</button>`).join('')}</div>
        <div class="rp-dates"><button class="btn sm icon" data-r="prev" title="Попередній період">${api.icon('chevl')}</button>
          <input type="date" data-r="from"><span>–</span><input type="date" data-r="to">
          <button class="btn sm icon" data-r="next" title="Наступний період">${api.icon('chev')}</button></div></div>
      <div class="fx">Що включити
        <label class="chk"><input type="checkbox" data-r="ongoing">Постійні задачі</label>
        <label class="chk"><input type="checkbox" data-r="done">Виконані задачі</label>
        <label class="chk"><input type="checkbox" data-r="notes">Нотатки до задач</label></div>
      <div class="rp-acts">
        <button class="btn pri" data-r="dl">${api.icon('download')}Згенерувати і завантажити</button>
        <button class="btn" data-r="mail">${api.icon('mail')}Надіслати поштою</button>
        <div class="two"><button class="btn" data-r="print">${api.icon('print')}Друк / PDF</button><button class="btn" data-r="copy">${api.icon('copy')}Копіювати</button></div>
        <p class="hint2 rp-mailhint"></p>
      </div>
    </div>
    <div class="rp-prev"><div class="rp-paper"></div></div></div>`;
  document.body.appendChild(ov);
  const q = s => ov.querySelector(s);

  const paint = () => {
    const sel = st.who === 'all' ? null : new Set(st.who);
    q('.rp-who').innerHTML = api.people().map(p => `<button class="pk${!sel || sel.has(p.id) ? ' on' : ''}" data-r="who" data-pid="${p.id}" title="${E(p.role || '')}">${api.ava(p)}${E(p.name)}</button>`).join('');
    q('[data-r="all"]').textContent = st.who === 'all' ? 'усі вибрані' : 'вибрати всіх';
    ov.querySelectorAll('[data-r="kind"]').forEach(b => b.classList.toggle('on', b.dataset.k === st.kind));
    q('[data-r="from"]').value = st.from; q('[data-r="to"]').value = st.to;
    q('[data-r="ongoing"]').checked = st.ongoing; q('[data-r="done"]').checked = st.done; q('[data-r="notes"]').checked = st.notes;
    q('.rp-paper').innerHTML = reportHtml(api, st).html;
    const ps = (st.who === 'all' ? api.people() : st.who.map(api.person)).filter(Boolean);
    const withMail = ps.filter(p => p.email);
    q('.rp-mailhint').textContent = withMail.length === ps.length
      ? `Лист піде на: ${withMail.map(p => p.email).join(', ')}`
      : withMail.length ? `Пошту вказано для ${withMail.length} з ${ps.length}. Решту адрес додайте в картці людини.`
        : 'Пошту людей можна вказати в розділі «Люди» → «Змінити», тоді адреса підставиться в лист.';
    api.saveReport({ who: st.who, kind: st.kind, ongoing: st.ongoing, done: st.done, notes: st.notes });
  };
  const close = () => ov.remove();
  const title = () => {
    const ps = st.who === 'all' ? [] : st.who.map(api.person).filter(Boolean);
    return `Звіт задач ${st.from} – ${st.to}${ps.length === 1 ? ' — ' + ps[0].name : ps.length ? ' — ' + ps.length + ' людей' : ' — команда'}`;
  };

  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  ov.addEventListener('click', async e => {
    const b = e.target.closest('[data-r]'); if (!b) return;
    const r = b.dataset.r;
    if (r === 'close') return close();
    if (r === 'who') {
      const all = api.people().map(p => p.id);
      const cur = new Set(st.who === 'all' ? all : st.who);
      if (st.who === 'all') { cur.clear(); cur.add(b.dataset.pid); }
      else cur.has(b.dataset.pid) ? cur.delete(b.dataset.pid) : cur.add(b.dataset.pid);
      st.who = !cur.size || cur.size === all.length ? 'all' : [...cur];
    } else if (r === 'all') st.who = 'all';
    else if (r === 'kind') { st.kind = b.dataset.k; [st.from, st.to] = range(st.kind, st.from); }
    else if (r === 'prev' || r === 'next') [st.from, st.to] = shift(st, r === 'next' ? 1 : -1);
    else if (r === 'dl') { const { html } = reportHtml(api, st); const ok = await download(title() + '.html', fileDoc(title(), html)); api.toast(ok ? 'Звіт завантажено' : 'Завантаження недоступне — скористайтеся «Копіювати»'); return; }
    else if (r === 'print') { printDoc(fileDoc(title(), reportHtml(api, st).html)); return; }
    else if (r === 'copy') { const ok = await copyRich(reportHtml(api, st).html, reportText(api, st)); api.toast(ok ? 'Звіт скопійовано — вставте в лист або документ' : 'Не вдалося скопіювати'); return; }
    else if (r === 'mail') {
      const copied = await copyRich(reportHtml(api, st).html, reportText(api, st));
      location.href = mailUrl(api, st, title());
      api.toast(copied ? 'Відкрито новий лист. Оформлений звіт також у буфері обміну (⌘V)' : 'Відкрито новий лист у поштовій програмі');
      return;
    } else return;
    paint();
  });
  ov.addEventListener('change', e => {
    const r = e.target.dataset.r; if (!r) return;
    if (r === 'from' || r === 'to') {
      if (!e.target.value) return;
      st[r] = e.target.value; st.kind = 'custom';
      if (st.from > st.to) { if (r === 'from') st.to = st.from; else st.from = st.to; }
    } else if (r === 'ongoing' || r === 'done' || r === 'notes') st[r] = e.target.checked;
    paint();
  });
  paint();
  q('[data-r="dl"]').focus();
}

window.Report = { open, range, html: reportHtml, text: reportText, mailUrl };
})();
