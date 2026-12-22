#!/usr/bin/env node
/**
 * test-constellation-model.js — OFFLINE (T6b, T8; CN-8, CN-15, CN-16,
 * CN-18). What the Map SAYS (shared/constellation/model.js) and what an
 * answer LIGHTS (shared/constellation/shape.js).
 *
 *   §1  one name, approved words: no screen string the model can produce says
 *       "Constellation", "Flat", "hub" or "dimmed" (every view × tier ×
 *       streaming × explanation); the still drawing's kicker is
 *       "Light · still drawing"; the guard itself catches each word
 *   §2  the head line ("50 pages read, 8 quoted" / "… so far" / Connect's
 *       "7 steps · 8 pages · 2 domains"), the legend lists only what is
 *       on screen, the badge name "Source n: title", the tier ⓘ
 *   §3  the stage's own words: every string literal of stage.js and
 *       constellation.css's content is free of the forbidden words
 *   §4  T8 hubs: a QUOTED much-linked page is lit and numbered exactly like
 *       any quoted page; only a read-and-unquoted one gets the faint ring;
 *       the camera never frames a much-linked page (unless all are)
 *   §5  the answer's shape: links between quoted pages, one-step via pages
 *       (never a much-linked one), the quoted page linked to none
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../src/public/next/shared/constellation/model.js';
import { answerShape, litLevels, cameraSet, LIT, traceTiming, TRACE_MAX_S } from '../src/public/next/shared/constellation/shape.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); }
}

console.log('§1 one name, approved words');
{
  const all = M.allScreenWords();
  const bad = all.filter((s) => M.screenWordFaults(s).length);
  ok(all.length > 60 && bad.length === 0, 'none of the ' + all.length + ' screen strings says Constellation, Flat, hub or dimmed', bad);
  for (const w of ['Constellation', 'constellation map', 'Flat', 'a flat drawing', 'hub', 'Hubs', 'dimmed']) ok(M.screenWordFaults('the ' + w + ' here').length > 0, 'the guard catches "' + w + '"');
  ok(M.screenWordFaults('flatten the hubris of a constellations-free Map').length === 0, 'the guard reads whole words only (flatten, hubris pass)');
  ok(M.kicker({ view: 'answer', tier: 'still' }) === 'Map · Light · still drawing', 'the still drawing\'s kicker is "Map · Light · still drawing"', M.kicker({ view: 'answer', tier: 'still' }));
  ok(M.kicker({ view: 'answer', streaming: true, tier: 'full' }) === 'Map · Writing the answer' && M.kicker({ view: 'answer', tier: 'light' }) === 'Map · The answer’s pages', 'the answer kickers (c2, c3)');
  ok(M.kicker({ fullScreen: { title: 'Koji and miso', domains: 6 } }) === 'Full screen · Opened from Ask · Koji and miso · All 6 domains', 'the full-screen kicker (c4)');
  ok(M.TIER_LINE === 'Running lighter on this computer', 'the tier line\'s words (CN-1)');
  ok(Object.values(M.BUTTONS).every((b) => !/map on/i.test(b)), 'never "Map on"');
}

console.log('§2 the head line, the legend, the names');
{
  ok(M.headline({ view: 'answer', read: 50, quoted: 8, domain: 'Fermentation' }).text === '50 pages read, 8 quoted', '"50 pages read, 8 quoted"');
  ok(M.headline({ view: 'answer', read: 50, quoted: 4, streaming: true }).text === '50 pages read, 4 quoted so far', '"… 4 quoted so far" while streaming');
  ok(M.headline({ view: 'answer', read: 50, quoted: 0, streaming: true }).text === '50 pages read, none quoted yet', 'before the first quote: "none quoted yet" (a number means quoted, CN-8)');
  const w = M.headline({ view: 'answer', read: 50, quoted: 8, domain: 'Fermentation', slot: 7 }).where;
  ok(w && w.prep === 'in' && w.domain === 'Fermentation' && w.slot === 7, '"· in ● Fermentation" with the domain\'s recorded slot', w);
  ok(M.headline({ view: 'connect', pages: 8, domains: 2 }).text === '7 steps · 8 pages · 2 domains', 'Connect: "7 steps · 8 pages · 2 domains"');
  ok(M.headline({ view: 'connect', pages: 2, domains: 1 }).text === '1 step · 2 pages · 1 domain', 'singulars');
  ok(M.headline({ view: 'brain', pages: 5000, domains: 6 }).text === '5,000 pages in 6 domains', 'the whole brain');
  ok(M.legend({ view: 'answer', quoted: true }).length === 1, 'the legend lists only what is on screen (quoted only → one entry)');
  ok(M.legend({ view: 'answer', quoted: 1, read: 1, via: 1, unlinked: 1, faintRing: 1 }).map((e) => e.key).join() === 'quoted,unlinked,read,via,ring', 'all five when all are present, in order (the one line: quoted · stands alone · read first)');
  // Ask redesign (Amendment 6, 2026-12-06): the legend is ONE line in the proposal's words
  ok(M.legend({ view: 'answer', quoted: 1, read: 1, unlinked: 1 }).map((e) => e.text).join(' · ') === 'quoted — always shown, same numbers as Cited pages · stands alone: no links to the other quoted pages · read, not quoted',
    '★ the legend line: "quoted — always shown, same numbers as Cited pages · stands alone: no links to the other quoted pages · read, not quoted" (MAP-5)');
  // RETIRED (fix round B, B3): 'the faint ring says "linked from many pages"' — "faint" is a page type switched off only
  ok(M.legend({ view: 'answer', faintRing: 1 })[0].text === 'thin ring = linked from many pages', 'the thin ring says "linked from many pages" (CN-16; B3: never "faint")');
  ok(M.legend({ view: 'brain' }).length === 0, 'no legend on the whole brain');
  ok(M.badgeName(3, 'Wild Cider') === 'Source 3: Wild Cider' && M.badgeName(2, 'Talunda Brewery', { step: true }) === 'Step 2: Talunda Brewery', 'badge names: "Source n: title" / "Step n: title"');
  ok(M.displayTitle('Acidity Index', 'Ocean Science', true) === 'Acidity Index · Ocean Science' && M.displayTitle('Wild Cider', 'Fermentation', false) === 'Wild Cider', 'a same-named page carries its domain');
  ok(M.viaText('Torelle Brewery') === 'via Torelle Brewery' && M.viaText('Carbon Index', 'Ocean Science') === 'via Carbon Index · Ocean Science', 'via words');
  const ex = M.tierExplain({ tier: 'still', reason: 'slow' });
  ok(ex.title === M.TIER_LINE && /still drawing with the same pages and the same numbers/.test(ex.body[0]) && /not affected/.test(ex.body[0]) && ex.action === 'Open Settings', 'the ⓘ says what changed, that answers are not affected, and opens Settings (c5)', ex);
  ok(/software/.test(M.tierExplain({ tier: 'light', reason: 'software' }).body[0]) && /a little less sharp/.test(M.tierExplain({ tier: 'soft', reason: 'slow' }).body[0]), 'the ⓘ names the reason');
  ok(M.insetLabel({ view: 'answer', domain: 'Fermentation' }) === 'You are here · Fermentation' && M.insetLabel({ view: 'connect' }) === 'Both ends of the path', 'the inset captions');
  // Ask redesign (Amendment 6): ONE wording for one fact, in Sources and on the map
  ok(M.UNLINKED === 'stands alone', '★ the unlinked words: "stands alone" (c3, Amendment 6)');
  ok(M.UNLINKED_LEGEND === 'stands alone: no links to the other quoted pages' && M.legend({ view: 'answer', unlinked: 1 })[0].text === M.UNLINKED_LEGEND, '★ the legend explains it once, with the same two words first');
  ok(M.legend({ view: 'answer', quoted: 1, unlinked: 1, read: 1 }).map((e) => e.short).join(' · ') === 'quoted — always shown · stands alone · read, not quoted' && M.NARROW_STAGE_PX === 760,
    '★ a narrow stage (under 760 px) says the short words, "stands alone" kept whole, the quoted entry still "always shown" (MAP-5)');
  ok(!('ALSO_READ' in M) && !M.allScreenWords().includes('Also read'), '★ "Also read" is retired (the read row and its drawer say it)');
  ok(!M.allScreenWords().some((w) => /not linked to the other|no link to the others/.test(w)), 'no screen word keeps the old wordings');
}

console.log('§3 the stage\'s own words');
{
  const src = readFileSync(path.join(ROOT, 'src/public/next/shared/constellation/stage.js'), 'utf8');
  // string literals, minus import specifiers and code-only names
  const lits = [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map((m) => m[1]).filter((s) => !/^(\.\.?\/|three|\/next\/|\/api\/)/.test(s));  // module paths and the route are not screen words
  const bad = lits.filter((s) => M.screenWordFaults(s).length);
  ok(lits.length > 50 && bad.length === 0, 'none of stage.js\'s ' + lits.length + ' string literals says a forbidden word', bad);
  const css = readFileSync(path.join(ROOT, 'src/public/next/shared/constellation/constellation.css'), 'utf8');
  ok(!/content\s*:\s*['"][^'"]*(constellation|flat|hub|dimmed)/i.test(css), 'constellation.css puts no forbidden word on screen');
}

console.log('§4 T8: pages linked from very many pages');
{
  const hub = new Set([3, 7]);
  const isHub = (i) => hub.has(i);
  const lv = litLevels({ read: [1, 2, 3, 4, 5, 7], quoted: [1, 3], via: [9], isHub });
  ok(lv.lit.get(3) === LIT.quoted && lv.lit.get(1) === LIT.quoted, 'a QUOTED much-linked page is lit exactly like any quoted page (the round-1 bug drew it faintly)', [...lv.lit]);
  ok(!lv.rings.includes(3), 'and gets no faint ring');
  ok(lv.lit.get(7) === LIT.readMuchLinked && lv.rings.includes(7), 'a READ, unquoted much-linked page is faint with the ring');
  ok(lv.lit.get(2) === LIT.read && lv.lit.get(9) === LIT.via, 'read and via levels');
  ok(LIT.readMuchLinked < LIT.read && LIT.read < LIT.via && LIT.via < LIT.quoted, 'the order: faint < read < via < quoted');
  const pos = (i) => [i * 10, 0, 0];
  const cam = cameraSet({ quoted: [1, 3, 5, 7], read: [], isHub, pos });
  ok(!cam.includes(3) && !cam.includes(7) && cam.includes(1) && cam.includes(5), 'the camera never frames a much-linked page', cam);
  ok(cameraSet({ quoted: [3, 7], read: [], isHub, pos }).length === 2, 'unless every page is one (a frame must exist)');
  const out = cameraSet({ quoted: [], read: [1, 2, 4, 5, 6, 8, 1000], isHub: () => false, pos });
  ok(!out.includes(1000), 'a far outlier does not stretch the frame', out);
}

console.log('§5 the answer\'s shape');
{
  // 0-1 linked; 2 and 0 share 10 (via); 3 linked to none; 4 and 1 share only a much-linked 11
  const adj = { 0: [1, 10], 1: [0, 11], 2: [10], 3: [20], 4: [11], 10: [0, 2], 11: [1, 4], 20: [3] };
  const s = answerShape({ quoted: [0, 1, 2, 3, 4], neighbours: (i) => adj[i] || [], isHub: (i) => i === 11 });
  ok(s.edges.some((e) => (e[0] === 0 && e[1] === 1) || (e[0] === 1 && e[1] === 0)), 'a direct link between quoted pages is drawn');
  ok(s.via.includes(10) && !s.via.includes(11), 'a via page links two quoted pages; never a much-linked one', s.via);
  ok(s.unlinked.includes(3) && s.unlinked.includes(4) && !s.unlinked.includes(2), 'the quoted pages linked to none of the others (3, and 4 whose only bridge is much-linked)', s.unlinked);
  const p = answerShape({ quoted: [5, 6, 7], neighbours: () => [], isHub: () => false, isPath: true });
  ok(p.edges.length === 2 && p.unlinked.length === 0, 'a Connect path draws its steps in order, nothing "unlinked"');
  ok(answerShape({ quoted: [0], neighbours: (i) => adj[i] || [], isHub: () => false }).unlinked.length === 0, 'a single quoted page is not "unlinked"');
}


console.log('§ the trace never runs long (fix round 4, F9)');
{
  const few = traceTiming([0, 1, 2, 3]);
  ok(Math.abs(few.step - 0.18) < 1e-9 && few.totalMs === Math.round((3 * 0.18 + 1) * 1000), 'a short answer keeps its pace: 0.18 s a link, then a second', few);
  let worst = 0;
  for (const n of [10, 46, 60, 200, 2000]) worst = Math.max(worst, traceTiming(Array.from({ length: n }, (_, i) => i)).totalMs);
  ok(worst <= TRACE_MAX_S * 1000, '★ 10 to 2,000 lit links: the whole trace takes at most ' + TRACE_MAX_S + ' s (was 0.18 s × links + 1 s)', worst);
  ok(traceTiming([]).totalMs === 1000 && traceTiming(null).totalMs === 1000, 'no links: the one second tail');
}

console.log('§ the map keeps the layouts of the domains it lists only (v4.20.0, F67)');
{
  const { keepDomains } = await import('../src/public/next/shared/constellation/stage.js');
  const m = new Map([['a', 1], ['gone', 2], ['b', 3]]);
  keepDomains(m, ['a', 'b', 'new']);
  ok(m.size === 2 && m.has('a') && m.has('b') && !m.has('gone'), 'a domain no longer listed leaves; the listed ones stay', [...m.keys()]);
  keepDomains(m, []);
  ok(m.size === 0, 'an empty list keeps nothing');
  const src = readFileSync(path.join(ROOT, 'src/public/next/shared/constellation/stage.js'), 'utf8');
  ok(/keepDomains\(LAYOUT_CACHE, domains\.map/.test(src) && /keepDomains\(FACTS_CACHE, domains\.map/.test(src),
    'both caches are trimmed to the listed domains after each landmarks read (SOURCE PIN, said as such: the stage needs WebGL)');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
