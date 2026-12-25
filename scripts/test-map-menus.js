#!/usr/bin/env node
/**
 * test-map-menus.js — OFFLINE. v4.24.1, point 6: the menus and buttons of the Map.
 *
 * The owner: "Please do not remove any features. Just double check that everything
 * is functional 100% and update the design."
 *
 *   §1  the tool keys (V, S, L, ⌘Z): the map's own Layers panel and the button
 *       that opened it are not "somebody else's"; a field, a list, a drawer and
 *       a dialog still are
 *
 * The presses themselves, on the real page: scripts/e2e-map-menus.mjs.
 */
import { makeDocument } from './test-helpers/map-dom.js';
import { keysBelongElsewhere } from '../src/public/next/shared/constellation/stage.js';

let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 600) : '')); }
}

console.log('§1 whose keys');
{
  const page = (extra) => makeDocument('<textarea id="ask"></textarea><section id="map"><div class="cst-tools"><button id="ly" aria-haspopup="dialog" aria-expanded="true">Layers</button></div>' +
    '<div id="panel" role="dialog"><button id="sw" role="switch">s</button><button id="week" role="combobox" aria-haspopup="listbox" aria-expanded="false">Week</button></div></section>' + (extra || ''));
  const at = (d, id) => { globalThis.document = d; return keysBelongElsewhere(id ? d.getElementById(id) : d.body, d.getElementById('map')); };
  const d = page();
  ok(at(d, 'sw') === false && at(d, 'ly') === false, '★ Layers open, the focus in its panel or on its button: the keys are the map\'s');
  ok(at(d, null) === false, '★ Layers open, the focus on the page: the keys are the map\'s (its own button, opened, is no foreign menu)');
  ok(at(d, 'ask') === true && at(d, 'week') === true, 'typing in the question box, or a list in the panel: theirs');
  ok(at(page('<button aria-haspopup="listbox" aria-expanded="true">m</button>'), 'sw') === true, 'an open list anywhere: its keys');
  ok(at(page('<div role="dialog" id="other"><button id="ob">x</button></div>'), 'ob') === true, 'the focus in another dialog: its keys');
  ok(at(page('<div role="dialog" aria-modal="true"><p>x</p></div>'), 'sw') === true, 'a modal dialog open: its keys, wherever the focus is');
}

console.log('\n' + '─'.repeat(60) + '\nPassed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
