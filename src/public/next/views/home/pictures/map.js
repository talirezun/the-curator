// views/home/pictures/map.js — v4.21.0, back in v4.24.0: Pro's Home, "How your knowledge moves", drawn from
// map-model.js. DOM-FREE: returns strings (scripts/test-home-map.js renders it
// in Node). Three places side by side; a node is a link-like door (role=link,
// one press goes there).
// The wires and the line under the map are laid by map-wire.js after a paint.

import { icon } from '../../../shared/icons.js';
import { marker } from '../../../shared/status.js';

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** The door's attributes: the app's own press attributes, never a second kind of control. */
function doorAttrs(d) {
  if (!d) return '';
  if (d.setup) return ' data-setup-door="' + esc(JSON.stringify(d.setup)) + '"';
  return ' data-hm-act="' + esc(d.act) + '"' + (d.brain ? ' data-hm-brain="' + esc(d.brain) + '"' : '') + (d.target ? ' data-hm-target="' + esc(d.target) + '"' : '');
}

function nodeHtml(n) {
  const isDoor = !!n.door;
  const attrs = ' data-map-node="' + esc(n.id) + '"' + (n.brain ? ' data-brain="' + esc(n.brain) + '"' : '') + (n.off ? ' data-off="1"' : '')
    + ' data-cap="' + esc(n.cap || '') + '"' + (isDoor && n.goes ? ' data-goes="' + esc(n.goes) + '"' : '')
    + (isDoor ? ' role="link" tabindex="0"' + doorAttrs(n.door) : ' tabindex="0"');
  const badges = Array.isArray(n.badges) && n.badges.length
    ? '<span class="hm-map-monos" aria-hidden="true">' + n.badges.map((b) => '<span class="hm-map-mono" title="' + esc(b.label) + '">' + esc(b.mono) + '</span>').join('')
      + (n.more ? '<span class="hm-map-plus">+' + esc(n.more) + '</span>' : '') + '</span>' : '';
  const list = Array.isArray(n.list) && n.list.length
    ? '<ul class="hm-map-list">' + n.list.map((x) => '<li>' + icon('computer', { size: 12 }) + '<span>' + esc(x) + '</span></li>').join('') + '</ul>' : '';
  const word = n.mark ? '<span class="hm-map-mk">' + marker(n.mark.kind, Number.isInteger(n.count) ? { word: n.mark.word, count: n.count, countFirst: true } : { word: n.mark.word }) + '</span>' : '';
  return '<div class="hm-map-node' + (list ? ' is-group' : '') + (n.more_ ? ' is-more' : '') + '"' + attrs + '>'
    + '<span class="hm-map-head">' + (n.icon ? '<span class="hm-map-tile" aria-hidden="true">' + icon(n.icon, { size: 15 }) + '</span>' : '')
    + '<span class="hm-map-text"><span class="hm-map-title">' + esc(n.title) + '</span>'
    + (n.sub ? '<span class="hm-map-sub">' + esc(n.sub) + '</span>' : '') + word + badges + '</span>'
    + (isDoor ? '<span class="hm-map-go" aria-hidden="true">' + icon('chev', { size: 13 }) + '</span>' : '') + '</span>'
    + list + '</div>';
}

/** What stands under each other in one column when wide; a narrow map places every slot by itself. */
const COLUMNS = [['h'], ['m'], ['f'], ['b', 's'], ['c', 'k', 't']];

/** The whole section. m = mapModel(); '' without one. */
export function mapHtml(m) {
  if (!m || !Array.isArray(m.nodes)) return '';
  const by = (slot) => m.nodes.filter((n) => n.slot === slot);
  const folder = m.nodes.find((n) => n.id === 'folder');
  const slot = (k) => {
    if (k === 'f') {
      // The folder holds the brains' doors, so its own door is its path line (never a door around doors).
      return '<div class="hm-map-slot hm-map-f">' + (folder ? '<div class="hm-map-folder" data-map-node="folder" data-cap="' + esc(folder.cap) + '">'
        + '<span class="hm-map-path"' + (folder.door ? ' role="link" tabindex="0" data-map-door="folder" data-cap="' + esc(folder.cap) + '" data-goes="' + esc(folder.goes) + '"' + doorAttrs(folder.door) : '') + '>'
        + icon('markdown', { size: 13 }) + '<span>' + esc(folder.title) + '</span></span>'
        + by('f').filter((n) => n.id !== 'folder').map(nodeHtml).join('') + '</div>' : '') + '</div>';
    }
    return '<div class="hm-map-slot hm-map-' + k + '">' + by(k).map(nodeHtml).join('') + '</div>';
  };
  const place = (cls, ic, words, extra) => '<p class="hm-map-place ' + cls + '">' + icon(ic, { size: 13 }) + '<span>' + esc(words) + '</span>' + (extra ? '<b>' + esc(extra) + '</b>' : '') + '</p>';
  const edges = esc(JSON.stringify(m.edges.map((e) => ({ id: e.id, from: e.from, to: e.to, state: e.state, both: !!e.both, at: e.at }))));
  return '<section class="hm-map-sec" aria-labelledby="hm-map-h"><div class="hm-sec-bar"><h2 class="hm-sec-head" id="hm-map-h">How your knowledge moves</h2></div>'
    + '<div class="hm-map" data-map-edges="' + edges + '">'
    + '<svg class="hm-map-wires" aria-hidden="true" focusable="false"></svg><div class="hm-run-host" data-morph-owned aria-hidden="true"></div>'
    + '<div class="hm-map-grid">'
    + place('hm-map-p1', 'computer', m.places.here, m.thisName) + place('hm-map-p2', 'git', m.places.github) + place('hm-map-p3', 'phone', m.places.elsewhere)
    + COLUMNS.map((c) => (c.length === 1 ? slot(c[0]) : '<div class="hm-map-col">' + c.map(slot).join('') + '</div>')).join('') + '</div></div>'
    + '<p class="hm-map-cap" data-map-cap="1"><span class="hm-map-legend"><span><i class="hm-map-l-on"></i>travels now</span><span><i class="hm-map-l-off"></i>not set up</span><span>Point at a place to see what travels there; press it to go there</span></span></p>'
    + '</section>';
}
