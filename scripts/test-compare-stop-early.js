#!/usr/bin/env node
/**
 * test-compare-stop-early.js — OFFLINE, no paid call (piece P2). Stop on "Compare all remaining"
 * tells the truth from the first moment on.
 *
 * THE FAULT. Start answers at once; the job writes its first record a moment later. stopCompareAll
 * (src/brain/duplicate-job.js) read the record first and looked at the running job only after that,
 * so in this moment it answered "There is no paused comparison in this domain to stop" about a
 * comparison that was running. On a slow disk the moment is long.
 *
 *   §1 the first record is held back: Stop says that it runs, writes nothing, and the job goes on to its end
 *   §2 another brain has nothing to stop, also while this one runs
 *   §3 a Resume that comes in while Stop reads the record is seen (the check that was there before)
 *   §4 a paused one is closed by Stop, once
 *
 * The real module and the real route, a fake AI, and the module's own disk calls behind a gate, so
 * that "slow" is exact and never a matter of milliseconds. All data is invented.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { register } from 'node:module';
import os from 'node:os';
import path from 'node:path';

let passed = 0; let failed = 0;
const ok = (c, m, d) => { if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d === undefined ? '' : '\n      ' + JSON.stringify(d).slice(0, 500))); } };
const section = (t) => console.log('\n' + t);

const ROOT = mkdtempSync(path.join(os.tmpdir(), 'curator-stop-early-'));
const DOMAINS = path.join(ROOT, 'domains');
mkdirSync(path.join(ROOT, 'ud'), { recursive: true });
mkdirSync(DOMAINS, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT, 'ud');
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_TEST_INSTANCE_DIR = path.join(ROOT, 'instances');
process.env.GEMINI_API_KEY = 'fake-key-never-sent';
process.env.LLM_PROVIDER = 'gemini';
for (const k of ['ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'LLM_MODEL']) delete process.env[k];

// The disk of duplicate-job.js, and of no other module: `mkdir` comes before each record it writes, `readFile` reads it.
globalThis.__disk = { mkdir: null, readFile: null };
const DISK = `import * as fs from 'node:fs/promises';
const at = (name) => async (...a) => { const g = globalThis.__disk[name]; if (g) await g(...a); return fs[name](...a); };
export const mkdir = at('mkdir'); export const readFile = at('readFile'); export * from 'node:fs/promises';`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/^(node:)?fs\\/promises$/.test(s) && /\\/brain\\/duplicate-job\\.js$/.test(c.parentURL || "")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(DISK) + '), shortCircuit: true }; return n(s,c); }'));

const deadline = setTimeout(() => { console.log('\n✗ test-compare-stop-early: 0 passed, 1 failed (it did not end within 60 s)'); process.exit(1); }, 60000);
const until = async (f) => { for (let i = 0; i < 1000; i++) { if (f()) return true; await new Promise((r) => setTimeout(r, 5)); } return false; };
/** A gate: `at` is called when somebody stands before it, `open` lets everybody through. */
function gate(match = () => true) {
  let open; const wait = new Promise((r) => { open = r; });
  const g = { waiting: 0, open: () => open(), hold: async (...a) => { if (!match(...a)) return; g.waiting++; await wait; } };
  return g;
}

let server;
try {
  const { __setDomainsDirOverride } = await import('../src/brain/config.js');
  __setDomainsDirOverride(DOMAINS);
  const job = await import('../src/brain/duplicate-job.js');
  const { getDuplicateJobsDir } = await import('../src/brain/paths.js');
  const { default: router } = await import('../src/routes/health.js');
  const { default: express } = await import('express');
  const app = express();
  app.use(express.json());
  app.use('/api/health', router);
  server = createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const post = async (name, what, body = {}) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/health/${name}/semantic-dupes/compare-all${what}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  let n = 0;
  const brain = () => {
    const name = 'brain' + (++n);
    for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(DOMAINS, name, 'wiki', f), { recursive: true });
    writeFileSync(path.join(DOMAINS, name, 'CLAUDE.md'), '# schema\n');
    writeFileSync(path.join(DOMAINS, name, 'wiki', 'index.md'), '# Index\n');
    for (let i = 0; i < 12; i++) writeFileSync(path.join(DOMAINS, name, 'wiki', 'concepts', `lathe-model-${100 + i}.md`), `---\ntype: concept\n---\n\n# lathe-model-${100 + i}\n\nAbout number ${100 + i}.\n`);
    return name;
  };
  const ai = { calls: 0, gate: null };
  const MODEL = 'gemini-3.5-flash-lite';
  job.__setCompareAllLlmForTest(async (sys, user, max, mode, cache, opts) => {
    ai.calls++;
    if (ai.gate) await ai.gate.hold();
    opts.onUsage({ inputTokens: 100, outputTokens: 10, model: MODEL, provider: 'gemini' });
    const out = [];
    for (const m of user.matchAll(/--- PAIR (\d+) ---\nA: \[([^\]]+)\]/g)) out.push({ index: Number(m[1]), canonicalSlug: m[2].split('/')[1], relation: 'different', difference: 'unrelated', rationale: 'because' });
    return JSON.stringify({ results: out });
  });
  const start = (name) => post(name, '/start', { confirmedModel: MODEL, confirmedUsd: 100 });
  const recordOf = (name) => { const dir = getDuplicateJobsDir(); const f = existsSync(dir) ? readdirSync(dir).find((x) => x.includes(name)) : null; return f ? readFileSync(path.join(dir, f), 'utf8') : null; };
  const said = (r) => [r.status, r.body && r.body.code, r.body && r.body.error];

  section('§1 the job runs, its first record is not on the disk yet');
  {
    const a = brain();
    const slow = gate(); __disk.mkdir = slow.hold;
    const s = await start(a);
    ok(s.status < 300 && await until(() => slow.waiting > 0) && recordOf(a) === null && ai.calls === 0, 'control: Start has answered, the record is held back, no call is out', said(s));
    const r = await post(a, '/stop');
    ok(r.status === 409 && r.body.code === 'JOB_RUNNING', '★ Stop says that a comparison runs, not that there is none', said(r));
    ok(!!r.body.running && r.body.running.domain === a, '★ and names the brain it runs in', r.body);
    ok(recordOf(a) === null, 'Stop has written nothing');

    section('§2 another brain, at the same moment');
    const b = brain();
    const o = await post(b, '/stop');
    ok(o.status === 409 && o.body.code === 'JOB_NOT_PAUSED', 'has nothing to stop, and is told so', said(o));

    __disk.mkdir = null; slow.open();
    await job.__compareAllSettled();
    const rec = JSON.parse(recordOf(a) || '{}');
    ok(ai.calls > 0 && rec.state && !['paused', 'stopped', 'running'].includes(rec.state), 'the refused Stop has stopped nothing: the comparison ran to its end', { calls: ai.calls, state: rec.state });
    const late = await post(a, '/stop');
    ok(late.status === 409 && late.body.code === 'JOB_NOT_PAUSED', 'and when it has ended there is nothing to stop', said(late));
  }

  /** A comparison that is paused, its record on the disk. */
  const paused = async () => {
    const name = brain();
    ai.gate = gate();
    const before = ai.calls;
    await start(name);
    await until(() => ai.calls > before);
    await post(name, '/pause');
    const g = ai.gate; ai.gate = null; g.open();
    await job.__compareAllSettled();
    return name;
  };

  section('§3 a Resume comes in while Stop reads the record');
  {
    const c = await paused();
    ok(JSON.parse(recordOf(c)).state === 'paused', 'control: it is paused', recordOf(c));
    let first = true;
    const read = gate(() => { const f = first; first = false; return f; }); __disk.readFile = read.hold;
    const stopping = post(c, '/stop');
    await until(() => read.waiting > 0);
    const before = ai.calls; ai.gate = gate();
    const res = await post(c, '/resume');
    ok(res.status === 200, 'control: Resume got in', said(res));
    read.open(); __disk.readFile = null;
    const r = await stopping;
    ok(r.status === 409 && r.body.code === 'JOB_RUNNING', '★ Stop sees it and closes nothing', said(r));
    const g = ai.gate; ai.gate = null; g.open();
    await job.__compareAllSettled();
    ok(ai.calls >= before && !['stopped', 'paused'].includes(JSON.parse(recordOf(c)).state), 'and the comparison ran to its end', recordOf(c));
  }

  section('§4 a paused one');
  {
    const d = await paused();
    const r = await post(d, '/stop');
    ok(r.status === 200 && r.body.job.state === 'stopped' && JSON.parse(recordOf(d)).state === 'stopped', 'Stop closes it', said(r));
    const again = await post(d, '/stop');
    ok(again.status === 409 && again.body.code === 'JOB_NOT_PAUSED', 'a second Stop has nothing to stop', said(again));
  }
} catch (err) {
  ok(false, 'the suite ran to its end', String((err && err.stack) || err));
} finally {
  clearTimeout(deadline);
  if (server) { server.closeAllConnections?.(); server.close(); }
  rmSync(ROOT, { recursive: true, force: true });
}
console.log(`\n${failed ? '✗' : '✓'} test-compare-stop-early: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
