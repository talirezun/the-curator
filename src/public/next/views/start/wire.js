/**
 * views/start/wire.js: THE PAGE OF ONE START LIST, live (v4.26.0). views/memory.js mounts it beside its projects; client.js asks the server, page.js draws.
 *
 * WHAT BREAKS WHEN A LINE GOES:
 *   - The press never has the focus on opening and is pale for at least READ_MS: an Enter or a click meant for something else starts nothing.
 *   - A ticket belongs to the `basis` that is on the screen. Another basis, state or problem throws it away at once, in the same paint.
 *   - A new ticket ends the one before it, so one is asked for once per drawing (`wanted`) and never two at a time (`inLine`).
 *   - hold(): after a repaint the row of the press stands where it stood, so nothing slides under a pointer; and for STILL_MS after a changed
 *     list no press counts at all (a click that was on its way meant the page before it).
 *   - The press sends only the ticket. What starts is the server's copy; when it refuses, nothing has started, and the page is read again.
 *   - No timer of its own while nothing runs: the host's poll, its wake and `curator:changed` call look(). A run is read every STEP_MS until it ends, at most RUN_MAX.
 */
import { closeReader, currentMountToken, isCurrentMount, openReader, patchMain, reportAsyncMountFailure, setMain } from '../../app.js';
import { confirmThen } from '../../shared/confirm.js';
import { liveLine } from '../setup/page.js';
import { drawFlow } from '../projects/tasks-wire.js';
import { makerName } from '../projects/continue/model.js';
import { keepParent, keptStarts, pickFolder, pressTicket, putAway, readPage, readStarts, ticketFor } from './client.js';
import { instructionsDrawer, signInDrawer, startHtml } from './page.js';
import { canPress, namesOf, phaseOf, placeOf, signIns, undoWords } from './model.js';

export const READ_MS = 2000;
const STILL_MS = 600, STEP_MS = 350, SILENT_MAX = 5, RUN_MAX = 10 * 60e3, DONE_KEY = 'curator-start-signed-v1';
const goes = (d) => ['running', 'undoing'].includes(phaseOf(d));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hidden = () => typeof document !== 'undefined' && document.hidden === true;
const NO_ANSWER = 'The Curator did not answer. Nothing is known to have started. Look again before you press once more.';

/** "Done" at a sign-in: only a note of this window's own store, never a tick. The newest 50 runs. */
const readDone = () => { try { const x = JSON.parse(localStorage.getItem(DONE_KEY) || '{}'); return x && typeof x === 'object' && !Array.isArray(x) ? x : {}; } catch { return {}; } };
function keepDone(run, key) { try { const x = readDone(); const l = Array.isArray(x[run]) ? x[run] : []; delete x[run]; x[run] = [...new Set(l.concat(key))]; localStorage.setItem(DONE_KEY, JSON.stringify(Object.fromEntries(Object.entries(x).slice(-50)))); } catch { /* a full or closed store: the row stays */ } }

/**
 * o = { id, token, moved(): the lists or the projects changed, so the host reads them again }
 * → { stop(), back(), look(force), at() → the project it made, or null }
 */
export function mountStartPage({ id, token, moved }) {
  let d = null, gone = '', drawn = false, stopped = false, busy = false, said = '', ticket = null, armed = false, timer = null, still = 0, reading = null, asking = 0, taken = 0, told = '', wanted = null, line = Promise.resolve();
  const alive = () => !stopped && isCurrentMount(token);
  const root = () => document.querySelector('#view-root .st-page');
  const fail = (err) => reportAsyncMountFailure(token, err);

  function others() {
    if (!d || !d.makes) return [];
    return keptStarts().lists.filter((l) => l.id !== id && l.state === 'two-lists' && l.project === d.makes.project)
      .map((l) => { const full = (l.sentAs && l.sentAs.name) || 'An agent'; return { id: l.id, savedAt: l.savedAt, name: makerName(full) === namesOf(d)(d.sentAs) ? full : makerName(full) }; });
  }
  function html() {
    if (!d) return '<div class="prj-page st-page">' + liveLine('st-status', gone || 'Reading the list…', 'status') + '</div>';
    return startHtml(d, { armed: armed && canPress(d), busy, said, others: others(), done: (d.run && readDone()[d.run.runId]) || [] });
  }
  /** Paints; the row of the press keeps its place in the window. */
  function paint() {
    if (!alive()) return;
    const main = document.getElementById('main'); const at = () => { const el = root() && root().querySelector('.st-go'); return el ? el.getBoundingClientRect().top : null; };
    const before = drawn ? at() : null; const had = drawn ? document.activeElement : null;
    if (drawn) { patchMain(html(), token); const kept = document.querySelector('#view-root > .main-inner'); if (kept) kept.__morphWaiting = null; /* a press that comes alive again never takes the focus back by itself */ } else { setMain(html(), token); drawn = true; }
    bind();
    drawFlow(root());
    const after = before === null ? null : at();
    if (main && after !== null && Math.abs(after - before) > 0.5) main.scrollTop += after - before;
    // What had the focus is gone or pale: the line that says where the list stands takes it, never the press.
    if (had && had !== document.body && (!had.isConnected || had.disabled) && (document.activeElement === document.body || document.activeElement === had)) focusStatus();
  }
  function focusStatus() { const el = document.getElementById('st-status'); if (el) el.focus({ preventScroll: true }); }
  /** One request for a ticket at a time: two that overtake each other on the way would leave the page with the dead one. */
  function inLine(body) { const t = line.then(() => ticketFor(id, body)); line = t.catch(() => {}); return t; }
  function disarm() { ticket = null; armed = false; asking++; wanted = null; if (timer) { clearTimeout(timer); timer = null; } }

  function take(next) {
    const was = d; d = next; gone = ''; taken++;
    if (was && (was.basis !== d.basis || phaseOf(was) !== phaseOf(d))) { still = performance.now() + STILL_MS; said = ''; }
    if (!canPress(d) || (ticket && ticket.basis !== d.basis)) disarm();
  }
  /** A ticket for what stands on the screen; the press comes alive after the time to read it. */
  async function arm(seen = false) {
    if (!d || ticket || timer || busy || hidden()) return;
    if (!canPress(d) && !(seen && d.state === 'changed')) {
      // Something stands in the way: asked once per page, only so that the server notes what he read. Else a list that changes meanwhile has no "New".
      if (phaseOf(d) !== 'ready' || told === d.basis || (d.problems || []).some((p) => p.reason === 'busy')) return;
      const basis = d.basis; told = basis;
      const r = await inLine({ what: 'start', basis }); if (!r.ok && !r.status && told === basis) told = '';   // no answer: again at the next look
      return;
    }
    if (wanted === d.basis) return;   // it is on its way
    const mine = ++asking; const basis = d.basis; wanted = basis;
    try { await fetchTicket(mine, basis, seen); } finally { if (mine === asking) wanted = null; }
  }
  async function fetchTicket(mine, basis, seen) {
    const t = await inLine({ what: 'start', basis, ...(seen ? { seen: true } : {}) });
    if (!alive() || mine !== asking) return;
    if (!t.ok) { if (t.page && t.page.id) take(t.page); else said = t.error || NO_ANSWER; paint(); return; }
    if (d.basis !== basis) return;   // another list came in between: this ticket is for the one before it
    if (seen) { const p = await readPage(id); if (!alive() || mine !== asking) return; if (p.ok) take(p); if (mine !== asking || !canPress(d) || d.basis !== basis) { paint(); return; } }
    ticket = { value: t.ticket, basis };
    paint();
    timer = setTimeout(() => { timer = null; if (alive() && ticket) { armed = true; paint(); } }, Math.max(READ_MS, Math.min(10000, Date.parse(t.readyAt) - Date.now() || 0)));
  }

  async function read() {
    const n = taken; const p = await readPage(id);
    if (!alive() || busy || n !== taken) return;   // a newer answer is on the screen already
    if (p.ok) {
      const same = drawn && d && JSON.stringify(d) === JSON.stringify(p); take(p); if (!same || !drawn) paint();
      if (goes(d) && !busy) follow().catch(fail); else arm().catch(fail);
    } else if (!d) { gone = p.status === 404 ? 'This list is not here any more.' : 'The Curator could not read this list just now.'; paint(); }
    else if (p.status === 404) { disarm(); d = null; gone = 'This list is not here any more.'; paint(); }
  }
  function look(force = false) {
    if (!alive() || busy || (hidden() && !force)) return null;
    if (force && reading) return reading.then(() => look(true));   // what is on its way may be older than the press
    return reading || (reading = read().catch(fail).finally(() => { reading = null; }));
  }

  /** While the run goes: its steps, as the server reports them. */
  async function follow() {
    busy = true; let silent = 0; const end = Date.now() + RUN_MAX; const top = document.getElementById('main'); if (top) top.scrollTop = 0;
    try {
      while (alive() && d && goes(d) && Date.now() < end) {
        await wait(STEP_MS);
        const p = await readPage(id); if (!alive()) return;
        if (p.ok) { const same = JSON.stringify(p) === JSON.stringify(d); take(p); if (!same) paint(); silent = 0; } else if (++silent >= SILENT_MAX) { said = NO_ANSWER; break; }
      }
    } finally { busy = false; }
    if (!alive()) return;
    paint();
    const main = document.getElementById('main'); if (main) main.scrollTop = 0;
    focusStatus(); moved();
  }

  /** The one press. `kind`: start (its ticket is there already), finish, undo (each asks for its own and waits its time). */
  async function press(value, kind) {
    busy = true; said = ''; paint();
    let r = await pressTicket(id, value);
    if (alive() && r.reason === 'ticket_early') { await wait(READ_MS); if (alive()) r = await pressTicket(id, value); }
    if (!alive()) return;
    disarm();
    const p = await readPage(id); if (!alive()) return;
    busy = false;
    if (p.ok) take(p);
    if (r.reason === 'undo-changed') { paint(); await other('undo', true); return; }   // nothing was done: the card says it anew
    if (!r.ok) { said = r.reason === 'list_changed' && phaseOf(d) === 'changed' ? '' : r.status ? r.error || 'Nothing was started. Look again.' : p.ok && d.run && kind === 'start' ? '' : NO_ANSWER; paint(); if (goes(d)) await follow(); else arm().catch(fail); return; }
    paint(); await follow();
  }
  async function other(kind, changed = false) {
    if (busy || !d) return;
    busy = true; said = ''; paint();
    const t = await inLine({ what: kind }); busy = false;
    if (!alive()) return;
    if (!t.ok) { said = t.error || NO_ANSWER; paint(); await look(true); return; }
    const ready = Date.now() + Math.max(0, Math.min(10000, Date.parse(t.readyAt) - Date.now() || 0));
    const go = async () => { busy = true; paint(); await wait(Math.max(0, ready - Date.now())); if (alive()) await press(t.ticket, kind); };
    paint();
    if (kind !== 'undo') { await go(); return; }
    await confirmThen({ title: 'Undo the start of ' + (d.makes ? d.makes.project : d.project) + '?', message: (changed ? 'What Undo would do has changed. ' : '') + undoWords(d, t.undo), detail: 'The folder, the repository and anything backed up stay.', confirmLabel: 'Undo', tone: 'danger', onConfirm: () => { go().catch(fail); } });
  }
  async function away(which) {
    if (busy) return;
    busy = true; said = ''; paint();
    const r = await putAway(which); await readStarts(); if (!alive()) return;
    busy = false; if (!r.ok) said = r.error || 'The Curator did not answer. The list is still there.';
    disarm(); await look(true); if (!alive()) return;
    paint(); focusStatus(); moved();
  }
  async function parent() {
    if (busy) return;
    busy = true; said = ''; paint();
    const got = await pickFolder(); let r = null;
    if (got.ok) r = await keepParent(got.path);
    if (!alive()) return;
    busy = false;
    if (!got.ok && !got.cancelled) said = 'The folder picker did not answer. Try again.'; else if (r && !r.ok) said = r.error || 'The Curator did not answer. The folder was not kept.';
    paint(); await look(true);   // it asks for the ticket itself
  }

  function act(b) {
    const what = b.getAttribute('data-st-act'); const x = b.getAttribute('data-st-id');
    if (b.disabled || (performance.now() < still && what !== 'undo')) return;   // Undo asks once more by itself
    if (what === 'start') { if (armed && ticket && !busy && canPress(d) && ticket.basis === d.basis) press(ticket.value, 'start').catch(fail); return; }
    if (what === 'seen') { if (!busy) { disarm(); arm(true).catch(fail); } return; }
    if (what === 'show') { openReader(instructionsDrawer(d), token); return; }
    if (what === 'sign') { const s = signIns(d).find((l) => l.key === x); if (!s) return; openReader(signInDrawer(d, s), token); const done = document.getElementById('st-sign-done'); if (done) done.addEventListener('click', () => { keepDone(d.run.runId, x); closeReader(); paint(); focusStatus(); }); return; }
    if (what === 'away') away(x).catch(fail);
    else if (what === 'parent') parent().catch(fail);
    else if (what === 'again') look(true);
    else if (what === 'finish' || what === 'undo') other(what).catch(fail);
  }
  function bind() {
    const page = root(); if (!page || page.__start === id) return;
    page.__start = id;
    page.addEventListener('click', (e) => { const b = e.target && e.target.closest ? e.target.closest('[data-st-act]') : null; if (b && page.contains(b)) act(b); });
    if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(() => { if (page.isConnected) drawFlow(page); else ro.disconnect(); }); ro.observe(page); }
  }

  paint(); look(true);
  return { id, stop() { stopped = true; disarm(); }, back() { look(); }, look, away, at: () => (d && d.makes ? placeOf(d) : null) };
}

/** The ··· of a list, wherever it is named: `put(id)` puts it away. One listener for the page load. */
let menus = null;
export function wireStartMenus(put) {
  const first = menus === null; menus = put;
  if (!first || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  const mounted = new WeakSet();
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-start-menu]') : null;
    if (!b || mounted.has(b)) return;
    mounted.add(b); e.preventDefault();
    import('../../shared/listbox.js').then(({ mountListbox }) => {
      b.setAttribute('data-lb-trigger', b.id);
      const api = mountListbox({ id: b.id, options: [{ value: 'away', label: 'Put away', action: true }], actionValues: ['away'], menuClass: 'prj-more-menu', onChange: () => menus(b.getAttribute('data-start-menu'), currentMountToken()) });
      if (api && typeof api.open === 'function') api.open();
    }).catch((err) => console.error('[next] list menu', err));
  }, true);
}
