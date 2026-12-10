// views/chat/keep-model.js — KEEP YOUR RESEARCH (CN-26; contract amendment 5,
// package F): the map's Keep ▾ menu, the outcome of saving a research page,
// saved views, and Copy as Markdown.
//
// PURE: no DOM, no fetch, no state. views/chat/map.js draws what this module
// says; scripts/test-map-keep.js runs the same functions in plain Node.
//
// ── ONE WRITE PATH (CN-26.1) ────────────────────────────────────────────────
// "Save to your wiki" is the EXISTING Save to wiki (POST
// /api/compile/conversation → compileConversation → writePage →
// ensurePagesInIndex), with `shape` chosen here: 'research-page' (one summary
// page, the compile ladder's existing summary-only prompt) or 'full' (today's
// compile). Nothing in this module writes; it only words the menu and the
// outcome, and every price it says comes from GET /api/compile/estimate for
// that shape.
//
// ── FREE THINGS ARE SAID FREE ───────────────────────────────────────────────
// Save this view and Copy as Markdown spend nothing and send nothing to a
// model: the menu says "free" beside each, and Copy is built here, on this
// computer, from the conversation already on screen.

/** The research shapes, in the menu's order (the map's default first). */
export const SHAPES = Object.freeze(['research-page', 'full']);

export const KEEP_WORDS = Object.freeze({
  button: 'Save to wiki',
  kicker: 'Save this research',
  save: 'Save to wiki',
  shapes: Object.freeze({
    'research-page': 'One research page',
    full: 'Research page + new topic pages',
  }),
  fullSub: 'may add entity and concept pages',
  view: 'Save this view',
  viewSub: 'the selection, layers and this answer — kept with the conversation',
  views: 'Saved views',
  copy: 'Copy as Markdown',
  copySub: 'questions, answers, sources as [[links]]',
  free: 'free',
  copied: 'Copied to the clipboard',
  copyFailed: 'Could not copy here — select the text in the answer instead',
  viewSaved: 'View saved with this conversation',
  viewFailed: 'Could not save the view',
  viewsFull: 'This conversation already keeps 20 saved views, the most one conversation holds',
  viewMirror: 'This conversation is in a read-only domain: views cannot be saved here',
  noChat: 'Ask a question first: research is kept with its conversation',
  estimating: 'Checking the cost…',
  noEstimate: 'The cost could not be estimated',
  saving: 'Saving…',
  open: 'Open',
  showOnMap: 'Show on the map',
  newTag: 'new',
});

/** "a summary page, linked to the 8 quoted pages" (One research page's line). */
export function researchSub(quoted) {
  const n = Number.isInteger(quoted) && quoted >= 0 ? quoted : 0;
  return n ? 'a summary page, linked to the ' + (n === 1 ? 'quoted page' : n + ' quoted pages') : 'a summary page, linked to its sources';
}

/** "Questions, answers and the pages they used, written into Fermentation and linked to their sources". */
export function saveSub(domainName) {
  return 'Questions, answers and the pages they used, written into ' + (domainName || 'this domain') + ' and linked to their sources';
}

/** The one priced button: "Save to Fermentation". */
export function saveButton(domainName) {
  return 'Save to ' + (domainName || 'your wiki');
}

/**
 * A compile estimate (GET /api/compile/estimate) as the kit's paid price:
 *   → { low, high } | { usd } | 'free' | null
 * null when no price can be read (no estimate, an unpublished price, no
 * provider) — the caller then says so in words and asks before it spends;
 * never "$0".
 */
export function priceOfEstimate(est) {
  const e = est && typeof est === 'object' && est.estimate && typeof est.estimate === 'object' ? est.estimate : null;
  if (!e) return null;
  if (e.costUnknown === 'free-model') return 'free';
  const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  if (e.priceKnown !== true || !ok(e.usdLow) || !ok(e.usdHigh)) return null;
  return e.usdLow === e.usdHigh ? { usd: e.usdHigh } : { low: Math.min(e.usdLow, e.usdHigh), high: Math.max(e.usdLow, e.usdHigh) };
}

/**
 * Fix round A (F3): the fallback rung the estimate names, in v4.13.0's words —
 * "If Gemini "m" is unavailable, The Curator may fall back to Gemini "f",
 * priced $0.75 / $3.75 per 1M input / output tokens." A run that walks the
 * fallback chain bills a DIFFERENT, possibly dearer model, so the priced item
 * says it before the press (a cost is never hidden, never Pro-only). '' when
 * the estimate names no rung (no chain, a server from before v3.72.0) or has
 * no provider to run on.
 */
const PROVIDER_WORDS = Object.freeze({ gemini: 'Gemini', anthropic: 'Claude', openrouter: 'OpenRouter' });
const providerWords = (p) => PROVIDER_WORDS[p] || 'your AI provider';
export function fallbackWords(est) {
  const x = est && typeof est === 'object' ? est : null;
  const e = x && x.estimate && typeof x.estimate === 'object' ? x.estimate : null;
  const fb = e && e.fallback && typeof e.fallback === 'object' && typeof e.fallback.model === 'string' && e.fallback.model ? e.fallback : null;
  if (!fb || e.costUnknown === 'no-provider') return '';
  const model = typeof x.model === 'string' && x.model ? providerWords(x.provider) + ' "' + x.model + '"' : 'your AI model';
  const rate = (n) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null);
  const fin = rate(fb.inPerM);
  const fout = rate(fb.outPerM);
  const priced = fb.free === true ? 'which is free'
    : (fb.priceKnown === true && fin !== null && fout !== null ? 'priced $' + fin + ' / $' + fout + ' per 1M input / output tokens' : 'which has no published price');
  return 'If ' + model + ' is unavailable, The Curator may fall back to ' + providerWords(fb.provider) + ' "' + fb.model + '", ' + priced + '.';
}

/** The basename of a wiki path, as a [[link]] target: "entities/wild-miso.md" → "wild-miso". */
export function slugOf(path) {
  const p = typeof path === 'string' ? path : '';
  const base = p.slice(p.lastIndexOf('/') + 1);
  return base.replace(/\.md$/i, '');
}

/**
 * The outcome card's words (k2), from the compile's `done` event:
 *   o.research    { path, title, linksTo: [path], notLinked: [{ path, reason }] } | null
 *   o.changes     the change records ([{ canonPath, status }])
 *   o.domainName  where it was written
 *   o.brainName   "Your brain" / "Team’s brain"
 *   o.costText    the run's cost ("$0.004") or ''
 *   o.quoted      how many pages the shown answer quoted
 *   o.onMap       the map holds the new page now
 *   o.titleOf     path → title (for the not-linked lines)
 * → { headline, title, links, notLinked: [string], path }
 */
export function outcomeWords(o) {
  const x = o || {};
  const r = x.research && typeof x.research === 'object' ? x.research : null;
  const changes = Array.isArray(x.changes) ? x.changes : [];
  const written = changes.filter((c) => c && (c.status === 'created' || c.status === 'updated')).length || (r ? 1 : 0);
  const headline = 'Saved to ' + (x.domainName || 'your wiki') + (x.brainName ? ' in ' + x.brainName : '') +
    ' · ' + written + (written === 1 ? ' page' : ' pages') + (x.costText ? ' · cost ' + x.costText : '');
  if (!r) return { headline, title: '', links: '', notLinked: [], path: '' };
  const linked = Array.isArray(r.linksTo) ? r.linksTo.filter((p) => typeof p === 'string') : [];
  const nl = Array.isArray(r.notLinked) ? r.notLinked.filter((n) => n && typeof n.path === 'string') : [];
  const quoted = Number.isInteger(x.quoted) && x.quoted >= 0 ? x.quoted : linked.length + nl.length;
  let links;
  if (!linked.length) links = 'Links no page';
  else if (!nl.length && linked.length === quoted) links = 'Links the ' + (quoted === 1 ? 'quoted page' : quoted + ' quoted pages');
  else links = 'Links ' + linked.length + (linked.length === 1 ? ' page' : ' pages');
  const parts = [links, 'added to the index', x.onMap ? 'on the map now' : 'joins the map in a moment'];
  const titleOf = typeof x.titleOf === 'function' ? x.titleOf : (p) => slugOf(p);
  const notLinked = nl.map((n) => (titleOf(n.path) || slugOf(n.path)) + ' is not linked — ' +
    (n.reason === 'not-on-disk' ? 'it is no longer in your wiki' : 'the page did not keep the link'));
  return { headline, title: String(r.title || slugOf(r.path)), links: parts.join(' · '), notLinked, path: String(r.path || '') };
}

/** A saved view's default name: "View 3 · ‹question›" (≤ 80 characters, the route's cap). */
export function viewName(k, question) {
  const q = String(question || '').replace(/\s+/g, ' ').trim();
  const name = 'View ' + k + (q ? ' · ' + q : '');
  return name.length > 80 ? name.slice(0, 79) + '…' : name;
}

/**
 * The list a "Save this view" PUTs (the route takes the WHOLE list): the
 * existing views plus the new one, or null when the chat already holds 20.
 */
export const MAX_VIEWS = 20;
export function viewsWith(existing, view) {
  const list = Array.isArray(existing) ? existing.filter((v) => v && typeof v === 'object') : [];
  if (list.length >= MAX_VIEWS) return null;
  return list.concat([view]);
}

/** One wiki path as a [[link]]. */
const link = (p) => '[[' + slugOf(p) + ']]';

/**
 * COPY AS MARKDOWN (CN-26.3): the conversation as plain markdown — each
 * question (and, for an ask about selected pages, the pages it was asked
 * about), each answer with its `[source: …]` markers as [[links]], each
 * answer's Sources as [[links]], and the current selection as a list. Built
 * on this computer from what is on screen; nothing is sent anywhere.
 *   conv = { title, domainName, messages: [...], selection: [{ path, title }] }
 */
export function copyAsMarkdown(conv) {
  const c = conv && typeof conv === 'object' ? conv : {};
  const out = ['# ' + (String(c.title || '').trim() || 'Conversation')];
  if (c.domainName) out.push('', '_From ' + c.domainName + '_');
  for (const m of Array.isArray(c.messages) ? c.messages : []) {
    if (!m || typeof m !== 'object') continue;
    if (m.role === 'user' && typeof m.content === 'string') {
      out.push('', '## ' + m.content.replace(/\s+/g, ' ').trim());
      const pins = m.pinned && Array.isArray(m.pinned.paths) ? m.pinned.paths.filter((p) => typeof p === 'string') : [];
      if (pins.length) out.push('', '_Asked about ' + pins.length + (pins.length === 1 ? ' page' : ' pages') + ' selected on the map: ' + pins.map(link).join(', ') + '_');
    } else if (m.role === 'assistant' && !m.error && typeof m.content === 'string') {
      const text = m.content.replace(/\[source:\s*([^\]]+?)\s*\]/g, (all, p) => link(p.trim()));
      out.push('', text.trim());
      const pages = Array.isArray(m.citedPages) ? m.citedPages : Array.isArray(m.citations) ? m.citations : [];
      const uniq = [...new Set(pages.filter((p) => typeof p === 'string' && p))];
      if (uniq.length) out.push('', 'Cited pages: ' + uniq.map(link).join(' · '));
    }
  }
  const sel = Array.isArray(c.selection) ? c.selection.filter((s) => s && typeof s.path === 'string') : [];
  if (sel.length) {
    out.push('', '## Selection', '');
    for (const s of sel) out.push('- ' + link(s.path) + (s.title && s.title !== slugOf(s.path) ? ' — ' + s.title : ''));
  }
  return out.join('\n') + '\n';
}
