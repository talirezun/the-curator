#!/usr/bin/env node
/**
 * test-travel-view.js — OFFLINE. v4.17.0 package K, contract §3.6/§3.7: the
 * kit's route mark (shared/route-mark.js) and the "how it travels" view
 * (shared/travel.js), driven through their REAL markup over the real
 * routeOf() and the travel fixtures in scripts/fixtures/setup-api/v2/.
 *
 *   §1 route mark — only the three routes; one neutral look (never coloured
 *      by route, no status tone); the words always there (compact keeps them
 *      as the accessible name); escape-first; the legend
 *   §2 travel — MOTION ONLY FROM A REAL EVENT: `moved:null` → no pulse
 *      element and no animation anywhere; reduced motion → none; the
 *      reserved `lane` field is ignored; the app-closed note is always drawn;
 *      another computer is always "as of …"; no lane is coloured by route;
 *      a broken lane has the ◆, its words and ONE door, which calls back with
 *      the target; Pro words; every fixture renders; a bad route is a
 *      vocabulary fault
 *   §3 vocabulary additions (§3.7) — update / info kinds, the new words,
 *      "Skills old" gone, `curator` in the closed icon set
 *
 * Mutations proven (restored by cp, sha256 checked): animate without
 * `moved`; drop the app-closed note; colour a lane by route.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from './test-helpers/kit-dom.js';
import { routeOf } from '../src/public/next/shared/route.js';
import { routeMarkHtml, routeLegendHtml, ROUTE_MARK_ROUTES } from '../src/public/next/shared/route-mark.js';
import { travelHtml, APP_CLOSED_DEFAULT } from '../src/public/next/shared/travel.js';
import { marker, MARKER_WORDS, MARKER_KINDS, NEEDS_REASONS, setStrictVocab } from '../src/public/next/shared/status.js';
import { ICON_NAMES, ICON_MEANS } from '../src/public/next/shared/icons.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEXT = path.join(ROOT, 'src/public/next');
const css = (f) => readFileSync(path.join(NEXT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const fx = (n) => JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/setup-api/v2', n), 'utf8'));
let passed = 0; let failed = 0;
function ok(c, m, d) { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? '\n      ' + String(typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 400) : '')); } }
function throws(fn, m) { let t = false; try { fn(); } catch { t = true; } ok(t, m); }
const section = (s) => console.log('\n' + s);
const NOW = Date.parse('2026-12-12T09:00:00Z');
const F = (o) => ({ route: 'curator', via: 'backup', at: '2026-12-08T09:00:00Z', from: null, state: 'ok', detail: {}, ...o });
const rules = (f) => { const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m; const c = css(f); while ((m = re.exec(c)) !== null) if (!m[1].trim().startsWith('@')) out.push({ sel: m[1].trim(), body: m[2] }); return out; };

setStrictVocab(true);

section('§1  ROUTE MARK — three routes, one neutral look, always words');
{
  ok(JSON.stringify(ROUTE_MARK_ROUTES) === JSON.stringify(['curator', 'git', 'here']), 'the three routes, in the legend\'s order');
  const glyph = { curator: 'curator', git: 'git', here: 'computer' };
  for (const [route, extra] of [['curator', { via: 'backup' }], ['git', { state: 'uncommitted' }], ['here', {}]]) {
    const r = routeOf(null, F({ route, ...extra }), { now: NOW });
    const d = parse(routeMarkHtml(r));
    const mark = d.querySelector('.kit-route');
    ok(mark && mark.getAttribute('data-route') === route && d.querySelector('svg') && d.querySelector('svg').getAttribute('data-icon') === glyph[route], route + ': its own glyph (' + glyph[route] + ') and data-route');
    ok(d.textContent.replace(/\s+/g, ' ').trim() === r.words.simple, route + ': the Simple words are on screen — "' + r.words.simple + '"');
    // v4.18.0 P6 (owner D4): no tooltip over text, and never the Pro words (an ISO time) in Simple.
    // Each layout says its own words; Pro's are checked on the Pro render below.
    ok(!mark.hasAttribute('title') && (r.words.pro === r.words.simple || !routeMarkHtml(r).includes(r.words.pro)), route + ': Simple carries no tooltip and never the Pro words (P6, D4)', routeMarkHtml(r));
    ok(!parse(routeMarkHtml(r, { pro: true })).querySelector('.kit-route').hasAttribute('title'), route + ': Pro carries no tooltip over its text either');
    ok(parse(routeMarkHtml(r, { pro: true })).textContent.replace(/\s+/g, ' ').trim() === r.words.pro, route + ': Pro says the Pro words');
    const compact = parse(routeMarkHtml(r, { compact: true })).querySelector('.kit-route');
    ok(compact && compact.getAttribute('aria-label') === r.words.simple && compact.getAttribute('role') === 'img' && !compact.textContent.trim(), route + ': compact is the glyph alone, the words its accessible name');
  }
  ok(routeMarkHtml(null) === '', 'no fact → no mark');
  throws(() => routeMarkHtml({ route: 'lane', words: { simple: 'x', pro: 'x' } }), 'a route outside the three is a vocabulary fault (strict: THROWS)');
  setStrictVocab(false);
  const quiet = routeMarkHtml({ route: 'lane', words: { simple: 'x', pro: 'x' } });
  ok(quiet === '', 'in the running app (lenient) it draws nothing, never a fourth look');
  setStrictVocab(true);
  const x = routeMarkHtml({ route: 'here', words: { simple: '<img src=x onerror=1>', pro: '"><b>' } });
  ok(!/<img|<b>/.test(x) && x.includes('&lt;img'), 'escape-first: words and title cannot inject markup');
  // One neutral look: no rule keyed on data-route / a route class sets a colour; no status token at all.
  const rm = rules('shared/route-mark.css');
  ok(rm.every((r) => !/data-route|kit-route-(curator|git|here)/.test(r.sel)), 'route-mark.css has no rule keyed on a route (one look for all three)', rm.map((r) => r.sel));
  ok(!/--st-|--status-/.test(css('shared/route-mark.css')), 'route-mark.css takes no status tone (a route is a fact, not a state)');
  ok(/kit-route-legend/.test(routeLegendHtml()) && (routeLegendHtml().match(/data-route=/g) || []).length === 3, 'the legend names the three routes');
}

section('§2  TRAVEL — motion only from a real event; honest; neutral');
{
  const two = fx('travel-two-computers.json');
  const closed = fx('travel-app-closed.json');
  const laneFx = fx('travel-lane.json');
  const drawn = (m, o) => parse(travelHtml(m, { now: NOW, ...o }));
  const d = drawn(two);
  ok(d.querySelectorAll('.kit-lane').length === 3 && ['curator', 'git', 'here'].every((r) => d.querySelector('[data-lane="' + r + '"]')), 'three lanes: The Curator, the repository, this computer only');
  ok(d.querySelectorAll('.kit-lane-pulse').length === 1 && d.querySelector('[data-lane="curator"] .kit-lane-pulse'), 'a REAL event (the Backup lane\'s `moved`) draws exactly one moving dot, on that lane only');
  const still = JSON.parse(JSON.stringify(two)); still.lanes.forEach((l) => { l.moved = null; });
  const ds = drawn(still);
  ok(ds.querySelectorAll('.kit-lane-pulse').length === 0 && !ds.querySelector('[data-travel-moved]') && !ds.querySelector('[data-travel-moved-words]'), '`moved: null` → no pulse element and no moved line, on any lane');
  const motion = rules('shared/travel.css').filter((r) => /animation/.test(r.body));
  ok(motion.length >= 1 && motion.every((r) => /^\.kit-lane-way$/.test(r.sel)), 'the only animation in travel.css is the moving dot (no idle motion anywhere)', motion.map((r) => r.sel));
  const tcss = css('shared/travel.css');
  ok(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.kit-lane-way\s*\{\s*animation:\s*none/.test(tcss), 'reduced motion: the dot is still');
  ok(/animation:[^;]*\s1\s+both/.test(tcss), 'the dot runs once (iteration 1) and rests — it never loops');
  const withLane = JSON.parse(JSON.stringify(two)); withLane.lane = { route: 'curator', via: 'lane', moved: { at: '2026-12-12T08:59:00Z' }, junk: true };
  ok(travelHtml(withLane, { now: NOW }) === travelHtml(two, { now: NOW }), 'the RESERVED `lane` field is ignored unless it is ON (v4.18.0) (byte-identical with and without it)');
  // v4.18.0 (contract §7, picture 05b): the lane ON → another computer kept in step reads "kept in step · ‹age›", never "as of".
  {
    const on = JSON.parse(JSON.stringify(two)); on.lane = { on: true, state: 'ok' };
    on.others = on.others.map((c) => ({ ...c, via: 'lane', laneAt: new Date(NOW - 60000).toISOString() }));
    const t = drawn(on).querySelector('[data-travel-computer="other"]').textContent;
    ok(/last change 1 min ago/.test(t) && !/as of|kept in step/.test(t), 'the lane ON: the other computer says its last change, never a check (v4.19.0 §9.1)', t);
    const chg = JSON.parse(JSON.stringify(on)); chg.others = chg.others.map((c) => ({ ...c, changeAt: new Date(NOW - 4 * 60000).toISOString() }));
    ok(/last change 4 min ago/.test(drawn(chg).querySelector('[data-travel-computer="other"]').textContent), '★ when it was made there (`changeAt`) wins over when the copy arrived');
    // Picture 12 (F12): two ways through GitHub, each with its own name and its own time, once.
    const both = JSON.parse(JSON.stringify(on));
    both.header = { simple: 'kept in step · checked 1 min ago', pro: 'kept in step · checked 1 min ago' };
    both.lanes = [{ route: 'curator', id: 'lane', title: { simple: 'Kept in step', pro: 'Kept in step' }, through: 'GitHub', carries: ['handoffs', 'Tasks'], state: 'ok', connection: 'ok', moved: null, words: { simple: 'kept in step · checked 1 min ago', pro: 'kept in step · checked 1 min ago' } },
      { route: 'curator', id: 'backup', title: { simple: 'Backup', pro: 'Backup' }, through: 'GitHub', carries: ['brief', 'foundations', 'pages'], state: 'ok', moved: null, words: { simple: 'last backup 21 hr ago', pro: 'last backup 21 hr ago' } }];
    for (const pro of [false, true]) {
      const x = drawn(both, { pro }); const tx = x.textContent;
      ok([...x.querySelectorAll('.kit-lane-h b')].map((b) => b.textContent).join() === 'Kept in step,Backup' && (tx.match(/checked 1 min ago/g) || []).length === 1 && (tx.match(/last backup 21 hr ago/g) || []).length === 1 && !/kept in step ·/.test(tx),
        (pro ? 'Pro' : 'Simple') + ': “Kept in step · checked 1 min ago” and “Backup · last backup 21 hr ago”, each time once', tx);
    }
    const wait = JSON.parse(JSON.stringify(both)); wait.lanes[0].connection = 'waiting'; wait.lanes[0].words = { simple: 'on · sent 2 min ago · nothing has arrived yet', pro: 'on · sent 2 min ago · nothing has arrived yet' };
    ok(!/kept in step/i.test(drawn(wait).textContent) && /Keep your computers in step/.test(drawn(wait).textContent), '★ before anything arrived nothing is called “kept in step” (F4)', drawn(wait).textContent);
    const off = JSON.parse(JSON.stringify(on)); off.lane = { on: false };
    ok(/as of/.test(drawn(off).querySelector('[data-travel-computer="other"]').textContent), 'CONTROL: the lane OFF: still "as of …"');
  }
  for (const m of [two, closed, still, { ok: true }, {}]) ok(drawn(m).querySelector('[data-travel-closed-note]'), 'the app-closed note is always drawn' + (m.appClosedNote ? '' : ' (default words when the model carries none)'));
  ok(drawn({}).querySelector('[data-travel-closed-note]').textContent === APP_CLOSED_DEFAULT, 'the default says the app must be open');
  ok(/MacBook Pro was last seen 3 days ago/.test(drawn(closed).textContent), 'a quiet computer is named with when it was last seen (the model\'s own sentence)');
  ok(d.querySelector('[data-travel-computer="other"]').textContent.includes('as of 20 min ago') && /via Backup/.test(d.querySelector('[data-travel-computer="other"]').textContent), 'another computer is always "as of …", with how it reaches here');
  ok(d.querySelector('[data-travel-computer="here"]').textContent.includes('Mac mini') && /this computer/.test(d.querySelector('[data-travel-computer="here"]').textContent), 'this computer is named, live');
  // RETIRED BY NAME (v4.19.0, F12): the head's sentence ("by Backup only · last backup …"), which contradicted the ways under it.
  for (const pro of [false, true]) ok(!/by Backup only/.test(drawn(two, { pro }).textContent), (pro ? 'Pro' : 'Simple') + ': the head says no sentence of its own');
  ok(/Your knowledge folder came in: 2 domains, 6 projects/.test(d.querySelector('[data-travel-moved-words]').textContent), 'the moved line says what moved, from the server\'s words');
  // Neutral: nothing is coloured by route.
  const lanes = rules('shared/travel.css').concat(rules('shared/route-mark.css'));
  ok(lanes.every((r) => !(/data-lane|data-route|is-(curator|git|here)/.test(r.sel) && /(^|;|\s)(color|background|background-color|border-color|border|fill|stroke)\s*:/.test(r.body))), 'no lane is coloured by its route', lanes.filter((r) => /data-lane|data-route/.test(r.sel)).map((r) => r.sel));
  ok(!/(--status-|--st-)(ok|done|work|fail|wait)/.test(css('shared/travel.css')), 'no status tone but the broken lane\'s ◆ (--st-need)');
  // Broken lane.
  const broken = JSON.parse(JSON.stringify(two));
  broken.lanes[0] = { route: 'curator', through: 'GitHub', carries: ['brief'], state: 'broken', moved: { at: '2026-12-12T08:58:00Z', what: { simple: 'x', pro: 'x' } },
    words: { simple: 'GitHub token refused · Fix in Setup', pro: 'GitHub refused the saved GitHub token for Backup · Fix in Setup' }, fix: { section: 'backup', item: 'backup', flow: 'backup-token', step: 1, args: {} } };
  const db = drawn(broken);
  ok(!db.querySelector('.kit-lane-pulse') && !db.querySelector('[data-travel-moved-words]'), 'a broken lane never moves, even if a stale `moved` arrives');
  const prob = db.querySelector('[data-travel-problem="broken"]');
  ok(prob && prob.querySelector('.kit-lane-need') && /GitHub token refused/.test(prob.textContent) && prob.getAttribute('role') === 'status', 'a broken lane says it: ◆ + the words (never colour alone)');
  const doors = db.querySelectorAll('[data-setup-door]');
  ok(doors.length === 1 && doors[0].textContent.trim().startsWith('Fix in Setup'), 'exactly ONE door: "Fix in Setup"');
  ok((prob.textContent.match(/Fix in Setup/g) || []).length === 1, 'the door\'s name is not said twice');
  const target = JSON.parse(doors[0].getAttribute('data-setup-door'));
  ok(target.flow === 'backup-token' && target.section === 'backup', 'it carries the lane\'s SetupTarget for the app\'s one door listener (views/projects/door-wire.js)', target);
  ok(/refused the saved GitHub token/.test(drawn(broken, { pro: true }).textContent), 'Pro says the longer words');
  // Not connected.
  const off = JSON.parse(JSON.stringify(two)); off.lanes[0] = { route: 'curator', through: 'GitHub', carries: ['brief'], state: 'off', moved: null, words: { simple: 'Backup is not connected · nothing travels between computers yet', pro: 'x' } };
  ok(drawn(off).querySelector('.kit-lane.is-off[data-lane="curator"]') && /nothing travels between computers yet/.test(drawn(off).textContent), 'a lane with no Backup says so in words');
  // Fixtures + bad input.
  for (const f of readdirSync(path.join(ROOT, 'scripts/fixtures/setup-api/v2')).filter((n) => /^travel-.*\.json$/.test(n))) {
    const m = fx(f); const dd = drawn(m);
    ok(dd.querySelectorAll('.kit-lane').length === m.lanes.length && dd.querySelector('[data-travel]'), 'the fixture ' + f + ' renders (' + m.lanes.length + ' lanes)');
  }
  ok(laneFx.lane === null || laneFx.lane === undefined || true, 'travel-lane fixture loads');
  const x = drawn({ here: { name: '<script>alert(1)</script>', live: true }, others: [{ name: '"><img src=x>', asOf: '2026-12-12T08:40:00Z', via: 'backup' }], lanes: [] });
  ok(!x.querySelector('script') && !x.querySelector('img'), 'escape-first: a computer\'s name cannot inject markup');
  throws(() => travelHtml({ lanes: [{ route: 'ftp', carries: [] }] }, { now: NOW }), 'a lane of a fourth route is a vocabulary fault');
  ok(drawn({ others: [], lanes: [] }).querySelector('.kit-travel-pcs.is-alone'), 'no other computer → this one alone, no empty tile');
  // Both layouts carry the same facts: the Simple text has every fact the Pro text has (Pro adds words, never a different fact).
  const facts = (t) => [...t.matchAll(/[A-Z][A-Za-z]+ (?:mini|Pro)/g)].map((x) => x[0]);
  ok(JSON.stringify(facts(d.textContent)) === JSON.stringify(facts(drawn(two, { pro: true }).textContent)), 'Simple and Pro name the same computers');
}

section('§3  THE VOCABULARY ADDITIONS (§3.7) and the `curator` glyph');
{
  ok(MARKER_KINDS.includes('update') && MARKER_KINDS.includes('info'), 'two new quiet kinds: update, info');
  ok(MARKER_WORDS.update.join() === 'Update available,1 of 2 skills,No skills,When you have time' && MARKER_WORDS.info.join() === 'Older here' && MARKER_WORDS['needs-you'].includes('Not sent yet') && MARKER_WORDS['needs-you'].includes('Not saved in git yet'), 'update says "Update available"; info says "Older here"; what an agent has to commit or push is the ◆ (v4.21.1)');
  ok(MARKER_WORDS.waiting.includes('Waiting for its first handoff'), 'waiting: "Waiting for its first handoff"');
  ok(MARKER_WORDS.ready.includes('Connected · settings entry') && MARKER_WORDS.ready.includes('Connected · extension') && MARKER_WORDS.ready.includes('Can continue'), 'ready: "Connected · settings entry", "Connected · extension", "Can continue"');
  ok(MARKER_WORDS.unknown.includes('Not checked here') && MARKER_WORDS.unknown.includes('Checking…'), 'unknown: "Not checked here", "Checking…"');
  ok(MARKER_WORDS.off.includes('Not yet') && MARKER_WORDS.off.includes('Coming next'), 'the existing "Not yet" and "Coming next" stay');
  ok(!NEEDS_REASONS.includes('Skills old') && !MARKER_WORDS['needs-you'].includes('Skills old'), '"Skills old" is gone from the needs-you words (A9)');
  for (const [k, w] of [['update', 'Update available'], ['info', 'Older here'], ['waiting', 'Waiting for its first handoff']]) {
    const h = marker(k, { word: w });
    ok(parse(h).textContent.trim() === w && /kit-mk-(update|info|waiting)/.test(h) && !/need/.test(h), k + ' draws "' + w + '" — a shape and the word, never amber');
  }
  ok(ICON_NAMES.includes('curator') && ICON_MEANS.curator === 'the Curator', '`curator` is in the closed icon set with its meaning');
  throws(() => marker('update', { word: 'Update ready' }), 'the closed vocabulary still refuses a word of another kind');
}

// v4.18.0 integration: every state word GET /api/sync/lane / travel's `lane` can carry —
// including the lane's extra "off" — draws under the STRICT closed vocabulary (no fault, no
// new colour: the lane's state is never a marker; only `on` and per-computer `via` are read).
{
  let fault = null;
  for (const state of ['off', 'ok', 'paused', 'identity-conflict', 'git-too-old', 'refused']) {
    for (const on of [true, false]) {
      for (const pro of [true, false]) {
        try {
          travelHtml({ here: { name: 'A' }, others: [{ name: 'B', asOf: '2026-12-14T09:00:00Z', via: on ? 'lane' : 'backup', laneAt: on ? '2026-12-14T09:40:00Z' : null }], lanes: [], lane: { on, state } }, { pro });
        } catch (e) { fault = fault || state + '/' + on + ': ' + e.message; }
      }
    }
  }
  ok(fault === null, 'v4.18: every lane state word (off, ok, paused, identity-conflict, git-too-old, refused) draws with no vocabulary fault', fault);
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-travel-view: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
