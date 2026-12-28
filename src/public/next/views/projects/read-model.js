/**
 * views/projects/read-model.js — WHAT THEY READ, the words and numbers
 * (v4.13.0, package P4; owner N-14 … N-17). Pure: no DOM, no fetch, no clock
 * (every `now` is passed in), so scripts/test-what-they-read.js drives it.
 *
 * Two parts of a project's page (v4.23.0, no tab of its own any more):
 *
 *   1. THE TILES on the page — Brief · Plan (while one agent plans) · documents ·
 *      domains · Add — each opening its panel on the right (tilesModel).
 *   2. THE PICTURE, in the panel behind "How much they read": the start drawn TO SCALE
 *      against a window, then enlarged into its parts. It is the REAL
 *      `get_project_context` reply, measured by `GET …/session-start`.
 *
 * Sizes are said in WORDS (≈ tokens × 0.75); the picture's head says the tokens too.
 * A start that does not fit its window and documents over their budget are needs of the
 * page itself (views/memory.js prjKitNeeds).
 */

import { fmtCount, fmtTokens, fmtAgeSkew as fmtAge } from '../../shared/format.js';
import { formatTokens } from '../../shared/bucket.js';
// v4.13.0 (N-9): What they read's own over-the-window sentence — "session" leaves
// Agents' brain; shared/bucket.js's meter keeps its pinned v3.70.0 words.
const overWindowSentence = (over) => 'Over the window by ≈' + formatTokens(over) + ' tokens when an agent harness starts.';
import { wordsOfTokens } from './model.js';
import { sourcesOf, sourcesStripModel } from '../../shared/foundations-sources.js';
import { FOUNDATIONAL, BRAINS_ROW, ADD_A_DOCUMENT, ADD_A_BRAIN, FIT_TO_BUDGET, ASK_AGENT_DRAFT, PLAN_ROW, PHONE_AND_WEB } from '../../shared/words.js';

export { FOUNDATIONAL, BRAINS_ROW, ADD_A_DOCUMENT, ADD_A_BRAIN, FIT_TO_BUDGET, ASK_AGENT_DRAFT };

const isStr = (v) => typeof v === 'string' && v.length > 0;
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : (many || one + 's'));

/** The tiles that open a panel, in order (`plan` only while one agent plans). Ids are stable: the e2e and the selection key on them. */
export const ROW_IDS = Object.freeze(['brief', 'plan', 'documents', 'brains']);
export const ROW_TITLES = Object.freeze({ brief: 'Brief', plan: PLAN_ROW, documents: FOUNDATIONAL, brains: BRAINS_ROW });

/** The windows a picture can be drawn against (the chips). */
export const WINDOW_CHOICES = Object.freeze([200000, 400000, 1000000]);
/** The picker's link in the picture's head (N-14: "Adjust…" → the picture's own words, m6). */
export const CHANGE_WINDOW = 'Change window or budget…';

/** The brief's on-screen size limit and the route's: the store's MAX_BRIEF_BODY_BYTES (the largest body it keeps whole). NEVER a second cap. */
export const BRIEF_LIMIT_BYTES = 32479; // = working-state.js MAX_BRIEF_BODY_BYTES (audit F2; test-md-editor §7 pins equality)

/** The parts of the start, by the session-start route's layer keys (m6's words). */
export const PARTS = Object.freeze({
  framing: Object.freeze({ label: 'The Curator’s guide', sub: 'how to use The Curator', tone: 'neutral' }),
  brief: Object.freeze({ label: 'Brief', sub: 'your standing instructions', tone: 'brain' }),
  plan: Object.freeze({ label: PLAN_ROW, sub: 'the goal, the decisions, the tasks and who plans', tone: 'off' }),
  handoff: Object.freeze({ label: 'Latest handoff', sub: 'where the last agent stopped', tone: 'brain-soft' }),
  journal: Object.freeze({ label: 'Recent saves (headlines)', sub: 'one line per save', tone: 'brain-dim' }),
  index: Object.freeze({ label: 'List of the other documents', sub: 'so an agent can ask for one', tone: 'neutral' }),
  read: Object.freeze({ label: 'foundational document', sub: 'always read, within the reading budget', tone: 'off' }),
});

/** The read-first vocabulary on screen (on-disk values unchanged). */
export const START_WORDS = Object.freeze({ 'read-first': 'Always read', 'on-request': 'When needed', 'not-at-start': 'Hidden' });
export const START_HINTS = Object.freeze({
  'read-first': 'Handed to every agent harness when it starts.',
  'on-request': 'Listed; an agent opens it by name when the task needs it.',
  'not-at-start': 'Kept, but not listed at the start.',
});

/** The reading budget's preset names (the route's ladder carries the bytes). */
export const BUDGET_WORDS = Object.freeze({
  'index-only': 'Nothing read at the start', lean: 'Lean', standard: 'Standard', deep: 'Deep', large: 'Large', 'extra-large': 'Extra large', max: 'Max',
});
/** The agent harness's own share — the owner's estimate, never measured. */
export const SHARE_PRESETS = Object.freeze([
  Object.freeze({ tokens: 20000, label: 'Light' }),
  Object.freeze({ tokens: 50000, label: 'Typical' }),
  Object.freeze({ tokens: 120000, label: 'Heavy' }),
]);
export const SHARE_LABEL = 'Your agent harness’s share';

/** "≈15,300 words" for a token figure (principle 7: no token arithmetic). */
export function sayTokens(tokens) {
  const t = Number.isFinite(tokens) && tokens > 0 ? tokens : 0;
  return '≈' + fmtCount(wordsOfTokens(t)) + ' words';
}
/** The same figure in tokens, for the one place that says both. */
export const inTokens = (tokens) => fmtTokens(Number.isFinite(tokens) && tokens > 0 ? tokens : 0) + ' tokens';
/** A window's name: "200k", "1M" (the chips' words). */
export function windowWord(tokens) {
  return String(fmtTokens(tokens)).replace(/^≈/, '');
}
/** A share of the window: "2.0%" ("<0.1%" for a sliver, never "0.0%"). */
export function pctOf(tokens, whole) {
  const p = whole > 0 ? (Math.max(0, tokens) / whole) * 100 : 0;
  if (p > 0 && p < 0.1) return '<0.1%';
  return (Math.round(p * 10) / 10).toFixed(1) + '%';
}

/** "measured just now" / "measured 3 min ago" — from the CLIENT's receive time. */
export function measuredWords(receivedAt, now) {
  if (!Number.isFinite(receivedAt)) return '';
  const age = fmtAge(receivedAt, now);
  return 'measured ' + (age || 'just now');
}

/** The window the picture is drawn against: the chip pressed, else this computer's setting, else the measurement's, else 200k. */
export function windowNow(o) {
  const x = o || {};
  if (Number.isInteger(x.chosen) && x.chosen > 0) return x.chosen;
  const s = x.settings;
  if (s && Number.isInteger(s.contextWindowTokens) && s.contextWindowTokens > 0) return s.contextWindowTokens;
  const w = x.ss && x.ss.window;
  return w && Number.isInteger(w.tokens) && w.tokens > 0 ? w.tokens : 200000;
}
/** The owner's share estimate in tokens, or null when not set. */
export function shareNow(o) {
  const x = o || {};
  const s = x.settings;
  if (s) return Number.isInteger(s.harnessEstimateTokens) && s.harnessEstimateTokens >= 0 ? s.harnessEstimateTokens : null;
  const h = x.ss && x.ss.harness;
  return h && Number.isInteger(h.tokens) && h.tokens >= 0 ? h.tokens : null;
}

/** The measured layers, in the route's order, with a token figure > 0. */
export function layersOf(ss) {
  const m = ss && ss.meter;
  const list = m && Array.isArray(m.layers) ? m.layers : [];
  return list.filter((l) => l && isStr(l.key) && Number.isFinite(l.tokens) && l.tokens > 0);
}

/**
 * THE PICTURE. o = { ss (the session-start reply), settings (this computer's
 * window/share), chosen (a chip), receivedAt, now }. Null before the
 * first measurement.
 */
export function pictureModel(o) {
  const x = o || {};
  const layers = layersOf(x.ss);
  if (!layers.length) return null;
  const win = windowNow(x);
  const share = shareNow(x);
  const total = layers.reduce((a, l) => a + l.tokens, 0);
  const used = total + (share || 0);
  const over = Math.max(0, used - win);
  const fig = (t) => wordsOfTokens(t);
  const unit = 'words';
  const readDocs = (() => {
    const l = layers.find((y) => y.key === 'read');
    return l && Array.isArray(l.parts) ? l.parts.length : 0;
  })();
  const parts = layers.map((l) => {
    const p = PARTS[l.key] || { label: l.label || 'Other', sub: '', tone: 'neutral' };
    // v4.17.0 (SIMPLIFY #20): one word — "Foundations", the row's own name (never "foundational document").
    const label = l.key === 'read' ? 'Foundations · ' + fmtCount(readDocs || 1) + ', always read' : p.label;
    return { key: l.key, label, sub: p.sub, value: fig(l.tokens), tokens: l.tokens, tone: p.tone, figure: sayTokens(l.tokens) };
  });
  const scaleParts = [{ label: 'Read at the start', value: fig(total), tone: 'brain' }];
  if (share) scaleParts.push({ label: 'Your agent harness’s own share (your estimate)', value: fig(share), tone: 'off' });
  const chips = [...new Set(WINDOW_CHOICES.concat([win, windowNow({ settings: x.settings, ss: x.ss })]))]
    .sort((a, b) => a - b).map((c) => ({ id: String(c), label: windowWord(c), on: c === win }));
  const headline = sayTokens(total);
  return {
    unit,
    total,
    headline,
    tokens: inTokens(total),
    windowTokens: win,
    windowName: windowWord(win),
    share: pctOf(total, win),
    shareLine: pctOf(total, win) + ' of a ' + windowWord(win) + ' window',
    leftLine: over > 0 ? 'does not fit' : sayTokens(win - used) + ' left for the work',
    scale: { parts: scaleParts, total: Math.max(fig(win), scaleParts.reduce((a, p) => a + p.value, 0)), label: pctOf(total, win) + ' read at the start', end: windowWord(win) },
    enlargedCaption: 'The ' + headline + ', enlarged',
    parts,
    chips,
    measured: measuredWords(x.receivedAt, x.now),
    // NEVER-HIDE: a start that does not fit says so in both modes.
    overLine: over > 0 ? overWindowSentence(over) : '',
    shareSet: share !== null,
  };
}

/** The documents, as the read gives them, with their start state. */
export function docsOf(read) {
  const f = read && read.foundations;
  return f && Array.isArray(f.documents) ? f.documents.filter((d) => d && isStr(d.slug)) : [];
}
export function startOf(d) {
  if (d && START_WORDS[d.atStart]) return d.atStart;
  if (d && d.hidden) return 'not-at-start';
  return d && d.readFirst ? 'read-first' : 'on-request';
}

/** Is a domain a Shared Brain mirror (Team’s brain)? The domains list's own flag, else the name. */
export function isMirror(slug, readonlyDomains) {
  if (Array.isArray(readonlyDomains) && readonlyDomains.includes(slug)) return true;
  return /^shared-/.test(String(slug || ''));
}
/** A brain's display name: the stats' name, else the slug (never "shared-" on screen). */
export function brainName(slug, stats) {
  const s = stats && stats[slug];
  if (s && isStr(s.displayName)) return s.displayName;
  return String(slug || '').replace(/^shared-/, '').replace(/[-_]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

/** The brains a project may search: [{ slug, name, team, pages }]. */
export function brainsOf(read, o = {}) {
  const chosen = read && Array.isArray(read.knowledgeDomains) && read.knowledgeDomains.length
    ? read.knowledgeDomains.filter(isStr) : (read && isStr(read.domain) ? [read.domain] : []);
  return chosen.map((slug) => {
    const s = o.stats && o.stats[slug];
    return { slug, name: brainName(slug, o.stats), team: isMirror(slug, o.readonlyDomains), pages: s && Number.isInteger(s.pageCount) ? s.pageCount : null };
  });
}

/** "Architecture, Captions" · "Architecture, Captions and 3 more". */
const namesOf = (list, max = 2) => (list.length > max + 1 ? list.slice(0, max).join(', ') + ' and ' + fmtCount(list.length - max) + ' more' : list.join(', '));

const planTile = (plan, cp) => {
  if (plan.version === null && cp && cp.state !== 'unread' && Number.isInteger(cp.tasks) && cp.tasks > 0 && isStr(plan.by)) {
    return { id: 'plan', icon: 'project', title: ROW_TITLES.plan, whole: true,
      line: 'Its plan from ' + (isStr(cp.app) ? cp.app : PHONE_AND_WEB) + ' has ' + plural(cp.tasks, 'task') + '. ' + plan.by + ' reads it and makes the tasks.' };
  }
  return { id: 'plan', icon: 'project', title: ROW_TITLES.plan, line: plan.version === null ? 'not written yet' : plan.tasks === null ? 'could not be read' : plural(plan.tasks, 'task') };
};

/**
 * THE TILES of a project's page: what an agent knows when it starts (v4.23.0, picture 3).
 *   o = { read, plan: { tasks: n|null, version: n|null, by?: string }|null (only while an agent plans), stats, readonlyDomains, readonly, selected }
 * → [{ id, icon, title, line, selected }]. "Add" is the one door to a document and a brain; a read-only copy has none.
 */
export function tilesModel(o) {
  const x = o || {};
  const read = x.read || {};
  const readonly = !!x.readonly || !!read.readonly;
  const docs = docsOf(read);
  const f = read.foundations || {};
  const always = docs.filter((d) => startOf(d) === 'read-first').length;
  const brains = brainsOf(read, x);
  const plan = x.plan || null;
  const tiles = [
    { id: 'brief', icon: 'markdown', title: ROW_TITLES.brief, line: read.brief && read.brief.present ? 'your instructions' : 'not written yet' },
    ...(plan ? [planTile(plan, read.cloudPlan)] : []),
    { id: 'documents', icon: 'page', title: f.manifestError ? 'Document list' : docs.length ? plural(docs.length, 'document') : 'No documents',
      line: f.manifestError ? 'it could not be read' : docs.length ? namesOf(docs.map((d) => (isStr(d.title) ? d.title : d.slug))) + (always ? ' · ' + fmtCount(always) + ' always read' : '') : 'nothing added yet' },
    { id: 'brains', icon: 'domain', title: plural(brains.length, 'domain'), line: namesOf(brains.map((b) => b.name)) },
    ...(readonly ? [] : [{ id: 'add', icon: 'plus', title: 'Add', line: 'a document or a brain' }]),
  ];
  return tiles.map((t) => ({ ...t, selected: x.selected === t.id }));
}

/**
 * What comes on top of the start for ONE agent (measured, session-start.js
 * ownParts): the picture is the start of an agent that does not say which one
 * it is. '' when nothing does. In both layouts: the total would mislead without it.
 */
export function ownPartLine(ss) {
  const p = ss && ss.tiers && ss.tiers.plan && ss.tiers.plan.ownPart;
  const has = (v) => !!v && Number.isFinite(v.tokens) && v.tokens > 0;
  const out = [];
  if (p && has(p.builder)) out.push('An agent that builds also gets its own tasks with their latest handoffs once it says which agent it is: up to ' + sayTokens(p.builder.tokens) + ' more on this computer.');
  if (p && has(p.planner)) out.push('The agent that plans also gets the list of agents and what each is on: ' + sayTokens(p.planner.tokens) + ' more.');
  return out.join(' ');
}

/** The documents drawer's table rows. */
export function docRowsModel(read, o = {}) {
  const now = Number.isFinite(o.now) ? o.now : 0;
  return docsOf(read).map((d) => {
    const bytes = Number.isInteger(d.bytes) ? d.bytes : 0;
    const kind = d.source && d.source.kind;
    const written = !kind || kind === 'curator';
    return {
      slug: d.slug,
      title: isStr(d.title) ? d.title : d.slug,
      start: startOf(d),
      startWord: START_WORDS[startOf(d)],
      size: sayTokens(bytes / 4),
      sizeSort: bytes,
      updated: isStr(d.updatedAt) && now ? (fmtAge(d.updatedAt, now) || '') : '',
      updatedSort: isStr(d.updatedAt) ? -Date.parse(d.updatedAt) : null,
      editable: written,
      mirrored: !written,
    };
  });
}

/**
 * THE SOURCES THE MIRRORED DOCUMENTS COME FROM (a folder, a repository), and how many of them
 * are known to have changed there. null when nothing is mirrored: a written or copied document
 * has nothing to be read again from.
 */
export function refreshModel(read, o = {}) {
  const f = read && read.foundations;
  if (!f || f.manifestError) return null;
  const m = sourcesStripModel(sourcesOf(f), Number.isFinite(o.now) ? o.now : 0);
  if (!m.groups.length) return null;
  return {
    sources: m.groups.map((g) => ({ id: g.id, title: g.kindWord + ' ' + g.label, meta: g.meta.join(' · ') })),
    folder: m.groups.some((g) => g.kind !== 'github'),
    changed: docsOf(read).filter((d) => d.freshness === 'stale').length,
  };
}

/** "Fit them to the budget" — the proposal as rows, and what changes. */
export function fitModel(plan) {
  const list = plan && Array.isArray(plan.proposals) ? plan.proposals : [];
  const changes = list.filter((p) => p && p.differs === true && START_WORDS[p.proposed]);
  const strip = (r) => String(r || '').replace(/^[^:]{0,60}?,\s*[\d.,]+\s*[KMG]?B:\s*/, '');
  return {
    rows: list.filter((p) => p && isStr(p.slug)).map((p) => ({
      slug: p.slug, title: isStr(p.title) ? p.title : p.slug,
      now: START_WORDS[p.current] || '', next: START_WORDS[p.proposed] || '', changes: p.differs === true, reason: strip(p.reason),
    })),
    changes: changes.map((p) => ({ slug: p.slug, atStart: p.proposed })),
    count: changes.length,
    notes: (plan && Array.isArray(plan.notes) ? plan.notes : []).filter(isStr),
    line: changes.length ? plural(changes.length, 'document') + ' would change' : 'Already fits — nothing to change',
  };
}

/** Before → after of the start, for a fit preview: "≈3.0k → ≈3.1k tokens at the start". */
export function fitFigure(nowSs, afterSs) {
  const sum = (ss) => layersOf(ss).reduce((a, l) => a + l.tokens, 0);
  if (!layersOf(nowSs).length || !layersOf(afterSs).length) return '';
  return sayTokens(sum(nowSs)).replace(/ words$/, '') + ' → ' + sayTokens(sum(afterSs)) + ' at the start';
}

/**
 * ADD A BRAIN (N-17): the brains this project does not search yet, in two
 * groups — Your brain (your own domains) and Team’s brain (the Shared Brains
 * you are in: their read-only mirrors).
 */
export function addBrainModel(o) {
  const x = o || {};
  const chosen = new Set(brainsOf(x.read, x).map((y) => y.slug));
  const all = Array.isArray(x.domains) ? x.domains.filter(isStr) : [];
  const row = (slug) => {
    const s = x.stats && x.stats[slug];
    return { slug, name: brainName(slug, x.stats), pages: s && Number.isInteger(s.pageCount) ? s.pageCount : null };
  };
  // F4: EVERY brain is listed. The ones already added say "Added" (with Remove,
  // unless it is the last one); hiding them read as "missing".
  const rowOf = (slug) => ({ ...row(slug), added: chosen.has(slug), last: chosen.has(slug) && chosen.size <= 1 });
  return {
    mine: all.filter((d) => !isMirror(d, x.readonlyDomains)).map(rowOf),
    team: all.filter((d) => isMirror(d, x.readonlyDomains)).map(rowOf),
  };
}

/**
 * The share picker's options. A share saved before v4.13.0 through the old
 * "Exact" field is no preset: it stays an option of its own ("Your own · …"),
 * kept and shown, never dropped or re-labelled as a preset.
 */
export function shareOptions(share) {
  const opts = [{ value: 'none', label: 'Not set' }]
    .concat(SHARE_PRESETS.map((h) => ({ value: String(h.tokens), label: h.label + ' · ' + sayTokens(h.tokens) })));
  if (Number.isInteger(share) && share >= 0 && !SHARE_PRESETS.some((h) => h.tokens === share)) {
    opts.push({ value: String(share), label: 'Your own · ' + sayTokens(share) });
  }
  return opts;
}

/** The reading budget picker's options from the measurement's presets. */
export function budgetOptions(ss, ownerBytes) {
  const presets = ss && Array.isArray(ss.presets) ? ss.presets.filter((p) => p && isStr(p.id) && Number.isInteger(p.bytes)) : [];
  const opts = presets.map((p) => ({
    value: p.id,
    label: (BUDGET_WORDS[p.id] || p.id) + (p.bytes ? ' · ' + sayTokens(p.tokens || p.bytes / 4) : '') + (p.id === 'standard' ? ' · recommended' : ''),
    bytes: p.bytes,
  }));
  const match = presets.find((p) => p.bytes === ownerBytes);
  // A budget saved before v4.13.0 that is no preset stays an option of its
  // own — kept and shown, never silently swapped for a preset.
  const custom = Number.isInteger(ownerBytes) && !match;
  if (custom) opts.push({ value: 'custom', label: 'Custom · ' + sayTokens(ownerBytes / 4), bytes: ownerBytes });
  return { options: opts, value: ownerBytes === null || ownerBytes === undefined ? null : (match ? match.id : 'custom'),
    trigger: ownerBytes === null || ownerBytes === undefined ? 'Default' : match ? (BUDGET_WORDS[match.id] || match.id) : 'Custom · ' + sayTokens(ownerBytes / 4) };
}
