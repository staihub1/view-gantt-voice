/* Голосові команди: мікрофон → tinyasr на пристрої → розбір за правилами (js/parse.js) → людина підтверджує → GanttApi.apply.
 * Без підтвердження графік не змінюється. Ні звук, ні текст не залишають пристрій. */
{
const api = window.GanttApi, { icon, esc } = api, $ = id => document.getElementById(id);
const MB = 1048576, PARTS = ['model/speech-0.wasm', 'model/speech-1.wasm', 'model/vad.wasm'], TOTAL = 40461862, MAX_SEC = 60;
const box = document.createElement('div');
box.innerHTML = `
<button id="v-fab" class="v-fab" type="button">${icon('mic')}<span>Сказати</span></button>
<section id="v-panel" class="v-panel" hidden aria-label="Голосова команда">
  <div class="v-top"><h4>Голосова команда</h4><button id="v-close" class="btn sm icon" type="button" aria-label="Закрити">${icon('x')}</button></div>
  <p id="v-status" class="v-status" role="status"></p>
  <div id="v-bar" class="v-bar" hidden><i></i></div>
  <textarea id="v-text" rows="3" aria-label="Текст команди" placeholder="Наприклад: додай задачу замовити кабель, відповідальний Тарас, до 15 березня"></textarea>
  <div id="v-plan" class="v-plan"></div>
  <div class="v-acts">
    <button id="v-rec" class="btn" type="button"></button>
    <button id="v-go" class="btn pri" type="button"></button>
  </div>
  <p id="v-stat" class="v-stat"></p>
</section>`;
document.body.append(...box.children);

let phase = 'idle';          // idle | asking | rec | recog | plan
let plan = null, mic = null, worker = null, ready = null, runId = 0, stats = {};
const status = (t, bad) => { $('v-status').textContent = t; $('v-status').classList.toggle('bad', !!bad); };
const HINT = 'Скажіть, що зробити з графіком, або наберіть текст.';

function draw() {
  const rec = phase === 'rec', busy = phase === 'recog' || phase === 'asking';
  $('v-panel').classList.toggle('rec', rec);
  $('v-rec').innerHTML = rec ? '<b class="v-dot"></b>Стоп' : icon('mic') + (plan || $('v-text').value.trim() ? 'Сказати ще раз' : 'Говорити');
  $('v-rec').disabled = busy;
  $('v-rec').className = 'btn' + (rec ? ' v-stop' : (!plan && !$('v-text').value.trim() ? ' pri' : ''));
  const go = $('v-go');
  go.hidden = rec || busy || (!plan && !$('v-text').value.trim());
  go.textContent = plan && plan.length ? (plan.length > 1 ? `Застосувати ${plan.length}` : 'Застосувати') : 'Розібрати';
  go.className = 'btn pri';
  $('v-text').readOnly = rec || busy;
  const n = x => x.toFixed(1).replace('.', ',') + ' с';
  $('v-stat').textContent = [stats.load && `модель готова за ${n(stats.load)}`, stats.asr && `${n(stats.sec)} звуку розпізнано за ${n(stats.asr)}`].filter(Boolean).join(' · ');
}
function setPlan(p, bad = []) {
  plan = p;
  $('v-plan').innerHTML = (p || []).map((a, i) => `<article class="v-act${a.danger ? ' danger' : ''}"><div class="v-h"><span>${esc(a.head)}</span><button type="button" data-drop="${i}" class="btn sm icon" aria-label="Прибрати цю зміну">${icon('x')}</button></div>
    <b>${esc(a.title)}</b>${a.lines.length ? `<dl>${a.lines.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}</article>`).join('')
    + bad.map(b => `<p class="v-bad">${esc(b)}</p>`).join('');
}

/* ---------- модель: завантажується раз, далі береться з пам'яті браузера ---------- */
async function bytes(url, onChunk) {
  const key = 'https://cache.local/tinyasr-uk-3/' + url;
  let store = null;
  try { store = await caches.open('tinyasr'); const hit = await store.match(key); if (hit) { const b = await hit.arrayBuffer(); onChunk(b.byteLength); return b; } } catch (e) { store = null; }
  const r = await fetch(url); if (!r.ok) throw new Error('файл моделі не завантажився (' + r.status + ')');
  let b;
  if (r.body && r.body.getReader) {
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onChunk(value.length); }
    const u = new Uint8Array(n); let o = 0; for (const c of parts) { u.set(c, o); o += c.length; } b = u.buffer;
  } else { b = await r.arrayBuffer(); onChunk(b.byteLength); }
  if (store) store.put(key, new Response(b.slice(0), { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {});
  return b;
}
/* ваги моделі лежать у секції «data» порожнього wasm-файлу, див. model/NOTICE.txt */
function unpack(buf) {
  const u = new Uint8Array(buf); let i = 9, shift = 0, len = 0, b;
  do { b = u[i++]; len += (b & 127) * 2 ** shift; shift += 7; } while (b & 128);
  if (u[0] !== 0 || u[1] !== 97 || i + len !== u.length) throw new Error('файл моделі пошкоджено');
  return u.slice(i + 1 + u[i]);
}
function loadModel() {
  if (ready) return ready;
  const t = performance.now(); let got = 0;
  const bar = $('v-bar'); bar.hidden = false;
  const tick = n => { got += n; const k = Math.min(1, got / TOTAL); bar.firstElementChild.style.width = k * 100 + '%'; bar.dataset.mb = Math.round(got / MB); if (phase === 'recog') status(waitText()); };
  ready = (async () => {
    const wasm = (async () => { const f = await fetch('model/tinyasr-relaxed.wasm').then(r => r.arrayBuffer()); return WebAssembly.validate(f) ? f : fetch('model/tinyasr.wasm').then(r => r.arrayBuffer()); })();
    const [a, b, v] = (await Promise.all(PARTS.map(u => bytes(u, tick)))).map(unpack), vad = v.buffer;
    const model = new Uint8Array(a.length + b.length); model.set(a); model.set(b, a.length);
    const w = await wasm;
    worker = new Worker('js/asr-worker.js');
    await new Promise((ok, no) => {
      worker.onmessage = ({ data: m }) => m.type === 'ready' ? ok() : m.type === 'error' && no(new Error(m.message));
      worker.onerror = e => no(new Error(e.message || 'потік розпізнавання не запустився'));
      worker.postMessage({ type: 'init', wasm: w, model: model.buffer, vad }, [w, model.buffer, vad]);
    });
    worker.onmessage = onWorker; worker.onerror = e => fail('Розпізнавання зупинилось: ' + (e.message || 'невідома причина'));
    stats.load = (performance.now() - t) / 1000; bar.hidden = true; draw();
  })();
  ready.catch(() => { ready = null; bar.hidden = true; if (worker) { worker.terminate(); worker = null; } });
  return ready;
}
const waitText = () => $('v-bar').hidden ? 'Розпізнаю…' : `Завантажую модель, лише першого разу: ${$('v-bar').dataset.mb || 0} з ${Math.round(TOTAL / MB)} МБ`;

/* ---------- запис ---------- */
async function record() {
  phase = 'asking'; setPlan(null); stats = { load: stats.load }; const id = ++runId;
  status('Чекаю на дозвіл користуватися мікрофоном…'); draw();
  let ctx = null, stream = null;
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('no mic'), { name: 'NotFoundError' });
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();                                      // у самому натисканні: цього вимагає Safari
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (id !== runId) { stream.getTracks().forEach(t => t.stop()); ctx.close(); return; }
    mic = { stream, ctx, buf: [], n: 0, sent: 0, live: false, t0: performance.now() };
    const m = mic, src = ctx.createMediaStreamSource(stream);
    const push = c => { if (mic !== m) return; m.buf.push(c); m.n += c.length; feed(m); if (m.n > MAX_SEC * 16000) stop(); };
    await ctx.audioWorklet.addModule('js/mic-worklet.js');
    const node = new AudioWorkletNode(ctx, 'mic'); node.port.onmessage = e => push(e.data); src.connect(node);
    if (ctx.state !== 'running') await ctx.resume();
    phase = 'rec'; $('v-text').value = ''; draw();
    m.timer = setInterval(() => { const s = Math.floor((performance.now() - m.t0) / 1000); status(`Слухаю · ${s} с` + ($('v-bar').hidden ? '' : ` · модель ще завантажується, ${$('v-bar').dataset.mb || 0} з ${Math.round(TOTAL / MB)} МБ`)); }, 250);
    loadModel().then(() => { if (mic === m) { worker.postMessage({ type: 'start' }); m.live = true; feed(m); } }).catch(e => { if (mic === m) closeMic(); fail('Модель не запустилась: ' + e.message); });
  } catch (e) {
    if (stream) stream.getTracks().forEach(t => t.stop());
    if (ctx) ctx.close().catch(() => {});
    mic = null; if (id !== runId) return;
    fail(e.name === 'NotAllowedError' ? 'Мікрофон не дозволено. Дозвольте його для цього сайту в налаштуваннях браузера й натисніть «Говорити». Якщо сторінку відкрито всередині месенджера, відкрийте її в Safari або Chrome.'
      : e.name === 'NotFoundError' ? 'Мікрофона не знайдено. Наберіть команду текстом.' : 'Мікрофон не запустився: ' + e.message);
  }
}
/* живий текст: звук іде в модель порціями по 0,4 с */
function feed(m) {
  if (!m.live) return;
  const have = m.buf.slice(m.sent), n = have.reduce((a, c) => a + c.length, 0);
  if (n < 6400) return;
  m.sent = m.buf.length; worker.postMessage({ type: 'audio', pcm: join(have, n) });
}
function join(list, n, tail = 0) { const u = new Float32Array(n + tail); let o = 0; for (const c of list) { u.set(c, o); o += c.length; } return u; }
function closeMic() {
  const m = mic; mic = null; if (!m) return null;
  clearInterval(m.timer); m.stream.getTracks().forEach(t => t.stop()); m.ctx.close().catch(() => {}); return m;
}
async function stop() {
  const m = closeMic(); if (!m) return;
  const id = runId; phase = 'recog'; status(waitText()); draw();
  let peak = 0; for (const c of m.buf) for (let i = 0; i < c.length; i += 4) peak = Math.max(peak, Math.abs(c[i]));
  if (m.n < 4800 || peak < 0.002) { if (worker) worker.postMessage({ type: 'cancel' }); return fail('Не чути голосу. Перевірте мікрофон і скажіть ще раз.'); }
  try { await loadModel(); } catch (e) { return fail('Модель не запустилась: ' + e.message); }
  if (id !== runId) return;
  status('Розпізнаю…');
  worker.postMessage({ type: 'finish', id, pcm: join(m.buf, m.n, 6400), hint: hint() });
}
/* імена людей і латинські назви з графіка: модель охочіше їх упізнає */
function hint() {
  const c = api.context(), w = new Set(c.people.map(p => p.name));
  c.tasks.forEach(t => (t.title.match(/[A-Za-z][A-Za-z0-9-]{2,}/g) || []).forEach(x => w.add(x)));
  return [...w].slice(0, 60).join(', ');
}
function onWorker({ data: m }) {
  if (m.type === 'live') { if (phase === 'rec' && m.text) { $('v-text').value = m.text; $('v-text').scrollTop = 1e6; } }
  else if (m.type === 'final') {
    if (m.id !== runId) return;
    stats.asr = m.ms / 1000; stats.sec = m.sec;
    if (!m.text) return fail('Слів не розпізнано. Скажіть ще раз ближче до мікрофона.');
    $('v-text').value = m.text; $('v-text').scrollTop = 0; parse();
  } else if (m.type === 'error') { closeMic(); fail('Помилка розпізнавання: ' + m.message); }
}

/* ---------- розбір команди: js/parse.js, у браузері ---------- */
function parse() {
  const text = $('v-text').value.trim(); if (!text) return;
  runId++; const { actions, question } = window.parseCommand(text, api.context()), { good, bad } = api.check(actions);
  phase = 'plan'; setPlan(good, bad);
  status(good.length ? 'Перевірте й підтвердьте.' : question || 'Не зрозумів команди. Виправте текст або скажіть інакше.', !good.length);
  draw();
}
function fail(t) { phase = 'idle'; status(t, true); draw(); }
function reset() { runId++; if (closeMic() && worker) worker.postMessage({ type: 'cancel' }); phase = 'idle'; setPlan(null); $('v-text').value = ''; status(HINT); }
function show(on) { $('v-panel').hidden = !on; $('v-fab').hidden = on; }

$('v-fab').onclick = () => { reset(); show(true); record(); };
$('v-close').onclick = () => { reset(); draw(); show(false); $('v-fab').focus(); };
$('v-rec').onclick = () => phase === 'rec' ? stop() : record();
$('v-go').onclick = () => {
  if (plan && plan.length) { const p = plan; reset(); draw(); show(false); api.apply(p); return; }
  parse();
};
$('v-text').addEventListener('input', () => { if (plan) { setPlan(null); status('Текст змінено: розберіть ще раз.'); } phase = 'idle'; draw(); });
$('v-plan').addEventListener('click', e => {
  const b = e.target.closest('[data-drop]'); if (!b || !plan) return;
  const [gone] = plan.splice(+b.dataset.drop, 1); let list = plan.filter(a => !(gone.key && a.parent === gone.key));
  setPlan(list.length ? list : null); if (!list.length) status('Змін не лишилось.'); draw();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('v-panel').hidden) { e.stopPropagation(); $('v-close').click(); } }, true);
document.addEventListener('visibilitychange', () => { if (document.hidden && phase === 'rec') stop(); });
status(HINT); draw();
}
