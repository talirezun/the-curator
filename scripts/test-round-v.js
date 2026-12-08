/**
 * test-round-v.js — OFFLINE pins for fix round V (the map and the citation UI,
 * after live eval run 1). Pure modules only, no server, no model.
 *   §1 via pages: the MOST SPECIFIC connector, never a hub, capped (item 2)
 *   §2 a near-miss supplement path resolves to its one page (item 4, B3)
 *   §3 Key Facts "part 2" numbers as its article (item 4, F4)
 *   §4 the read row, the drawer, the head: ONE unit with the Sources, and they add up (item 4, N4)
 *   §5 a page with no title of its own shows clean words, no date-and-hash tail (item 5)
 */
import { loadAnswerModules } from './test-helpers/answer-modules.js';

const CM = await import('../src/public/next/shared/constellation/model.js');
const SH = await import('../src/public/next/shared/constellation/shape.js');
const CP = await import('../src/public/next/shared/cited-path.js');
const { A, AM } = await loadAnswerModules();

let pass = 0; let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log('  ✓ ' + name); return; }
  fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : ''));
}
const section = (s) => console.log('\n' + s);

section('§1 via pages (item 2): the most specific connector; a hub never stands as "via" while a specific link exists');
{
  // quoted 0, 1 share three neighbours: 50 (a big page, 40 links), 51 (a specific page, 3 links), 52 (6 links)
  const adj = new Map();
  const link = (a, b) => { if (!adj.has(a)) adj.set(a, []); if (!adj.has(b)) adj.set(b, []); adj.get(a).push(b); adj.get(b).push(a); };
  for (const v of [50, 51, 52]) { link(0, v); link(1, v); }
  for (let k = 100; k < 140; k++) link(50, k); // 50 has 42 links
  for (let k = 200; k < 204; k++) link(52, k); // 52 has 6
  const nb = (i) => adj.get(i) || [];
  const s = SH.answerShape({ quoted: [0, 1], neighbours: nb, isHub: () => false });
  ok(s.via.length === 1 && s.via[0] === 51, '★ the lowest-degree common neighbour is THE via page (not the first one found)', s.via);
  ok(!s.via.includes(50), 'the big page is not drawn as a via while a specific one links the same pair', s.via);
  // only a big page links them: above the p90 cap it is dropped, never shown as the angle
  const adj2 = new Map(); const link2 = (a, b) => { if (!adj2.has(a)) adj2.set(a, []); if (!adj2.has(b)) adj2.set(b, []); adj2.get(a).push(b); adj2.get(b).push(a); };
  link2(0, 50); link2(1, 50); for (let k = 100; k < 190; k++) link2(50, k); for (let k = 300; k < 330; k++) link2(k, k + 100);
  const nb2 = (i) => adj2.get(i) || [];
  const cap = SH.degreePercentile([...Array(500).keys()].map((i) => (nb2(i).length)), 0.9);
  const s2 = SH.answerShape({ quoted: [0, 1], neighbours: nb2, isHub: () => false, viaMaxDegree: cap });
  ok(cap < 91 && s2.via.length === 0 && s2.unlinked.length === 2, '★ a page above the degree cap is never a via (the pair stands apart, said honestly)', { cap, via: s2.via });
  ok(SH.answerShape({ quoted: [0, 1], neighbours: nb2, isHub: () => false }).via.includes(50), 'CONTROL: with no cap the same page is allowed (the cap is what excludes it)');
  // many pairs: at most MAX_VIA, the most specific kept
  const adj3 = new Map(); const l3 = (a, b) => { if (!adj3.has(a)) adj3.set(a, []); if (!adj3.has(b)) adj3.set(b, []); adj3.get(a).push(b); adj3.get(b).push(a); };
  const Q = [0, 1, 2, 3, 4, 5, 6, 7];
  Q.forEach((q, i) => { l3(q, 500 + (i >> 1)); l3(q ^ 1, 500 + (i >> 1)); }); // 4 pair-connectors 500..503
  for (let k = 0; k < 4; k++) for (let j = 0; j < k * 3; j++) l3(500 + k, 900 + k * 10 + j); // 500 specific … 503 busiest
  const s3 = SH.answerShape({ quoted: Q, neighbours: (i) => adj3.get(i) || [], isHub: () => false });
  ok(s3.via.length === SH.MAX_VIA && SH.MAX_VIA === 3, '★ the via pages are capped (MAX_VIA = 3)', s3.via);
  ok(s3.via.includes(500) && s3.via.includes(501) && s3.via.includes(502) && !s3.via.includes(503), 'the most specific ones are the ones kept (the busiest is dropped)', s3.via);
}

section('§2 a near-miss supplement path (item 4, B3)');
{
  const real = 'summaries/stop-playing-postman-why-i-built-agentlink-key-facts-2026-12-04-84f5.md';
  const other = 'summaries/some-other-key-facts-2026-12-04-1111.md';
  const pages = [real, other, 'summaries/why-i-built-agentlink.md'];
  const isPage = (p) => pages.includes(p);
  const miss = 'summaries/stop-playing-postman-agentlink-key-facts-2026-12-04-84f5.md';
  ok(CP.resolveCitedPath(miss, isPage, pages) === real, '★ a cited path with the right date-and-hash tail and wrong words resolves to the ONE page that ends with it', CP.resolveCitedPath(miss, isPage, pages));
  ok(CP.resolveCitedPath('summaries/nothing-key-facts-2026-12-04-9999.md', isPage, pages) === null, 'a tail no page has stays a mention (never a guess)');
  const two = pages.concat(['summaries/another-x-key-facts-2026-12-04-84f5.md']);
  ok(CP.resolveCitedPath(miss, (p) => two.includes(p), two) === null, 'two pages with that tail: never a guess');
  const r = A.renderAnswer('Postman is dead [source: ' + miss + '].', { pages: [real], titles: {} , read: [real] });
  ok(r.sources.length === 1 && r.sources[0].path === real && r.mentions.length === 0, '★ end to end: the near-miss is numbered as the real page (Source 1), no mention, never silently dropped', JSON.stringify({ s: r.sources.map((x) => x.path), m: r.mentions }));
  const r2 = A.renderAnswer('Gone [source: summaries/zzz-nothing-2026-01-01-ffff.md].', { pages: [real] });
  ok(r2.sources.length === 0 && r2.mentions.length === 1, '★ a path that resolves to nothing is shown as an unverified mention — never dropped', JSON.stringify(r2.mentions));
}

section('§3 Key Facts "part 2" numbers as its article (item 4, F4)');
{
  const art = 'summaries/energy-and-water-footprint-of-generative-ai.md';
  const p1 = 'summaries/energy-and-water-footprint-of-generative-ai-key-facts-2026-12-04-3379.md';
  const p2 = 'summaries/energy-and-water-footprint-of-generative-ai-key-facts-part-2-2026-12-04-82fb.md';
  const raw = 'A [source: ' + p1 + '] and B [source: ' + p2 + '].';
  // the server folded part 1 only (citedVia names it); part 2 is a page it listed
  const r = A.renderAnswer(raw, { pages: [art, p2], via: { [p1]: art }, read: [art, p1, p2] });
  ok(r.sources.length === 1 && r.sources[0].path === art, '★ part 1 AND part 2 are ONE source (the article)', r.sources.map((s) => s.path));
  ok(r.sources[0].companions && r.sources[0].companions.includes(p1) && r.sources[0].companions.includes(p2), 'both parts are the article\'s companions (said on its row)', r.sources[0].companions);
  // part 2 alone, its article read but not cited, nothing folded by the server
  const r3 = A.renderAnswer('B [source: ' + p2 + '].', { pages: [p2], read: [art, p2] });
  ok(r3.sources.length === 1 && r3.sources[0].path === art && r3.sources[0].companions.includes(p2), 'part 2 alone folds into its article when the article was read', r3.sources.map((s) => s.path));
  const r4 = A.renderAnswer('B [source: ' + p2 + '].', { pages: [p2], read: [p2] });
  ok(r4.sources.length === 1 && r4.sources[0].path === p2, 'CONTROL: with no article known, part 2 stays its own source (nothing is invented)', r4.sources.map((s) => s.path));
}

section('§4 the read row, the drawer and the head count in the SAME unit as the Sources, and add up (item 4, N4)');
{
  const A1 = 'summaries/alpha.md'; const A1k = 'summaries/alpha-key-facts-2026-12-04-aaaa.md';
  const B1 = 'summaries/beta.md'; const B1k = 'summaries/beta-key-facts-2026-12-04-bbbb.md'; const B1k2 = 'summaries/beta-key-facts-part-2-2026-12-04-cccc.md';
  const C1 = 'summaries/gamma.md'; const C1k = 'summaries/gamma-key-facts-2026-12-04-dddd.md';
  const D1 = 'entities/delta.md'; const E1 = 'concepts/eps.md'; const F1 = 'concepts/zeta.md';
  // the N4 shape: 9 pages read = 4 articles + 5; 2 sources quoted (each with a supplement)
  const read = [A1, A1k, B1, B1k, B1k2, C1, C1k, D1, E1];
  const sources = [{ n: 1, path: A1, companions: [A1k] }, { n: 2, path: B1, companions: [B1k, B1k2] }];
  const m = { role: 'assistant', content: 'x', readPaths: read, read: { pages: 9, intent: 'x' } };
  const row = AM.readRowModel(m, read, sources);
  const dr = AM.readDrawerModel({ message: m, sources });
  ok(row.total === 5 && row.notQuoted === 3, '★ the row counts in the Sources\' unit: 5 read (9 pages, supplements folded), 3 not quoted', J(row));
  ok(dr.readCount === 5 && dr.quotedCount === 2 && dr.notQuoted.length === 3 && dr.titleOnlyQuoted === 0, 'the drawer says the same', J({ r: dr.readCount, q: dr.quotedCount, nq: dr.notQuoted.length }));
  ok(dr.notQuoted.map((x) => x.path).sort().join() === [C1, D1, E1].sort().join(), 'its "not quoted" rows are the units (gamma with its Key Facts folded), not a loose supplement', dr.notQuoted.map((x) => x.path));
  ok(dr.readCount === (dr.quotedCount - dr.titleOnlyQuoted) + dr.notQuoted.length, '★ ARITHMETIC: read = (quoted − quoted-by-title-only) + not quoted', J(dr));
  ok(AM.readRowTitle(row) === '3 of the 5 pages read, not quoted', 'the row\'s words add up', AM.readRowTitle(row));
  // a source quoted by title only (not read) is the aside, and the identity still holds
  const read2 = [B1, B1k, D1, E1, F1];
  const sources2 = [{ n: 1, path: A1, companions: [] }, { n: 2, path: B1, companions: [B1k] }];
  const m2 = { role: 'assistant', content: 'x', readPaths: read2, read: { pages: 5, intent: 'x' } };
  const dr2 = AM.readDrawerModel({ message: m2, sources: sources2 });
  ok(dr2.titleOnlyQuoted === 1 && dr2.readCount === (dr2.quotedCount - dr2.titleOnlyQuoted) + dr2.notQuoted.length, '★ ARITHMETIC with a title-only source: 4 units read = (2 − 1) + 3', J({ r: dr2.readCount, q: dr2.quotedCount, t: dr2.titleOnlyQuoted, nq: dr2.notQuoted.length }));
  // property: random shapes always add up
  let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  let bad = 0; let n = 0;
  for (let t = 0; t < 200; t++) {
    const arts = Array.from({ length: 2 + Math.floor(rnd() * 8) }, (_, i) => 'summaries/art' + i + '.md');
    const kf = (a, k) => a.replace('.md', '') + '-key-facts' + (k ? '-part-' + k : '') + '-2026-12-04-' + (1000 + arts.indexOf(a) * 10 + k).toString(16).padStart(4, '0').slice(-4) + '.md';
    const rd = []; const srcs = [];
    for (const a of arts) {
      const inRead = rnd() < 0.7; const withK = rnd() < 0.5; const withK2 = withK && rnd() < 0.4;
      if (inRead) rd.push(a); if (withK && rnd() < 0.8) rd.push(kf(a, 0)); if (withK2) rd.push(kf(a, 2));
      if (rnd() < 0.4) srcs.push({ n: srcs.length + 1, path: a, companions: [withK ? kf(a, 0) : null, withK2 ? kf(a, 2) : null].filter(Boolean) });
    }
    if (!rd.length) continue;
    const mm = { role: 'assistant', content: 'x', readPaths: rd, read: { pages: rd.length, intent: 'x' } };
    const d = AM.readDrawerModel({ message: mm, sources: srcs }); const rw = AM.readRowModel(mm, rd, srcs);
    n++;
    if (d.readCount !== (d.quotedCount - d.titleOnlyQuoted) + d.notQuoted.length || rw.total !== d.readCount || rw.notQuoted !== d.notQuoted.length) bad++;
  }
  ok(n > 150 && bad === 0, '★ over ' + n + ' random answers: row, drawer and Sources always add up (' + bad + ' disagree)', { n, bad });
}

section('§5 a page without a title shows clean words (item 5)');
{
  ok(CP.cleanPageTitle('Knowledge Accumulates State Supersedes Research Paper 2026 12 04 99e9') === 'Knowledge Accumulates State Supersedes Research Paper', '★ the humanised slug loses its date and hash', CP.cleanPageTitle('Knowledge Accumulates State Supersedes Research Paper 2026 12 04 99e9'));
  ok(CP.cleanPageTitle('ai-agent-definitions-2026-12-04-cf3b') === 'ai-agent-definitions', 'a raw slug loses its tail');
  ok(CP.cleanPageTitle('Notes From 2026 12 04') === 'Notes From 2026 12 04' && CP.cleanPageTitle('The 2026 12 04 99e9') === 'The', 'a real title that merely contains numbers is kept (only a trailing date+hash goes)');
  ok(CP.slugTitle('summaries/ai-agent-definitions-in-2025-the-post-mcp-era-2026-12-04-cf3b.md') === 'Ai Agent Definitions In 2025 The Post Mcp Era', '★ slugTitle: the file name as words, tail removed', CP.slugTitle('summaries/ai-agent-definitions-in-2025-the-post-mcp-era-2026-12-04-cf3b.md'));
  ok(CM.nodeTitle({ path: 'summaries/a-b-2026-12-04-99e9.md', title: 'A B 2026 12 04 99e9' }) === 'A B' && CM.nodeTitle({ path: 'summaries/a-b-2026-12-04-99e9.md' }) === 'A B' && CM.nodeTitle({ path: 'x/y.md', title: 'Real Title' }) === 'Real Title', '★ the map\'s page titles (labels, hover cards, the still) are clean too: nodeTitle', [CM.nodeTitle({ path: 'summaries/a-b-2026-12-04-99e9.md' })]);
  const sp = 'summaries/knowledge-accumulates-state-supersedes-2026-12-04-99e9.md';
  const r = A.renderAnswer('x [source: ' + sp + ']', { pages: [sp] });
  ok(r.sources[0].title === 'Knowledge Accumulates State Supersedes', '★ Sources: an untitled page reads as words without the hash', r.sources[0].title);
  const r2 = A.renderAnswer('x [source: ' + sp + ']', { pages: [sp], titles: { [sp]: 'Knowledge Accumulates State Supersedes 2026 12 04 99e9' } });
  ok(r2.sources[0].title === 'Knowledge Accumulates State Supersedes', 'a server title that is the humanised slug is cleaned too', r2.sources[0].title);
  const dm = AM.readDrawerModel({ message: { role: 'assistant', content: 'x', readPaths: [sp, 'concepts/a.md'], read: { pages: 2 } }, sources: [] });
  ok(dm.notQuoted.find((x) => x.path === sp).title === 'Knowledge Accumulates State Supersedes', 'the read drawer\'s rows read clean too', dm.notQuoted.map((x) => x.title));
}

function J(x) { return JSON.stringify(x); }
console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + pass + '   Failed: ' + fail);
if (fail) { console.log('❌ test-round-v: ' + fail + ' failed'); process.exit(1); }
console.log('✅ test-round-v: all green');
