/**
 * v4.19.0 — the simulated people of team-world.mjs, with T's REAL transport
 * between them and the fake GitHub (scripts/fixtures/fake-github.js) instead of
 * the stand-in. One process plays every computer: `at(c, fn)` becomes that
 * computer, and forgets what the process knew, as another process would.
 * The clock is `N.clock` (ms); nothing sleeps.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { makeTeamWorld, mod, REPO, ANA, BEN, CARA } from './team-world.mjs';
import { makeFakeGithub } from '../fixtures/fake-github.js';

export { REPO, ANA, BEN, CARA, mod };

export async function makeTeamNet(tag, { cara = false, empty = false } = {}) {
  const W = await makeTeamWorld(tag);
  const N = { W, clock: Date.now(), T: await import(mod('src/brain/sharedbrain-team.js')), SB: await import(mod('src/brain/sharedbrain-config.js')) };
  const gh = makeFakeGithub({ now: () => N.clock });
  N.gh = gh;
  globalThis.fetch = gh.fetch;
  N.T.__setTeamDepsForTest({ now: () => N.clock, sleep: async (ms) => { N.clock += ms; } });
  const people = { 100: 'admin', 200: 'write', 300: 'write' };
  N.accounts = {}; N.tokens = {};
  for (const p of [ANA, BEN, CARA]) { N.accounts[p.id] = gh.account(p.id, p.login); N.tokens[p.id] = gh.token(N.accounts[p.id]); }
  N.repo = gh.repo(REPO, { people, empty });

  let last = null;
  /** Be computer `c`. The same computer twice in a row is the same process. */
  N.at = (c, fn, { restart = false } = {}) => W.on(c, async () => {
    if (last !== c || restart) { N.T.__resetTeamForTest(); last = c; }
    return fn();
  });
  N.connect = (c, { token = N.tokens[c.who.id], readOnly = false } = {}) => W.on(c, () => {
    const [owner, name] = REPO.split('/');
    N.SB.saveSharedBrain({
      id: c.conn || (c.conn = N.SB.newUuid()), label: 'Platform team', storage_type: 'github', github_repo_owner: owner, github_repo_name: name, github_pat: token, github_branch: 'main',
      fellow_id: N.SB.newUuid(), fellow_display_name: c.who.name, shared_domain: 'team', shared_brain_slug: 'platform', local_domains: [], enabled: true, ...(readOnly ? { read_only: true } : {}),
    });
  });
  const ana = await W.computer(ANA, 'anabook-k7.local', 'a1a1a1a1');
  const ben = await W.computer(BEN, 'benpad-x9', 'b2b2b2b2');
  await W.project(ana, 'code', 'ticket-search', ['claude-code', 'codex']);
  await W.project(ben, 'work', 'their-search', ['codex']);
  N.A = { d: 'code', p: 'ticket-search', plan: `claude-code/${ana.machine}`, codex: `codex/${ana.machine}` };
  N.B = { d: 'work', p: 'their-search', codex: `codex/${ben.machine}` };
  await N.connect(ana); await N.connect(ben);
  const st = await W.on(ana, () => W.TR.startTeam(N.A.d, N.A.p, { repo: REPO, me: ANA, name: 'ticket-search', planner: N.A.plan, expect: 0 }));
  if (!st.ok) throw new Error(JSON.stringify(st));
  N.key = st.key;
  N.join = (c, o) => W.on(c, () => W.TR.joinTeam(o.d, o.p, { repo: REPO, key: N.key, me: c.who, name: 'ticket-search', ownerName: ANA.name, handoffs: true, expect: 0 }));
  const jb = await N.join(ben, N.B);
  if (!jb.ok) throw new Error(JSON.stringify(jb));
  if (cara) {
    N.cara = await W.computer(CARA, 'caramac-q3', 'c3c3c3c3');
    await W.project(N.cara, 'jobs', 'search', ['antigravity']);
    N.C = { d: 'jobs', p: 'search' };
    await N.connect(N.cara);
    await N.join(N.cara, N.C);
  }
  Object.assign(N, { ana, ben });
  N.send = (c, o) => N.at(c, () => N.T.teamSend(REPO, o));
  // GitHub lists a push about a second after it happened (measured), so a moment passes first.
  N.check = (c, o) => { N.clock += 2000; return N.at(c, () => N.T.teamCheck(REPO, o)); };
  N.tick = (c) => { N.clock += 2000; return N.at(c, () => N.T.teamTick()); };
  N.later = (ms = 61000) => { N.clock += ms; };
  /** Everybody's tick, twice: who sends first is read by the others in the second round. */
  N.round = async () => { N.later(); const cs = [ana, ben, N.cara].filter(Boolean); for (const c of cs) await N.tick(c); for (const c of cs) await N.check(c); };
  N.view = (c, o) => N.at(c, async () => (await W.WS.readTeam(o.d, o.p)).view);
  N.idOf = (c) => N.at(c, async () => (await N.T.teamComputer(REPO)).id);
  N.refOf = async (c) => `refs/heads/curator-team/u${c.who.id}/${await N.idOf(c)}`;
  N.index = (c) => JSON.parse(readFileSync(path.join(c.ud, '.team', 'index.json'), 'utf8'));
  N.entry = async (c, of) => Object.values(N.index(c).repos)[0].branches[`u${of.who.id}/${await N.idOf(of)}`];
  N.spec = (text) => N.at(ana, async () => {
    const o = await W.WS.readOrchestration(N.A.d, N.A.p);
    return W.WS.saveSpec(N.A.d, N.A.p, { scope: 'claude-code', harness: 'claude-code', baseVersion: o.spec ? o.spec.version : 0, text });
  });
  return N;
}

/** Every file below `dir` with its inode and change time: equal strings mean nothing was written, not even the same bytes. */
export function stamps(dir) {
  const out = [];
  const walk = (d) => { for (const n of readdirSync(d).sort()) { const f = path.join(d, n); const s = statSync(f, { bigint: true }); out.push(`${f} ${s.ino} ${s.mtimeNs} ${s.ctimeNs}`); if (s.isDirectory()) walk(f); } };
  walk(dir);
  return out.join('\n');
}
