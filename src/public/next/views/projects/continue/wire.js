// views/projects/continue/wire.js: "Continue…", one listener for every button of that name (v4.24.0).
//
// `data-continue="<domain>/<project>"` anywhere opens the panel in the app's one right-side reader. It reads the facts
// once when it opens and again after a backup; no timer. A press that opens another program is taken only from a real
// pointer or key (`isTrusted`), never from a script or a link.
import { currentMountToken, isCurrentReader, openReader } from '../../../app.js';
import { drawerContent } from '../../../shared/drawer.js';
import { copyPress } from '../../../shared/copy.js';
import { currentSyncRun, onSyncRunChange, startSyncRun, lastSyncOutcome } from '../../../shared/sync-run.js';
import { fmtAge } from '../../../shared/format.js';
import { whereWords } from '../../../shared/words.js';
import { continueWords, arrived } from './model.js';
import { continueBody } from './page.js';

const url = (d, p) => '/api/continue/' + encodeURIComponent(d) + '/' + encodeURIComponent(p);
const root = () => document.getElementById('reader-root');
var S;          // the open panel. `var`: the pages import this file in a circle and may call wireContinue() before this line has run (door-wire.js)

function lineOf(f) {
  const l = f && f.last;
  if (!f) return '';
  if (!l) return f.lastUnread ? 'Its last handoff could not be read' : 'No handoff yet';
  const by = l.name || 'Another agent';
  return 'The last handoff is ' + by + '’s, ' + (fmtAge(l.at, Date.now()) || 'at an unknown time') + (l.here ? '' : ', ' + (whereWords(l.computer, true) || 'another computer'));
}
const live = (s) => S === s && isCurrentReader(s.epoch);

/** Draw. The panel keeps its place, its focus and the caret of the sentence. */
function paint(s) {
  const had = document.activeElement; const id = had && root() && root().contains(had) ? had.id : ''; const caret = id === 'ct-own' ? had.selectionStart : null;
  const scroll = root() && root().querySelector('.reader-body'); const top = scroll ? scroll.scrollTop : 0;
  const epoch = openReader(drawerContent({ kicker: s.project, brain: 'agents', title: 'Continue', line: lineOf(s.facts), body: continueBody(s), returnFocusTo: s.back }), s.token);
  if (epoch === -1) { S = null; return; }
  s.epoch = epoch;
  const el = root(); if (!el) return;
  if (id) { const b = document.getElementById(id); if (b && !b.disabled) { b.focus({ preventScroll: true }); if (caret !== null && b.setSelectionRange) b.setSelectionRange(caret, caret); } }
  const now = el.querySelector('.reader-body'); if (now) now.scrollTop = top;
}

async function read(s) {
  s.error = null;
  try {
    const r = await fetch(url(s.domain, s.project)); const j = await r.json();
    if (!r.ok || !j || j.ok !== true) throw new Error((j && j.error) || 'The Curator could not read this just now.');
    s.facts = j;
    if (!j.last && s.what === 'check') s.what = 'go';
  } catch (e) { s.error = (e && e.message) || 'The Curator could not read this just now.'; }
  if (live(s)) paint(s);
}

/** `o.own`: the sentence is filled in already (an idea from the phone); `o.onCopied`: told once it was copied, with that sentence still chosen. */
export function openContinue(domain, project, back, o = {}) {
  const s = { domain, project, back, token: currentMountToken(), facts: null, error: null, what: o.own ? 'own' : 'go', own: o.own || '', onCopied: o.onCopied || null, busy: null, said: null, older: false, epoch: 0 };
  S = s;
  paint(s);
  return read(s);
}

const words = (s) => continueWords(s.facts, s.what, s.own);

async function openIn(s, id) {
  const a = s.facts.agents.find((x) => x.id === id); if (!a || s.busy) return;
  s.busy = id; s.said = { kind: 'working', text: 'Opening ' + a.name + '…' }; paint(s);
  let j = null;
  const send = () => fetch(url(s.domain, s.project) + '/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent: id, what: s.what, ticket: s.facts.ticket, ...(s.what === 'own' ? { own: s.own } : {}) }) }).then((r) => r.json());
  try {
    j = await send();
    if (j && j.reason === 'ticket_old') { const f = await (await fetch(url(s.domain, s.project))).json(); if (f && f.ok) { s.facts = f; j = await send(); } }
  } catch { j = null; }
  s.busy = null;
  s.said = j && j.ok ? { kind: 'ready', text: a.name + ' was asked to open. Press Enter there. Nothing happened?', copy: id } : { kind: 'error', text: (j && j.error) || 'It could not be opened just now.', copy: id };
  if (live(s)) { paint(s); const b = document.getElementById('ct-do-' + id); if (b) b.focus({ preventScroll: true }); }
}

async function backup(s) {
  if (s.busy) return;
  s.busy = 'backup'; s.said = null; paint(s);
  let ok = false;
  try {
    if (currentSyncRun()) await new Promise((res) => { const off = onSyncRunChange(() => { if (!currentSyncRun()) { if (typeof off === 'function') off(); res(); } }); });
    else await startSyncRun('sync');
    await read(s);
    // Here only when this backup ended well AND nothing waits: a GitHub that could not be asked is no arrival.
    ok = arrived(s.facts, lastSyncOutcome());
  } catch { ok = false; }
  s.busy = null;
  if (ok) s.said = { kind: 'ready', text: 'The newer handoff is here.' };
  // Nobody is locked out by a backup that did not work: it is said, and the older handoff can be used.
  else { s.older = true; s.said = { kind: 'error', text: 'The newer handoff did not arrive. See Backup for the reason. You can go on from the older one.' }; }
  if (live(s)) paint(s);
}

var bound;
/** Bind once. `[data-continue]` opens the panel; what is inside it is heard here too. */
export function wireContinue() {
  if (bound || typeof document === 'undefined') return;
  bound = true;
  document.addEventListener('click', (e) => {
    const at = (sel) => (e.target && typeof e.target.closest === 'function' ? e.target.closest(sel) : null);
    const door = at('[data-continue]');
    if (door) {
      const m = /^([^/]+)\/([^/]+)$/.exec(door.getAttribute('data-continue') || ''); if (!m) return;
      e.preventDefault(); if (!door.id) door.id = 'ct-from-' + Math.random().toString(36).slice(2, 8);
      openContinue(m[1], m[2], door.id); return;
    }
    const s = S; if (!s || !live(s) || !root() || !root().contains(e.target)) return;
    const open = at('[data-ct-open]'); const copy = at('[data-ct-copy]');
    if (open) { if (e.isTrusted) openIn(s, open.getAttribute('data-ct-open')); }
    else if (copy) { const own = s.what === 'own'; copyPress(copy, words(s)).then((ok) => { if (ok && own && s.onCopied) { s.onCopied(); s.onCopied = null; } }); }
    else if (at('[data-ct-backup]')) backup(s);
    else if (at('[data-ct-again]')) { s.error = null; paint(s); read(s); }
  });
  document.addEventListener('change', (e) => {
    const s = S; const el = e.target; if (!s || !live(s) || !el || el.name !== 'ct-what') return;
    s.what = el.value; s.said = null; paint(s);
    if (s.what === 'own') { const t = document.getElementById('ct-own'); if (t && e.isTrusted && !e.target.matches(':focus-visible')) t.focus(); }
  });
  document.addEventListener('input', (e) => {
    const s = S; if (!s || !live(s) || !e.target || e.target.id !== 'ct-own') return;
    const was = !!s.own.trim(); s.own = e.target.value;
    if (was !== !!s.own.trim()) paint(s);   // the buttons wait for the first word only
  });
}
