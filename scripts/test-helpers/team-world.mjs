/**
 * v4.19.0 — simulated PEOPLE for the Team project store suites: one user-data
 * folder and one knowledge folder per computer, and a stand-in for the
 * transport that does only what S-API.md §2 says T does (the branch of each
 * computer in memory; copies and index.json on disk). No network, no git, no
 * real data; everything lives under os.tmpdir() and is removed at exit.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT, mod } from './orchestration-world.mjs';

export { ROOT, mod };
export const sha = (b) => createHash('sha256').update(b).digest('hex');
export const tick = () => new Promise((r) => setTimeout(r, 3));
export const REPO = 'acme-demo/search-team';

export async function makeTeamWorld(tag) {
  const TMP = mkdtempSync(path.join(os.tmpdir(), `curator-${tag}-`));
  process.on('exit', () => { try { if (path.dirname(TMP) === os.tmpdir()) rmSync(TMP, { recursive: true, force: true }); } catch { /* best effort */ } });
  process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'none-ud');
  process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'none-dom');
  process.env.CURATOR_NO_OPEN = '1';
  mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR); mkdirSync(process.env.CURATOR_TEST_DOMAINS_DIR);
  const paths = await import(mod('src/brain/paths.js'));
  const config = await import(mod('src/brain/config.js'));
  const WS = await import(mod('src/brain/working-state.js'));
  // The name macOS gives this computer is read for an agent's label: the same one on every computer a suite runs on.
  (await import(mod('src/brain/computers.js'))).__setOsNameForTest(() => 'Ana’s MacBook Pro');
  const TR = await import(mod('src/brain/team-record.js'));
  const TV = await import(mod('src/brain/team-view.js'));
  /** The repository: "u200/1a2b3c4d" → { files, commit, sentAt }. Plus what GitHub would say. */
  const hub = { branches: {}, says: {} };
  const computers = [];

  async function computer(who, hostname, installId) {
    const n = computers.length + 1;
    const c = { who, hostname, ud: path.join(TMP, `c${n}`, 'userdata'), dom: path.join(TMP, `c${n}`, 'domains'), id: TV.newComputerId(), label: hostname.split('.')[0] };
    mkdirSync(c.ud, { recursive: true }); mkdirSync(c.dom, { recursive: true });
    if (installId) writeFileSync(path.join(c.ud, '.curator-install-id'), installId);
    computers.push(c);
    await on(c, () => { c.machine = WS.machineId(); });
    return c;
  }
  /** Everything inside runs AS that computer. Never nested, always awaited. */
  async function on(c, fn) {
    paths.__setUserDataDirOverride(c.ud); config.__setDomainsDirOverride(c.dom); WS.__setHostnameForTest(c.hostname); WS.__resetInstallIdCache(); WS.__resetProjectNamesMemo();
    await tick();
    return fn();
  }
  function domain(c, slug) {
    mkdirSync(path.join(c.dom, slug, 'wiki'), { recursive: true });
    writeFileSync(path.join(c.dom, slug, 'CLAUDE.md'), `# ${slug}\n`);
    writeFileSync(path.join(c.dom, slug, 'wiki', 'index.md'), '# Index\n');
  }
  async function project(c, d, p, scopes = []) {
    domain(c, d);
    await on(c, async () => {
      await WS.createProject(d, p, {});
      for (const s of scopes) await WS.saveWorkingState(d, { project: p, scope: s, headline: `start ${s}`, nowState: 'Ready.', harness: s });
    });
  }
  /** T's send: the whole branch, or nothing when the bytes are the same. */
  async function send(c, { noteId = true } = {}) {
    return on(c, async () => {
      const list = (await WS.listTeamProjects()).filter((p) => p.repo === REPO);
      if (noteId) for (const p of list) await WS.noteTeamComputer(p.domain, p.project, { id: c.id });
      const b = await WS.buildTeamBranch({ repo: REPO, person: c.who.id, computer: { id: c.id, name: c.label }, appVersion: '4.19.0' });
      if (!b.ok) return b;
      const commit = createHash('sha1').update(JSON.stringify(b.files)).digest('hex');
      const key = `u${c.who.id}/${c.id}`;
      const cur = hub.branches[key];
      if (cur && cur.commit === commit) return { ...b, sent: false };
      hub.branches[key] = { files: Object.fromEntries(b.files.map((f) => [f.path, f.text])), commit, sentAt: new Date().toISOString() };
      hub.says[key] = { ...hub.says[key], verified: true, login: c.who.login };
      return { ...b, sent: true };
    });
  }
  /** T's receive: copies first, then the index. `held` and `unverified` come from hub.says. */
  function receive(c) {
    const rk = TV.teamRepoKey(REPO);
    const root = path.join(c.ud, '.team');
    const idxFile = path.join(root, 'index.json');
    let prev = {};
    try { prev = JSON.parse(readFileSync(idxFile, 'utf8')).repos[rk].branches; } catch { prev = {}; }
    const branches = {};
    for (const [name, b] of Object.entries(hub.branches)) {
      const s = hub.says[name] || { verified: false, login: null };
      // A removed person's copy stays the one of `removed[].until` (S-API §2.2).
      if (s.frozen && prev[name]) { branches[name] = prev[name]; continue; }
      if (s.held) { if (prev[name]) branches[name] = { ...prev[name], held: s.held }; else branches[name] = { commit: null, verified: false, login: s.login, held: s.held }; continue; }
      const dir = path.join(root, 'cache', rk, ...name.split('/'));
      rmSync(dir, { recursive: true, force: true });
      for (const [rel, text] of Object.entries(b.files)) { const f = path.join(dir, ...rel.split('/')); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, text); }
      branches[name] = { commit: b.commit, verified: s.verified, everVerified: s.verified || (prev[name] || {}).everVerified === true, login: s.login, sentAt: b.sentAt, receivedAt: new Date().toISOString(), newer: s.newer === true, held: null };
    }
    mkdirSync(root, { recursive: true });
    writeFileSync(idxFile, JSON.stringify({ v: 1, repos: { [rk]: { repo: REPO, checkedAt: new Date().toISOString(), branches } } }));
  }
  /** Everybody sends, then everybody reads. */
  async function round(...cs) {
    const list = cs.length ? cs : computers;
    for (const c of list) await send(c);
    for (const c of list) receive(c);
  }
  return { TMP, WS, TR, TV, hub, computers, computer, on, domain, project, send, receive, round, mod };
}

/** Every file below a folder → "rel sha256" lines: one string to compare. */
export function fingerprint(dir) {
  const out = [];
  const walk = (d, rel) => { for (const n of readdirSync(d).sort()) { const f = path.join(d, n); if (statSync(f).isDirectory()) walk(f, `${rel}${n}/`); else out.push(`${rel}${n} ${sha(readFileSync(f))}`); } };
  walk(dir, '');
  return out.join('\n');
}

export const ANA = { id: 100, login: 'ana-demo', name: 'Ana Kos' };
export const BEN = { id: 200, login: 'ben-demo', name: 'Ben Ito' };
export const CARA = { id: 300, login: 'cara-demo', name: 'Cara Lund' };

/** Ana (Claude Code, Codex) starts; Ben (Codex, OpenCode) joins. Returns what the suites need. */
export async function anaAndBen(tag, { cara = false, handoffs = true } = {}) {
  const W = await makeTeamWorld(tag);
  const ana = await W.computer(ANA, 'anabook-k7.local', 'a1a1a1a1');
  const ben = await W.computer(BEN, 'benpad-x9', 'b2b2b2b2');
  await W.project(ana, 'code', 'ticket-search', ['claude-code', 'codex']);
  await W.project(ben, 'work', 'their-search', ['codex', 'opencode']);
  const A = { d: 'code', p: 'ticket-search', plan: `claude-code/${ana.machine}`, codex: `codex/${ana.machine}` };
  const B = { d: 'work', p: 'their-search', codex: `codex/${ben.machine}`, opencode: `opencode/${ben.machine}` };
  const started = await W.on(ana, () => W.TR.startTeam(A.d, A.p, { repo: REPO, me: ANA, name: 'ticket-search', planner: A.plan, expect: 0 }));
  if (!started.ok) throw new Error(`start: ${JSON.stringify(started)}`);
  const join = (c, o) => W.on(c, () => W.TR.joinTeam(o.d, o.p, { repo: REPO, key: started.key, me: c.who, name: 'ticket-search', ownerName: ANA.name, handoffs, expect: 0 }));
  const jb = await join(ben, B);
  if (!jb.ok) throw new Error(`join: ${JSON.stringify(jb)}`);
  let car = null; let C = null;
  if (cara) {
    car = await W.computer(CARA, 'caramac-q3', 'c3c3c3c3');
    await W.project(car, 'jobs', 'search', ['antigravity']);
    C = { d: 'jobs', p: 'search', anti: `antigravity/${car.machine}` };
    const jc = await join(car, C);
    if (!jc.ok) throw new Error(`join: ${JSON.stringify(jc)}`);
  }
  await W.round();
  const spec = async (text, extra = {}) => W.on(ana, async () => {
    const o = await W.WS.readOrchestration(A.d, A.p);
    return W.WS.saveSpec(A.d, A.p, { scope: 'claude-code', harness: 'claude-code', baseVersion: o.spec ? o.spec.version : 0, text, ...extra });
  });
  const view = (c, o) => W.on(c, async () => (await W.WS.readTeam(o.d, o.p)).view);
  const ctx = (c, o, scope, extra = {}) => W.on(c, async () => (await W.WS.getProjectContext(o.d, o.p, { scope, ...extra })).orchestration);
  const answer = (c, o, task, ans, agent, { kind = 'build', text } = {}) => W.on(c, async () => {
    const v = (await W.WS.readTeam(o.d, o.p)).view;
    const a = v.asked.find((x) => x.task === task && x.kind === kind);
    return W.TR.answerTask(o.d, o.p, { task, kind, answer: ans, agent, text: text || (a && a.text) });
  });
  return { W, ana, ben, car, A, B, C, key: started.key, join, spec, view, ctx, answer };
}
