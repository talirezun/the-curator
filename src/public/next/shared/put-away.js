/**
 * shared/put-away.js — "OK" AND "NOT NOW" FOR EVERY WARNING (v4.26.0; owner, 2026-12-28, picture 9: the fix first, beside
 * it, quietly, the way to put it away). The rule is needs-snooze-rule.js; this is its page side: what is put away on this
 * computer (GET /api/needs/snooze, one reading for the whole page), the quiet button, the small line, and ONE listener for
 * every such button, so no page wires its own. Its functions that make markup are DOM-free.
 *
 *   item          { key, word?, detail?, count?, n? }: the warning as the rule knows it (needs-snooze-rule.js fingerprintOf)
 *   notNow(items) the quiet "Not now · back tomorrow" (or "in 3 days"); several items = one card that speaks for them all
 *   okButton(o)   the quiet "OK". o = { matter, id, says } is kept for good on this computer; o = { matter, done } is
 *                 for the answer to a press just made: `done` forgets it on the page, so the same failure later is a new card
 *   putLine(list) the small line: "◆ 1 snoozed on this computer only · back tomorrow  ‹what›  Show". list = [{ title, until, key }]
 */
import { button, iconButton, linkButton } from './button.js';
import { markerShape } from './status.js';
import { fmtCount } from './format.js';
import { NOT_NOW, NOT_NOW_SERIOUS, NOT_NOW_LABEL, NOT_NOW_BACK, NOT_NOW_BACK_SERIOUS, SNOOZED, OK_WORD } from './words.js';
import { showToast } from './toast.js';
import { isSnoozable, isSerious, isSnoozed, isOkd, okKey, fingerprintOf, OK_MATTERS } from './needs-snooze-rule.js';

const URL = '/api/needs/snooze';
/** Said on the document after something was put away or brought back: a page draws its own part again. */
export const PUT_AWAY = 'curator:put-away';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ── what is put away (null = not read: everything shows, nothing offers a press that could not be kept) ──
let kept = null;
let last = 0;
export async function readPutAway() {
  const mine = ++last;
  let next = null;
  try {
    const r = await fetch(URL);
    const d = r.ok ? await r.json() : null;
    next = d && d.ok === true && Array.isArray(d.items) ? { items: d.items, oks: Array.isArray(d.oks) ? d.oks : [] } : null;
  } catch { next = null; }
  if (mine === last) kept = next;   // an older answer never writes over a newer one
  return kept;
}
/** The entries of Not now, or null while they were not read. */
export function putAwayItems() { return kept ? kept.items : null; }
/** A backup worked meanwhile (an automatic one, or on another page): the server dropped what was put off about the one before, so an open page asks again. `r`: a status reading (sync-status.js). */
let backupAt;
export async function followBackup(r) {
  if (!r || !r.ok || !r.data || r.data.configured !== true) return;
  const at = r.data.lastSync || null, moved = backupAt !== undefined && at !== backupAt;
  backupAt = at;
  if (!moved || !kept || !kept.items.length) return;
  await readPutAway();
  document.dispatchEvent(new CustomEvent(PUT_AWAY));
}
/** Until when this one is put off now (ISO), else null. */
export function putOffUntil(item, now = Date.now()) {
  const e = kept && item ? kept.items.find((x) => x.key === item.key) : null;
  return e && isSnoozed(item, e, now) ? e.until : null;
}
/** Was OK pressed on this very happening? */
export function isGone(ok) {
  if (!kept || !ok || ok.done || !ok.id) return false;
  const item = okItem(ok);
  return kept.oks.some((e) => isOkd(item, e));
}
const okItem = (ok) => ({ key: okKey(ok.matter, ok.id), word: String(ok.says === undefined ? '' : ok.says) });
/** TEST-ONLY. */
export function __setPutAway(v) { kept = v; }

/** "Tue 8 Dec", or today / tomorrow. */
export function backDay(iso, now = Date.now()) {
  const t = typeof iso === 'number' ? iso : Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate(), 12).getTime();
  const days = Math.round((day(d) - day(new Date(now))) / 86400000);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + d.getDate() + ' '
    + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
}

// ── the markup ──
const idOf = (pre, key) => pre + String(key).replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 80);
const bodyOf = (item) => ({ key: item.key, fingerprint: fingerprintOf(item), ...(Number.isInteger(item.n) ? { n: item.n } : {}) });

export function notNow(items, pre = '', { bare = false } = {}) {
  const list = (Array.isArray(items) ? items : [items]).filter((x) => x && isSnoozable(x.key));
  if (!list.length || !kept) return '';
  const serious = list.some((x) => isSerious(x.key));
  const label = serious ? NOT_NOW_SERIOUS : NOT_NOW;
  const id = idOf(pre + 'put-off-', list[0].key);
  const attrs = { 'data-put-away': JSON.stringify(list.map(bodyOf)) };
  if (bare) return iconButton({ icon: 'clock', size: 'sm', label, id, attrs });
  return button({ kind: 'secondary', size: 'sm', icon: 'clock', label: NOT_NOW_LABEL, id, attrs })
    + '<span class="kit-put-back">' + esc(serious ? NOT_NOW_BACK_SERIOUS : NOT_NOW_BACK) + '</span>';
}

const dones = new Map();
let doneId = 0;
export function okButton(ok) {
  const o = ok || {};
  if (!OK_MATTERS.includes(o.matter)) throw new Error('okButton: "' + o.matter + '" is not one of the things that may be put away for good (' + OK_MATTERS.join(', ') + ')');
  if (typeof o.done === 'function') {
    const id = 'd' + (++doneId);
    dones.set(id, o.done);
    if (dones.size > 400) dones.delete(dones.keys().next().value);
    return button({ kind: 'quiet', size: 'sm', label: OK_WORD, attrs: { 'data-put-done': id } });
  }
  if (!o.id) throw new Error('okButton: which happening is it? Give an id, or `done`');
  if (!kept) return '';
  return button({ kind: 'quiet', size: 'sm', label: OK_WORD, id: idOf('ok-', o.matter + '-' + o.id), attrs: { 'data-put-away': JSON.stringify([{ ...bodyOf(okItem(o)), ok: true }]) } });
}

export function putLine(list) {
  const l = (Array.isArray(list) ? list : []).filter(Boolean);
  if (!l.length) return '';
  const back = l.map((x) => Date.parse(x.until)).filter(Number.isFinite).sort((a, b) => a - b)[0];
  const names = l.slice(0, 2).map((x) => x.title).filter(Boolean).join(' · ') + (l.length > 2 ? ' · +' + fmtCount(l.length - 2) : '');
  const attrs = { 'data-put-back': JSON.stringify(l.map((x) => x.key)) };
  return '<p class="kit-put" data-kit-put="' + l.length + '" data-never-pro>' + '<span class="kit-put-count">' + markerShape('needs-you', 12) + esc(SNOOZED(fmtCount(l.length), backDay(back) || 'later')) + '</span>'
    + '<span class="kit-put-what">' + esc(names) + '</span>'
    + '<span class="kit-put-show">' + linkButton({ label: 'Show', id: idOf('put-show-', l[0].key), attrs }) + '</span></p>';
}

// ── the one listener ──
async function write(method, body) {
  let d = null;
  try {
    const r = await fetch(URL, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    d = await r.json().catch(() => null);
    if (r.ok && d && d.ok === true) return true;
  } catch { d = null; }
  showToast({ key: 'put-away', tone: 'attention', title: method === 'PUT' ? 'This could not be put away' : 'Could not bring it back', lines: [(d && d.error) || 'Nothing was changed.'] });
  return false;
}
/** Put away, or back again (`keys`), then the new reading, then every page on screen is told. */
export async function putAway(bodies) { return after(await inTurn(bodies, (b) => write('PUT', b))); }
export async function bringBack(keys) { return after(await inTurn(keys, (key) => write('DELETE', { key }))); }
async function inTurn(list, fn) { let any = false; for (const x of list) { if (!await fn(x)) break; any = true; } return any; }
async function after(any) {
  await readPutAway();
  document.dispatchEvent(new CustomEvent(PUT_AWAY));
  return any;
}

/** The card is gone: the focus goes to what stands in its place, never to the page's body. */
export function keepFocus(card, near) {
  const live = near && near.isConnected ? near : document.getElementById('view-root');
  if (!live || (document.activeElement && document.activeElement !== document.body)) return;
  const open = (b) => (!card || !card.contains(b)) && !(b.closest && b.closest('.wk-fold[data-open="false"]'));
  const more = live.querySelector ? live.querySelector('#hn-more:not([disabled])') : null;
  const el = (more && open(more) ? more : null)
    || [...live.querySelectorAll('.kit-put-show button, button:not([disabled]), a[href]')].find(open)
    || live;
  if (el === live && !live.hasAttribute('tabindex')) live.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

export function wirePutAway(doc = document) {
  if (doc.__putAway) return;
  doc.__putAway = true;
  doc.addEventListener('click', async (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-put-away], [data-put-done], [data-put-back]') : null;
    if (!b || b.disabled) return;
    e.preventDefault();
    const card = b.closest('.kit-notice');
    const near = b.closest('.hn-card, #reader-root, #setup-dock, #view-root');
    const done = b.getAttribute('data-put-done');
    if (done) {
      const fn = dones.get(done);
      dones.delete(done);
      if (fn) fn();
      if (card) card.remove();
      doc.dispatchEvent(new CustomEvent(PUT_AWAY));
      keepFocus(card, near);
      return;
    }
    b.disabled = true;   // one press is one write
    const back = b.getAttribute('data-put-back');
    const ok = back ? await bringBack(JSON.parse(back)) : await putAway(JSON.parse(b.getAttribute('data-put-away')));
    if (b.isConnected) b.disabled = false;
    // A page that did not draw itself again: an OK's card goes, whatever page it stands on.
    if (ok && !back && card && card.isConnected && b.isConnected && /"ok":true/.test(b.getAttribute('data-put-away'))) card.remove();
    keepFocus(null, near);
  });
}
