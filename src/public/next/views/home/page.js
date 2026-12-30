// views/home/page.js — HOME's markup from the kit (v4.23.0; v4.26.0 Simple uses needs-near).
//
// DOM-FREE: returns strings, so the suites render it in Node. Default Home, in this order: what
// needs you (views/home/needs-near.js inside .hm-near — the same card, order and fold as Pro),
// the box to ask, three ways to carry on, one quiet line with the backup's state.

import { button } from '../../shared/button.js';
import { mapDoorHtml } from '../../shared/map-door.js';
import { markerShape } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { objectPage } from '../../shared/object-page.js';
import { quietLine } from '../../shared/bands.js';
import { identitySlotClass } from '../../shared/sidebar.js';
import { fmtCount } from '../../shared/format.js';
import { optionButton } from '../setup/page.js';
import { askerOf, fmtBackDay } from './model.js';
import { needsNearHtml, fixButton, needIcon } from './needs-near.js';
import { CITES_MAX } from './carry.js';
import { firstHost, needsBeside } from './first/page.js';

export { fixButton, needIcon };

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}
const attrText = (a) => Object.entries(a).map(([k, v]) => ' ' + k + '="' + esc(v) + '"').join('');

// ── What needs you ─────────────────────────────────────────────────────────
/** Compact Needs you card inside .hm-near (same functions, order and fold rule as Pro; no note inside the card). */
function nowHtml(m, nearUi = m && m.nearUi) {
  return '<div class="hm-near">'
    + needsNearHtml(m && m.loading ? { loading: true } : { ...m, note: null }, nearUi || {}, {
      presence: m && m.presence,
      askerOf,
      fmtDay: fmtBackDay,
      askAlso: true,
      simple: true,
    })
    + '</div>';
}

/** The last line: where the brain lies and, when there is one, backupFoot()'s word about the backup. */
function footHtml(m) {
  const n = m && m.note;
  let note = '';
  if (n && n.words) {
    const id = n.id || n.kind || '';
    const tone = n.tone || 'off';
    const running = tone === 'working' ? ' is-running' : '';
    note = '<span' + attrText({ class: 'kit-mk kit-mk-' + tone + running + ' hm-foot-mk', 'data-state': tone, 'data-hm-note': id, 'data-never-pro': '' }) + '>'
      + markerShape(tone, 14) + '<span class="kit-mk-word">' + esc(n.words) + '</span></span>'
      + (n.press ? ' ' + optionButton({ cls: 'kit-link', id: 'hm-note', extra: ' data-hm-act="backup"', inner: esc(n.press) }) : '');
  }
  return quietLine({ path: (m && m.folder ? m.folder : 'your knowledge folder') + ' · plain markdown, yours', kind: 'markdown', noteHtml: note });
}

// ── Ask, Carry on, the first steps ─────────────────────────────────────────

/** The box's lower line: which domain, Add a source, Ask with its price. `picker` is the kit's listbox (trusted); without it the one domain is a word. */
export function askBarHtml(a) {
  const dot = identitySlotClass(a.slot);
  return '<span class="hm-ask-in">' + (dot ? '<span class="cur-sb-dot ' + dot + '" aria-hidden="true"></span>' : '') + (a.picker || '<span class="hm-ask-name">' + esc(a.name) + '</span>') + '</span>' +
    '<span class="hm-ask-acts">' + button({ kind: 'secondary', label: 'Add a source', icon: 'plus', id: 'hm-add', attrs: { 'data-hm-act': 'add' } }) +
      mapDoorHtml({ domain: a.slug, view: 'home', id: 'hm-map', not: a.pages === 0 ? 'add a source first' : '' }) +
      button({ kind: 'primary', id: 'hm-ask', attrs: { 'data-hm-act': 'ask', 'data-never-pro': '', 'aria-keyshortcuts': 'Meta+Enter Control+Enter' }, ...a.button }) + '</span>';
}
/** The box is Home's own to keep (`data-morph-owned`): a repaint never touches the words being typed. */
function askHtml(a) {
  if (!a) return '';
  return '<section class="hm-ask" id="hm-askbox" data-morph-owned aria-label="Ask your brain">' +
    '<textarea class="hm-ask-text" id="hm-ask-text" rows="2" placeholder="Ask your brain anything…" aria-label="Ask your brain">' + esc(a.draft) + '</textarea>' +
    '<div class="hm-ask-bar" id="hm-ask-bar">' + askBarHtml(a) + '</div></section>';
}

const CARRY = Object.freeze({ conversation: ['chat', 'Conversation'], project: ['project', 'Project'], added: ['source', 'Added'] });
/** Parts of a whole as one bar: [[name, how many]]. */
function barHtml(parts, cls) {
  const total = parts.reduce((t, [, k]) => t + k, 0);
  const gap = 1;
  let x = 0;
  const w = (100 - gap * (parts.length - 1)) / total;
  return '<svg class="hm-bar ' + cls + '" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" focusable="false">' + parts.map(([name, k]) => {
    const r = '<rect data-part="' + esc(name) + '" x="' + x.toFixed(2) + '" y="0" width="' + (k * w).toFixed(2) + '" height="6"/>';
    x += k * w + gap;
    return r;
  }).join('') + '</svg>';
}
function carryArt(c) {
  if (c.kind === 'conversation' && c.cites > 0) {
    const dot = identitySlotClass(c.slot);
    return '<span class="hm-cites" aria-hidden="true">' + Array.from({ length: Math.min(c.cites, CITES_MAX) }, (x, i) => '<span class="' + (dot || 'is-plain') + '">' + (i + 1) + '</span>').join('')
      + (c.cites > CITES_MAX ? '<em>+' + fmtCount(c.cites - CITES_MAX) + '</em>' : '') + '</span><span class="visually-hidden">' + fmtCount(c.cites) + (c.cites === 1 ? ' page' : ' pages') + ' quoted, </span>';
  }
  if (c.kind === 'project' && c.plan) {
    // Up to twelve tasks: one part each, so the bar can be counted; more: one part per state.
    const each = c.plan.total <= 12 ? c.plan.parts.flatMap(([k, n]) => Array.from({ length: n }, () => [k, 1])) : c.plan.parts;
    return barHtml(each, 'is-plan');
  }
  if (c.kind === 'added' && c.kinds.length) return barHtml(c.kinds, 'is-kinds');
  return '';
}
function carryHtml(cards) {
  if (!Array.isArray(cards) || !cards.length) return '';
  return '<section class="hm-carry" aria-labelledby="hm-carry-h"><h2 class="hm-sec-head" id="hm-carry-h">Carry on</h2><div class="hm-carry-list">' + cards.map((c, i) => {
    const g = c.go;
    const attrs = { 'data-hm-act': g.act, ...(g.target ? { 'data-hm-target': g.target } : {}), ...(g.id ? { 'data-hm-id': g.id } : {}), ...(g.domain ? { 'data-hm-domain': g.domain, 'data-hm-project': g.project } : {}) };
    return '<button type="button" class="hm-go" id="hm-carry-' + i + '" data-carry="' + c.kind + '"' + attrText(attrs) + '>' +
      '<span class="hm-go-kind">' + icon(CARRY[c.kind][0], { size: 14 }) + CARRY[c.kind][1] + '</span>' +
      '<span class="hm-go-title">' + esc(c.title) + '</span>' + carryArt(c) + '<span class="hm-go-foot">' + esc(c.foot) + '</span></button>';
  }).join('') + '</div></section>';
}

/** Before the first page: what The Curator does, in three steps. */
function helloHtml() {
  const step = (ic, words) => '<li><span class="hm-hello-ic" aria-hidden="true">' + icon(ic, { size: 28 }) + '</span>' + words + '</li>';
  return '<ol class="hm-hello">' + step('source', 'Drop in what you read') + step('you', 'It becomes linked pages') + step('chat', 'Ask, with the source beside it') + '</ol>';
}

/**
 * Default Home. m: { loading, levels, put: what "Not now" put off, unchecked, missing, known, presence, sentence, ask, carry, hello, folder, note }
 *   ask    { draft, slot, name, picker?, button } or null (no key or no domain: Setup's rows say so)
 *   note   backupFoot(): the foot's word about the backup, or null
 */
export function homePageHtml(m, nearUi = m && m.nearUi) {
  const draw = (x) => nowHtml(x, nearUi);
  return '<div class="hm-page">' + objectPage({
    title: 'Home', statusSentence: m.sentence || '',
    body: '<div class="hm-body">' + (m.first ? firstHost() + needsBeside(m, draw) : draw(m)) + askHtml(m.ask) + carryHtml(m.carry) + (m.hello && !m.first ? helloHtml() : '') + '</div>',
    after: footHtml(m),
  }) + '</div>';
}

/** Pro's Home is drawn by views/home/work/page.js into this place, which a repaint leaves alone. */
export function workHostHtml() { return '<div class="hm-work" id="hm-work" data-morph-owned></div>'; }
