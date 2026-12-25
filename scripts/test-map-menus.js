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
 *   §2  THE INVENTORY: every control, count, ⓘ, hover text and state of v4.24.0's
 *       map, in the state it belongs to, drawn by the real parts. A line here goes
 *       only with the owner's yes to that very thing.
 *   §3  what is new: one line for the narrow card, short row names with the full
 *       sentence behind them, solid grounds, one place for every left panel
 *
 * The presses themselves, on the real page: scripts/e2e-map-menus.mjs.
 */
import { makeDocument } from './test-helpers/map-dom.js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as W from '../src/public/next/shared/constellation/model.js';
import * as L from '../src/public/next/shared/constellation/layers.js';
import { layersPanelHtml } from '../src/public/next/shared/constellation/layers-panel.js';
import { selectCardHtml } from '../src/public/next/shared/constellation/select-card.js';
import { mapHeadHtml, mapConnectPanelHtml, mapPanelHtml, hideListButtonHtml, mapFailedHtml } from '../src/public/next/views/chat/page.js';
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

const text = (h) => String(h).replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** Every piece must be there; what is missing is named. */
function has(name, html, pieces) {
  const t = text(html);
  const gone = pieces.filter((p) => (p instanceof RegExp ? !p.test(html) : !(t.includes(p) || html.includes(p))));
  ok(gone.length === 0, name + ' (' + pieces.length + ')', gone.map(String));
}

console.log('\n§2 the inventory');
{
  // ── the head ──
  const base = { hasAnswer: true, read: 7, quoted: 7, domainName: 'Fermentation', dotClass: 'cur-sb-dot-7', tier: 'full', mode: 'auto', question: 'What is koji?' };
  const buttons = ['id="chat-map-connect"', 'Connect two pages', 'title="Find the pages that link two pages"', 'id="chat-map-clear"', 'Clear the map', 'title="Remove this answer from the map"', 'id="chat-map-full"', 'id="chat-map-close"', 'data-map-close'];
  has('★ the head on an answer', mapHeadHtml(base), ['What is koji?', '7 pages read, 7 quoted', 'Fermentation', 'cur-sb-dot-7', 'aria-label="Full screen"', 'aria-label="Close the map"', ...buttons]);
  has('while the answer is written', mapHeadHtml({ ...base, streaming: true, quoted: 4 }), ['4 quoted so far', 'What is koji?']);
  has('★ an answer from a selection, a layer view, a selection, pages not on the map', mapHeadHtml({ ...base, selHeadline: '35 selected · 30 read in full, 5 by title only · 34 quoted', stateSaid: 'Concepts only', selectedSaid: '10 selected', notOnMap: 3 }),
    ['35 selected · 30 read in full, 5 by title only · 34 quoted', 'Concepts only', '10 selected', '3 quoted pages are not on the map yet']);
  has('a page quoted from its title only', mapHeadHtml({ ...base, titleOnly: 1 }), ['7 quoted (1 from its title only)']);
  has('★ the list of answers and the way back to the newest', mapHeadHtml({ ...base, historyHtml: '<button id="chat-map-history"></button>', latestHtml: '<button id="chat-map-latest">Back to latest</button>' }), ['id="chat-map-history"', 'id="chat-map-latest"', 'Back to latest', '7 pages read']);
  const cleared = mapHeadHtml({ ...base, hasAnswer: false, question: '', answers: 2, nothingShown: true });
  has('★ after Clear', cleared, ['Map cleared · pick an answer to show it']);
  ok(!/chat-map-clear/.test(cleared), 'nothing left to clear: no Clear the map');
  has('no answer yet', mapHeadHtml({ ...base, hasAnswer: false, question: '', answers: 0 }), ['Ask a question to light the pages it reads', 'id="chat-map-connect"']);
  has('★ large: its words, the way out with its key', mapHeadHtml({ ...base, full: true, fullScreen: { title: 'Koji and miso', domains: 8 } }), ['title="Full screen · Opened from Ask · Koji and miso · All 8 domains · What is koji?"', 'Leave full screen', 'Esc', 'aria-keyshortcuts="Escape"']);
  has('★ opened from another page: its pages, the way back by name', mapHeadHtml({ ...base, hasAnswer: false, question: '', full: true, backTo: 'Back to Home', pages: 1270 }), ['1,270 pages', 'Fermentation', 'Back to Home', 'Leave full screen']);
  has('a long name: short on the button, whole in its hover text', mapHeadHtml({ ...base, hasAnswer: false, question: '', full: true, backTo: 'Back to The archive of old…', backTitle: 'Back to The archive of old machines', pages: 12 }), ['>Back to The archive of old…<', 'title="Back to The archive of old machines"']);
  has('a map that waits, and one that failed with Try again', mapHeadHtml({ ...base, waiting: { state: 'arranging' } }) + mapHeadHtml({ ...base, waiting: { state: 'failed' } }), ['Arranging your map of this domain', 'could not be prepared', 'data-map-again', 'Try again']);
  has('★ the lighter drawing: the line, its ⓘ, Draw the full map, Open Settings', mapHeadHtml({ ...base, tier: 'light', tierReason: 'slow', tipOpen: true }), ['Running lighter on this computer', 'id="chat-map-tier-info"', 'aria-expanded="true"', 'id="chat-map-full-tier"', 'Draw the full map', 'id="chat-map-open-settings"', 'Open Settings', 'data-icon="gear"']);
  has('the still drawing says so', mapHeadHtml({ ...base, tier: 'still' }), ['Running lighter on this computer · still drawing']);
  ok(!/chp-map-kicker/.test(mapHeadHtml(base)) && /in <span class="cur-sb-dot/.test(mapHeadHtml(base)) && !/data-kit-segmented/.test(mapConnectPanelHtml({ state: 'pick' })) , 'each thing once: no small words over the title, no switch beside the button and the ×');
  // ── Connect ──
  const steps = [{ title: 'Koji', domainLabel: 'Fermentation', kind: 'concept', dotClass: 'cur-sb-dot-7' }, { title: 'Culture', domainLabel: 'Fermentation', kind: 'entity' }, { title: 'Culture', domainLabel: 'Urban Design', kind: 'entity', bridge: true }];
  const cn = (o) => mapConnectPanelHtml({ pickersHtml: '<i id="chat-map-from"></i><i id="chat-map-to"></i>', hasAnswer: true, ...o });
  has('★ Connect: its name, From and To, the way, Free and its ⓘ, the priced question', cn({ state: 'found', steps, domains: 2, askHtml: '<button id="chat-map-ask-link">Ask about this link</button>' }),
    ['Connect two pages', 'id="chat-map-from"', 'id="chat-map-to"', 'How they link in your pages', '2 steps · 3 pages · 2 domains', 'data-map-step="0"', 'data-map-step="2"', 'Step 1: Koji, Fermentation · concept',
      'Urban Design', 'concept', 'two pages with the same name, one in each domain', 'Free · worked out from your links on this computer', 'data-explainer="map.connect-free"', 'id="chat-map-ask-link"', 'id="chat-map-connect-close"', 'Back to the answer’s pages']);
  const say = { pick: 'Pick two pages to see how your pages link them.', same: 'Pick two different pages.', working: 'Working out the path…', none: 'Your notes do not link these two', 'not-ready': 'The map is Off on this computer', failed: 'The path could not be worked out just now.' };
  for (const k of Object.keys(say)) has('Connect, ' + k + ': said in words, the two pages still there to change', cn({ state: k }), [say[k], 'id="chat-map-from"', 'id="chat-map-to"', 'id="chat-map-connect-close"']);
  // ── the selection card ──
  const sc = { count: 10, byDomain: [{ label: 'Fermentation', count: 10, hex: '#82cfff' }], helpers: { answer: 10, readNotQuoted: 5, links: 1156, path: 4 }, canUndo: true, addHtml: '<button id="add">Add pages…</button>' };
  const card = selectCardHtml(sc);
  has('★ the selection card: count, place, five ways to add, Undo, Clear', card, ['10 selected', 'in Fermentation', 'data-cst-act="sel-answer"', 'data-cst-act="sel-read"', 'data-cst-act="sel-links"', 'data-cst-act="sel-path"', '1,156', 'id="add"', 'data-cst-act="sel-undo"', 'aria-label="Undo"', 'data-cst-act="sel-clear"', 'Clear · Esc', 'aria-keyshortcuts="Meta+Z Control+Z"']);
  has('…each row\'s full sentence is still there on hover', card, ['title="Select the answer’s pages · 10"', 'title="Select the 5 read but not quoted"', 'title="Select their links · 1,156"', 'title="Select this path"']);
  has('in several domains', selectCardHtml({ ...sc, byDomain: [{ label: 'A', count: 6 }, { label: 'B', count: 4 }] }), ['in 2 domains']);
  const none = selectCardHtml({ count: 0, helpers: { answer: 3 }, canUndo: false, addHtml: '<b id="add"></b>', empty: true });
  has('nothing selected yet', none, ['Nothing selected', 'Drag around pages', 'data-cst-act="sel-answer"', 'id="add"', /disabled aria-disabled="true"[^>]*aria-label="Undo"/]);
  ok(!/sel-clear/.test(none), 'nothing selected: no Clear');
  // ── Layers ──
  const COUNTS = { read: 5, earlier: 11, mostLinked: 25, orphans: 11, recentWeek: 51, recentMonth: 580, types: { summary: 128, entity: 647, concept: 2737, other: 9 } };
  const ly = (on, o) => layersPanelHtml({ on, counts: COUNTS, facts: { state: 'ready', undated: 4 }, pro: true, scopeLabel: 'Fermentation', hasOthers: true, ...o });
  const all = ly(L.EVERYTHING);
  has('★ Layers: thirteen rows, their switches, three views, both link choices', all, ['data-kit-seg="research"', 'data-kit-seg="everything"', 'data-kit-seg="custom"', 'data-kit-segmented="cstlinks"', 'The answer’s', 'All', 'Always shown: quoted pages and your selection', 'data-cst-act="layers-close"', 'aria-label="Close Layers"',
    ...['read', 'earlier', 'summaries', 'entities', 'concepts', 'others', 'types', 'titles', 'domains', 'mostLinked', 'orphans', 'recent'].map((k) => 'data-cst-layer="' + k + '"'), 'data-cst-row="links"',
    'Read, not quoted', 'Earlier in this conversation', 'Links', 'Summaries', 'Entities', 'Concepts', 'Other pages', 'Shapes', 'Titles', 'Domains', 'Most linked', 'Nothing links here', 'Added recently', 'as you zoom', 'names and counts', 'on each dot', 'data-cst-recent']);
  has('★ its counts: five that select, four that inform, four "Only"', all, [...['read', 'earlier', 'mostLinked', 'orphans', 'recent'].map((k) => 'data-cst-layer-sel="' + k + '"'), '128', '647', '2,737', ...['summary', 'entity', 'concept', 'other'].map((k) => 'data-cst-only="' + k + '"'), 'Select the 25 pages']);
  ok(new Set([...all.matchAll(/data-explainer="([^"]+)"/g)].map((m) => m[1])).size === 14, '★ its fourteen ⓘ', [...all.matchAll(/data-explainer="([^"]+)"/g)].length);
  has('its foot: whose numbers, the pages with no date, the dates being read, and not readable', all + ly(L.EVERYTHING, { facts: { state: 'loading' } }) + ly(L.EVERYTHING, { facts: { state: 'failed' } }), ['Counts for Fermentation · remembered here', '4 pages have no date and are not marked', 'Reading the pages', 'Could not read the pages']);
  // ── large ──
  has('★ Cited pages: the list with Hide list, and the tab that brings it back', mapPanelHtml({ sourcesHtml: '<b>rows</b>' + hideListButtonHtml(), count: 11 }) + mapPanelHtml({ sourcesHtml: 'x', count: 11, hidden: true }), ['rows', 'id="chat-map-list-hide"', 'Hide list', 'id="chat-map-list-show"', 'Cited pages · 11']);
  has('the map that could not load', mapFailedHtml(), ['The map could not load on this computer', 'data-map-reload', 'Try again']);
  // ── the words of the bar, the place and the keys (the bar itself is pressed in e2e-map-menus.mjs) ──
  ok(W.TOOLS.moveKey === 'V' && W.TOOLS.selectKey === 'S' && W.TOOLS.layersKey === 'L' && W.SELECTION.toggleKey === 'X' && W.LAYER_STATE.toResearch === 'Back to Research' && W.selectedCount(0) === 'Nothing selected', 'the bar\'s words and keys');
  const stage = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src/public/next/shared/constellation/stage.js'), 'utf8');
  for (const [a, t] of [["'zoom-out'", 'zoom out'], ["'zoom-in'", 'zoom in'], ["'layers'", 'Layers'], ["'layers-research'", 'Back to Research'], ["id: 'csttool'", 'Move · Select'], ['data-cst-crumb', 'the place']]) ok(stage.includes(a), 'the bar has: ' + t);
}

console.log('\n§3 what is new');
{
  const o = { count: 3, byDomain: [{ label: 'A', count: 3 }], helpers: { answer: 9 }, canUndo: true, addHtml: '<b id="add"></b>' };
  const shut = selectCardHtml({ ...o, fold: { open: false } }); const open = selectCardHtml({ ...o, fold: { open: true } });
  ok(/3 selected/.test(shut) && /sel-undo/.test(shut) && /sel-clear/.test(shut) && /data-cst-act="sel-fold" aria-expanded="false"/.test(shut) && !/sel-answer|id="add"/.test(shut), '★ a narrow map: one line with the count, Undo, Clear and the press that unfolds the rest', shut);
  ok(/sel-answer/.test(open) && /id="add"/.test(open) && /aria-expanded="true"/.test(open) && !/sel-fold/.test(selectCardHtml(o)), 'unfolded: everything; a wide map has no such press');
  const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src/public/next/shared/constellation/constellation.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const c of ['.cst-selbox', '.cst-pcard', '.cst-card', '.cst-legend', '.cst-inset', '.cst-wait', '.cst-lasso-label', '.cst-nav']) {
    const rules = [...css.matchAll(new RegExp('(?:^|\\n)\\' + c + '\\s*\\{([^}]*)\\}', 'g'))].map((m) => m[1]).join(' ');
    ok(/background:\s*var\(--surface-(raised|inset)\)/.test(rules) && !/--cst-veil/.test(rules), 'words on ' + c + ' stand on a solid ground (fault 6: titles of the map shone through)', rules.slice(0, 200));
  }
}

console.log('\n' + '─'.repeat(60) + '\nPassed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
