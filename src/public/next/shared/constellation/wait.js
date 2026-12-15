/**
 * shared/constellation/wait.js — THE MAP IS NOT THERE YET (v4.19.0, owner
 * finding F23: "the map did not show for some time after opening, and the owner
 * thought it was broken"). PURE: plain data in, words and one small card out.
 *
 * Wherever the map would be and nothing is drawn, one card in the middle says
 * which of five things is true: it is opening, it is being arranged, it waits
 * for something (named), it failed (with Try again), or there is no page yet.
 * The card goes by itself; the stage asks again while it stands (waitDelay).
 * When part of the map IS drawn, the band above says the rest in one line
 * (partWait) — never both. Every word is model.js's.
 */
import * as W from './model.js';
import { button } from '../button.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const missingOf = (domains) => (domains || []).filter((d) => d && !d.drawn && d.count > 0);

/** The worst-off word for a set of missing domains: one being arranged now beats a waiting one beats a failed one. */
function stateOf(missing) {
  const s = missing.map((d) => d.state);
  if (s.includes('arranging')) return { state: 'arranging' };
  const q = missing.find((d) => d.state !== 'failed');
  return q ? { state: 'queued', waitingFor: q.waitingFor || null } : { state: 'failed' };
}

/**
 * waitOf({ load: 'loading'|'ready'|'failed', scene: 'none'|'drawn'|'failed', domains: [{ count, drawn, state, waitingFor }] })
 * → null (the map is drawn) | { state: 'opening'|'arranging'|'queued'|'failed'|'empty', waitingFor? }
 */
export function waitOf(o) {
  const x = o || {}; const domains = x.domains || [];
  const drawn = domains.some((d) => d && d.drawn && d.count > 0);
  if (drawn) return x.scene === 'drawn' ? null : { state: x.scene === 'failed' ? 'failed' : 'opening' };
  if (x.load === 'failed') return { state: 'failed' };
  if (x.load !== 'ready') return { state: 'opening' };
  const missing = missingOf(domains);
  return missing.length ? stateOf(missing) : { state: 'empty' };
}

/** Some domains are drawn and some are not yet → { state, missing, total, waitingFor? }, else null. */
export function partWait(domains) {
  const missing = missingOf(domains);
  if (!missing.length || !(domains || []).some((d) => d && d.drawn && d.count > 0)) return null;
  return { ...stateOf(missing), missing: missing.length, total: domains.length };
}

/** How long until the map is asked for again, ms: quick at first (most maps are there in a second or
 *  two), then calm; `part` of the map drawn: every 30 s. */
export function waitDelay(tries, part) {
  if (part) return 30000;
  return [1000, 1000, 2000, 3000][tries] || (tries < 20 ? 5000 : 15000);
}

/** The card. */
export function waitCardHtml(w) {
  if (!w) return '';
  const t = W.waitWords(w);
  const moving = w.state === 'opening' || w.state === 'arranging' || w.state === 'queued';
  return '<div class="cst-wait" aria-live="polite" data-wait="' + esc(w.state) + '" data-never-pro>' +
    (moving ? '<i class="cst-wait-mark" aria-hidden="true"></i>' : '') +
    '<p class="cst-wait-title">' + esc(t.title) + '</p><p class="cst-wait-line">' + esc(t.line) + '</p>' +
    (t.action ? button({ kind: 'secondary', size: 'sm', icon: 'sync', label: t.action, attrs: { 'data-map-again': '' } }) : '') + '</div>';
}

/** Where the map will be, before the stage's code has loaded: the same card (Ask, views/chat/map.js). */
export function mapOpeningHtml() {
  return '<div class="cst" data-map-opening><div class="cst-waithost">' + waitCardHtml({ state: 'opening' }) + '</div></div>';
}
