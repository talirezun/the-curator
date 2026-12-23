// scripts/test-helpers/setup-screen.mjs — one screen of Setup as wire.js pageNow composes it (v4.22.0), from the
// REAL pure parts (left.js, tree.js, layers.js, wide.js, page.js): for the suites that read Setup without a document.
//
//   setupScreen(ov, { at, pro, wide, plan, settled, lane, runs, keyWhere, flow, flowHtml, find, away })
//     at = 'left' (default) | a section's name | 'connect' | 'agents-brain'
import { leftModel, nextCard, restWords, LAYER_TITLES } from '../../src/public/next/views/setup/left.js';
import { treeHtml, LAYER_OF, SECTION_OF, TREE_WORDS } from '../../src/public/next/views/setup/tree.js';
import { widePanelHtml, leftHtml, flowHtml as stepHtml, doorWords, endHtml } from '../../src/public/next/views/setup/wide.js';
import { startHtml, githubHtml, teamHtml, connectHtml, noProjectsHtml } from '../../src/public/next/views/setup/layers.js';
import { tokenDetailsHtml } from '../../src/public/next/views/setup/github.js';
import { sectionPageHtml, stepFrame, unreadHtml } from '../../src/public/next/views/setup/page.js';
import { levelHead, levelOneHtml, crumbHtml, cardHtml } from '../../src/public/next/views/setup/level.js';

export { LAYER_OF, SECTION_OF };
/** Every place that is a page of its own, by the section name a link uses. */
export const PLACES = Object.freeze(['left', 'get-started', 'backup', 'github', 'team', 'connect']);

export function pageBody(ov, m, o = {}) {
  const pro = o.pro === true;
  const at = o.at || 'left';
  const layer = LAYER_OF[at];
  if (at === 'left') return leftHtml(m, { runs: o.runs || null, done: [], seen: [] });
  const rows = ((ov.sections || []).find((s) => s.id === 'github') || {}).rows || [];
  return sectionPageHtml(at, 'list', layer === 'start' ? startHtml(m, ov, { keyWhere: o.keyWhere === true }) : layer === 'github' ? githubHtml(ov, { ans: o.lane || null, rows, pro })
    : layer === 'team' ? teamHtml(m, ov) : at === 'connect' ? connectHtml(m) : noProjectsHtml());
}

export function setupScreen(ov, o = {}) {
  const pro = o.pro === true;
  const wide = o.wide !== false;
  const m = leftModel(ov, { plan: o.plan || null, settled: o.settled || new Set() });
  if (!m.known) return widePanelHtml(m, { pro, title: 'Setup', hideTitle: true, bodyHtml: unreadHtml(false) });
  const at = o.at || 'left';
  const layer = LAYER_OF[at];
  const row = at === 'left' ? 'left' : layer ? 'layer:' + layer : at === 'connect' ? 'connect' : 'projects';
  const title = o.title || (layer ? LAYER_TITLES[layer] : at === 'connect' ? TREE_WORDS.connectTitle : at === 'left' ? TREE_WORDS.left : 'Projects');
  const tree = treeHtml(m, { row, kid: null }, { left: wide, find: o.find || '', away: o.away === true });
  const body = o.flowHtml !== undefined ? (wide ? stepHtml(o.flow || 'connect', o.flowHtml, true) : sectionPageHtml(at, 'flow', stepFrame(o.flow || 'connect', o.flowHtml))) : pageBody(ov, m, o);
  // The page's last line, as wire.js pageNow gives it.
  const tech = layer === 'github' && o.flowHtml === undefined ? tokenDetailsHtml(((ov.sections || []).find((s) => s.id === 'github') || {}).rows || []) : '';
  if (wide) return widePanelHtml(m, { pro, tree, title, row, door: doorWords(row), bodyHtml: body, tech });
  const card = nextCard(m, { seen: [] });
  const one = at === 'left' && o.flowHtml === undefined && o.rest !== true;
  return '<div class="su-panel" data-su-level="' + (one ? 1 : 2) + '"><div class="su-scroll">' + levelHead(m, {}) + '<div class="su-body">' +
    (one ? levelOneHtml({ done: [], card: card ? cardHtml(card, { id: 'su-card' }) : '', rest: restWords(m, card), tree, recent: true }) : crumbHtml(title) + body + endHtml(o.flowHtml === undefined ? doorWords(row) : '', row, tech)) + '</div></div></div>';
}
