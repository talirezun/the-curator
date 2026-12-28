#!/usr/bin/env node
/**
 * The cloud index (v4.21.0, Phone & web, WP1): src/brain/cloud-index.js builds it,
 * src/brain/cloud-index-read.js reads it. Offline, synthetic data only.
 *
 * Sections:
 *   1. parity: every answer read from the index equals the local MCP tool's answer
 *      byte for byte (JSON with key order): search_wiki over ~60 queries (words,
 *      prefixes, versions, amounts, dotted names, exact names, a word that names an
 *      Object property, nothing, no match), search_cross_domain, get_node /
 *      get_backlinks / get_summary for every page and for normalised and unknown
 *      slugs, get_index for every view × type × page and out of range, get_tags,
 *      get_graph_overview, list_projects, get_project_context at include "index"
 *      and get_working_state for every scope;
 *   2. determinism: two builds are byte-identical, also with the clock moved 5 h;
 *   3. incremental: an unchanged domain is reused and the result equals a fresh
 *      build; a changed page rebuilds only its domain;
 *   4. unticked domains, Shared Brain copies (shared-*, readonly: true) and
 *      credential-shaped files never enter, by name or by content; the gate
 *      refuses credential paths an adapter would hand it;
 *   5. sizes: get_index replies ≤ 60 KB, chunks and shards near their targets,
 *      a typical search opens few files.
 */
import { mkdtemp, mkdir, writeFile, rm, realpath } from 'fs/promises';
import os from 'os';
import path from 'path';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

let passed = 0, failed = 0;
function ok(cond, label, detail) {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`); }
}
const section = (t) => console.log(`\n${t}`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const firstDiff = (a, b) => {
  const x = JSON.stringify(a) ?? 'undefined', y = JSON.stringify(b) ?? 'undefined';
  let i = 0; while (i < x.length && x[i] === y[i]) i++;
  return `local …${x.slice(Math.max(0, i - 40), i + 60)}… / index …${y.slice(Math.max(0, i - 40), i + 60)}…`;
};

// The real path: on a Mac /tmp is a link to /private/tmp, and the app answers with the real one.
const TMP = removeOnExit(await realpath(await mkdtemp(path.join(os.tmpdir(), 'curator-cloud-index-'))));
delete process.env.CURATOR_TEST_DOMAINS_DIR;
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'user-data');
process.env.CURATOR_NO_OPEN = '1';
await mkdir(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });

const config = await import('../src/brain/config.js');
const ws = await import('../src/brain/working-state.js');
const { buildCloudIndex, cloudReadable, normaliseSnapshot, cloudStorage } = await import('../src/brain/cloud-index.js');
const { createCloudIndexReader } = await import('../src/brain/cloud-index-read.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');
const { invalidateGraph, buildGraph } = await import('../mcp/graph.js');
const { searchWikiHandler } = await import('../mcp/tools/search.js');
const { searchCrossHandler } = await import('../mcp/tools/cross.js');
const { getNodeHandler } = await import('../mcp/tools/nodes.js');
const { getBacklinksHandler } = await import('../mcp/tools/backlinks.js');
const { getSummaryHandler } = await import('../mcp/tools/summary.js');
const { getIndexHandler } = await import('../mcp/tools/index-tool.js');
const { getTagsHandler } = await import('../mcp/tools/tags.js');
const { getGraphOverviewHandler } = await import('../mcp/tools/overview.js');
const { listDomainsHandler } = await import('../mcp/tools/domains.js');
const wsTools = await import('../mcp/tools/working-state.js');

// ── fixtures ───────────────────────────────────────────────────────────────

const page = (type, tags, body, extra = '') => `---\ntype: ${type}\ntags: [${tags.join(', ')}]\n${extra}---\n${body}`;

async function domain(root, name, pages, { schema = '# Test schema\n', index = null } = {}) {
  const d = path.join(root, name);
  for (const f of ['entities', 'concepts', 'summaries']) await mkdir(path.join(d, 'wiki', f), { recursive: true });
  await writeFile(path.join(d, 'CLAUDE.md'), schema);
  await writeFile(path.join(d, 'wiki', 'log.md'), '# Log\n');
  const rows = [];
  for (const [p, text] of pages) {
    await mkdir(path.dirname(path.join(d, 'wiki', p)), { recursive: true });
    await writeFile(path.join(d, 'wiki', p), text);
    const slug = path.basename(p, '.md');
    rows.push(`| [[${p.startsWith('summaries/') ? `summaries/${slug}` : slug}]] | ${p.split('/')[0]} | about ${slug} |`);
  }
  await writeFile(path.join(d, 'wiki', 'index.md'), index ?? `# Index\n\nLast updated: 2026-12-01\n\n## Pages\n\n| Page | Type | Description |\n|---|---|---|\n${rows.join('\n')}\n`);
}

// A deterministic word generator (no Math.random: the same fixture every run).
let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const SYL = ['ka', 'lo', 'mi', 'ne', 'ru', 'sa', 'ti', 'vo', 'ze', 'pra', 'sto', 'gle', 'dun', 'mor', 'bel'];
const VOCAB = Array.from({ length: 400 }, (_, i) => SYL[i % 15] + SYL[(i * 7 + 3) % 15] + (i % 3 === 0 ? SYL[(i * 11) % 15] : ''));
const pick = () => VOCAB[Math.floor(Math.pow(rnd(), 2.2) * VOCAB.length)];
const sentence = (n) => Array.from({ length: n }, pick).join(' ');

const ALPHA = [
  ['entities/encryption.md', page('entity', ['security', 'crypto-basics'], '# Encryption\n\nEncryption protects data. We encrypt at rest and authenticate users.\nSee [[authentication]] and [[the-thing]].\n')],
  ['concepts/authentication.md', page('concept', ['security'], '# Authentication\n\nAuthentication checks who you are. Auth tokens expire. Pagination of logs.\n\n## Related\n- [[encryption]]\n')],
  ['entities/gpt-5.6-sol.md', page('entity', ['models'], '# GPT-5.6 Sol\n\ngpt-5.6 is a model. Version 0.4.11 shipped. claude.ai and node.js are dotted names.\n')],
  ['entities/pricing.md', page('entity', ['money'], '# Pricing\n\nThe plan costs $5,000 a year, 22% more; 3,000 seats at 50/50 split. Paginate results.\n[[gpt-5.6-sol]]\n')],
  ['concepts/smart-contracts.md', page('concept', ['chain'], '# Smart contracts\n\nA smart contract runs on a chain. The constructor sets state. AI aims high.\n[[encryption]] [[missing-page]]\n')],
  ['entities/the-thing.md', page('entity', [], '# The Thing\n\nA thing with a constructor and a toString method. Über naïve café.\n')],
  ['summaries/the-thing.md', page('summary', ['source'], '# Summary of the thing\n\nKey takeaways about [[the-thing]] and [[encryption]].\n', 'source: thing.pdf\ncreated: 2026-11-01\n')],
  ['summaries/quarterly-report.md', page('summary', ['source', 'money'], '# Quarterly report\n\nRevenue $12.5k, margin 3.5%, v1.0 release. [[pricing]] [[smart-contracts]]\n', 'source: q3.pdf\ncreated: 2026-10-02\ndate: 2026-10-02\n')],
  ['summaries/no-frontmatter.md', '# No frontmatter\n\nJust text about encryption.\n'],
  ['entities/Upper-Case.md', page('entity', ['misc'], '# Upper Case\n\nA slug with capitals. constructor again.\n')],
  ['entities/sub/nested-page.md', page('entity', [], '# Nested\n\nA nested page about authentication.\n')],
  ['entities/contract-law-hub.md', page('entity', ['smart'], '# Contract law hub\n\n' + 'smart contract smart contracts smarts '.repeat(20) + '\n')],
  ['concepts/agents.md', page('concept', ['ai'], '# Agents\n\nAgents and subagents. agent harness.\n')],
];
for (let i = 0; i < 60; i++) {
  ALPHA.push([`entities/gen-${String(i).padStart(3, '0')}.md`, page('entity', [pick(), pick()], `# Gen ${i}\n\n${sentence(40)}\n\n## Related\n- [[gen-${String((i * 7) % 60).padStart(3, '0')}]]\n- [[encryption]]\n`)]);
}
const BETA = [];
for (let i = 0; i < 260; i++) {
  const folder = ['entities', 'concepts', 'summaries'][i % 3];
  BETA.push([`${folder}/b-${pick()}-${i}.md`, page(folder.replace(/ies$/, 'y').replace(/s$/, ''), [pick()], `# ${pick()} ${i}\n\n${sentence(80 + (i % 50))}\nencryption ${i % 4 === 0 ? 'gpt-5.6' : ''} [[b-x-${(i * 3) % 260}]]\n`)]);
}
// A long index (paged by get_index) for beta.
const betaRows = BETA.map(([p]) => `| [[${path.basename(p, '.md')}]] | ${p.split('/')[0]} | ${sentence(70)} |`);
const BETA_INDEX = `# Index\n\nLast updated: 2026-12-01\n\n## Entities\n\n| Page | Type | Description |\n|---|---|---|\n${betaRows.join('\n')}\n`;

async function projects(root, domainName) {
  config.__setDomainsDirOverride(root);
  await ws.createProject(domainName, 'web-app');
  await ws.saveWorkingState(domainName, { project: 'web-app', scope: 'claude-code', harness: 'claude-code', headline: 'Built the login', nextSteps: ['Write tests'] });
  await ws.saveWorkingState(domainName, { project: 'web-app', scope: 'codex', harness: 'codex', headline: 'Reviewed the login', nextSteps: ['Fix nits'] });
  await ws.saveFoundation(domainName, 'web-app', { slug: 'decisions.md', title: 'Decisions', text: '# Decisions\n\nUse plain words.\n', role: 'decisions', commissionedByOwner: true });
  await ws.saveWorkingState(domainName, { project: domainName, scope: 'main', harness: 'claude-code', headline: `Domain project of ${domainName}`, nextSteps: ['More'] });
}

// P: every domain ticked (parity against the local tools, which see every domain).
const P = path.join(TMP, 'parity');
await domain(P, 'alpha', ALPHA);
await domain(P, 'beta', BETA, { index: BETA_INDEX });
await projects(P, 'alpha');

// X: the exclusions.
const X = path.join(TMP, 'exclusions');
await domain(X, 'alpha', ALPHA);
await domain(X, 'gamma', [['entities/unticked.md', page('entity', ['untickedmarker'], '# Unticked\n\nUNTICKEDMARKER text.\n')]]);
await domain(X, 'shared-team', [['entities/mirror.md', page('entity', [], '# Mirror\n\nMIRRORMARKER text.\n')]], { schema: '---\nreadonly: true\n---\n# Mirror\n' });
await domain(X, 'ro-copy', [['entities/ro.md', page('entity', [], '# RO\n\nREADONLYMARKER text.\n')]], { schema: '---\nreadonly: true\n---\n# RO\n' });
await domain(X, 'shared-open', [['entities/so.md', page('entity', [], '# SO\n\nSHAREDNAMEMARKER text.\n')]]);
await projects(X, 'alpha');
await ws.saveWorkingState('gamma', { project: 'gamma', scope: 'main', harness: 'codex', headline: 'UNTICKEDMARKER project', nextSteps: ['x'] });
const CRED = 'CREDMARKER-sk-test-000000';
const plant = async (rel, text) => { await mkdir(path.dirname(path.join(X, rel)), { recursive: true }); await writeFile(path.join(X, rel), text); };
for (const rel of [
  'alpha/.env', 'alpha/secrets.json', 'alpha/wiki/.env', 'alpha/wiki/secrets.json', 'alpha/wiki/entities/credentials.json',
  'alpha/wiki/entities/id_rsa', 'alpha/wiki/.ssh/key.md', 'alpha/wiki/entities/.env.md', 'alpha/wiki/.obsidian/plugins/ai/data.json',
  'alpha/raw/key.pem', 'alpha/raw/notes.md', 'alpha/conversations/c.json', 'alpha/state/web-app/foundations/credentials.json',
  'alpha/state/web-app/foundations/.env', 'alpha/state/web-app/token.json', '.env', '.curator-config.json',
]) await plant(rel, `${CRED} {"apiKey":"${CRED}"}\n`);

const asOf = '2026-12-20T12:00:00.000Z';
async function build(root, domains, extra = {}) {
  config.__setDomainsDirOverride(root);
  invalidateGraph();
  ws.__resetProjectNamesMemo?.();
  return buildCloudIndex({ domains, asOf, ...extra });
}
const readerOf = (files) => createCloudIndexReader(async (p) => (files.has(p) ? files.get(p) : null));

// ── 1. parity ─────────────────────────────────────────────────────────────

section('1. parity with the local MCP tools');
const t0 = Date.now();
const built = await build(P, ['alpha', 'beta']);
const buildMs = Date.now() - t0;
ok(built.leftOut.length === 0 && built.problems.length === 0, 'the parity build leaves nothing out and has no problems', JSON.stringify([built.leftOut, built.problems]));
const local = createStorageAdapter({ domainsPath: P });
const R = readerOf(built.files);

const ld = await listDomainsHandler({}, local);
const rd = await R.listDomains();
ok(same({ count: ld.count, domains: ld.domains }, rd), 'list_domains: the same domains and count (no domains_path)', firstDiff(ld, rd));

const QUERIES = [
  'encryption', 'encrypt', 'auth', 'authentication', 'paginate', 'pagination', 'gpt-5.6', '0.4.11', 'v0.4.11', 'gpt-5.6 sol',
  'claude.ai', 'node.js', '$5,000', '5,000', '22%', '3,000', '50/50', '$12.5k', '3.5%', 'v1.0', 'smart contract', 'smart contracts',
  'the thing', 'The Thing', 'thing', 'constructor', 'tostring', 'valueof', '__proto__', 'hasownproperty', 'ai', 'agent', 'agents',
  'subagent', 'chain', 'über', 'cafe', 'café', 'naïve', 'security', 'crypto', 'money', 'source', 'Upper Case', 'upper',
  'nested', 'zzzznothing', '!!!', 'gpt-9.9', '$99,999', 'encryption authentication pricing', 'Encryption, authentication!',
  ...VOCAB.slice(0, 12), VOCAB[3].slice(0, 4), VOCAB[200], `${VOCAB[1]} ${VOCAB[5]} ${VOCAB[9]}`, 'gen 12', 'b',
];
// v4.22.0: `exact_lines` and `on_no_page` (every page read for the query's own detail) are the computer's
// only: a free Worker has 10 ms. They are the named difference; every other key is compared, the excerpts included.
let searchBad = 0, crossBad = 0, firstBad = '', exactSeen = 0;
const touchedCounts = [];
for (const d of ['alpha', 'beta']) {
  for (const q of QUERIES) {
    for (const max of [10, 3, 1000]) {
      invalidateGraph();
      const { exact_lines: exact, more_exact_lines: more, on_no_page: absent, ...a } = await searchWikiHandler({ query: q, domain: d, max_results: max }, local);
      if (exact || absent || more) exactSeen++;
      const r1 = readerOf(built.files);
      const b = await r1.searchWiki({ query: q, domain: d, max_results: max });
      if (max === 10) touchedCounts.push(r1.touched.size);
      if (!same(a, b)) { searchBad++; firstBad ||= `${d} "${q}" ${max}: ${firstDiff(a, b)}`; }
    }
  }
}
ok(exactSeen > 0, 'CONTROL: some of these queries do bring exact lines on the computer', exactSeen);
ok(searchBad === 0, `search_wiki equals the local tool on ${QUERIES.length * 6} calls`, `${searchBad} differ; first ${firstBad}`);
for (const q of QUERIES) {
  for (const max of [5, 2]) {
    invalidateGraph();
    const a = await searchCrossHandler({ query: q, max_results_per_domain: max }, local);
    const b = await readerOf(built.files).searchCross({ query: q, max_results_per_domain: max });
    if (!same(a, b)) { crossBad++; firstBad ||= `cross "${q}": ${firstDiff(a, b)}`; }
  }
}
ok(crossBad === 0, `search_cross_domain equals the local tool on ${QUERIES.length * 2} calls`, `${crossBad} differ; first ${firstBad}`);
const blank = await R.searchWiki({ query: '   ', domain: 'alpha' });
ok(blank === await searchWikiHandler({ query: '   ', domain: 'alpha' }, local), 'an empty query answers as the local tool does');

let nodeBad = 0, nodesChecked = 0; firstBad = '';
for (const d of ['alpha', 'beta']) {
  invalidateGraph();
  const graph = await buildGraph(d, local);
  const asked = [...graph.nodes.keys(), 'The_Thing', 'the thing', 'a-the-thing', 'missing-page', 'Encryption', 'bad slug!', '../x', 'upper-case'];
  for (const slug of asked) {
    for (const [name, fl, fr] of [
      ['get_node', getNodeHandler, 'getNode'], ['get_backlinks', getBacklinksHandler, 'getBacklinks'], ['get_summary', getSummaryHandler, 'getSummary'],
    ]) {
      const a = await fl({ slug, domain: d }, local);
      const b = await R[fr]({ slug, domain: d });
      nodesChecked++;
      if (!same(a, b)) { nodeBad++; firstBad ||= `${name} ${d}/${slug}: ${firstDiff(a, b)}`; }
    }
  }
}
ok(nodeBad === 0, `get_node, get_backlinks, get_summary equal the local tools (${nodesChecked} calls)`, `${nodeBad} differ; first ${firstBad}`);

let idxBad = 0, idxChecked = 0, maxIndexReply = 0; firstBad = '';
for (const d of ['alpha', 'beta']) {
  for (const view of ['index', 'pages']) {
    for (const type of [undefined, 'entity', 'concept', 'summary']) {
      const args = { domain: d, view, ...(type ? { type } : {}) };
      const pages = [undefined, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 30];
      for (const pg of pages) {
        invalidateGraph();
        const a = await getIndexHandler(pg === undefined ? args : { ...args, page: pg }, local);
        const b = await R.getIndex(pg === undefined ? args : { ...args, page: pg });
        idxChecked++;
        if (!same(a, b)) { idxBad++; firstBad ||= `${d} ${view} ${type} ${pg}: ${firstDiff(a, b)}`; }
        if (a && a.ok) maxIndexReply = Math.max(maxIndexReply, Buffer.byteLength(JSON.stringify(a, null, 2)));
      }
    }
  }
}
const betaPaged = built.manifest.domains.find((x) => x.slug === 'beta').index['index-all'].of;
ok(idxBad === 0, `get_index equals the local tool for every view, type and page (${idxChecked} calls)`, `${idxBad} differ; first ${firstBad}`);
ok(betaPaged > 1, `the fixture's index is paged (${betaPaged} pages), so paging is compared`);
const viaRaw = await R.getIndex({ domain: 'alpha' });
ok(typeof viaRaw === 'string' && viaRaw.startsWith('# Index'), 'a small index without type or page is the plain markdown, as locally');

for (const d of ['alpha', 'beta']) {
  invalidateGraph();
  const a = await getTagsHandler({ domain: d }, local);
  const b = await R.getTags({ domain: d });
  ok(same(a, b), `get_tags (defaults) equals the local tool in ${d}`, firstDiff(a, b));
  const c = await getGraphOverviewHandler({ domain: d }, local);
  const e = await R.getGraphOverview({ domain: d });
  ok(same(c, e), `get_graph_overview (defaults) equals the local tool in ${d}`, firstDiff(c, e));
}

config.__setDomainsDirOverride(P);
const asOfMs = Date.parse(asOf);
{
  const a = normaliseSnapshot(await wsTools.listProjectsHandler({}, null), asOfMs);
  const b = await R.listProjects({});
  ok(same(a, b), 'list_projects (every domain) equals the local tool', firstDiff(a, b));
  const c = normaliseSnapshot(await wsTools.listProjectsHandler({ domain: 'alpha' }, local), asOfMs);
  ok(same(c, await R.listProjects({ domain: 'alpha' })), 'list_projects (one domain) equals the local tool');
  ok(b.projects.length === 2, 'both projects are listed', String(b.projects.length));
}
let ctxBad = 0, ctxChecked = 0; firstBad = '';
for (const pr of built.manifest.projects) {
  for (const scope of [undefined, 'latest', ...pr.scopes]) {
    const args = { project: pr.project, domain: pr.domain, ...(scope ? { scope } : {}) };
    const a = normaliseSnapshot(await wsTools.getProjectContextHandler({ ...args, include: 'index' }, null), asOfMs);
    const b = await R.getProjectContext(args);
    const c = normaliseSnapshot(await wsTools.getWorkingStateHandler(args, null), asOfMs);
    const e = await R.getWorkingState(args);
    ctxChecked += 2;
    if (!same(a, b)) { ctxBad++; firstBad ||= `context ${pr.project} ${scope}: ${firstDiff(a, b)}`; }
    if (!same(c, e)) { ctxBad++; firstBad ||= `state ${pr.project} ${scope}: ${firstDiff(c, e)}`; }
  }
}
ok(ctxBad === 0 && ctxChecked >= 8, `get_project_context (include "index") and get_working_state equal the local tools (${ctxChecked} calls, every scope)`, `${ctxBad} differ; first ${firstBad}`);
const ctx = await R.getProjectContext({ project: 'web-app', domain: 'alpha' });
ok(ctx && typeof ctx.content_is_data === 'string' && Object.keys(ctx).indexOf('content_is_data') < Object.keys(ctx).indexOf('current'),
  'the content_is_data label is kept, before the recorded text');
ok(ctx && ctx.foundations && ctx.foundations.index.length === 1 && ctx.foundations.documents.length === 0, 'the foundations index is there, no document text (include "index")');
ok(JSON.stringify(ctx).includes('"machineIsThisMachine":false'), 'machineIsThisMachine is false on the phone');

// ── 2. determinism ────────────────────────────────────────────────────────

section('2. determinism');
const again = await build(P, ['alpha', 'beta']);
const filesEqual = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
ok(filesEqual(built.files, again.files), `two builds are byte-identical (${built.files.size} files)`);
const realNow = Date.now;
Date.now = () => realNow() + 5 * 3600 * 1000;
let shifted;
try { shifted = await build(P, ['alpha', 'beta']); } finally { Date.now = realNow; }
const diffs = [...built.files].filter(([k, v]) => shifted.files.get(k) !== v).map(([k]) => k);
ok(diffs.length === 0, 'the clock moved 5 h changes no byte', diffs.slice(0, 3).join(', '));
ok([...built.files.keys()].every((k, i, a) => i === 0 || a[i - 1] < k), 'files come in sorted order');
ok(!JSON.stringify(built.manifest).includes(process.env.CURATOR_TEST_USER_DATA_DIR) && ![...built.files.values()].some((v) => v.includes(TMP)),
  'no path of this computer is in any file');

// ── 3. incremental ────────────────────────────────────────────────────────

section('3. incremental rebuild');
const inc = await build(P, ['alpha', 'beta'], { previous: built });
ok(same(inc.reused, ['alpha', 'beta']) && filesEqual(inc.files, built.files), 'nothing changed: both domains reused, the same bytes');
await writeFile(path.join(P, 'beta', 'wiki', 'entities', 'b-new-page.md'), page('entity', ['fresh'], '# New page\n\nfreshword encryption\n'));
const inc2 = await build(P, ['alpha', 'beta'], { previous: built });
const fresh = await build(P, ['alpha', 'beta']);
ok(same(inc2.reused, ['alpha']), 'one page added in beta: alpha reused, beta rebuilt', JSON.stringify(inc2.reused));
// Format 2 keeps page IDs from the previous build, so the bytes differ from a
// fresh build; every answer must not (the fresh build is section 1's oracle).
let incBad = 0, incFirst = '';
for (const d of ['alpha', 'beta']) {
  for (const q of [...QUERIES, 'new page', 'fresh']) {
    const a = await readerOf(fresh.files).searchWiki({ query: q, domain: d, max_results: 1000 });
    const b = await readerOf(inc2.files).searchWiki({ query: q, domain: d, max_results: 1000 });
    if (!same(a, b)) { incBad++; incFirst ||= `${d} "${q}": ${firstDiff(a, b)}`; }
  }
}
for (const q of QUERIES.slice(0, 20)) {
  const a = await readerOf(fresh.files).searchCross({ query: q });
  const b = await readerOf(inc2.files).searchCross({ query: q });
  if (!same(a, b)) { incBad++; incFirst ||= `cross "${q}": ${firstDiff(a, b)}`; }
}
for (const slug of JSON.parse(fresh.files.get('d/beta/slugs.json')).ids) {
  const a = await readerOf(fresh.files).getNode({ slug, domain: 'beta' });
  const b = await readerOf(inc2.files).getNode({ slug, domain: 'beta' });
  if (!same(a, b)) { incBad++; incFirst ||= `get_node ${slug}`; }
}
ok(incBad === 0, 'the incremental result answers every search and get_node as a fresh build does', `${incBad} differ; first ${incFirst}`);
const idsBefore = JSON.parse(built.files.get('d/beta/slugs.json')).ids;
const idsAfter = JSON.parse(inc2.files.get('d/beta/slugs.json')).ids;
ok(idsBefore.every((s, i) => idsAfter[i] === s) && idsAfter.length === idsBefore.length + 1 && idsAfter[idsBefore.length] === 'b-new-page',
  'a page added keeps every other page\'s ID and takes the next one');
const domOf = (b, d) => b.manifest.domains.find((x) => x.slug === d);
ok(domOf(inc2, 'beta').shards === domOf(built, 'beta').shards && domOf(inc2, 'beta').chunks === domOf(built, 'beta').chunks,
  'a page added keeps the shard and chunk counts (no page moves to another chunk)');
const { stableCount, assignIds } = await import('../src/brain/cloud-index.js');
ok(stableCount(5, null, 4096) === 8 && stableCount(9, 8, 4096) === 8 && stableCount(16, 8, 4096) === 8 && stableCount(17, 8, 4096) === 32
  && stableCount(2.1, 8, 4096) === 8 && stableCount(0.5, 8, 4096) === 1 && stableCount(9000, null, 4096) === 4096,
  'counts are powers of two, kept until the size passes twice or a quarter of what they were made for');
const gone = assignIds(['a', 'c', 'd'], ['a', 'b', 'c']);
ok(JSON.stringify(gone) === JSON.stringify({ ids: ['a', 'd', 'c'], order: [0, 2, 1], renumbered: false }), 'a removed page frees its ID for the next new page', JSON.stringify(gone));
const many = assignIds(['p39'], Array.from({ length: 40 }, (_, i) => `p${i}`));
ok(many.renumbered === true && JSON.stringify(many.ids) === '["p39"]', 'more than a quarter of the IDs free: numbered afresh');
{
  const { tokens, words } = await import('../mcp/search-score.js');
  const { termShard, nameShard, nameKey } = await import('../src/brain/cloud-index-read.js');
  const nb = domOf(inc2, 'beta').shards;
  const own = new Set([...tokens('b-new-page\n# New page\n\nfreshword encryption\n'), ...tokens('fresh')].map((w) => `d/beta/t/${String(termShard(w, nb)).padStart(4, '0')}.json`));
  for (const k of [nameKey(words('b-new-page')), nameKey(words('New page'))]) own.add(`d/beta/t/${String(nameShard(k, nb)).padStart(4, '0')}.json`);
  const changed = [...inc2.files.keys()].filter((k) => k.startsWith('d/beta/t/') && inc2.files.get(k) !== built.files.get(k));
  ok(changed.every((k) => own.has(k)), `a page added rewrites only the shards of its own words (${changed.length} of ${nb})`, changed.filter((k) => !own.has(k)).join(', '));
}
const r2 = readerOf(inc2.files);
ok((await r2.searchWiki({ query: 'freshword', domain: 'beta' })).total_matches === 1, 'the new page is searchable');
await rm(path.join(P, 'beta', 'wiki', 'entities', 'b-new-page.md'));
const editPath = path.join(P, 'alpha', 'wiki', 'entities', 'encryption.md');
const { readFile: rf } = await import('fs/promises');
const before = await rf(editPath, 'utf8');
await writeFile(editPath, before.replace('protects data', 'protects editedword data'));
const inc3 = await build(P, ['alpha', 'beta'], { previous: fresh });
ok(same(inc3.reused, []) && (await readerOf(inc3.files).searchWiki({ query: 'editedword', domain: 'alpha' })).total_matches === 1,
  'one page edited in alpha (same file count): alpha rebuilt, the edit searchable', JSON.stringify(inc3.reused));
await writeFile(editPath, before);

// ── 4. what never enters ──────────────────────────────────────────────────

section('4. unticked domains, Shared Brain copies, credential files');
const ex = await build(X, ['alpha', 'shared-team', 'ro-copy', 'shared-open', '../etc', 'nope']);
const allText = [...ex.files].map(([k, v]) => k + '\n' + v).join('\n');
ok(!allText.includes('UNTICKEDMARKER') && !/gamma/.test(allText), 'an unticked domain is absent: no page, no project, no name');
ok(!allText.includes('MIRRORMARKER') && !allText.includes('READONLYMARKER') && !allText.includes('SHAREDNAMEMARKER'), 'Shared Brain copies are absent (shared-* and readonly: true)');
ok(!/shared-team|ro-copy|shared-open/.test(allText), 'their names are absent too');
ok(same(ex.leftOut.map((x) => [x.domain, x.reason]), [['../etc', 'not-a-domain'], ['nope', 'not-a-domain'], ['ro-copy', 'shared-brain-copy'], ['shared-open', 'shared-brain-copy'], ['shared-team', 'shared-brain-copy']]),
  'each left-out domain is reported with its reason', JSON.stringify(ex.leftOut));
ok(same(ex.manifest.list_domains.domains, ['alpha']), 'list_domains names only the ticked domain');
ok(!allText.includes('CREDMARKER') && !allText.includes('apiKey'), 'no credential-shaped file enters, by content');
ok(!/credentials\.json|id_rsa|\.env|token\.json|data\.json|key\.pem/.test(allText), 'nor by name');
const exR = readerOf(ex.files);
ok(typeof (await exR.searchWiki({ query: 'x', domain: 'gamma' })) === 'string', 'a search in an unticked domain is refused');
ok((await exR.listProjects({})).projects.every((p) => p.domain === 'alpha'), 'list_projects lists only the ticked domain\'s projects');
for (const rel of ['alpha/wiki/secrets.json', 'alpha/wiki/.env', 'alpha/wiki/.ssh/key.md', 'alpha/wiki/entities/.env.md', 'alpha/wiki/entities/credentials.json',
  'alpha/wiki/.obsidian/plugins/ai/data.json', 'alpha/raw/notes.md', 'alpha/state/project.md', 'alpha/wiki/../raw/x.md', 'alpha/wiki/entities/id_rsa']) {
  ok(!cloudReadable(rel), `the gate refuses ${rel}`);
}
// Backup's credential rule is the oracle: no path it holds back may pass the gate.
const { isCredentialPath } = await import('../src/brain/sync-safety.js');
const NAMES = ['.env', '.env.md', '.env.local', '.envrc', 'k.pem', 'k.key', 'id_rsa', 'id_ed25519', '.netrc', '.npmrc', '.git-credentials',
  '.curator-config.json', '.sync-config.json', 'credentials', 'credentials.json', 'secrets.yml', 'service-account-x.json', 'client_secret_1.json',
  'token.json', 'auth.json', 'config.json', 'config', 'x.md', 'credentials.md', '.curator-config.json.unreadable-abc'];
const DIRS = ['', '.ssh/', '.gnupg/', '.knowledge-git/', '.aws/', '.docker/', '.kube/', 'entities/', 'entities/.ssh/', 'notes/.aws/'];
let held = 0, leaked = [];
for (const dir of DIRS) for (const name of NAMES) for (const top of ['alpha/wiki/', 'alpha/']) {
  const rel = top + dir + name;
  if (!isCredentialPath(rel)) continue;
  held++;
  if (cloudReadable(rel)) leaked.push(rel);
}
ok(held > 100 && leaked.length === 0, `no path Backup holds back as a credential passes the gate (${held} paths)`, leaked.slice(0, 3).join(', '));
ok(cloudReadable('alpha/wiki/entities/credentials-management.md') && cloudReadable('alpha/wiki/summaries/api-key-rotation.md'), 'a page about credentials is a page like any other');
// An adapter that hands over more than it should: the gate still holds.
const leaky = {
  getBase: () => X, baseExists: async () => true,
  readFile: async (rel) => `${CRED} ${rel}`,
  listWikiFiles: async () => [
    { path: 'entities/ok.md', content: '# OK\n' }, { path: 'secrets.json', content: CRED }, { path: '.ssh/id.md', content: CRED },
    { path: 'entities/.env.md', content: CRED }, { path: 'client_secret_1.json', content: CRED },
  ],
};
const gated = cloudStorage(leaky, ['alpha']);
const listed = await gated.listWikiFiles('alpha');
ok(same(listed.map((f) => f.path), ['entities/ok.md']), 'the gate drops credential-shaped and dotted paths an adapter lists', JSON.stringify(listed.map((f) => f.path)));
ok(await gated.readFile('alpha/wiki/secrets.json') === null && await gated.readFile('gamma/wiki/entities/x.md') === null, 'and refuses to read them, or another domain');

// Row 51 (folder path with user name) & Row 52 (unticked brain names in knowledgeDomains).
{
  const E = path.join(TMP, 'privacy-51-52');
  await domain(E, 'work', [['entities/note.md', page('entity', ['work'], '# Note\n\nWork body.\n')]]);
  await domain(E, 'private-health', [['entities/health.md', page('entity', ['health'], '# Health\n\nPrivate.\n')]]);
  config.__setDomainsDirOverride(E);
  await ws.createProject('work', 'app');
  await ws.saveWorkingState('work', { project: 'app', scope: 'claude-code', harness: 'claude-code', headline: 'Work headline', nextSteps: ['Continue'] });
  const kd = await ws.setKnowledgeDomains('work', 'app', ['work', 'private-health']);
  ok(kd.ok, 'setup: project links work and unticked private-health', JSON.stringify(kd));
  const secretDir = path.join(TMP, 'parent-secret-dir', 'SECRETFOLDER-x');
  await mkdir(path.join(secretDir, 'docs'), { recursive: true });
  await writeFile(path.join(secretDir, 'docs', 'architecture.md'), '# Arch\n\nBody.\n');
  const rf = await ws.refreshFoundationsFromRepo('work', 'app', secretDir, { files: [{ path: 'docs/architecture.md' }] });
  ok(rf.ok && rf.added.length === 1, 'setup: project mirrors a folder under parent-secret-dir/SECRETFOLDER-x', JSON.stringify(rf));

  const builtE = await build(E, ['work']);
  const allE = [...builtE.files].map(([k, v]) => `${k}\n${v}`).join('\n');
  ok(!allE.includes('parent-secret-dir'), 'Row 51: the mirrored folder\'s parent path is in no phone file');
  const ctxE = JSON.parse(builtE.files.get('p/work/app/context-latest.json'))[0];
  const stE = JSON.parse(builtE.files.get('p/work/app/state-latest.json'));
  ok(ctxE.foundations.repo.root === null && (!stE.foundations?.repo || stE.foundations.repo.root === null),
    'Row 51: foundations.repo.root is null in phone context and state');
  const nonLabelSecret = [...builtE.files].filter(([, v]) => v.includes('SECRETFOLDER-x') && v.includes(`/${'SECRETFOLDER-x'}`));
  ok(nonLabelSecret.length === 0, 'Row 51: SECRETFOLDER-x appears in no file as a path (only as a base-name label if at all)');
  const localCtxE = await wsTools.getProjectContextHandler({ domain: 'work', project: 'app', include: 'index' }, null);
  ok(localCtxE.foundations?.repo?.root === secretDir, 'Row 51 control: local reply still has foundations.repo.root', localCtxE.foundations?.repo?.root);

  ok(!allE.includes('private-health'), 'Row 52: unticked brain name "private-health" is in no phone file (context, state, manifest, list)');
  ok(same(ctxE.knowledgeDomains, ['work']) && same(stE.knowledgeDomains, ['work']) && ctxE.report.includes("'work'") && !ctxE.report.includes('private-health'),
    'Row 52: ticked brain "work" stays in knowledgeDomains and report');
  const localStE = await wsTools.getWorkingStateHandler({ domain: 'work', project: 'app', scope: 'latest' }, null);
  ok(same(localCtxE.knowledgeDomains, ['work', 'private-health']) && same(localStE.knowledgeDomains, ['work', 'private-health']),
    'Row 52 control: local context and state replies still list both brains');
}

// ── 5. sizes ──────────────────────────────────────────────────────────────

section('5. sizes and files touched');
const sizes = [...built.files].map(([k, v]) => [k, Buffer.byteLength(v)]);
const total = sizes.reduce((a, [, n]) => a + n, 0);
const biggest = sizes.reduce((a, b) => (b[1] > a[1] ? b : a));
ok(maxIndexReply <= 60 * 1024, `every get_index reply ≤ 60 KB (largest ${maxIndexReply} B)`);
const chunkMax = Math.max(...sizes.filter(([k]) => k.includes('/c/')).map(([, n]) => n));
const shardMax = Math.max(...sizes.filter(([k]) => k.includes('/t/')).map(([, n]) => n));
const recordMax = Math.max(...[...built.files].filter(([k]) => k.includes('/c/')).flatMap(([, v]) => Object.entries(JSON.parse(v)).map(([k, r]) => Buffer.byteLength(JSON.stringify({ [k]: r })))));
ok(chunkMax <= Math.max(4 * 4 * 1024, 2 * recordMax), `body chunks stay near their 4 KB target (largest ${chunkMax} B, largest page record ${recordMax} B)`);
ok(shardMax <= 3 * 24 * 1024, `term shards stay near their 24 KB target (largest ${shardMax} B)`);
const avgTouched = touchedCounts.reduce((a, b) => a + b, 0) / touchedCounts.length;
ok(Math.max(...touchedCounts) <= 20, `a search opens at most 20 files (mean ${avgTouched.toFixed(1)}, max ${Math.max(...touchedCounts)})`);
const rn = readerOf(built.files);
await rn.getNode({ slug: 'encryption', domain: 'alpha' });
ok(rn.touched.size === 2, 'get_node opens two files (manifest and one chunk)', String(rn.touched.size));
console.log(`  · build ${buildMs} ms, ${built.files.size} files, ${total} B in all, largest ${biggest[0]} ${biggest[1]} B`);

// ── 6. an old published copy is replaced on the next backup with a change ─

section('6. an old published copy is replaced on the next backup with a change');
{
  const { execFileSync } = await import('node:child_process');
  const sync = await import('../src/brain/sync.js');
  const CP = await import('../src/brain/cloud-publish.js');
  const CC = await import('../src/brain/cloud-config.js');
  const J = await import('../src/brain/sync-job.js');

  const pubRoot = path.join(TMP, 'publish-replaces');
  const bare = path.join(pubRoot, 'remote.git');
  const vault = path.join(pubRoot, 'vault');
  const gitDir = path.join(pubRoot, 'gitdir');
  const cfgFile = path.join(pubRoot, 'sync-config.json');
  await mkdir(pubRoot, { recursive: true });
  const git = (args, opts = {}) => execFileSync('git', args, { cwd: pubRoot, stdio: 'pipe', ...opts }).toString();
  git(['init', '--bare', '-q', '-b', 'main', bare]);
  const rgit = (args) => git(['--git-dir', bare, ...args]);

  await domain(vault, 'work', [['entities/note.md', page('entity', ['work'], '# Note\n\nInitial note.\n')]]);
  await domain(vault, 'private-health', [['entities/h.md', page('entity', ['h'], '# H\n\nPrivate.\n')]]);
  config.__setDomainsDirOverride(vault);
  process.env.CURATOR_TEST_DOMAINS_DIR = vault;
  await ws.createProject('work', 'app');
  await ws.saveWorkingState('work', { project: 'app', scope: 'claude-code', harness: 'claude-code', headline: 'Clean headline', nextSteps: ['Go'] });
  await ws.setKnowledgeDomains('work', 'app', ['work', 'private-health']);

  sync.__setSyncTestOverrides({ gitDir, configFile: cfgFile });
  await sync.setup(`file://${bare}`, 't', 'push');
  CP.__setServerProbeForTest(async () => true);
  CC.writeCloudSettings({ on: true, worker: 'curator-abc123', subdomain: 'demo', accountId: 'a'.repeat(32), domains: ['work'] });

  // Plant an old published copy on curator-cloud holding OLDLEAKMARKER.
  const oldW = path.join(pubRoot, 'old-copy');
  await mkdir(path.join(oldW, 'p', 'work', 'app'), { recursive: true });
  await writeFile(path.join(oldW, 'manifest.json'), JSON.stringify({
    format: 3, asOf: '2020-01-01T00:00:00.000Z',
    list_domains: { count: 1, domains: ['work'] }, domains: [],
    projects: [{ domain: 'work', project: 'app', scopes: ['claude-code'] }],
  }));
  await writeFile(path.join(oldW, 'p', 'work', 'app', 'context-latest.json'), JSON.stringify([{ ok: true, report: 'OLDLEAKMARKER private-health' }]));
  const ogit = (args) => git(['--git-dir', path.join(oldW, '.git'), '--work-tree', oldW, ...args]);
  git(['init', '-q', oldW]); ogit(['add', '-A']); ogit(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'old']);
  ogit(['push', '-q', '--force', `file://${bare}`, 'HEAD:refs/heads/curator-cloud']);

  const remoteText = (p) => { try { return rgit(['show', `curator-cloud:${p}`]); } catch { return null; } };
  const serverRead = () => createCloudIndexReader(async (p) => remoteText(p));
  ok(JSON.stringify(await serverRead().getProjectContext({ domain: 'work', project: 'app' })).includes('OLDLEAKMARKER'),
    'control: the old published copy on curator-cloud holds OLDLEAKMARKER');

  // A backup with a change publishes again.
  await writeFile(path.join(vault, 'work', 'wiki', 'entities', 'note.md'), page('entity', ['work'], '# Note\n\nUpdated note.\n'));
  const pushed = await sync.push();
  await J.phoneJobSettled();
  const ph = J.getSyncJob().phone;
  ok(pushed.pushed === true && ph && ph.result && ph.result.ok === true && ph.result.pushed === true,
    'a backup with a change publishes the new phone copy', JSON.stringify(ph && ph.result));

  const tipFiles = rgit(['ls-tree', '-r', '--name-only', 'curator-cloud']).split('\n').filter(Boolean);
  const tipAll = tipFiles.map((p) => `${p}\n${remoteText(p)}`).join('\n');
  ok(!tipAll.includes('OLDLEAKMARKER') && !tipAll.includes('private-health'),
    'OLDLEAKMARKER and unticked brain name are gone from the newest commit of curator-cloud');
  const srvCtx = await serverRead().getProjectContext({ domain: 'work', project: 'app' });
  ok(srvCtx && srvCtx.ok && !JSON.stringify(srvCtx).includes('OLDLEAKMARKER') && same(srvCtx.knowledgeDomains, ['work']),
    'and gone from the server stand-in\'s copy, while work stays');
  const againPub = await CP.publishCloudIndex({ domains: ['work'] });
  ok(againPub.pushed === false && againPub.why === 'unchanged',
    'no new rebuild trigger: with no backup change, nothing is pushed again', JSON.stringify(againPub));
  delete process.env.CURATOR_TEST_DOMAINS_DIR;
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
