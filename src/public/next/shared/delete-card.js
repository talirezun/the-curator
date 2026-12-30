/**
 * shared/delete-card.js — ONE CARD FOR EVERYTHING THAT GOES TO THE TRASH (v4.26.0, the owner's pictures 1, 1b, 1c).
 *
 * An agent's handoffs, a project, a domain: one short question, a small picture of what goes and what stays, Keep it
 * and one red Delete. Nothing is typed and no path is shown: it can be brought back in one press. (Typing stays where
 * something is gone for ever: Settings › Trash › Delete forever.)
 *
 *   handoffsCard(preview) · projectCard(preview) · brainCard(preview, o) · ideaCard(idea)  → the card's model, PURE
 *   deleteCardHtml(model, s) → HTML, PURE
 *   openDeleteCard({ read, model, remove, refused?, done, focusAfter? }) → draws it, reads, deletes
 *   inTheTrash({ name, plural?, trash, onRestored, note? }) → the one line afterwards, with Undo
 *
 * EVERY FIGURE IS THE SERVER'S PREVIEW, read when the card opens, and its `basis` goes back with the press: when
 * anything changed in between the server refuses, the card reads again and says so.
 *
 * Like shared/confirm.js there is no function here that answers yes or no: the delete is only reachable from the red
 * button's own handler. Imports in plain Node; app.js and the toast are loaded at the press.
 */

import { icon } from './icons.js';
import { button } from './button.js';
import { notice } from './notice.js';
import { fmtCount } from './format.js';
import { errorDetailHtml, errorFromResponse, plainError } from './net.js';
import { shortMachineNames } from './machine-name.js';
import { atWords } from '../views/projects/moments.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const many = (n, one, more) => fmtCount(n) + ' ' + (n === 1 ? one : more);
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
const when = (iso, now) => atWords(iso, now).replace(' at ', ', ');
const agentOf = (m) => m.harnessLabel || m.harness || 'An agent';
const clipHeadline = (s, max = 60) => {
  const t = String(s || '').trim().replace(/\s+/g, ' ');
  return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t;
};
const backupOthers = (on, follow) => (!on ? false : follow
  ? 'The next backup removes it from GitHub, and your other computers follow.'
  : 'The next backup removes it from GitHub too.');
const trashQuiet = (on) => [on
  ? 'The copy in the Trash is only on this computer, and nothing empties the Trash by itself.'
  : 'Nothing empties the Trash by itself.'];

export const OTHERS_FOLLOW = 'Your other computers follow at the next backup.';
/** Saves that came over the fast lane, ahead of a backup: they are not in the folder, so they are hidden and not moved. */
const aheadNote = (n) => (n ? [n === 1 ? '1 of them came ahead of a backup from another computer: it is hidden here, not in the Trash.' : fmtCount(n) + ' of them came ahead of a backup from another computer: they are hidden here, not in the Trash.'] : []);
export const CHANGED = 'Something was saved here meanwhile. Nothing was deleted.';

/** Machine folders sharing one 6-hex install id (probably one computer renamed). Pure; exported. */
export function sharedInstallIds(machines) {
  const by = new Map();
  for (const m of Array.isArray(machines) ? machines : []) {
    const name = m && typeof m.machine === 'string' ? m.machine : '';
    const hit = /-([0-9a-f]{6})$/.exec(name);
    if (!hit) continue;
    if (!by.has(hit[1])) by.set(hit[1], []);
    by.get(hit[1]).push(name);
  }
  return [...by.entries()].filter(([, names]) => names.length > 1)
    .map(([id, names]) => ({ id, machines: names }));
}

/** An agent's handoffs in one project: ALL saves under the name go, so the card says how many. */
export function handoffsCard(p, now = Date.now()) {
  const ms = Array.isArray(p.machines) ? p.machines : [];
  const newest = ms[0] || {};
  const agents = [...new Set(ms.map(agentOf))];
  const saves = ms.reduce((n, m) => n + (m.saves || 0), 0);
  const more = p.truncated || p.unlistedMachines || ms.some((m) => m.more);
  const total = (more ? 'more than ' : '') + fmtCount(saves);
  const one = saves === 1 && !more;
  const at = newest.writtenAt || newest.lastWriteAt;
  const totalMachines = Number.isInteger(p.total) ? p.total : ms.length;
  const showMachines = ms.length > 0 && (totalMachines > 1 || ms.length > 1 || ms[0].isThisMachine === false || (!!ms[0].machine && !ms[0].isThisMachine));
  const rows = [{
    icon: 'handoff', hue: 'agents', name: newest.headline || String(p.scope), goes: true,
    line: [
      one ? agents[0] : agents.length > 1 || more ? list(agents) + ', ' + total + ' saves' : agents[0] + ', all ' + total + ' saves',
      !showMachines && at ? (one ? '' : 'last ') + when(at, now) : '',
    ].filter(Boolean).join(' · '),
  }];
  if (p.next) rows.push({ icon: 'handoff', hue: 'agents', name: p.next.headline || String(p.next.scope), goes: false,
    line: [agentOf(p.next), p.next.writtenAt ? when(p.next.writtenAt, now) : ''].filter(Boolean).join(' · '), label: p.next.again ? 'Last again' : 'Stays' });
  const quiet = [];
  if (showMachines) {
    const names = shortMachineNames(ms.map((m) => m && m.machine).filter((x) => typeof x === 'string' && x));
    const shown = ms.slice(0, 4);
    shown.forEach((m, i) => {
      const name = m.isThisMachine ? 'this computer' : (names.get(m.machine) || m.machine || 'another computer');
      const mAt = m.writtenAt || m.lastWriteAt;
      const age = mAt ? when(mAt, now) : '';
      if (i === 0) {
        quiet.push([name, age].filter(Boolean).join(' · '));
      } else {
        const h = clipHeadline(m.headline);
        const mid = h ? '“' + h + '”' : (!m.hasCurrent ? 'no handoff, history only' : '');
        quiet.push([name, mid, age].filter(Boolean).join(' · '));
      }
    });
    const rest = totalMachines - shown.length;
    if (rest > 0) quiet.push('and ' + fmtCount(rest) + ' more');
  }
  if (p.unlistedMachines > 0) {
    quiet.push(p.unlistedMachines === 1
      ? '1 folder cannot be listed by name and goes too.'
      : fmtCount(p.unlistedMachines) + ' folders cannot be listed by name and go too.');
  }
  quiet.push('The Save history goes too. ' + (agents.length > 1 ? 'The agents stay connected to The Curator.' : 'The agent stays connected to The Curator.'));
  const notes = [
    ...aheadNote(ms.reduce((n, m) => n + (m.ahead || 0), 0)),
    ...sharedInstallIds(ms).map((g) => list(g.machines) + ' share one install id: probably one computer under two names.'),
  ];
  const whose = agents.length === 1 && agents[0] !== 'An agent' ? agents[0] + '’s ' : 'these ';
  return { title: one ? 'Delete this handoff?' : 'Delete ' + whose + total + ' saves?', rows, others: p.othersFollow === true, notes, quiet };
}

/** One idea from the phone (views/projects/ideas-wire.js). There is no preview: the press carries the time of the idea he SAW. */
export function ideaCard(x, now = Date.now()) {
  return { title: 'Delete this idea?', others: x.othersFollow === true, notes: [],
    rows: [{ icon: 'phone', hue: 'agents', name: x.headline || 'An idea from your phone', goes: true,
      line: [x.app, x.at ? when(x.at, now) : '', x.earlier > 0 ? 'with ' + fmtCount(x.earlier) + ' earlier under this name' : ''].filter(Boolean).join(' · ') }] };
}

export function projectCard(p) {
  const holds = [p.hasBrief ? 'Brief' : '', p.documents ? many(p.documents, 'document', 'documents') : '',
    p.handoffs ? (p.moreHandoffs ? 'more than ' : '') + many(p.handoffs, 'handoff', 'handoffs') : '', p.ideas ? many(p.ideas, 'idea from your phone', 'ideas from your phone') : '', p.keptTexts && !p.handoffs ? 'kept handoffs' : ''].filter(Boolean);
  const backup = p.backupOn === true;
  const follow = p.othersFollow === true;
  return {
    title: 'Delete ' + p.project + '?',
    rows: [
      { icon: 'flag', hue: 'agents', name: p.project, line: holds.join(' · ') || 'Nothing is in it yet', goes: true },
      { icon: 'folder', hue: 'agents', name: p.hasFolder ? 'Your folder and your pages' : 'Your pages',
        line: p.hasFolder ? 'Nothing in them changes: the section in CLAUDE.md / AGENTS.md and .curator-project stay' : 'Nothing in them changes', goes: false, label: 'Stay' },
    ],
    others: backupOthers(backup, follow),
    notes: [...(p.openTasks ? [many(p.openTasks, 'task is', 'tasks are') + ' still open in it.'] : []), ...aheadNote(p.ahead).map((s) => s.replace('of them', p.ahead === 1 ? 'handoff' : 'handoffs'))],
    quiet: trashQuiet(backup),
    after: follow && backup ? ['If an agent on one of them saves here before that, that one handoff comes back as a project with this name.'] : [],
  };
}

const PAGES_STAY = { icon: 'layers', hue: 'you', name: 'Your pages', line: 'Pages saved from it stay', goes: false, label: 'Stay' };

export function conversationCard(p, now = Date.now()) {
  const n = Number.isInteger(p.messages) ? p.messages : 0;
  return {
    title: 'Delete this conversation?',
    rows: [
      { icon: 'chat', hue: 'you', name: p.title || 'Untitled',
        line: [many(n, 'message', 'messages'), p.lastAt ? when(p.lastAt, now) : '', p.domain ? 'in ' + p.domain : ''].filter(Boolean).join(' · '), goes: true },
      PAGES_STAY,
    ],
    others: p.othersFollow === true,
    notes: [],
  };
}

export function conversationsCard(previews, now = Date.now()) {
  const ps = Array.isArray(previews) ? previews : [];
  if (ps.length === 1) return conversationCard(ps[0], now);
  const n = ps.length;
  const shown = ps.slice(0, 3).map((p) => (p && p.title) || 'Untitled');
  const domains = [...new Set(ps.map((p) => p && p.domain).filter(Boolean))];
  return {
    title: 'Delete ' + fmtCount(n) + ' conversations?',
    rows: [
      { icon: 'chat', hue: 'you', name: fmtCount(n) + ' conversations' + (domains.length ? ' in ' + list(domains) : ''),
        line: shown.join(' · ') + (n > 3 ? ' · and ' + fmtCount(n - 3) + ' more' : ''), goes: true },
      PAGES_STAY,
    ],
    others: ps.some((p) => p && p.othersFollow === true),
    notes: [],
  };
}

export function brainCard(p, o = {}) {
  const name = p.displayName || p.slug;
  const projects = (Array.isArray(p.projectNames) ? p.projectNames : []);
  const n = typeof p.projects === 'number' ? p.projects : projects.length;
  const holds = [typeof p.pageCount === 'number' ? many(p.pageCount, 'page', 'pages') : '', p.rawSources ? many(p.rawSources, 'original file', 'original files') : '',
    p.conversationCount ? many(p.conversationCount, 'conversation', 'conversations') : ''].filter(Boolean);
  const shown = projects.slice(0, 3);
  const rows = [{ icon: 'layers', hue: 'you', name, line: holds.join(' · '), goes: true }];
  if (n) {
    const names = shown.join(' · ') + (n > shown.length ? ' · and ' + fmtCount(n - shown.length) + ' more' : '');
    const withWhat = n === 1 ? 'with its brief, handoffs and history' : 'with their briefs, handoffs and history';
    rows.push({ icon: 'flag', hue: 'agents', name: n === 1 ? 'Its project' : 'Its ' + fmtCount(n) + ' projects', line: [names, withWhat].filter(Boolean).join(' · '), goes: true });
  }
  const notes = [];
  // raw/ is never in a backup (sync.js), so what goes to the Trash is the only copy The Curator has.
  if (p.rawSources) notes.push(p.rawSources === 1 ? 'Its original file is only on this computer: it goes to the Trash too.' : 'Its ' + fmtCount(p.rawSources) + ' original files are only on this computer: they go to the Trash too.');
  if (p.readonly || o.readonly) notes.push('This is your copy of a Shared Brain. Get updates brings it back.');
  const backup = p.syncConfigured === true;
  return { title: 'Delete ' + name + '?', rows, others: backupOthers(backup, p.othersFollow === true), notes, quiet: trashQuiet(backup) };
}

const rowHtml = (r) => '<li class="dc-line"><div class="dc-tile' + (r.goes ? ' is-going' : '') + '"><span class="dc-ico is-' + r.hue + '">' + (r.icon === 'flag' ? FLAG : icon(r.icon, { size: 18 })) + '</span>' +
  '<span class="dc-what"><strong>' + esc(r.name) + '</strong>' + (r.line ? '<span>' + esc(r.line) + '</span>' : '') + '</span></div>' +
  '<span class="dc-arrow" aria-hidden="true">' + (r.goes ? ARROW : '') + '</span>' +
  '<span class="dc-end ' + (r.goes ? 'is-going' : 'is-staying') + '">' + (r.goes ? icon('trash', { size: 21 }) : TICK) + '<span>' + esc(r.goes ? 'Trash' : r.label) + '</span></span></li>';
const svg = (w, body) => '<svg width="' + w + '" height="' + w + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
const FLAG = svg(18, '<path d="M5 21V4h13l-3 5 3 5H5"/>');
const ARROW = svg(22, '<path d="M3 12h18M15 6l6 6-6 6"/>');
const LAPTOP = svg(16, '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2.5 19h19"/>');
/** A warning line: the notice's triangle in amber, the words in the colour of words (test-tone-channel.js). */
const warnHtml = (t) => '<p class="dc-warn">' + svg(16, '<path d="M12 3.5 21 19.5H3z"/><path d="M12 10v4M12 17h.01"/>') + '<span>' + esc(t) + '</span></p>';
const noteHtml = (t) => '<p class="dc-note">' + esc(t) + '</p>';
const TICK = '<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M7 12.5l3.4 3.4L17 9" fill="none" stroke="var(--surface-overlay)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * `m` a model (null while it is read); `s` = { busy?, error?, said?, ack? (the sentence to agree to), agreed?, refusalHtml?, title? }.
 * `refusalHtml` (trusted, the host's): it cannot be deleted now, and what to do first. Then there is no Delete.
 */
export function deleteCardHtml(m, s = {}) {
  const stop = !!s.refusalHtml;
  const othersText = m ? (typeof m.others === 'string' ? m.others : (m.others ? OTHERS_FOLLOW : '')) : '';
  return '<h2 class="dc-title" id="dc-title" tabindex="-1">' + esc(m ? m.title : s.title || 'Delete?') + '</h2>' +
    (stop ? '<div class="dc-refusal">' + s.refusalHtml + '</div>'
      : !m ? (s.error ? '' : '<p class="dc-note">Reading what is in it…</p>')
        : (s.said ? '<div class="dc-said">' + notice({ tone: 'attention', title: s.said, line: 'This is how it is now.' }) + '</div>' : '') +
          '<ul class="dc-rows">' + m.rows.map(rowHtml).join('') + '</ul>' +
          m.notes.map(warnHtml).join('') +
          (Array.isArray(m.quiet) ? m.quiet.map(noteHtml).join('') : '') +
          (othersText ? '<p class="dc-note">' + LAPTOP + '<span>' + esc(othersText) + '</span></p>' : '') +
          (Array.isArray(m.after) ? m.after.map(noteHtml).join('') : '') +
          (s.warn ? warnHtml(s.warn) : '') +
          (s.ack ? '<label class="dc-ack"><input type="checkbox" class="cur-check" id="dc-ack"' + (s.agreed ? ' checked' : '') + (s.busy ? ' disabled' : '') + '> <span>' + esc(s.ack) + '</span></label>' : '')) +
    (s.error ? '<div class="dc-error">' + notice({ tone: 'error', title: s.lead || 'Not deleted.', line: s.error }) + errorDetailHtml(s.error) + '</div>' : '') +
    '<div class="dc-actions">' + button({ kind: 'quiet', label: 'Keep it', id: 'dc-keep', disabled: !!s.busy }) +
      (stop || (!m && !s.error) ? '' : !m ? button({ kind: 'secondary', label: 'Try again', id: 'dc-again' })
        : button({ kind: 'destructive', solid: true, inConfirm: true, label: s.busy ? 'Deleting…' : 'Delete', id: 'dc-go', disabled: !!s.busy || (!!s.ack && !s.agreed) })) + '</div>';
}

// ── On the page ───────────────────────────────────────────────────────────

let open = null;   // the one card

export function closeDeleteCardIfOpen() { if (open) open.close(false); }

/**
 * o = { title, read() → the preview, model(preview) → a model, remove(preview, { agreed }) → the server's answer,
 *       state?(preview) → { warn?, ack?, refusalHtml? }, refused?(err) → { refusalHtml?|ack? } | null (a promise is fine), done(answer, preview), focusAfter?() }
 */
export function openDeleteCard(o) {
  if (open) open.close(false);
  const from = document.activeElement;
  const root = document.createElement('div');
  root.className = 'cfd-root';
  root.innerHTML = '<div class="cfd-scrim"><div class="cfd-card dc-card" role="dialog" aria-modal="true" aria-labelledby="dc-title"></div></div>';
  const scrim = root.firstChild;
  const card = scrim.firstChild;
  const s = { busy: false, error: null, said: null, ack: null, agreed: false, refusalHtml: '', title: o.title };
  let preview = null, model = null;
  const me = { close };
  open = me;
  const alive = () => open === me;

  function close(back = true) {
    if (!alive()) return;
    open = null;
    document.removeEventListener('keydown', onKey, true);
    root.remove();
    if (!back) return;
    if (from && from.isConnected && from !== document.body && from.focus) from.focus({ preventScroll: true });
    else if (o.focusAfter) o.focusAfter();
  }
  const keep = () => { if (!s.busy) close(); };   // while it deletes there is nothing to keep
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); keep(); return; }
    if (e.key !== 'Tab') return;
    const all = [...card.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]')];
    const at = all.indexOf(document.activeElement);
    if (!all.length) { e.preventDefault(); return; }
    if (e.shiftKey ? at <= 0 : at === all.length - 1 || at < 0) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
  }
  function paint(focusId = 'dc-keep') {
    card.innerHTML = deleteCardHtml(model, s);
    const on = (id, type, fn) => { const el = card.querySelector('#' + id); if (el) el.addEventListener(type, fn); };
    on('dc-keep', 'click', keep);
    on('dc-again', 'click', () => load());
    on('dc-go', 'click', () => go());
    on('dc-ack', 'change', (e) => { s.agreed = e.target.checked; paint('dc-ack'); });
    // A door in a refusal leads to the page where it is settled: the card is out of its way.
    card.querySelectorAll('.dc-refusal button').forEach((b) => b.addEventListener('click', () => setTimeout(() => close(false), 0)));
    // Keep it has the focus: Enter never deletes by accident.
    const f = card.querySelector('#' + focusId + ':not([disabled])') || card.querySelector('#dc-title');
    if (f) f.focus({ preventScroll: true });
  }
  const fails = (lead, err) => { s.lead = lead; s.error = plainError(err); };
  async function load(said = null) {
    Object.assign(s, { busy: false, error: null, said: null, warn: '', ack: null, agreed: false, refusalHtml: '' });
    model = null; paint();
    try {
      const p = await o.read();
      if (!alive()) return;
      preview = p; model = o.model(p); s.said = said;
      if (o.state) Object.assign(s, o.state(p) || {});
    } catch (err) { fails('It could not be read. Nothing was deleted.', err); }
    if (alive()) paint();
  }
  async function go() {
    if (s.busy || !model || (s.ack && !s.agreed)) return;
    s.busy = true; s.error = null; s.said = null; paint('dc-title');
    let answer = null, err = null;
    try { answer = await o.remove(preview, { agreed: s.agreed }); } catch (e) { err = e; }
    s.busy = false;
    if (!err) { close(false); o.done(answer, preview); return; }
    if (!alive()) return;
    if (err.body && err.body.reason === 'changed') { await load(CHANGED); return; }
    const other = o.refused ? await o.refused(err) : null;
    if (other) Object.assign(s, { agreed: false }, other); else fails(err.body && err.body.reason === 'left-behind' ? 'Not all of it was deleted.' : 'Not deleted.', err);
    if (alive()) paint();
  }

  document.body.appendChild(root);
  document.addEventListener('keydown', onKey, true);
  scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) keep(); });
  load();
}

/** A request the server may refuse: its answer, or an error that carries `body` and `status`. */
export async function askServer(url, method, body) {
  const res = await fetch(url, method ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) } : undefined);
  let j = null;
  try { j = await res.json(); } catch { /* not the server's own answer */ }
  if (res.ok && j && j.ok !== false) return j;
  throw Object.assign(errorFromResponse(res, j), { status: res.status, body: j });
}

/** What the line says when Undo was refused. The old one always stays in the Trash. PURE. */
export function undoRefusedWords(name, plural, reason, sentence) {
  const them = plural ? 'they stay' : 'it stays';
  return { title: name + (plural ? ' were' : ' was') + ' not put back',
    line: reason === 'exists' ? 'Something with this name was made meanwhile. Nothing is overwritten: that one stays here, and the old ' + (plural ? 'ones stay' : 'one stays') + ' in the Trash.'
      : String(sentence || '').trim() + ' ' + them.charAt(0).toUpperCase() + them.slice(1) + ' in the Trash.' };
}

/**
 * THE ONE LINE AFTERWARDS. It stays until it is closed or used. x = { name, plural?, trash: {kind, id}, note?, onRestored(answer) }.
 */
export async function inTheTrash(x) {
  const { showToast, dismissToast } = await import('./toast.js');
  const key = 'in-the-trash';
  const openTrash = { html: button({ kind: 'secondary', size: 'sm', label: 'Open the Trash' }), onPress: async () => { dismissToast(key); const app = await import('../app.js'); app.requestSettingsSection('trash'); app.navigate('settings'); } };
  let busy = false;
  const listMode = Array.isArray(x.trash);
  const items = listMode ? x.trash.filter((t) => t && t.kind && t.id) : null;
  const undoPress = { html: button({ kind: 'secondary', size: 'sm', label: 'Undo', icon: 'undo' }), onPress: () => undo() };
  const undo = async () => {
    if (busy) return;
    busy = true;
    if (listMode) {
      const restored = [], failed = [];
      for (const t of items) {
        try {
          restored.push(await askServer('/api/trash/' + encodeURIComponent(t.kind) + '/' + encodeURIComponent(t.id) + '/restore', 'POST', {}));
        } catch (err) { failed.push(err); }
      }
      if (!failed.length) {
        showToast({ key, tone: 'success', title: x.name + (x.plural ? ' are back' : ' is back'), lines: [] });
      } else if (restored.length) {
        showToast({ key, sticky: true, tone: 'attention',
          title: many(restored.length, 'conversation', 'conversations') + ' back; ' + failed.length + ' stayed in the Trash',
          lines: [plainError(failed[0]) + ' What could not come back stays in the Trash.'], action: openTrash });
      } else {
        const first = failed[0];
        const w = undoRefusedWords(x.name, x.plural, first && first.body && first.body.reason, plainError(first));
        const again = !!(first && first.body && (first.body.conflict || first.body.reason === 'locked')) || !(first && first.body);
        if (again) busy = false;
        showToast({ key, sticky: true, tone: 'attention', title: w.title, lines: [w.line], action: again ? undoPress : openTrash });
      }
      if (restored.length && x.onRestored) {
        await Promise.resolve().then(() => x.onRestored(restored)).catch((e) => console.error('[delete-card] the page did not read again:', e));
      }
      return;
    }
    try {
      const r = await askServer('/api/trash/' + encodeURIComponent(x.trash.kind) + '/' + encodeURIComponent(x.trash.id) + '/restore', 'POST', {});
      showToast({ key, tone: r.folder ? 'attention' : 'success', title: x.name + (x.plural ? ' are back' : ' is back'),
        lines: r.folder ? ['Its folder belongs to another project now. Choose it again in Setup.'] : [] });
      if (x.onRestored) await Promise.resolve().then(() => x.onRestored(r)).catch((e) => console.error('[delete-card] the page did not read again:', e));   // it IS back, whatever the page does
    } catch (err) {
      busy = false;
      const w = undoRefusedWords(x.name, x.plural, err && err.body && err.body.reason, plainError(err));
      // Something new stands there: the page behind the line reads again, so that it shows it.
      if (err && err.body && err.body.reason === 'exists' && x.onRestored) Promise.resolve().then(() => x.onRestored(err.body)).catch((e) => console.error('[delete-card] the page did not read again:', e));
      // A write that runs is over in a moment: Undo stays. Anything else is settled in the Trash.
      const again = !!(err && err.body && (err.body.conflict || err.body.reason === 'locked')) || !(err && err.body);
      showToast({ key, sticky: true, tone: 'attention', title: w.title, lines: [w.line], action: again ? undoPress : openTrash });
    }
  };
  showToast({ key, sticky: true, icon: 'trash', title: x.name + (x.plural ? ' are' : ' is') + ' in the Trash', lines: x.note ? [x.note] : [],
    action: (listMode ? items.length > 0 : !!(x.trash && x.trash.id)) ? undoPress : openTrash });
}
