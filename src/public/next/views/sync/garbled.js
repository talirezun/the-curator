// views/sync/garbled.js — FIX GARBLED ORIGINAL-FILE NAMES (C-12, v4.12.0).
//
// ONE flow, drawn in two places: Backup's original-files drawer (b4) and the
// quiet row under a domain's Health list (OQ-5), which opens it in its own
// drawer. Never automatic: a press reads the PREVIEW (GET
// /api/raw-names/preview), the list says each new name and what it was, and
// only "Fix N garbled file names" in that preview sends POST
// /api/raw-names/fix with the preview's `basis` (a stale basis is refused by
// the server, 409 rename-basis-stale, and said here with Check again). The
// outcome stays on screen (never Pro-only) with its undo pointer: Wiki
// health › Recent changes, 30 days, this computer.
//
// garbledSectionHtml is PURE (scripts/test-backup-page.js renders it);
// createGarbledFlow does the two requests; openGarbledDrawer is the Health
// door. Every name is escaped by the kit parts (drawerGroup, notice).

import { drawerSection, drawerGroup, drawerContent } from '../../shared/drawer.js';
import { button } from '../../shared/button.js';
import { notice } from '../../shared/notice.js';
import { FIX_GARBLED_NAMES, garbledPreviewModel, garbledOutcomeWords } from './model.js';

const plural = (k, one, many) => k + ' ' + (k === 1 ? one : many);

/**
 * The section. st = { phase: 'idle'|'loading'|'preview'|'fixing'|'done'|'error',
 *   count, preview (garbledPreviewModel), outcome ({title,line}), error, stale }
 */
export function garbledSectionHtml(st) {
  const s = st || {};
  const count = Number.isInteger(s.count) ? s.count : 0;
  let body = '';
  if (s.phase === 'done' && s.outcome) {
    body = '<div data-never-pro>' + notice({ tone: s.outcome.tone || 'info', title: s.outcome.title, line: s.outcome.line }) + '</div>';
  } else if (s.phase === 'error') {
    body = '<div data-never-pro>' + notice({
      tone: 'error', title: s.stale ? 'Something changed since the preview.' : 'The names could not be fixed.',
      line: s.stale ? 'Nothing was renamed. Check again to see the names as they are now.' : (s.error || 'Nothing was renamed.'),
      actions: [{ label: 'Check again', attrs: { 'data-gb-act': 'preview' } }],
    }) + '</div>';
  } else if ((s.phase === 'preview' || s.phase === 'fixing') && s.preview) {
    const p = s.preview;
    const rows = p.items.map((it) => ({
      kind: it.skip ? 'off' : 'ready',
      title: it.to,
      sub: 'was “' + it.from + '”' + (it.domain ? ' · ' + it.domain : '')
        + (it.skip ? ' · left as it is: ' + it.skip
          : (it.summaries ? ' · ' + plural(it.summaries, 'summary', 'summaries') + ' updated' : '')
            + (it.mentioned ? ' · named ' + plural(it.mentioned, 'time', 'times') + ' in page text, left as written' : '')),
    }));
    body = (rows.length ? drawerGroup({ label: 'New names · ' + p.items.length, rows }) : '')
      + '<p class="kit-drawer-lede">Renames the files on this computer, updates each summary’s source line and the list of originals. '
      + 'Undo it for 30 days in Wiki health › Recent changes, until a later change in that domain (a new upload counts). Your other computers fix their own.</p>'
      + '<p class="syn-gb-acts">'
      + (p.fixable > 0
        ? button({ kind: 'primary', size: 'sm', label: s.phase === 'fixing' ? 'Fixing…' : FIX_GARBLED_NAMES(p.fixable), disabled: s.phase === 'fixing', id: 'syn-gb-fix', attrs: { 'data-gb-act': 'fix' } })
        : '<span class="kit-drawer-lede">Nothing to fix: every name is already right or is left as it is.</span>')
      + button({ kind: 'quiet', size: 'sm', label: 'Cancel', disabled: s.phase === 'fixing', attrs: { 'data-gb-act': 'cancel' } })
      + '</p>';
  } else if (s.phase === 'loading') {
    body = '<p class="kit-drawer-lede" aria-busy="true">Reading the file names…</p>';
  } else if (count > 0) {
    body = drawerGroup({
      label: 'File names',
      rows: [{ icon: 'source', title: plural(count, 'original file name is', 'original file names are') + ' garbled',
        sub: 'an upload read their accents wrongly; free, previewed first, undoable',
        action: { kind: 'secondary', label: FIX_GARBLED_NAMES(count) + '…', id: 'syn-gb-open', attrs: { 'data-gb-act': 'preview' } } }],
    });
  }
  return body ? drawerSection({ label: 'Garbled file names', eyebrow: false, id: 'syn-gb', body }) : '';
}

async function readJson(res) {
  try { return await res.json(); } catch { return null; }
}

/**
 * The Fix request's body: the preview's basis AND its scope. The basis is
 * computed over the plan the preview showed, so a preview limited to one
 * domain (the Health door) must send that domain, or the server recomputes
 * over every domain and refuses the basis as stale (audit F1). PURE.
 */
export function fixBody(domain, basis) {
  return domain ? { basis, domain } : { basis };
}

/**
 * The flow's state and its two requests. `domain` limits the preview to one
 * domain (Health); null = every domain (Backup). onChange() repaints.
 */
export function createGarbledFlow({ domain, count, onChange }) {
  const st = { phase: 'idle', count: Number.isInteger(count) ? count : 0, preview: null, outcome: null, error: null, stale: false };
  const changed = () => { try { onChange(st); } catch { /* the drawer went away */ } };
  async function preview() {
    st.phase = 'loading'; st.error = null; st.stale = false; changed();
    try {
      const res = await fetch('/api/raw-names/preview' + (domain ? '?domain=' + encodeURIComponent(domain) : ''));
      const data = await readJson(res);
      const m = res.ok ? garbledPreviewModel(data) : null;
      if (!m) throw new Error((data && data.error) || 'The file names could not be read.');
      st.preview = m; st.phase = 'preview';
    } catch (e) {
      st.phase = 'error'; st.error = e && e.message ? e.message : 'The file names could not be read.';
    }
    changed();
  }
  async function fix() {
    if (!st.preview || !st.preview.basis || st.phase === 'fixing') return;
    st.phase = 'fixing'; changed();
    try {
      const res = await fetch('/api/raw-names/fix', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fixBody(domain, st.preview.basis)) });
      const data = await readJson(res);
      const words = res.ok ? garbledOutcomeWords(data) : null;
      if (!words) {
        st.phase = 'error';
        st.stale = !!(data && data.code === 'rename-basis-stale');
        st.error = (data && data.error) || 'Nothing was renamed.';
      } else {
        st.phase = 'done'; st.outcome = words; st.count = 0;
      }
    } catch (e) {
      st.phase = 'error'; st.error = e && e.message ? e.message : 'Nothing was renamed.';
    }
    changed();
  }
  return {
    state: st,
    act(a) {
      if (a === 'preview') return preview();
      if (a === 'fix') return fix();
      if (a === 'cancel') { st.phase = 'idle'; st.preview = null; changed(); }
      return null;
    },
  };
}

/** Wire the section's presses under `root` (the drawer). Returns nothing. */
export function wireGarbled(root, flow) {
  if (!root || !flow) return;
  root.querySelectorAll('[data-gb-act]').forEach((b) => {
    b.addEventListener('click', () => { if (!b.disabled) flow.act(b.getAttribute('data-gb-act')); });
  });
}

/** After a repaint, the focus goes to what the phase asks for (never body). */
export function focusGarbled(st) {
  const id = st.phase === 'preview' ? 'syn-gb-fix' : st.phase === 'idle' ? 'syn-gb-open' : null;
  const el = id && typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el && typeof el.focus === 'function') { el.focus(); return true; }
  const t = typeof document !== 'undefined' ? document.getElementById('kit-drawer-title') : null;
  if (t && (!document.activeElement || document.activeElement === document.body)) t.focus();
  return false;
}

/**
 * THE HEALTH DOOR (OQ-5): the same flow in its own drawer, for one domain.
 *   o = { token, domain, count, returnFocusTo, openReader, isCurrentReader, onDone }
 * openReader / isCurrentReader are app.js's, handed in so this module stays
 * importable in Node.
 */
export function openGarbledDrawer(o) {
  let epoch = null;
  const flow = createGarbledFlow({ domain: o.domain, count: o.count, onChange: () => paint(true) });
  function paint(keep) {
    if (epoch !== null && !o.isCurrentReader(epoch)) return;
    epoch = o.openReader(drawerContent({
      kicker: 'original files', brain: 'you', title: 'Garbled file names',
      body: garbledSectionHtml(flow.state),
      returnFocusTo: o.returnFocusTo || null,
    }), o.token);
    if (epoch === -1) return;
    wireGarbled(typeof document !== 'undefined' ? document.getElementById('reader-root') : null, flow);
    if (keep) focusGarbled(flow.state);
    if (flow.state.phase === 'done' && typeof o.onDone === 'function') o.onDone();
  }
  paint(false);
  return flow;
}
