// views/domain/published-dates.js — ADD PUBLICATION DATES (F4 B, 2026-12-08).
//
// The quiet row under a domain's Health list ("12 summaries state when they
// were published · Add… · free", health-page.js publishedRow) opens this
// drawer. The same shape as the garbled-names door (views/sync/garbled.js,
// v4.12.0 C-12 / OQ-5): never automatic; opening the drawer reads the PREVIEW
// (GET /api/published-dates/preview?domain=) — each summary, the date, the
// exact line it came from, and every summary left out with its reason — and
// only the ONE primary "Add N dates" sends POST /api/published-dates/fix with
// the preview's `basis` (a basis that moved is refused by the server, 409
// basis-stale, and said here with Check again). The outcome stays on screen in
// both modes (data-never-pro) with its undo pointer: Wiki health › Recent
// changes, 30 days, this computer. Pro may also show the basis (data-pro-drawn).
//
// publishedSectionHtml is PURE (scripts/test-published-dates-row.js renders it
// in Node); createPublishedFlow does the two requests; openPublishedDrawer is
// the Health door. Every page name, date and line is escaped by the kit parts
// (drawerGroup, notice, drawerSection).

import { drawerSection, drawerGroup, drawerContent } from '../../shared/drawer.js';
import { button } from '../../shared/button.js';
import { notice } from '../../shared/notice.js';
import { proDrawnAttr } from '../../shared/pro.js';

const plural = (k, one, many) => k + ' ' + (k === 1 ? one : many);

/** The ONE primary's words. */
export const ADD_DATES = (n) => 'Add ' + plural(n, 'date', 'dates');

/** Why a summary is left out, in words (the server's `reason` codes). */
export const SKIP_WORDS = Object.freeze({
  ambiguous: 'left out: its text gives more than one date',
  'no-frontmatter': 'left out: the page has no front matter to add the date to',
  'outside-wiki': 'left out: its file is outside the knowledge folder (a linked folder or file), so it is never read or changed',
  'domain-busy': 'left out for now: this domain is busy; check again in a moment',
});

function str(v, max = 600) { return typeof v === 'string' ? v.slice(0, max) : ''; }

/**
 * The preview as the drawer draws it, or null when the reply is not one.
 *   { items: [{ path, date, text, viaSupplement }], skipped: [{ path, why, lines }], fixable, basis }
 */
export function publishedPreviewModel(data) {
  if (!data || data.ok !== true || !Array.isArray(data.items) || !Array.isArray(data.skipped)) return null;
  const items = data.items.filter((i) => i && typeof i.path === 'string' && typeof i.date === 'string')
    .map((i) => ({ path: str(i.path, 300), date: str(i.date, 10), text: str(i.text), viaSupplement: typeof i.from === 'string' && i.from !== i.path }));
  const skipped = data.skipped.filter((s) => s && typeof s.path === 'string')
    .map((s) => ({ path: str(s.path, 300), why: SKIP_WORDS[s.reason] || 'left out', lines: Array.isArray(s.lines) ? s.lines.filter((l) => typeof l === 'string').slice(0, 4).map((l) => str(l, 300)) : [] }));
  const basis = typeof data.basis === 'string' && /^pd-[0-9a-f]{40}$/.test(data.basis) ? data.basis : null;
  return { items, skipped, fixable: items.length, basis };
}

/** The outcome's words from POST /fix's reply, or null when it is not one. */
export function publishedOutcomeWords(res) {
  if (!res || res.ok !== true || !Number.isInteger(res.added) || res.added < 0) return null;
  if (res.added === 0) return { tone: 'info', added: 0, title: 'Nothing was added.', line: 'No summary needed a date any more.' };
  return {
    tone: 'info', added: res.added,
    title: 'Added ' + plural(res.added, 'publication date', 'publication dates') + '.',
    line: 'Each listed summary got one line, published: …, and nothing else changed. Undo it for 30 days in Wiki health › Recent changes, on this computer.',
  };
}

/**
 * The drawer's body. st = { phase: 'loading'|'preview'|'fixing'|'done'|'error',
 *   preview (publishedPreviewModel), outcome, error, stale, pro }
 */
export function publishedSectionHtml(st) {
  const s = st || {};
  let body = '';
  if (s.phase === 'done' && s.outcome) {
    body = '<div data-never-pro>' + notice({ tone: s.outcome.tone || 'info', title: s.outcome.title, line: s.outcome.line }) + '</div>';
  } else if (s.phase === 'error') {
    body = '<div data-never-pro>' + notice({
      tone: 'error', title: s.stale ? 'Something changed since the preview.' : 'The dates could not be added.',
      line: s.stale ? 'Nothing was changed. Check again to see the list as it is now.' : (s.error || 'Nothing was changed.'),
      actions: [{ label: 'Check again', attrs: { 'data-pd-act': 'preview' } }],
    }) + '</div>';
  } else if ((s.phase === 'preview' || s.phase === 'fixing') && s.preview) {
    const p = s.preview;
    const skip = s.skip instanceof Set ? s.skip : new Set();
    const busy = s.phase === 'fixing';
    const toggle = (it, label) => busy ? undefined : { label, kind: 'secondary', attrs: { 'data-pd-toggle': it.path } };
    const keep = p.items.filter((it) => !skip.has(it.path));
    const dropped = p.items.filter((it) => skip.has(it.path));
    const sub = (it) => it.date + ' · “' + it.text + '”' + (it.viaSupplement ? ' · from its Key Facts supplement' : '');
    const rows = keep.map((it) => ({ kind: 'ready', title: it.path, sub: sub(it), action: toggle(it, 'Leave out') }));
    const mine = dropped.map((it) => ({ kind: 'off', title: it.path, sub: 'left out by you · ' + sub(it), action: toggle(it, 'Put back') }));
    const skipped = p.skipped.map((it) => ({
      kind: 'off', title: it.path,
      sub: it.why + (it.lines.length ? ' · “' + it.lines.join('” · “') + '”' : ''),
    }));
    const n = keep.length;
    body = (rows.length ? drawerGroup({ label: 'Dates to add · ' + rows.length, rows }) : '')
      + (mine.length ? drawerGroup({ label: 'Left out by you · ' + mine.length, rows: mine }) : '')
      + (skipped.length ? drawerGroup({ label: 'Left out · ' + skipped.length, rows: skipped }) : '')
      + '<p class="kit-drawer-lede">Writes one line, published: …, into each listed summary’s front matter and changes nothing else. Free, no AI. '
      + 'Ask then dates these summaries by when they were published, not by when they were added. Undo it for 30 days in Wiki health › Recent changes, on this computer.</p>'
      + (s.pro && p.basis ? '<p class="kit-drawer-lede"' + proDrawnAttr() + '>Preview ' + p.basis + '</p>' : '')
      + '<p class="syn-gb-acts">'
      + (n > 0
        ? button({ kind: 'primary', size: 'sm', label: s.phase === 'fixing' ? 'Adding…' : ADD_DATES(n), disabled: s.phase === 'fixing', id: 'yh-pd-fix', attrs: { 'data-pd-act': 'fix' } })
        : '<span class="kit-drawer-lede">' + (p.items.length ? 'Nothing to add: every date was left out.' : 'Nothing to add: no summary’s text states a date that is not recorded yet.') + '</span>')
      + '</p>';
  } else {
    body = '<p class="kit-drawer-lede" aria-busy="true">Reading the summaries…</p>';
  }
  return drawerSection({ label: 'Publication dates', eyebrow: false, id: 'yh-pd', body });
}

async function readJson(res) {
  try { return await res.json(); } catch { return null; }
}

/** The flow's state and its two requests for ONE domain. onChange() repaints. */
export function createPublishedFlow({ domain, pro = false, onChange, fetchImpl }) {
  const f = fetchImpl || ((...a) => fetch(...a));
  const st = { phase: 'loading', preview: null, skip: new Set(), outcome: null, error: null, stale: false, pro: pro === true };
  const changed = () => { try { onChange(st); } catch { /* the drawer went away */ } };
  async function preview() {
    st.phase = 'loading'; st.error = null; st.stale = false; changed();
    try {
      const res = await f('/api/published-dates/preview?domain=' + encodeURIComponent(domain));
      const data = await readJson(res);
      const m = res.ok ? publishedPreviewModel(data) : null;
      if (!m) throw new Error((data && data.error) || 'The summaries could not be read.');
      st.preview = m; st.skip = new Set(); st.phase = 'preview';
    } catch (e) {
      st.phase = 'error'; st.error = e && e.message ? e.message : 'The summaries could not be read.';
    }
    changed();
  }
  async function fix() {
    if (!st.preview || !st.preview.basis || st.phase === 'fixing') return;
    st.phase = 'fixing'; changed();
    try {
      const res = await f('/api/published-dates/fix', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain, basis: st.preview.basis, skip: [...st.skip] }) });
      const data = await readJson(res);
      const words = res.ok ? publishedOutcomeWords(data) : null;
      if (!words) {
        st.phase = 'error';
        st.stale = !!(data && data.code === 'basis-stale');
        st.error = (data && data.error) || 'Nothing was changed.';
      } else {
        st.phase = 'done'; st.outcome = words;
      }
    } catch (e) {
      st.phase = 'error'; st.error = e && e.message ? e.message : 'Nothing was changed.';
    }
    changed();
  }
  return {
    state: st,
    act(a) {
      if (a === 'preview') return preview();
      if (a === 'fix') return fix();
      return null;
    },
    toggle(path) {
      if (st.phase !== 'preview' || !st.preview || !st.preview.items.some((i) => i.path === path)) return;
      if (st.skip.has(path)) st.skip.delete(path); else st.skip.add(path);
      changed();
    },
  };
}

/** Wire the section's presses under `root` (the drawer). */
export function wirePublished(root, flow) {
  if (!root || !flow) return;
  root.querySelectorAll('[data-pd-toggle]').forEach((b) => {
    b.addEventListener('click', () => { if (!b.disabled) flow.toggle(b.getAttribute('data-pd-toggle')); });
  });
  root.querySelectorAll('[data-pd-act]').forEach((b) => {
    b.addEventListener('click', () => { if (!b.disabled) flow.act(b.getAttribute('data-pd-act')); });
  });
}

/** After a repaint, the focus goes where the phase asks (never body). */
function focusPublished(st) {
  const el = st.phase === 'preview' && typeof document !== 'undefined' ? document.getElementById('yh-pd-fix') : null;
  if (el && typeof el.focus === 'function') { el.focus(); return; }
  const t = typeof document !== 'undefined' ? document.getElementById('kit-drawer-title') : null;
  if (t && (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected)) t.focus();
}

/**
 * THE HEALTH DOOR: the drawer for one domain, the preview read on opening.
 *   o = { token, domain, pro, returnFocusTo, openReader, isCurrentReader, onDone(outcome) }
 * openReader / isCurrentReader are app.js's, handed in so this module stays
 * importable in Node.
 */
export function openPublishedDrawer(o) {
  let epoch = null;
  let told = false;
  const flow = createPublishedFlow({ domain: o.domain, pro: o.pro === true, onChange: () => paint(true) });
  function paint(keep) {
    if (epoch !== null && !o.isCurrentReader(epoch)) return;
    epoch = o.openReader(drawerContent({
      kicker: 'summaries', brain: 'you', title: 'Add publication dates',
      body: publishedSectionHtml(flow.state),
      returnFocusTo: o.returnFocusTo || null,
    }), o.token);
    if (epoch === -1) return;
    wirePublished(typeof document !== 'undefined' ? document.getElementById('reader-root') : null, flow);
    if (keep) focusPublished(flow.state);
    if (flow.state.phase === 'done' && !told && typeof o.onDone === 'function') { told = true; o.onDone(flow.state.outcome); }
  }
  paint(false);
  flow.act('preview');
  return flow;
}
