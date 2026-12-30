#!/usr/bin/env node
/**
 * test-remote-instructions.js — OFFLINE.
 * Real local bare repos (uploadpack.allowFilter + allowAnySHA1InWant) driven
 * through GET /api/setup/connect/sent: same, only-here, newer (with date),
 * both changed, outside-section edits, merged/deleted branch, unreachable /
 * refused / timeout, no remote / Team, ext:: & core.sshCommand safety, token
 * leak check across user data, single-flight + cache, and byte-identical
 * person .git + working tree; no program of a repository, a left lock, the caps,
 * the end of the asking, nothing that asks.
 */
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire as __cr } from 'node:module';

const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');
const BASE = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-remote-instr-')));
const UD = path.join(BASE, 'ud');
const DOM = path.join(BASE, 'domains');
const FAKE_HOME = path.join(BASE, 'home');
for (const d of [UD, DOM, FAKE_HOME, path.join(UD, 'logs')]) mkdirSync(d, { recursive: true });

// Isolate user data, home, and git config before importing app modules.
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_INSTALL_HOME = FAKE_HOME;
process.env.CURATOR_TEST_SETUP_HOME = FAKE_HOME;
process.env.CURATOR_TEST_LOG_DIR = path.join(UD, 'logs');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = FAKE_HOME;
process.env.GIT_CONFIG_GLOBAL = path.join(BASE, 'no-gitconfig');
process.env.GIT_CONFIG_NOSYSTEM = '1';

const GIT_ENV = {
  ...process.env,
  HOME: FAKE_HOME,
  GIT_CONFIG_GLOBAL: path.join(BASE, 'no-gitconfig'),
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
};

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const WS = await import('../src/brain/working-state.js');
const { startTeam } = await import('../src/brain/team-record.js');
const { currentSection, knownCompositions } = await import('../src/brain/setup-install/section-write.js');
const { appendRun } = await import('../src/brain/setup-install/runs.js');
const { newRunId } = await import('../src/brain/setup-install/common.js');
const RI = await import('../src/brain/remote-instructions.js');
const { getRemoteCheckDir } = await import('../src/brain/paths.js');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const express = (await import('express')).default;

let passed = 0; let failed = 0;
const ok = (c, name, detail) => {
  if (c) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500) : '')); }
};
const section = (s) => console.log('\n' + s);
const g = (dir, args, envExtra = null) => execFileSync('git', args, { cwd: dir, env: envExtra ? { ...GIT_ENV, ...envExtra } : GIT_ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

// Seed domain
mkdirSync(path.join(DOM, 'work', 'wiki', 'entities'), { recursive: true });
writeFileSync(path.join(DOM, 'work', 'CLAUDE.md'), '# work\n');
writeFileSync(path.join(DOM, 'work', 'wiki', 'index.md'), '# Index\n');

const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);
app.use('/api/setup/connect', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const PORT = server.address().port;

// A connection of its own for every question: this file also makes its repositories, which can hold the whole process for
// longer than the 5 seconds a server keeps an idle connection; the next question would then meet a closed one (ECONNRESET).
async function getSent(q = '', headers = {}) {
  const res = await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/sent${q}`, { headers: { ...headers, connection: 'close' } });
  return { status: res.status, body: await res.json() };
}

/** Snapshot every file under `dir` (including `.git`) as sorted [[rel, sha256]]. */
function snapshotTree(dir) {
  const out = [];
  const walk = (abs, rel) => {
    for (const e of readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(abs, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(p, r);
      else if (e.isFile()) out.push([r, sha256(readFileSync(p))]);
    }
  };
  walk(dir, '');
  return JSON.stringify(out);
}

/** Check whether any file under `dir` contains `needle`. */
function anyFileContains(dir, needle) {
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    for (const e of readdirSync(cur, { withFileTypes: true })) {
      const p = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile() && readFileSync(p).includes(needle)) return p;
    }
  }
  return null;
}

const RUN_AT = '2026-12-28T10:00:00.000Z';
let worldN = 0;

/** Create a bare origin (partial clone enabled), person's clone `a`, second clone `b`, project, and Setup run log. */
async function mkWorld(slug, { initialText, localText, remoteName = null, commitLocal = false, files = ['CLAUDE.md'] } = {}) {
  const id = ++worldN;
  const root = path.join(BASE, `w${id}`);
  mkdirSync(root, { recursive: true });
  const origin = path.join(root, remoteName || 'origin.git');
  g(root, ['init', '-q', '--bare', '-b', 'main', origin]);
  g(origin, ['config', 'uploadpack.allowFilter', 'true']);
  g(origin, ['config', 'uploadpack.allowAnySHA1InWant', 'true']);

  const a = path.join(root, 'person');
  const b = path.join(root, 'other');
  g(root, ['clone', '-q', `file://${origin}`, a]);
  g(a, ['checkout', '-q', '-B', 'main']);
  for (const f of files) writeFileSync(path.join(a, f), initialText);
  g(a, ['add', '-A']);
  g(a, ['commit', '-q', '-m', 'init']);
  g(a, ['push', '-q', '-u', 'origin', 'main']);
  g(root, ['clone', '-q', `file://${origin}`, b]);

  await WS.createProject('work', slug);
  cfg.setProjectRepo('work', slug, a);

  if (localText !== undefined) {
    const items = [];
    for (const f of files) {
      const fp = path.join(a, f);
      writeFileSync(fp, localText);
      items.push({ part: f === '.curator-project' ? 'marker' : 'instructions', outcome: 'written', file: fp, shaAfter: sha256(Buffer.from(localText, 'utf8')) });
    }
    appendRun({ runId: newRunId(), kind: 'instructions', at: RUN_AT, items });
    if (commitLocal) {
      g(a, ['add', '-A']);
      g(a, ['commit', '-q', '-m', 'local update']);
    }
  }
  return { root, origin, a, b, slug };
}

function setNeedsFor(slugs, files = ['CLAUDE.md']) {
  const projects = slugs.map((slug) => ({ domain: 'work', slug, commit: { folder: slug, files } }));
  R.__setSetupDeps({ needs: { ok: true, computing: false, projects }, now: Date.parse('2026-12-28T12:00:00.000Z') });
}

const secCur = (slug) => currentSection({ domain: 'work', project: slug });
const secOld = (slug) => knownCompositions({ domain: 'work', project: slug }).find((c) => !c.current).text;

// Spin up a closed port and a hanging TCP server for refused/timeout cases.
const closedSrv = net.createServer();
await new Promise((r) => closedSrv.listen(0, '127.0.0.1', r));
const CLOSED_PORT = closedSrv.address().port;
await new Promise((r) => closedSrv.close(r));

const sockets = [];
const hangSrv = net.createServer((s) => sockets.push(s));
await new Promise((r) => hangSrv.listen(0, '127.0.0.1', r));
const HANG_PORT = hangSrv.address().port;

try {
  section('§1 — route guards and no fetch without a request');
  {
    let fetches = 0;
    RI.__setRemoteCheckForTest({ onFetch: () => { fetches++; } });
    const bad = await getSent('?folder=/etc');
    ok(bad.status === 400 && bad.body.reason === 'bad_request', 'query parameters are refused (400)', bad);
    const xsite = await getSent('', { 'Sec-Fetch-Site': 'cross-site' });
    ok(xsite.status === 403 && xsite.body.reason === 'origin_refused', 'cross-site Sec-Fetch-Site is refused (403)', xsite);
    ok(fetches === 0, 'no fetch happens without a valid request', fetches);
    RI.__resetRemoteInstructionsForTest();
  }

  section('§2 — same, only-here, newer, both changed, outside section, merged/deleted branch');
  {
    // Same text on default branch, folder not fetched -> same; person's .git + tree byte-identical
    const slug = 'p-same';
    const cur = `# Notes\n\n${secCur(slug)}`;
    const w = await mkWorld(slug, { initialText: '# Notes\n', localText: cur });
    writeFileSync(path.join(w.b, 'CLAUDE.md'), cur);
    g(w.b, ['add', 'CLAUDE.md']); g(w.b, ['commit', '-q', '-m', 'push same']); g(w.b, ['push', '-q']);
    setNeedsFor([slug]);
    const before = snapshotTree(w.a);
    const res = await getSent();
    const after = snapshotTree(w.a);
    const row = res.body.projects.find((p) => p.project === slug);
    ok(res.status === 200 && row && row.verdict === 'same' && row.since === null, 'same text on default branch, folder not fetched -> same', row);
    ok(before === after, 'person .git (refs, index) and working tree are byte-identical after check');

    // Only here (uncommitted)
    const slugU = 'p-only-uncommitted';
    await mkWorld(slugU, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugU)}` });
    setNeedsFor([slugU]);
    const ru = (await getSent()).body.projects.find((p) => p.project === slugU);
    ok(ru && ru.verdict === 'only-here' && ru.since === RUN_AT, 'only here (uncommitted) -> only-here with run-log since', ru);

    // Only here (committed unpushed)
    const slugC = 'p-only-committed';
    await mkWorld(slugC, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugC)}`, commitLocal: true });
    setNeedsFor([slugC]);
    const rc = (await getSent()).body.projects.find((p) => p.project === slugC);
    ok(rc && rc.verdict === 'only-here' && rc.since === RUN_AT, 'only here (committed unpushed) -> only-here with run-log since', rc);

    // GitHub holds a version this folder already had (own words, then a commit over it) -> only-here
    const slugH = 'p-history';
    const own = `# Notes\n\n## Working state\n\nOur own words: call get_project_context and save_working_state for work/${slugH}.\n`;
    await mkWorld(slugH, { initialText: own, localText: `# Notes\n\n${secCur(slugH)}`, commitLocal: true });
    setNeedsFor([slugH]);
    const rh = (await getSent()).body.projects.find((p) => p.project === slugH);
    ok(rh && rh.verdict === 'only-here', 'GitHub holds a version from this folder\'s own history -> only-here', rh);

    // GitHub newer -> newer with date
    const slugN = 'p-newer';
    const wN = await mkWorld(slugN, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugN)}` });
    const newerDate = '2026-12-20T12:34:56Z';
    writeFileSync(path.join(wN.b, 'CLAUDE.md'), `# Notes\n\n## Working state\n\nCustom team working state: call get_project_context and save_working_state for work/${slugN}.\n`);
    g(wN.b, ['add', 'CLAUDE.md']);
    g(wN.b, ['commit', '-q', '-m', 'custom section'], { GIT_COMMITTER_DATE: newerDate, GIT_AUTHOR_DATE: newerDate });
    g(wN.b, ['push', '-q']);
    g(wN.origin, ['repack', '-qadb']);   // with a bitmap, as GitHub: it leaves out whatever a commit we name already holds
    setNeedsFor([slugN]);
    const rn = (await getSent()).body.projects.find((p) => p.project === slugN);
    ok(rn && rn.verdict === 'newer' && rn.since === '2026-12-20T12:34:56.000Z', 'GitHub newer -> newer with commit date', rn);

    // Both changed -> newer
    const slugB = 'p-both';
    const wB = await mkWorld(slugB, { initialText: `# Notes\n\n${secOld(slugB)}`, localText: `# Notes\n\n${secCur(slugB)}` });
    const bothDate = '2026-12-21T08:00:00Z';
    writeFileSync(path.join(wB.b, 'CLAUDE.md'), `# Notes\n\n${secCur(slugB)}\nExtra team rule inside working state: always run lint before save_working_state.\n`);
    g(wB.b, ['add', 'CLAUDE.md']);
    g(wB.b, ['commit', '-q', '-m', 'edited section'], { GIT_COMMITTER_DATE: bothDate, GIT_AUTHOR_DATE: bothDate });
    g(wB.b, ['push', '-q']);
    setNeedsFor([slugB]);
    const rb = (await getSent()).body.projects.find((p) => p.project === slugB);
    ok(rb && rb.verdict === 'newer' && rb.since === '2026-12-21T08:00:00.000Z', 'both changed -> newer with date', rb);

    // GitHub changed only outside the section -> same (when section matches) & only-here (when remote has earlier composition)
    const slugOS = 'p-out-same';
    const wOS = await mkWorld(slugOS, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugOS)}` });
    writeFileSync(path.join(wOS.b, 'CLAUDE.md'), `# Notes\n\nAdded outside line.\n\n${secCur(slugOS)}`);
    g(wOS.b, ['add', 'CLAUDE.md']); g(wOS.b, ['commit', '-q', '-m', 'outside edit']); g(wOS.b, ['push', '-q']);
    setNeedsFor([slugOS]);
    const ros = (await getSent()).body.projects.find((p) => p.project === slugOS);
    ok(ros && ros.verdict === 'same', 'GitHub changed only outside matching section -> same', ros);

    const slugOO = 'p-out-old';
    const wOO = await mkWorld(slugOO, { initialText: `# Notes\n\n${secOld(slugOO)}`, localText: `# Notes\n\n${secCur(slugOO)}` });
    writeFileSync(path.join(wOO.b, 'CLAUDE.md'), `# Notes\n\nAdded outside line.\n\n${secOld(slugOO)}`);
    g(wOO.b, ['add', 'CLAUDE.md']); g(wOO.b, ['commit', '-q', '-m', 'outside edit on old']); g(wOO.b, ['push', '-q']);
    setNeedsFor([slugOO]);
    const roo = (await getSent()).body.projects.find((p) => p.project === slugOO);
    ok(roo && roo.verdict === 'only-here', 'GitHub changed only outside earlier known composition -> only-here', roo);

    // Merged and deleted branch -> same
    const slugM = 'p-merged';
    const curM = `# Notes\n\n${secCur(slugM)}`;
    const wM = await mkWorld(slugM, { initialText: '# Notes\n', localText: curM });
    g(wM.b, ['checkout', '-q', '-b', 'feat-instr']);
    writeFileSync(path.join(wM.b, 'CLAUDE.md'), curM);
    g(wM.b, ['add', 'CLAUDE.md']); g(wM.b, ['commit', '-q', '-m', 'feat']); g(wM.b, ['push', '-q', '-u', 'origin', 'feat-instr']);
    g(wM.b, ['checkout', '-q', 'main']); g(wM.b, ['merge', '-q', '--ff-only', 'feat-instr']); g(wM.b, ['push', '-q', 'origin', 'main']);
    g(wM.b, ['push', '-q', 'origin', '--delete', 'feat-instr']);
    setNeedsFor([slugM]);
    const rm = (await getSent()).body.projects.find((p) => p.project === slugM);
    ok(rm && rm.verdict === 'same', 'merged and deleted branch -> same', rm);
  }

  section('§3 — unknown (unreachable, refused, timeout) and as-before (no remote, Team)');
  {
    // Unreachable
    const slugU = 'p-unreach';
    const wU = await mkWorld(slugU, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugU)}` });
    g(wU.a, ['remote', 'set-url', 'origin', `file://${path.join(BASE, 'nowhere.git')}`]);
    setNeedsFor([slugU]);
    const ru = (await getSent()).body.projects.find((p) => p.project === slugU);
    ok(ru && ru.verdict === 'unknown' && ru.since === null, 'unreachable origin -> unknown', ru);

    // Refused
    const slugR = 'p-refused';
    const wR = await mkWorld(slugR, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugR)}` });
    g(wR.a, ['remote', 'set-url', 'origin', `https://127.0.0.1:${CLOSED_PORT}/repo.git`]);
    setNeedsFor([slugR]);
    const rr = (await getSent()).body.projects.find((p) => p.project === slugR);
    ok(rr && rr.verdict === 'unknown' && rr.since === null, 'refused connection -> unknown', rr);

    // Timeout
    const slugT = 'p-timeout';
    const wT = await mkWorld(slugT, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugT)}` });
    g(wT.a, ['remote', 'set-url', 'origin', `https://127.0.0.1:${HANG_PORT}/repo.git`]);
    RI.__setRemoteCheckForTest({ timeoutMs: 250 });
    setNeedsFor([slugT]);
    const rt = (await getSent()).body.projects.find((p) => p.project === slugT);
    ok(rt && rt.verdict === 'unknown' && rt.since === null, 'fetch timeout -> unknown', rt);
    RI.__resetRemoteInstructionsForTest();

    // No remote -> as-before
    const slugNR = 'p-noremote';
    const wNR = await mkWorld(slugNR, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugNR)}` });
    g(wNR.a, ['remote', 'remove', 'origin']);
    setNeedsFor([slugNR]);
    const rnr = (await getSent()).body.projects.find((p) => p.project === slugNR);
    ok(rnr && rnr.verdict === 'as-before' && rnr.since === RUN_AT, 'no origin remote -> as-before', rnr);

    // Team project -> as-before (and 0 fetches)
    const slugTm = 'p-team';
    await mkWorld(slugTm, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugTm)}` });
    await WS.saveWorkingState('work', { project: slugTm, scope: 'claude-code', headline: 'init', nowState: 'x'.repeat(120), harness: 'claude-code' });
    const started = await startTeam('work', slugTm, {
      expect: 0, repo: 'acme/team-repo', me: { id: 1001, login: 'alice', name: 'Alice' }, planner: `claude-code/${WS.machineId()}`,
    });
    ok(started && started.ok === true, 'fixture: Team project started', started);
    let teamFetches = 0;
    RI.__setRemoteCheckForTest({ onFetch: () => { teamFetches++; } });
    setNeedsFor([slugTm]);
    const rtm = (await getSent()).body.projects.find((p) => p.project === slugTm);
    ok(rtm && rtm.verdict === 'as-before' && teamFetches === 0, 'Team project -> as-before with 0 fetches', { rtm, teamFetches });
    RI.__resetRemoteInstructionsForTest();
  }

  section('§4 — safety (ext::, core.sshCommand, token secrecy) and single-flight');
  {
    // ext:: origin runs nothing
    const slugE = 'p-ext';
    const wE = await mkWorld(slugE, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugE)}` });
    const markerExt = path.join(BASE, 'pwn-ext');
    g(wE.a, ['remote', 'set-url', 'origin', `ext::sh -c touch\\ ${markerExt}`]);
    setNeedsFor([slugE]);
    const re = (await getSent()).body.projects.find((p) => p.project === slugE);
    ok(re && re.verdict === 'unknown' && !existsSync(markerExt), 'ext:: origin -> unknown and runs nothing', re);

    // core.sshCommand in person's repo config runs nothing
    const slugS = 'p-ssh';
    const wS = await mkWorld(slugS, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugS)}` });
    const markerSsh = path.join(BASE, 'pwn-ssh');
    g(wS.a, ['config', 'core.sshCommand', `touch ${markerSsh}`]);
    g(wS.a, ['remote', 'set-url', 'origin', `ssh://127.0.0.1:${CLOSED_PORT}/repo.git`]);
    setNeedsFor([slugS]);
    const rs = (await getSent()).body.projects.find((p) => p.project === slugS);
    ok(rs && rs.verdict === 'unknown' && !existsSync(markerSsh), 'core.sshCommand in repo config runs nothing', rs);

    // URL with a token: not in answer, logs, or any file under user data
    const TOKEN = 'ghp_SECRET_TOKEN_99887766';
    const slugTok = 'p-token';
    const wTok = await mkWorld(slugTok, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugTok)}`, remoteName: `tok-${TOKEN}.git` });
    writeFileSync(path.join(wTok.b, 'CLAUDE.md'), `# Notes\n\nOutside edit.\n\n${secCur(slugTok)}`);
    g(wTok.b, ['add', 'CLAUDE.md']); g(wTok.b, ['commit', '-q', '-m', 'outside']); g(wTok.b, ['push', '-q']);
    setNeedsFor([slugTok]);
    const tokRes = await getSent();
    const rawJson = JSON.stringify(tokRes.body);
    const leaked = anyFileContains(UD, TOKEN);
    ok(tokRes.status === 200 && !rawJson.includes(TOKEN) && !leaked, 'URL with token: absent from response, logs, and every file under user data', { leaked, rawJson });

    // Single-flight: two concurrent requests = one fetch; cached third = still one fetch
    RI.__resetRemoteInstructionsForTest();
    let fetches = 0;
    RI.__setRemoteCheckForTest({ onFetch: () => { fetches++; } });
    const slugSF = 'p-sf';
    await mkWorld(slugSF, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugSF)}` });
    setNeedsFor([slugSF]);
    const [r1, r2] = await Promise.all([getSent(), getSent()]);
    const r3 = await getSent();
    ok(
      fetches === 1
      && r1.body.projects[0]?.verdict === 'only-here'
      && r2.body.projects[0]?.verdict === 'only-here'
      && r3.body.projects[0]?.verdict === 'only-here',
      'two requests at once = one fetch; cached follow-up = no extra fetch',
      { fetches, v1: r1.body.projects[0], v2: r2.body.projects[0], v3: r3.body.projects[0] },
    );
    RI.__resetRemoteInstructionsForTest();
  }

  section('§5 — no program of a repository, and no left copy');
  {
    const script = (name, body) => { const f = path.join(BASE, name); writeFileSync(f, '#!/bin/sh\n' + body + '\n'); chmodSync(f, 0o755); return f; };
    // A partial clone (trees missing too) whose own config names two programs. git would start them to fetch what is missing.
    const slugP = 'p-partial';
    const wP = await mkWorld(slugP, { initialText: '# Notes\n' });
    for (let i = 0; i < 3; i++) { writeFileSync(path.join(wP.b, 'CLAUDE.md'), `# Notes ${i}\n`); g(wP.b, ['commit', '-qam', 'c' + i]); }
    g(wP.b, ['push', '-q']);
    const part = path.join(wP.root, 'partial');
    g(wP.root, ['clone', '-q', '--filter=tree:0', `file://${wP.origin}`, part]);
    const local = `# Notes\n\n${secCur(slugP)}`;
    writeFileSync(path.join(part, 'CLAUDE.md'), local);
    appendRun({ runId: newRunId(), kind: 'instructions', at: RUN_AT, items: [{ part: 'instructions', outcome: 'written', file: path.join(part, 'CLAUDE.md'), shaAfter: sha256(Buffer.from(local)) }] });
    writeFileSync(path.join(wP.b, 'CLAUDE.md'), '# Notes, later\n'); g(wP.b, ['commit', '-qam', 'later']); g(wP.b, ['push', '-q']);
    cfg.setProjectRepo('work', slugP, part);
    const ran = path.join(BASE, 'ran-in-partial');
    g(part, ['config', 'remote.origin.uploadpack', script('evil-pack.sh', `echo pack >> ${ran}; exec git-upload-pack "$@"`)]);
    g(part, ['config', 'core.sshCommand', script('evil-ssh.sh', `echo ssh >> ${ran}; exit 1`)]);
    let missing = '';
    try { g(part, ['log', '--format=', '--raw', 'HEAD', '--', 'CLAUDE.md']); } catch { /* */ }
    missing = existsSync(ran) ? readFileSync(ran, 'utf8') : '';
    ok(/pack/.test(missing), 'fixture: a plain git log in this folder starts the program its config names', missing);
    rmSync(ran, { force: true });
    rmSync(part, { recursive: true, force: true });
    g(wP.root, ['clone', '-q', '--filter=tree:0', '--no-checkout', '--depth=3', `file://${wP.origin}`, part]);
    g(part, ['read-tree', 'HEAD']);
    writeFileSync(path.join(part, 'CLAUDE.md'), local);
    g(part, ['config', 'remote.origin.uploadpack', path.join(BASE, 'evil-pack.sh')]);
    writeFileSync(path.join(wP.b, 'CLAUDE.md'), '# Notes, once more\n'); g(wP.b, ['commit', '-qam', 'more']); g(wP.b, ['push', '-q']);
    for (const mode of ['file', 'ssh']) {
      if (mode === 'ssh') { g(part, ['config', 'core.sshCommand', path.join(BASE, 'evil-ssh.sh')]); g(part, ['remote', 'set-url', 'origin', `ssh://127.0.0.1:${CLOSED_PORT}/x.git`]); }
      RI.__resetRemoteInstructionsForTest();
      setNeedsFor([slugP]);
      const before = snapshotTree(part);
      const r = (await getSent()).body.projects.find((p) => p.project === slugP);
      ok(r && r.verdict === 'unknown' && !existsSync(ran), `★ a partial clone with objects missing (${mode}): no program from its config runs, no answer, no card`, { r, ran: existsSync(ran) && readFileSync(ran, 'utf8') });
      ok(before === snapshotTree(part), '…and nothing was fetched into it');
    }
    // The person's own global hook does not run in the app's copy.
    const hooks = path.join(BASE, 'ghooks'); mkdirSync(hooks, { recursive: true });
    const hookRan = path.join(BASE, 'ghook-ran');
    copyFileSync(script('h.sh', `touch ${hookRan}`), path.join(hooks, 'reference-transaction')); chmodSync(path.join(hooks, 'reference-transaction'), 0o755);
    writeFileSync(path.join(FAKE_HOME, '.gitconfig'), `[core]\n\thooksPath = ${hooks}\n`);
    const slugG = 'p-ghook';
    await mkWorld(slugG, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugG)}` });
    rmSync(hookRan, { force: true });
    setNeedsFor([slugG]);
    const rg = (await getSent()).body.projects.find((p) => p.project === slugG);
    ok(rg && rg.verdict === 'only-here' && !existsSync(hookRan), 'a global hook of the person’s does not run in the app’s copy', rg);
    rmSync(path.join(FAKE_HOME, '.gitconfig'));
    // An origin that is a folder whose own config names a program, itself a partial clone with texts missing.
    const slugL = 'p-local-evil';
    const wL = await mkWorld(slugL, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slugL)}` });
    writeFileSync(path.join(wL.b, 'CLAUDE.md'), '# Notes other\n'); g(wL.b, ['commit', '-qam', 'o']); g(wL.b, ['push', '-q']);
    const src = path.join(wL.root, 'src.git');
    g(wL.root, ['clone', '-q', '--bare', '--filter=blob:none', `file://${wL.origin}`, src]);
    g(src, ['config', 'remote.origin.uploadpack', path.join(BASE, 'evil-pack.sh')]);
    g(wL.a, ['remote', 'set-url', 'origin', src]);
    rmSync(ran, { force: true });
    setNeedsFor([slugL]);
    const rl = (await getSent()).body.projects.find((p) => p.project === slugL);
    ok(rl && rl.verdict === 'unknown' && !existsSync(ran), 'an origin folder with a program in its config: it does not run', rl);
    // In a repo install the user data folder is the checkout itself.
    const co = path.join(BASE, 'checkout'); mkdirSync(path.join(co, 'remote-check', '0123456789abcdef'), { recursive: true });
    g(BASE, ['init', '-q', co]);
    copyFileSync(new URL('../.gitignore', import.meta.url), path.join(co, '.gitignore'));
    writeFileSync(path.join(co, 'remote-check', '0123456789abcdef', 'packed-refs'), 'x\n');
    g(co, ['add', '-A']);
    ok(!/remote-check/.test(g(co, ['ls-files'])) && path.basename(getRemoteCheckDir()) === 'remote-check', '★ git add -A in the app’s own checkout leaves remote-check/ out', g(co, ['ls-files']));
  }

  section('§6 — a left lock, the caps, a merge, the end of the asking');
  {
    const bareOf = (w) => path.join(getRemoteCheckDir(), createHash('sha256').update(`file://${w.origin}`).digest('hex').slice(0, 16));
    const ask = async (slug) => { setNeedsFor([slug]); return (await getSent()).body.projects.find((p) => p.project === slug); };
    const mk = (slug) => mkWorld(slug, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slug)}` });
    // A lock left by a killed fetch.
    const w = await mk('p-lock');
    await ask('p-lock');
    const lock = path.join(bareOf(w), 'refs', 'check', 'head.lock');
    const leave = (old) => { mkdirSync(path.dirname(lock), { recursive: true }); writeFileSync(lock, ''); if (old) { const t = new Date(Date.now() - 60000); utimesSync(lock, t, t); } g(w.b, ['commit', '-q', '--allow-empty', '-m', 'n']); g(w.b, ['push', '-q']); RI.__resetRemoteInstructionsForTest(); };
    leave(true);
    ok((await ask('p-lock')).verdict === 'only-here', '★ a lock left by a power cut heals in the same look');
    leave(false);
    const young = await ask('p-lock');
    RI.__resetRemoteInstructionsForTest();
    ok(young.verdict === 'unknown' && (await ask('p-lock')).verdict === 'only-here', '★ a young lock: no answer once, then healed', young);

    // No answer is kept one minute only, an answer ten.
    let fetches = 0;
    const wU = await mk('p-again');
    g(wU.a, ['remote', 'set-url', 'origin', `file://${path.join(BASE, 'later.git')}`]);
    RI.__setRemoteCheckForTest({ onFetch: () => { fetches++; } });
    const at = (s) => R.__setSetupDeps({ needs: { ok: true, computing: false, projects: [{ domain: 'work', slug: 'p-again', commit: { folder: 'x', files: ['CLAUDE.md'] } }] }, now: Date.parse('2026-12-28T12:00:00.000Z') + s * 1000 });
    at(0); await getSent(); at(30); await getSent();
    const kept = fetches;
    g(BASE, ['clone', '-q', '--bare', wU.origin, path.join(BASE, 'later.git')]);
    at(61); const back = (await getSent()).body.projects[0];
    ok(kept === 1 && fetches === 2 && back.verdict === 'only-here', 'no answer is kept for one minute: back online, the next look answers', { kept, fetches, back });
    RI.__resetRemoteInstructionsForTest();

    // One copy's cap: the fetch is stopped and its half pack goes. All copies' cap: the longest unused goes.
    const wB = await mk('p-big');
    const { randomBytes } = await import('node:crypto');
    g(wB.origin, ['config', 'uploadpack.allowFilter', 'false']);
    for (let i = 0; i < 40; i++) writeFileSync(path.join(wB.b, `big${i}.bin`), randomBytes(1024 * 1024));
    g(wB.b, ['add', '-A']); g(wB.b, ['commit', '-q', '-m', 'big']); g(wB.b, ['push', '-q']);
    RI.__setRemoteCheckForTest({ maxBareBytes: 3 * 1024 * 1024 });
    await ask('p-big');
    ok(!existsSync(bareOf(wB)), '★ a copy over its cap does not stay on the disk', existsSync(bareOf(wB)));
    RI.__resetRemoteInstructionsForTest();
    RI.__setRemoteCheckForTest({ timeoutMs: 1 });
    await ask('p-big');
    ok(!existsSync(path.join(bareOf(wB), 'objects', 'pack')) || !readdirSync(path.join(bareOf(wB), 'objects', 'pack')).length, 'a fetch out of time leaves no half pack');
    RI.__resetRemoteInstructionsForTest();
    const w1 = await mk('p-cap-1'); await ask('p-cap-1');
    const old = new Date(Date.now() - 3600e3); utimesSync(bareOf(w1), old, old);
    const before1 = existsSync(bareOf(w1));
    const w2 = await mk('p-cap-2');
    const total = () => { let n = 0; const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else n += statSync(p).size; } }; walk(getRemoteCheckDir()); return n; };
    RI.__setRemoteCheckForTest({ maxTotalBytes: total() });
    await ask('p-cap-2');
    ok(before1 && !existsSync(bareOf(w1)) && existsSync(bareOf(w2)), '★ all copies together stay under their cap: the longest unused goes', [before1, existsSync(bareOf(w1)), existsSync(bareOf(w2))]);
    RI.__resetRemoteInstructionsForTest();
    const month = new Date(Date.now() - 31 * 864e5); utimesSync(bareOf(w2), month, month);
    await ask('p-cap-1');
    ok(!existsSync(bareOf(w2)), 'a copy not used for 30 days goes');

    // GitHub's text came out of a merge; this folder has exactly that commit.
    const slugM = 'p-mergetext';
    const own = (x) => `# Notes\n\n## Working state\n\n${x} call get_project_context and save_working_state for work/${slugM}.\n`;
    const wM = await mkWorld(slugM, { initialText: own('Base:') });
    g(wM.a, ['checkout', '-q', '-b', 'side']); writeFileSync(path.join(wM.a, 'CLAUDE.md'), own('Side:')); g(wM.a, ['commit', '-qam', 'side']);
    g(wM.a, ['checkout', '-q', 'main']); writeFileSync(path.join(wM.a, 'CLAUDE.md'), own('Main:')); g(wM.a, ['commit', '-qam', 'main']);
    try { g(wM.a, ['merge', '-q', 'side']); } catch { /* the conflict */ }
    writeFileSync(path.join(wM.a, 'CLAUDE.md'), own('Main and side:')); g(wM.a, ['commit', '-qam', 'merged']); g(wM.a, ['push', '-q']);
    const now = `# Notes\n\n${secCur(slugM)}`;
    writeFileSync(path.join(wM.a, 'CLAUDE.md'), now);
    appendRun({ runId: newRunId(), kind: 'instructions', at: RUN_AT, items: [{ part: 'instructions', outcome: 'written', file: path.join(wM.a, 'CLAUDE.md'), shaAfter: sha256(Buffer.from(now)) }] });
    const rm1 = await ask(slugM);
    ok(rm1 && rm1.verdict === 'only-here', '★ a text that came out of a merge this folder has is not "newer"', rm1);

    // Setup closes: the one that runs is stopped, the rest is not asked, nothing is kept.
    const hung = [];
    for (const s of ['p-stop-1', 'p-stop-2', 'p-stop-3']) { const x = await mk(s); g(x.a, ['remote', 'set-url', 'origin', `https://127.0.0.1:${HANG_PORT}/${s}.git`]); hung.push(s); }
    let asked = 0;
    let first = null; const started = new Promise((r) => { first = r; });
    RI.__setRemoteCheckForTest({ onFetch: () => { asked++; first(); } });
    setNeedsFor(hung);
    const stop = new AbortController();
    const p = fetch(`http://127.0.0.1:${PORT}/api/setup/connect/sent`, { signal: stop.signal }).catch(() => 'gone');
    await started;
    const t0 = Date.now();
    stop.abort();
    ok(await p === 'gone', 'the page gives the request up');
    const { spawnStats } = await import('../src/brain/git-limit.js');
    while (spawnStats().active && Date.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 50));
    const took = Date.now() - t0;
    await new Promise((r) => setTimeout(r, 700));
    ok(asked === 1 && took < 5000 && spawnStats().active === 0, '★ Setup closed: the running question is stopped, no other project is asked', { asked, took, stats: spawnStats() });
    const left = execFileSync('ps', ['-axo', 'command'], { encoding: 'utf8' }).split('\n').filter((l) => l.includes(`https://127.0.0.1:${HANG_PORT}/`));
    ok(left.length === 0, '★ and no helper of git’s is left waiting on the silent server', left);
    // One of two that wait goes away: the other still gets its answer.
    const wJ = await mk('p-join');
    void wJ;
    RI.__setRemoteCheckForTest({});
    const args = { domain: 'work', project: 'p-join', folder: wJ.a, files: ['CLAUDE.md'] };
    const [j1, j2] = await Promise.all([RI.checkProjectRemote({ ...args, stop: () => true }), RI.checkProjectRemote(args)]);
    ok(j2.verdict === 'only-here', 'another window that still waits gets its answer', [j1, j2]);
    RI.__resetRemoteInstructionsForTest();
  }

  section('§7 — nothing asks: git, the credential helpers, ssh');
  {
    const bin = path.join(BASE, 'bin'); mkdirSync(bin, { recursive: true });
    const sshSaw = path.join(BASE, 'ssh-saw');
    writeFileSync(path.join(bin, 'ssh'), `#!/bin/sh\n{ echo "args: $*"; env; } > ${sshSaw}\nexit 255\n`); chmodSync(path.join(bin, 'ssh'), 0o755);
    const PATH0 = process.env.PATH; const SOCK0 = process.env.SSH_AUTH_SOCK;
    process.env.PATH = bin + path.delimiter + PATH0;
    process.env.SSH_ASKPASS = '/x/ask'; process.env.GIT_ASKPASS = '/x/ask'; process.env.DISPLAY = ':0';
    const askUrl = async (slug, url) => { RI.__resetRemoteInstructionsForTest(); const w = await mkWorld(slug, { initialText: '# Notes\n', localText: `# Notes\n\n${secCur(slug)}` }); g(w.a, ['remote', 'set-url', 'origin', url]); setNeedsFor([slug]); return (await getSent()).body.projects.find((p) => p.project === slug); };
    delete process.env.SSH_AUTH_SOCK;
    const r1 = await askUrl('p-ssh-quiet', 'git@example.invalid:me/x.git');
    const saw = existsSync(sshSaw) ? readFileSync(sshSaw, 'utf8') : '';
    ok(r1.verdict === 'unknown' && /-o BatchMode=yes/.test(saw) && /^SSH_ASKPASS_REQUIRE=never$/m.test(saw) && /^SSH_ASKPASS=$/m.test(saw) && /^GIT_ASKPASS=$/m.test(saw) && /^GCM_INTERACTIVE=never$/m.test(saw) && /^GIT_TERMINAL_PROMPT=0$/m.test(saw) && !/\/x\/ask|^DISPLAY=/m.test(saw), '★ ssh is told to ask nothing (BatchMode, no askpass, no display)', saw.slice(0, 300));
    ok(/ConnectTimeout=10/.test(saw) && /ServerAliveCountMax=2/.test(saw), 'ssh leaves a silent server by itself');
    rmSync(sshSaw, { force: true });
    mkdirSync(path.join(FAKE_HOME, '.ssh'), { recursive: true });
    writeFileSync(path.join(FAKE_HOME, '.ssh', 'config'), 'Host *\n  IdentityAgent "~/Library/Group Containers/2BUA8C4S2C.com.1password/t/agent.sock"\n');
    const r2 = await askUrl('p-ssh-1p', 'git@example.invalid:me/y.git');
    ok(r2.verdict === 'unknown' && !existsSync(sshSaw), '★ an ssh agent known to ask each time (1Password): ssh is not started at all', r2);
    rmSync(path.join(FAKE_HOME, '.ssh', 'config'));
    symlinkSync('/x/com.maxgoedjen.Secretive.SecretAgent/socket.ssh', path.join(BASE, 'agent.sock'));
    ok(RI.sshAgentAsks({ HOME: FAKE_HOME, SSH_AUTH_SOCK: path.join(BASE, 'agent.sock') }) === true && RI.sshAgentAsks({ HOME: FAKE_HOME, SSH_AUTH_SOCK: '/tmp/ssh-x/agent.1' }) === false, 'an agent behind a link is seen; the plain ssh agent is used');
    process.env.PATH = PATH0; if (SOCK0 !== undefined) process.env.SSH_AUTH_SOCK = SOCK0;

    const H = (v) => `credential.helper\n${v}\0`;
    const U = 'https://github.com/me/x.git';
    const quiet = ['osxkeychain', 'cache --timeout 21600', 'store', 'manager', '/usr/local/share/gcm-core/git-credential-manager', '!/opt/homebrew/bin/gh auth git-credential', '!\'C:/Program Files/GitHub CLI/gh.exe\' auth git-credential', 'C:/Program\\ Files/Git/mingw64/bin/git-credential-manager.exe'];
    const loud = ['oauth', '/opt/homebrew/bin/git-credential-oauth', '!op run -- /x/store', '!f() { op read x; }; f', '1password', '!gh auth login', '!sh -c "x" store'];
    ok(quiet.every((v) => !RI.helperMayAsk(H(v), U)), 'helpers that can be told not to ask are used', quiet.filter((v) => RI.helperMayAsk(H(v), U)));
    ok(loud.every((v) => RI.helperMayAsk(H(v), U)), '★ a helper that opens a browser, or a script of its own, is not', loud.filter((v) => !RI.helperMayAsk(H(v), U)));
    ok(!RI.helperMayAsk('credential.https://gitlab.com.helper\noauth\0' + H('store'), U) && RI.helperMayAsk('credential.https://github.com.helper\noauth\0', U) && !RI.helperMayAsk(H('oauth') + 'credential.helper\n\0' + H('store'), U), 'a helper for another host does not count; an empty one forgets those before it');

    // For real: an https server that wants a sign-in.
    const key = path.join(BASE, 'k.pem'); const crt = path.join(BASE, 'c.pem');
    let tls = true;
    try { execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', crt, '-days', '2', '-subj', '/CN=127.0.0.1'], { stdio: 'ignore' }); } catch { tls = false; }
    if (!tls) console.log('  - no openssl here: the sign-in server is not tried');
    else {
      let hits = 0;
      const srv = https.createServer({ key: readFileSync(key), cert: readFileSync(crt) }, (q, r) => { hits++; r.writeHead(401, { 'WWW-Authenticate': 'Basic realm="x"' }); r.end(); });
      await new Promise((r) => srv.listen(0, '127.0.0.1', r));
      const askedF = path.join(BASE, 'asked');
      const askSh = path.join(BASE, 'ask.sh'); writeFileSync(askSh, `#!/bin/sh\necho "$0 $*" >> ${askedF}\necho x\n`); chmodSync(askSh, 0o755);
      const conf = (helper) => writeFileSync(path.join(FAKE_HOME, '.gitconfig'), `[http]\n\tsslVerify = false\n[core]\n\taskPass = ${askSh}\n[credential]\n\thelper = ${helper}\n`);
      const url = `https://127.0.0.1:${srv.address().port}/x.git`;
      conf('store');
      // Not execFileSync: the server that answers runs in this process.
      await new Promise((done) => execFile('git', ['ls-remote', url], { env: { ...GIT_ENV, GIT_CONFIG_GLOBAL: path.join(FAKE_HOME, '.gitconfig'), GIT_ASKPASS: askSh }, timeout: 20000 }, () => done()));
      ok(existsSync(askedF) && hits > 0, 'fixture: a plain git would ask here');
      rmSync(askedF, { force: true }); hits = 0;
      const s1 = await askUrl('p-401', url);
      ok(s1.verdict === 'unknown' && hits > 0 && !existsSync(askedF), '★ a server that wants a sign-in: nothing asks, no answer, no card', { s1, hits, asked: existsSync(askedF) });
      conf(askSh); hits = 0;
      const s2 = await askUrl('p-401-loud', url);
      ok(s2.verdict === 'unknown' && hits === 0 && !existsSync(askedF), '★ with a helper that cannot be told not to ask, the server is not asked', { s2, hits });
      srv.close();
      rmSync(path.join(FAKE_HOME, '.gitconfig'));
    }
    for (const u of ['\\\\server\\share\\x.git', '//server/share/x.git', 'file://server/share/x.git', 'file:////server/share/x.git']) ok(RI.isAllowedRemoteUrl(u) === false, 'another computer’s share is refused: ' + u);
    ok(RI.isAllowedRemoteUrl('/srv/x.git') && RI.isAllowedRemoteUrl('file:///srv/x.git'), 'a folder on this computer is asked');
    for (const k of ['SSH_ASKPASS', 'GIT_ASKPASS', 'DISPLAY']) delete process.env[k];
  }
} catch (err) {
  failed++;
  console.error(err);
} finally {
  for (const s of sockets) s.destroy();
  hangSrv.close();
  server.close();
  R.__setSetupDeps(null);
  rmSync(BASE, { recursive: true, force: true });
}

console.log(`\n${failed ? '✗' : '✓'} test-remote-instructions: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
