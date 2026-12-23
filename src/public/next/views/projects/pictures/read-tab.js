// views/projects/pictures/read-tab.js — PRO'S PROJECT PAGE, the tab WHAT THEY READ (v4.22.0's picture, back in v4.24.0 as in
// the owner's picture of 2026-12-23): what an agent is handed at its start, part by part, to scale and in tokens, and
// how little of its memory that is. Each part is a press to the thing itself. The figures are read-model.js
// pictureModel()'s, the panels read-wire.js's: one answer with Default's panel "How much they read". DOM-FREE.

import { button, infoTip } from '../../../shared/button.js';
import { segmented } from '../../../shared/tabs.js';
import { notice } from '../../../shared/notice.js';
import { icon } from '../../../shared/icons.js';
import { fmtCount, fmtTokens } from '../../../shared/format.js';
import { skeletonRows } from '../../../shared/skeleton.js';
import { optionButton } from '../../setup/page.js';
import { CHANGE_WINDOW, docsOf, startOf, brainsOf, ownPartLine, shareNow } from '../read-model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = { framing: 'info', brief: 'markdown', plan: 'project', handoff: 'handoff', journal: 'clock', index: 'page', read: 'page' };
/** What a part opens: a panel of read-wire.js, or one of the page. The Curator's own guide is nobody's to change. */
const OPENS = { brief: 'brief', index: 'documents', read: 'documents' };
const PAGE_OPENS = { plan: 'spec', handoff: 'note:latest', journal: 'history' };
const NAMES = { handoff: 'Last handoff', journal: 'Headlines of recent saves' };

/** m = { ss, picture: pictureModel()|null, read, settings, stats, error, readonly } */
export function readTabHtml(m) {
  const p = m.picture;
  const head = '<div class="prj-eyebrow-bar"><h2 class="prj-eyebrow" id="prj-read-h">What an agent gets at its start</h2>' + infoTip({ id: 'rd-start-info', key: 'context.session-start' }) + '</div>';
  if (!p) return '<section aria-labelledby="prj-read-h">' + head + (m.error ? notice({ tone: 'error', title: 'What an agent harness reads could not be measured.', line: String(m.error) }) : '<div class="prj-card pp-read" aria-busy="true">' + skeletonRows(5) + '<span class="visually-hidden">Measuring what an agent harness reads…</span></div>') + '</section>';
  const docs = docsOf(m.read); const when = docs.filter((d) => startOf(d) === 'on-request');
  const always = docs.filter((d) => startOf(d) === 'read-first');
  const max = Math.max(...p.parts.map((x) => x.tokens));
  const words = m.read && m.read.brief && m.read.brief.present ? String(m.read.brief.text || '').split(/\s+/).filter(Boolean).length : 0;
  const bar = (t) => '<svg class="pp-bar" viewBox="0 0 100 3" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect width="' + Math.max(0.6, (t / max) * 100).toFixed(1) + '" height="3"/></svg>';
  const line = (o) => (o.act ? optionButton({ cls: 'pp-part' + (o.cls || ''), id: 'prj-part-' + o.key, inner: o.inner, extra: o.act }) : '<div class="pp-part is-still' + (o.cls || '') + '">' + o.inner + '</div>');
  // The list of the others is the same documents as "only when needed" below it: pressed there, once.
  const act = (k) => (k === 'index' && when.length ? '' : OPENS[k] ? ' data-prj-part="' + OPENS[k] + '" aria-haspopup="dialog"' : PAGE_OPENS[k] ? ' data-kit-row-open="' + PAGE_OPENS[k] + '" aria-haspopup="dialog"' : '');
  const inner = (ic, name, sub, right, b) => icon(ic, { size: 16 }) + '<strong>' + esc(name) + '</strong><span class="pp-part-s">' + esc(sub) + '</span><em>' + esc(right) + '</em>' + (b || '');
  const parts = p.parts.map((x) => line({ key: x.key, act: act(x.key), cls: ' is-' + x.tone, inner: inner(ICON[x.key] || 'page', NAMES[x.key] || x.label,
    x.key === 'brief' && words ? 'your standing instructions, ' + fmtCount(words) + ' words' : x.key === 'read' ? always.map((d) => d.title || d.slug).slice(0, 3).join(', ') : '', '≈ ' + String(fmtTokens(x.tokens)).replace(/^≈\s*/, ''), bar(x.tokens)) })).join('');
  const later = when.reduce((t, d) => t + (Number.isInteger(d.bytes) ? d.bytes : 0), 0);
  const brains = brainsOf(m.read, { stats: m.stats, readonlyDomains: m.readonlyDomains });
  const needed = (when.length ? line({ key: 'when', act: ' data-prj-part="documents" aria-haspopup="dialog"', cls: ' is-when', inner: inner('page', fmtCount(when.length) + (when.length === 1 ? ' document' : ' documents'), 'read only if an agent asks', '≈ ' + String(fmtTokens(Math.round(later / 4))).replace(/^≈\s*/, '') + ' more') }) : '')
    + (brains.length ? line({ key: 'brains', act: ' data-prj-part="brains" aria-haspopup="dialog"', cls: ' is-when', inner: inner('you', (brains.length === 1 ? 'Your brain: ' : fmtCount(brains.length) + ' domains: ') + brains.map((b) => b.name).join(', '), 'searched when a task needs it', '') }) : '');
  const share = shareNow({ settings: m.settings, ss: m.ss });
  const pct = (t) => Math.max(0.8, Math.min(100, (t / p.windowTokens) * 100)).toFixed(1);
  const left = p.windowTokens - p.total - (share || 0);
  const mem = '<div class="pp-mem"><strong>An agent’s memory, ' + esc(p.windowName) + ' tokens</strong><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="is-start" x="0" width="100" y="' + (100 - pct(p.total)) + '" height="' + pct(p.total) + '"/>'
    + (share ? '<rect class="is-share" x="0" width="100" y="' + Math.max(0, 100 - pct(p.total) - pct(share)) + '" height="' + pct(share) + '"/>' : '') + '</svg>'
    + '<p class="pp-mem-left">' + (left > 0 ? '<b>≈ ' + esc(String(fmtTokens(left)).replace(/^≈\s*/, '')) + '</b> left for the work' : '<b>does not fit</b>') + '</p>'
    + '<p><i class="is-start" aria-hidden="true"></i>read at the start: <b>' + esc(p.tokens.replace(/^≈\s*/, '≈ ')) + '</b>, ' + esc(p.share) + '</p>' + (share ? '<p><i class="is-share" aria-hidden="true"></i>the agent’s own share, by your estimate ≈ ' + esc(String(fmtTokens(share)).replace(/^≈\s*/, '')) + '</p>' : '') + '</div>';
  const quiet = ownPartLine(m.ss);
  // The sizes the picture offers; a fifth (this computer's own setting) is behind "Change…".
  const sizes = p.chips.slice(0, 4).concat(p.chips.slice(4).filter((c) => c.on)).slice(-4);
  return '<section aria-labelledby="prj-read-h">' + head + (p.overLine ? notice({ tone: 'attention', title: 'The start does not fit this window.', line: p.overLine }) : '')
    + '<div class="prj-card pp-read"><div class="pp-read-main"><div><h3 class="pp-h">Always read, at the start</h3><div class="pp-parts">' + parts + '</div>' + (needed ? '<h3 class="pp-h">Only when needed</h3><div class="pp-parts">' + needed + '</div>' : '') + '</div>' + mem + '</div>'
    + (quiet ? '<p class="prj-sub pp-read-q">' + esc(quiet) + '</p>' : '')
    + '<div class="pp-foot"><span class="prj-sub">Context window</span>' + segmented({ id: 'prj-window', label: 'Context window, in tokens', items: sizes.map((c) => ({ id: c.id, label: c.label })), active: String(p.windowTokens) })
    + (m.readonly ? '' : button({ kind: 'quiet', size: 'sm', label: CHANGE_WINDOW, id: 'prj-read-budget', attrs: { 'data-prj-part': 'budget' } })
      + '<span class="pp-foot-r">' + button({ kind: 'secondary', size: 'sm', label: 'Edit the brief', id: 'prj-read-brief', attrs: { 'data-prj-part': 'brief-edit' } }) + button({ kind: 'secondary', size: 'sm', label: 'Add a document…', id: 'prj-read-doc', attrs: { 'data-prj-part': 'doc-add' } }) + button({ kind: 'secondary', size: 'sm', label: 'Add a brain…', id: 'prj-read-brain', attrs: { 'data-prj-part': 'brain-add' } }) + '</span>') + '</div></div></section>';
}
