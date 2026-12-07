/**
 * shared/constellation/layers-panel.js — THE LAYERS PANEL (Amendment 7,
 * MAP-7…12, 16; package K). A popover "Layers" under the tool bar's Layers
 * button, like a maps app's layer chooser. HTML from plain data; the stage
 * (stage.js) owns the element, the state and the presses. Every word is
 * model.js's; the pickers are the kit's (segmented from shared/tabs.js, the
 * cur-switch of shared/switch.css, buttons and the ⓘ from shared/button.js).
 *
 *   layersPanelHtml({ on, counts, facts, pro, scopeLabel, hasOthers }) → HTML
 *     on          the thirteen switches (layers.js normalizeLayers)
 *     counts      the breadcrumb's scope (layers.js scopeCounts): read,
 *                 earlier, mostLinked, orphans, recentWeek, recentMonth SELECT
 *                 (the lasso chip, whether the layer is on or off); types.*
 *                 only INFORM (plain text). null = not known yet: no number
 *     facts       { state: 'idle'|'loading'|'ready'|'failed', undated }
 *     pro         Pro adds ONLY the per-row ⓘ (the source sentence). Every
 *                 word, count, switch and the foot are in BOTH modes
 *     scopeLabel  the domain's label, or null for the whole brain (the foot)
 *     hasOthers   draw the "Other pages" row
 *
 * THE SHAPE: a pinned head (Layers · ⓘ · ✕), a body that scrolls (three fixed
 * tabs and the active one's line; the always-shown FACT; three groups of
 * ONE-LINE rows), a pinned foot ("Counts for … · remembered here" and the
 * notes that qualify a count: the undated pages, the facts being read). A row
 * never grows: a switch or a count changes nothing about its height; Added
 * recently's Week ▾ sits in its own row's empty slot (`data-cst-recent`, filled
 * by the stage); a note goes in the ⓘ or the foot.
 *
 * Hooks the stage wires: data-cst-layer · the kit segmented ids cstview and
 * cstlinks · data-cst-only · data-cst-act="layer-select" with
 * data-cst-layer-sel · data-cst-recent · data-cst-act="layers-close" (the ✕).
 * The panel is a `data-tip-bound` box: an ⓘ opens INSIDE it.
 */
import { segmented } from '../tabs.js';
import { button, iconButton, infoTip } from '../button.js';
import { icon } from '../icons.js';
import { fmtCount } from '../format.js';
import * as W from './model.js';
import { normalizeLayers, stateWords, KIND_OF_TYPE } from './layers.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The ⓘ of each row, by layer key. One LITERAL explainer key per call (scripts/test-explainer-adoption.js reads them). */
const TIP = {
  layers: () => infoTip({ id: 'cst-ly-tip-layers', key: 'map.layers' }),
  titles: () => infoTip({ id: 'cst-ly-tip-titles', key: 'map.layer-titles' }),
  links: () => infoTip({ id: 'cst-ly-tip-links', key: 'map.layer-links' }),
  read: () => infoTip({ id: 'cst-ly-tip-read', key: 'map.layer-read' }),
  earlier: () => infoTip({ id: 'cst-ly-tip-earlier', key: 'map.layer-earlier' }),
  domains: () => infoTip({ id: 'cst-ly-tip-domains', key: 'map.layer-domains' }),
  types: () => infoTip({ id: 'cst-ly-tip-types', key: 'map.layer-shapes' }),
  mostLinked: () => infoTip({ id: 'cst-ly-tip-mostlinked', key: 'map.layer-most-linked' }),
  orphans: () => infoTip({ id: 'cst-ly-tip-orphans', key: 'map.layer-orphans' }),
  recent: () => infoTip({ id: 'cst-ly-tip-recent', key: 'map.layer-recent' }),
  summaries: () => infoTip({ id: 'cst-ly-tip-summaries', key: 'map.type-summaries' }),
  entities: () => infoTip({ id: 'cst-ly-tip-entities', key: 'map.type-entities' }),
  concepts: () => infoTip({ id: 'cst-ly-tip-concepts', key: 'map.type-concepts' }),
  others: () => infoTip({ id: 'cst-ly-tip-others', key: 'map.type-others' }),
};
/** Simple keeps the two ⓘ that qualify a number or a rule it would otherwise show alone (MAP-9: the notes that
 *  explain a different figure on another screen keep their ⓘ in Simple); Pro adds the rest. */
export const SIMPLE_TIPS = Object.freeze(['orphans', 'recent']);
/** Rows near the bottom open their ⓘ upward, so a tip never leaves the scrolling body. */
const TIP_UP = new Set(['titles', 'domains', 'mostLinked', 'orphans', 'recent']);

/** What each layer draws, as the stage draws it (a 16-unit glyph, currentColor). */
const G = (body) => '<svg class="cst-ly-g" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">' + body + '</svg>';
const GLYPH = {
  read: G('<circle cx="8" cy="8" r="5.2" fill="currentColor" opacity=".22"/><circle cx="8" cy="8" r="2.6" fill="currentColor"/>'),
  earlier: G('<circle cx="8" cy="8" r="5" fill="currentColor" opacity=".4"/>'),
  links: G('<path d="M2 12L8 4l6 6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>'),
  summaries: G('<rect x="3.5" y="3.5" width="9" height="9" rx="1" fill="currentColor"/>'),
  entities: G('<circle cx="8" cy="8" r="5" fill="currentColor"/>'),
  concepts: G('<path d="M8 2.6l5.6 10H2.4z" fill="currentColor"/>'),
  others: G('<circle cx="8" cy="8" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5"/>'),
  types: G('<circle cx="4" cy="5" r="2.4" fill="currentColor"/><path d="M11.5 2.2l2.8 5h-5.6z" fill="currentColor"/><rect x="5.6" y="9.6" width="4.6" height="4.6" fill="currentColor"/>'),
  titles: G('<path d="M3.5 4h9M8 4v8.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
  domains: G('<rect x="1.5" y="4" width="13" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M4.5 8h7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>'),
  mostLinked: G('<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.4 1.8"/><circle cx="8" cy="8" r="2" fill="currentColor"/>'),
  orphans: G('<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".7"/><circle cx="8" cy="8" r="2" fill="currentColor"/>'),
  recent: G('<circle cx="6.5" cy="9.5" r="2.4" fill="currentColor"/><path d="M10 5.2l1.7 1.7 3-3.3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>'),
};
/** The layers whose glyph wears the domain's own colour (the dots the stage lights in it). */
const DOMAIN_GLYPH = new Set(['read', 'earlier']);

/** A kit button with a `title` (the kit's attrs take only data-* and aria-*; a tooltip is the one thing added after). */
function withTitle(html, text) { return html.replace('<button ', '<button title="' + esc(text) + '" '); }

/** The kit's switch face (shared/switch.css): role="switch", aria-checked is the state. */
function switchHtml(o) {
  return '<button type="button" role="switch" class="cur-switch cst-ly-switch" aria-checked="' + (o.on ? 'true' : 'false') + '"' +
    ' aria-label="' + esc(o.label) + '" data-cst-layer="' + esc(o.key) + '"><span class="cur-switch-knob"></span></button>';
}

/** A count that SELECTS: always this chip, whether its layer is on or off (MAP-10). Nothing counted: the chip is disabled. */
function chip(key, n) {
  if (!Number.isInteger(n) || n < 0) return '';
  const say = W.chipLabel(n);
  const b = button({ kind: 'secondary', size: 'sm', icon: 'lasso', label: fmtCount(n), disabled: n === 0,
    attrs: { 'data-cst-act': 'layer-select', 'data-cst-layer-sel': key, 'aria-label': say } });
  return withTitle(b.replace('class="btn ', 'class="btn cst-ly-chip '), say);
}
/** A count that only INFORMS: plain tabular text. */
function plain(n) { return Number.isInteger(n) && n >= 0 ? '<span class="cst-ly-ct">' + esc(fmtCount(n)) + '</span>' : ''; }

function row(key, o) {
  const x = o || {};
  const w = W.LAYER_WORDS[key];
  const showTip = x.pro || SIMPLE_TIPS.includes(key);
  const tip = showTip ? '<span class="cst-ly-tip' + (TIP_UP.has(key) ? ' cst-ly-tip-up' : '') + '">' + TIP[key]() + '</span>' : '';
  const phrase = x.phraseHtml != null ? x.phraseHtml : (w.phrase ? '<span class="cst-ly-ph">' + esc(w.phrase) + '</span>' : '');
  const control = x.ctl != null ? x.ctl : (x.count || '');
  return '<div class="cst-ly-row' + (x.on === false ? ' is-off' : '') + '" data-cst-row="' + key + '">' +
    '<span class="cst-ly-glyph' + (DOMAIN_GLYPH.has(key) ? ' is-dom' : '') + '" aria-hidden="true">' + GLYPH[key] + '</span>' +
    '<span class="cst-ly-nm"><span class="cst-ly-name">' + esc(w.name) + '</span>' + tip + phrase + (x.only || '') + '</span>' +
    '<span class="cst-ly-ctl' + (x.noSwitch ? ' is-wide' : '') + '">' + control + '</span>' +
    (x.noSwitch ? '' : switchHtml({ on: x.on !== false, label: w.name, key })) +
  '</div>';
}

function typeRow(typeKey, on, counts, pro) {
  const kind = KIND_OF_TYPE[typeKey];
  return row(typeKey, {
    on: on[typeKey], pro, count: plain((counts.types || {})[kind]),
    only: '<button type="button" class="cst-ly-only" data-cst-only="' + kind + '" aria-label="' + esc(W.onlyLabel(kind)) + '" title="' + esc(W.onlyLabel(kind)) + '">' + esc(W.LAYER_PANEL.only) + '</button>',
  });
}

export function layersPanelHtml(o) {
  const x = o || {};
  const on = normalizeLayers(x.on);
  const c = x.counts || {};
  const f = x.facts || { state: 'idle', undated: 0 };
  const pro = !!x.pro;
  const hasOthers = !!x.hasOthers;
  const sw = stateWords(on, { hasOthers });
  const tab = sw.key === 'only' ? 'custom' : sw.key;
  const P = W.LAYER_PANEL;

  const tabs = segmented({ id: 'cstview', label: P.views, active: tab,
    items: [{ id: 'research', label: W.LAYER_STATE.research }, { id: 'everything', label: W.LAYER_STATE.everything }, { id: 'custom', label: W.LAYER_STATE.custom }] });
  const recentOn = on.recent !== 'off';
  const rc = on.recent === 'month' ? c.recentMonth : c.recentWeek;
  const linksSeg = segmented({ id: 'cstlinks', label: P.links, active: on.links,
    items: [{ id: 'answer', label: P.linksAnswer }, { id: 'all', label: P.linksAll }] });

  let body = '<div class="cst-ly-views" data-cst-row="views">' + tabs + '<p class="cst-ly-tabline" role="status">' + esc(sw.tabLine) + '</p></div>' +
    '<p class="cst-ly-fact" data-cst-row="always" data-never-pro>' + icon('lock', { size: 14 }) + '<span>' + esc(P.always) + '</span></p>';

  body += '<div class="cst-ly-group" data-cst-group="answer"><p class="cst-ly-gh"><span>' + esc(P.groups.answer) + '</span></p>' +
    row('read', { on: on.read, pro, count: chip('read', c.read) }) +
    row('earlier', { on: on.earlier, pro, count: chip('earlier', c.earlier) }) +
    row('links', { pro, noSwitch: true, ctl: linksSeg }) +
  '</div>';

  const types = ['summaries', 'entities', 'concepts'].concat(hasOthers ? ['others'] : []);
  body += '<div class="cst-ly-group" data-cst-group="types"><p class="cst-ly-gh"><span>' + esc(P.groups.types) + '</span><span class="cst-ly-gm">' + esc(P.typesNote) + '</span></p>' +
    types.map((k) => typeRow(k, on, c, pro)).join('') +
    row('types', { on: on.types, pro, phraseHtml: '<span class="cst-ly-ph"><span aria-hidden="true">● ▲ ■ </span>' + esc(W.LAYER_WORDS.types.phrase) + '</span>' }) +
  '</div>';

  body += '<div class="cst-ly-group" data-cst-group="map"><p class="cst-ly-gh"><span>' + esc(P.groups.map) + '</span></p>' +
    row('titles', { on: on.titles, pro }) +
    row('domains', { on: on.domains, pro }) +
    row('mostLinked', { on: on.mostLinked, pro, count: chip('mostLinked', c.mostLinked) }) +
    row('orphans', { on: on.orphans, pro, count: chip('orphans', c.orphans) }) +
    row('recent', { on: recentOn, pro, count: (recentOn ? '<span class="cst-ly-recent" data-cst-recent></span>' : '') + chip('recent', rc) }) +
  '</div>';

  // the pinned foot: the scope of every number, and the notes that qualify one (never behind an ⓘ)
  const needsFacts = on.orphans || recentOn;
  const notes = [];
  if (needsFacts && f.state === 'loading') notes.push(P.checking);
  else if (needsFacts && f.state === 'failed') notes.push(P.noFacts);
  if (recentOn && f.state === 'ready') { const u = W.undatedLine(f.undated); if (u) notes.push(u); }
  const foot = '<div class="cst-ly-foot" data-never-pro><p class="cst-ly-scope">' + esc(W.layersFoot(x.scopeLabel)) + '</p>' +
    notes.map((t) => '<p class="cst-ly-note">' + esc(t) + '</p>').join('') + '</div>';

  const head = '<div class="cst-ly-head"><p class="cst-ly-title" id="cst-ly-title">' + esc(P.title) + '</p><span class="cst-ly-tip">' + TIP.layers() + '</span>' +
    '<span class="cst-ly-x">' + iconButton({ icon: 'x', size: 'sm', label: P.close, attrs: { 'data-cst-act': 'layers-close' } }) + '</span></div>';

  return '<div class="cst-ly" data-tip-bound>' + head + '<div class="cst-ly-body">' + body + '</div>' + foot + '</div>';
}

// ── the ✕ (data-cst-act="layers-close") ─────────────────────────────────
// The stage wires the press; until it does (and as a guard for a host that
// mounts this panel without it) a press that left the panel open presses the
// Layers button once more — which closes it. Idempotent: a panel the stage
// already closed is left alone.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && !globalThis.__cstLayersCloseWired) {
  globalThis.__cstLayersCloseWired = true;
  document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest ? e.target.closest('[data-cst-act="layers-close"]') : null;
    const panel = t && t.closest('.cst-layers');
    if (!panel) return;
    const root = panel.closest('.cst');
    setTimeout(() => {
      if (panel.hidden || !root) return;
      const b = root.querySelector('.cst-tools [data-cst-act="layers"]');
      if (b) b.click();
    }, 0);
  });
}

// ── Esc: the open ⓘ first, then the panel (m3) ───────────────────────────
// The stage closes the panel on Esc and stops the event, which would keep the
// kit's own Esc (close the ⓘ, focus back on it) from ever running. While an ⓘ
// is open inside the panel a capture-phase guard marks the key handled
// (defaultPrevented: the stage's and Ask's handlers skip it) and lets it travel on to the
// kit, which closes the tip; the next Esc finds no tip open and closes the panel.
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && !globalThis.__cstLayersEscWired) {
  globalThis.__cstLayersEscWired = true;
  // on `window`, capture phase: before Ask's own capture-phase Esc (views/chat/map.js onKey steps the map out, which closes the panel)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !e.target || !e.target.closest) return;
    const panel = e.target.closest('.cst-layers');
    if (panel && panel.querySelector('[data-tx-info][aria-expanded="true"]')) e.preventDefault();
  }, true);
}
