/**
 * Two computers with real git for the suites of a start (v4.26.0, P5): lane-world.mjs (Backup, the fast lane, a bare local
 * repository) and start-world.mjs (a fake home with agent apps, the list, the real Setup installer), one folder each.
 * Invented data only. Import this BEFORE any src/ module.
 */
import * as lw from './lane-world.mjs';
import { enter, load, makeDirs } from './start-world.mjs';

export { lw };
let n = 0;
/** One more computer on `remote`. `connect`: 'push' for the first, 'pull' for the others, null for none. */
export async function computer(remote, connect) {
  const w = makeDirs(`git${n}`);
  const id = `${++n}`.repeat(6).slice(0, 6);
  const c = lw.makeComputer(`s${n}`, remote, { id });
  // One user-data folder and one knowledge folder for both helpers.
  Object.assign(w, { UD: c.userData, DOM: c.domainsDir });
  c.w = w;
  c.m = await load(w);
  await use(c);
  if (connect) { await lw.connect(c, connect); await use(c); }
  return c;
}
export async function use(c) { enter(c.w); lw.activate(c); c.m.seams(); return c; }
/** The looks at Backup as the route hands them in. */
export const deps = (c, more = {}) => c.m.deps({ sentBefore: lw.sync.sentBefore, heldByBackup: lw.sync.heldByBackup, ...more });

export async function start(c, list, more = {}) {
  await use(c);
  const s = await c.m.send(list, { deps: deps(c, more) });
  const r = await c.m.RUN.startRun(s.snapshot, deps(c, more));
  if (!r.ok) throw new Error(`not started: ${r.reason}`);
  await c.m.RUN.startSettled(r.runId);
  return r.runId;
}
export async function undo(c, runId, more = {}) { await use(c); return c.m.UNDO.undoRun(runId, deps(c, more)); }

/** Back up now, saying yes to every question about deletions. → {ok, r} | {ok:false, code, message} */
export async function backUp(c) {
  await use(c);
  const yes = [];
  for (let i = 0; ; i++) {
    try { return { ok: true, r: (await lw.sync.sync({ confirmDeletions: yes })).pushResult }; } catch (e) {
      const token = e.curatorSyncDetails && e.curatorSyncDetails.confirmToken;
      if (!token || i > 2) return { ok: false, code: e.curatorSyncCode, message: String(e.message).slice(-300) };
      yes.push(token);
    }
  }
}
/** The files of a branch on "GitHub", or of a commit here. */
export const onGitHub = (remote, ref = 'main') => { try { return lw.git(['ls-tree', '-r', '--name-only', ref], { gitDir: remote }).split('\n').filter(Boolean); } catch { return []; } };
export const commits = (remote, ref = 'main') => Number(lw.git(['rev-list', '--count', ref], { gitDir: remote }).trim());
