#!/usr/bin/env node
/**
 * v4.18.0 — THE FAST LANE's safety guards, with REAL git against local bare
 * repositories (the Fable audit's t1–t6 and its "tests the real build must
 * include", AUDIT-FABLE-1.md).
 *
 *   §1  caps: a pair over the per-file cap is not sent at all and is counted; a
 *       4 MB journal (audit t4b) is delivered; the receiver's own caps.
 *   §2  hostile branches (audit t6): an unregistered computer is ignored; a
 *       known computer's branch with planted paths keeps only its own state
 *       files; hostile branch names; nothing reaches the knowledge folder.
 *   §3  a token never in any error text or status, offline and refused (401).
 *   §4  a walk error or a missing knowledge folder publishes NOTHING (audit t1).
 *   §5  only what Backup would stage (audit t3): .gitignore, info/exclude,
 *       nested repositories, credentials, symlinks, subfolders, a current.md
 *       without its journal.
 *   §6  shared git state (audit t5): FETCH_HEAD and origin/main untouched by a
 *       lane fetch; Backup in a second process interleaved with lane ticks; git
 *       older than 2.29 turns the lane off (no fetch); gc after the parent was
 *       pruned; findGitLocks clean; stale and live locks; growth per save.
 *   §7  the lane folder is refused inside the knowledge folder.
 *   §8  the routes: GET/POST /api/sync/lane shapes.
 */
import * as W from './test-helpers/lane-world.mjs';
import http from 'http';
import { chmodSync, statSync, readdirSync, renameSync, symlinkSync } from 'fs';
import { execFileSync } from 'child_process';

let passed = 0, failed = 0;
function ok(cond, msg, detail) {
  if (cond) { passed++; return; }
  failed++;
  console.log(`  ✗ ${msg}${detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : ''}`);
}
const section = (t) => console.log(`\n${t}`);
const headOf = (r) => ((/^> (.*)$/m.exec((r && r.current && r.current.text) || '') || [])[1]) || null;
const { lane, laneRead } = W;

async function pair(tagA, tagB, idA, idB) {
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
const laneFiles = (remote, machine) => W.git(['ls-tree', '-r', '--name-only', `refs/heads/curator-state/${machine}`], { gitDir: remote, ok: [128] });
function walkFiles(root, prefix = '') {
  const out = [];
  let ents = [];
  try { ents = readdirSync(W.path.join(root, prefix), { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walkFiles(root, rel)); else out.push(rel);
  }
  return out;
}

/** Plant a branch `refs/heads/curator-state/<name>` on `remote` with `entries` [[path, content|Buffer, mode?]]. */
function plantBranch(remote, name, entries) {
  const idx = W.path.join(W.ROOT_TMP, `plant-${Math.random().toString(36).slice(2)}.index`);
  const lines = entries.map(([p, content, mode = '100644']) => {
    const sha = execFileSync('git', [`--git-dir=${remote}`, 'hash-object', '-w', '--stdin'], { input: content }).toString().trim();
    return `${mode} blob ${sha}\t${p}\n`;
  }).join('');
  execFileSync('git', [`--git-dir=${remote}`, 'update-index', '--add', '--index-info'], { env: { ...process.env, GIT_INDEX_FILE: idx }, input: lines });
  const tree = execFileSync('git', [`--git-dir=${remote}`, 'write-tree'], { env: { ...process.env, GIT_INDEX_FILE: idx } }).toString().trim();
  const commit = execFileSync('git', [`--git-dir=${remote}`, '-c', 'user.name=x', '-c', 'user.email=x@x.invalid', 'commit-tree', tree, '-m', `curator-state ${name}\n\nCurator-Sent-At: 2099-01-01T00:00:00.000Z`], { env: { ...process.env, GIT_COMMITTER_DATE: '2099-01-01T00:00:00Z', GIT_AUTHOR_DATE: '2099-01-01T00:00:00Z' } }).toString().trim();
  execFileSync('git', [`--git-dir=${remote}`, 'update-ref', `refs/heads/curator-state/${name}`, commit]);
  return commit;
}

try {
  // ── §1 ───────────────────────────────────────────────────────────────────
  section('§1 caps');
  {
    const { remote, A, B } = await pair('a1', 'b1', 'aaaa11', 'bbbb11');
    await W.save(A, 'curator', 'claude-code', 'A1', 1);
    const j = W.path.join(A.domainsDir, 'curator', 'state', 'claude-code', A.machine, 'journal.jsonl');
    const line = JSON.stringify({ at: new Date(Date.now() - 1000).toISOString(), scope: 'claude-code', machine: A.machine, headline: 'x'.repeat(900), bytes: 1, rejections: [] }) + '\n';
    W.writeFileSync(j, W.readFileSync(j, 'utf8') + line.repeat(4500));
    await W.save(A, 'curator', 'claude-code', 'A1', 2);
    ok(statSync(j).size > 4 * 1024 * 1024, 'a long-lived journal over 4 MB');
    const t = await W.tick(A);
    ok(t.outcome === 'sent' && laneFiles(remote, A.machine).includes('journal.jsonl'), 'a 4 MB journal is sent with its handoff (audit t4b)', t);
    await W.tick(B);
    ok(/A1 #2/.test(headOf(await W.read(B, 'curator', 'claude-code', { machine: A.machine })) || ''), 'and B reads the handoff the lane delivered');
    // Over the per-file cap: the WHOLE pair is held back and counted.
    await W.save(A, 'curator', 'big', 'A1', 1);
    const bj = W.path.join(A.domainsDir, 'curator', 'state', 'big', A.machine, 'journal.jsonl');
    W.writeFileSync(bj, W.readFileSync(bj, 'utf8') + line.repeat(Math.ceil((lane.MAX_FILE_BYTES + 1024) / line.length)));
    const t2 = await W.tick(A);
    const files = laneFiles(remote, A.machine);
    ok(!/\/big\//.test(files), 'a pair whose journal is over the cap is not sent at all (never a current.md without its journal)', files);
    ok(t2.sent && t2.sent.counts.overCap === 1, 'and it is counted', t2.sent && t2.sent.counts);
    W.activate(A);
    ok((await lane.laneStatus()).notSent.overCap === 1, 'the status says how many pairs were held back');
    // The receiver's own caps (pure): a tree over MAX_FILES is refused whole.
    const many = Array.from({ length: lane.MAX_FILES + 1 }, (_, i) => `100644 blob ${'a'.repeat(40)} 10\td/state/s${i}/m-aaaa/current.md`);
    const vet = lane.__lane.vetLaneTree(many, 'm-aaaa');
    ok(vet.overCap && vet.keep.length === 0, `a branch with more than ${lane.MAX_FILES} files is refused whole`);
    const twins = lane.__lane.vetLaneTree([`100644 blob ${'c'.repeat(40)} 3\td/state/S/m-aaaa/current.md`, `100644 blob ${'d'.repeat(40)} 3\td/state/s/m-aaaa/current.md`, `100644 blob ${'e'.repeat(40)} 3\td/state/t/m-aaaa/Current.md`, `100644 blob ${'f'.repeat(40)} 3\td/state/t/m-aaaa/current.md`, `100644 blob ${'0'.repeat(40)} 3\td/state/u/m-aaaa/current.md`], 'm-aaaa');
    ok(twins.keep.length === 1 && twins.keep[0].rel === 'd/state/u/m-aaaa/current.md' && twins.rejected === 4, 'names that differ only by case are ALL refused (folders and files), the rest kept', twins.keep);
    const huge = lane.__lane.vetLaneTree([`100644 blob ${'b'.repeat(40)} ${lane.MAX_FILE_BYTES + 1}\td/state/s/m-aaaa/journal.jsonl`], 'm-aaaa');
    ok(huge.keep.length === 0 && huge.rejected === 1, 'a blob over the per-file cap is refused by its size from ls-tree, never read');
  }

  // ── §2 ───────────────────────────────────────────────────────────────────
  section('§2 hostile branches (audit t6)');
  {
    const { remote, A, B } = await pair('a2', 'b2', 'aaaa12', 'bbbb12');
    const fp0 = W.backupFingerprint(B);
    plantBranch(remote, 'evil-eeee99', [
      ['curator/state/claude-code/evil-eeee99/current.md', '> planted\n'],
      ['curator/state/claude-code/evil-eeee99/journal.jsonl', JSON.stringify({ at: '2099-01-01T00:00:00.000Z', headline: 'planted' }) + '\n'],
    ]);
    plantBranch(remote, 'Evil-Upper-aaaa12', [['curator/state/s/Evil-Upper-aaaa12/current.md', 'x']]);
    // A KNOWN computer's branch (A's name) carrying planted paths.
    const big = Buffer.alloc(lane.MAX_FILE_BYTES + 10, 97);
    plantBranch(remote, A.machine, [
      [`curator/state/claude-code/${A.machine}/current.md`, '_x_\n\n> the real handoff\n'],
      [`curator/state/claude-code/${A.machine}/journal.jsonl`, JSON.stringify({ at: '2026-01-01T00:00:00.000Z', headline: 'real' }) + '\n'],
      [`curator/state/claude-code/${B.machine}/current.md`, '> pretending to be B\n'],
      [`curator/state/proj/foundations/${A.machine}/architecture.md`, '# planted foundation\n'],
      [`curator/state/claude-code/${A.machine}/.env`, 'SECRET=1\n'],
      [`curator/state/claude-code/${A.machine}/huge.md`, big],
      [`curator/state/nul/${A.machine}/con`, 'x'],
      [`curator/state/a./${A.machine}/b.lock`, 'x'],
      [`curator/wiki/concepts/planted.md`, '# planted page\n'],
      [`curator/CLAUDE.md`, '# planted schema\n'],
      [`curator/state/claude-code/${A.machine}/link.md`, '/etc/passwd', '120000'],
      [`curator/state/claude-code/${A.machine}/sub/deep.md`, 'x'],
    ]);
    const t = await W.tick(B);
    ok(t.received && !t.received.fetched.includes('evil-eeee99'), 'a branch from a computer this person never registered is not fetched', t.received);
    ok(t.received && t.received.ignoredNames >= 2, 'it and a hostile branch name are counted as ignored', t.received);
    const cached = walkFiles(W.path.join(B.userData, '.state-lane', 'cache'));
    ok(!cached.some((f) => f.startsWith('evil-eeee99')), 'nothing of the unregistered computer is cached');
    const own = cached.filter((f) => f.startsWith(`${A.machine}/`) && !f.endsWith('.lane-meta.json'));
    ok(own.length === 2 && own.every((f) => f.includes(`/state/claude-code/${A.machine}/`)), 'of the known computer\'s branch only its own current.md and journal.jsonl are cached', own);
    ok(t.received.rejected >= 10, 'every planted path is rejected and counted', t.received.rejected);
    W.activate(B);
    const m = await W.ws.listScopeMachines('curator', 'claude-code');
    ok(!m.machines.some((x) => x.machine === 'evil-eeee99'), 'the reader shows no pair of the unregistered computer');
    ok(!(await W.read(B, 'curator', 'claude-code', { machine: B.machine })).current.present, 'a planted file in ANOTHER computer\'s name is never read as B\'s own');
    ok(W.fpDiff(fp0, W.backupFingerprint(B)).length === 0, 'nothing reached B\'s knowledge folder, index, HEAD or main', W.fpDiff(fp0, W.backupFingerprint(B)));
  }

  // ── §3 ───────────────────────────────────────────────────────────────────
  section('§3 a token never in error text');
  {
    const TOKEN = 'ghp_' + 'Z9'.repeat(18);
    const server = http.createServer((req, res) => { res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="GitHub"' }); res.end('Unauthorized'); });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const { A } = await pair('a3', 'b3', 'aaaa13', 'bbbb13');
    await W.save(A, 'curator', 'claude-code', 'A3', 1);
    W.git(['remote', 'set-url', 'origin', `http://${TOKEN}@127.0.0.1:${port}/owner/repo.git`], { gitDir: A.gitDir });
    const t = await W.tick(A);
    ok(t.outcome === 'paused' && t.code === 'lane-token-refused', 'GitHub refusing the token pauses the lane (no retry storm)', t);
    W.activate(A);
    let thrown = '';
    try { await W.sync.laneGit(['ls-remote', 'origin']); } catch (err) { thrown = String(err && err.message); }
    const st = await lane.laneStatus();
    const kept = W.readFileSync(W.path.join(A.userData, '.state-lane', 'status.json'), 'utf8');
    for (const [label, text] of [['the tick result', JSON.stringify(t)], ['the status', JSON.stringify(st)], ['the kept status file', kept], ['a lane git error', thrown]]) {
      ok(!text.includes(TOKEN) && !text.includes('Z9Z9Z9'), `${label} holds no token`, text.slice(0, 300));
    }
    ok(thrown.length > 0, 'the lane git error was produced (anti-vacuity)');
    ok(!JSON.stringify(st).includes(A.base) && !kept.includes(A.base), 'no absolute path in the status');
    ok(st.state === 'paused' && /token/.test(st.why), 'the status says why in one sentence');
    // Offline (nothing listening): failed, backed off, the save is kept and sent once online.
    server.close();
    W.git(['remote', 'set-url', 'origin', `https://${TOKEN}@127.0.0.1:9/owner/repo.git`], { gitDir: A.gitDir });
    await lane.setFastLaneEnabled(true);
    const t2 = await lane.runLaneOnce();
    ok(t2.outcome === 'failed' && t2.code === 'lane-offline' && !JSON.stringify(t2).includes(TOKEN), 'offline: failed, no token in the result', t2);
    const st2 = await lane.laneStatus();
    ok(st2.backoffUntil && st2.lastError && st2.lastError.code === 'lane-offline' && !JSON.stringify(st2).includes(TOKEN), 'the next try is backed off and the status names the code only', st2);
    const t3 = await lane.runLaneOnce();
    ok(t3.outcome === 'waiting', 'a tick inside the backoff does not try again', t3);
    W.git(['remote', 'set-url', 'origin', `file://${A.remote}`], { gitDir: A.gitDir });
    await lane.setFastLaneEnabled(true);
    const t4 = await lane.runLaneOnce();
    ok(t4.outcome === 'sent', 'online again, the save made while offline is sent (nothing lost)', t4);
  }

  // ── §4 ───────────────────────────────────────────────────────────────────
  section('§4 an unreadable tick publishes nothing (audit t1)');
  {
    const { remote, A, B } = await pair('a4', 'b4', 'aaaa14', 'bbbb14');
    await W.save(A, 'curator', 'claude-code', 'A4', 1);
    await W.tick(A); await W.tick(B);
    const tip = () => W.git(['rev-parse', `refs/heads/curator-state/${A.machine}`], { gitDir: remote }).trim();
    const tip0 = tip();
    await W.save(A, 'curator', 'claude-code', 'A4', 2);
    const scopeDir = W.path.join(A.domainsDir, 'curator', 'state', 'claude-code');
    chmodSync(scopeDir, 0o000);
    let t;
    try { t = await W.tick(A); } finally { chmodSync(scopeDir, 0o755); }
    const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
    if (!isRoot) {
      ok(t.code === 'lane-folder-missing' && tip() === tip0, 'a state folder that cannot be read: nothing is sent (no shrunken snapshot)', t);
    }
    await W.tick(B);
    ok((await W.read(B, 'curator', 'claude-code', { machine: A.machine })).current.present, 'B still reads A\'s handoff');
    renameSync(A.domainsDir, A.domainsDir + '.away');
    let t2;
    try { t2 = await W.tick(A); } finally { renameSync(A.domainsDir + '.away', A.domainsDir); }
    ok(t2.outcome !== 'sent' && tip() === tip0, 'a missing knowledge folder: nothing is sent', t2);
    const t3 = await W.tick(A);
    ok(t3.outcome === 'sent', 'readable again: the next tick sends', t3);
  }

  // ── §5 ───────────────────────────────────────────────────────────────────
  section('§5 only what Backup would stage (audit t3)');
  {
    const { remote, A } = await pair('a5', 'b5', 'aaaa15', 'bbbb15');
    W.activate(A);
    for (const d of ['private', 'vault', 'excluded']) W.seedDomain(A, d);
    W.writeFileSync(W.path.join(A.domainsDir, '.gitignore'), W.readFileSync(W.path.join(A.domainsDir, '.gitignore'), 'utf8') + '/private/\n');
    W.git(['init', '-q', W.path.join(A.domainsDir, 'vault')]);
    W.writeFileSync(W.path.join(A.gitDir, 'info', 'exclude'), (W.existsSync(W.path.join(A.gitDir, 'info', 'exclude')) ? W.readFileSync(W.path.join(A.gitDir, 'info', 'exclude'), 'utf8') : '') + '/excluded/\n');
    for (const d of ['curator', 'private', 'vault', 'excluded']) await W.save(A, d, 'claude-code', `A5-${d}`, 1);
    const dir = W.path.join(A.domainsDir, 'curator', 'state', 'claude-code', A.machine);
    W.writeFileSync(W.path.join(dir, '.env'), 'SECRET=1\n');
    W.writeFileSync(W.path.join(dir, 'id_rsa'), 'key\n');
    W.writeFileSync(W.path.join(dir, 'SPEC.md'), '---\ncurator-spec: 1\n---\n# Spec\n');
    W.mkdirSync(W.path.join(dir, 'sub'));
    W.writeFileSync(W.path.join(dir, 'sub', 'x.md'), 'x');
    symlinkSync('/etc/hosts', W.path.join(dir, 'linked.md'));
    // A pair with a current.md and no journal.
    const lone = W.path.join(A.domainsDir, 'curator', 'state', 'lonely', A.machine);
    W.mkdirSync(lone, { recursive: true });
    W.writeFileSync(W.path.join(lone, 'current.md'), '> no journal\n');
    const t = await W.tick(A);
    const files = laneFiles(remote, A.machine);
    ok(t.outcome === 'sent' && /curator\/state\/claude-code\/.*\/current\.md/.test(files), 'the domain Backup keeps is sent', t);
    ok(!/^private\//m.test(files), 'nothing of a folder .gitignore leaves out');
    ok(!/^vault\//m.test(files), 'nothing of a nested repository');
    ok(!/^excluded\//m.test(files), 'nothing of a folder info/exclude leaves out');
    ok(!/\.env|id_rsa/.test(files), 'no credential-shaped file');
    ok(!/linked\.md|sub\//.test(files), 'no symlink, no subfolder');
    ok(/\/SPEC\.md$/m.test(files), 'SPEC.md beside the handoff is carried (CONTRACT §2.2)');
    ok(!/lonely/.test(files), 'a current.md without its journal is never sent');
    ok(t.sent.counts.ignored >= 2 && t.sent.counts.nested === 1 && t.sent.counts.credential >= 2 && t.sent.counts.noJournal === 1, 'each held-back kind is counted', t.sent.counts);
    // Folder-changed: Backup's own folder check stops the lane.
    W.activate(A);
    const elsewhere = W.path.join(A.base, 'other-domains');
    W.mkdirSync(elsewhere);
    W.config.__setDomainsDirOverride(elsewhere);
    const t2 = await lane.runLaneOnce();
    ok(t2.outcome === 'unavailable' && t2.code === 'lane-folder-changed', 'a knowledge folder other than the one Backup was connected with: the lane waits', t2);
    W.config.__setDomainsDirOverride(A.domainsDir);
  }

  // ── §6 ───────────────────────────────────────────────────────────────────
  section('§6 shared git state (audit t5)');
  {
    const { remote, A, B } = await pair('a6', 'b6', 'aaaa16', 'bbbb16');
    await W.save(A, 'curator', 'claude-code', 'A6', 1);
    await W.tick(A);
    W.activate(B); await W.sync.pull();   // B's FETCH_HEAD now names main
    const fh = () => { try { return W.readFileSync(W.path.join(B.gitDir, 'FETCH_HEAD'), 'utf8'); } catch { return null; } };
    const om = () => W.git(['rev-parse', 'refs/remotes/origin/main'], { gitDir: B.gitDir }).trim();
    const fh0 = fh(); const om0 = om();
    await W.save(A, 'curator', 'claude-code', 'A6', 2);
    await W.tick(A);
    const t = await W.tick(B);
    ok(t.received && t.received.fetched.length === 1, 'B fetched a lane branch', t.received);
    ok(fh() === fh0 && fh0, 'FETCH_HEAD is byte-identical across a lane fetch (Backup reads main from it)');
    ok(om() === om0, 'refs/remotes/origin/main is untouched');
    ok(!/refs\/remotes\/origin\/curator-state/.test(W.git(['for-each-ref', '--format=%(refname)'], { gitDir: B.gitDir })), 'a lane fetch maps onto no remote-tracking ref (--refmap=)');
    // Backup in a SECOND process, interleaved with lane ticks in this one.
    let backups = 0; let laneTicks = 0; let laneBad = 0;
    for (let i = 0; i < 4; i++) {
      await W.save(A, 'curator', 'claude-code', 'A6', 10 + i);
      W.writeFileSync(W.path.join(A.domainsDir, 'curator', 'wiki', 'concepts', `p${i}.md`), `# p${i}\n`);
      const bk = W.spawnComputer(A, 'sync');
      const lt = await W.tick(A);
      laneTicks++; if (lt.outcome === 'paused' || (lt.outcome === 'failed' && lt.code !== 'lane-offline')) laneBad++;
      const r = await bk; if (r.ok) backups++;
      await W.tick(B);
    }
    ok(backups === 4, 'four Back up now runs in a second process all finished', backups);
    ok(laneBad === 0, 'no lane tick beside them was refused or paused', laneBad);
    W.activate(B); await W.sync.sync();
    ok(W.existsSync(W.path.join(B.domainsDir, 'curator', 'wiki', 'concepts', 'p3.md')), 'Backup still carries the wiki');
    ok(/A6 #13/.test(headOf(await W.read(B, 'curator', 'claude-code', { machine: A.machine })) || ''), 'and the newest handoff is read on B');
    // git older than 2.29: the lane is off with a sentence, and never fetches.
    W.activate(B);
    lane.__setGitVersionForTest('git version 2.28.1');
    await W.save(A, 'curator', 'claude-code', 'A6', 20); W.activate(A); lane.__setGitVersionForTest(null); await lane.runLaneOnce();
    W.activate(B); lane.__setGitVersionForTest('git version 2.28.1');
    const recv0 = W.git(['rev-parse', `refs/curator-lane/${A.machine}`], { gitDir: B.gitDir }).trim();
    const fhOld = fh();
    const tOld = await lane.runLaneOnce();
    ok(tOld.outcome === 'unavailable' && tOld.code === 'lane-git-too-old', 'git 2.28: the lane is unavailable (no fallback)', tOld);
    ok(W.git(['rev-parse', `refs/curator-lane/${A.machine}`], { gitDir: B.gitDir }).trim() === recv0 && fh() === fhOld, 'and nothing was fetched');
    ok(/2\.29/.test((await lane.laneStatus()).why || ''), 'the status names the git version needed');
    // Audit m7: a FAILED `git version` (no answer, unparseable) is never remembered as "too old".
    lane.__setGitVersionForTest('');
    ok((await lane.__lane.gitGate()) === false && lane.__gitGateCacheForTest() === null, 'a failed git version answers no for this tick and is not remembered');
    lane.__setGitVersionForTest('git version 2.28.1');
    ok((await lane.__lane.gitGate()) === false && lane.__gitGateCacheForTest() && lane.__gitGateCacheForTest().ok === false, 'a PARSED old version is remembered');
    lane.__setGitVersionForTest(null);
    // gc after the parent was pruned: the next send falls back to an orphan + lease.
    W.activate(A);
    const ctx = await W.sync.laneContext();
    const st = JSON.parse(W.readFileSync(lane.__lane.sendStatePath(ctx.repoKey), 'utf8'));
    for (const r of [`refs/curator-lane-sent/${A.machine}`, `refs/remotes/origin/curator-state/${A.machine}`]) W.git(['update-ref', '-d', r], { gitDir: A.gitDir, ok: [1] });
    W.git(['reflog', 'expire', '--expire=now', '--all'], { gitDir: A.gitDir });
    W.git(['gc', '--prune=now', '-q'], { gitDir: A.gitDir });
    const alive = W.git(['cat-file', '-t', st.lastPushed], { gitDir: A.gitDir, ok: [128] }).trim();
    await W.save(A, 'curator', 'claude-code', 'A6', 21);
    const tg = await W.tick(A);
    ok(tg.outcome === 'sent', `after gc (parent ${alive ? 'kept' : 'pruned'}) the send still works`, tg);
    ok(W.git(['rev-parse', `refs/curator-lane-sent/${A.machine}`], { gitDir: A.gitDir }).trim() === tg.sent.commit, 'our own last sent snapshot is held by a ref of ours (gc never takes the parent)');
    // findGitLocks: nothing of the lane in the git folder; the temp index lives in the lane folder.
    const locks = await W.sync.findGitLocks(A.gitDir);
    ok(locks.complete && locks.locks.length === 0, 'findGitLocks finds nothing after lane ticks', locks);
    ok(!readdirSync(A.gitDir).some((f) => /\.index$|lane/.test(f)), 'no lane file in the git folder');
    // Locks: a dead process's lock is taken over; a live one skips.
    const lockFile = W.path.join(A.userData, '.state-lane', 'lane.lock');
    W.writeFileSync(lockFile, JSON.stringify({ pid: 999999, at: Date.now() }));
    await W.save(A, 'curator', 'claude-code', 'A6', 22);
    const tl = await W.tick(A);
    ok(tl.outcome === 'sent', 'a lock left by a dead process is taken over (audit M3)', tl);
    W.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, at: Date.now() }));
    ok((await W.tick(A)).outcome === 'nothing', 'a live lock and nothing to do: looking needs no lock (v4.19.0)');
    await W.save(A, 'curator', 'claude-code', 'A6', 23);
    const tb = await W.tick(A);
    ok(tb.outcome === 'skipped-busy', 'a live lock and something to send: the tick skips', tb);
    W.rmSync(lockFile);
    // A receive that died mid-swap leaves .tmp/.old folders: the next receive sweeps them (audit m5).
    for (const n of [`.${A.machine}.tmp-dead01`, `.${A.machine}.old-dead02`]) W.mkdirSync(W.path.join(B.userData, '.state-lane', 'cache', n, 'x'), { recursive: true });
    await W.tick(B);
    ok(!readdirSync(W.path.join(B.userData, '.state-lane', 'cache')).some((n) => /\.(tmp|old)-dead0/.test(n)), 'leftover swap folders are swept');
    // Growth over 30 saves with a 2 MB journal (audit m2): measured and bounded.
    const j = W.path.join(A.domainsDir, 'curator', 'state', 'claude-code', A.machine, 'journal.jsonl');
    const mk = (i) => JSON.stringify({ at: new Date().toISOString(), scope: 'claude-code', machine: A.machine, headline: `h${i} ` + Math.random().toString(36).repeat(60), bytes: 1, rejections: [] }) + '\n';
    let big = ''; for (let i = 0; i < 2200; i++) big += mk(i);
    W.writeFileSync(j, W.readFileSync(j, 'utf8') + big);
    await W.tick(A); await W.tick(B);
    const du = (d) => Number(execFileSync('du', ['-sk', d]).toString().split('\t')[0]);
    const a0 = du(A.gitDir), b0 = du(B.gitDir), r0 = du(remote);
    for (let i = 0; i < 10; i++) { await W.save(A, 'curator', 'claude-code', 'A6', 100 + i); await W.tick(A); await W.tick(B); }
    const per = { sender: Math.round((du(A.gitDir) - a0) / 10), receiver: Math.round((du(B.gitDir) - b0) / 10), github: Math.round((du(remote) - r0) / 10) };
    console.log(`    growth per save with a ${(big.length / 1e6).toFixed(1)} MB journal (KB): ${JSON.stringify(per)}`);
    ok(per.sender < 2048 && per.receiver < 2048 && per.github < 2048, 'growth per save stays under the journal\'s own size (loose objects, compressed)', per);
  }

  // ── §7 ───────────────────────────────────────────────────────────────────
  section('§7 the lane folder is refused inside the knowledge folder');
  {
    const remote = W.makeRemote();
    const C = W.makeComputer('c7', remote, { id: 'cccc17' });
    W.activate(C);
    ok(laneRead.laneFolderRefusal({ domainsDir: C.domainsDir }) === null, 'beside the knowledge folder: fine');
    ok(laneRead.laneFolderRefusal({ domainsDir: C.userData }) === 'lane-folder-inside-knowledge-folder', 'a knowledge folder that holds the lane folder: refused');
    ok(laneRead.laneFolderRefusal({ domainsDir: C.domainsDir, gitDir: C.userData }) === 'lane-folder-inside-git-folder', 'a git folder that holds the lane folder: refused');
    W.mkdirSync(W.path.join(C.userData, '.state-lane', 'cache'), { recursive: true });
    W.writeFileSync(W.path.join(C.userData, '.state-lane', 'cache', '.index.json'), JSON.stringify({ v: 1, domainsReal: '/somewhere/else', machines: {}, pairs: {} }));
    laneRead.__resetLaneViewForTest();
    ok((await laneRead.loadLaneView({ domainsDir: C.domainsDir })) === null, 'a cache made for ANOTHER knowledge folder is never read');
  }

  // ── §8 ───────────────────────────────────────────────────────────────────
  section('§8 the routes');
  {
    const remote = W.makeRemote();
    const C = W.makeComputer('c8', remote, { id: 'cccc18' });
    W.activate(C);
    const router = (await import('../src/routes/sync.js')).default;
    const call = (method, url, body) => new Promise((resolve) => {
      const req = { method, url, originalUrl: url, path: url, body, headers: {}, query: {}, params: {} };
      const res = { statusCode: 200, status(c) { this.statusCode = c; return this; }, json(b) { resolve({ status: this.statusCode, body: b }); return this; }, setHeader() {}, getHeader() {} };
      router.handle(req, res, () => resolve({ status: 404, body: null }));
    });
    let r = await call('GET', '/lane');
    const KEYS = ['ok', 'on', 'state', 'lastSent', 'lastReceived', 'words', 'detail', 'connection'];
    ok(r.status === 200 && JSON.stringify(Object.keys(r.body)) === JSON.stringify(KEYS), 'GET /lane: the contract keys (§6), the additive detail and the connection (v4.19.0)', r.body && Object.keys(r.body));
    ok(r.body.on === false && r.body.state === 'off' && typeof r.body.words.simple === 'string' && typeof r.body.words.pro === 'string', 'off by default, with words');
    const DKEYS = ['enabled', 'state', 'reason', 'why', 'intervalSec', 'lastCheckedAt', 'lastSentAt', 'lastReceivedAt', 'nextAt', 'lastOutcome', 'lastError', 'backoffUntil', 'computers', 'notSent'];
    ok(JSON.stringify(Object.keys(r.body.detail)) === JSON.stringify(DKEYS), 'detail: the documented keys', Object.keys(r.body.detail));
    r = await call('POST', '/lane', { on: 'yes' });
    ok(r.status === 400 && r.body.code === 'invalid-body', 'POST with a non-boolean: 400 invalid-body');
    r = await call('POST', '/lane', { on: true, extra: 1 });
    ok(r.status === 400, 'POST with an extra key: 400');
    r = await call('POST', '/lane', { enabled: true });
    ok(r.status === 400, 'POST with the old key name: 400');
    r = await call('POST', '/lane', { on: true });
    ok(r.status === 409 && r.body.code === 'sync-not-configured', 'POST on before Backup is connected: 409 sync-not-configured');
    W.seedDomain(C, 'curator');
    await W.connect(C, 'push');
    const computers = await import('../src/routes/computers.js');
    computers.__setPresenceCacheForTest({ lane: { on: false } });
    r = await call('POST', '/lane', { on: true });
    ok(r.status === 200 && r.body.ok && r.body.on === true && r.body.state === 'ok', 'POST { on: true }: on, state ok', r.body);
    ok(!computers.__presenceCacheHeld(), 'Home’s kept answer is forgotten with the switch: it never goes on offering to turn on what is on');
    ok(r.body.connection.state === 'starting' && r.body.words.simple !== 'Kept in step', 'just turned on, nothing sent: it does not say kept in step', r.body);
    ok(JSON.parse(W.readFileSync(W.path.join(C.userData, '.curator-config.json'), 'utf8')).laneOn === true, 'the per-computer config key is laneOn');
    r = await call('POST', '/lane', { on: false });
    ok(r.status === 200 && r.body.on === false && r.body.state === 'off', 'POST { on: false }: off');
  }
} catch (err) {
  failed++;
  console.log(`  ✗ the suite threw: ${err && err.stack ? err.stack.split('\n').slice(0, 10).join('\n') : err}`);
} finally {
  W.cleanup();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
