#!/usr/bin/env node
/**
 * test-idle-motion.js — OFFLINE (v4.19.1, F53). A page where nothing changes draws nothing.
 *
 * One endless animation makes the browser draw every frame for as long as the page is open: the marks
 * "In progress" and "in use now" kept the app at about 60 % of a core all day. So:
 *   §1 every ENDLESS animation in the stylesheets is in ALLOWED with the work that ends it, and stands
 *      still while the window is not in front (its shorthand ends with var(--loop)); the list names
 *      none that is gone. No script starts an endless one.
 *   §2 a state's mark (in progress, in use now) carries nothing that turns; work in flight does.
 *   §3 shared/while-visible.js watchFront: data-away while hidden or not in front.
 *   §4 the scan itself catches planted ones.
 * What a page really costs is measured by scripts/resource-gate.mjs --state drawing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { marker, markerShape, inUseNowMark, MARKER_KINDS, MARKER_WORDS } from '../src/public/next/shared/status.js';
import { watchFront } from '../src/public/next/shared/while-visible.js';

const PUB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'public');
let pass = 0; let fail = 0;
const ok = (c, name, d) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : ' :: ' + JSON.stringify(d))); } };

// May turn without end, because something ends it. A STATE never belongs here.
const ALLOWED = {
  'next/shared/model-chooser.css .mdl-wait-line': 'the list of models is being read, or a second answer is awaited: replaced by what arrives, or by the sentence that it did not',
  'next/shared/model-chooser.css .mdl-runs .is-now': 'the one reply of a model test that is running; the test ends or is stopped',
  'next/views/home/first/first.css .pf-state.is-working .pf-mk::after': 'waiting for the agent that was just connected to read; it ends with its first read, or by itself after STOP_AFTER_MS (setup/proof/model.js)',
  'next/shared/marker.css .kit-mk.is-running .kit-mk-spin': 'a check or a save in flight: the word beside it ends in …',
  'next/shared/status.css .kit-chip-working .kit-chip-mark': 'a Shared Brain action or a settings check in flight',
  'next/shared/progress-ring.css .pring-orbit': 'an ingest, an answer or a download in progress (a slow fade under reduced motion)',
  'next/shared/constellation/constellation.css .cst-wait-mark': 'the map is being opened or arranged; still while it waits for something else',
  'next/shared/live-steps.css .kl-place.is-busy::after': 'live-steps: a step that works in a place (a backup looking for changes)',
  'next/shared/live-steps.css .kl-layer.is-doing::after': 'live-steps: a layer being made',
  'next/shared/live-steps.css .is-h > .kl-run.is-going': 'live-steps: a step that travels; the runner leaves the page with it',
  'next/shared/live-steps.css .is-v > .kl-run.is-going': 'the same, downwards',
  'next/shared/live-steps.css .is-h > .kl-run.is-coming': 'the same, towards here',
  'next/shared/live-steps.css .is-v > .kl-run.is-coming': 'the same, towards here, downwards',
  'next/shared/live-steps.css .is-hv > .kl-run.is-going': 'the same, on a route that turns with the width',
  'next/shared/live-steps.css .is-hv > .kl-run.is-coming': 'the same, towards here',
  'next/shared/live-steps.css .kl-share s.is-doing': 'live-steps: the domain being prepared for the phone',
  'next/views/home/pictures/pictures.css .hm-pc-link-node.is-busy::after': 'a backup in progress (Pro’s Home): the box of the backup, as a place breathes on Backup',
  'next/views/setup/setup.css .su-ph-sw > button[aria-busy="true"]': 'a May save switch press in flight: replaced when the server answers',
  'next/shell.css p[aria-busy="true"]': 'a reading on its way: the line leaves with the answer (v4.24.0)',
  'next/shared/skeleton.css .kit-sk-block': 'the same, the grey rows',
  'next/shell.css .rail-btn.is-syncing svg': 'a backup in progress',
  'next/views/sync.css .sync-now-icon.is-spinning svg': 'a backup in progress',
  'next/views/chat.css .chat-spinner': 'drawn nowhere; kept because test-next-reduced-motion.js uses it by name',
};

/** CSS text → [{ selector, value }] of every endless animation. */
function endless(css) {
  const out = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of text.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    for (const d of m[2].split(';')) {
      const x = /^\s*(?:-webkit-)?animation(?:-iteration-count)?\s*:([\s\S]*)$/.exec(d);
      if (x && /\binfinite\b/.test(x[1])) out.push({ selector: m[1].trim().replace(/\s+/g, ' '), value: x[1].trim() });
    }
  }
  return out;
}
const walk = (d, re) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'vendor' ? [] : e.isDirectory() ? walk(path.join(d, e.name), re) : re.test(e.name) ? [path.join(d, e.name)] : []));
const rel = (f) => path.relative(PUB, f).split(path.sep).join('/');

console.log('\n§1 every endless animation');
const sheets = walk(PUB, /\.(css|html)$/);
const found = sheets.flatMap((f) => endless(fs.readFileSync(f, 'utf8')).map((x) => ({ key: rel(f) + ' ' + x.selector, ...x })));
ok(sheets.length > 30, `CONTROL: ${sheets.length} stylesheets read`);
ok(found.every((x) => x.key in ALLOWED), `${found.length} endless animations, each with what ends it`, found.filter((x) => !(x.key in ALLOWED)).map((x) => x.key));
ok(Object.keys(ALLOWED).every((k) => found.some((x) => x.key === k)), 'the list names none that is gone', Object.keys(ALLOWED).filter((k) => !found.some((x) => x.key === k)));
ok(found.every((x) => /\bvar\(--loop\)$/.test(x.value)), 'each stands still while the window is not in front: … infinite var(--loop)', found.filter((x) => !/\bvar\(--loop\)$/.test(x.value)).map((x) => x.key));
const motion = fs.readFileSync(path.join(PUB, 'next/tokens/motion.css'), 'utf8');
ok(/:root\s*\{[^}]*--loop:\s*running;/.test(motion) && /:root\[data-away\]\s*\{\s*--loop:\s*paused;\s*\}/.test(motion), 'tokens/motion.css: --loop runs, and is paused under data-away');
const SCRIPTED = /iterations\s*:\s*(?:Infinity|Number\.POSITIVE_INFINITY)|animationIterationCount|animation[^'"`\n]{0,60}\binfinite\b/;
const scripts = walk(PUB, /\.js$/).filter((f) => SCRIPTED.test(fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')));
ok(scripts.length === 0, 'no script starts an endless animation', scripts.map(rel));

console.log('\n§2 a state stands still');
ok(!/is-running/.test(marker('working', { word: 'In progress' })) && !/is-running/.test(inUseNowMark()), '"In progress" and "in use now" carry nothing that turns');
const turning = MARKER_KINDS.flatMap((k) => MARKER_WORDS[k].filter((w) => /is-running/.test(marker(k, { word: w }))));
ok(turning.length > 0 && turning.every((w) => w.endsWith('…')), `the words that turn all say work in flight: ${turning.join(' · ')}`, turning);
ok(!/is-running|style=/.test(markerShape('working')), 'the shape alone (drawn inside another figure) never turns');

console.log('\n§3 the window in front');
{
  const on = {}; const at = new Set(); let focus = true;
  const win = { addEventListener: (n, f) => { on[n] = f; } };
  const doc = { hidden: false, hasFocus: () => focus, addEventListener: (n, f) => { on[n] = f; },
    documentElement: { hasAttribute: (a) => at.has(a), toggleAttribute: (a, v) => { if (v) at.add(a); else at.delete(a); } } };
  const away = () => at.has('data-away');
  watchFront(win, doc); ok(!away(), 'in front: not away');
  focus = false; on.blur(); ok(away(), 'another window in front: away');
  focus = true; on.focus(); ok(!away(), 'back in front: not away');
  doc.hidden = true; on.visibilitychange(); ok(away(), 'hidden: away');
  focus = false; doc.hidden = false; on.visibilitychange(); ok(away(), 'visible again behind another window: still away');
  ok(/^\s*watchFront\(\);/m.test(fs.readFileSync(path.join(PUB, 'next/app.js'), 'utf8')), 'the app starts it');
}

console.log('\n§4 the scan can fail');
ok(endless('@media x { .a, .b { color: red; animation: s 1s linear infinite } }')[0]?.selector === '.a, .b', 'a planted one inside @media is found');
ok(endless('.a { animation-iteration-count: infinite; }').length === 1 && endless('/* .a { animation: s 1s infinite; } */ .b { animation: s 1s 3; }').length === 0, 'the long form is found; a comment and a counted one are not');
ok(SCRIPTED.test('el.animate(k, { iterations: Infinity })'), 'a script\'s endless one is found');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
