#!/usr/bin/env node
/**
 * v4.18.0 — THE FAST LANE, end to end with REAL git (scripts/test-helpers/lane-world.mjs:
 * simulated computers, each with its own user-data folder, knowledge folder and
 * sync git folder; every "GitHub" a local bare repository; no network).
 *
 *   §1  pure rules: lane names, reserved and Windows names, tree paths, install ids,
 *       the git version gate, deletion records.
 *   §2  two computers taking turns: B reads A's newest handoff from the lane
 *       (current.via 'lane', lane.from/sentAt for the route mark), A reads B's;
 *       Backup's work tree, index, HEAD, main, FETCH_HEAD and origin/main are
 *       byte-identical across every lane tick; an idle tick sends nothing; the
 *       lane OFF leaves every read envelope byte-identical; off by default.
 *   (§3 and §7–§10 run in test-lane-multi.js, split to stay well inside the offline
 *   per-suite timeout on a loaded machine.)
 *   §3  three computers in PARALLEL (child processes): every computer reads the
 *       other two's newest handoff; no refusal.
 *   §4  a computer offline for a week: one tick converges; parented sends; a
 *       re-root (orphan snapshot) still converges.
 *   §5  both computers edit one wiki page: Backup asks (remote ahead), the lane
 *       keeps running and delivers handoffs; no lane commit is ever in main.
 *   §6  the same agent harness on two computers: two folders, both read.
 *   §7  a cloned disk (same machine id): refused by the lease, sticky, the
 *       original keeps sending, the clone overwrote nothing, never re-minted.
 *   §8  false conflicts with ONE writer (audit t2): lost send record, two
 *       unacknowledged pushes, a server rejection, reconnect to the same and to
 *       another repository.
 *   §9  deletion records: hidden ONLY by a record; delete + recreate; restore
 *       from the trash lifts it.
 *   §10 the MCP side: a separate process reads the lane copy; the
 *       get_project_context handler says via 'lane' and when the lane checked.
 *   §11 Disconnect turns the lane off and clears the cache; connect clears it.
 *
 * Isolated: CURATOR_TEST_USER_DATA_DIR / CURATOR_TEST_DOMAINS_DIR per computer,
 * HOME in a temp folder, GIT_CONFIG_GLOBAL=/dev/null.
 */
import * as W from './test-helpers/lane-world.mjs';

let passed = 0, failed = 0;
function ok(cond, msg, detail) {
  if (process.env.LANE_TRACE) console.log(`    · ${msg}`);
  if (cond) { passed++; return; }
  failed++;
  console.log(`  ✗ ${msg}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : ''}`);
}
const T0 = Date.now();
const section = (t) => console.log(`\n${t}  (+${((Date.now() - T0) / 1000).toFixed(1)} s)`);
const headOf = (r) => ((/^> (.*)$/m.exec((r && r.current && r.current.text) || '') || [])[1]) || null;
const { lane, laneRead } = W;

/** Two connected computers that know each other, both with the lane on. */
async function pair(tagA = 'a', tagB = 'b', idA = 'aaaa01', idB = 'bbbb01') {
  const remote = W.makeRemote();
  const A = W.makeComputer(tagA, remote, { id: idA });
  const B = W.makeComputer(tagB, remote, { id: idB });
  W.activate(A); W.seedDomain(A, 'curator');
  await W.connect(A, 'push');
  await W.publish(A, `Mac ${tagA}`);
  W.activate(A); await W.sync.push();
  await W.connect(B, 'pull');
  await W.publish(B, `Mac ${tagB}`);
  W.activate(B); await W.sync.sync();
  W.activate(A); await W.sync.sync();
  await W.enable(A); await W.enable(B);
  return { remote, A, B };
}

try {
  // ── §1 ───────────────────────────────────────────────────────────────────
  section('§1 pure rules');
  ok(lane.laneSafeName('mac-a-aaaa01'), 'a normal machine name is lane-safe');
  for (const bad of ['Mac-A', 'a..b', 'x.lock', 'x.', '-x', '', 'a/b', 'a b', 'x'.repeat(65)]) ok(!lane.laneSafeName(bad), `refused branch name ${JSON.stringify(bad)}`);
  for (const r of ['foundations', 'con', 'NUL', 'com1.txt', 'lpt9', 'a.', 'b.lock', '.env', 'aux.md']) ok(lane.reservedSegment(r), `reserved segment ${r}`);
  for (const r of ['current.md', 'journal.jsonl', 'spec.md', 'console', 'comma']) ok(!lane.reservedSegment(r), `ordinary segment ${r}`);
  ok(JSON.stringify(lane.parseLanePath('d/state/s/m-aaaa/current.md')) === JSON.stringify({ domain: 'd', prefix: '', scope: 's', machine: 'm-aaaa', file: 'current.md', dir: 'd/state/s/m-aaaa' }), 'default-project path parsed');
  ok(lane.parseLanePath('d/state/p/s/m-aaaa/journal.jsonl').prefix === 'p/', 'named-project path parsed');
  for (const bad of ['d/state/s/m/sub/x/y', 'd/wiki/s/m/x', 'shared-x/state/s/m/x', 'd/state/foundations/m/x', 'd/state/s/m/con', 'd/state/../m/x', '.d/state/s/m/x', 'd/state/s/m/a.']) ok(!lane.parseLanePath(bad), `refused tree path ${bad}`);
  ok(lane.installIdOf('mac-a-aaaa01') === 'aaaa01' && lane.installIdOf('evil') === null, 'install id read from a machine name');
  ok(lane.gitVersionOk(lane.parseGitVersion('git version 2.29.0')) && lane.gitVersionOk(lane.parseGitVersion('git version 2.56.1.windows.1')), 'git 2.29 and MinGit 2.56 pass the gate');
  ok(!lane.gitVersionOk(lane.parseGitVersion('git version 2.28.9')) && !lane.gitVersionOk(lane.parseGitVersion('nonsense')), 'git 2.28 and an unreadable version fail the gate');
  const recs = laneRead.parseDeletionRecords([
    JSON.stringify({ v: 1, op: 'delete', domain: 'd', prefix: '', scope: 's', at: '2026-01-01T00:00:00Z' }),
    JSON.stringify({ v: 1, op: 'delete', domain: '../x', prefix: '', scope: 's', at: '2026-01-01T00:00:00Z' }),
    JSON.stringify({ v: 1, op: 'nuke', domain: 'd', prefix: '', scope: 's', at: '2026-01-01T00:00:00Z' }),
    'not json',
    JSON.stringify({ v: 1, op: 'restore', domain: 'd', prefix: '', scope: 's', at: '2026-01-02T00:00:00Z' }),
  ].join('\n'));
  ok(recs.length === 2, 'deletion records: only valid lines kept', recs);
  ok(laneRead.deletionCovering(recs.slice(0, 1), 'd', '', 's') === '2026-01-01T00:00:00.000Z', 'a deletion record covers its scope');
  ok(laneRead.deletionCovering(recs, 'd', '', 's') === null, 'a later restore lifts it');
  ok(laneRead.deletionCovering([{ ...recs[0], scope: null }], 'd', '', 'any') !== null, 'a whole-project record covers every scope');
  ok(laneRead.deletionCovering(recs.slice(0, 1), 'd', 'p/', 's') === null, 'a record of another project does not');

  // ── §2 ───────────────────────────────────────────────────────────────────
  section('§2 two computers taking turns');
  {
    const remote = W.makeRemote();
    const A = W.makeComputer('a', remote, { id: 'aaaa02' });
    W.activate(A);
    ok(W.config.getFastLane() === false && !('laneOn' in (W.existsSync(W.path.join(A.userData, '.curator-config.json')) ? JSON.parse(W.readFileSync(W.path.join(A.userData, '.curator-config.json'), 'utf8')) : {})), 'OFF by default');
    ok((await lane.runLaneOnce()) === null, 'a tick with the lane off does nothing');
    ok(!W.existsSync(W.path.join(A.userData, '.state-lane', 'cache')), 'no cache when off');
  }
  const { remote, A, B } = await pair('a', 'b', 'aaaa03', 'bbbb03');
  await W.save(A, 'curator', 'claude-code', 'A', 1);
  W.activate(A); await W.sync.push(); W.activate(B); await W.sync.pull();
  // The lane-off envelope, for the byte-identity check below.
  await W.save(A, 'curator', 'claude-code', 'A', 2);
  const fpA0 = W.backupFingerprint(A); const fpB0 = W.backupFingerprint(B);
  const tA = await W.tick(A);
  ok(tA.outcome === 'sent', 'A sends its handoff', tA);
  const tB = await W.tick(B);
  ok(tB.received && tB.received.fetched.includes(A.machine), 'B receives A\'s branch', tB);
  let rB = await W.read(B, 'curator', 'claude-code', { machine: A.machine });
  ok(/#2/.test(headOf(rB) || ''), 'B reads A\'s NEWEST handoff (sent by the lane, Backup has only #1 here)', headOf(rB));
  ok(rB.current.via === 'lane' && rB.current.lane && rB.current.lane.from === A.machine && rB.current.lane.sentAt, 'the read says via lane, from which computer and when it was sent', rB.current.lane);
  ok(rB.current.lane.checkedAt, 'and when this computer\'s lane last checked');
  const latest = await W.read(B, 'curator', 'latest');
  ok(/#2/.test(headOf(latest) || ''), 'scope "latest" on B opens A\'s lane copy (the newest save)');
  W.activate(B);
  const idx = await W.ws.listWorkingScopes('curator');
  ok(idx.scopes.some((p) => p.machine === A.machine && /#2/.test(p.headline || '')), 'the project index on B lists A\'s newest headline');
  const { laneFact } = await import('../src/brain/route-facts.js');
  const fact = laneFact({ at: rB.current.lane.sentAt, from: 'Mac a' });
  ok(fact.route === 'curator' && fact.via === 'lane' && fact.from === 'Mac a' && fact.at === rB.current.lane.sentAt, 'laneFact gives the route mark its facts');
  ok(W.fpDiff(fpB0, W.backupFingerprint(B)).length === 0, 'B: the same', W.fpDiff(fpB0, W.backupFingerprint(B)));
  // B answers.
  await W.save(B, 'curator', 'claude-code', 'B', 1);
  const fpB1 = W.backupFingerprint(B);
  ok((await W.tick(B)).outcome === 'sent', 'B sends');
  await W.tick(A);
  const rA = await W.read(A, 'curator', 'claude-code', { machine: B.machine });
  ok(/B #1/.test(headOf(rA) || '') && rA.current.via === 'lane', 'A reads B\'s handoff from the lane (Backup never carried it)');
  const rOwn = await W.read(A, 'curator', 'claude-code', { machine: A.machine });
  ok(rOwn.current.via === undefined && /#2/.test(headOf(rOwn) || ''), 'A reads ITS OWN pair from its folder, never the lane');
  ok(W.fpDiff(fpA0, W.backupFingerprint(A)).length === 0, 'A: work tree, index, HEAD, main, FETCH_HEAD, origin/main byte-identical across lane ticks', W.fpDiff(fpA0, W.backupFingerprint(A)));
  const dB = W.fpDiff(fpB1, W.backupFingerprint(B));
  ok(dB.length === 0, 'B: byte-identical across its own send', dB);
  // Idle.
  const idle1 = await W.tick(A); const idle2 = await W.tick(B);
  ok(idle1.outcome === 'nothing' && idle2.outcome === 'nothing', 'an idle tick sends and receives nothing', [idle1.outcome, idle2.outcome]);
  ok(idle1.sent && idle1.sent.gitCalls === 0, 'an idle send runs no git at all');
  // No lane commit in main; main carries no lane path.
  const laneTip = W.git(['rev-parse', `refs/heads/curator-state/${A.machine}`], { gitDir: remote }).trim();
  W.activate(A); await W.sync.sync(); W.activate(B); await W.sync.sync();
  const mainCommits = W.git(['rev-list', 'main'], { gitDir: remote });
  ok(!mainCommits.includes(laneTip), 'no lane commit is reachable from main');
  ok(!/curator-lane|deletions\.jsonl/.test(W.git(['ls-tree', '-r', '--name-only', 'main'], { gitDir: remote })), 'main holds no lane file');
  ok(W.git(['for-each-ref', '--format=%(refname)', 'refs/heads/'], { gitDir: B.gitDir }).trim() === 'refs/heads/main', 'local branches: only main (Backup\'s branch facts unaffected)');
  // After Backup brought A's #2, the local journal equals the lane copy: either source reads #2.
  rB = await W.read(B, 'curator', 'claude-code', { machine: A.machine });
  ok(/#2/.test(headOf(rB) || ''), 'after Back up now B still reads #2');
  // A saves #3 and Backup carries it before the lane: the local journal STRICTLY EXTENDS the lane copy → local wins.
  await W.save(A, 'curator', 'claude-code', 'A', 3);
  W.activate(A); await W.sync.sync(); W.activate(B); await W.sync.pull();
  rB = await W.read(B, 'curator', 'claude-code', { machine: A.machine });
  ok(/#3/.test(headOf(rB) || '') && rB.current.via === undefined, 'a local journal that strictly extends the lane copy wins (Backup was faster)', [headOf(rB), rB.current.via]);
  // Lane off on B: cache cleared, the envelope is the folder's byte for byte.
  W.activate(B);
  const before = JSON.stringify(await W.ws.readWorkingState('curator', { scope: 'claude-code', machine: A.machine }));
  await lane.setFastLaneEnabled(false);
  ok(!W.existsSync(W.path.join(B.userData, '.state-lane', 'cache')), 'turning the lane off clears the cache');
  const after = JSON.stringify(await W.ws.readWorkingState('curator', { scope: 'claude-code', machine: A.machine }));
  ok(before === after, 'a folder read is byte-identical with the lane off');
  await lane.setFastLaneEnabled(true);

  // ── §4 ───────────────────────────────────────────────────────────────────
  section('§4 a computer offline for a week, and a re-root');
  {
    const { remote: r4, A: A4, B: B4 } = await pair('a4', 'b4', 'aaaa05', 'bbbb05');
    const C4 = W.makeComputer('c4', r4, { id: 'cccc05' });
    await W.connect(C4, 'pull'); await W.publish(C4, 'Mac c4');
    W.activate(C4); await W.sync.sync();
    for (const c of [A4, B4]) { W.activate(c); await W.sync.sync(); }
    await W.enable(C4);
    await W.tick(C4);
    let parented = 0;
    for (let i = 1; i <= 8; i++) {
      await W.save(A4, 'curator', 'claude-code', 'A4', i);
      const t = await W.tick(A4); if (t.sent && t.sent.parented) parented++;
      await W.save(B4, 'curator', 'claude-code', 'B4', i);
      await W.tick(B4);
    }
    ok(parented >= 6, 'sends after the first are parented (one save is a small push)', parented);
    const t = await W.tick(C4);
    ok(t.received && t.received.fetched.length === 2, 'C, back after a week: ONE tick fetches both branches', t.received);
    for (const o of [A4, B4]) {
      const r = await W.read(C4, 'curator', 'claude-code', { machine: o.machine });
      ok(new RegExp(`${o.tag.toUpperCase()} #8`).test(headOf(r) || ''), `C reads ${o.tag}'s newest of 8 saves`, headOf(r));
    }
    ok((await W.tick(C4)).outcome === 'nothing', 'the next tick is idle');
    // Re-root: the next send is an orphan snapshot (bounded history), received as a forced update.
    W.activate(A4);
    const ctx = await W.sync.laneContext();
    const sf = lane.__lane.sendStatePath(ctx.repoKey);
    const st = JSON.parse(W.readFileSync(sf, 'utf8'));
    W.writeFileSync(sf, JSON.stringify({ ...st, chain: lane.REROOT_AFTER_SENDS }));
    await W.save(A4, 'curator', 'claude-code', 'A4', 9);
    const tr = await W.tick(A4);
    ok(tr.outcome === 'sent' && tr.sent.parented === false, 'after REROOT_AFTER_SENDS the send is an orphan snapshot', tr.sent);
    await W.tick(C4);
    const r = await W.read(C4, 'curator', 'claude-code', { machine: A4.machine });
    ok(/A4 #9/.test(headOf(r) || ''), 'a re-rooted branch is still received');
  }

  // ── §5 ───────────────────────────────────────────────────────────────────
  section('§5 both computers edit one wiki page: Backup asks, the lane keeps running');
  {
    const { remote: r5, A: A5, B: B5 } = await pair('a5', 'b5', 'aaaa06', 'bbbb06');
    const page = (c) => W.path.join(c.domainsDir, 'curator', 'wiki', 'concepts', 'shared.md');
    W.writeFileSync(page(A5), '# Shared\n\nA wrote this.\n');
    W.activate(A5); await W.sync.push();
    W.activate(B5); await W.sync.pull();
    W.writeFileSync(page(A5), '# Shared\n\nA changed it.\n');
    W.writeFileSync(page(B5), '# Shared\n\nB changed it.\n');
    W.activate(A5); await W.sync.push();
    let asked = null;
    W.activate(B5);
    try { await W.sync.push(); } catch (err) { asked = W.sync.describeSyncError(err); }
    ok(asked && asked.code, 'Backup on B refuses to send over GitHub\'s newer page (a question for the person)', asked);
    await W.save(A5, 'curator', 'claude-code', 'A5', 1);
    await W.save(B5, 'curator', 'claude-code', 'B5', 1);
    const ta = await W.tick(A5); const tb = await W.tick(B5); await W.tick(A5);
    ok(ta.outcome === 'sent' && tb.outcome === 'sent', 'the lane sends on both while Backup waits', [ta.outcome, tb.outcome]);
    const rb = await W.read(B5, 'curator', 'claude-code', { machine: A5.machine });
    const ra = await W.read(A5, 'curator', 'claude-code', { machine: B5.machine });
    ok(/A5 #1/.test(headOf(rb) || '') && /B5 #1/.test(headOf(ra) || ''), 'both handoffs arrive by the lane');
    ok(W.readFileSync(page(B5), 'utf8').includes('B changed it'), 'the lane never touched B\'s wiki page');
  }

  // ── §6 ───────────────────────────────────────────────────────────────────
  section('§6 the same agent harness on two computers');
  {
    const { A: A6, B: B6 } = await pair('a6', 'b6', 'aaaa07', 'bbbb07');
    await W.save(A6, 'curator', 'codex', 'A6', 1);
    await W.save(B6, 'curator', 'codex', 'B6', 1);
    await W.tick(A6); await W.tick(B6); await W.tick(A6);
    for (const c of [A6, B6]) {
      W.activate(c);
      const m = await W.ws.listScopeMachines('curator', 'codex');
      ok(m.total === 2, `${c.tag}: the scope has two folders, one per computer`, m.machines.map((x) => x.machine));
      const own = await W.read(c, 'curator', 'codex', { machine: c.machine });
      const other = await W.read(c, 'curator', 'codex', { machine: (c === A6 ? B6 : A6).machine });
      ok(own.current.present && own.current.via === undefined && other.current.present && other.current.via === 'lane', `${c.tag}: its own folder from disk, the other's from the lane`);
    }
  }

  // ── §11 ──────────────────────────────────────────────────────────────────
  section('§11 connect and Disconnect clear the cache');
  {
    const { remote: r11, A: A11, B: B11 } = await pair('a11', 'b11', 'aaaa0c', 'bbbb0c');
    await W.save(A11, 'curator', 'claude-code', 'A11', 1);
    await W.tick(A11); await W.tick(B11);
    ok(W.existsSync(W.path.join(B11.userData, '.state-lane', 'cache', '.index.json')), 'B has a cache');
    W.activate(B11); await W.sync.disconnect();
    ok(!W.existsSync(W.path.join(B11.userData, '.state-lane', 'cache')) && W.config.getFastLane() === false, 'Disconnect: lane off, cache gone');
    W.mkdirSync(W.path.join(B11.userData, '.state-lane', 'cache', 'x'), { recursive: true });
    await W.connect(B11, 'pull');
    ok(!W.existsSync(W.path.join(B11.userData, '.state-lane', 'cache')), 'connect starts from an empty cache');
    void r11;
  }
} catch (err) {
  failed++;
  console.log(`  ✗ the suite threw: ${err && err.stack ? err.stack.split('\n').slice(0, 14).join('\n') : err}`);
} finally {
  W.cleanup();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
