// views/home/first/wire.js: the first ten minutes, at work. It asks nothing until it is drawn, has no timer, and uses the
// app's own routes: the key (POST /api/config/api-keys), the price (POST /api/ingest-queue/estimate), a domain when there
// is none, the ingest (POST /api/ingest). Nothing is paid before the press that shows its price.
import { readSseFrames } from '../../../shared/sse.js';
import { GAP_MS } from '../../../shared/live-steps.js';
import { formatUsdHonest } from '../../../shared/format-usd.js';
import { CHANGED } from '../../../shared/changed.js';
import { DOMAIN_NAME, KEEP, KEY_FIELD, pagesOf, providerOfKey, showsFirst } from './model.js';
import { firstHtml } from './page.js';

var S; var file; var bound;
const read = () => { try { return JSON.parse(localStorage.getItem(KEEP) || 'null'); } catch { return null; } };
const keep = (v) => { try { localStorage.setItem(KEEP, JSON.stringify(v)); } catch { /* private window: shown again next time */ } };
/** Home asks this before it draws: is there a first ten minutes to show? */
export const firstShows = (hello) => showsFirst(hello, read());

const host = () => document.getElementById('hm-first');
function draw() {
  const el = host(); if (!el || !S) return;
  const had = document.activeElement; const id = had && el.contains(had) ? had.id : ''; const at = id === 'ft-key' ? had.selectionStart : null;
  const bar = el.querySelector('progress'); const next = document.createElement('template'); next.innerHTML = firstHtml({ ...S, place: S.domains[0] ? S.domains[0].displayName || S.domains[0].slug : '' });
  // While it reads, only the words and the bar change: nothing jumps.
  const nb = next.content.querySelector('progress');
  if (bar && nb) { bar.value = nb.value; const a = bar.parentNode.querySelector('span'); const b = nb.parentNode.querySelector('span'); if (a.textContent !== b.textContent) a.textContent = b.textContent; return; }
  const was = el.querySelectorAll('.ft-pages li').length;
  el.replaceChildren(next.content);
  el.querySelectorAll('.ft-pages li').forEach((li, i) => { if (i >= was) li.classList.add('is-new'); });
  if (id) { const b = document.getElementById(id); if (b && !b.disabled) { b.focus({ preventScroll: true }); if (at !== null) b.setSelectionRange(at, at); } else { const h = document.getElementById('ft-h'); if (h) h.focus({ preventScroll: true }); } }
}
const json = async (url, body) => { const r = await fetch(url, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => null); if (!r.ok) throw new Error((j && (j.error || j.message)) || 'That did not work just now.'); return j; };

async function readKeys() {
  const s = S;
  try { const k = await json('/api/config/api-keys'); s.hasKey = !!(k.hasGeminiKey || k.hasAnthropicKey || k.hasOpenrouterKey); s.known = true; } catch { s.hasKey = false; }
}

/** Home has drawn the place. `ctx`: { domains: [{slug}], askable }. */
export async function mountFirst(ctx) {
  if (!host()) return;
  bind();
  const rec = read() || {};
  if (!S) S = { hasKey: false, key: '', busy: '', error: '', file: null, price: null, progress: null, pages: [], article: rec.article || null, askable: false, domains: [] };
  S.askable = !!ctx.askable; S.domains = ctx.domains || [];
  if (!read()) keep({ article: null });
  if (!S.known) await readKeys();
  if (!host()) return;
  draw();
}

async function saveKey() {
  const p = providerOfKey(S.key);
  if (!p) { S.error = 'This does not look like a key from Google Gemini, Anthropic or OpenRouter. Copy it once more, from its first letter to its last.'; draw(); return; }
  S.busy = 'key'; S.error = ''; draw();
  try {
    if (p === 'openrouter') { const v = await json('/api/config/api-keys/validate', { provider: p, apiKey: S.key }); if (v && v.ok === false) throw new Error(v.error || v.message || 'OpenRouter does not know this key.'); }
    await json('/api/config/api-keys', { [KEY_FIELD[p]]: S.key.trim() });
    S.key = ''; S.hasKey = true;
  } catch (e) { S.error = e.message; }
  S.busy = ''; draw();
  if (S.hasKey) { const b = document.getElementById('ft-pick'); if (b) b.focus({ preventScroll: true }); }
}

async function price() {
  S.price = null; S.error = ''; draw();
  const f = file;
  try {
    // An article needs a place: without a domain there is one now, and its name is on the step.
    if (!S.domains[0]) S.domains = [await json('/api/domains', { displayName: DOMAIN_NAME })];
    const j = await json('/api/ingest-queue/estimate', { domain: S.domains[0].slug, files: [{ name: f.name, size: f.size }] });
    if (f !== file) return;
    const r = (j && j.runsOn) || {};
    S.price = r.free === true ? 'free' : Number.isFinite(r.usdHigh) ? 'up to ' + formatUsdHonest(r.usdHigh) : 'price not known';
  } catch (e) { if (f !== file) return; S.error = e.message; }
  draw();
}

async function add() {
  if (S.busy || !file) return;
  S.busy = 'adding'; S.error = ''; S.progress = null; S.pages = []; draw();
  try {
    const d = S.domains[0];
    const form = new FormData(); form.append('domain', d.slug); form.append('file', file);
    const res = await fetch('/api/ingest', { method: 'POST', body: form });
    if (!/event-stream/.test(res.headers.get('content-type') || '')) { const j = await res.json().catch(() => ({})); throw new Error(j.duplicate ? 'This article is in your brain already. Choose another one.' : j.error || 'It could not be added just now.'); }
    let done = null;
    for await (const e of readSseFrames(res.body)) {
      if (e.type === 'error') throw new Error(e.message || 'It could not be added.');
      if (e.type === 'done') done = e; else if (Number.isFinite(e.pct)) { S.progress = { pct: e.pct, message: e.message || '' }; draw(); }
    }
    if (!done) throw new Error('The connection ended before the pages were written. Look at the domain’s Add tab.');
    // They ARE written now; they come in one after the other, so that a person sees what one article became.
    const pages = pagesOf(done.changes); const still = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const p of pages.slice(0, 8)) { S.pages.push(p); draw(); if (still) await new Promise((r) => setTimeout(r, GAP_MS)); }
    S.article = { title: done.title || file.name, domain: d.slug, pages: pages.length };
    keep({ article: S.article });
  } catch (e) { S.error = e.message; S.pages = []; }
  S.busy = ''; draw();
  if (S.article) { const h = document.getElementById('ft-h'); if (h) h.focus({ preventScroll: true }); }
}

function end() { keep({ done: true }); S = null; file = null; const el = host(); if (el) el.replaceChildren(); const t = document.getElementById('hm-ask-text') || document.querySelector('.view-title, h1'); if (t) t.focus({ preventScroll: true }); }

function bind() {
  if (bound) return; bound = true;
  // A key saved or removed elsewhere (Settings, Setup beside Home): the step says it at once. Nothing typed or running is touched.
  document.addEventListener(CHANGED, () => {
    if (!S) return; S.known = false;
    if (host() && !S.busy && !S.file && !S.key) readKeys().then(() => { if (S && host() && !S.busy) draw(); });
  });
  document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target : null; if (!t || !S) return;
    // The first question, asked in Home's own box: the ten minutes are over.
    if (t.closest('#hm-ask') && S.article) { const q = document.getElementById('hm-ask-text'); if (q && q.value.trim()) keep({ done: true }); return; }
    const b = t.closest('[data-ft]'); if (!b || !host() || !host().contains(b)) return;
    switch (b.getAttribute('data-ft')) {
      case 'key': saveKey(); return;
      case 'pick': document.getElementById('ft-file').click(); return;
      case 'add': add(); return;
      case 'ask': { const q = document.getElementById('hm-ask-text'); if (q) { q.value = b.parentNode.querySelector('q').textContent; q.dispatchEvent(new Event('input', { bubbles: true })); q.focus(); } return; }
      case 'no': end(); return;
      default:
    }
  }, true);
  document.addEventListener('input', (e) => { if (S && e.target && e.target.id === 'ft-key') { S.key = e.target.value; S.error = ''; draw(); } });
  document.addEventListener('keydown', (e) => { if (S && e.key === 'Enter' && e.target && e.target.id === 'ft-key' && S.key.trim() && !S.busy) { e.preventDefault(); saveKey(); } });
  document.addEventListener('change', (e) => { if (S && e.target && e.target.id === 'ft-file' && e.target.files && e.target.files[0]) { file = e.target.files[0]; S.file = { name: file.name }; price(); } });
}
