#!/usr/bin/env node
/**
 * test-hidden-window.js — OFFLINE (v4.19.0). A window nobody can see does no work.
 *
 * On the Mac closing the window only hides it, so most of a day the page runs hidden.
 *   §1 shared/while-visible.js, with a hand-driven clock and document.
 *   §2 the shared age clock (the one timer every page runs), the REAL module.
 *   §3 EVERY repeating timer of the pages is known: one that is hidden-aware, or one named here with
 *      the reason it may run hidden. A new setInterval fails this until somebody decides. The list is
 *      exact in both directions, so a removed timer leaves it too.
 *
 * Chromium slows a hidden page's timers itself (to one a second, then one a minute); this is about not
 * asking the server, and through it git and the disk, for a page nobody reads. CSS animations are not
 * here: a hidden page draws no frames.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NEXT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'public', 'next');
let pass = 0; let fail = 0;
const ok = (c, name, d) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : ' :: ' + JSON.stringify(d))); } };

// A clock and a document this file drives.
let seq = 0; let now = 0; const due = new Map();
const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval };
globalThis.setTimeout = (fn, ms) => { due.set(++seq, { at: now + ms, fn }); return seq; };
globalThis.setInterval = (fn, ms) => { due.set(++seq, { at: now + ms, fn, every: ms }); return seq; };
globalThis.clearTimeout = globalThis.clearInterval = (id) => { due.delete(id); };
const run = (ms) => {
  const end = now + ms;
  for (;;) {
    const next = [...due].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
    if (!next) break;
    const [id, t] = next; now = t.at;
    if (t.every) t.at += t.every; else due.delete(id);
    t.fn();
  }
  now = end;
};
const listeners = new Map();
globalThis.document = {
  hidden: false, get visibilityState() { return this.hidden ? 'hidden' : 'visible'; },
  addEventListener: (n, f) => listeners.set(n, f), removeEventListener: (n) => listeners.delete(n),
  querySelectorAll: () => [], querySelector: () => null,
};

console.log('\n§1 the two helpers');
const V = await import('../src/public/next/shared/while-visible.js');
{
  let n = 0;
  const id = setInterval(V.whileVisible(() => { n++; }), 1000);
  run(5000); ok(n === 5, 'CONTROL: visible, every tick runs', n);
  document.hidden = true; run(60_000); ok(n === 5, 'hidden for a minute: none', n);
  document.hidden = false; run(2000); ok(n === 7, 'visible again: it goes on', n);
  clearInterval(id);
  let m = 0;
  V.visibleTimeout(() => { m++; }, 4000);
  run(4000); ok(m === 1 && due.size === 0, 'a one-shot, visible: once, on time', m);
  document.hidden = true;
  V.visibleTimeout(() => { m++; }, 4000);
  run(3600_000); ok(m === 1 && due.size === 1, 'due while hidden: it waits, with one timer, not a pile', [m, due.size]);
  document.hidden = false; run(4000); ok(m === 2 && due.size === 0, 'it runs once the window is seen', m);
  const cancel = V.visibleTimeout(() => { m++; }, 4000);
  document.hidden = true; run(9000); cancel(); document.hidden = false; run(9000);
  ok(m === 2 && due.size === 0, 'cancelled while it waited: never', [m, due.size]);
}

console.log('\n§2 the age clock');
{
  const A = await import('../src/public/next/shared/age-ticker.js');
  let n = 0;
  const off = A.subscribeAgeTicker({ onTick: () => { n++; } });
  run(3000); ok(n === 3, 'CONTROL: visible, once a second', n);
  document.hidden = true; run(3600_000); ok(n === 3, 'an hour hidden: no pass over the page', n);
  document.hidden = false; listeners.get('visibilitychange')(); ok(n === 4, 'the moment it is seen: one pass, at once', n);
  off();
}
Object.assign(globalThis, real); delete globalThis.document;

console.log('\n§3 every repeating timer of the pages');
// aware: its tick asks nothing while hidden · bounded: it lives only as long as the named work
const KNOWN = {
  'app.js _activeJobWatchTimer': 'bounded: while a batch runs; it releases the write lock when the batch ends',
  'app.js refreshSyncBadgeIfVisible': 'aware',
  'app.js refreshSyncRemoteBadgeIfVisible': 'aware',
  'shared/age-ticker.js timer': 'aware',
  'shared/constellation/stage.js newTimer': 'aware',
  'shared/constellation/stage.js probeLater': 'bounded: until the first flight ends (seconds)',
  'views/chat.js compileLiveTimer': 'bounded: the clock of a save in progress; text only',
  'views/chat.js sendTimerId': 'bounded: the clock of an answer in progress; text only',
  'views/domains.js countProgressTimer': 'aware',
  'views/home.js presenceTimer': 'aware',
  'views/ingest.js elapsedTimerId': 'bounded: the clock of an ingest in progress; text only',
  'views/ingest.js remoteElapsedTimerId': 'bounded: the clock of another window\'s ingest; text only',
  'views/memory.js ageTimer': 'aware',
  'views/projects/read-wire.js tick': 'aware',
  'views/projects/tasks-wire.js timer': 'aware',
  'views/settings.js pollForRestart': 'bounded: 30 seconds, after an update',
  'views/settings.js pollInAppUpdate': 'bounded: while an update downloads',
  'views/settings.js qualifyTickId': 'bounded: the clock of a model test in progress; text only',
};
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'vendor' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.js$/.test(e.name) ? [path.join(d, e.name)] : []));
const found = new Map();
for (const f of walk(NEXT)) {
  const rel = path.relative(NEXT, f).split(path.sep).join('/');
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  lines.forEach((l, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(l) || !/\bsetInterval\(/.test(l)) return;
    const fn = () => { for (let j = i; j >= 0; j--) { const m = /^\s*(?:export )?(?:async )?function (\w+)/.exec(lines[j]); if (m) return m[1]; } return '?'; };
    const asked = /function (\w+)\(\) \{[^]*setInterval/.exec(l);
    const m = /(?:state\.)?(\w+) = (?:win\.)?setInterval\(/.exec(l);
    const name = asked ? asked[1] : m && !/^(const|timer)$/.test(m[1]) ? m[1] : m && rel !== 'views/settings.js' ? m[1] : (/setInterval\((\w+),/.exec(l) || [])[1] || fn();
    found.set(rel + ' ' + name, lines.slice(i, i + 12).join('\n'));
  });
}
const unknown = [...found.keys()].filter((k) => !(k in KNOWN));
const gone = Object.keys(KNOWN).filter((k) => !found.has(k));
ok(unknown.length === 0, `${found.size} timers, each one decided`, unknown);
ok(gone.length === 0, 'and the list names none that is gone', gone);
const seen = /IfVisible|whileVisible\(|\bdoc(?:ument)?\.hidden|visible\(\)|rereadPresence|tickAges/;
const blind = Object.keys(KNOWN).filter((k) => KNOWN[k] === 'aware' && found.has(k) && !seen.test(found.get(k)));
ok(blind.length === 0, 'each one called aware does look', blind);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
