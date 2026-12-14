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
const section = (t) => console.log(`\n${t}`);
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

  // ── §3 ───────────────────────────────────────────────────────────────────
  section('§3 three computers in parallel (child processes)');
  {
    const { remote: r3, A: A3, B: B3 } = await pair('a3', 'b3', 'aaaa04', 'bbbb04');
    const C3 = W.makeComputer('c3', r3, { id: 'cccc04' });
    await W.connect(C3, 'pull'); await W.publish(C3, 'Mac c3');
    W.activate(C3); await W.sync.sync();
    for (const c of [A3, B3]) { W.activate(c); await W.sync.sync(); }
    W.activate(C3); await W.sync.sync();
    await W.enable(C3);
    const all = [A3, B3, C3];
    let refused = 0;
    for (let round = 1; round <= 4; round++) {
      await Promise.all(all.map((c) => W.spawnComputer(c, 'save', ['curator', 'claude-code', c.tag, round])));
      const ticks = await Promise.all(all.map((c) => W.spawnComputer(c, 'tick')));
      refused += ticks.filter((t) => t.outcome === 'paused' || t.outcome === 'failed').length;
    }
    const final = await Promise.all(all.map((c) => W.spawnComputer(c, 'tick')));
    refused += final.filter((t) => t.outcome === 'paused' || t.outcome === 'failed').length;
    ok(refused === 0, 'twelve concurrent sends, no refusal and no identity conflict', refused);
    for (const c of all) {
      const r = await W.spawnComputer(c, 'read', ['curator', 'claude-code']);
      const others = all.filter((o) => o !== c);
      for (const o of others) {
        const row = r.rows.find((x) => x.machine === o.machine);
        ok(row && row.headline === `handoff from ${o.tag} #4` && row.via === 'lane', `${c.tag} reads ${o.tag}'s round-4 handoff from the lane`, row);
      }
    }
  }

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
    for (let i = 1; i <= 15; i++) {
      await W.save(A4, 'curator', 'claude-code', 'A4', i);
      const t = await W.tick(A4); if (t.sent && t.sent.parented) parented++;
      await W.save(B4, 'curator', 'claude-code', 'B4', i);
      await W.tick(B4);
    }
    ok(parented >= 13, 'sends after the first are parented (one save is a small push)', parented);
    const t = await W.tick(C4);
    ok(t.received && t.received.fetched.length === 2, 'C, back after a week: ONE tick fetches both branches', t.received);
    for (const o of [A4, B4]) {
      const r = await W.read(C4, 'curator', 'claude-code', { machine: o.machine });
      ok(new RegExp(`${o.tag.toUpperCase()} #15`).test(headOf(r) || ''), `C reads ${o.tag}'s newest of 15 saves`, headOf(r));
    }
    ok((await W.tick(C4)).outcome === 'nothing', 'the next tick is idle');
    // Re-root: the next send is an orphan snapshot (bounded history), received as a forced update.
    W.activate(A4);
    const ctx = await W.sync.laneContext();
    const sf = lane.__lane.sendStatePath(ctx.repoKey);
    const st = JSON.parse(W.readFileSync(sf, 'utf8'));
    W.writeFileSync(sf, JSON.stringify({ ...st, chain: lane.REROOT_AFTER_SENDS }));
    await W.save(A4, 'curator', 'claude-code', 'A4', 16);
    const tr = await W.tick(A4);
    ok(tr.outcome === 'sent' && tr.sent.parented === false, 'after REROOT_AFTER_SENDS the send is an orphan snapshot', tr.sent);
    await W.tick(C4);
    const r = await W.read(C4, 'curator', 'claude-code', { machine: A4.machine });
    ok(/A4 #16/.test(headOf(r) || ''), 'a re-rooted branch is still received');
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

  // ── §7 ───────────────────────────────────────────────────────────────────
  section('§7 a cloned disk (same machine id)');
  {
    const { remote: r7, A: A7, B: B7 } = await pair('a7', 'b7', 'aaaa08', 'bbbb08');
    await W.save(A7, 'curator', 'claude-code', 'A7', 1);
    ok((await W.tick(A7)).outcome === 'sent', 'the original sends');
    // The clone copies the user-data folder whole (identity AND the lane's send record).
    const C7 = W.makeComputer('c7', r7, { identityFrom: A7 });
    W.mkdirSync(W.path.join(C7.userData, '.state-lane'), { recursive: true });
    for (const f of (await import('fs')).readdirSync(W.path.join(A7.userData, '.state-lane'))) {
      if (f.startsWith('sent-') || f === 'status.json') W.writeFileSync(W.path.join(C7.userData, '.state-lane', f), W.readFileSync(W.path.join(A7.userData, '.state-lane', f)));
    }
    await W.connect(C7, 'pull');
    W.activate(C7); await W.sync.sync();
    await W.enable(C7);
    await W.save(A7, 'curator', 'claude-code', 'A7', 2);
    ok((await W.tick(A7)).outcome === 'sent', 'the original sends again');
    const tipBefore = W.git(['rev-parse', `refs/heads/curator-state/${A7.machine}`], { gitDir: r7 }).trim();
    await W.save(C7, 'curator', 'claude-code', 'CLONE', 1);
    const tc = await W.tick(C7);
    ok(tc.outcome === 'paused' && tc.code === 'lane-identity-conflict', 'the clone is refused by the lease: identity conflict', tc);
    const tipAfter = W.git(['rev-parse', `refs/heads/curator-state/${A7.machine}`], { gitDir: r7 }).trim();
    ok(tipBefore === tipAfter, 'the clone overwrote nothing on GitHub');
    const tc2 = await W.tick(C7);
    ok(tc2.outcome === 'paused' && tc2.code === 'lane-identity-conflict', 'sticky: the next tick stays stopped');
    W.activate(C7);
    const st = await lane.laneStatus();
    ok(st.state === 'paused' && st.reason === 'lane-identity-conflict' && /copied disk/.test(st.why), 'the status says why, in one sentence', st);
    ok(W.readFileSync(W.path.join(C7.userData, '.curator-machine-id'), 'utf8').trim() === A7.machine, 'no identity is minted automatically');
    await W.save(A7, 'curator', 'claude-code', 'A7', 3);
    ok((await W.tick(A7)).outcome === 'sent', 'the original keeps sending');
    await W.tick(B7);
    const rb = await W.read(B7, 'curator', 'claude-code', { machine: A7.machine });
    ok(/A7 #3/.test(headOf(rb) || ''), 'B reads the original\'s handoff, never the clone\'s');
  }

  // ── §8 ───────────────────────────────────────────────────────────────────
  section('§8 no false conflict with one writer (audit t2)');
  {
    const { remote: r8, A: A8 } = await pair('a8', 'b8', 'aaaa09', 'bbbb09');
    await W.save(A8, 'curator', 'claude-code', 'A8', 1);
    await W.tick(A8);
    W.activate(A8);
    const ctx = await W.sync.laneContext();
    const sf = lane.__lane.sendStatePath(ctx.repoKey);
    // (a) the send record is lost (a reinstall, a deleted lane folder)
    W.rmSync(sf);
    await W.save(A8, 'curator', 'claude-code', 'A8', 2);
    const ta = await W.tick(A8);
    ok(ta.outcome === 'sent', '(a) a lost send record: the snapshot on GitHub loses nothing of ours, so it is adopted and the lane sends', ta);
    // (b) a push that landed unacknowledged, then an offline tick, then online again
    const before = JSON.parse(W.readFileSync(sf, 'utf8'));
    await W.save(A8, 'curator', 'claude-code', 'A8', 3);
    const tb1 = await W.tick(A8);
    const landed = tb1.sent.commit;
    W.writeFileSync(sf, JSON.stringify({ ...before, pendings: [landed] }));
    await W.save(A8, 'curator', 'claude-code', 'A8', 4);
    W.git(['remote', 'set-url', 'origin', `file://${r8}.offline`], { gitDir: A8.gitDir });
    const off = await W.tick(A8);
    ok(off.outcome === 'failed' && off.code === 'lane-offline', '(b) offline: failed, not a conflict', off);
    W.git(['remote', 'set-url', 'origin', `file://${r8}`], { gitDir: A8.gitDir });
    const tb2 = await W.tick(A8);
    ok(tb2.outcome === 'sent', '(b) online again: the landed push is recognised as ours and the lane sends', tb2);
    // (c) the server rejects the push (a ruleset, push protection, a hook)
    const hook = W.path.join(r8, 'hooks', 'pre-receive');
    W.writeFileSync(hook, '#!/bin/sh\necho "GH013: Repository rule violations found" >&2\nexit 1\n', { mode: 0o755 });
    await W.save(A8, 'curator', 'claude-code', 'A8', 5);
    const tc = await W.tick(A8);
    ok(tc.code === 'lane-push-refused' && tc.outcome === 'failed', '(c) a server rejection is lane-push-refused, never an identity conflict', tc);
    W.activate(A8);
    ok((await lane.laneStatus()).state !== 'paused', '(c) and it does not pause the lane');
    W.rmSync(hook);
    // (d) Disconnect and connect again to the SAME repository: the send record (kept per repository) still holds.
    W.activate(A8); await W.sync.disconnect();
    ok(W.config.getFastLane() === false, '(d) Disconnect turns the lane off');
    ok(!W.existsSync(W.path.join(A8.userData, '.state-lane', 'cache')), '(d) and clears the cache');
    await W.connect(A8, 'pull');
    await W.enable(A8);
    await W.save(A8, 'curator', 'claude-code', 'A8', 6);
    const td = await W.tick(A8);
    ok(td.outcome === 'sent', '(d) reconnected to the same repository, the lane sends (no false conflict)', td);
    // (e) connect to ANOTHER repository: a new send record; the first send creates the branch there.
    const other = W.makeRemote();
    W.activate(A8); await W.sync.disconnect();
    A8.remote = other;
    W.activate(A8); await W.sync.setup(`file://${other}`, 't', 'push');
    await W.enable(A8);
    const te = await W.tick(A8);
    ok(te.outcome === 'sent' && W.git(['rev-parse', `refs/heads/curator-state/${A8.machine}`], { gitDir: other, ok: [128] }).trim().length === 40, '(e) another repository: its own record, its own first branch', te);
  }

  // ── §9 ───────────────────────────────────────────────────────────────────
  section('§9 deletion records: hidden ONLY by a record');
  {
    const { A: A9, B: B9 } = await pair('a9', 'b9', 'aaaa0a', 'bbbb0a');
    await W.save(A9, 'curator', 'research', 'A9', 1);
    await W.tick(A9); await W.tick(B9);
    ok((await W.read(B9, 'curator', 'research', { machine: A9.machine })).current.present, 'B reads A\'s research handoff');
    // A removes its own folder WITHOUT a record (a hand deletion): the snapshot no longer holds it → nothing is hidden on B
    W.rmSync(W.path.join(A9.domainsDir, 'curator', 'state', 'research', A9.machine), { recursive: true });
    await W.tick(A9); await W.tick(B9);
    W.activate(B9);
    const idxB = await W.ws.listScopeMachines('curator', 'research');
    ok(idxB.total === 0, 'a pair no longer in a snapshot and never in B\'s folder is simply absent');
    // Bring it back through Backup on B: absence from A's snapshot never hides B's folder copy.
    await W.save(A9, 'curator', 'research', 'A9', 2);
    W.activate(A9); await W.sync.push(); W.activate(B9); await W.sync.pull();
    W.rmSync(W.path.join(A9.domainsDir, 'curator', 'state', 'research', A9.machine), { recursive: true });
    await W.tick(A9); await W.tick(B9);
    ok((await W.read(B9, 'curator', 'research', { machine: A9.machine })).current.present, 'absence from a snapshot NEVER hides a folder copy (audit B1)');
    // An explicit deletion on B hides every computer's older pairs of that scope, on B and on A.
    await W.save(A9, 'curator', 'design', 'A9', 1);
    W.activate(A9); await W.sync.sync(); W.activate(B9); await W.sync.sync();
    await W.save(A9, 'curator', 'design', 'A9', 2);
    await W.tick(A9); await W.tick(B9);
    ok(/A9 #2/.test(headOf(await W.read(B9, 'curator', 'design', { machine: A9.machine })) || ''), 'B reads A\'s design #2 from the lane (its folder has #1 from Backup)');
    W.activate(B9);
    const del = await W.ws.deleteWorkStream('curator', 'curator', 'design', { confirm: 'design' });
    ok(del.ok, 'B deletes the design work stream', del);
    ok(!(await W.read(B9, 'curator', 'design', { machine: A9.machine })).current.present, 'B no longer reads A\'s design pair (its deletion record covers it)');
    await W.tick(B9); await W.tick(A9);
    W.activate(A9);
    ok(!(await W.read(A9, 'curator', 'design', { machine: A9.machine })).current.present, 'A, receiving B\'s record, hides the deleted work stream too');
    // Recreate after the deletion: newer than the record → visible.
    await new Promise((r) => setTimeout(r, 15));
    await W.save(A9, 'curator', 'design', 'A9-NEW', 1);
    await W.tick(A9); await W.tick(B9);
    const rn = await W.read(B9, 'curator', 'design', { machine: A9.machine });
    ok(/A9-NEW #1/.test(headOf(rn) || ''), 'a work stream saved again after the deletion is shown (delete + recreate, audit M1a)', headOf(rn));
    // Restore from the trash lifts the record.
    await W.save(B9, 'curator', 'notes', 'B9', 1);
    W.activate(B9);
    const d2 = await W.ws.deleteWorkStream('curator', 'curator', 'notes', { confirm: 'notes' });
    const ti = await import('../src/brain/trash-items.js');
    const list = await ti.listTrash();
    const entry = list.entries.find((e) => e.kind === 'scopes' && /notes/.test(e.id));
    let restored = null;
    if (entry) restored = await ti.restoreFromTrash('scopes', entry.id);
    ok(d2.ok && restored && restored.ok, 'B deletes and restores the notes work stream', { d2: d2.ok, restored });
    ok((await W.read(B9, 'curator', 'notes', { machine: B9.machine })).current.present, 'a restore lifts the deletion record');
  }

  // ── §10 ──────────────────────────────────────────────────────────────────
  section('§10 the MCP side reads the lane copy');
  {
    const { A: A10, B: B10 } = await pair('a10', 'b10', 'aaaa0b', 'bbbb0b');
    await W.save(A10, 'curator', 'claude-code', 'A10', 1);
    await W.tick(A10); await W.tick(B10);
    const r = await W.spawnComputer(B10, 'read', ['curator', 'claude-code']);
    const row = r.rows.find((x) => x.machine === A10.machine);
    ok(row && row.via === 'lane' && row.headline === 'handoff from A10 #1', 'a separate process (the MCP server\'s position) reads A\'s handoff from the cache', r);
    W.activate(B10);
    const { getProjectContextHandler } = await import('../mcp/tools/working-state.js');
    const ctx = await getProjectContextHandler({ project: 'curator', scope: 'claude-code' }, null);
    const ls = await lane.laneStateFor('curator', 'curator');
    const lp = ls.pairs.find((p) => p.machine === A10.machine && p.scope === 'claude-code');
    ok(ls.on && lp && lp.authoritative && !lp.hidden && lp.sentAt && lp.files['current.md'] && W.readFileSync(lp.files['current.md'], 'utf8').includes('A10 #1'), 'laneStateFor (the store\'s one read): A\'s cached pair, its files, source computer and time', ls);
    ok(!ls.pairs.some((p) => p.machine === B10.machine), 'laneStateFor never lists this computer\'s own pairs');
    ok((await lane.laneStateFor('curator', 'other-project')).pairs.length === 0, 'and only the project asked for');
    // R10: one send right after a save (the MCP's position, app closed).
    W.activate(A10);
    await W.ws.saveWorkingState('curator', { scope: 'claude-code', ...W.handoff('A10', 2) });
    const soon = await lane.laneSendAfterSave();
    ok(soon && soon.outcome === 'sent', 'laneSendAfterSave sends the new save at once', soon);
    W.activate(B10); await W.config.setFastLane(false); 
    ok(lane.laneSendAfterSave() === null, 'and does nothing where the lane is off');
    await W.config.setFastLane(true);
    await W.tick(B10);
    ok(/A10 #2/.test(headOf(await W.read(B10, 'curator', 'claude-code', { machine: A10.machine })) || ''), 'B receives it on its next tick');
    W.activate(B10);
    ok(ctx && ctx.current && ctx.current.via === 'lane' && ctx.current.lane && ctx.current.lane.checkedAt, 'get_project_context says via lane and when the lane last checked', ctx && ctx.current && { via: ctx.current.via, lane: ctx.current.lane });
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
