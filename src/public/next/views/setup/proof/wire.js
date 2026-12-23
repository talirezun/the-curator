// views/setup/proof/wire.js: fills every `[data-agent-proof]` and looks into the log while, and only while, one of them
// is on screen, the window is visible, and no reading has come. It ends by itself after 10 minutes. Nothing at rest.
import { copyPress } from '../../../shared/copy.js';
import { lookIn, proofHtml, SENTENCE, STOP_AFTER_MS } from './model.js';

var kept;    // harness → { from, proof, ended, waited }; `var`: imported in a circle by pages (door-wire.js)
var timer; var bound; var looking;
const slots = () => [...document.querySelectorAll('[data-agent-proof]')];
const stateOf = (h) => { kept = kept || new Map(); if (!kept.has(h)) kept.set(h, { from: Date.now(), proof: null, ended: false }); return kept.get(h); };

function draw(el) {
  const h = el.getAttribute('data-agent-proof'); const s = stateOf(h);
  const html = proofHtml({ harness: h, label: el.getAttribute('data-proof-label') || 'your agent', proof: s.proof, ended: s.ended });
  if (el.__pf === html) return;
  const had = document.activeElement; const id = had && el.contains(had) ? had.id : '';
  el.__pf = html; el.innerHTML = html;
  if (id) { const b = document.getElementById(id); if (b) b.focus({ preventScroll: true }); }
}

async function look() {
  timer = null;
  if (looking) return;   // one look at a time, however often the page is drawn
  looking = true;
  const list = slots(); list.forEach(draw);
  let next = 0;
  for (const h of new Set(list.map((el) => el.getAttribute('data-agent-proof')))) {
    const s = stateOf(h); const waited = Date.now() - s.from;
    if (s.ended || (s.proof && s.proof.state === 'read')) continue;
    if (document.hidden) continue;   // visibilitychange looks again
    try {
      const j = await (await fetch('/api/agent-proof?harness=' + encodeURIComponent(h) + '&since=' + encodeURIComponent(new Date(s.from).toISOString()))).json();
      s.proof = j && j.ok ? j : { state: 'unread' };
    } catch { s.proof = { state: 'unread' }; }
    if (s.proof.state === 'read') continue;
    if (waited > STOP_AFTER_MS) { s.ended = true; continue; }
    next = Math.min(next || Infinity, lookIn(waited));
  }
  looking = false;
  slots().forEach(draw);
  if (next && slots().length) timer = setTimeout(look, next);
}

/** Call after a page drew a slot. */
export function mountProofs() {
  if (typeof document === 'undefined' || !slots().length) return;
  if (!bound) {
    bound = true;
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !timer && slots().length) look(); });
    document.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-pf]') : null; if (!b) return;
      const el = b.closest('[data-agent-proof]'); if (!el) return;
      if (b.getAttribute('data-pf') === 'copy') { copyPress(b, SENTENCE); return; }
      const s = stateOf(el.getAttribute('data-agent-proof')); s.from = Date.now(); s.proof = null; s.ended = false; if (timer) clearTimeout(timer); look();
    });
  }
  // The same agent connected again later is a new question.
  for (const el of slots()) { const s = stateOf(el.getAttribute('data-agent-proof')); if (!el.__pf && Date.now() - (s.seen || s.from) > STOP_AFTER_MS) Object.assign(s, { from: Date.now(), proof: null, ended: false }); s.seen = Date.now(); }
  slots().forEach(draw);
  if (!timer) look();
}
