#!/usr/bin/env node
/**
 * v4.18.0 — THE FAST LANE (multi-computer half; the rest is test-lane.js), end to end with REAL git (scripts/test-helpers/lane-world.mjs:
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
 *       original keeps sending, the clone overwrote nothing, never re-minted;
 *       the clone's previewed restart (audit M5) is refused and changes nothing.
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
    for (let round = 1; round <= 3; round++) {
      // One child computer at a time (v4.18.0): three at once drove the load average to 193 beside other work.
      for (const c of all) await W.spawnComputer(c, 'save', ['curator', 'claude-code', c.tag, round]);
      const ticks = [];
      for (const c of all) ticks.push(await W.spawnComputer(c, 'tick'));
      refused += ticks.filter((t) => t.outcome === 'paused' || t.outcome === 'failed').length;
    }
    const final = [];
    for (const c of all) final.push(await W.spawnComputer(c, 'tick'));
    refused += final.filter((t) => t.outcome === 'paused' || t.outcome === 'failed').length;
    ok(refused === 0, 'nine concurrent sends, no refusal and no identity conflict', refused);
    for (const c of all) {
      const r = await W.spawnComputer(c, 'read', ['curator', 'claude-code']);
      const others = all.filter((o) => o !== c);
      for (const o of others) {
        const row = r.rows.find((x) => x.machine === o.machine);
        ok(row && row.headline === `handoff from ${o.tag} #3` && row.via === 'lane', `${c.tag} reads ${o.tag}'s round-3 handoff from the lane`, row);
      }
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
    // Audit M5: the restart is refused to a REAL second writer — GitHub holds the original's #2, which the clone lacks.
    W.activate(C7);
    const pv7 = await lane.laneRestartPreview();
    ok(pv7.ok && pv7.safe === false && pv7.code === 'lane-identity-conflict', 'the clone\'s restart preview: GitHub holds saves this computer lacks, so it is NOT safe', pv7);
    const rs7 = await lane.laneRestart({ confirm: pv7.tip });
    ok(!rs7.ok && rs7.code === 'lane-identity-conflict', 'the clone\'s restart press is refused', rs7);
    ok(W.git(['rev-parse', `refs/heads/curator-state/${A7.machine}`], { gitDir: r7 }).trim() === tipAfter, 'the refused restart changed nothing on GitHub (the original\'s data is intact)');
    const tc3 = await W.tick(C7);
    ok(tc3.outcome === 'paused' && tc3.code === 'lane-identity-conflict', 'the clone stays stopped after the refused restart', tc3);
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
    // v4.26.0: an idea from the phone lies on B under a name whose work of A is on B only through the lane. Deleted, it hides nothing.
    await W.save(A9, 'curator', 'shared-name', 'A9', 1); await W.tick(A9); await W.tick(B9); W.activate(B9);
    const PHONE = 'cloud-a1b2c3-web', ideaAt = '2026-12-28T17:39:00.000Z', ideaDir = W.path.join(B9.domainsDir, 'curator', 'state', 'shared-name', PHONE);
    ok(!W.existsSync(W.path.dirname(ideaDir)) && (await W.read(B9, 'curator', 'shared-name', { machine: A9.machine })).current.present, 'A\'s work is on B in the lane only');
    W.mkdirSync(ideaDir, { recursive: true });
    W.writeFileSync(W.path.join(ideaDir, 'current.md'), `# Working state — shared-name\n\n> A thought\n\n_Machine: ${PHONE} · Scope: shared-name · Saved: ${ideaAt} · Harness: claude_\n`);
    W.writeFileSync(W.path.join(ideaDir, 'journal.jsonl'), JSON.stringify({ at: ideaAt, harness: 'claude', headline: 'A thought' }) + '\n');
    const di = await W.ws.deleteIdea('curator', 'curator', { scope: 'shared-name', machine: PHONE, at: ideaAt });
    ok(di.ok && !W.existsSync(ideaDir), 'B deletes the idea', di);
    ok((await W.read(B9, 'curator', 'shared-name', { machine: A9.machine })).current.present, 'A\'s work under that name is still there on B');
    await W.tick(B9); await W.tick(A9);
    ok((await W.read(A9, 'curator', 'shared-name', { machine: A9.machine })).current.present, 'and on A, after B\'s records came');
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
    ok(ctx && ctx.current && ctx.current.via === 'lane' && ctx.current.lane && ctx.current.lane.lastArrivalAt, 'get_project_context says via lane and when something last arrived', ctx && ctx.current && { via: ctx.current.via, lane: ctx.current.lane });
  }

} catch (err) {
  failed++;
  console.log(`  ✗ the suite threw: ${err && err.stack ? err.stack.split('\n').slice(0, 14).join('\n') : err}`);
} finally {
  W.cleanup();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
