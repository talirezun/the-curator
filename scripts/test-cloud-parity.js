#!/usr/bin/env node
/**
 * Parity of the phone and web server with the local MCP (v4.21.0, Phone & web,
 * WP3). The BUILT Worker (cloud/dist/worker.mjs) is signed in to through the
 * real OAuth flow and asked every read tool over MCP, on WP1's fixture (the
 * same pages and queries as scripts/test-cloud-index.js), with the cloud index
 * served by a stand-in GitHub. The first content item of every answer must be
 * byte for byte what the local dispatcher sends for the same call
 * (mcp/tools/index.js: the handler's answer through __enforceSizeLimit):
 *
 *   search_wiki, search_cross_domain (every query), get_node, get_backlinks,
 *   get_summary (every page and the odd slugs), get_connected_nodes (every page,
 *   depth 1 and 2, three directions, small and large caps, no preview), get_index
 *   (every view, type and page), get_tags, get_graph_overview, list_domains
 *   (without domains_path), list_projects, get_project_context (include "index",
 *   without agent_instructions)
 *   and get_working_state (no scope, 'latest', every scope).
 *
 * Also measured and bounded: the CPU time of each warm call (process.cpuUsage,
 * Node's V8, the engine workerd runs) and the GitHub requests per call.
 * Offline, synthetic data only.
 */
import { mkdtemp, mkdir, writeFile } from 'fs/promises';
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
const firstDiff = (x, y) => {
  let i = 0; while (i < x.length && x[i] === y[i]) i++;
  return `local …${x.slice(Math.max(0, i - 40), i + 60)}… / cloud …${y.slice(Math.max(0, i - 40), i + 60)}…`;
};

const TMP = removeOnExit(await mkdtemp(path.join(os.tmpdir(), 'curator-cloud-parity-')));
delete process.env.CURATOR_TEST_DOMAINS_DIR;
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'user-data');
process.env.CURATOR_NO_OPEN = '1';
await mkdir(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });

const config = await import('../src/brain/config.js');
const ws = await import('../src/brain/working-state.js');
const { buildCloudIndex, normaliseSnapshot } = await import('../src/brain/cloud-index.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');
const { invalidateGraph, buildGraph } = await import('../mcp/graph.js');
const { tools: localTools, __enforceSizeLimit } = await import('../mcp/tools/index.js');
const wsTools = await import('../mcp/tools/working-state.js');
const H = await import('./test-helpers/cloud-worker-harness.mjs');
const handler = (name) => localTools.find((t) => t.definition.name === name).handler;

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
  await ws.saveWorkingState(domainName, { project: 'web-app', scope: 'claude-code', harness: 'claude-code', headline: 'Before the login', nextSteps: ['Build the login'] }); // kept as previous.md
  await ws.saveWorkingState(domainName, { project: 'web-app', scope: 'claude-code', harness: 'claude-code', headline: 'Built the login', nextSteps: ['Write tests'] });
  await ws.saveWorkingState(domainName, { project: 'web-app', scope: 'codex', harness: 'codex', headline: 'Reviewed the login', nextSteps: ['Fix nits'] });
  await ws.saveFoundation(domainName, 'web-app', { slug: 'decisions.md', title: 'Decisions', text: '# Decisions\n\nUse plain words.\n', role: 'decisions', commissionedByOwner: true });
  await ws.saveWorkingState(domainName, { project: domainName, scope: 'main', harness: 'claude-code', headline: `Domain project of ${domainName}`, nextSteps: ['More'] });
}


const P = path.join(TMP, 'parity');
await domain(P, 'alpha', ALPHA);
await domain(P, 'beta', BETA, { index: BETA_INDEX });
await projects(P, 'alpha');
config.__setDomainsDirOverride(P);
invalidateGraph();
const asOf = '2026-12-20T12:00:00.000Z';
const asOfMs = Date.parse(asOf);
const built = await buildCloudIndex({ domains: ['alpha', 'beta'], asOf });
const local = createStorageAdapter({ domainsPath: P });

const gh = H.fakeGitHub({ files: built.files });
globalThis.fetch = gh.fetch;
const worker = await H.loadWorker(TMP);
const env = H.makeEnv();
const { access_token: T } = await H.signIn(worker, env);

const cpu = [];          // [tool, ms] of warm calls
const requests = [];     // GitHub requests of cold calls
let bad = 0, checked = 0, first = '';
const perTool = new Map();
// v4.22.0: the one sentence of a report the phone says otherwise (cloud/worker/tools.js onPhone).
const phoneReport = (r) => (r && typeof r.report === 'string'
  ? { ...r, report: r.report.replace(': when a detail is missing here, read it with get_working_state and `previous: true`.', ' on the owner\'s computer only.') } : r);
async function compare(name, args, localResult) {
  const want = __enforceSizeLimit(name, localResult);
  worker.__test.forgetBranch();
  const before = gh.requests;
  const cold = await H.tool(worker, env, T, name, args);
  requests.push([name, gh.requests - before]);
  const c0 = process.cpuUsage();
  const warm = await H.tool(worker, env, T, name, args);
  const d = process.cpuUsage(c0);
  cpu.push([name, (d.user + d.system) / 1000]);
  checked++;
  const p = perTool.get(name) || { n: 0, bad: 0 }; p.n++;
  if (cold.text !== want || warm.text !== want) { bad++; p.bad++; first ||= `${name} ${JSON.stringify(args)}: ${firstDiff(want, cold.text)}`; }
  perTool.set(name, p);
}
// v4.22.0: what search_wiki has on the computer only: `exact_lines` and `on_no_page` read every page of the
// domain, which a free Worker's 10 ms cannot. Its excerpts are the same and are compared.
const run = async (name, args) => {
  invalidateGraph();
  const r = await handler(name)(args, local);
  if (name !== 'search_wiki' || !r || typeof r !== 'object') return r;
  const { exact_lines: _lines, more_exact_lines: _more, on_no_page: _absent, ...rest } = r;
  return rest;
};

section('1. every read tool, over MCP, equals the local dispatcher');
await compare('list_domains', {}, (({ count, domains }) => ({ count, domains }))(await run('list_domains', {})));
const QUERIES = [
  'encryption', 'encrypt', 'auth', 'authentication', 'paginate', 'pagination', 'gpt-5.6', '0.4.11', 'v0.4.11', 'gpt-5.6 sol',
  'claude.ai', 'node.js', '$5,000', '5,000', '22%', '3,000', '50/50', '$12.5k', '3.5%', 'v1.0', 'smart contract', 'smart contracts',
  'the thing', 'The Thing', 'thing', 'constructor', 'tostring', 'valueof', '__proto__', 'hasownproperty', 'ai', 'agent', 'agents',
  'subagent', 'chain', 'über', 'cafe', 'café', 'naïve', 'security', 'crypto', 'money', 'source', 'Upper Case', 'upper',
  'nested', 'zzzznothing', '!!!', 'gpt-9.9', '$99,999', 'encryption authentication pricing', 'Encryption, authentication!',
  ...VOCAB.slice(0, 12), VOCAB[3].slice(0, 4), VOCAB[200], `${VOCAB[1]} ${VOCAB[5]} ${VOCAB[9]}`, 'gen 12', 'b',
];
for (const d of ['alpha', 'beta']) for (const q of QUERIES) for (const max of [10, 3]) await compare('search_wiki', { query: q, domain: d, max_results: max }, await run('search_wiki', { query: q, domain: d, max_results: max }));
for (const q of QUERIES) for (const max of [5, 2]) await compare('search_cross_domain', { query: q, max_results_per_domain: max }, await run('search_cross_domain', { query: q, max_results_per_domain: max }));
for (const d of ['alpha', 'beta']) {
  invalidateGraph();
  const graph = await buildGraph(d, local);
  const slugs = [...graph.nodes.keys()];
  for (const slug of [...slugs, 'The_Thing', 'the thing', 'a-the-thing', 'missing-page', 'Encryption', 'bad slug!', '../x']) {
    for (const name of ['get_node', 'get_backlinks', 'get_summary']) await compare(name, { slug, domain: d }, await run(name, { slug, domain: d }));
  }
  const walks = d === 'alpha' ? slugs : slugs.filter((_, i) => i % 7 === 0);
  for (const slug of walks) {
    for (const args of [{}, { depth: 2 }, { depth: 2, direction: 'outgoing' }, { direction: 'incoming', max_nodes: 3 }, { depth: 2, max_nodes: 1000, preview_chars: 0, include_start_neighbourhood: false }]) {
      await compare('get_connected_nodes', { slug, domain: d, ...args }, await run('get_connected_nodes', { slug, domain: d, ...args }));
    }
  }
  for (const view of ['index', 'pages']) {
    for (const type of [undefined, 'entity', 'concept', 'summary']) {
      for (const pg of [undefined, 1, 2, 3, 30]) {
        const args = { domain: d, view, ...(type ? { type } : {}), ...(pg ? { page: pg } : {}) };
        await compare('get_index', args, await run('get_index', args));
      }
    }
  }
  await compare('get_tags', { domain: d }, await run('get_tags', { domain: d }));
  await compare('get_graph_overview', { domain: d }, await run('get_graph_overview', { domain: d }));
}
config.__setDomainsDirOverride(P);
await compare('list_projects', {}, normaliseSnapshot(await wsTools.listProjectsHandler({}, null), asOfMs));
await compare('list_projects', { domain: 'alpha' }, normaliseSnapshot(await wsTools.listProjectsHandler({ domain: 'alpha' }, local), asOfMs));
for (const pr of built.manifest.projects) {
  for (const scope of [undefined, 'latest', ...pr.scopes]) {
    const args = { project: pr.project, domain: pr.domain, ...(scope ? { scope } : {}) };
    // v4.22.0: the one field the phone leaves out: standing instructions to save, for an agent that can.
    const { agent_instructions: said, ...localContext } = await wsTools.getProjectContextHandler({ ...args, include: 'index' }, null);
    if (!said) throw new Error('the local answer carries no agent_instructions: this exception is no longer needed');
    await compare('get_project_context', args, phoneReport(normaliseSnapshot(localContext, asOfMs)));
    await compare('get_working_state', args, phoneReport(normaliseSnapshot(await wsTools.getWorkingStateHandler(args, null), asOfMs)));
  }
}
for (const [name, p] of perTool) ok(p.bad === 0, `${name}: ${p.n} calls equal the local answer`, `${p.bad} differ`);
ok(bad === 0 && checked > 1500, `${checked} calls in all, ${bad} differ`, first);

section('2. budgets');
const byTool = new Map();
for (const [n, ms] of cpu) { if (!byTool.has(n)) byTool.set(n, []); byTool.get(n).push(ms); }
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
for (const [n, a] of byTool) console.log(`    ${n.padEnd(22)} warm CPU p50 ${pct(a, 0.5).toFixed(2)} ms  p99 ${pct(a, 0.99).toFixed(2)} ms  (${a.length} calls)`);
const all = cpu.map(([, ms]) => ms);
ok(pct(all, 0.5) < 5, `warm calls: CPU p50 ${pct(all, 0.5).toFixed(2)} ms (sign-in check, the answer and the MCP envelope), under 5 ms`);
const maxReq = Math.max(...requests.map(([, n]) => n));
const worst = requests.find(([, n]) => n === maxReq);
ok(maxReq <= 6, `cold calls: at most ${maxReq} GitHub requests (${worst[0]}); the free plan allows 50`);

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
