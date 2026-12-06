/**
 * shared/constellation/layers-panel.js — THE LAYERS PANEL (CN-25.1, l1).
 * A popover "Layers on the map" under the tool bar's Layers button, like a
 * maps app's layer chooser. HTML from plain data; the stage (stage.js) owns
 * the element, the state and the presses. Every word is model.js's; the
 * pickers are the kit's (segmented from shared/tabs.js, the cur-switch face
 * of shared/switch.css, buttons from shared/button.js).
 *
 *   layersPanelHtml({ on, counts, facts, pro, helpers }) → HTML
 *     on       the normalised switches (layers.js normalizeLayers)
 *     counts   layerCounts() for what is in view (null where not known yet)
 *     facts    { state: 'idle'|'loading'|'ready'|'failed', undated }
 *     pro      Pro adds where each layer's data comes from (grey); every
 *              count, the locked "Always shown" row and every switch are in
 *              BOTH modes (never-hide)
 *   Presses carry data-cst-layer / data-cst-seg / data-cst-act; the stage
 *   wires them (wireSegmented for the arrow keys).
 */
import { segmented } from '../tabs.js';
import { button } from '../button.js';
import * as W from './model.js';
import { viewOf } from './layers.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The kit's switch face (shared/switch.css): role="switch", aria-checked is the state. */
function switchHtml(o) {
  return '<button type="button" role="switch" class="cur-switch cst-ly-switch" aria-checked="' + (o.on ? 'true' : 'false') + '"' +
    ' aria-label="' + esc(o.label) + '"' + (o.locked ? ' aria-disabled="true" disabled' : '') +
    (o.key ? ' data-cst-layer="' + esc(o.key) + '"' : '') + '><span class="cur-switch-knob"></span></button>';
}

function row(o) {
  const w = W.LAYER_WORDS[o.key];
  return '<div class="cst-ly-row" data-cst-row="' + o.key + '">' +
    '<div class="cst-ly-text"><p class="cst-ly-name">' + esc(w.name) + '</p><p class="cst-ly-line">' + esc(w.line) + '</p>' +
      (o.pro ? '<p class="cst-ly-source">' + esc(w.source) + '</p>' : '') + (o.extra || '') + '</div>' +
    (o.count != null ? '<span class="cst-ly-count">' + esc(o.count) + '</span>' : '<span class="cst-ly-count"></span>') +
    switchHtml({ on: o.on, label: w.name, key: o.key }) +
  '</div>';
}

export function layersPanelHtml(o) {
  const x = o || {};
  const on = x.on;
  const c = x.counts || {};
  const f = x.facts || { state: 'idle', undated: 0 };
  const pro = !!x.pro;
  const view = viewOf(on);
  const items = [{ id: 'research', label: W.LAYERS.research }, { id: 'everything', label: W.LAYERS.everything }];
  if (view === 'custom') items.push({ id: 'custom', label: W.LAYERS.custom });
  const num = (v) => (Number.isInteger(v) ? String(v) : null);
  const helper = (key, n) => (Number.isInteger(n) && n > 0 ? '<div class="cst-ly-helper">' + button({ kind: 'secondary', size: 'sm', label: W.helperLayer(n), attrs: { 'data-cst-act': 'layer-select', 'data-cst-layer-sel': key } }) + '</div>' : '');
  const factsLine = f.state === 'loading' ? '<p class="cst-ly-note">' + esc(W.LAYERS.checking) + '</p>' : f.state === 'failed' ? '<p class="cst-ly-note" data-never-pro>' + esc(W.LAYERS.noFacts) + '</p>' : '';
  let h = '<p class="cst-ly-kicker" id="cst-ly-title">' + esc(W.LAYERS.title) + '</p>' +
    '<div class="cst-ly-views">' + segmented({ id: 'cstview', label: W.LAYERS.views, items, active: view }) + '</div>' +
    // the locked first row: what no layer can hide (never-hide)
    '<div class="cst-ly-row is-locked" data-cst-row="always"><div class="cst-ly-text"><p class="cst-ly-name">' + esc(W.LAYERS.always) + '</p><p class="cst-ly-line">' + esc(W.LAYERS.alwaysLine) + '</p></div><span class="cst-ly-count"></span>' +
      switchHtml({ on: true, label: W.LAYERS.always, locked: true }) + '</div>';
  h += row({ key: 'titles', on: on.titles, pro });
  h += '<div class="cst-ly-row" data-cst-row="links"><div class="cst-ly-text"><p class="cst-ly-name">' + esc(W.LAYER_WORDS.links.name) + '</p>' +
      (pro ? '<p class="cst-ly-source">' + esc(W.LAYER_WORDS.links.source) + '</p>' : '') +
      '<div class="cst-ly-sub">' + segmented({ id: 'cstlinks', label: W.LAYERS.links, items: [{ id: 'answer', label: W.LAYERS.linksAnswer }, { id: 'all', label: W.LAYERS.linksAll }], active: on.links }) + '</div>' +
    '</div></div>';
  h += row({ key: 'read', on: on.read, count: num(c.read), pro });
  h += row({ key: 'earlier', on: on.earlier, count: num(c.earlier), pro });
  h += row({ key: 'domains', on: on.domains, pro });
  h += row({ key: 'types', on: on.types, pro });
  h += row({ key: 'mostLinked', on: on.mostLinked, count: Number.isInteger(c.mostLinked) ? W.inView(c.mostLinked) : null, pro, extra: on.mostLinked ? helper('mostLinked', c.mostLinked) : '' });
  h += row({ key: 'orphans', on: on.orphans, count: num(c.orphans), pro,
    extra: on.orphans ? '<p class="cst-ly-note">' + esc(W.LAYERS.orphansNote) + '</p>' + factsLine + helper('orphans', c.orphans) : '' });
  const recentOn = on.recent !== 'off';
  const rc = on.recent === 'month' ? c.recentMonth : c.recentWeek;
  h += row({ key: 'recent', on: recentOn, count: recentOn && Number.isInteger(rc) ? W.recentCount(rc, on.recent) : null, pro,
    extra: recentOn ? '<div class="cst-ly-sub">' + segmented({ id: 'cstrecent', label: W.LAYERS.recentWhen, items: [{ id: 'week', label: W.LAYERS.recentWeek }, { id: 'month', label: W.LAYERS.recentMonth }], active: on.recent }) + '</div>' +
      (f.state === 'ready' ? '<p class="cst-ly-note">' + esc(W.recentNote(f.undated)) + '</p>' : factsLine) + helper('recent', rc) : '' });
  h += '<p class="cst-ly-foot">' + esc(W.LAYERS.remembered) + '</p>';
  return h;
}
