#!/usr/bin/env node
/**
 * OFFLINE — presence events stay for two minutes so another reader (glance, all-projects)
 * never swallows them before Home asks. Each page plays an event once itself by its key.
 *
 *   §1 keepMoved / movedNow: same event holds one, gone after 2 minutes, at most 50 newest first, copies returned.
 *   §2 route + glance(): a save that moves a task, glance() reads first, GET /api/presence still names the event;
 *      a second read names it again with the same `at`.
 */
import http from 'node:http';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter, mod } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('presence-events');
const HOME = path.join(W.TMP, 'home');
mkdirSync(HOME, { recursive: true });
Object.assign(process.env, {
  CURATOR_TEST_SETUP_HOME: HOME,
  CURATOR_TEST_INSTALL_HOME: HOME,
  CURATOR_TEST_LOG_FALLBACK_DIR: W.USER_DATA,
  CURATOR_NO_FOLDER_WATCH: '1',
});
globalThis.fetch = async () => { throw new Error('no network'); };

const C = await import(mod('src/routes/computers.js'));
const CFG = await import(mod('src/brain/config.js'));
const G = await import(mod('src/brain/glance.js'));
const ov = await import(mod('src/brain/orchestration-view.js'));
const SUP = await import(mod('src/routes/setup.js'));
SUP.__setSetupHomeOverride(HOME);

section('§1 keepMoved and movedNow');
{
  const t0 = 1_700_000_000_000;
  const at0 = new Date(t0).toISOString();
  const ev = { kind: 'task-moved', at: at0, from: 'codex/m1', to: 'claude-code/m1', id: 'T-001' };

  const first = C.keepMoved([ev], t0);
  ok(first.length === 1 && first[0].kind === 'task-moved' && first[0].at === at0 && first[0].id === 'T-001',
    'keepMoved stores the event and returns it', first);

  const again = C.keepMoved([{ ...ev }], t0 + 1000);
  ok(again.length === 1 && again[0].at === at0, 'keepMoved twice with the same event holds one', again);

  // Returned array holds copies, not the internal objects.
  again[0].id = 'MUTATED';
  const copyCheck = C.movedNow(t0 + 1000);
  ok(copyCheck.length === 1 && copyCheck[0].id === 'T-001', 'movedNow returns copies', copyCheck);

  ok(C.movedNow(t0 + C.BACKED_UP_WINDOW_MS).length === 1, 'still held at the 2-minute edge');
  ok(C.movedNow(t0 + C.BACKED_UP_WINDOW_MS + 1).length === 0, 'gone after 2 minutes');

  // At most 50, newest first.
  const t1 = t0 + 10 * 60 * 1000;
  const many = Array.from({ length: 65 }, (_, i) => ({
    kind: 'task-moved',
    at: new Date(t1 - (64 - i) * 1000).toISOString(),
    from: 'codex/m1',
    to: 'claude-code/m1',
    id: `T-${String(i + 1).padStart(3, '0')}`,
  }));
  const kept = C.keepMoved(many, t1);
  ok(kept.length === 50, 'at most 50 events are held', kept.length);
  ok(kept[0].id === 'T-065' && kept[49].id === 'T-016', 'newest first, oldest beyond 50 dropped', [kept[0].id, kept[49].id]);
  const ordered = kept.every((e, i) => i === 0 || Date.parse(kept[i - 1].at) >= Date.parse(e.at));
  ok(ordered, 'every pair is ordered newest first');

  // Switching the knowledge folder clears held events so folder A never leaks into folder B.
  const otherDomains = path.join(W.TMP, 'domains-other');
  mkdirSync(otherDomains, { recursive: true });
  CFG.__setDomainsDirOverride(otherDomains);
  try {
    ok(C.movedNow(t1).length === 0, 'switching domains dir clears held events');
  } finally {
    CFG.__setDomainsDirOverride(W.DOMAINS);
  }

  // Drain synthetic events before the live route check.
  ok(C.movedNow(t1 + C.BACKED_UP_WINDOW_MS + 1).length === 0, 'synthetic events drained after window');
}

section('§2 glance() reads first, GET /api/presence still carries the event');
{
  const D = 'code';
  const P = 'app';
  W.makeDomain(D);
  await W.WS.createProject(D, P, {});
  const M = W.WS.machineId();
  const ORCH = `claude-code/${M}`;
  const WORKER = `codex/${M}`;

  await W.WS.saveWorkingState(D, { project: P, scope: 'claude-code', headline: 'orch ready', nowState: 'planning' });
  await W.WS.saveWorkingState(D, { project: P, scope: 'codex', headline: 'worker ready', nowState: 'idle' });
  const on = await W.WS.setOrchestration(D, P, { on: true, orchestrator: ORCH, excluded: [], expect: 0 });
  ok(on.ok === true, 'orchestration turned on', on);
  const spec = `# Spec: Demo\n\n## Goal\nShip it.\n\n## Tasks\n- [ ] T-001 First | status: todo | by: ${WORKER}\n`;
  const sp = await W.WS.saveSpec(D, P, { scope: 'claude-code', text: spec, baseVersion: 0 });
  ok(sp.ok === true && sp.version === 1, 'Spec saved assigning T-001 to worker', sp);

  ov.__resetPresenceEventsForTest();
  G.__resetGlance();
  C.invalidatePresence();

  const rep = await W.WS.saveWorkingState(D, {
    project: P, scope: 'codex', headline: 'started T-001', nowState: 'working',
    tasks: [{ id: 'T-001', state: 'in-progress' }],
  });
  ok(rep.ok === true, 'worker save moves T-001 to in-progress', rep);

  const express = (await import('express')).default;
  const app = express();
  app.use('/api/presence', C.presenceRouter);
  const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const get = (url) => new Promise((resolve, reject) => {
    const rq = http.request(origin + url, { method: 'GET' }, (rs) => {
      let t = '';
      rs.on('data', (d) => { t += d; });
      rs.on('end', () => resolve({ status: rs.statusCode, body: JSON.parse(t) }));
    });
    rq.on('error', reject);
    rq.end();
  });

  try {
    const gl = await G.glance();
    ok(gl.ok === true, 'glance() read first', gl.ok);
    ok(C.__presenceCacheHeld() === true, 'presence cache is now held by glance()');

    const r1 = await get('/api/presence');
    const e1 = (r1.body.events || []).find((e) => e.kind === 'task-moved' && e.id === 'T-001');
    ok(r1.status === 200 && !!e1 && e1.from === WORKER && e1.to === ORCH,
      'GET /api/presence after glance() still names the task-moved event', r1.body.events);

    const r2 = await get('/api/presence');
    const e2 = (r2.body.events || []).find((e) => e.kind === 'task-moved' && e.id === 'T-001');
    ok(r2.status === 200 && !!e2 && e2.at === e1.at,
      'a second GET /api/presence names it again with the same at', { first: e1, second: e2 });

    C.invalidatePresence();
    const r3 = await get('/api/presence');
    const e3 = (r3.body.events || []).find((e) => e.kind === 'task-moved' && e.id === 'T-001');
    ok(r3.status === 200 && !!e3 && e3.at === e1.at,
      'a cache-miss GET /api/presence still names it with the same at', { first: e1, third: e3 });
  } finally {
    await new Promise((r) => server.close(r));
  }
}

section('§3 movedAt counts only assignee or reviewer, and done reports for in-review+done');
{
  const D = 'code';
  const M = W.WS.machineId();
  const ORCH = `claude-code/${M}`;
  const DONE_WORKER = `claude-desktop/${M}`;
  const OTHER = `opencode/${M}`;

  // (a) Assignee reports done with PR on merge: you task -> state is in-review with t.done, movedAt IS set.
  const P1 = 'moved-done';
  await W.WS.createProject(D, P1, {});
  await W.WS.saveWorkingState(D, { project: P1, scope: 'claude-code', headline: 'orch', nowState: 'planning' });
  await W.WS.saveWorkingState(D, { project: P1, scope: 'claude-desktop', headline: 'ready', nowState: 'idle' });
  await W.WS.setOrchestration(D, P1, { on: true, orchestrator: ORCH, excluded: [], expect: 0 });
  await W.WS.saveSpec(D, P1, {
    scope: 'claude-code',
    text: `# Spec: Done\n\n## Goal\nShip.\n\n## Tasks\n- [ ] T-004 Finish | status: in-progress | by: ${DONE_WORKER} | merge: you\n`,
    baseVersion: 0,
  });
  await new Promise((r) => setTimeout(r, 5));
  await W.WS.saveWorkingState(D, {
    project: P1, scope: 'claude-desktop', headline: 'finished T-004', nowState: 'idle',
    tasks: [{ id: 'T-004', state: 'done', pr: '#12' }],
  });

  // (b) Non-assignee / non-reviewer reports T-005 in-progress -> movedAt stays absent.
  const P2 = 'moved-other';
  await W.WS.createProject(D, P2, {});
  await W.WS.saveWorkingState(D, { project: P2, scope: 'claude-code', headline: 'orch', nowState: 'planning' });
  await W.WS.saveWorkingState(D, { project: P2, scope: 'antigravity', headline: 'ready', nowState: 'idle' });
  await W.WS.saveWorkingState(D, { project: P2, scope: 'opencode', headline: 'other', nowState: 'idle' });
  await W.WS.setOrchestration(D, P2, { on: true, orchestrator: ORCH, excluded: [], expect: 0 });
  await W.WS.saveSpec(D, P2, {
    scope: 'claude-code',
    text: `# Spec: Other\n\n## Goal\nShip.\n\n## Tasks\n- [ ] T-005 Build | status: in-progress | by: antigravity/${M}\n`,
    baseVersion: 0,
  });
  await new Promise((r) => setTimeout(r, 5));
  await W.WS.saveWorkingState(D, {
    project: P2, scope: 'opencode', headline: 'mentions T-005', nowState: 'working',
    tasks: [{ id: 'T-005', state: 'in-progress' }],
  });

  // (c) Named reviewer reports on T-006 in-review -> movedAt IS set.
  const P3 = 'moved-rev';
  await W.WS.createProject(D, P3, {});
  await W.WS.saveWorkingState(D, { project: P3, scope: 'claude-code', headline: 'orch', nowState: 'planning' });
  await W.WS.saveWorkingState(D, { project: P3, scope: 'cursor', headline: 'ready', nowState: 'idle' });
  await W.WS.saveWorkingState(D, { project: P3, scope: 'opencode', headline: 'reviewer', nowState: 'idle' });
  await W.WS.setOrchestration(D, P3, { on: true, orchestrator: ORCH, excluded: [], expect: 0 });
  await W.WS.saveSpec(D, P3, {
    scope: 'claude-code',
    text: `# Spec: Rev\n\n## Goal\nShip.\n\n## Tasks\n- [ ] T-006 Review | status: in-review | by: cursor/${M} | review: ${OTHER}\n`,
    baseVersion: 0,
  });
  await new Promise((r) => setTimeout(r, 5));
  await W.WS.saveWorkingState(D, {
    project: P3, scope: 'opencode', headline: 'reviewed T-006', nowState: 'working',
    tasks: [{ id: 'T-006', state: 'in-review' }],
  });

  const res = await ov.presenceOrchestration(Date.now());
  const doneTask = res.agents.get(DONE_WORKER) && res.agents.get(DONE_WORKER).task;
  const otherTask = res.agents.get(`antigravity/${M}`) && res.agents.get(`antigravity/${M}`).task;
  const revTask = res.agents.get(`cursor/${M}`) && res.agents.get(`cursor/${M}`).task;
  ok(!!doneTask && doneTask.id === 'T-004' && doneTask.state === 'in-review' && typeof doneTask.movedAt === 'string' && Number.isFinite(Date.parse(doneTask.movedAt)),
    'assignee done report on merge:you task sets movedAt when state is in-review + done', doneTask);
  ok(!!otherTask && otherTask.id === 'T-005' && !otherTask.movedAt,
    'report from non-assignee/non-reviewer does not set movedAt', otherTask);
  ok(!!revTask && revTask.id === 'T-006' && typeof revTask.movedAt === 'string' && Number.isFinite(Date.parse(revTask.movedAt)),
    'named reviewer report sets movedAt', revTask);
}

done('test-presence-events');
