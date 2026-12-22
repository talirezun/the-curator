// views/domain/source-texts.js — KEEP THE FULL TEXT of sources added earlier (v4.22.0).
//
// The quiet row under a domain's Health list ("134 sources have no full text kept ·
// Keep… · free", health-page.js sourceTextsRow) opens this drawer. The shape of
// published-dates.js: opening it reads the PREVIEW (GET /api/source-texts/preview, which
// reads every original on this computer, so the number and the size are the real ones),
// and only the ONE primary sends POST /api/source-texts/keep with the preview's basis.
// It says before the press that the text goes to GitHub with Backup. The outcome stays on
// screen in both modes (data-never-pro) with its undo pointer.
//
// sourceTextsSectionHtml is PURE (scripts/test-source-texts.js renders it in Node).

import { drawerSection, drawerGroup, drawerContent } from '../../shared/drawer.js';
import { button } from '../../shared/button.js';
import { notice } from '../../shared/notice.js';
import { fmtSize } from '../../shared/format.js';

const plural = (k, one, many) => k + ' ' + (k === 1 ? one : many);
const str = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');

/** Why a source is not in the list, in words (the server's `reason` codes). */
export const SKIP_WORDS = Object.freeze({
  'not-on-this-computer': 'its original is not on this computer; the computer that added it can keep the text',
  'no-text': 'its original holds no text that can be read',
  'too-large': 'its text is too large to keep',
});

/** The preview as the drawer draws it, or null when the reply is not one. */
export function sourceTextsModel(data) {
  if (!data || data.ok !== true || !Array.isArray(data.items) || !Array.isArray(data.skipped) || !Array.isArray(data.gone)) return null;
  return {
    items: data.items.filter((i) => i && typeof i.path === 'string' && Number.isFinite(i.bytes)).map((i) => ({ path: str(i.path), source: str(i.source), bytes: i.bytes })),
    skipped: data.skipped.filter((s) => s && typeof s.path === 'string').map((s) => ({ source: str(s.source) || str(s.path), why: SKIP_WORDS[s.reason] || 'left out' })),
    gone: data.gone.filter((g) => g && typeof g.name === 'string').map((g) => ({ name: str(g.name), path: str(g.path) })),
    basis: typeof data.basis === 'string' && /^kt-[0-9a-f]{40}$/.test(data.basis) ? data.basis : null,
  };
}

/** The ONE primary's words. */
export function pressWords(keep, remove) {
  if (!keep) return 'Remove ' + plural(remove, 'text', 'texts');
  return 'Keep the full text of ' + plural(keep, 'source', 'sources') + (remove ? ', remove ' + remove : '');
}

/** The outcome's words from POST /keep's reply, or null when it is not one. */
export function outcomeWords(res) {
  if (!res || res.ok !== true || !Number.isInteger(res.kept) || !Number.isInteger(res.removed)) return null;
  if (!res.kept && !res.removed) return { title: 'Nothing was changed.', line: 'There was nothing left to keep.', kept: 0, removed: 0 };
  const t = [res.kept ? 'Kept the full text of ' + plural(res.kept, 'source', 'sources') : '', res.removed ? (res.kept ? 'removed ' : 'Removed ') + plural(res.removed, 'text', 'texts') : ''].filter(Boolean).join(', ');
  return { title: t + '.', line: 'Undo it for 30 days in Wiki health › Recent changes, on this computer.', kept: res.kept, removed: res.removed };
}

/** The drawer's body. st = { phase: 'loading'|'preview'|'keeping'|'done'|'error', preview, skip, outcome, error, stale } */
export function sourceTextsSectionHtml(st) {
  const s = st || {};
  let body = '';
  if (s.phase === 'done' && s.outcome) {
    body = '<div data-never-pro>' + notice({ tone: 'info', title: s.outcome.title, line: s.outcome.line }) + '</div>';
  } else if (s.phase === 'error') {
    body = '<div data-never-pro>' + notice({
      tone: 'error', title: s.stale ? 'Something changed since the preview.' : 'The texts could not be kept.',
      line: s.stale ? 'Nothing was changed. Check again to see the list as it is now.' : (s.error || 'Nothing was changed.'),
      actions: [{ label: 'Check again', attrs: { 'data-st-act': 'preview' } }],
    }) + '</div>';
  } else if ((s.phase === 'preview' || s.phase === 'keeping') && s.preview) {
    const p = s.preview;
    const skip = s.skip instanceof Set ? s.skip : new Set();
    const busy = s.phase === 'keeping';
    const toggle = (id) => (busy ? undefined : { label: skip.has(id) ? 'Put back' : 'Leave out', kind: 'secondary', attrs: { 'data-st-toggle': id } });
    const item = (i) => ({ kind: skip.has(i.path) ? 'off' : 'ready', title: i.source || i.path, sub: (skip.has(i.path) ? 'left out by you · ' : '') + fmtSize(i.bytes), action: toggle(i.path) });
    const gone = (g) => ({ kind: skip.has(g.name) ? 'off' : 'ready', title: g.path, sub: (skip.has(g.name) ? 'left out by you · ' : '') + 'this summary is gone, its text is still here', action: toggle(g.name) });
    const keep = p.items.filter((i) => !skip.has(i.path));
    const remove = p.gone.filter((g) => !skip.has(g.name)).length;
    const size = fmtSize(keep.reduce((n, i) => n + i.bytes, 0));
    // What it does and where it goes, before the list and before the press.
    body = (p.items.length
      ? '<p class="kit-drawer-lede"><strong>' + plural(keep.length, 'source', 'sources') + ' · ' + size + ' · goes to your GitHub with Backup.</strong> '
        + 'A page is a selection. With the full text beside it, Ask and your agents also find what no page says. Free, no AI. The original files stay on this computer.</p>' : '')
      + (keep.length || remove
        ? '<p class="syn-gb-acts">' + button({ kind: 'primary', size: 'sm', label: busy ? 'Keeping…' : pressWords(keep.length, remove), disabled: busy, id: 'yh-st-keep', attrs: { 'data-st-act': 'keep' } }) + '</p>'
        : '<p class="kit-drawer-lede">Nothing to keep here.</p>')
      + (p.items.length ? drawerGroup({ label: 'To keep · ' + keep.length, rows: p.items.map(item) }) : '')
      + (p.gone.length ? drawerGroup({ label: 'To remove · ' + remove, rows: p.gone.map(gone) }) : '')
      + (p.skipped.length ? drawerGroup({ label: 'Not possible here · ' + p.skipped.length, rows: p.skipped.map((x) => ({ kind: 'off', title: x.source, sub: x.why })) }) : '')
      + '<p class="kit-drawer-lede">Undo it for 30 days in Wiki health › Recent changes. What Backup has already sent stays in GitHub’s history.</p>';
  } else {
    body = '<p class="kit-drawer-lede" aria-busy="true">Reading the originals on this computer…</p>';
  }
  return drawerSection({ label: 'Full text of sources', eyebrow: false, id: 'yh-st', body });
}

const readJson = async (res) => { try { return await res.json(); } catch { return null; } };

/** The flow's state and its two requests for ONE domain. onChange() repaints. */
export function createSourceTextsFlow({ domain, onChange, fetchImpl }) {
  const f = fetchImpl || ((...a) => fetch(...a));
  const st = { phase: 'loading', preview: null, skip: new Set(), outcome: null, error: null, stale: false };
  const changed = () => { try { onChange(st); } catch { /* the drawer went away */ } };
  const failed = (why, stale = false) => { st.phase = 'error'; st.error = why; st.stale = stale; };
  async function preview() {
    st.phase = 'loading'; st.error = null; st.stale = false; changed();
    try {
      const res = await f('/api/source-texts/preview?domain=' + encodeURIComponent(domain));
      const data = await readJson(res);
      const m = res.ok ? sourceTextsModel(data) : null;
      if (m) { st.preview = m; st.skip = new Set(); st.phase = 'preview'; } else failed((data && data.error) || 'The sources could not be read.');
    } catch { failed('The sources could not be read.'); }
    changed();
  }
  async function keep() {
    if (!st.preview || !st.preview.basis || st.phase !== 'preview') return;
    st.phase = 'keeping'; changed();
    try {
      const res = await f('/api/source-texts/keep', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ domain, basis: st.preview.basis, skip: [...st.skip] }) });
      const data = await readJson(res);
      const words = res.ok ? outcomeWords(data) : null;
      if (words) { st.phase = 'done'; st.outcome = words; } else failed((data && data.error) || 'Nothing was changed.', !!(data && data.code === 'basis-stale'));
    } catch { failed('The Curator did not answer. Check again to see what was kept.'); }
    changed();
  }
  return {
    state: st,
    act: (a) => (a === 'preview' ? preview() : a === 'keep' ? keep() : null),
    toggle(id) {
      if (st.phase !== 'preview') return;
      if (st.skip.has(id)) st.skip.delete(id); else st.skip.add(id);
      changed();
    },
  };
}

/** THE HEALTH DOOR. o = { token, domain, returnFocusTo, openReader, isCurrentReader, onDone(outcome) } */
export function openSourceTextsDrawer(o) {
  let epoch = null;
  let told = false;
  const flow = createSourceTextsFlow({ domain: o.domain, onChange: () => paint(true) });
  function paint(again) {
    if (epoch !== null && !o.isCurrentReader(epoch)) return;
    const active = again && document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute('data-st-toggle') : null;
    epoch = o.openReader(drawerContent({
      kicker: 'sources', brain: 'you', title: 'Keep the full text',
      body: sourceTextsSectionHtml(flow.state), returnFocusTo: o.returnFocusTo || null,
    }), o.token);
    if (epoch === -1) return;
    const root = document.getElementById('reader-root');
    if (root) {
      root.querySelectorAll('[data-st-toggle]').forEach((b) => b.addEventListener('click', () => flow.toggle(b.getAttribute('data-st-toggle'))));
      root.querySelectorAll('[data-st-act]').forEach((b) => b.addEventListener('click', () => { if (!b.disabled) flow.act(b.getAttribute('data-st-act')); }));
    }
    // After a repaint the focus is where the person was, never on the page's body.
    if (again) {
      const same = active && root ? [...root.querySelectorAll('[data-st-toggle]')].find((b) => b.getAttribute('data-st-toggle') === active) : null;
      const el = same || (flow.state.phase === 'preview' && document.getElementById('yh-st-keep')) || document.getElementById('kit-drawer-title');
      if (el && typeof el.focus === 'function') el.focus();
    }
    if (flow.state.phase === 'done' && !told && typeof o.onDone === 'function') { told = true; o.onDone(flow.state.outcome); }
  }
  paint(false);
  flow.act('preview');
  return flow;
}
