/* Розпізнавання мовлення в окремому потоці: tinyasr (WebAssembly), лише українська.
 * Сторінка передає байти моделі й звук 16 кГц; звук нікуди не надсилається. */
'use strict';
const LANG = 'uk', BEAM = 4;
let x = null, M = 0, S = 0, open = [], done = [];
const mem = () => new Uint8Array(x.memory.buffer);
const put = b => { const p = x.tinyasr_alloc(b.length); mem().set(b, p); return p; };
const str = p => { if (!p) return ''; const m = mem(); let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); };
function withStr(s, f) { const b = new TextEncoder().encode(s + '\0'), p = put(b); try { return f(p); } finally { x.tinyasr_dealloc(p, b.length); } }
function withPcm(a, f) {
  const p = x.tinyasr_alloc(a.length * 4);
  new Float32Array(x.memory.buffer, p, a.length).set(a);
  try { return f(p); } finally { x.tinyasr_dealloc(p, a.length * 4); }
}
function start(make) {
  const err = x.tinyasr_alloc(512); mem()[err] = 0;
  const h = withStr(LANG, l => make(l, err, 512)), e = str(err);
  x.tinyasr_dealloc(err, 512);
  if (!h) throw new Error(e || 'не вдалося почати розпізнавання');
  return h;
}
const text = ws => ws.map(w => w.text).join(' ').trim();
function events(json) {
  for (const e of JSON.parse(json || '[]')) {
    if (e.type === 'commit') { done.push(...e.words); open = []; }
    else if (e.type === 'replace') { done = e.words; open = []; }
    else if (e.type === 'partial') open = [...(e.open || []), ...(e.tail || [])];
  }
  postMessage({ type: 'live', text: text([...done, ...open]) });
}
onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'init') {
      const t = performance.now();
      const r = await WebAssembly.instantiate(m.wasm, { env: { now: () => performance.now() / 1000 } });
      x = r.instance.exports;
      const a = new Uint8Array(m.model), v = new Uint8Array(m.vad), err = x.tinyasr_alloc(512); mem()[err] = 0;
      const pa = put(a), pv = put(v);
      M = x.tinyasr_load(pa, a.length, pv, v.length, err, 512);
      const e = str(err);
      x.tinyasr_dealloc(pa, a.length); x.tinyasr_dealloc(pv, v.length); x.tinyasr_dealloc(err, 512);
      if (!M) throw new Error(e || 'модель не відкрилась');
      postMessage({ type: 'ready', ms: performance.now() - t });
    } else if (m.type === 'start') {
      if (S) x.tinyasr_session_free(S);
      done = []; open = [];
      S = start((l, err, n) => x.tinyasr_session_new(M, l, x.tinyasr_clock(), 1, 0, err, n));
    } else if (m.type === 'audio') {
      if (S) events(withPcm(m.pcm, p => str(x.tinyasr_session_push(S, p, m.pcm.length))));
    } else if (m.type === 'cancel') {
      if (S) { x.tinyasr_session_free(S); S = 0; }
    } else if (m.type === 'finish') {
      if (S) { x.tinyasr_session_free(S); S = 0; }
      const t = performance.now(), ws = [];
      const f = start((l, err, n) => x.tinyasr_file_new(M, l, BEAM, err, n));
      if (m.hint) withStr(m.hint, h => x.tinyasr_file_set_context(f, h, 0, 0, 0));
      const drain = () => { for (let r; (r = x.tinyasr_file_next(f));) ws.push(...JSON.parse(str(r))); };
      for (let i = 0; i < m.pcm.length; i += 80000) { const c = m.pcm.subarray(i, i + 80000); withPcm(c, p => x.tinyasr_file_push(f, p, c.length)); drain(); }
      x.tinyasr_file_finish(f); drain(); x.tinyasr_file_free(f);
      postMessage({ type: 'final', id: m.id, text: text(ws).replace(/\s+/g, ' '), ms: performance.now() - t, sec: m.pcm.length / 16000 });
    }
  } catch (e) { postMessage({ type: 'error', at: m.type, message: String(e && e.message || e) }); }
};
