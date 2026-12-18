// scripts/test-helpers/long-run.mjs — resource-gate.mjs --state long (v4.20.0, F67).
//
// Does memory come back on a long day? Two processes, at the same time, on a computer built in the temp
// folder with a generated wiki of 3 x 1,500 pages (about 18 MB):
//   server  src/server.js with the background jobs on, the page's timers at ten times their pace
//           (presence 3 s, Backup status 6 s, Setup's overview 6 s, Home's reads 15 s), and once a
//           minute each large domain's page list, Health, map layout and map facts. Every 30 s the heap
//           after a forced garbage collection (resource-probe.mjs).
//   MCP     mcp/server.js under this node with the macOS bridge's runtime flags: one cross-domain search,
//           20 searches of one domain and get_project_context, then left alone past the graph's
//           10 minutes. Its heap after a forced garbage collection right after start, after the searches
//           and at the end.
// Budgets: LONG_RUN in scripts/fixtures/resource-budget.mjs. RSS is printed, never judged.
// Never part of npm test; it runs in the orchestrator's calm hour only.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as I from './idle-server.mjs';
import { MCP_RUNTIME_FLAGS } from '../../src/brain/mcp-launcher.js';

const MB = 1048576;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const BIG_DOMAINS = ['zz-long-a', 'zz-long-b', 'zz-long-c'];
const WORDS = 'river stone signal ledger orbit lantern meadow copper harbor quiet ember vector garden summit thread'.split(' ');

/** 3 domains x `pages` invented pages of about 4 KB, linked to each other. */
export function writeBigWiki(domainsDir, pages = 1500) {
  for (const [k, d] of BIG_DOMAINS.entries()) {
    const wiki = path.join(domainsDir, d, 'wiki');
    for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, f), { recursive: true });
    writeFileSync(path.join(domainsDir, d, 'CLAUDE.md'), `# Long run ${'ABC'[k]}\n\nInvented pages for the resource gate.\n`);
    const index = ['# Index', ''];
    for (let i = 0; i < pages; i++) {
      const folder = i % 10 === 0 ? 'summaries' : i % 3 === 0 ? 'concepts' : 'entities';
      const slug = `page-${k}-${i}`;
      const text = Array.from({ length: 560 }, (_, j) => WORDS[(i * 7 + j * 3) % WORDS.length]).join(' ');
      const related = [1, 2, 3, 5, 8].map((n) => `- [[page-${k}-${(i + n) % pages}]]`).join('\n');
      writeFileSync(path.join(wiki, folder, slug + '.md'),
        `---\ntype: ${folder === 'summaries' ? 'summary' : folder === 'concepts' ? 'concept' : 'entity'}\ntags: [t${i % 12}]\ncreated: 2026-0${1 + (i % 9)}-1${i % 10}\n---\n# Page ${k} ${i}\n\n${text}\n\n## Related\n${related}\n`);
      index.push(`- [[${folder}/${slug}]]`);
    }
    writeFileSync(path.join(wiki, 'index.md'), index.join('\n') + '\n');
    writeFileSync(path.join(wiki, 'log.md'), '# Log\n');
  }
}

/** Least-squares slope of y over x. */
export function slope(points) {
  const n = points.length;
  if (n < 2) return 0;
  const mx = points.reduce((a, p) => a + p.x, 0) / n;
  const my = points.reduce((a, p) => a + p.y, 0) / n;
  let num = 0; let den = 0;
  for (const p of points) { num += (p.x - mx) * (p.y - my); den += (p.x - mx) ** 2; }
  return den ? num / den : 0;
}

/** The MCP server over stdio, with resource-probe.mjs preloaded for its heap. */
function startMcp(world) {
  const probe = pathToFileURL(path.join(I.RW.REPO, 'scripts', 'fixtures', 'resource-probe.mjs')).href;
  const child = spawn(process.execPath, [...MCP_RUNTIME_FLAGS, '--import', probe, path.join(I.RW.REPO, 'mcp', 'server.js'), '--domains-path', world.domains],
    { cwd: I.RW.REPO, env: { ...process.env, ...world.env }, stdio: ['pipe', 'pipe', 'pipe', 'ipc'] });
  let buf = ''; let next = 0; const waiting = new Map();
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
    }
  });
  child.stderr.on('data', () => {});
  const call = (method, params) => new Promise((resolve) => {
    const id = ++next; waiting.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  const notify = (method) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n');
  let n = 0;
  const sample = () => new Promise((resolve, reject) => {
    const id = ++n;
    const t = setTimeout(() => { child.off('message', on); reject(new Error('the MCP did not answer a sample')); }, 20_000);
    const on = (m) => { if (m && m.sample === id) { clearTimeout(t); child.off('message', on); resolve(m); } };
    child.on('message', on);
    child.send({ sample: id, gc: true });
  });
  const stop = async () => { try { child.stdin.end(); } catch { /* gone */ } for (let i = 0; i < 30 && child.exitCode === null; i++) await wait(100); if (child.exitCode === null) child.kill('SIGKILL'); };
  return { call, notify, sample, stop };
}

export async function mcpPart(world, idleMs) {
  const m = startMcp(world);
  try {
    await m.call('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'resource-gate', version: '1' } });
    m.notify('notifications/initialized');
    await wait(2000);
    const start = await m.sample();
    await m.call('tools/call', { name: 'search_cross_domain', arguments: { query: 'river lantern' } });
    for (let i = 0; i < 20; i++) await m.call('tools/call', { name: 'search_wiki', arguments: { domain: BIG_DOMAINS[i % 3], query: WORDS[i % WORDS.length] } });
    await m.call('tools/call', { name: 'get_project_context', arguments: {} });
    const peak = await m.sample();
    await wait(idleMs);
    const end = await m.sample();
    return { start, peak, end };
  } finally { await m.stop(); }
}

/** The long state. `check(name, value, budget, unit, show)` is resource-gate.mjs's own. */
export async function longRun({ base, minutes, mcpIdleMinutes = 11, slow, LONG_RUN, check, report, setServer }) {
  console.log(`\nThe long run — ${minutes} min, the page's timers at ${LONG_RUN.pace}x their pace, 3 x 1,500 pages`);
  if (minutes < LONG_RUN.minMinutes) console.log(`⚠ Under ${LONG_RUN.minMinutes} minutes this is not a release result.`);
  const world = await I.buildIdleWorld(base, { beforeCommit: (w) => writeBigWiki(w.domains) });
  const s = await I.startMeasured(world, { background: true, slow });
  setServer(s);
  await I.openHome(s);
  const perDomain = async () => {
    for (const d of BIG_DOMAINS) {
      for (const u of [`/api/wiki/${d}/list`, `/api/health/${d}`, `/api/constellation/${d}/layout`, `/api/constellation/${d}/facts`]) await s.get(u);
    }
  };
  const pace = LONG_RUN.pace;
  const polls = [
    [30_000 / pace, (x) => x.get('/api/presence')],
    [60_000 / pace, (x) => x.get('/api/sync/status')],
    [60_000 / pace, I.readOverview],
    [150_000 / pace, I.readHome],
    [60_000, () => perDomain()],
  ];
  const t0 = Date.now();
  const mcp = mcpPart(world, mcpIdleMinutes * 60_000).catch((err) => ({ error: err.message }));
  await perDomain();
  const busy = new Set();
  const timers = polls.map(([every, ask], k) => setInterval(() => {
    if (busy.has(k)) return;   // a slow round is never stacked on itself
    busy.add(k); ask(s).catch(() => {}).finally(() => busy.delete(k));
  }, every));
  const samples = [];
  try {
    while (Date.now() - t0 < minutes * 60_000) {
      const x = await s.sample({ gc: true });
      samples.push({ min: (Date.now() - t0) / 60_000, heap: x.heapUsed / MB, external: x.external / MB, resources: x.resources, rss: x.rss / MB });
      await wait(30_000);
    }
  } finally { timers.forEach(clearInterval); }
  const after = samples.filter((p) => p.min >= 3);
  const warm = after[0] || samples[0]; const end = samples[samples.length - 1];
  const perWallHour = slope(after.map((p) => ({ x: p.min / 60, y: p.heap })));
  report.long = { minutes, samples, mcp: await mcp };
  console.log(`  server heap after GC: ${samples[0].heap.toFixed(1)} at start, ${warm.heap.toFixed(1)} after warm-up, ${end.heap.toFixed(1)} MB at the end; RSS ${end.rss.toFixed(0)} MB (not judged)`);
  check('server heap slope, per real hour', perWallHour / pace, LONG_RUN.heapSlopeMB, 'MB');
  check('server heap, end over warm-up', end.heap - warm.heap, LONG_RUN.heapGrowthMB, 'MB');
  check('server external memory, end over warm-up', end.external - warm.external, LONG_RUN.externalGrowthMB, 'MB');
  check('server handles and requests, end over warm-up', end.resources - warm.resources, LONG_RUN.resourcesGrowth, '', (x) => String(x));
  const r = report.long.mcp;
  if (r.error) { check('MCP part could not run: ' + r.error, 1, 0, ''); return; }
  console.log(`  MCP heap after GC: ${(r.start.heapUsed / MB).toFixed(1)} after start, ${(r.peak.heapUsed / MB).toFixed(1)} after the searches, ${(r.end.heapUsed / MB).toFixed(1)} MB after ${mcpIdleMinutes} min alone; RSS ${(r.end.rss / MB).toFixed(0)} MB (not judged)`);
  check('MCP heap after its idle, over its start', (r.end.heapUsed - r.start.heapUsed) / MB, LONG_RUN.mcpHeapGrowthMB, 'MB');
}
