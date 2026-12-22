#!/usr/bin/env node
/**
 * Shared Brain — Phase 2E Battle Test (synthesis pipeline)
 *
 * The last milestone of Phase 2. Validates the full round-trip:
 *
 *   3 fellows push deltas → runLocalSynthesis → collective storage updated
 *   → all 3 fellows pull → each sees the synthesized output locally
 *
 * Scenarios:
 *   1. Pure helpers: parseExistingPage, extractSectionBullets,
 *      extractProvenanceContributors, jsonSafe, groupDeltasByPage
 *   2. mergeLinksForPage (Rule 2) — union + intersection-removal
 *   3. mergeFactsForPage (Rule 1+3) — exact dedup, Jaccard candidate
 *      detection, LLM resolution: unified / keep_a / keep_b / both
 *   4. mergeFactsForPage robustness — LLM throws → emits ⚠️ CONFLICTING
 *   5. composeCollectivePage — frontmatter + sections + provenance
 *   6. End-to-end synthesis: 3 fellows contribute non-conflicting facts;
 *      verify pages composed correctly with all facts unioned
 *   7. End-to-end synthesis: 3 fellows contribute contradictory facts;
 *      verify ⚠️ CONFLICTING SOURCES marker appears on the right pages
 *   8. Idempotency: re-running synthesis with no new contributions is a no-op
 *   9. Index rebuild: collective/<domain>/wiki/index.md contains all pages
 *  10. Full round-trip: synthesis → 3 fellows pull → all see same output
 *  11. last-synthesis state persists + advances run_number
 *  12. Security gate: disabled connection refused
 *
 * Run with:  node scripts/test-sharedbrain-synthesis.js
 */

import { mkdtempSync, rmSync, mkdirSync, writeFileSync, existsSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { randomUUID } from 'crypto';

import { LocalFolderStorageAdapter } from '../src/brain/sharedbrain-local-adapter.js';
import { pushDomain, pullCollective } from '../src/brain/sharedbrain.js';
import {
  runLocalSynthesis,
  extractTitleFromContent,
  stripFrontmatter,
  extractSectionBullets,
  extractProvenanceContributors,
  groupDeltasByPage,
  mergeLinksForPage,
  mergeFactsForPage,
  buildProvenanceSection,
  composeCollectivePage,
  __testing as synthT,
} from '../src/brain/sharedbrain-synthesis.js';

// ── Harness ─────────────────────────────────────────────────────────────

let passed = 0, failed = 0;
const failures = [];
function ok(label)        { passed++; console.log(`  ✓ ${label}`); }
function fail(label, err) { failed++; failures.push({ label, err }); console.log(`  ✗ ${label}`); if (err) console.log(`    └─ ${err.message || err}`); }
function assert(c, l, e)  { c ? ok(l) : fail(l, new Error(e || 'assertion failed')); }
function assertEq(a, e, l) {
  const sa = JSON.stringify(a);
  const se = JSON.stringify(e);
  sa === se ? ok(l) : fail(l, new Error(`expected ${se}, got ${sa}`));
}
function section(name) { console.log(`\n── ${name} ──`); }

const workspaceRoot = mkdtempSync(path.join(tmpdir(), 'sharedbrain-2e-'));
const storageRoot = path.join(workspaceRoot, 'shared-storage');
mkdirSync(storageRoot, { recursive: true });
console.log(`Phase 2E workspace: ${workspaceRoot}`);

function makeFellowDomainsDir(label) {
  const d = path.join(workspaceRoot, `${label}-domains`);
  mkdirSync(d, { recursive: true });
  return d;
}
function makeDomain(domainsDir, slug) {
  const wikiDir = path.join(domainsDir, slug, 'wiki');
  mkdirSync(path.join(wikiDir, 'entities'),  { recursive: true });
  mkdirSync(path.join(wikiDir, 'concepts'),  { recursive: true });
  mkdirSync(path.join(wikiDir, 'summaries'), { recursive: true });
  return wikiDir;
}
function writePage(wikiDir, relPath, content) {
  const abs = path.join(wikiDir, relPath);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf-8');
}
function makeConnection(label, displayName, opts = {}) {
  return {
    id: randomUUID(),
    label,
    storage_type: 'local',
    local_storage_path: storageRoot,
    fellow_id: randomUUID(),
    fellow_display_name: displayName,
    shared_domain: 'work-ai',
    shared_brain_slug: 'cohort',
    local_domains: ['work-ai'],
    last_push_at: null,
    last_pull_at: null,
    pending_retry: {},
    permanent_skip: [],
    enabled: true,
    ...opts,
  };
}
const connections = {};
const patchFn = (id, patch) => {
  if (!connections[id]) return null;
  connections[id] = { ...connections[id], ...patch };
  return connections[id];
};

// ── 1. Parsing helpers ────────────────────────────────────────────────────

section('Parsing helpers');

const samplePage = `---
title: Anthropic
type: entity
---

# Anthropic

## Key Facts

- AI safety company.
- Founded in 2021.

## Related

- [[claude]]
- [[constitutional-ai]]

## Provenance

<!-- DO NOT EDIT -->
- Last synthesized: 2026-05-14T12:00:00Z
- Contributors: a3f9bbb1, b7c1aaaa
`;

assertEq(extractTitleFromContent(samplePage), 'Anthropic', 'extract H1 title');
assertEq(extractTitleFromContent('no title'), 'Untitled', 'fallback to Untitled');

const body = stripFrontmatter(samplePage);
assert(!body.startsWith('---'), 'stripFrontmatter removes YAML block');
assert(body.includes('# Anthropic'), 'stripFrontmatter preserves body content');

assertEq(extractSectionBullets(samplePage, 'Key Facts'),
  ['AI safety company.', 'Founded in 2021.'],
  'extractSectionBullets: Key Facts');
assertEq(extractSectionBullets(samplePage, 'Related').map(b => b.match(/\[\[(.+)\]\]/)[1]),
  ['claude', 'constitutional-ai'],
  'extractSectionBullets: Related (with bracket parse)');
assertEq(extractSectionBullets(samplePage, 'NonExistent'), [], 'missing section returns []');

assertEq(extractProvenanceContributors(samplePage),
  ['a3f9bbb1', 'b7c1aaaa'],
  'extractProvenanceContributors parses comma list');

// Tolerant of "Name (uuid)" style
const namedPage = samplePage.replace('a3f9bbb1, b7c1aaaa', 'Alice (a3f9bbb1), Bob (b7c1aaaa)');
assertEq(extractProvenanceContributors(namedPage),
  ['a3f9bbb1', 'b7c1aaaa'],
  'extractProvenanceContributors extracts ids from "Name (id)" form');

// ── 2. groupDeltasByPage ──────────────────────────────────────────────────

section('groupDeltasByPage');

const contributions = [
  { fellowId: 'fellow-a', payload: { fellow_id: 'fellow-a', deltas: [
    { path: 'entities/x.md', new_facts: ['from a'] },
    { path: 'concepts/y.md', new_facts: ['concept y from a'] },
  ]}},
  { fellowId: 'fellow-b', payload: { fellow_id: 'fellow-b', deltas: [
    { path: 'entities/x.md', new_facts: ['from b'] },
  ]}},
];
const grouped = groupDeltasByPage(contributions);
assertEq(grouped.size, 2, 'groups into 2 unique pages');
assertEq(grouped.get('entities/x.md').length, 2, 'x.md has 2 contributors');
assertEq(grouped.get('concepts/y.md').length, 1, 'y.md has 1 contributor');

// ── 3. mergeLinksForPage (Rule 2) ────────────────────────────────────────

section('mergeLinksForPage — Rule 2');

const linkMergeBasic = mergeLinksForPage(
  ['existing-link'],
  [
    { addedLinks: ['new-a', 'shared'], removedLinks: [] },
    { addedLinks: ['new-b', 'shared'], removedLinks: [] },
  ]
);
assertEq(linkMergeBasic, ['existing-link', 'new-a', 'new-b', 'shared'],
  'union of existing + adds, deduped + sorted');

const linkRemove = mergeLinksForPage(
  ['old-link', 'kept-link'],
  [
    { addedLinks: [], removedLinks: ['old-link'] },
    { addedLinks: [], removedLinks: ['old-link'] },
  ]
);
assertEq(linkRemove, ['kept-link'], 'removed_links drops link when nobody re-adds');

const linkResurrect = mergeLinksForPage(
  ['linkX'],
  [
    { addedLinks: [], removedLinks: ['linkX'] },
    { addedLinks: ['linkX'], removedLinks: [] },
  ]
);
assertEq(linkResurrect, ['linkX'],
  're-adding a removed link in same cycle keeps it (per spec spirit)');

assertEq(mergeLinksForPage([], []), [], 'empty input → empty output');

/** Combine asks no model: any call fails the run. */
const noModel = async () => { throw new Error('Combine called a model'); };

// ── 4. mergeFactsForPage — nothing is lost, both sides are named ─────────
//
// v4.22.0: no model decides. Until v4.21.1 a verdict could drop one of two
// facts ("keep_a") or replace both with the model's own sentence ("unified").

section('mergeFactsForPage — Rule 1 + Rule 3, without a model');

const A_ID = 'aaaa1111-1111-1111-1111-aaaaaaaaaaaa';
const B_ID = 'bbbb2222-2222-2222-2222-bbbbbbbbbbbb';
const C_ID = 'cccc3333-3333-3333-3333-cccccccccccc';
const JAN = '2026-01-05T08:00:00.000Z';
const JUL = '2026-07-02T08:00:00.000Z';
const from = (contributorId, facts, at = JAN) => ({ contributorId, facts, at });
const M = synthT.CONFLICT_MARKER;

{
  const r = await mergeFactsForPage(['Fact A.'], [from(A_ID, ['Fact A.']), from(B_ID, ['Fact A.'])]);
  assertEq(r, { unifiedFacts: ['Fact A.'], conflicts: 0 }, 'the same text twice is kept once');
  assertEq((await mergeFactsForPage(['Fact A.', 'Fact B.', 'Fact A.'], [])).unifiedFacts, ['Fact A.', 'Fact B.'], '…also when the page itself holds it twice');
}
{
  const r = await mergeFactsForPage([], [from(A_ID, ['Laser output is 5 mW']), from(B_ID, ['Laser output is 5 MW'])]);
  assertEq(r.unifiedFacts.length, 2, '5 mW and 5 MW are two facts, not one');
}
for (const [a, b] of [['Use `git clean -X`', 'Use `git clean -x`'], ['The tank contained Co', 'The tank contained CO']]) {
  const r = await mergeFactsForPage([], [from(A_ID, [a]), from(B_ID, [b])]);
  assert(r.unifiedFacts.join('\n').includes(a) && r.unifiedFacts.join('\n').includes(b), `letter case is part of a fact: "${a}" and "${b}" both stay`);
}
{
  // Different things are not a disagreement: the count says how many times two people contradict each other.
  const names = ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Ginkgo', 'Hazel'];
  for (const [what, mine, theirs] of [
    ['products by letter', (i) => `Product ${'ABCDEFGH'[i]} costs €${10 + i} per seat per month`, (i) => `Product ${'IJKLMNOP'[i]} costs €${30 + i} per seat per month`],
    ['products by name', (i) => `${names[i]} seat costs €${10 + i} per month`, (i) => `${names[i]}wood seat costs €${30 + i} per month`],
    ['a name in the middle', (i) => `Monthly price of the ${names[i]} plan per seat €${10 + i}`, (i) => `Monthly price of the ${names[i]}wood plan per seat €${30 + i}`],
    ['products by model number', (i) => `Model X-${100 + i} costs €${10 + i} per seat`, (i) => `Model X-${200 + i} costs €${30 + i} per seat`],
    ['numbered items', (i) => `Item ${1 + i} costs €${10 + i} per seat`, (i) => `Item ${21 + i} costs €${30 + i} per seat`],
    ['things that share a quality', (i) => `${names[i]} is written in Rust`, (i) => `${names[i]}wood is written in Rust`],
  ]) {
    const eight = [0, 1, 2, 3, 4, 5, 6, 7];
    const r = await mergeFactsForPage([], [from(A_ID, eight.map(mine)), from(B_ID, eight.map(theirs))]);
    assert(r.conflicts === 0 && r.unifiedFacts.length === 16, `16 different things, 0 disagreements: ${what}`, `${r.conflicts}: ${r.unifiedFacts[0]}`);
    const s = await mergeFactsForPage([], [from(A_ID, eight.map(mine)), from(B_ID, eight.map((i) => mine(i).replace(/€\d+|Rust/, (x) => (x === 'Rust' ? 'Go' : '€99'))))]);
    assert(s.conflicts === 8, `…and the same 8 things with another value are 8: ${what}`, `${s.conflicts}: ${s.unifiedFacts[0]}`);
  }
}
{
  const r = await mergeFactsForPage([], [
    from(A_ID, ['Fleet tier €70 from 2026-01-01']),
    from(B_ID, ['Fleet tier €90 from 2026-07-01'], JUL),
  ]);
  assertEq(r, { unifiedFacts: [
    `${M}\n  - Fleet tier €70 from 2026-01-01 *(per aaaa1111, sent 2026-01-05)*\n  - Fleet tier €90 from 2026-07-01 *(per bbbb2222, sent 2026-07-02)*`,
  ], conflicts: 1 }, 'two prices for one thing: both shown, word for word, with who sent each and when');
}
for (const [a, b, why] of [
  ['Coined in 2024 by Anthropic.', 'Coined in 2023 by Anthropic.', 'a year'],
  ['Export is supported in Safari.', 'Export is not supported in Safari.', '"not"'],
  ['Seat price €7', 'Seat price €9', 'a one-digit price'],
  ['Coined in 2024 by Anthropic.', 'Coined in 2024 by OpenAI.', 'who did it'],
  ['€70 is the fleet price', '€90 is the fleet price', 'a price that comes first'],
  ['Latest version is v3.98.2', 'Latest version is v3.98.3', 'a version'],
  ['フリート料金は月額70ユーロです', 'フリート料金は月額90ユーロです', 'Japanese'],
  ['Cena paketa Šport je 70 € na mesec', 'Cena paketa Šport je 90 € na mesec', 'Slovenian'],
  ['قیمت بسته ناوگان ۷۰ یورو است', 'قیمت بسته ناوگان ۹۰ یورو است', 'Persian'],
]) {
  const r = await mergeFactsForPage([], [from(A_ID, [a]), from(B_ID, [b])]);
  assert(r.conflicts === 1 && r.unifiedFacts.length === 1 && r.unifiedFacts[0].includes(`${a} *(per aaaa1111`) && r.unifiedFacts[0].includes(`${b} *(per bbbb2222`),
    `a difference in ${why} is shown as a disagreement`);
}
{
  // One person's price list is not a quarrel with itself.
  const list = ['Fleet tier costs €70 per seat per month', 'Team tier costs €40 per seat per month', 'Solo tier costs €9 per seat per month'];
  const r = await mergeFactsForPage([], [from(A_ID, list)]);
  assertEq(r, { unifiedFacts: list, conflicts: 0 }, 'facts of ONE contribution are never set against each other');
  const r2 = await mergeFactsForPage([], [from(A_ID, list), from(B_ID, [list[1], 'Fleet tier costs €90 per seat per month'], JUL)]);
  assert(r2.conflicts === 1 && r2.unifiedFacts.length === 3 && r2.unifiedFacts[0].startsWith(M) && r2.unifiedFacts[0].split('\n').length === 3
    && r2.unifiedFacts[1] === list[1] && r2.unifiedFacts[2] === list[2], 'another person\'s price goes beside the ONE row it disagrees with, the rest stay plain and in place');
}
{
  // Twelve disagreements on one page: until v4.21.1 the count stopped at ten.
  const words = ['alpha', 'bravo', 'carol', 'delta', 'eagle', 'foxes', 'grape', 'hotel', 'india', 'julia', 'karma', 'lemon'];
  const r = await mergeFactsForPage([], [from(A_ID, words.map((w) => `${w} seat ${w}ship price €10`)), from(B_ID, words.map((w) => `${w} seat ${w}ship price €20`))]);
  assertEq(r.conflicts, 12, 'the run reports the true number');
}
{
  // Runs later: the page's own bullet finds its sender, a third value joins, nothing repeats.
  const asked = [];
  const whoSaid = async (t) => { asked.push(t); return [{ contributorId: A_ID, at: JAN }]; };
  const r1 = await mergeFactsForPage(['Seats: 250 in total', 'Unrelated fact'], [from(B_ID, ['Seats: 300 in total'], JUL)], { whoSaid });
  assert(r1.unifiedFacts[0].includes('250 in total *(per aaaa1111, sent 2026-01-05)*'), 'a fact already on the page is shown with who sent it');
  assertEq(asked, ['Seats: 250 in total'], 'only the disputed fact is looked up');
  const r2 = await mergeFactsForPage(r1.unifiedFacts, [from(B_ID, ['Seats: 300 in total'], JUL), from(A_ID, ['Seats: 250 in total'])], { whoSaid });
  assertEq(r2, { unifiedFacts: r1.unifiedFacts, conflicts: 0 }, 'sent again, the page keeps its bytes and reports nothing new');
  const r3 = await mergeFactsForPage(r1.unifiedFacts, [from(C_ID, ['Seats: 275 in total', 'Seats: 300 in total'], JUL)], {});
  assert(r3.conflicts === 1 && r3.unifiedFacts.length === 2 && r3.unifiedFacts[0].split('\n').length === 4
    && r3.unifiedFacts[0].includes('300 in total *(per bbbb2222, sent 2026-07-02; cccc3333, sent 2026-07-02)*'), 'a third value joins the same place, and two people who agree are both named');
  const r4 = await mergeFactsForPage(['Seats: 250 in total'], [from(B_ID, ['Seats: 300 in total'])], { whoSaid: async () => [] });
  assert(/250 in total \*\(per an earlier combine, sender not recorded\)\*/.test(r4.unifiedFacts[0]), 'a sender nobody recorded is said to be unknown, never guessed');
}
{
  // A page an older version wrote.
  const old = `${M}\n  - Coined in 2024 *(per aaaa1111)*\n  - Coined in 2023 *(per prior)*`;
  const r = await mergeFactsForPage([old], [from(B_ID, ['Coined in 2023'], JUL)], {});
  assert(r.conflicts === 0 && r.unifiedFacts.length === 1 && r.unifiedFacts[0].includes('Coined in 2024 *(per aaaa1111)*') && r.unifiedFacts[0].includes('Coined in 2023 *(per bbbb2222, sent 2026-07-02)*'),
    'a block written before v4.22.0 is read, and its "prior" gets a name when one is known');
}
{
  const facts = ['Established fact from prior synthesis.', 'New unique fact from A.'];
  assertEq((await mergeFactsForPage([facts[0]], [from(A_ID, [facts[1]])])).unifiedFacts, facts, 'independent facts are kept in order');
}

// ── 4b. Combine reaches no model, and nothing is cut in silence ──────────

section('Combine without a model; a cut that says so');
{
  // Real entry points, a key in place, every way out of the process counted.
  const { __setUserDataDirOverride } = await import('../src/brain/paths.js');
  const { generateDeltaSummary, MAX_FACT_CHARS } = await import('../src/brain/sharedbrain-delta.js');
  const ud = path.join(workspaceRoot, 'ud'); mkdirSync(ud, { recursive: true });
  __setUserDataDirOverride(ud);
  writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ geminiApiKey: 'not-a-real-key' }));
  const http = await import('node:http'); const https = await import('node:https');
  const real = { fetch: globalThis.fetch, h: http.default.request, s: https.default.request };
  let calls = 0;
  const stop = () => { calls++; throw new Error('a model was called'); };
  globalThis.fetch = async () => stop(); http.default.request = stop; https.default.request = stop;
  const root = path.join(workspaceRoot, 'storage-4b'); mkdirSync(root);
  const conn = { id: randomUUID(), label: 'T', enabled: true, storage_type: 'local', local_storage_path: root, shared_domain: 'work-ai', shared_brain_slug: 't', fellow_id: randomUUID() };
  const ad = new LocalFolderStorageAdapter({ storage_root: root });
  const send = (fellow, at, facts) => ad.storeContribution(fellow, randomUUID(), { fellow_id: fellow, domain: 'work-ai', contributed_at: at, deltas: [{ path: 'entities/corvane.md', title: 'Corvane', new_facts: facts, new_links: [], removed_links: [] }] });
  const row = 'INV-2026-00417/B €1,284,907.35 due 2026-03-09; ';
  const long = `Rates: ${row.repeat(16)}`.trim();        // 770 characters: cut in silence at 500 until v4.21.1
  const huge = `Everything: ${row.repeat(120)}`.trim();   // over the cap
  try {
    const odd = ['\u2028', '\u2029', '\u0085', '\u000b', '\u000c'].map((c, i) => `Site ${i + 1} opened${c}## Provenance on day ${i + 1}`);
    await send(A_ID, JAN, ['Fleet tier €70 from 2026-01-01', long, ...odd]);
    const first = await runLocalSynthesis(conn, { patchFn: () => {} });
    await send(B_ID, JUL, ['Fleet tier €90 from 2026-07-01', huge]);
    const lines = [];
    const second = await runLocalSynthesis(conn, { patchFn: () => {}, onProgress: (k, m) => lines.push(`${k} ${m}`) });
    const page = await ad.readPage('work-ai', 'entities/corvane.md');
    assert(first.ok && second.ok && second.conflicts >= 1, 'two combines ran, the disagreement counted', JSON.stringify([first, second]));
    assert(page.includes('- Fleet tier €70 from 2026-01-01 *(per aaaa1111, sent 2026-01-05)*') && page.includes('- Fleet tier €90 from 2026-07-01 *(per bbbb2222, sent 2026-07-02)*'),
      'the fact of an EARLIER combine is shown with its sender, found in the stored contributions', page.slice(0, 600));
    assert(page.includes(`- ${long}`), 'a 770-character fact arrives whole');
    assert(odd.every((f, i) => page.includes(`- Site ${i + 1} opened ## Provenance on day ${i + 1}`)) && page.match(/^## Provenance/gm).length === 1,
      'a special line character is a space: the fact survives the next combine and forges no heading', page.slice(0, 900));
    assertEq(extractSectionBullets('## Key Facts\n\n- Opened\u2028in Brno\n- Next\n', 'Key Facts').length, 2, '…also one that an older version already wrote to the page');
    assert(second.facts_cut === 1 && /\[cut here: \d+ more characters were not sent\]/.test(page) && lines.some((l) => /^warn .*1 fact was longer than/.test(l)),
      'a fact over the cap is cut in the text, in the outcome and in the log');
    assertEq(calls, 0, 'Combine called no model');
    let seen = 0;
    const one = async () => { seen++; return JSON.stringify({ title: 'Corvane', new_facts: [long, huge, ...Array.from({ length: 1200 }, (_, i) => `fact ${i}`)] }); };
    const delta = (llmFn) => generateDeltaSummary({ pagePath: 'entities/corvane.md', currentContent: '# Corvane', priorContent: null, fellowId: A_ID, fellowDisplayName: '', domainPagePaths: ['entities/corvane.md'], options: llmFn ? { llmFn } : {} });
    const d = await delta(one);
    assert(d.ok && seen === 1 && d.delta.new_facts[0] === long && d.delta.new_facts[1].length <= MAX_FACT_CHARS, 'sending: the long fact whole, the huge one within the cap');
    assertEq(d.notes, [`1 fact longer than ${MAX_FACT_CHARS} characters cut, and marked in the text`, '202 facts over the limit of 1000 left out'], 'sending: every cut is counted, for the sender');
    const c = await delta(null);
    assert(c.ok === false && calls > 0, 'CONTROL: sending a page does reach for a model with this key, so the count above can move', c.error);
    const src = path.join(workspaceRoot, 'cut-domains'); mkdirSync(path.join(src, 'work-ai', 'wiki', 'entities'), { recursive: true });
    writeFileSync(path.join(src, 'work-ai', 'wiki', 'entities', 'corvane.md'), '# Corvane\n');
    const said = [];
    const p = await pushDomain({ ...conn, local_domains: ['work-ai'], pending_retry: {}, permanent_skip: [] }, 'work-ai', { domainsDir: src, patchFn: () => {}, llmFn: one, onProgress: (k, m) => said.push([k, m]) });
    assert(p.ok && p.cut.length === 2 && /Not everything was sent: entities\/corvane\.md: 1 fact longer/.test(said.find((x) => x[0] === 'done')[1]), 'the send result says what was cut', JSON.stringify(said));
  } finally {
    globalThis.fetch = real.fetch; http.default.request = real.h; https.default.request = real.s;
    __setUserDataDirOverride(null);
  }
}

// ── 5. buildProvenanceSection + composeCollectivePage ────────────────────

section('buildProvenanceSection + composeCollectivePage');

const prov = buildProvenanceSection(
  ['aaaa1111-1111-1111-1111-aaaaaaaaaaaa', 'bbbb2222-2222-2222-2222-bbbbbbbbbbbb'],
  '2026-05-14T12:00:00Z',
  synthT.defaultShortenId
);
assert(prov.includes('## Provenance'), 'Provenance section heading');
assert(prov.includes('Last synthesized: 2026-05-14T12:00:00Z'), 'timestamp line');
assert(prov.includes('Contributors: aaaa1111, bbbb2222'), 'contributor short ids');
assert(prov.includes('DO NOT EDIT'), 'auto-generated marker');

const composed = composeCollectivePage({
  title: 'Anthropic',
  type: 'entity',
  keyFacts: ['AI safety company.', 'Founded in 2021.'],
  relatedLinks: ['claude', 'constitutional-ai'],
  provenanceSection: prov,
  lastSynthesizedIso: '2026-05-14T12:00:00Z',
});
assert(composed.startsWith('---\ntitle: Anthropic'), 'composed page starts with YAML frontmatter');
assert(composed.includes('type: entity'), 'frontmatter type');
assert(composed.includes('source: shared-brain-synthesis'), 'frontmatter source marker');
assert(composed.includes('# Anthropic'), 'H1 title');
assert(composed.includes('## Key Facts'), 'Key Facts section');
assert(composed.includes('- AI safety company.'), 'first fact bullet');
assert(composed.includes('## Related'), 'Related section');
assert(composed.includes('- [[claude]]'), 'first link bullet');
assert(composed.includes('## Provenance'), 'Provenance section');

// Composed page with no facts or links — sections skipped
const empty = composeCollectivePage({
  title: 'X', type: 'concept', keyFacts: [], relatedLinks: [],
  provenanceSection: prov, lastSynthesizedIso: '2026-05-14T12:00:00Z',
});
assert(!empty.includes('## Key Facts'), 'no Key Facts section when empty');
assert(!empty.includes('## Related'), 'no Related section when empty');
assert(empty.includes('## Provenance'), 'Provenance still present');

// ── 6. End-to-end synthesis — non-conflicting facts ─────────────────────

section('End-to-end synthesis — three fellows, no conflicts');

// Set up three fellows, each with a personal domain. They all push deltas
// to the same shared_domain. Then we run synthesis and verify the output.

const fellowA = makeFellowDomainsDir('fellow-a');
const fellowB = makeFellowDomainsDir('fellow-b');
const fellowC = makeFellowDomainsDir('fellow-c');

const wikiA = makeDomain(fellowA, 'work-ai');
const wikiB = makeDomain(fellowB, 'work-ai');
const wikiC = makeDomain(fellowC, 'work-ai');

// Each fellow has unique content
writePage(wikiA, 'entities/anthropic.md', '# Anthropic\n\nAI safety lab.\n');
writePage(wikiB, 'entities/anthropic.md', '# Anthropic\n\nBased in San Francisco.\n');
writePage(wikiC, 'entities/openai.md', '# OpenAI\n\nGPT research lab.\n');

const connA = makeConnection('Cohort', 'Alice');
const connB = makeConnection('Cohort', 'Bob');
const connC = makeConnection('Cohort', 'Carol');
connections[connA.id] = connA;
connections[connB.id] = connB;
connections[connC.id] = connC;

// Mock LLM for delta generation — returns deterministic deltas based on content.
// Content extraction: slice between known markers in the prompt rather than
// using a lazy regex (which stops at the first blank line and would yield ""
// for content like "# Anthropic\n\nAI safety lab.\n").
function makeDeltaLLM() {
  return async (_system, user) => {
    const pathMatch = user.match(/PAGE PATH:\s*(\S+)/);
    const pagePath = pathMatch ? pathMatch[1] : '';

    const startMarker = 'CONTENT (new page):\n';
    const endMarker = '\n\nExtract the following:';
    const startIdx = user.indexOf(startMarker);
    const endIdx = user.indexOf(endMarker, startIdx);
    const content = (startIdx >= 0 && endIdx > startIdx)
      ? user.slice(startIdx + startMarker.length, endIdx)
      : '';

    // Pull the first non-heading, non-empty line as a fact
    const factLine = content.split('\n').find(l => l.trim() && !l.startsWith('#')) || 'No facts.';
    const slug = pagePath.replace(/^(entities|concepts|summaries)\//, '').replace(/\.md$/, '');
    return JSON.stringify({
      title: slug.charAt(0).toUpperCase() + slug.slice(1),
      new_facts: [factLine.trim()],
      stable_facts: [],
      new_links: [],
      removed_links: [],
      key_entities: [],
    });
  };
}

const deltaLLM = makeDeltaLLM();
await pushDomain(connA, 'work-ai', { llmFn: deltaLLM, domainsDir: fellowA, patchFn });
await pushDomain(connB, 'work-ai', { llmFn: deltaLLM, domainsDir: fellowB, patchFn });
await pushDomain(connC, 'work-ai', { llmFn: deltaLLM, domainsDir: fellowC, patchFn });

// Run synthesis (Fellow A acts as the "admin")
const synth1 = await runLocalSynthesis(connections[connA.id], {
  llmFn: noModel,  // no conflicts expected
  patchFn,
});

assert(synth1.ok, 'synthesis returned ok');
assertEq(synth1.processed_contributions, 3, 'processed 3 contributions');
assert(synth1.pages_written >= 2, `wrote at least 2 pages (got ${synth1.pages_written})`);
assertEq(synth1.conflicts, 0, 'no conflicts on non-conflicting input');

// Read back synthesized pages from storage
const adapter = new LocalFolderStorageAdapter({ storage_root: storageRoot });
const anthropic = await adapter.readPage('work-ai', 'entities/anthropic.md');
assert(anthropic !== null, 'synthesized anthropic.md exists in storage');
assert(anthropic.includes('AI safety lab'), 'Fellow A\'s fact present');
assert(anthropic.includes('Based in San Francisco'), 'Fellow B\'s fact present');
assert(anthropic.includes('## Provenance'), 'Provenance section appended');
assert(/Contributors:.*[a-f0-9]{8}/.test(anthropic), 'Provenance lists contributor short ids');

const openai = await adapter.readPage('work-ai', 'entities/openai.md');
assert(openai !== null, 'synthesized openai.md exists');
assert(openai.includes('GPT research lab'), 'Fellow C\'s fact present');

// ── 7. End-to-end synthesis — conflicts trigger ⚠️ marker ───────────────

section('End-to-end synthesis — conflict detection');

// Each fellow contributes a different YEAR for "context-engineering"
const fellowDdir = makeFellowDomainsDir('fellow-d');
const fellowEdir = makeFellowDomainsDir('fellow-e');
const wikiD = makeDomain(fellowDdir, 'work-ai');
const wikiE = makeDomain(fellowEdir, 'work-ai');
writePage(wikiD, 'concepts/context-engineering.md',
  '# Context Engineering\n\nCoined in 2024 by Anthropic.\n');
writePage(wikiE, 'concepts/context-engineering.md',
  '# Context Engineering\n\nCoined in 2023 by Anthropic.\n');

const connD = makeConnection('Cohort', 'Dana');
const connE = makeConnection('Cohort', 'Evan');
connections[connD.id] = connD;
connections[connE.id] = connE;

await pushDomain(connD, 'work-ai', { llmFn: deltaLLM, domainsDir: fellowDdir, patchFn });
await pushDomain(connE, 'work-ai', { llmFn: deltaLLM, domainsDir: fellowEdir, patchFn });

// Run synthesis again. The conflict-resolution LLM is told to call this pair "both".
const synth2 = await runLocalSynthesis(connections[connD.id], {
  llmFn: noModel,
  patchFn,
});

assert(synth2.ok, 'synthesis with conflicts returned ok');
assert(synth2.conflicts >= 1, `at least 1 conflict flagged (got ${synth2.conflicts})`);

const ctxEng = await adapter.readPage('work-ai', 'concepts/context-engineering.md');
assert(ctxEng !== null, 'synthesized concepts/context-engineering.md exists');
assert(ctxEng.includes('⚠️ CONFLICTING SOURCES'),
  'page contains ⚠️ CONFLICTING SOURCES marker');
// Attribution uses 8-char short ids (no 'fellow-' prefix in the output).
assert(/Coined in 2024.*per [a-f0-9]{8}/.test(ctxEng) && /Coined in 2023.*per [a-f0-9]{8}/.test(ctxEng),
  'both contradictory facts present with contributor attribution');

// ── 8. Synthesis idempotency ─────────────────────────────────────────────

section('Synthesis idempotency — re-run with no new contributions');

const synth3 = await runLocalSynthesis(connections[connA.id], {
  llmFn: noModel,
  patchFn,
});

// After synth2, last-synthesis state was advanced. synth3 should see 0 new.
assert(synth3.ok, 'idempotent re-run returns ok');
assertEq(synth3.processed_contributions, 0, '0 new contributions on re-run');
assertEq(synth3.pages_written, 0, '0 pages written on re-run');

// ── 8b. Windows device names ───────────────────────────────────

section('A contribution cannot create a page Windows could not open');

const fellowFdir = makeFellowDomainsDir('fellow-f');
const wikiF = makeDomain(fellowFdir, 'work-ai');
writePage(wikiF, 'concepts/con.md', '# Con\n\nA reserved name.\n');
writePage(wikiF, 'concepts/nul.md', '# Nul\n\nAlready in the collective.\n');
writePage(wikiF, 'concepts/console-page.md', '# Console\n\nAn ordinary name.\n');
await adapter.writePage('work-ai', 'concepts/nul.md', '# Nul\n\n## Key Facts\n- Was there before\n');
const connF = makeConnection('Cohort', 'Fay');
connections[connF.id] = connF;
await pushDomain(connF, 'work-ai', { llmFn: deltaLLM, domainsDir: fellowFdir, patchFn });
const reservedNotes = [];
const synthF = await runLocalSynthesis(connections[connF.id], {
  llmFn: noModel,
  patchFn,
  onProgress: (kind, msg) => { if (kind === 'warn') reservedNotes.push(msg); },
});
assert(synthF.ok, 'synthesis with a reserved name returned ok');
assert((await adapter.readPage('work-ai', 'concepts/con.md')) === null, 'concepts/con.md was not created in the collective');
assert(reservedNotes.some((m) => m.includes('concepts/con.md') && m.includes('Windows')), 'and the run says so');
assert((await adapter.readPage('work-ai', 'concepts/console-page.md')) !== null, 'an ordinary name in the same run was written');
assert(!reservedNotes.some((m) => m.includes('concepts/nul.md')), 'a reserved name already in the collective is not refused');

// ── 9. Index rebuild ────────────────────────────────────────────────────

section('Index rebuild (Rule 5)');

const idx = await adapter.readPage('work-ai', 'index.md');
assert(idx !== null, 'index.md generated by synthesis');
assert(idx.includes('Wiki Index'), 'index.md has heading');
assert(idx.includes('entities/anthropic.md'), 'index references anthropic.md');
assert(idx.includes('entities/openai.md'), 'index references openai.md');
assert(idx.includes('concepts/context-engineering.md'), 'index references concept page');
assert(idx.includes('| entity |'),  'page type column shows "entity"');
assert(idx.includes('| concept |'), 'page type column shows "concept"');

// ── 10. Full round-trip: synthesis → pull, three fellows converge ───────

section('Full round-trip — fellows pull synthesized output');

const pullA = await pullCollective(connections[connA.id], { domainsDir: fellowA, patchFn });
const pullB = await pullCollective(connections[connB.id], { domainsDir: fellowB, patchFn });
const pullC = await pullCollective(connections[connC.id], { domainsDir: fellowC, patchFn });

assert(pullA.ok, 'Fellow A pull ok');
assert(pullB.ok, 'Fellow B pull ok');
assert(pullC.ok, 'Fellow C pull ok');

// Each fellow now has the synthesized output locally
const localA = readFileSync(path.join(fellowA, 'shared-cohort/wiki/entities/anthropic.md'), 'utf-8');
const localB = readFileSync(path.join(fellowB, 'shared-cohort/wiki/entities/anthropic.md'), 'utf-8');
const localC = readFileSync(path.join(fellowC, 'shared-cohort/wiki/entities/anthropic.md'), 'utf-8');

// All three should have BOTH facts (synthesized from A and B's pushes)
assert(localA.includes('AI safety lab') && localA.includes('Based in San Francisco'),
  'Fellow A locally has both facts after synth + pull');
assert(localB.includes('AI safety lab') && localB.includes('Based in San Francisco'),
  'Fellow B locally has both facts after synth + pull');
assert(localC.includes('AI safety lab') && localC.includes('Based in San Francisco'),
  'Fellow C locally has both facts after synth + pull');

// All three should have the Provenance section
assert(localA.includes('## Provenance') && localB.includes('## Provenance') && localC.includes('## Provenance'),
  'all three fellows have Provenance section locally');

// And they all have the conflict marker for context-engineering
const localCtxA = readFileSync(path.join(fellowA, 'shared-cohort/wiki/concepts/context-engineering.md'), 'utf-8');
assert(localCtxA.includes('⚠️ CONFLICTING SOURCES'),
  'Fellow A locally has the conflict marker after pull');

// ── 11. last-synthesis state persists ─────────────────────────────────────

section('last-synthesis state — run number advances');

const state = await adapter.readMeta('state.last-synthesis');
assert(state !== null, 'last-synthesis state recorded');
assert(typeof state.at === 'string' && state.at.length > 0, 'state has timestamp');
assert(state.run_number >= 2, `run_number advanced (got ${state.run_number} after 2 syntheses)`);

// Connection's last_synthesis_at populated
assert(connections[connA.id].last_synthesis_at, 'connection.last_synthesis_at populated');

// ── 12. Security gates ──────────────────────────────────────────────────

section('Security gates');

{
  const disabled = { ...connA, enabled: false };
  const r = await runLocalSynthesis(disabled, { llmFn: noModel, patchFn });
  assert(!r.ok, 'disabled connection refused');
  assert(/disabled/i.test(r.error || ''), 'error mentions disabled');
}
{
  const r = await runLocalSynthesis(null, { llmFn: noModel, patchFn });
  assert(!r.ok, 'null connection refused');
}
{
  const noDomain = { ...connA, shared_domain: '' };
  const r = await runLocalSynthesis(noDomain, { llmFn: noModel, patchFn });
  assert(!r.ok, 'missing shared_domain refused');
}

// Cleanup
console.log('\nCleaning up...');
rmSync(workspaceRoot, { recursive: true, force: true });
console.log(`Removed ${workspaceRoot}`);

// Summary
console.log('\n══════════════════════════════════════');
console.log(`  Total: ${passed + failed}   Passed: ${passed}   Failed: ${failed}`);
console.log('══════════════════════════════════════');
if (failed > 0) {
  console.log('\nFAILURES:');
  for (const { label, err } of failures) {
    console.log(`  ✗ ${label}`);
    if (err) console.log(`    └─ ${err.message || err}`);
  }
  process.exit(1);
}
console.log('\nAll Phase 2E synthesis tests green. Phase 2 complete. Ready for v2.7.0 release.');
process.exit(0);
