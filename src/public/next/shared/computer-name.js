/**
 * shared/computer-name.js — "This computer: Mac mini · Rename" and the
 * name drawer (C-1, v4.12.0; picture e1).
 *
 * THE LINE, in every page header that shows anything per computer (Backup,
 * Agents' brain project page, Home):
 *   thisComputerLine({ computers, idPrefix, showCount, token? }) → HTML
 *     computers  GET /api/computers (CONTRACT §1.6); null/unreadable → ''.
 *     idPrefix   a DOM id prefix for the Rename button ("syn" → #syn-cn-rename).
 *     showCount  true → "· 2 computers"; a string → "· 2 computers ‹string›"
 *                ("back up to you/my-brain"). Only with ≥ 2 computers.
 *   wireThisComputerLine(root, { onSaved, token }) → void
 *     One delegated listener on `root` for every Rename under it.
 *   openComputerNameDrawer({ returnFocusTo, onSaved, token, computers? }) → Promise<void>
 *     The e1 drawer: ONE field (prefilled with this computer's name), the
 *     hint from `osName` (shown on THIS computer only — the OS name is never
 *     sent anywhere by this drawer), "Your other computers" read-only, Save
 *     the name (PUT /api/computers/this) · Cancel.
 *   `token` is the caller's mount token (app.js openReader refuses without
 *   one) — an ADDITIVE option to the three signatures in PLAN.md.
 *
 * HONESTY: another computer's name is UNTRUSTED input (a file it wrote); it
 * reaches the page only through escaping (escapeHtml here, the drawer kit's
 * own escaping). A save that did not publish says when others will see it:
 * "after this computer's next backup".
 *
 * The pure parts (line, drawer content, savedWords) run in Node
 * (scripts/test-computer-name-drawer.js); app.js is imported lazily, only
 * when the drawer opens, so this module never pulls the shell into a suite.
 */

import { drawerContent, drawerGroup } from './drawer.js';
import { icon } from './icons.js';
import { fmtAgeSkew, clockAheadNote, withAge } from './format.js';
import { machineWord } from './platform.js';

// The words come from shared/verbs.js (CONTRACT §9); re-exported for the suites.
import { RENAME, SAVE_THE_NAME } from './verbs.js';
import { infoTip } from './button.js';
export { RENAME, SAVE_THE_NAME };
export const NAME_MAX = 40;
export const NAME_INPUT_ID = 'cn-name-input';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const okId = (s) => (typeof s === 'string' && /^[A-Za-z][A-Za-z0-9_-]*$/.test(s) ? s : 'cn');
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

/** The computers reading, or null when it is not a readable answer. */
function reading(c) {
  return c && c.ok !== false && c.thisComputer && typeof c.thisComputer === 'object' ? c : null;
}

export function thisComputerLine(o) {
  const opts = o || {};
  const c = reading(opts.computers);
  if (!c) return '';
  const name = str(c.thisComputer.name) || 'This computer';
  const pre = okId(opts.idPrefix);
  const others = Array.isArray(c.others) ? c.others.filter((x) => x && str(x.name)) : [];
  const total = others.length + 1;
  let tail = '';
  if (opts.showCount && total >= 2) {
    tail = ' · ' + total + ' computers' + (typeof opts.showCount === 'string' && str(opts.showCount) ? ' ' + escapeHtml(str(opts.showCount)) : '');
  }
  return '<p class="cn-line" data-cn-line>' + icon('computer', { size: 14 }) +
    '<span class="cn-line-k">This computer:</span> <strong class="cn-line-name">' + escapeHtml(name) + '</strong> ' +
    '<button type="button" class="cn-line-rename" id="' + pre + '-cn-rename" data-cn-act="rename">' + RENAME + '</button>' +
    (tail ? '<span class="cn-line-tail">' + tail + '</span>' : '') + '</p>';
}

/**
 * v4.19.0: the line's PLACE, as tall as the line, while the reading is out. The tabs stand under it: drawn without it
 * and pushed down 29 px when the name arrived, they slid away under a press (measured on every load of a project).
 */
export const THIS_COMPUTER_PLACE = '<p class="cn-line" aria-hidden="true"><span class="cn-line-hold">\u00a0</span></p>';

/** The hint under the field: where the suggested name came from (this computer only). */
export function nameHint(tc) {
  const t = tc || {};
  const os = str(t.osName);
  const word = machineWord(t.platform);
  const parts = [];
  if (os && str(t.defaultName) && os !== str(t.defaultName)) parts.push('From this ' + word + '’s own name, “' + os + '”, without the owner’s name.');
  const st = t.published && t.published.state;
  if (st === 'off') parts.push('Backup is not connected, so only this computer shows it for now.');
  else if (st === 'unavailable' || t.publishable === false) parts.push('This computer can’t share its name with your other computers.');
  else parts.push('Your other computers see it after this computer’s next backup.');
  parts.push('Renaming never moves your pages.');
  return parts.join(' ');
}

/** What a save says (never Pro-only). res = PUT /api/computers/this's answer. */
export function savedWords(res) {
  if (!res || res.ok !== true) return null;
  const name = str(res.thisComputer && res.thisComputer.name) || 'This computer';
  const st = res.thisComputer && res.thisComputer.published && res.thisComputer.published.state;
  if (res.published === true) return { title: 'Saved: ' + name, line: 'Your other computers see it after they bring in changes.' };
  if (st === 'off') return { title: 'Saved: ' + name, line: 'Only this computer shows it until Backup is connected.' };
  return { title: 'Saved: ' + name, line: 'Your other computers see it after this computer’s next backup.' };
}

/**
 * The e1 drawer's content (a payload for app.js openReader). PURE.
 *   s = { computers, draft?, error?, saving?, returnFocusTo? }
 */
export function computerNameDrawerContent(s) {
  const st = s || {};
  const c = reading(st.computers);
  const tc = c ? c.thisComputer : {};
  const value = typeof st.draft === 'string' ? st.draft : (str(tc.nameSource === 'user' ? tc.name : (tc.defaultName || tc.name)) || '');
  const others = c && Array.isArray(c.others) ? c.others.filter((x) => x && str(x.name)) : [];
  const now = Number.isFinite(st.now) ? st.now : Date.now();
  const field = '<div class="cn-field">' +
    '<label class="cn-label" for="' + NAME_INPUT_ID + '">Name</label>' +
    '<input type="text" class="cn-input" id="' + NAME_INPUT_ID + '" maxlength="' + NAME_MAX + '" autocomplete="off" spellcheck="false" value="' + escapeHtml(value) + '"' +
      (st.error ? ' aria-invalid="true" aria-describedby="cn-error"' : '') + (st.saving ? ' disabled' : '') + '>' +
    (st.error ? '<p class="cn-error" id="cn-error" role="alert">' + escapeHtml(st.error) + '</p>' : '') +
    '<p class="cn-hint">' + escapeHtml(nameHint(tc)) + '</p></div>';
  const list = others.length ? drawerGroup({
    label: 'Your other computers · ' + others.length,
    rows: others.map((x) => ({
      kind: 'ready', title: x.name,
      sub: (x.named === false ? 'named from its computer name' : 'named on that computer') +
        (x.lastBackupKnown !== false && typeof x.lastBackupAt === 'string' ? ' · ' + withAge('backed up', fmtAgeSkew(x.lastBackupAt, now)) + (clockAheadNote(x.lastBackupAt, now) ? ' (' + clockAheadNote(x.lastBackupAt, now) + ')' : '') : ' · its last backup isn’t known here yet'),
    })),
  }) : '';
  return drawerContent({
    kicker: 'This computer',
    title: 'Name this computer',
    infoHtml: infoTip({ id: 'cn-name-info', key: 'computers.name' }),
    line: 'Shown wherever The Curator names your computers, here and on your other computers',
    body: field + list,
    footer: { end: [
      { kind: 'quiet', label: 'Cancel', attrs: { 'data-drawer-close': '1' } },
      { kind: 'primary', label: st.saving ? 'Saving…' : SAVE_THE_NAME, id: 'cn-save', attrs: { 'data-cn-act': 'save' } },
    ] },
    returnFocusTo: st.returnFocusTo || undefined,
  });
}

async function readComputers() {
  try {
    const res = await fetch('/api/computers');
    const data = await res.json();
    return res.ok ? data : null;
  } catch { return null; }
}

export async function openComputerNameDrawer(o) {
  const app = await import('../app.js');
  const { showToast } = await import('./toast.js');
  return openComputerNameDrawerWith(app, showToast, o);
}

/** The drawer with the shell's parts handed in ({openReader, isCurrentReader,
 *  closeReader} and a toast function) — what a suite drives in Node. */
export async function openComputerNameDrawerWith(app, showToast, o) {
  const opts = o || {};
  const s ={ computers: opts.computers || null, draft: undefined, error: null, saving: false, returnFocusTo: opts.returnFocusTo };
  if (!reading(s.computers)) s.computers = await readComputers();
  let epoch = null;
  const paint = (focusId) => {
    if (epoch !== null && !app.isCurrentReader(epoch)) return;
    epoch = app.openReader(computerNameDrawerContent(s), opts.token);
    if (epoch === -1) return;
    const root = document.getElementById('reader-root');
    const input = document.getElementById(NAME_INPUT_ID);
    if (input) {
      input.addEventListener('input', () => { s.draft = input.value; });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
    }
    const btn = root && root.querySelector('[data-cn-act="save"]');
    if (btn) btn.addEventListener('click', () => save());
    const f = document.getElementById(focusId || NAME_INPUT_ID);
    if (f) { f.focus(); if (f === input && !focusId) { try { input.select(); } catch { /* not a text field */ } } }
  };
  async function save() {
    if (s.saving) return;
    const input = document.getElementById(NAME_INPUT_ID);
    const raw = input ? input.value : (s.draft || '');
    s.draft = raw;
    const name = raw.trim() ? raw.trim() : null;
    s.saving = true; s.error = null; paint(NAME_INPUT_ID);
    let data = null;
    let ok = false;
    try {
      const res = await fetch('/api/computers/this', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
      try { data = await res.json(); } catch { data = null; }
      ok = res.ok && data && data.ok === true;
    } catch { data = null; ok = false; }
    s.saving = false;
    if (!ok) {
      s.error = (data && typeof data.error === 'string' && data.error) || 'The name could not be saved. Nothing was changed.';
      paint(NAME_INPUT_ID);
      return;
    }
    const words = savedWords(data);
    app.closeReader();
    if (opts.returnFocusTo) { const b = document.getElementById(opts.returnFocusTo); if (b) b.focus(); }
    try { showToast({ key: 'cn-saved', tone: 'success', title: words.title, lines: [words.line] }); } catch { /* no toast region */ }
    if (typeof opts.onSaved === 'function') opts.onSaved(data);
  }
  paint();
}

export function wireThisComputerLine(root, o) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const opts = o || {};
  root.querySelectorAll('[data-cn-act="rename"]').forEach((b) => {
    if (b.dataset.cnWired) return;
    b.dataset.cnWired = '1';
    b.addEventListener('click', () => openComputerNameDrawer({ returnFocusTo: b.id || undefined, onSaved: opts.onSaved, token: opts.token, computers: opts.computers }));
  });
}
