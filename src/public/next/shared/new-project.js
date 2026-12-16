/**
 * shared/new-project.js — "New project", a drawer INSIDE Agents' brain
 * (audit M7, v4.14.x). It replaces the jump to Your brain › a domain's
 * Pages tab and its older, off-kit form.
 *
 *   slugOf(text)            → the project name AS TYPED, slugged: lowercase
 *                             letters, digits, "." "_" "-" (the server's rule).
 *   nameFault(slug)         → null, or one plain sentence, shown WHILE typing.
 *   newProjectDrawerContent(s) → a payload for app.js openReader (PURE).
 *       s = { name, domains: [slug], domain, busy?, error?, returnFocusTo? }
 *   openNewProjectDrawer(o) → opens it; on success calls o.onCreated(domain, project).
 *
 * The brief and documents come later, on the project's own page. A brain with
 * no writable domain gets one sentence and no form.
 */

import { drawerContent } from './drawer.js';
import { infoTip } from './button.js';

export const NAME_INPUT_ID = 'np-name';
export const NAME_MAX = 64;
/** Names the store keeps for itself (working-state.js RESERVED_PROJECT_NAMES). */
export const RESERVED = Object.freeze(['project.md', 'current.md', 'journal.jsonl', 'project.json', 'foundations']);

/** Under the domain: a project is not shut in by it. */
export const DOMAIN_WORDS = 'Where it’s stored. Your agents can use other domains too.';

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** "My New Project" → "my-new-project". Never throws. */
export function slugOf(text) {
  return String(text == null ? '' : text)
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[^a-z0-9]+/, '')
    .replace(/-{2,}/g, '-')
    .slice(0, NAME_MAX)
    .replace(/[^a-z0-9]+$/, '');
}

/** Why a slugged name cannot be used — the server's rules, said before the press. */
export function nameFault(slug, existing) {
  const s = String(slug || '');
  if (!s) return 'Give the project a name.';
  if (s.includes('..') || /^\.+$/.test(s)) return 'A name cannot contain two dots in a row.';
  if (RESERVED.includes(s)) return '“' + s + '” is kept by The Curator. Pick another name.';
  if (Array.isArray(existing) && existing.includes(s)) return 'This domain already has a project called “' + s + '”.';
  return null;
}

/** The drawer's content. PURE. */
export function newProjectDrawerContent(st) {
  const s = st || {};
  const domains = Array.isArray(s.domains) ? s.domains : [];
  const name = typeof s.name === 'string' ? s.name : '';
  const slug = slugOf(name);
  const fault = name.trim() ? nameFault(slug, s.existing) : null;
  const err = s.error || null;
  if (!domains.length) {
    return drawerContent({
      kicker: 'Project', brain: 'agents', title: 'New project',
      line: 'A project lives inside a domain, and there is no domain you can write to yet.',
      body: '<p class="cn-hint">Create a domain in Your brain first, then come back.</p>',
      footer: { end: [] },
      returnFocusTo: s.returnFocusTo || undefined,
    });
  }
  const dom = domains.includes(s.domain) ? s.domain : domains[0];
  const pick = domains.length > 1
    ? '<fieldset class="cn-field np-domains"><legend class="cn-label">Domain</legend>' +
      domains.map((d) => '<label class="np-radio"><input type="radio" name="np-domain" value="' + escapeHtml(d) + '"' +
        (d === dom ? ' checked' : '') + (s.busy ? ' disabled' : '') + '> <span>' + escapeHtml(d) + '</span></label>').join('') +
      '<p class="cn-hint">' + escapeHtml(DOMAIN_WORDS) + '</p></fieldset>'
    : '<p class="cn-hint">It is stored in the domain <strong>' + escapeHtml(dom) + '</strong>. Your agents can use other domains too.</p>';
  const shown = name.trim() && !fault && slug !== name.trim() ? 'Will be created as “' + slug + '”.' : '';
  const field = '<div class="cn-field">' +
    '<label class="cn-label" for="' + NAME_INPUT_ID + '">Name</label>' +
    '<input type="text" class="cn-input" id="' + NAME_INPUT_ID + '" maxlength="' + NAME_MAX + '" autocomplete="off" spellcheck="false" value="' + escapeHtml(name) + '"' +
      (fault || err ? ' aria-invalid="true" aria-describedby="np-msg"' : '') + (s.busy ? ' disabled' : '') + '>' +
    '<p class="' + (fault || err ? 'cn-error' : 'cn-hint') + '" id="np-msg"' + (fault || err ? ' role="alert"' : '') + '>' +
      escapeHtml(err || fault || shown || 'The brief and the documents can wait.') + '</p></div>';
  return drawerContent({
    kicker: 'Project', brain: 'agents', title: 'New project',
    infoHtml: infoTip({ id: 'np-info', key: 'domains.new-project' }),
    line: 'You land on its page, where you add the brief, documents and agent harnesses',
    // F37 (owner, 2026-12-16): the name is what you came to give; the domain is filled in, and says what it means.
    body: field + pick,
    footer: { end: [
      { kind: 'quiet', label: 'Cancel', attrs: { 'data-drawer-close': '1' } },
      { kind: 'primary', label: s.busy ? 'Creating…' : 'Create project', id: 'np-create', attrs: { 'data-np-act': 'create' } },
    ] },
    returnFocusTo: s.returnFocusTo || undefined,
  });
}

export async function openNewProjectDrawer(o) {
  const app = await import('../app.js');
  const opts = o || {};
  const s = { name: '', domains: opts.domains || [], domain: opts.domain, existing: [], busy: false, error: null, returnFocusTo: opts.returnFocusTo };
  const projectsOf = (d) => (Array.isArray(opts.projects) ? opts.projects : []).filter((p) => p && p.domain === d).map((p) => p.project);
  s.existing = projectsOf(s.domain || s.domains[0]);
  let epoch = null;
  const paint = (focusId) => {
    if (epoch !== null && !app.isCurrentReader(epoch)) return;
    epoch = app.openReader(newProjectDrawerContent(s), opts.token);
    if (epoch === -1) return;
    const root = document.getElementById('reader-root');
    const input = document.getElementById(NAME_INPUT_ID);
    if (input) {
      input.addEventListener('input', () => { s.name = input.value; s.error = null; refreshMsg(); });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); create(); } });
    }
    if (root) {
      root.querySelectorAll('input[name="np-domain"]').forEach((r) => r.addEventListener('change', () => {
        s.domain = r.value; s.existing = projectsOf(s.domain); refreshMsg();
      }));
      const b = root.querySelector('[data-np-act="create"]');
      if (b) b.addEventListener('click', () => create());
    }
    const f = document.getElementById(focusId || NAME_INPUT_ID);
    if (f) f.focus();
  };
  // Typing never repaints the field (the caret would be lost): only the message line.
  function refreshMsg() {
    const msg = document.getElementById('np-msg');
    const input = document.getElementById(NAME_INPUT_ID);
    if (!msg || !input) return;
    const slug = slugOf(s.name);
    const fault = s.name.trim() ? nameFault(slug, s.existing) : null;
    msg.textContent = fault || (s.name.trim() && slug !== s.name.trim() ? 'Will be created as “' + slug + '”.' : 'The brief and the documents can wait.');
    msg.className = fault ? 'cn-error' : 'cn-hint';
    if (fault) { input.setAttribute('aria-invalid', 'true'); msg.setAttribute('role', 'alert'); } else { input.removeAttribute('aria-invalid'); msg.removeAttribute('role'); }
  }
  async function create() {
    if (s.busy) return;
    const slug = slugOf(s.name);
    const domain = s.domains.includes(s.domain) ? s.domain : s.domains[0];
    const fault = nameFault(slug, s.existing);
    if (fault) { s.error = fault; paint(NAME_INPUT_ID); return; }
    s.busy = true; s.error = null; paint(NAME_INPUT_ID);
    let data = null; let ok = false;
    try {
      const res = await fetch('/api/memory/' + encodeURIComponent(domain) + '/projects', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: slug }),
      });
      try { data = await res.json(); } catch { data = null; }
      ok = res.ok && data && data.ok !== false;
    } catch { data = null; ok = false; }
    s.busy = false;
    if (!ok) {
      s.error = (data && typeof data.error === 'string' && data.error) || 'The project could not be created. Nothing was changed.';
      paint(NAME_INPUT_ID);
      return;
    }
    app.closeReader();
    if (typeof opts.onCreated === 'function') opts.onCreated(domain, (data && typeof data.project === 'string' && data.project) || slug);
  }
  paint();
}
