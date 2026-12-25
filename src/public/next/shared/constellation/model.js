/**
 * shared/constellation/model.js — EVERY WORD THE MAP SAYS (CN-8, CN-9, CN-15,
 * CN-16, CN-17, CN-18). PURE: plain data in, plain strings out. The stage
 * (stage.js), the still drawing (viz.js constellationFlat), the Ask view and
 * the tests all read their words from HERE, so one wording holds everywhere.
 *
 * ONE NAME ON SCREEN: "Map". "Constellation" is the project's working name in
 * docs and code, never on an app screen. The lighter drawing is "Light"; the
 * still drawing is "Light · still drawing" ("Flat" is a code name only). A
 * much-linked page is "linked from many pages" — the words "hub" and
 * "dimmed" never appear (CN-16). `screenWordFaults` is the guard.
 *
 * ONE WORDS FILE (integration, 2026-12-05): the Ask view's band, button,
 * Sources slot, Connect panel and Pro chips (views/chat/map-model.js
 * MAP_WORDS, views/chat/page.js, shared/answer.js) read their words from
 * here too, so the stage and the page around it cannot drift apart.
 */

import { fmtCount } from '../format.js';
import { cleanPageTitle, slugTitle } from '../cited-path.js';

export const MAP = 'Map';
/** The hover words of every button that opens it: both names of it lead here (owner, 2026-12-24). */
export const MAP_TIP = 'Constellation: your pages as dots, and the links between them';
export const STILL_KICKER = 'Light · still drawing';
export const TIER_LINE = 'Running lighter on this computer';
export const ARRANGING = 'Arranging your map…';
// Ask redesign (Amendment 6, 2026-12-06): ONE wording for one fact. Sources'
// row, the fold's line and the map's legend all say "stands alone"; the legend
// explains it once (UNLINKED_LEGEND). Was "not linked to the other quoted
// pages" in Sources and "quoted, no link to the others" on the map.
export const UNLINKED = 'stands alone';
export const UNLINKED_LEGEND = UNLINKED + ': no links to the other quoted pages';
export const REGION_LABEL = 'Map of the pages behind this answer — the same pages are listed in Cited pages';
export const VIEW_LABEL = 'The map: arrow keys move between the named pages, Enter opens one, Esc steps back, Shift and the arrow keys turn the map, plus and minus zoom, 0 flies back to the whole brain and keeps the answer on it; V moves, S selects, L opens Layers, X on a number adds or removes its page, ⌘Z or Ctrl+Z undoes a change to the selection';
export const BUTTONS = Object.freeze({
  connect: 'Connect two pages',
  // owner (b), 2026-12-06: the head's button CLEARS the answer (the breadcrumb's
  // "Whole brain" and the key 0 only move the camera)
  clearMap: 'Clear the map',
  fullScreen: 'Full screen',
  leaveFullScreen: 'Leave full screen · Esc',
  close: 'Close the map',
  tierInfo: 'Why the map is lighter here',
  openSettings: 'Open Settings',
  fullMap: 'Draw the full map',
  open: 'Open',
});

/** The Ask page's words around the stage (views/chat/map-model.js MAP_WORDS). */
export const NEW_TAG = 'new';
export const SHOW_ON_MAP = 'Show on the map';
export const MORE_SOON = 'more as the answer quotes them';
export const PANEL_TITLE = 'The answer’s pages';
export const BRAIN_PROMPT = 'Ask a question to light the pages it reads';
/** v4.22.0 (P17): the conversation has answers and none is on the map. */
export const CLEARED_PROMPT = 'Map cleared · pick an answer to show it';
export const LOAD_FAILED = 'The map could not load on this computer';
export const LOAD_FAILED_LINE = 'Your answers and their cited pages are not affected.';
// ALSO_READ ('Also read') retired by the Ask redesign (Amendment 6): the pages
// read and not quoted are the read row and its drawer (views/chat/read-drawer.js).
/** Beside the map, the Sources' one colour key. */
export function numbersKey(domainLabel) {
  return 'numbers in ' + String(domainLabel || 'the domain') + '’s colour, as on the map';
}

/** Ask's band while the asked domain has no map yet (CN-11). */
export const ARRANGING_LINE = 'Arranging your map of this domain… the answer and its cited pages are not affected.';
/** v4.19.0 (F23): the map is not there yet, or not all of it (wait.js). Every
 *  place that would show it says which, in plain words; it then appears by itself. */
const WAITS_FOR = Object.freeze({ ingest: 'the source being added is finished', backup: 'the backup is finished', update: 'the update is finished',
  'wiki-write': 'the pages being saved are written', 'ai-comparison': 'the comparison of pages is finished', 'health-scan': 'the check of your pages is finished' });
const BY_ITSELF = 'The map appears here by itself.';
export const TRY_AGAIN = 'Try again';
export function waitWords(o) {
  const x = o || {};
  const until = WAITS_FOR[x.waitingFor];
  if (x.state === 'arranging') return { title: ARRANGING, line: 'Your pages are being placed by their links. ' + BY_ITSELF };
  if (x.state === 'queued') return { title: 'Your map is being prepared', line: (until ? 'It is arranged as soon as ' + until + '. ' : 'It is arranged in a moment. ') + BY_ITSELF };
  if (x.state === 'failed') return { title: 'The map could not be prepared', line: 'Your pages and your answers are not affected.', action: TRY_AGAIN };
  if (x.state === 'empty') return { title: 'No pages to show yet', line: 'Add a source: its pages appear here.' };
  return { title: 'Preparing your map…', line: BY_ITSELF };
}
/** The band's one line while the map is drawn but not whole: part = { missing, total, state, waitingFor } (wait.js),
 *  or the asked domain's own state ('arranging' | 'queued' | 'failed' | 'stale'). */
export function waitLine(o) {
  const x = o || {};
  if (x.missing > 0) {
    const some = x.missing === 1 ? '1 of ' + x.total + ' domains' : x.missing + ' of ' + x.total + ' domains';
    return x.state === 'failed' ? some + ' could not be added to the map.' : some + (x.missing === 1 ? ' is' : ' are') + ' still being added to the map.';
  }
  if (x.state === 'failed') return 'The map of this domain could not be prepared.' + (x.noAnswer ? '' : ' The answer and its cited pages are not affected.');
  if (x.state === 'stale') return 'Your newest pages are being added to the map.';
  const until = WAITS_FOR[x.waitingFor];
  return until ? 'The map of this domain is arranged as soon as ' + until + '.' : x.noAnswer ? 'Arranging the map of this domain…' : ARRANGING_LINE;
}
/** Quoted pages written after the map was arranged. */
export function notOnMapYet(count) {
  const n2 = Math.max(0, Math.round(+count || 0));
  return n2 === 1 ? '1 quoted page is not on the map yet' : n2 + ' quoted pages are not on the map yet';
}
/** Where the Map button was, with the map Off (never-hide). */
export const OFF_LINE = 'Map is off';
export const OFF_ACTION = 'Turn on in Settings';
/** "N pages read" is ONE number everywhere: the server's — the pages whose
 *  text went into the prompt (= the `read` frame, Pro's "Page text" row, the
 *  pages lit on the map). A quoted page that was not among them was seen only
 *  as a title in the catalogue, and is said so:
 *  "1 quoted from its title only"; for an answer whose read list is gone,
 *  "at least N …" (quoted minus read, a provable floor). */
export function titleOnlyWords(count, atLeast) {
  const k = Math.max(0, Math.round(+count || 0));
  if (!k) return '';
  return (atLeast ? 'at least ' : '') + k + ' quoted from ' + (k === 1 ? 'its title only' : 'their titles only');
}
/** Fix round B (B2): the same fact as an ASIDE to the quoted count, so the
 *  words add up for a reader: "8 quoted (1 from its title only)" beside the
 *  read row's "43 of the 50 pages read, not quoted" — 7 of the 8 were read,
 *  7 + 43 = 50. '' when none. */
export function titleOnlyAside(count, atLeast) {
  const k = Math.max(0, Math.round(+count || 0));
  if (!k) return '';
  return ' (' + (atLeast ? 'at least ' : '') + k + ' from ' + (k === 1 ? 'its title only' : 'their titles only') + ')';
}

/** "linked from N pages": how many OTHER pages link TO this one (the layout's
 *  `linksIn`, the reader's backlinks count — the Domain page says the same
 *  number). Never a page's neighbours in both directions. */
export function linkedFrom(count) {
  return 'linked from ' + plural(count, 'page', 'pages');
}

/** Pro's hover card's second line: "concept · linked from 135 pages". */
export function cardMeta(o) {
  const x = o || {};
  const kind = ['entity', 'concept', 'summary'].includes(x.kind) ? x.kind : 'page';
  return kind + (Number.isInteger(x.linksIn) && x.linksIn >= 0 ? ' · ' + linkedFrom(x.linksIn) : '');
}

/** MOVING AROUND THE MAP (CN-23): the breadcrumb, the zoom buttons, the
 *  page card and what a screen reader hears. "linked from N pages" is the
 *  layout's linksIn (linkedFrom), never a page's neighbours. */
export const NAV = Object.freeze({
  where: 'Where you are on the map',
  wholeBrain: 'Whole brain',
  tools: 'Map tools',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  open: 'Open',
  ask: 'Ask about this page',
  card: 'The page you picked on the map',
  noText: 'No text on this page yet',
});
/** The card's facts line: "Fermentation · concept · linked from 12 pages". */
export function cardFacts(o) {
  const x = o || {};
  return (x.domain ? String(x.domain) + ' · ' : '') + cardMeta({ kind: x.kind, linksIn: x.linksIn });
}
/** The card's line under the facts when the page is selected: how many pages are lit with it. */
export function linkedLit(count) {
  const k = Math.max(0, Math.round(+count || 0));
  return k ? plural(k, 'linked page', 'linked pages') + ' lit with it' : 'no links to other pages';
}
/** Ask reads one domain at a time: a page in another domain says so instead of the button. */
export function askElsewhere(domainLabel) {
  return 'Ask reads one domain at a time · this page is in ' + String(domainLabel || 'another domain');
}
/** The ordinary Ask that "Ask about this page" sends (no new money path). */
export function pageQuestion(title) {
  return 'What do my notes say about “' + String(title || '') + '”, and how does it connect to the pages it links to?';
}
/** What a screen reader hears when the arrow keys reach a page or a domain. */
export function announcePage(o) {
  const x = o || {};
  return String(x.title || '') + ' · ' + cardFacts(x) + ' · ' + linkedLit(x.neighbours) + '. Enter opens it, Esc steps back.';
}
export function announceDomain(label, pages) {
  return String(label || '') + ' · ' + plural(pages, 'page', 'pages') + '. Enter goes there.';
}
export function announceLevel(level, label) {
  if (level === 'domain') return 'In ' + String(label || 'the domain');
  if (level === 'brain') return 'The whole brain';
  return '';
}

/** CONNECT (CN-5, CN-6): free, local, worked out from the links. */
export const CONNECT = Object.freeze({
  switchLabel: 'What the map shows',
  answerPages: 'The answer’s pages',
  connect: 'Connect two pages',
  back: 'Back to the answer’s pages',
  close: 'Close Connect',
  from: 'From',
  to: 'To',
  pick: 'Pick a page',
  fromLabel: 'The page the path starts at',
  toLabel: 'The page the path ends at',
  panelKicker: 'How they link in your pages',
  free: 'Free · worked out from your links on this computer',
  sameName: 'two pages with the same name, one in each domain',
  askLink: 'Ask about this link',
  working: 'Working out the path…',
  pickBoth: 'Pick two pages to see how your pages link them.',
  same: 'Pick two different pages.',
  noPath: 'Your notes do not link these two, not even through a page with the same name in two domains.',
  notReady: 'The map is Off on this computer, so it cannot work out a path.',
  failed: 'The path could not be worked out just now.',
});

/** One step's second line in the Connect list: "Fermentation · summary". */
export function stepMeta(domainLabel, kind) {
  const k = ['entity', 'concept', 'summary'].includes(kind) ? kind : 'page';
  return String(domainLabel || '') + ' · ' + k;
}

/** The ordinary Ask that "Ask about this link" sends (no new money path). */
export function connectQuestion(steps) {
  const list = Array.isArray(steps) ? steps.filter((x) => x && x.title) : [];
  if (list.length < 2) return '';
  const a = list[0].title; const b = list[list.length - 1].title;
  return 'How do “' + a + '” and “' + b + '” link in my notes? The links run: ' + list.map((x) => x.title).join(' → ') + '. What does each step add?';
}

/** PRO'S CHIPS (CN-9): what the map draws beyond the answer, and the defaults. */
export const CHIPS = Object.freeze({
  label: 'What the map draws',
  readPages: 'Read pages',
  earlier: 'Earlier in this conversation',
  allLinks: 'All links',
  info: 'Read pages: the pages read for this answer glint (on unless you turn it off). Earlier in this conversation: the pages earlier answers in this conversation quoted, half-lit. All links: every link between your pages, as thin lines. They change only what the map draws on this computer.',
});
export const CHIP_DEFAULTS = Object.freeze({ readPages: true, earlier: false, allLinks: false });

/** A non-default chip, said in the head line in BOTH modes (CN-9): '' when all are default. */
export function chipsSaid(display) {
  const d = display || {};
  const out = [];
  if (d.readPages === false) out.push('read pages hidden');
  if (d.earlier === true) out.push('earlier questions shown');
  if (d.allLinks === true) out.push('all links shown');
  return out.join(' · ');
}

// ═══ CN-24 SELECT AND ASK · CN-25 LAYERS (Amendment 5, 2026-12-06) ═══════
// FROZEN NAMES: the Ask view (views/chat/*) imports these. Change the words
// freely; never rename or remove an export below without the integrator.
// Focus = CN-23's one page and its card. Selection = the SET (white rings,
// the composer's chip, the pinned ask). The two are separate (owner (a)).

/** The map's tool bar: Move · Select · Layers · − / +, and "N selected · Clear". */
export const TOOLS = Object.freeze({
  label: 'Map tools',
  tool: 'What a drag does',
  move: 'Move',
  select: 'Select',
  layers: 'Layers',
  moveKey: 'V',
  selectKey: 'S',
  layersKey: 'L',
  moveTip: 'Move (V): drag turns the map · Shift-drag selects · right-drag or Ctrl/⌘-drag moves it',
  selectTip: 'Select (S): drag around pages to select them · Shift adds · ⌥ removes · right-drag or Ctrl/⌘-drag moves the map',
  clear: 'Clear',
  clearLabel: 'Clear the selection',
});

const n0 = (x) => Math.max(0, Math.round(+x || 0));
/** The tool bar's count (always drawn in Select mode): "Nothing selected" · "1 selected" · "18 selected". */
export function selectedCount(count) {
  const k = n0(count);
  return k ? fmtCount(k) + ' selected' : 'Nothing selected';
}
/** The head line's part: '' with nothing selected, else "18 selected". */
export function selectedSaid(count) {
  const k = n0(count);
  return k ? fmtCount(k) + ' selected' : '';
}

/** Where the pages are: "all in Fermentation" · "19 in Fermentation · 4 in Ocean Science". byDomain: [{ label, count }] */
export function byDomainWords(byDomain) {
  const list = (Array.isArray(byDomain) ? byDomain : []).filter((d) => d && n0(d.count) > 0);
  if (!list.length) return '';
  if (list.length === 1) return 'all in ' + String(list[0].label || '');
  return list.map((d) => fmtCount(n0(d.count)) + ' in ' + String(d.label || '')).join(' · ');
}
/** The lasso's live label while it is drawn: "23 pages · 19 in Fermentation · 4 in Ocean Science". `far`: there are
 *  pages inside, too small to pick one by one from here (select.js, the visibility rule): never "no pages". */
export function lassoLine(o) {
  const x = o || {};
  const k = n0(x.count);
  if (!k) return x.far ? 'Zoom in to pick pages here' : 'No pages inside yet';
  const where = byDomainWords(x.byDomain);
  return plural(k, 'page', 'pages') + (where ? ' · ' + where : '');
}
/** The lasso label's second line, by what letting go will do. mode: 'replace' | 'add' | 'remove' */
export function lassoHint(mode) {
  if (mode === 'add') return 'let go to add · ⌥ removes';
  if (mode === 'remove') return 'let go to remove · Shift adds';
  return 'let go to select · Shift adds · ⌥ removes';
}

/** The selection card (s2): its head and its helpers, all free, all local. */
export const SELECTION = Object.freeze({
  card: 'Your selection on the map',
  path: 'Select this path',
  addPages: 'Add pages…',
  addLabel: 'Add a page to your selection',
  undo: 'Undo',
  clear: 'Clear · Esc',
  /** nothing selected yet, Select on */
  empty: 'Drag around pages, or add them here:',
  /** the narrow map's one-line card */
  unfold: 'Show what you can add',
  fold: 'Show less',
  toggleKey: 'X',
});
/** The card's head: "18 selected". */
export function selectionHead(count) { return selectedCount(count); }
/** The card's head, right: "in ● Fermentation" (the view draws the dot) · "in 2 domains". */
export function selectionWhere(byDomain) {
  const list = (Array.isArray(byDomain) ? byDomain : []).filter((d) => d && n0(d.count) > 0);
  if (!list.length) return '';
  return list.length === 1 ? 'in ' + String(list[0].label || '') : 'in ' + plural(list.length, 'domain', 'domains');
}
/** A list of pages with a search field: its placeholder. */
export function searchPages(count) { return 'Search ' + plural(n0(count), 'page', 'pages'); }
/** The helpers' short names on the card's rows (v4.24.1), the count beside them; the full sentences below are their hover words. */
export const HELPER_ROWS = Object.freeze({ answer: 'The answer’s pages', read: 'Read, not quoted', links: 'Pages they link to', path: 'This path' });
/** Helpers, worded as actions with their count. */
export function helperAnswerPages(count) { return '+ Select the answer’s pages · ' + fmtCount(n0(count)); }
export function helperReadNotQuoted(count) { return '+ Select the ' + fmtCount(n0(count)) + ' read but not quoted'; }
export function helperLinks(count) { return '+ Select their links · ' + fmtCount(n0(count)); }
export function helperLayer(count) { return 'Select the ' + plural(count, 'page', 'pages'); }

/** What a screen reader hears, ONCE per selection change (the stage's live line).
 *  change: 'replace' | 'add' | 'remove' | 'toggle' | 'clear' | 'undo'; undoKey '⌘Z' | 'Ctrl+Z'. */
export function announceSelection(o) {
  const x = o || {};
  const k = n0(x.count);
  if (x.change === 'clear') return 'Selection cleared · ' + String(x.undoKey || '⌘Z') + ' brings it back';
  const where = byDomainWords(x.byDomain);
  const head = k ? plural(k, 'page', 'pages') + ' selected' + (where ? ' · ' + where : '') : 'Nothing selected';
  if (x.change === 'undo') return 'Selection restored · ' + head;
  return head;
}

/** CN-24.11: a quoted page outside the selection, said in Sources (Simple and Pro). */
export const OUTSIDE_SELECTION = 'not in your selection';
export const OUTSIDE_SELECTION_EARLIER = 'from the earlier answer, not in your selection';
/** The composer's line under a selection (CN-24.11). */
export const SELECTION_LINE = 'Reads only the pages you selected · may refer to earlier answers in this conversation';
/** The card's free "Ask about this page ›": it makes the selection that one page (owner Q1). */
export const ASK_PAGE = 'Ask about this page ›';

// ═══ MAP LAYERS (Amendment 7, MAP-1…MAP-16, 2026-12-06) ═════════════════
// FROZEN NAMES (J's first commit): the panel (layers-panel.js), the map head
// (views/chat/*) and the stage read these. Change the words freely; never
// rename or remove an export without the integrator.

/** The four page types (MAP-1, MAP-4), by the layout's kind. `glyph` is the
 *  shape the Shapes layer draws (an "other" page is drawn round). */
export const TYPE_WORDS = Object.freeze({
  summary: Object.freeze({ name: 'Summaries', one: 'summary', many: 'summaries', glyph: '■' }),
  entity: Object.freeze({ name: 'Entities', one: 'entity', many: 'entities', glyph: '●' }),
  concept: Object.freeze({ name: 'Concepts', one: 'concept', many: 'concepts', glyph: '▲' }),
  other: Object.freeze({ name: 'Other pages', one: 'other page', many: 'other pages', glyph: '●' }),
});
const typeWord = (kind) => TYPE_WORDS[kind] || TYPE_WORDS.other;
const andList = (xs) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);

/**
 * THE STATE'S WORDS (MAP-5, MAP-12, MAP-14). layers.js stateWords() is the
 * ONE function that picks among them — the Layers button, the head line, the
 * Custom tab's line and the legend's filter entry all come through it.
 */
export const LAYER_STATE = Object.freeze({
  research: 'Research',
  everything: 'Everything',
  custom: 'Custom',
  /** "Custom" pressed while there is no mix of one's own (v4.24.1) */
  customHint: 'Change a layer below: your own mix begins.',
  /** "Concepts only" */
  only: (kind) => typeWord(kind).name + ' only',
  /** Fix round R4: the head line's one-click way back when the layers are not Research ("· Custom · Back to Research") */
  toResearch: 'Back to Research',
  toResearchTip: 'Back to the Research layers: the answer, its links and titles. Your layers are kept as Research from now on.',
  /** The tool bar's Layers button: "Layers · Research" · "Layers · Concepts only" (no number) */
  button: (label) => 'Layers · ' + String(label || ''),
  /** The line under the three tabs, for the active one. key: research | everything | only | custom */
  tabLine: (key, o) => {
    const x = o || {};
    if (key === 'research') return 'The answer, its links and titles. Quiet.';
    if (key === 'everything') return 'Every layer on, all links.';
    if (key === 'only') return typeWord(x.kind).name + ' only: the other types are faint.';
    if (x.allFaint) return 'All page types are faint.';
    const f = (x.faint || []).map((k) => typeWord(k).many);
    if (f.length) return 'Your own mix: ' + andList(f) + ' are faint.';
    return 'Your own mix of the layers below.';
  },
  /** The legend's filter entry (line 2): "full colour = concepts · other pages faint" (LM-5:
   *  one word for both themes — "bright" read wrong on the light stage, where emphasis is darker) */
  legend: (o) => {
    const x = o || {};
    if (x.allFaint) return 'faint = every page type · quoted and selected pages stay';
    if (x.kind) return 'full colour = ' + typeWord(x.kind).many + ' · other pages faint';
    return 'faint = ' + andList((x.faint || []).map((k) => typeWord(k).many));
  },
});

/** The panel's fixed words (layers-panel.js). */
export const LAYER_PANEL = Object.freeze({
  title: 'Layers',
  close: 'Close Layers',
  views: 'Views',
  /** the fact line that replaces the locked switch (MAP-8) */
  always: 'Always shown: quoted pages and your selection',
  groups: Object.freeze({ answer: 'This answer', types: 'Page types', map: 'On the map' }),
  /** the Page types group head (MAP-1) */
  typesNote: 'types switched off turn faint, never gone',
  /** "Only" on a type row (MAP-16) */
  only: 'Only',
  links: 'Which links',
  linksAnswer: 'The answer’s',
  linksAll: 'All',
  /** Added recently's inline listbox (MAP-10): the trigger's word and the options */
  recentWhen: 'Added when',
  recentWeek: 'Week',
  recentMonth: 'Month',
  recentWeekOption: 'This week',
  recentMonthOption: 'This month',
  /** the pinned foot's notes (MAP-10, §0.5: never behind an ⓘ) */
  checking: 'Reading the pages’ dates and links…',
  noFacts: 'Could not read the pages’ dates and links just now.',
});
/** "Only" on a type row, said in full (its accessible name and tooltip). */
export function onlyLabel(kind) { return 'Only ' + typeWord(kind).many + ': the other types turn faint'; }
/** A count's chip (MAP-10): its tooltip and accessible name, "Select the 42 pages". */
export function chipLabel(count) { return helperLayer(count); }
/** The pinned foot (MAP-6): "Counts for Early Computing · remembered here". */
export function layersFoot(scopeLabel) { return 'Counts for ' + (scopeLabel ? String(scopeLabel) : 'your whole brain') + ' · remembered here'; }
/** The pinned foot's undated line (§0.5, Added recently on): "12 pages have no date and are not marked". */
export function undatedLine(undated) {
  const k = n0(undated);
  return k ? plural(k, 'page has', 'pages have') + ' no date and ' + (k === 1 ? 'is' : 'are') + ' not marked' : '';
}

/** One row per layer (MAP-7): its name, the 2–3 word phrase where no glyph
 *  says it ('' for none), and `source` — the sentence Pro's per-row ⓘ says
 *  (= LAYER_TIPS[key]). */
export const LAYER_TIPS = Object.freeze({
  layers: 'Layers add marks to the map. Page types switched off turn faint; quoted pages and your selection always stay.',
  titles: 'Each page’s title, more of them as you zoom in.',
  links: 'The links between your pages: the answer’s own, or every link, drawn as thin lines.',
  read: 'The pages this answer read but did not quote, as small lit dots.',
  earlier: 'The pages earlier answers in this conversation quoted, drawn half-lit.',
  domains: 'Your domains’ names, with their page counts at the wide view.',
  types: 'Draws each dot by the folder its page is in: ● entity, ▲ concept, ■ summary.',
  mostLinked: 'A dashed ring on the pages the most other pages link to, in each domain.',
  orphans: 'Pages no other page links to. Wiki health may list fewer: it skips the ones you left as is.',
  recent: 'From each page’s “created” date, never a file’s time.',
  summaries: 'Summary pages: one for each source you added.',
  entities: 'Entity pages: the people, places, things and works your sources name.',
  concepts: 'Concept pages: the ideas your sources explain.',
  others: 'Pages outside the summaries, entities and concepts folders.',
});
export const LAYER_WORDS = Object.freeze({
  titles: Object.freeze({ name: 'Titles', phrase: 'as you zoom', source: LAYER_TIPS.titles }),
  links: Object.freeze({ name: 'Links', phrase: '', source: LAYER_TIPS.links }),
  // Fix round B (B2): the row counts the pages read and NOT quoted (43 beside the head's
  // "50 pages read"): its name says so, as the legend's "read, not quoted" does
  read: Object.freeze({ name: 'Read, not quoted', phrase: '', source: LAYER_TIPS.read }),
  earlier: Object.freeze({ name: 'Earlier in this conversation', phrase: '', source: LAYER_TIPS.earlier }),
  domains: Object.freeze({ name: 'Domains', phrase: 'names and counts', source: LAYER_TIPS.domains }),
  /** MAP-3: the on-disk key `types` is the SHAPES row (never switches itself on) */
  types: Object.freeze({ name: 'Shapes', phrase: 'on each dot', source: LAYER_TIPS.types }),
  mostLinked: Object.freeze({ name: 'Most linked', phrase: '', source: LAYER_TIPS.mostLinked }),
  orphans: Object.freeze({ name: 'Nothing links here', phrase: '', source: LAYER_TIPS.orphans }),
  recent: Object.freeze({ name: 'Added recently', phrase: '', source: LAYER_TIPS.recent }),
  summaries: Object.freeze({ name: TYPE_WORDS.summary.name, phrase: '', source: LAYER_TIPS.summaries }),
  entities: Object.freeze({ name: TYPE_WORDS.entity.name, phrase: '', source: LAYER_TIPS.entities }),
  concepts: Object.freeze({ name: TYPE_WORDS.concept.name, phrase: '', source: LAYER_TIPS.concepts }),
  others: Object.freeze({ name: TYPE_WORDS.other.name, phrase: '', source: LAYER_TIPS.others }),
});
/** Under a domain's name (the wide view, with Added recently on, or with a
 *  page type faint): "900 pages · ✓ 6 added this week" · "61 concepts of 240
 *  pages" (MAP-5) · "179 of 240 pages in full colour" · "none of 240 pages in full colour" (LM-5).
 *  bright: null, or { count, kind } — kind when exactly one type is bright. */
export function domainCounts(o) {
  const x = o || {};
  let t;
  if (x.bright && typeof x.bright === 'object') {
    const b = n0(x.bright.count);
    if (x.bright.kind) t = fmtCount(b) + ' ' + (b === 1 ? typeWord(x.bright.kind).one : typeWord(x.bright.kind).many) + ' of ' + plural(x.pages, 'page', 'pages');
    else t = (b ? fmtCount(b) : 'none') + ' of ' + plural(x.pages, 'page', 'pages') + ' in full colour';
  } else t = plural(x.pages, 'page', 'pages');
  if (x.recent === 'week' || x.recent === 'month') {
    const when = x.recent === 'month' ? 'this month' : 'this week';
    t += n0(x.added) ? ' · ✓ ' + fmtCount(n0(x.added)) + ' added ' + when : ' · none added ' + when;
  }
  return t;
}
/** The head line with a layer on at the whole brain: "41 added this week". */
export function addedSaid(count, when) { return fmtCount(n0(count)) + ' added ' + (when === 'month' ? 'this month' : 'this week'); }

/** The legend's lines for the layers' marks (only those DRAWN; layers.js
 *  legendEntries). `faint` is said by LAYER_STATE.legend (stateWords). */
export const LAYER_LEGEND = Object.freeze({
  selected: 'white ring = in your selection',
  titleOnly: 'hollow = sent by its title only',
  newPage: '✓ new = the page you just saved',
  // Fix round B (B3): "faint" is ONLY a page type switched off; an earlier answer's
  // pages are drawn half-lit (the shader's 0.3), and said so
  earlier: 'half-lit = quoted by an earlier answer in this conversation',
  allLinks: 'lines: all links',
  faint: 'faint = page types switched off',
  types: '● ▲ ■ entity · concept · summary',
  mostLinked: 'dashed ring = most linked',
  orphans: 'grey ring = nothing links here',
  // where the date comes from is the Added recently ⓘ's (LAYER_TIPS.recent), not the legend's;
  // the entry's glyph is the mark itself (a ring with its ✓), so the words do not repeat the ✓
  recentWeek: 'added this week',
  recentMonth: 'added this month',
  counts: 'counts under each domain name',
});
/** The same marks in fewer words: drawLegend says these, entry by entry
 *  (the most words saved first), only while a line would not fit the stage
 *  in full. Each entry keeps its full words as its title. */
export const LAYER_LEGEND_SHORT = Object.freeze({
  selected: 'white ring = selected',
  titleOnly: 'hollow = title only',
  newPage: '✓ new = just saved',
  earlier: 'half-lit = earlier answers',
  faint: 'faint = types off',
  mostLinked: 'dashed = most linked',
  orphans: 'grey = nothing links here',
  counts: 'counts under names',
});

/** Words that must never reach an app screen (T6b). Case-insensitive, whole words. */
export const FORBIDDEN = Object.freeze(['Constellation', 'Flat', 'hub', 'hubs', 'dimmed']);
export function screenWordFaults(text) {
  const t = String(text == null ? '' : text);
  return FORBIDDEN.filter((w) => new RegExp('(^|[^A-Za-z])' + w + '($|[^A-Za-z])', 'i').test(t));
}

const n = (x) => fmtCount(Math.max(0, Math.round(+x || 0)));
const plural = (x, one, many) => n(x) + ' ' + (Math.round(+x || 0) === 1 ? one : many);

/** The kicker over the head line (CSS sets it in capitals).
 *  view: 'brain' | 'answer' | 'connect'; streaming; tier; fullScreen { title, domains } */
export function kicker(o) {
  const x = o || {};
  if (x.fullScreen) {
    const parts = ['Full screen', 'Opened from Ask'];
    if (x.fullScreen.title) parts.push(String(x.fullScreen.title));
    if (x.fullScreen.domains) parts.push(x.fullScreen.domains === 1 ? 'Your one domain' : 'All ' + n(x.fullScreen.domains) + ' domains');
    return parts.join(' · ');
  }
  if (x.tier === 'still') return MAP + ' · ' + STILL_KICKER;
  if (x.view === 'connect') return MAP + ' · ' + BUTTONS.connect;
  if (x.view === 'answer') return MAP + ' · ' + (x.streaming ? 'Writing the answer' : 'The answer’s pages');
  return MAP + ' · Your brain';
}

/** The head line. Returns { text, where: { prep, domain, slot } | null }.
 *  brain: { pages, domains }; answer: { read, quoted, streaming, domain, slot };
 *  connect: { pages, domains }. */
export function headline(o) {
  const x = o || {};
  if (x.view === 'connect') {
    const pages = Math.max(0, Math.round(+x.pages || 0));
    return { text: plural(Math.max(0, pages - 1), 'step', 'steps') + ' · ' + plural(pages, 'page', 'pages') + ' · ' + plural(x.domains || 1, 'domain', 'domains'), where: null };
  }
  if (x.view === 'answer') {
    const quoted = Math.round(+x.quoted || 0);
    const read = Math.round(+x.read || 0);
    let text;
    if (read > 0) text = plural(read, 'page', 'pages') + ' read, ' + (quoted ? n(quoted) + ' quoted' : 'none quoted yet') + (x.streaming && quoted ? ' so far' : '');
    else text = quoted ? n(quoted) + ' quoted' + (x.streaming ? ' so far' : '') : 'Reading your pages…';
    return { text, where: x.domain ? { prep: 'in', domain: String(x.domain), slot: x.slot == null ? null : x.slot } : null };
  }
  return { text: plural(x.pages, 'page', 'pages') + ' in ' + plural(x.domains, 'domain', 'domains'), where: null };
}

/** The grey tier line, or null when the map draws what the setting asks for. */
export function tierLine(o) {
  const x = o || {};
  return x.lighter ? { text: TIER_LINE, mark: 'off' } : null;
}

/** What happens next, per reason — true for each:
 *  only a MEASURED step down is remembered on this computer, for an hour (a
 *  software renderer is read again each time the map opens). */
export function tierAfter(reason) {
  if (reason === 'software') return 'Auto reads this each time the map opens. Draw the full map draws it anyway, and keeps it.';
  if (reason === 'no-webgl') return 'This browser has no 3D drawing, so every setting shows this drawing.';
  return 'Auto tries one level higher again after an hour. Draw the full map does it now, and keeps it.';
}

/** What the tier line's ⓘ opens (c5). tier: 'soft' | 'light' | 'still'; reason: tiers.js REASONS key. */
export function tierExplain(o) {
  const x = o || {};
  const still = x.tier === 'still';
  const what = x.tier === 'soft' ? 'the full map drawn a little less sharp, with the same pages and the same numbers.' : still ? 'Light: a still drawing with the same pages and the same numbers.' : 'Light: a simpler map without glow, with the same pages and the same numbers.';
  const lead = x.reason === 'software' ? 'This computer draws 3D in software, so the Map stepped down by itself to ' + what
    : x.reason === 'no-webgl' ? 'This browser cannot draw the moving map, so the Map shows ' + what
    : 'The moving map drew too slowly here, so the Map stepped down by itself to ' + what;
  return {
    title: TIER_LINE,
    body: [lead + ' Your answers are not affected.', tierAfter(x.reason)],
    action: BUTTONS.openSettings,
  };
}

/** GO BACK (CN-21): the answers of this chat, one choice away. */
export const HISTORY = Object.freeze({ label: 'Answers in this conversation', latest: 'Back to latest' });
export function historyItem(k, question) {
  const q = String(question || '').replace(/\s+/g, ' ').trim();
  return 'Q' + k + ' · ' + (q.length > 60 ? q.slice(0, 59) + '…' : q);
}

/** Sources' fold for a long list (CN-20): the rows after the first ones. */
export const SOURCES_FIRST = 12;
export function andMore(k) {
  return 'and ' + n(k) + ' more quoted ' + (Math.round(+k) === 1 ? 'page' : 'pages');
}

/** "12 of 46 labelled · all in Sources" (CN-20). */
export function labelsLimited(shown, total) {
  return n(shown) + ' of ' + n(total) + ' labelled · all in Cited pages · point at a number for its title';
}

/** The quoted entry (MAP-5, never-hide): "always shown" in EVERY state and
 *  on a narrow stage too — its short form keeps the words. */
export const QUOTED_LEGEND = 'quoted — always shown, same numbers as Cited pages';
export const QUOTED_LEGEND_SHORT = 'quoted — always shown';
/** The legend: only the entries present (one line or two). */
/** Under this stage width the legend says its short words, spans the stage's
 *  width and the whole-brain inset sits above it (one line, never two). */
export const NARROW_STAGE_PX = 760;
/** Under this the selection card and a left panel have no room side by side (v4.24.1): 344 + 320 and their edges. */
export const TIGHT_STAGE_PX = 700;
export function legend(o) {
  const x = o || {};
  if (x.view === 'connect') {
    const out = [{ key: 'step', text: 'a step on the path, in order, in its domain’s colour' }];
    if (x.bridge) out.push({ key: 'bridge', text: 'where the path crosses: ' + CONNECT.sameName });
    return out;
  }
  if (x.view !== 'answer') return [];
  const out = [];
  // CN-20: many quoted pages — only some carry a title on the map, all are in Sources
  if (x.limited && x.limited.total > x.limited.shown) out.push({ key: 'limited', text: labelsLimited(x.limited.shown, x.limited.total), short: n(x.limited.shown) + ' of ' + n(x.limited.total) + ' labelled · all in Cited pages' });
  // ONE line (Ask redesign): "① quoted — same numbers as Sources · ◌ stands
  // alone: no links to the other quoted pages · • read, not quoted"
  // `short`: the words on a narrow stage (under NARROW_STAGE_PX), where the
  // full line cannot stay one line; the full words stay the entry's title.
  if (x.quoted) out.push({ key: 'quoted', text: QUOTED_LEGEND, short: QUOTED_LEGEND_SHORT });
  if (x.unlinked) out.push({ key: 'unlinked', text: UNLINKED_LEGEND, short: UNLINKED });
  if (x.read) out.push({ key: 'read', text: 'read, not quoted', short: 'read, not quoted' });
  if (x.via) out.push({ key: 'via', text: '“via …” = not quoted, links two quoted pages', short: '“via …” links two' });
  if (x.faintRing) out.push({ key: 'ring', text: 'thin ring = linked from many pages', short: 'linked from many' });
  return out;
}

/** A badge's accessible name. One numbering: the Sources number (CN-8). */
export function badgeName(num, title, o) {
  const step = o && o.step;
  return (step ? 'Step ' : 'Source ') + num + ': ' + String(title || '');
}

/** "Acidity Index · Ocean Science" when two domains have a page of that name. */
export function displayTitle(title, domainLabel, sameNameElsewhere) {
  return String(title || '') + (sameNameElsewhere && domainLabel ? ' · ' + domainLabel : '');
}

/** The title a layout node is drawn with (round V, item 5): its own title, or
 *  its file name as words — never with the `-YYYY-MM-DD-xxxx` tail the app adds
 *  to a page's file name when it has no title of its own. */
export function nodeTitle(nd) {
  const n = nd && typeof nd === 'object' ? nd : {};
  if (n.title) return cleanPageTitle(n.title);
  return n.path ? slugTitle(n.path) : '';
}

/** "via Torelle Brewery" (+ " · ‹domain›" when it sits in another domain). */
export function viaText(title, otherDomainLabel) {
  return 'via ' + String(title || '') + (otherDomainLabel ? ' · ' + otherDomainLabel : '');
}

/** The whole-brain inset's caption. */
export function insetLabel(o) {
  const x = o || {};
  if (x.view === 'connect') return 'Both ends of the path';
  if (x.domain) return 'You are here · ' + x.domain;
  return 'Your whole brain';
}

/** The still drawing's figure label (its text alternative's title). */
export function stillLabel(o) {
  const x = o || {};
  if (x.view === 'connect') return 'How the two pages link, step by step';
  if (x.view === 'answer') return 'The pages behind this answer';
  return 'Your brain, domain by domain';
}

/** Every string this module can say, for the word guard (T6b). */
export function allScreenWords() {
  const states = ['opening', 'arranging', 'queued', 'failed', 'empty'];
  const waits = states.map((state) => ({ state })).concat(Object.keys(WAITS_FOR).map((waitingFor) => ({ state: 'queued', waitingFor })));
  const out = [...waits.flatMap((w) => Object.values(waitWords(w))), ...waits.map(waitLine), waitLine({ state: 'stale' }), waitLine({ missing: 1, total: 6 }), waitLine({ missing: 2, total: 6, state: 'failed' }), MAP, STILL_KICKER, TIER_LINE, ARRANGING, UNLINKED, UNLINKED_LEGEND, REGION_LABEL, VIEW_LABEL, ...Object.values(BUTTONS)];
  for (const view of ['brain', 'answer', 'connect']) {
    for (const tier of ['full', 'light', 'still']) for (const streaming of [true, false]) out.push(kicker({ view, tier, streaming }));
    out.push(headline({ view, pages: 8, domains: 2, read: 50, quoted: 4, streaming: true, domain: 'Fermentation' }).text);
    out.push(headline({ view, pages: 1, domains: 1, read: 0, quoted: 0 }).text);
    out.push(...legend({ view, quoted: 1, read: 1, via: 1, unlinked: 1, faintRing: 1, bridge: 1 }).flatMap((e) => (e.short ? [e.text, e.short] : [e.text])));
    out.push(insetLabel({ view, domain: 'Fermentation' }), stillLabel({ view }));
  }
  out.push(kicker({ fullScreen: { title: 'Koji and miso', domains: 6 } }));
  for (const reason of ['software', 'slow', 'very-slow', 'remembered', 'no-webgl']) {
    for (const tier of ['soft', 'light', 'still']) { const e = tierExplain({ tier, reason }); out.push(e.title, ...e.body, e.action); }
  }
  out.push(badgeName(1, 'x'), badgeName(2, 'y', { step: true }), viaText('x', 'Ocean Science'));
  out.push(NEW_TAG, SHOW_ON_MAP, MORE_SOON, PANEL_TITLE, BRAIN_PROMPT, CLEARED_PROMPT, LOAD_FAILED, LOAD_FAILED_LINE,
    linkedFrom(135), linkedFrom(1), labelsLimited(12, 46), andMore(34), ...Object.values(HISTORY), historyItem(2, 'What do my notes say?'), titleOnlyWords(1), titleOnlyWords(3, true), titleOnlyAside(1), titleOnlyAside(3, true), ARRANGING_LINE, notOnMapYet(1), notOnMapYet(3), OFF_LINE, OFF_ACTION,
    ...['software', 'no-webgl', 'slow', 'remembered'].map(tierAfter), cardMeta({ kind: 'concept', linksIn: 135 }), cardMeta({ kind: 'other' }),
    ...Object.values(CONNECT), stepMeta('Fermentation', 'summary'), connectQuestion([{ title: 'A' }, { title: 'B' }]),
    ...Object.values(CHIPS), chipsSaid({ readPages: false, earlier: true, allLinks: true }),
    ...Object.values(NAV), cardFacts({ domain: 'Fermentation', kind: 'concept', linksIn: 12 }), linkedLit(0), linkedLit(1), linkedLit(7), askElsewhere('Ocean Science'), pageQuestion('Wild Miso'),
    announcePage({ title: 'Wild Miso', domain: 'Fermentation', kind: 'entity', linksIn: 3, neighbours: 5 }), announceDomain('Fermentation', 1500), announceLevel('domain', 'Fermentation'), announceLevel('brain'));
  // CN-24 / CN-25
  const two = [{ label: 'Fermentation', count: 19 }, { label: 'Ocean Science', count: 4 }];
  out.push(...Object.values(TOOLS), selectedCount(0), selectedCount(1), selectedCount(18), selectedSaid(18), byDomainWords(two), byDomainWords(two.slice(0, 1)),
    lassoLine({ count: 23, byDomain: two }), lassoLine({ count: 0 }), lassoLine({ count: 0, far: true }), lassoHint('replace'), lassoHint('add'), lassoHint('remove'),
    ...Object.values(SELECTION), selectionHead(18), selectionWhere(two), selectionWhere(two.slice(0, 1)), helperAnswerPages(12), helperReadNotQuoted(42), helperLinks(31), helperLayer(41),
    ...['replace', 'add', 'remove', 'toggle', 'clear', 'undo'].map((change) => announceSelection({ count: 18, byDomain: two, change, undoKey: '⌘Z' })),
    OUTSIDE_SELECTION, OUTSIDE_SELECTION_EARLIER, SELECTION_LINE, ASK_PAGE,
    ...Object.values(LAYER_WORDS).flatMap((v) => [v.name, v.phrase, v.source].filter(Boolean)),
    domainCounts({ pages: 900, recent: 'week', added: 6 }), domainCounts({ pages: 500, recent: 'month', added: 0 }), addedSaid(41, 'week'),
    ...Object.values(LAYER_LEGEND), ...Object.values(LAYER_LEGEND_SHORT), ...legend({ view: 'answer', limited: { shown: 12, total: 46 } }).map((e) => e.short));
  // MAP-1…16 (Amendment 7)
  const kinds = Object.keys(TYPE_WORDS);
  out.push(...kinds.flatMap((k) => [TYPE_WORDS[k].name, LAYER_STATE.only(k), onlyLabel(k), LAYER_STATE.tabLine('only', { kind: k }), LAYER_STATE.legend({ kind: k }),
      domainCounts({ pages: 240, bright: { count: 61, kind: k } }), domainCounts({ pages: 240, bright: { count: 1, kind: k } })]),
    LAYER_STATE.research, LAYER_STATE.everything, LAYER_STATE.custom, LAYER_STATE.button('Research'), LAYER_STATE.toResearch, LAYER_STATE.toResearchTip,
    ...['research', 'everything', 'custom'].map((k) => LAYER_STATE.tabLine(k, {})), LAYER_STATE.tabLine('custom', { allFaint: true }), LAYER_STATE.tabLine('custom', { faint: ['entity', 'summary'] }),
    LAYER_STATE.legend({ allFaint: true }), LAYER_STATE.legend({ faint: ['entity'] }),
    ...Object.values(LAYER_PANEL).flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v))), chipLabel(42), chipLabel(1), layersFoot('Early Computing'), layersFoot(null), undatedLine(12), undatedLine(1),
    ...Object.values(LAYER_TIPS), QUOTED_LEGEND, QUOTED_LEGEND_SHORT,
    domainCounts({ pages: 240, bright: { count: 179 } }), domainCounts({ pages: 240, bright: { count: 0 }, recent: 'week', added: 6 }));
  return out;
}
