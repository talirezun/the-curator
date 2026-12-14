#!/usr/bin/env node
/**
 * v4.18.0 — ORCHESTRATION OVER THE FAST LANE (integration). Two simulated
 * computers with REAL git (scripts/test-helpers/lane-world.mjs; every "GitHub"
 * a local bare repository, no network), the lane on at both:
 *
 *   §1 the seams are wired: a worker's folder that only the lane cache holds is
 *      an agent of the project on the orchestrator's computer (listing seam),
 *      so the Spec may assign it a task (no invalid-assignee).
 *   §2 the Spec rides the lane, the owner's record rides Backup: before
 *      project.json arrives the worker's computer reads orchestration OFF (a
 *      Spec alone never turns it on, audit M3); once Backup brought the record
 *      it reads ON (source 'project') with the Spec read via 'lane'.
 *   §3 a report rides back: the worker's save with `tasks` moves its task on the
 *      orchestrator's board after one tick each way (report via 'lane').
 *   §4 presence: the other computer's route is 'lane' with its laneAt; a lane
 *      report fires ONE `arrived` event, never replayed by a second read; the
 *      lane off → route 'backup', no laneAt.
 *   §5 How it travels (laneTravelSeam): lane {on, state} and the other
 *      computer's arrival by its NAME.
 *   §6 the lane off at the worker's computer (cache cleared): orchestration
 *      stays ON (the owner's record came by Backup), the Spec read from the folder.
 */
import * as W from './test-helpers/lane-world.mjs';

let passed = 0, failed = 0;
function ok(cond, msg, detail) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); return; }
  failed++;
  console.log(`  ✗ ${msg}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 800) : ''}`);
}
const section = (t) => console.log(`\n${t}`);
const { ws } = W;
const ov = await import('../src/brain/orchestration-view.js');

const D = 'curator';
const P = 'app';

try {
  const remote = W.makeRemote();
  const A = W.makeComputer('a', remote, { id: 'aaaa01' });
  const B = W.makeComputer('b', remote, { id: 'bbbb01' });
  W.activate(A); W.seedDomain(A, D);
  await W.connect(A, 'push');
  await W.publish(A, 'Mac Alpha');
  W.activate(A); await ws.createProject(D, P, {});
  W.activate(A); await W.sync.push();
  await W.connect(B, 'pull');
  await W.publish(B, 'Mac Beta');
  W.activate(B); await W.sync.sync();
  W.activate(A); await W.sync.sync();
  await W.enable(A); await W.enable(B);

  const ORCH = `claude-code/${A.machine}`;
  const WORKER = `codex/${B.machine}`;

  section('§1 the listing seam: a worker only the lane knows is an agent');
  await W.save(A, D, 'claude-code', 'alpha', 1, { project: P });
  await W.save(B, D, 'codex', 'beta', 1, { project: P });
  await W.tick(B); await W.tick(A);
  W.activate(A);
  const agentsA = await ws.listProjectAgents(D, P, {});
  ok(agentsA.some((a) => a.agent === WORKER), 'A lists B\'s codex folder (lane cache only) as an agent of the project', agentsA.map((a) => a.agent));
  const on = await ws.setOrchestration(D, P, { on: true, orchestrator: ORCH, excluded: [], expect: 0 });
  ok(on.ok === true, 'the app turns orchestration on at A', on);
  const SPEC = `# Spec: Demo\n\n## Goal\nShip it.\n\n## Tasks\n- [ ] T-001 First | status: todo | by: ${WORKER}\n- [ ] T-002 Second | status: todo | by: ${ORCH} | needs: T-001\n`;
  const sp = await ws.saveSpec(D, P, { scope: 'claude-code', text: SPEC, baseVersion: 0 });
  ok(sp.ok === true && sp.version === 1, 'save_spec at A assigns T-001 to B\'s agent (no invalid-assignee)', sp);

  section('§2 the Spec reaches B by the lane');
  await W.tick(A); await W.tick(B);
  W.activate(B);
  const oB0 = await ws.readOrchestration(D, P);
  ok(oB0.on === false && oB0.spec === null, 'before Backup brings the owner\'s record, B reads OFF: a Spec alone never turns it on (audit M3)', { on: oB0.on, source: oB0.source });
  W.activate(A); await W.sync.sync(); W.activate(B); await W.sync.sync();
  await W.save(A, D, 'claude-code', 'alpha', 2, { project: P });
  const sp2 = await ws.saveSpec(D, P, { scope: 'claude-code', text: SPEC, baseVersion: 1 });
  ok(sp2.ok === true && sp2.version === 2, 'A saves Spec v2 after Backup (only the lane carries it)', sp2);
  await W.tick(A); await W.tick(B);
  W.activate(B);
  const oB = await ws.readOrchestration(D, P);
  ok(oB.on === true && oB.source === 'project' && oB.orchestrator === ORCH, 'with the owner\'s record from Backup, B reads orchestration ON (source project)', { on: oB.on, source: oB.source, orch: oB.orchestrator, err: oB.error, notice: oB.notice });
  ok(oB.spec && oB.spec.via === 'lane' && oB.spec.version === 2, '…its newest Spec (v2) read through the ONE read chokepoint (via lane)', oB.spec && { via: oB.spec.via, version: oB.spec.version });
  const tbB = await ws.readTaskBoard(D, P);
  ok(tbB.board && tbB.board.tasks.some((t) => t.id === 'T-001' && t.by === WORKER && t.state === 'todo'), 'B\'s board holds T-001 (To do, assigned to B\'s codex)', tbB.board && tbB.board.tasks);

  section('§3 the worker\'s report reaches A by the lane');
  W.activate(B);
  const rep = await ws.saveWorkingState(D, { project: P, scope: 'codex', headline: 'beta started T-001', nowState: 'working', tasks: [{ id: 'T-001', state: 'in-progress' }] });
  ok(rep.ok === true, 'B\'s worker saves with tasks', rep.ok ? '' : rep);
  await W.tick(B); await W.tick(A);
  W.activate(A);
  const tbA = await ws.readTaskBoard(D, P);
  const t1 = tbA.board && tbA.board.tasks.find((t) => t.id === 'T-001');
  ok(t1 && t1.state === 'in-progress' && t1.source === 'report', 'A\'s board moves T-001 to In progress from B\'s report', t1);
  ok(tbA.reports.some((r) => r.agent === WORKER && r.via === 'lane'), '…a report read via the lane', tbA.reports.map((r) => ({ agent: r.agent, via: r.via })));
  const payload = await ov.tasksPayload(D, P);
  const pt = payload.tasks.find((t) => t.id === 'T-001');
  ok(payload.on === true && pt && pt.state === 'in-progress' && pt.handoff && pt.handoff.agent === WORKER && pt.handoff.route.via === 'lane',
    'GET …/tasks at A: T-001 In progress, its handoff {agent, route via lane}', pt);

  section('§4 presence: route lane, ONE arrived event');
  W.activate(A);
  ov.__resetPresenceEventsForTest();
  const p1 = await ov.presenceOrchestration(Date.now());
  ok(p1.lane && p1.lane.on === true && p1.lane.machines[B.machine], 'lane facts: on, B\'s machine arrived', p1.lane);
  const lf = ov.laneFactForComputer([B.machine], p1.lane);
  ok(lf.route === 'lane' && typeof lf.laneAt === 'string', 'laneFactForComputer(B) → route lane + laneAt', lf);
  ok(ov.laneFactForComputer([B.machine], { on: false, machines: {} }).route === 'backup', 'lane off → backup, no laneAt');
  const arrived = p1.events.filter((e) => e.kind === 'arrived' && e.id === 'T-001');
  ok(arrived.length === 1 && arrived[0].from === WORKER && arrived[0].to === ORCH, 'ONE arrived event for B\'s report (from the worker to the orchestrator)', p1.events);
  ok(!p1.events.some((e) => e.kind === 'task-moved' && e.id === 'T-001'), '…and no second task-moved for the same report', p1.events);
  const p2 = await ov.presenceOrchestration(Date.now());
  ok(!p2.events.some((e) => e.kind === 'arrived'), 'a second read never replays it', p2.events);

  section('§5 How it travels: laneTravelSeam');
  W.activate(A);
  const so = await import('../src/routes/setup-overview.js');
  const lt = await so.laneTravelSeam();
  // B's name as this computer's one naming function gives it (the world's computer files).
  const bName = (await ov.namesFor([{ agent: WORKER }])).get(WORKER).computer;
  ok(lt.on === true && lt.state === 'ok' && Object.keys(lt.byName).length === 1 && typeof lt.byName[bName] === 'string', `lane {on, state ok} and B by its name (${bName})`, { lt, bName });
  const wl = so.withLaneTravel({ others: [{ name: bName, asOf: null, via: 'backup' }, { name: 'A third computer', asOf: null, via: 'backup' }] }, lt);
  ok(wl.others[0].via === 'lane' && wl.others[0].laneAt === lt.byName[bName] && wl.lane.on === true, 'travel: B via lane with its laneAt', wl);
  ok(wl.others[1].via === 'backup' && wl.others[1].laneAt === null, 'a computer the lane did not bring stays via backup', wl.others[1]);

  section('§6 the lane off: every orchestration read is local again');
  W.activate(B);
  await W.lane.setFastLaneEnabled(false);
  W.laneRead.__resetLaneViewForTest();
  const oOff = await ws.readOrchestration(D, P);
  ok(oOff.on === true && oOff.source === 'project' && oOff.spec && oOff.spec.via === 'folder' && oOff.spec.version === 1, 'B with the lane off (cache cleared): still ON by the owner\'s record, the Spec Backup brought (v1, folder)', { on: oOff.on, source: oOff.source, spec: oOff.spec && { via: oOff.spec.via, v: oOff.spec.version } });
} catch (err) {
  failed++;
  console.log(`  ✗ the suite ran: ${err && err.stack ? err.stack : err}`);
} finally {
  W.cleanup();
}
console.log(`\n${failed ? '✗' : '✓'} test-orchestration-lane: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
