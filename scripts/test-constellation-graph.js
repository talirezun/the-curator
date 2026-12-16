#!/usr/bin/env node
/**
 * test-constellation-graph.js — the map beside Ask (Constellation, 2026-12-05):
 * src/brain/constellation-graph.js.
 *
 *   §1 ONE WIKILINK RULE, proven byte-identical: on the demo workspace
 *      (scripts/demo-domain.mjs) and on a synthetic domain, the map's directed
 *      link set equals, byte for byte, the set the reader's getBacklinks()
 *      returns for every page, and every page's in-degree equals
 *      wikiPageStats().linksIn (the Domain page's "linked from N pages").
 *   §2 The rule's edges, one by one: folder links, bare links reach an entity
 *      AND a concept, never a summary; alias/anchor; `.MD`; nested and stray
 *      files are sources, never targets; self-links dropped; one edge per pair.
 *   §3 The key: changes when a page or a link changes, not when text or a title does.
 *   §4 Hubs: max(30, 1.4 × p99 degree), nearest rank.
 *   §5 Same-name bridges: only across domains, only for the same name, only
 *      entity/concept link targets; deterministic.
 *   §6 The browser suites' stubbed answers quote pages that exist: every
 *      citation of fixtures/constellation/answers.json, read by the app's own
 *      rule, is a page of the demo brain those suites write (a slug renamed in
 *      one file and not in the other lost 3 of the 8 quoted pages, v4.19.0).
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR + a domains override, fake HOME.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'cst-graph-')));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.HOME = path.join(TMP, 'home');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOMAINS = path.join(TMP, 'domains');

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const { writeDemoDomains } = await import('./demo-domain.mjs');
const { writeSyntheticDomain } = await import('./fixtures/constellation/brain.mjs');
const wr = await import('../src/brain/wiki-read.js');
const cg = await import('../src/brain/constellation-graph.js');

let pass = 0, fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 500) : ''}`);
}
const section = (s) => console.log(`\n${s}`);

writeDemoDomains(DOMAINS, { now: new Date('2026-12-01T10:00:00Z') });
writeSyntheticDomain(DOMAINS, 'zz-synth', 400, { seed: 5 });

/** The reader's rule, page by page: every (source → target) getBacklinks reports. */
async function readerLinks(domain, graph) {
  const out = [];
  for (const n of graph.nodes) {
    const parts = n.path.split('/');
    if (parts.length !== 2 || !['entities', 'concepts', 'summaries'].includes(parts[0]) || !/\.md$/i.test(parts[1])) continue;
    const slug = parts[1].replace(/\.md$/i, '');
    const bl = await wr.getBacklinks(domain, parts[0], slug);
    for (const b of bl) if (b.path.split(path.sep).join('/') !== n.path) out.push(b.path.split(path.sep).join('/') + ' -> ' + n.path);
  }
  return out.sort();
}

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 one wikilink rule: byte-identical to the reader\'s backlinks and the Domain page\'s counts');
const demoDomains = readdirSync(DOMAINS).filter((d) => !d.startsWith('.')).sort();
ok(demoDomains.includes('early-computing') && demoDomains.includes('night-sky'), 'PRECONDITION: the demo workspace was written', demoDomains);
for (const d of demoDomains) {
  wr.__clearWikiReadCache(d);
  const g = await cg.buildDomainGraph(d);
  const mine = g.links.map(([s, t]) => g.nodes[s].path + ' -> ' + g.nodes[t].path).sort();
  const theirs = await readerLinks(d, g);
  ok(mine.length > 0, `${d}: the graph has links (control: not vacuous)`, mine.length);
  ok(JSON.stringify(mine) === JSON.stringify(theirs), `${d}: the directed link set is byte-identical to getBacklinks() over every page`,
    `mine ${mine.length}, reader ${theirs.length}; first diff: ${mine.find((x, i) => x !== theirs[i]) || theirs.find((x, i) => x !== mine[i])}`);
  const stats = await wr.wikiPageStats(d);
  const inDeg = new Map(g.nodes.map((n) => [n.path, 0]));
  for (const [, t] of g.links) inDeg.set(g.nodes[t].path, inDeg.get(g.nodes[t].path) + 1);
  let bad = [];
  for (const n of g.nodes) {
    const row = stats.get(n.path) || stats.get(n.path.split('/').join(path.sep));
    if (!row || row.linksIn !== inDeg.get(n.path)) bad.push(`${n.path}: stats ${row && row.linksIn} vs map ${inDeg.get(n.path)}`);
  }
  ok(bad.length === 0, `${d}: every page's in-degree equals wikiPageStats().linksIn ("linked from N pages")`, bad.slice(0, 3).join('; '));
  // The graph's OWN linksIn (what the layout route serves and the Map's Pro
  // rows and hover card say as "linked from N pages") is that same number.
  const badOwn = g.nodes.filter((n, i) => { const row = stats.get(n.path) || stats.get(n.path.split('/').join(path.sep)); return !row || g.linksIn[i] !== row.linksIn; });
  ok(Array.isArray(g.linksIn) && badOwn.length === 0 && g.linksIn.some((v, i) => v !== g.degree[i]),
    `${d}: the graph's linksIn equals wikiPageStats().linksIn for every page (and is not the undirected degree)`, badOwn.slice(0, 3).map((n) => n.path).join('; '));
  ok(g.nodes.length === stats.size, `${d}: one node per page the reader indexes`, `${g.nodes.length} vs ${stats.size}`);
}

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 the rule, edge by edge');
{
  const W = path.join(DOMAINS, 'zz-rules', 'wiki');
  for (const f of ['entities', 'concepts', 'summaries', 'entities/nested']) mkdirSync(path.join(W, f), { recursive: true });
  writeFileSync(path.join(DOMAINS, 'zz-rules', 'CLAUDE.md'), '# Domain: Rules\n');
  const page = (rel, body) => writeFileSync(path.join(W, rel), body);
  page('entities/alpha.md', '# Alpha\n\n- [[beta]]\n- [[beta|the beta]]\n- [[gamma#Section]]\n- [[summaries/src-one]]\n- [[src-one]]\n- [[alpha]]\n- [[entities/deep]]\n- [[nowhere]]\n');
  page('concepts/beta.md', '# Beta\n\n- [[entities/alpha]]\n- [[concepts/alpha]]\n');
  page('entities/beta.md', '# Beta entity\n\nno links\n');
  page('concepts/gamma.md', '# Gamma\n\n- [[entities/alpha/extra]]\n');
  page('summaries/src-one.md', '# Source one\n\n- [[alpha]]\n- [[Upper]]\n');
  page('entities/Upper.MD', '# Upper\n');
  page('entities/nested/deep.md', '# Deep\n\n- [[alpha]]\n');
  page('entities/solo.md', '# Solo\n\n- [[src-one]]\n');
  page('stray.md', '# Stray\n\n- [[gamma]]\n');
  page('index.md', '# Index\n\n- [[alpha]]\n');
  page('log.md', '# Log\n\n- [[alpha]]\n');
  const g = await cg.buildDomainGraph('zz-rules');
  const L = new Set(g.links.map(([s, t]) => g.nodes[s].path + '>' + g.nodes[t].path));
  const P = new Set(g.nodes.map((n) => n.path));
  ok(L.has('entities/alpha.md>concepts/beta.md') && L.has('entities/alpha.md>entities/beta.md'), 'a bare [[beta]] reaches the entity AND the concept');
  // The reader's LINK_RE stops at `#`, so [[gamma#Section]] is not a link there —
  // nor on the map (one rule; the byte-identity check below covers it).
  ok(!L.has('entities/alpha.md>concepts/gamma.md'), 'an anchor link [[gamma#Section]] is not a link under the reader\'s rule, so not on the map');
  ok(L.has('entities/alpha.md>summaries/src-one.md'), '[[summaries/src-one]] reaches the summary');
  ok(![...L].some((x) => x.startsWith('entities/solo.md>')), 'a bare [[src-one]] never reaches a summary (summaries need the folder)');
  ok([...L].filter((x) => x === 'entities/alpha.md>summaries/src-one.md').length === 1, 'one directed link per pair, however many times it is written');
  ok(!L.has('entities/alpha.md>entities/alpha.md'), 'a self-link is no edge');
  ok(![...L].some((x) => x.endsWith('>entities/nested/deep.md')), 'a nested page is never a link target');
  ok(L.has('entities/nested/deep.md>entities/alpha.md'), 'a nested page is a link source');
  ok(L.has('stray.md>concepts/gamma.md') && P.has('stray.md'), 'a stray root file is a source and a node');
  ok(g.nodes.find((n) => n.path === 'stray.md').kind === 'other', 'a stray file is kind "other"');
  ok(!P.has('index.md') && !P.has('log.md'), 'index.md and log.md are not pages on the map');
  ok(L.has('summaries/src-one.md>entities/Upper.MD'), 'a `.MD` file is a target, by its slug');
  ok(L.has('concepts/gamma.md>entities/alpha.md'), '[[entities/alpha/extra]] reaches entities/alpha (the first two segments, as linkPointsToPage)');
  ok(L.has('concepts/beta.md>entities/alpha.md') && !P.has('concepts/alpha.md'), '[[concepts/alpha]] to a missing page is no edge');
  const ab = g.edges.filter(([i, j]) => g.nodes[i].path === 'concepts/beta.md' && g.nodes[j].path === 'entities/alpha.md'
    || g.nodes[j].path === 'concepts/beta.md' && g.nodes[i].path === 'entities/alpha.md');
  ok(ab.length === 1, 'two pages linking each other are ONE undirected edge', ab.length);
  ok(g.edges.every(([i, j]) => i < j), 'undirected edges are [i, j] with i < j');
  const sorted = [...g.nodes.map((n) => n.path)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  ok(JSON.stringify(g.nodes.map((n) => n.path)) === JSON.stringify(sorted), 'nodes are in code-unit order of their paths');
  const degA = g.degree[g.nodes.findIndex((n) => n.path === 'entities/alpha.md')];
  const nbA = new Set();
  for (const [i, j] of g.edges) { if (g.nodes[i].path === 'entities/alpha.md') nbA.add(j); if (g.nodes[j].path === 'entities/alpha.md') nbA.add(i); }
  ok(degA === nbA.size, 'degree = distinct neighbours', `${degA} vs ${nbA.size}`);
  const rules = await readerLinks('zz-rules', g);
  const mine = g.links.map(([s, t]) => g.nodes[s].path + ' -> ' + g.nodes[t].path).sort();
  ok(JSON.stringify(rules) === JSON.stringify(mine), 'the edge-case domain too is byte-identical to getBacklinks()', `${mine.length} vs ${rules.length}`);
}

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 the key moves with a page or a link, and only then');
{
  const W = path.join(DOMAINS, 'zz-rules', 'wiki');
  const k0 = (await cg.buildDomainGraph('zz-rules')).key;
  const k0b = (await cg.buildDomainGraph('zz-rules')).key;
  ok(/^[0-9a-f]{64}$/.test(k0) && k0 === k0b, 'the key is a sha256 and stable on a second read');
  writeFileSync(path.join(W, 'entities', 'beta.md'), '# Beta entity renamed in its title\n\nother words, still no links, a longer body\n');
  wr.__clearWikiReadCache('zz-rules');
  const g1 = await cg.buildDomainGraph('zz-rules');
  ok(g1.key === k0, 'a changed title and body with the same links keep the key');
  ok(g1.nodes.find((n) => n.path === 'entities/beta.md').title === 'Beta entity renamed in its title', 'CONTROL: the edit was read (the title moved)');
  writeFileSync(path.join(W, 'entities', 'beta.md'), '# Beta entity\n\n- [[gamma]]\n');
  wr.__clearWikiReadCache('zz-rules');
  const k2 = (await cg.buildDomainGraph('zz-rules')).key;
  ok(k2 !== k0, 'a new link moves the key');
  writeFileSync(path.join(W, 'concepts', 'delta.md'), '# Delta\n');
  wr.__clearWikiReadCache('zz-rules');
  const k3 = (await cg.buildDomainGraph('zz-rules')).key;
  ok(k3 !== k2, 'a new page (even unlinked) moves the key');
  const gA = cg.graphFromEntries([{ relPath: 'entities/a.md', title: 'A', links: ['b'] }, { relPath: 'entities/b.md', title: 'B', links: [] }]);
  const gB = cg.graphFromEntries([{ relPath: 'entities/b.md', title: 'B', links: [] }, { relPath: 'entities/a.md', title: 'A', links: ['b'] }]);
  ok(cg.graphKey(gA) === cg.graphKey(gB), 'the key does not depend on the order pages were read');
}

// ── §4 ───────────────────────────────────────────────────────────────────
section('§4 hubs');
{
  ok(cg.hubThreshold([]) === 30, 'no pages: the floor, 30');
  ok(cg.hubThreshold(new Array(100).fill(3)) === 30, 'small degrees: the floor');
  const d = new Array(100).fill(1); d[99] = 50; d[98] = 40;
  // nearest rank p99 of 100 values is the 99th smallest = 40
  ok(Math.abs(cg.hubThreshold(d) - 56) < 1e-9, '1.4 × p99 (nearest rank) when above the floor', cg.hubThreshold(d));
  const entries = [{ relPath: 'concepts/hubby.md', title: 'H', links: [] }];
  for (let i = 0; i < 40; i++) entries.push({ relPath: `entities/p${i}.md`, title: 'P' + i, links: ['hubby'] });
  // 300 more pages in a chain, so the 99th percentile is an ordinary page
  for (let i = 0; i < 300; i++) entries.push({ relPath: `entities/q${i}.md`, title: 'Q' + i, links: [`q${i + 1}`] });
  const g = cg.graphFromEntries(entries);
  const h = g.nodes.findIndex((n) => n.path === 'concepts/hubby.md');
  ok(g.hub[h] === true && g.degree[h] === 40, 'a page linked from 40 pages is a hub');
  ok(g.hub.filter(Boolean).length === 1, 'and the pages that link it are not');
}

// ── §5 ───────────────────────────────────────────────────────────────────
section('§5 same-name bridges');
{
  const gs = [
    cg.graphFromEntries([{ relPath: 'concepts/Climate-Signal.md', title: 'Climate signal', links: [] }, { relPath: 'entities/koji.md', title: 'Koji', links: [] }, { relPath: 'summaries/same.md', title: 'S', links: [] }]),
    cg.graphFromEntries([{ relPath: 'concepts/climate-signal.md', title: 'Climate signal (ocean)', links: [] }, { relPath: 'entities/plankton.md', title: 'Plankton', links: [] }, { relPath: 'summaries/same.md', title: 'S2', links: [] }]),
    cg.graphFromEntries([{ relPath: 'entities/climate-signal.md', title: 'C', links: [] }, { relPath: 'concepts/koji.md', title: 'K', links: [] }]),
  ];
  gs[0].domain = 'b-ferment'; gs[1].domain = 'a-ocean'; gs[2].domain = 'c-misc';
  const br = cg.bridgesFromGraphs(gs);
  ok(br.length === 4, 'three domains sharing climate-signal → 3 bridges; koji in two → 1', JSON.stringify(br));
  ok(br.every((b) => b.a.split(':')[0] !== b.b.split(':')[0]), 'a bridge never joins a domain to itself');
  const name = (ref) => cg.bridgeName(ref.split(':')[1].split('/')[1].replace(/\.md$/i, ''));
  ok(br.every((b) => name(b.a) === name(b.b)), 'both ends of every bridge carry the same name');
  ok(!br.some((b) => b.a.includes('summaries/') || b.b.includes('summaries/')), 'summaries never bridge');
  ok(JSON.stringify(cg.bridgesFromGraphs([...gs].reverse())) === JSON.stringify(br), 'deterministic whatever the order of the graphs');
  // On disk: two synthetic domains that share two concept names.
  writeSyntheticDomain(DOMAINS, 'zz-ocean', 60, { seed: 21, shared: ['tidal-salt', 'deep-rhythm'] });
  writeSyntheticDomain(DOMAINS, 'zz-ferment', 60, { seed: 22, shared: ['tidal-salt', 'deep-rhythm'] });
  const all = await cg.buildAllGraphs(['zz-ocean', 'zz-ferment']);
  const disk = cg.bridgesFromGraphs(all);
  ok(disk.length === 2 && disk.every((b) => /tidal-salt|deep-rhythm/.test(b.a)), 'on disk: exactly the two shared names bridge', JSON.stringify(disk));
}

// ── §6 ───────────────────────────────────────────────────────────────────
section('§6 the stubbed answers of the browser suites quote pages the demo brain has');
{
  const { writeConstellationDomains } = await import('./fixtures/constellation/write-world.mjs');
  const { extractCitations, citedPagesOnDisk } = await import('../src/brain/chat.js');
  const answers = JSON.parse(readFileSync(new URL('./fixtures/constellation/answers.json', import.meta.url), 'utf8'));
  const { world } = writeConstellationDomains(DOMAINS, { scale: 0.3 });
  const domains = world.landmarks.domains.map((d) => d.domain);
  for (const a of answers) {
    const cited = [...new Set(extractCitations(a.answer))];
    const lost = cited.filter((c) => !domains.some((d) => citedPagesOnDisk(d, [c]).length === 1));
    ok(cited.length > 0 && lost.length === 0, `"${a.match}": every quoted page exists in the demo brain`, lost.join(', ') || 'nothing cited');
  }
  const koji = answers.find((a) => a.match === 'koji');
  const quoted = citedPagesOnDisk('fermentation', extractCitations(koji.answer));
  ok(JSON.stringify([...quoted].sort()) === JSON.stringify(world.answer().cited.map((c) => c.ref.path).sort()),
    'the koji answer quotes exactly the 8 pages the world names as its answer', JSON.stringify(quoted));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
