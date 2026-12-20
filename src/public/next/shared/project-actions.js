/**
 * shared/project-actions.js — RENAME AND DELETE A PROJECT (v4.20.0, owner F62).
 *
 * ONE small ··· menu, ONE rename step and ONE delete step, wherever a project
 * is named: the projects list, its page, Setup's tree. It replaces the controls
 * that stood behind Your brain › a domain › ··· › Projects… › Manage.
 *
 *   projectMenu({ domain, project, place }) → the ··· button's HTML. That one
 *       call is the whole installation: the first one in a browser adds the one
 *       listener that opens the menu. `place` (a-z, "-") makes the ids unique
 *       when a project is named twice on a screen: 'list', 'page', 'setup', 'setup-name'.
 *       In a list it is drawn on hover, on keyboard focus and on the chosen row
 *       (sidebar.css); it keeps its place always, so no row moves.
 *       `tab: false` takes it out of the Tab order: a tree has one row in it at a time.
 *   onProjectChanged(fn) → fn({ action: 'renamed'|'deleted', domain, project,
 *       to? }) after it happened; returns a stop function. The host reads its
 *       list again and puts focus on a project that exists.
 *   menuOptionsFor(domain, project) → { options, foot } (PURE).
 *   renameDrawerContent(s) · deleteDrawerContent(s) → openReader payloads (PURE).
 *
 * WHAT CANNOT BE RENAMED OR DELETED SAYS WHY, in the menu: the domain's own
 * project (it goes with its domain) and a read-only copy of a Shared Brain.
 * Every refusal is also the server's; a Team project is its answer (409).
 *
 * Imports in plain Node: app.js and the listbox are loaded at the press.
 */

import { drawerContent, drawerSection } from './drawer.js';
import { iconButton } from './button.js';
import { slugOf, nameFault, NAME_MAX } from './new-project.js';
import { composeProjectSection } from './agent-instructions.js';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export const MENU_ID = (place, domain, project) => 'pm-' + [place, domain, project].join('--').replace(/[^A-Za-z0-9_-]/g, '_');
export const OWN_PROJECT_WORDS = 'This is the domain’s own project. It is renamed or deleted with its domain, in Your brain.';
export const READ_ONLY_WORDS = 'This is a read-only copy of a Shared Brain, so its projects are not changed here.';
export const RENAME_WORDS = 'Its handoffs, documents and settings come along. An agent that still uses the old name opens it too, and your other computers get the new name with their next backup.';
export const DELETE_WORDS = 'Its brief, its documents and every agent’s handoffs and history go to the Trash. You can bring them back in Settings › Trash. The wiki pages of this domain are not touched.';
// v4.21.0 (F3): what Delete never touches, said before the press.
export const DELETE_FOLDER_WORDS = 'Its code folder is not touched: The Curator’s section in CLAUDE.md and AGENTS.md and the .curator-project file stay there until you remove them.';

/**
 * v4.21.0 (F3): after the delete, ONE plain sentence on what is left in the
 * project's code folder on this computer and what to do (the route's
 * `folderLeft`), or '' when nothing of The Curator's is left there. PURE.
 */
export function folderLeftWords(left) {
  if (!left || left.exists !== true) return '';
  const parts = [...(Array.isArray(left.files) ? left.files : []).map((n) => 'the section in ' + n), ...(left.marker ? ['.curator-project'] : [])];
  if (!parts.length) return '';
  const list = parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  return 'Its folder ' + String(left.display || '') + ' still has ' + list + ', so an agent opened there looks for a project that is gone: remove ' + (parts.length === 1 ? 'it' : 'them') + ' there, or use Undo in Setup › Recent changes while it is offered.';
}

export const DELETE_BACKUP_WORDS = 'With Backup on, your next backup also removes it from GitHub, and your other computers then remove it too. If an agent on one of them saves here before that, that one handoff comes back as a project with this name.';

/** The menu's entries, and the sentence under them when the project cannot be renamed or deleted. PURE. */
export function menuOptionsFor(domain, project) {
  const own = project === domain;
  const copy = /^shared-/.test(String(domain || ''));
  const fixed = own || copy;
  const o = (value, label, disabled) => ({ value, label, action: true, ...(disabled ? { disabled: true } : {}) });
  return {
    options: [
      o('rename', 'Rename…', fixed),
      o('copy-instructions', 'Copy agent instructions'),
      o('copy-marker', 'Copy marker line'),
      o('delete', 'Delete…', fixed),
    ],
    foot: copy ? READ_ONLY_WORDS : own ? OWN_PROJECT_WORDS : '',
  };
}

/** The ··· button. */
export function projectMenu(o) {
  const x = o || {};
  const domain = String(x.domain || '');
  const project = String(x.project || '');
  const place = /^[a-z][a-z-]*$/.test(String(x.place || '')) ? x.place : 'list';
  if (!domain || !project) return '';
  install();
  const id = MENU_ID(place, domain, project);
  return '<span class="prj-more" data-prj-more="' + place + '">' + iconButton({
    icon: 'more', size: 'sm', label: 'More for the project ' + project, id,
    attrs: { 'data-lb-trigger': id, 'data-prj-menu-domain': domain, 'data-prj-menu-project': project, 'aria-haspopup': 'listbox', 'aria-expanded': 'false' },
  }).replace(' data-lb-trigger=', (x.tab === false ? ' tabindex="-1"' : '') + ' data-lb-trigger=') + '</span>';
}

// ── The two steps, as drawers ──────────────────────────────────────────────

const field = (o) => '<div class="cn-field"><label class="cn-label" for="' + o.id + '">' + o.labelHtml + '</label>' +
  '<input type="text" class="cn-input" id="' + o.id + '" maxlength="' + NAME_MAX + '" autocomplete="off" spellcheck="false" value="' + escapeHtml(o.value) + '"' +
    (o.bad ? ' aria-invalid="true"' : '') + ' aria-describedby="pa-msg"' + (o.busy ? ' disabled' : '') + '>' +
  '<p class="' + (o.bad ? 'cn-error' : 'cn-hint') + '" id="pa-msg" aria-live="polite">' + escapeHtml(o.msg || '') + '</p></div>';
const cancel = { kind: 'quiet', label: 'Cancel', attrs: { 'data-drawer-close': '1' } };

/** What the line under the new name says. PURE. → { msg, bad, slug, same } */
export function renameMessage(name, project, existing) {
  const typed = String(name || '').trim();
  const slug = slugOf(typed);
  if (!typed) return { msg: 'Small letters, digits and dashes.', bad: false, slug: '', same: true };
  if (slug === project) return { msg: 'This is its name now.', bad: false, slug, same: true };
  const fault = nameFault(slug, existing);
  if (fault) return { msg: fault, bad: true, slug, same: false };
  return { msg: slug !== typed ? 'It will be called “' + slug + '”.' : 'Small letters, digits and dashes.', bad: false, slug, same: false };
}

/** s = { domain, project, name, existing?, busy?, error?, returnFocusTo? } */
export function renameDrawerContent(s) {
  const m = renameMessage(s.name, s.project, s.existing);
  return drawerContent({
    kicker: 'Project', brain: 'agents', title: 'Rename “' + s.project + '”',
    body: field({ id: 'pa-name', labelHtml: 'New name', value: s.name, busy: s.busy, bad: !!s.error || m.bad, msg: s.error || m.msg }) +
      drawerSection({ label: 'What happens', body: '<p class="cn-hint">' + escapeHtml(RENAME_WORDS) + '</p>' }),
    footer: { end: [cancel, { kind: 'primary', label: s.busy ? 'Renaming…' : 'Rename', id: 'pa-go', disabled: !!s.busy || m.same || m.bad }] },
    returnFocusTo: s.returnFocusTo || undefined,
  });
}

/** s = { domain, project, typed, busy?, error?, teamHtml?, returnFocusTo? } */
export function deleteDrawerContent(s) {
  const head = { kicker: 'Project', brain: 'agents', title: 'Delete “' + s.project + '”?', returnFocusTo: s.returnFocusTo || undefined };
  // v4.19.0: a live Team project is left or stopped first, in Setup: one door, nothing to type.
  if (s.teamHtml) return drawerContent({ ...head, body: s.teamHtml, footer: { end: [cancel] } });
  return drawerContent({
    ...head,
    body: drawerSection({ label: 'What happens', body: '<p class="cn-hint">' + escapeHtml(DELETE_WORDS) + '</p><p class="cn-hint">' + escapeHtml(DELETE_FOLDER_WORDS) + '</p><p class="cn-hint">' + escapeHtml(DELETE_BACKUP_WORDS) + '</p>' }) +
      field({ id: 'pa-confirm', labelHtml: 'Type <span class="mono">' + escapeHtml(s.project) + '</span> to confirm', value: s.typed, busy: s.busy, bad: !!s.error, msg: s.error || '' }),
    footer: { end: [cancel, { kind: 'destructive', solid: true, inConfirm: true, label: s.busy ? 'Deleting…' : 'Delete project', id: 'pa-go', disabled: !!s.busy || s.typed !== s.project }] },
  });
}

// ── The press ─────────────────────────────────────────────────────────────

const listeners = new Set();
export function onProjectChanged(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function tell(change) {
  for (const fn of [...listeners]) { try { fn(change); } catch (err) { console.error('[next] project change', err); } }
}

const urlOf = (domain, project) => '/api/memory/' + encodeURIComponent(domain) + '/projects' + (project ? '/' + encodeURIComponent(project) : '');
async function ask(url, opts) {
  const res = await fetch(url, opts);
  let body = null;
  try { body = await res.json(); } catch { /* not the server's own answer */ }
  if (res.ok) return body;
  const { errorFromResponse } = await import('./net.js');
  throw Object.assign(errorFromResponse(res, body), { status: res.status, body });
}
const send = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function sentenceOf(err) { const { plainError } = await import('./net.js'); return plainError(err); }

/** One drawer that repaints itself: `content(s)` draws it, `wire(root)` listens, `s` is its state. */
async function drawerFor(s, content, wire) {
  const app = await import('../app.js');
  let epoch = null;
  const d = {
    app,
    paint(focusId) {
      if (epoch !== null && !app.isCurrentReader(epoch)) return false;   // closed meanwhile
      epoch = app.openReader(content(s), app.currentMountToken());
      if (epoch === -1) return false;
      const root = document.getElementById('reader-root');
      if (root) wire(root, d);
      const f = document.getElementById(focusId);
      if (f) { f.focus(); if (typeof f.select === 'function' && focusId === 'pa-name' && s.fresh) f.select(); }
      s.fresh = false;
      return true;
    },
    isOpen: () => epoch !== null && app.isCurrentReader(epoch),
  };
  return d;
}

const fieldKeys = (input, onInput, go) => {
  input.addEventListener('input', onInput);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
};
const says = (m) => {
  const p = document.getElementById('pa-msg');
  const input = document.getElementById('pa-name') || document.getElementById('pa-confirm');
  if (!p || !input) return;
  p.textContent = m.msg;
  p.className = m.bad ? 'cn-error' : 'cn-hint';
  if (m.bad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
};
const goEnabled = (on) => { const b = document.getElementById('pa-go'); if (b) { b.disabled = !on; if (on) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); } };

export async function openRenameProject({ domain, project, returnFocusTo }) {
  const s = { domain, project, name: project, existing: [], busy: false, error: null, returnFocusTo, fresh: true };
  const d = await drawerFor(s, renameDrawerContent, (root) => {
    const input = document.getElementById('pa-name');
    if (input) fieldKeys(input, () => { s.name = input.value; s.error = null; const m = renameMessage(s.name, project, s.existing); says(m); goEnabled(!m.same && !m.bad); }, go);
    const b = document.getElementById('pa-go');
    if (b) b.addEventListener('click', go);
  });
  async function go() {
    const m = renameMessage(s.name, project, s.existing);
    if (s.busy || m.same || m.bad) return;
    s.busy = true; s.error = null; d.paint('pa-name');
    const release = d.app.beginDomainWrite(domain, 'project-rename');
    let body = null;
    try { body = await ask(urlOf(domain, project), send('PATCH', { rename: m.slug })); } catch (err) { s.error = await sentenceOf(err); } finally { release(); }
    s.busy = false;
    if (s.error) { d.paint('pa-name'); return; }
    const to = (body && body.project) || m.slug;
    const folder = body && body.renamed ? body.renamed.folder : 'none';
    if (d.isOpen()) d.app.closeReader();
    const { showToast } = await import('./toast.js');
    showToast({ key: 'project-changed', tone: folder === 'kept' ? 'attention' : 'success', title: '“' + project + '” is now “' + to + '”',
      lines: folder === 'moved' ? ['Its code folder may still say the old name. Setup shows that under this project, and what it would change.']
        : folder === 'kept' ? ['The project’s folder could not be carried over on this computer. Choose it again in Setup.'] : [] });
    done({ action: 'renamed', domain, project, to });
  }
  d.paint('pa-name');
  ask(urlOf(domain)).then((j) => {
    s.existing = (Array.isArray(j && j.projects) ? j.projects : []).map((p) => p && p.project).filter((p) => p && p !== project);
    if (d.isOpen() && !s.busy && !s.error) { const m = renameMessage(s.name, project, s.existing); says(m); goEnabled(!m.same && !m.bad); }
  }).catch(() => { /* the server refuses a taken name */ });
}

export async function openDeleteProject({ domain, project, returnFocusTo }) {
  const s = { domain, project, typed: '', busy: false, error: null, teamHtml: '', returnFocusTo };
  const d = await drawerFor(s, deleteDrawerContent, () => {
    const input = document.getElementById('pa-confirm');
    if (input) fieldKeys(input, () => { s.typed = input.value; if (s.error) { s.error = null; says({ msg: '', bad: false }); } goEnabled(s.typed === project); }, go);
    const b = document.getElementById('pa-go');
    if (b) b.addEventListener('click', go);
  });
  async function go() {
    if (s.busy || s.typed !== project) return;
    s.busy = true; s.error = null; d.paint('pa-confirm');
    const release = d.app.beginDomainWrite(domain, 'project-delete');
    let err = null;
    // The typed name is SENT: the route checks it too.
    let answer = null;
    try { answer = await ask(urlOf(domain, project), send('DELETE', { confirm: s.typed })); } catch (e) { err = e; } finally { release(); }
    s.busy = false;
    if (err) {
      if (err.body && err.body.reason === 'team-live') {
        const { teamBeforeDeleteHtml } = await import('../views/projects/team.js');
        s.teamHtml = teamBeforeDeleteHtml(domain, project, err.body.role === 'owner' ? 'owner' : 'member');
        d.paint('prj-team-first'); return;
      }
      s.error = await sentenceOf(err); d.paint('pa-confirm'); return;
    }
    if (d.isOpen()) d.app.closeReader();
    const { showToast } = await import('./toast.js');
    const left = folderLeftWords(answer && answer.folderLeft);
    showToast({ key: 'project-changed', tone: 'success', title: 'Project “' + project + '” deleted', lines: ['It is in Settings › Trash. Restore brings it back.', ...(left ? [left] : [])] });
    done({ action: 'deleted', domain, project });
  }
  d.paint('pa-confirm');
}

/** Focus never lands on nothing: the main column at once, then where the host puts it. Setup reads this computer again (and repaints itself when it is open). */
function done(change) {
  import('../views/setup/wire.js').then((m) => m.refreshSetup({ plan: true })).catch(() => { /* its next reading says it */ });
  const el = document.getElementById('main');
  if (el && (!document.activeElement || document.activeElement === document.body)) el.focus({ preventScroll: true });
  tell(change);
}

async function copyFor(kind, domain, project, btn) {
  const { writeClipboard } = await import('./copy.js');
  const { showToast } = await import('./toast.js');
  let text = domain + '/' + project;
  if (kind === 'copy-instructions') {
    // The section names the domain when the project's name is in more than one (the store's rule).
    const j = await ask(urlOf(domain)).catch(() => null);
    const row = (j && Array.isArray(j.projects) ? j.projects : []).find((p) => p && p.project === project);
    text = composeProjectSection({ domain, project, domainNeeded: !!(row && row.domainNeeded === true) });
  }
  const ok = await writeClipboard(text);
  showToast(!ok ? { key: 'project-copy', tone: 'attention', title: 'Could not copy', lines: kind === 'copy-marker' ? ['Your browser refused it. The line is ' + text] : ['Your browser refused it. Try again, or let Setup add the instructions for you.'] }
    : kind === 'copy-marker' ? { key: 'project-copy', tone: 'success', title: 'Marker line copied', lines: ['Paste it into a file called .curator-project in the project’s code folder.'] }
      : { key: 'project-copy', tone: 'success', title: 'Agent instructions copied', lines: ['Paste them at the very top of the instruction file your agent reads, for example CLAUDE.md or AGENTS.md.'] });
  if (btn && btn.isConnected) btn.focus({ preventScroll: true });
}

// ── The one listener ──────────────────────────────────────────────────────

let installed = false;
const mounted = new WeakSet();   // not the element's own attribute: a repaint may take that away
function install() {
  if (installed || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  installed = true;
  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('[data-prj-menu-project]') : null;
    if (!btn || mounted.has(btn)) return;
    mounted.add(btn);
    e.preventDefault();
    openMenu(btn).catch((err) => console.error('[next] project menu', err));
  }, true);
}
async function openMenu(btn) {
  const { mountListbox } = await import('./listbox.js');
  const domain = btn.getAttribute('data-prj-menu-domain');
  const project = btn.getAttribute('data-prj-menu-project');
  const m = menuOptionsFor(domain, project);
  delete btn.dataset.lbWired;
  const api = mountListbox({
    id: btn.id, options: m.options, actionValues: m.options.map((o) => o.value), menuClass: 'prj-more-menu',
    footHtml: m.foot ? escapeHtml(m.foot) : '',
    onChange: (v) => {
      if (v === 'rename') openRenameProject({ domain, project, returnFocusTo: btn.id });
      else if (v === 'delete') openDeleteProject({ domain, project, returnFocusTo: btn.id });
      else copyFor(v, domain, project, btn);
    },
  });
  if (api && typeof api.open === 'function') api.open();
}
