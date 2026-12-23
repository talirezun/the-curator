// views/projects/pictures/travels.js — PRO'S PROJECT PAGE: HOW IT TRAVELS (v4.17.0 to v4.22.0; back in v4.24.0 as in the
// owner's picture of 2026-12-23): the computers on top, and one line per way between them, from GET
// /api/setup/connect/travel, which the page reads anyway. Each way is a press to the place that looks after it. A thing
// that arrived makes its one journey; a backup that goes is the Backup page's own runner (shared/live-steps.js). DOM-FREE.

import { icon } from '../../../shared/icons.js';
import { fmtAgeSkew } from '../../../shared/format.js';
import { route as routeHtml } from '../../../shared/live-steps.js';
import { LANE_TITLES } from '../../../shared/travel.js';
import { LAST_CHANGE, KEPT_IN_STEP, KEEP_COMPUTERS_IN_STEP } from '../../../shared/words.js';
import { optionButton } from '../../setup/page.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const said = (w) => (typeof w === 'string' ? w : w && typeof w === 'object' ? str(w.simple) || str(w.pro) : '');
const ICON = { curator: 'curator', backup: 'sync', git: 'git', here: 'computer' };
/** The server's names of what travels, in the words of this page. */
const WORD = { foundations: 'documents', Tasks: 'plan' };
const carried = (l) => arr(l.carries).map((w) => WORD[w] || w).join(', ');
/** What arrived longer ago than this has made its journey before the page was opened. */
const NEWS_MS = 2 * 60 * 1000;

/** Where a way is looked after: Setup's place for it. */
function doorOf(l, o) {
  if (l.fix && typeof l.fix === 'object') return l.fix;
  if (l.route === 'here') return { section: 'connect' };
  return l.id === 'lane' ? { section: 'backup', item: 'backup', flow: 'lane' } : { section: 'backup', item: 'backup' };
}

/** A way's press: Setup's place for it; the repository's files (CLAUDE.md, AGENTS.md) stand on this page's own tab Agents. */
const goes = (l, o) => (l.route === 'git' && !l.fix ? ' data-pp-act="agents"' : ' data-setup-door="' + esc(JSON.stringify(doorOf(l, o))) + '"');

/**
 * THE PICTURE. `m` = the route's answer; o = { domain, project, now, live: home/pictures/live.js liveView()|null }. '' until it was read.
 */
export function howItTravelsHtml(m, o = {}) {
  if (!m || typeof m !== 'object') return '';
  const now = Number.isFinite(o.now) ? o.now : Date.now();
  const laneOn = !!(m.lane && m.lane.on === true);
  const pc = (c, other) => {
    const age = c && (c.changeAt || c.laneAt || c.asOf) ? fmtAgeSkew(c.changeAt || c.laneAt || c.asOf, now) : '';
    return '<span class="pp-pc' + (other ? ' is-other' : '') + '">' + icon('computer', { size: 18 }) + '<span><strong>' + esc(str(c && c.name) || 'A computer') + '</strong><small>'
      + esc(!other ? 'this computer' : laneOn && (c.via === 'lane' || c.route === 'lane') ? LAST_CHANGE(age) : age ? 'as of ' + age : 'as of a time not known') + '</small></span></span>';
  };
  const way = (l) => {
    if (!l || !ICON[l.route]) return '';
    const off = l.state === 'off'; const broken = l.state === 'broken';
    const words = said(l.words).replace(/ · Fix in Setup$/, '');
    const inStep = l.id === 'lane' && (!l.connection || l.connection === 'ok' || l.connection === 'quiet');
    const title = l.id === 'lane' ? (inStep && !off ? KEPT_IN_STEP.charAt(0).toUpperCase() + KEPT_IN_STEP.slice(1) : KEEP_COMPUTERS_IN_STEP) : l.id === 'backup' ? 'Backup' : said(l.title) || LANE_TITLES[l.route];
    const at = l.moved ? Date.parse(l.moved.at || '') : NaN;
    const live = l.id === 'backup' && o.live ? o.live : null;
    const run = live && live.run ? live.run : !broken && Number.isFinite(at) && now - at < NEWS_MS ? { icon: 'handoff', how: 'there', n: at } : undefined;
    const line = l.route === 'here' ? '<span class="pp-line is-here"></span>'
      : '<span class="pp-line">' + routeHtml({ id: 'pp-way-' + (l.id || l.route), dir: 'h', state: broken ? 'bad' : off ? 'dim' : l.route === 'git' ? '' : 'lit', run }) + (str(l.through) ? '<em>' + esc(l.through) + '</em>' : '') + '</span>';
    const right = live && live.words ? live.words : words || (l.moved && said(l.moved.what) ? said(l.moved.what) + (Number.isFinite(at) ? ', ' + (fmtAgeSkew(l.moved.at, now) || '') : '') : l.route === 'here' ? 'stays here' : l.route === 'git' ? 'by you or your agent' : '');
    return '<li class="pp-way" data-lane="' + esc(l.id || l.route) + '" data-state="' + (broken ? 'broken' : off ? 'off' : 'ok') + '">' + optionButton({ cls: 'pp-way-b', id: 'prj-way-' + (l.id || l.route), extra: goes(l, o) + ' aria-label="' + esc([title, carried(l), right].filter(Boolean).join(': ') + (l.route === 'git' && !l.fix ? '. See what the agents follow' : '. Open it in Setup')) + '"', inner: ''
      + '<span class="pp-way-n">' + icon(ICON[l.id] || ICON[l.route], { size: 15 }) + '<span><strong>' + esc(title) + '</strong><small>' + esc(carried(l)) + '</small></span></span>' + line
      + '<span class="pp-way-s">' + (broken ? '<i class="kit-lane-need" aria-hidden="true"></i>' : '') + esc(right) + '</span>' }) + '</li>';
  };
  // The other computers' ages stand under their names: the note's first sentence only.
  const note = (/^[^.]+\./.exec(said(m.appClosedNote)) || [''])[0];
  return '<section class="pp-travel" aria-labelledby="prj-travel-h"><div class="prj-eyebrow-bar"><h2 class="prj-eyebrow" id="prj-travel-h">How it travels</h2></div><div class="prj-card pp-ways">'
    + '<div class="pp-pcs">' + pc(m.here, false) + '<span class="pp-pcs-r">' + arr(m.others).map((c) => pc(c, true)).join('') + '</span></div><ul>' + arr(m.lanes).map(way).join('') + '</ul>' + (note ? '<p class="prj-sub">' + esc(note) + '</p>' : '') + '</div></section>';
}
