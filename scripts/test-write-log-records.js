#!/usr/bin/env node
/**
 * test-write-log-records.js — OFFLINE, real git, a local bare remote, two invented computers (v4.26.0).
 *
 * `<domain>/.mcp-write-log.jsonl` gets one line per write over the MCP. It is meant to stay on its computer (it is in the
 * folder's .gitignore), but a backup that held it before that rule existed goes on carrying it: git ignores no file it
 * already follows. There, two computers that both wrote made Backup keep git's text and put this computer's WHOLE file beside
 * it, `….kept-<computer>-<time>`, at every meeting (3,008 lines the first time, on a real pair).
 *
 * Now its lines are merged as a set of records (sync-records.js, 'writes'), in the order of time, and the copies that lie
 * there are joined in and removed, each only after every line of it was read back from the file (sync.js foldWriteLogCopies).
 *
 * ISOLATION. Temp dirs only, CURATOR_NO_OPEN=1, no network.
 * Run: node scripts/test-write-log-records.js
 */
import { execSync } from 'child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, rmSync, appendFileSync, symlinkSync, unlinkSync, chmodSync, lstatSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

const ROOT_TMP = mkdtempSync(path.join(tmpdir(), 'curator-write-log-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT_TMP, 'user-data');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(ROOT_TMP, 'unused-domains');
process.env.CURATOR_NO_OPEN = '1';
mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR);
mkdirSync(process.env.CURATOR_TEST_DOMAINS_DIR);

const sync = await import('../src/brain/sync.js');
const records = await import('../src/brain/sync-records.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
const { __setSyncTestOverrides, setup, pull, push } = sync;

const sh = (cmd, cwd = ROOT_TMP) =>
  execSync(cmd, { cwd, stdio: 'pipe', env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' } }).toString();

let passed = 0;
let failed = 0;
const failures = [];
function ok(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); }
  else { failed++; failures.push(msg); console.log(`  ✗ ${msg}`); }
}
const eq = (a, b, msg) => ok(a === b, `${msg}${a === b ? '' : ` (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`}`);
const section = (t) => console.log(`\n${t}\n`);

let n = 0;
function write(base, rel, text) {
  const p = path.join(base, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, text);
}
function append(base, rel, text) {
  const p = path.join(base, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  appendFileSync(p, text);
}
const read = (base, rel) => readFileSync(path.join(base, rel), 'utf8');

function computer(remote, name) {
  const dir = path.join(ROOT_TMP, `${name}-${++n}`);
  mkdirSync(dir);
  const c = {
    name,
    domains: path.join(dir, 'folder'),
    gitDir: path.join(dir, 'gitdir'),
    configFile: path.join(dir, 'config.json'),
    url: `file://${remote}`,
    use() {
      __setDomainsDirOverride(c.domains);
      __setSyncTestOverrides({ gitDir: c.gitDir, configFile: c.configFile });
      return c;
    },
  };
  mkdirSync(c.domains);
  return c.use();
}
function newRemote() {
  const r = path.join(ROOT_TMP, `remote-${++n}.git`);
  sh(`git init -q --bare -b main "${r}"`);
  return r;
}
const remoteBlob = (remote, p) => sh(`git --git-dir="${remote}" show "main:${p}"`);
const remoteHead = (remote) => sh(`git --git-dir="${remote}" rev-parse main`).trim();
const isAncestor = (remote, a, b) => {
  try { sh(`git --git-dir="${remote}" merge-base --is-ancestor ${a} ${b}`); return true; } catch { return false; }
};

const LOG = 'd/.mcp-write-log.jsonl';
const line = (by, sec) => `{"ts":"2026-12-28T10:00:${String(sec).padStart(2, '0')}.000Z","tool":"compile_to_wiki","by":"${by}"}\n`;
/** The names in the file, in its order; a line that cannot be read as itself. */
const names = (t) => t.split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l).by; } catch { return l; } }).join(' ');
const log = (c) => names(read(c.domains, LOG));
const copies = (c) => readdirSync(path.join(c.domains, 'd')).filter((f) => f.includes('.kept-')).sort();
const G = (c) => `git --git-dir="${c.gitDir}" --work-tree="${c.domains}" -c user.name=x -c user.email=x@invalid`;
const COPY = (w) => `${LOG}.kept-${w}`;

/** Two computers whose backup has held the file since before the ignore rule. `files`: more to seed. */
async function pair(files = {}, start = line('old', 1)) {
  const remote = newRemote();
  const A = computer(remote, 'a');
  write(A.domains, 'd/CLAUDE.md', 'schema\n');
  write(A.domains, 'd/wiki/index.md', '# Index\n');
  for (let i = 0; i < 40; i++) write(A.domains, `d/wiki/concepts/c${i}.md`, `# C${i}\n`);
  write(A.domains, LOG, start);
  for (const [p, t] of Object.entries(files)) write(A.domains, p, t);
  await setup(A.url, 't', 'push');
  sh(`${G(A)} add -f -A d && ${G(A)} commit -qm "before the rule" && ${G(A)} push -q origin HEAD:main`);
  const B = computer(remote, 'b');
  await setup(B.url, 't', 'pull');
  return { remote, A, B };
}
const press = async (c, change) => { c.use(); if (change) change(c.domains); return sync.sync(); };
/** … and the question about deleted files answered yes, as often as it is asked. */
async function pressYes(c, change) {
  c.use(); if (change) change(c.domains);
  for (let i = 0; i < 3; i++) { try { return await sync.sync({ confirmDeletions: yes }); } catch (e) { const t = e.curatorSyncDetails?.confirmToken; if (!t) throw e; yes.push(t); } }
  return sync.sync({ confirmDeletions: yes });
}
const yes = [];
const add = (by, sec) => (d) => append(d, LOG, line(by, sec));
/** What v4.25.0 does with it: git's text, and this computer's whole file beside it, sent. */
function oldPress(c, change, stamp) {
  change(c.domains);
  const mine = readFileSync(path.join(c.domains, LOG));
  sh(`${G(c)} add -A && ${G(c)} commit -qm auto-save && ${G(c)} fetch -q origin main`);
  sh(`${G(c)} merge -q --no-edit -X theirs FETCH_HEAD`);
  writeFileSync(path.join(c.domains, COPY(stamp)), mine);
  sh(`${G(c)} add -A && ${G(c)} commit -qm settled && ${G(c)} push -q origin HEAD:main`);
}

try {
  section('1. The rule (sync-records.js)');
  {
    eq(records.recordKind(LOG), 'writes', 'the write log is a record file');
    for (const p of ['.mcp-write-log.jsonl', 'd/wiki/.mcp-write-log.jsonl', `${LOG}.kept-mac-20261228T100000Z`, '.curator/.mcp-write-log.jsonl', '../.mcp-write-log.jsonl', 'd/mcp-write-log.jsonl']) eq(records.recordKind(p), null, `and this is not: ${p}`);
    const M = (b, o, t) => records.mergeRecordFile('writes', b === null ? null : Buffer.from(b, 'latin1'), Buffer.from(o, 'latin1'), Buffer.from(t, 'latin1'), null).toString('latin1');
    const [a, b, c, d] = [line('a', 1), line('b', 2), line('c', 3), line('d', 4)];
    eq(M(a, a + c, a + b + d), a + b + c + d, 'lines of both computers, in the order of time');
    eq(M(a, a + b + d, a + c), a + b + c + d, 'the same bytes, whichever computer merges');
    const same = [line('x', 2), line('m', 2)];
    eq(M(a, a + same[0], a + same[1]), a + same[1] + same[0], 'of one time: by their text');
    eq(M(a, a + b, a + b), a + b, 'a line both have stands once');
    eq(M(a, a + b + b, a + c), a + b + b + c, 'a line one computer wrote twice stays twice');
    eq(M(a + b + c, a + c, a + b + c + d), a + c + d, 'a line deleted here stays deleted');
    eq(M(a + b + c, a + b + c + d, a + c), a + c + d, 'a line deleted there stays deleted');
    eq(M(null, a + b, a + c), a + b + c, 'without a common version: both, none doubled');
    const zone = '{"ts":"2026-12-28T11:00:02.500+01:00","by":"z"}\n';
    eq(M(a, a + c, a + zone), a + zone + c, 'the time counts, not how it is written');
    const broken = '{"ts":"2026-12-28T10:00:0\n'; const noTime = '{"by":"n"}\n'; const bytes = Buffer.from([0x7b, 0xff, 0xa0, 0x20]).toString('latin1');
    eq(M(a, a + broken + c, a + noTime + b), noTime + broken + a + b + c, 'a line without a time that can be read is kept as it is, before the others');
    eq(M(a, a + bytes, a + b), bytes + '\n' + a + b, 'its bytes too, and a last line without an ending gets one');
    const cut = d.replace(/\n$/, '');
    eq(M(a, a + b, a + cut), a + b + d, '★ the latest line came without an ending: the file ends with one, or the MCP’s next line is glued to it');
    eq(M(a, a + b.replace('\n', '\r\n'), a + cut), a + b.replace('\n', '\r\n') + cut + '\r\n', '… the ending this computer’s file has');
    eq(M(a, a + c.replace('\n', '\r\n'), a + c), a + c.replace('\n', '\r\n'), 'the same line with other line endings is one line');
    const U = (x, y) => records.joinWrites(Buffer.from(x, 'latin1'), Buffer.from(y, 'latin1')).toString('latin1');
    eq(U(a + c, a + b), a + b + c, 'a copy: what it has more comes in, what both have stays once');
    eq(U(a + b, a + cut), a + b + d, '★ … and so when a copy is joined in');
    eq(U(a + b, a), a + b, 'a copy with nothing new changes no byte');
    eq(U(b + a, a), b + a, '… nor the order somebody gave the file');
    ok(records.holdsWrites(Buffer.from(a + b), Buffer.from(b)) && !records.holdsWrites(Buffer.from(a), Buffer.from(b)) && !records.holdsWrites(Buffer.from(a), Buffer.from(a + a)), 'proof that a file holds every line of another, as often');
    // It only grows. Before v4.26.0 every line cost as much as the whole file: 10,000 lines took 11 s, these minutes.
    const many = Array.from({ length: 30000 }, (_, i) => `{"ts":"${new Date(1.7e12 + i * 1000).toISOString()}","n":${i},"p":"${'x'.repeat(200)}"}\n`).join('');
    const t0 = Date.now(); const big = M(many, many + a, many + b); const ms = Date.now() - t0;
    ok(big === many + a + b && ms < 10000, `30,000 lines (${(big.length / 1e6).toFixed(0)} MB) in ${ms} ms`);
  }

  section('2. Two computers, meeting after meeting');
  {
    const { remote, A, B } = await pair();
    await press(B, add('b1', 2)); await press(A, add('a1', 3)); await press(B, add('b2', 4)); await press(A, add('a2', 5)); await press(B);
    for (const c of [A, B]) { eq(log(c), 'old b1 a1 b2 a2', `★ every line once, by time, on ${c.name}`); eq(copies(c).length, 0, `★ and no copy beside it on ${c.name}`); }
    eq(remoteBlob(remote, LOG), read(A.domains, LOG), 'GitHub holds the same bytes'); eq(read(B.domains, LOG), read(A.domains, LOG), 'and so does the other computer');
    const r = await press(A);
    eq(names(remoteBlob(remote, LOG)), 'old b1 a1 b2 a2', 'a press with nothing new changes nothing'); ok(!r.pull?.settled, 'and says nothing');
  }
  {
    const { A, B } = await pair({}, line('old', 1) + line('gone', 2));
    await press(B, (d) => { write(d, LOG, line('old', 1) + line('b1', 4)); }); await press(A, add('a1', 3)); await press(B);
    for (const c of [A, B]) eq(log(c), 'old a1 b1', `a line deleted on one computer stays deleted on ${c.name}`);
  }
  {
    const broken = '{"ts":"2026-12-28T10:0';
    const { A, B } = await pair();
    await press(B, (d) => append(d, LOG, broken)); await press(A, add('a1', 3)); await press(B);
    for (const c of [A, B]) eq(log(c), `${broken} old a1`, `a half-written line is kept as it is on ${c.name}`);
  }
  {
    const { remote, A, B } = await pair();
    await pressYes(B, (d) => { sh(`mv "${d}/d" "${d}/renamed"`); append(d, 'renamed/.mcp-write-log.jsonl', line('b1', 2)); });
    await pressYes(A, add('a1', 3)); await pressYes(B);
    // Under a new name the ignore rule holds, so a renamed domain's log is private from then on (as before v4.26.0).
    let there = true; try { remoteBlob(remote, 'renamed/.mcp-write-log.jsonl'); } catch { there = false; }
    ok(!there, 'a domain renamed on the other computer: its log is no longer sent under the new name');
    eq(names(read(B.domains, 'renamed/.mcp-write-log.jsonl')), 'old b1', 'the renaming computer keeps its lines there'); eq(log(A), 'old a1', 'and this one’s stay where it wrote them');
  }
  {
    const { A, B } = await pair();
    await press(B, (d) => unlinkSync(path.join(d, LOG))); await press(A, add('a1', 3)); await press(B);
    for (const c of [A, B]) eq(log(c), 'old a1', `the whole file deleted there, written to here: it stays (a change beats a deletion) on ${c.name}`);
  }

  section('3. A computer that never carried it');
  {
    const remote = newRemote(); const A = computer(remote, 'a');
    write(A.domains, 'd/CLAUDE.md', 's\n'); write(A.domains, 'd/wiki/index.md', '# I\n'); write(A.domains, LOG, line('a', 1)); write(A.domains, COPY('mine'), line('b', 2));
    await setup(A.url, 't', 'push'); await press(A, add('c', 3));
    let there = true; try { remoteBlob(remote, LOG); } catch { there = false; }
    ok(!there, 'an ordinary backup still never sends the write log'); eq(log(A), 'a c', 'its file is left alone'); eq(copies(A).length, 1, 'and so is a file beside it');
  }

  section('4. The copies that lie there already');
  {
    const { remote, A, B } = await pair({ [COPY('mac-20261220T100000Z')]: line('old', 1) + line('lost1', 2), [COPY('win-20261221T100000Z')]: line('old', 1) + line('lost1', 2) + line('lost2', 3) });
    await press(A); eq(log(A), 'old lost1 lost2', '★ their lines are in the file, each once'); eq(copies(A).length, 0, '★ and the copies are gone');
    await press(B); eq(log(B), 'old lost1 lost2', 'on the other computer too'); eq(copies(B).length, 0, 'without them there');
    eq(read(A.domains, LOG), read(B.domains, LOG), 'the same bytes');
    eq(sh(`git --git-dir="${remote}" ls-tree -r --name-only main`).split('\n').filter((f) => f.includes('.kept-')).length, 0, 'and none is left on GitHub');
    const before = remoteHead(remote); await press(A); await press(B); eq(remoteHead(remote), before, 'once: the next presses make no commit');
  }
  {
    const { A, B } = await pair({ [COPY('mac-20261220T100000Z')]: line('old', 1) + line('lost', 2) });
    B.use(); add('b', 4)(B.domains); await pull();                          // both join the copy in before either has met the other
    await press(A, add('a', 3)); await press(B); await press(A);
    for (const c of [A, B]) { eq(log(c), 'old lost a b', `both computers joined the same copy at once: nothing doubled on ${c.name}`); eq(copies(c).length, 0, `no copy on ${c.name}`); }
  }
  {
    const many = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [COPY(`mac-2026122${i}T100000Z`), line('old', 1) + line(`l${i}`, 10 + i)]));
    const { A, B } = await pair(many);
    await press(A); eq(copies(A).length, 5, 'at most two copies go with one press: an older version there would ask before it deletes more');
    await press(A); await press(A); await press(A); eq(copies(A).length, 0, 'the next presses take the rest');
    eq(log(A), 'old l0 l1 l2 l3 l4 l5 l6', 'every line is there');
    let asked = null; try { await press(B); } catch (e) { asked = e; }
    ok(!asked, `★ seven copies gone at once: nobody is asked whether to delete them${asked ? ` (${asked.message})` : ''}`); eq(copies(B).length, 0, 'gone there too');
  }
  {
    const { A, B } = await pair({ [COPY('mac-20261220T100000Z')]: line('old', 1) + line('lost', 2), 'd/x.kept-1': 'mine', ...Object.fromEntries(['1', '2', '3', '4', '5'].map((n) => [`d/wiki/concepts/p${n}.md`, '# P\n'])) });
    await press(A, (d) => { for (const n of ['1', '2', '3', '4', '5']) unlinkSync(path.join(d, `d/wiki/concepts/p${n}.md`)); });
    eq(log(A), 'old lost', 'five pages deleted and a copy joined in with one press: no question'); eq(copies(A).join(), 'x.kept-1', 'and another file’s kept copy is not touched');
    // Six real pages still ask: the copies make room for nothing.
    let asked = null; try { await press(B, (d) => { for (let i = 0; i < 6; i++) unlinkSync(path.join(d, `d/wiki/concepts/c${i}.md`)); }); } catch (e) { asked = e; }
    ok(asked && /delet/i.test(asked.message), 'six pages deleted still ask');
  }
  {
    const many = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [COPY(`mac-2026122${i}T100000Z`), line(`only${i}`, 10 + i)]));
    const { A } = await pair(many);
    let asked = null; try { await press(A, (d) => { for (const f of Object.keys(many)) unlinkSync(path.join(d, f)); }); } catch (e) { asked = e; }
    ok(asked && /delet/i.test(asked.message), '★ six copies deleted by hand whose lines are nowhere else: Backup asks');
  }
  {
    // A path that is no copy has no log to be looked up in, whatever a domain is called.
    const empty = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`d/wiki/concepts/empty${i}.md`, '']));
    const { A } = await pair({ ...empty, 'undefined/CLAUDE.md': 's\n', 'undefined/.mcp-write-log.jsonl': line('u', 1) });
    sh(`${G(A)} add -f -A undefined && (${G(A)} commit -qm u || true) && ${G(A)} push -q origin HEAD:main`);
    ok(sh(`${G(A)} ls-files undefined`).includes('.mcp-write-log.jsonl'), 'PREMISE: a domain named “undefined” whose log is carried');
    let asked = null; try { await press(A, (d) => { for (const f of Object.keys(empty)) unlinkSync(path.join(d, f)); }); } catch (e) { asked = e; }
    ok(asked && /delet/i.test(asked.message), '★ six empty files deleted: Backup asks, also beside a domain named “undefined”');
  }
  {
    // One log that cannot be joined into (a link) holds up nobody else's copies.
    const { A } = await pair({ [COPY('mac-1')]: line('old', 1) + line('lost', 2), 'e/CLAUDE.md': 's\n', 'e/.mcp-write-log.jsonl': line('e1', 1), 'e/.mcp-write-log.jsonl.kept-mac-1': line('e2', 2) });
    sh(`${G(A)} add -f -A e && ${G(A)} commit -qm e`);
    write(A.domains, 'elsewhere.txt', line('old', 1)); unlinkSync(path.join(A.domains, LOG)); symlinkSync('../elsewhere.txt', path.join(A.domains, LOG));
    await press(A);
    eq(copies(A).length, 1, 'PREMISE: the log is a link, its copy waits');
    eq(names(read(A.domains, 'e/.mcp-write-log.jsonl')), 'e1 e2', '★ and the copy of the next domain is joined in with the same press');
  }

  section('5. A copy is removed only when every line of it was read back');
  {
    const c1 = COPY('mac-20261220T100000Z'); const c2 = COPY('mac-20261221T100000Z');
    const { A } = await pair({ [c1]: line('old', 1) + line('lost', 2) });
    A.use(); sync.__testing.setWriteLogHook(async (step, f) => { if (step === 'joined') writeFileSync(f, line('old', 1)); });   // somebody puts the old file back
    await press(A); eq(copies(A).length, 1, '★ the line is not in the file: the copy stays');
    sync.__testing.setWriteLogHook(async (step, f, copy) => { if (step === 'joined') appendFileSync(copy, line('late', 9)); });
    await press(A); eq(copies(A).length, 1, '★ the copy grew meanwhile: it stays');
    sync.__testing.setWriteLogHook(async (step) => { if (step === 'joined') throw new Error('stopped here'); });
    let threw = false; try { await press(A); } catch { threw = true; }
    ok(!threw, 'a failure there never fails the backup'); eq(copies(A).length, 1, 'and removes nothing');
    sync.__testing.setWriteLogHook(null);
    await press(A); eq(copies(A).length, 0, 'the next press finishes it'); eq(log(A), 'old lost late', 'with every line');
    // Not a file of ours to remove.
    write(A.domains, 'outside.txt', line('out', 7)); symlinkSync(path.join(A.domains, 'outside.txt'), path.join(A.domains, c2));
    write(A.domains, `${LOG}.kept-here-mac-20261222T100000Z`, line('here', 8)); mkdirSync(path.join(A.domains, `${LOG}.kept-dir`));
    await press(A); eq(log(A), 'old lost late', 'a link, a folder, a copy that Backup promised to keep on this computer only: not joined in'); eq(copies(A).length, 3, 'and not removed');
    unlinkSync(path.join(A.domains, LOG)); write(A.domains, c1, line('last', 9)); await press(A);
    ok(existsSync(path.join(A.domains, c1)) && !existsSync(path.join(A.domains, LOG)), 'the file itself is gone: its copy is the last one and stays');
    // … and that holds up no other domain.
    write(A.domains, 'e/CLAUDE.md', 's\n'); write(A.domains, 'e/.mcp-write-log.jsonl', line('e1', 1)); write(A.domains, 'e/.mcp-write-log.jsonl.kept-mac-1', line('e2', 2));
    sh(`${G(A)} add -f -A e && ${G(A)} commit -qm e`); await press(A);
    eq(names(read(A.domains, 'e/.mcp-write-log.jsonl')), 'e1 e2', 'the copies of another domain are joined in all the same');
  }

  section('6. An agent writes while Backup runs');
  {
    const { A, B } = await pair();
    await press(B, add('b1', 2)); let n = 0;
    A.use(); sync.__testing.setWriteLogHook(async (step, f) => { if (step === 'settle') { n++; appendFileSync(f, line('during', 6)); } });
    await press(A, add('a1', 3)); sync.__testing.setWriteLogHook(null);
    ok(n > 0, 'PREMISE: the line was written after git’s merge, before the settle step');
    eq(log(A), 'old b1 a1 during', '★ this computer’s lines and the new one are there'); eq(copies(A).length, 0, 'without a copy');
    await press(B); eq(log(B), 'old b1 a1 during', 'and on the other computer');
  }

  section('7. A merge stopped in the middle');
  {
    const { A, B } = await pair();                                           // killed between git's merge and the settle step
    await press(B, add('b1', 2)); add('a1', 3)(A.domains);
    sh(`${G(A)} add -A && ${G(A)} commit -qm local && ${G(A)} fetch -q origin main && ${G(A)} merge -q --no-edit -X theirs FETCH_HEAD`);
    eq(log(A), 'old b1', 'PREMISE: git alone dropped this computer’s line');
    await press(A); eq(log(A), 'old b1 a1', '★ the next press brings it back'); await press(B); eq(log(B), 'old b1 a1', 'on both');
  }
  {
    const { A, B } = await pair();                                           // … and an agent wrote after the stop
    await press(B, add('b1', 2)); add('a1', 3)(A.domains);
    sh(`${G(A)} add -A && ${G(A)} commit -qm local && ${G(A)} fetch -q origin main && ${G(A)} merge -q --no-edit -X theirs FETCH_HEAD`);
    add('later', 5)(A.domains);
    await press(A); eq(log(A), 'old b1 a1 later', '★ killed after the merge, then written to: every line'); eq(copies(A).length, 0, 'no copy');
  }
  {
    const { A, B } = await pair();                                           // the merge itself was never committed
    await press(B, add('b1', 2)); add('a1', 3)(A.domains);
    sh(`${G(A)} add -A && ${G(A)} commit -qm local && ${G(A)} fetch -q origin main && ${G(A)} merge -q --no-commit -X theirs FETCH_HEAD`);
    add('later', 5)(A.domains); ok(existsSync(path.join(A.gitDir, 'MERGE_HEAD')), 'PREMISE: a merge is in progress');
    await press(A); eq(log(A), 'old b1 a1 later', '★ finished, with the line written after the stop'); await press(B); eq(log(B), 'old b1 a1 later', 'on both');
  }
  {
    const { A, B } = await pair();                                           // a merge somebody started by hand, with git's marks in the file
    await press(B, add('b1', 2)); add('a1', 3)(A.domains);
    try { sh(`${G(A)} add -A && ${G(A)} commit -qm local && ${G(A)} fetch -q origin main && ${G(A)} merge -q --no-edit FETCH_HEAD`); } catch { /* the conflict */ }
    ok(/^<<<<<<< /m.test(read(A.domains, LOG)), 'PREMISE: git stopped with its marks in the file');
    let said = ''; try { await press(A); } catch (e) { said = e.message; }
    ok(/clash marks/.test(said) && /mcp-write-log/.test(said), 'refused by name, as for every file, and nothing is sent');
    write(A.domains, LOG, read(A.domains, LOG).replace(/^(?:<<<<<<<|=======|>>>>>>>).*\n/gm, ''));
    await press(A); eq(log(A), 'old b1 a1', 'the marks taken out: both lines'); await press(B); eq(log(B), 'old b1 a1', 'on both');
  }
  {
    const { A } = await pair({ [COPY('mac-20261220T100000Z')]: line('old', 1) + line('lost', 2) });
    write(A.domains, LOG, line('old', 1) + line('lost', 2));                 // killed after the lines went in, before the copy went
    await press(A); eq(log(A), 'old lost', '★ stopped before the copy was removed: joined in once, not twice'); eq(copies(A).length, 0, 'and the copy goes now');
  }

  section('7b. A log that is a symbolic link, and one that never stands still');
  {
    const { remote, A, B } = await pair();
    const said = []; const real = console.error;
    const listen = async (f) => { said.length = 0; console.error = (...a) => { said.push(a.join(' ')); }; try { await f(); return ''; } catch (e) { return String(e.message); } finally { console.error = real; } };
    const linked = (to) => (d) => { write(d, to, line(to, 4)); unlinkSync(path.join(d, LOG)); symlinkSync(`../${to}`, path.join(d, LOG)); };
    const page = (x) => (d) => write(d, `d/wiki/concepts/new-${x}.md`, `# ${x}\n`);
    const E = 'e/.mcp-write-log.jsonl';                                       // a second domain: its log comes after the link
    write(A.domains, 'e/CLAUDE.md', 's\n'); write(A.domains, E, line('e0', 1)); sh(`${G(A)} add -f -A e && ${G(A)} commit -qm e`);
    await press(A); await press(B);
    await press(B, (d) => { linked('of-b')(d); page('b')(d); append(d, E, line('eb', 2)); });
    const refusedWith = await listen(() => press(A, (d) => { linked('of-a')(d); page('a')(d); append(d, E, line('ea', 3)); }));
    eq(refusedWith, '', '★ both computers made the log a link: the backup goes through');
    ok(lstatSync(path.join(A.domains, LOG)).isSymbolicLink() && names(read(A.domains, 'of-a')) === 'of-a' && names(read(A.domains, 'of-b')) === 'of-b', 'the link stays a link, and what it points to is not touched');
    eq(names(read(A.domains, E)), 'e0 eb ea', '★ the log after it is joined all the same');
    ok(existsSync(path.join(A.domains, 'd/wiki/concepts/new-b.md')) && remoteBlob(remote, 'd/wiki/concepts/new-a.md') === '# a\n', '★ the pages arrive, both ways');
    ok(said.some((l) => /a write log is a link/.test(l)) && !said.some((l) => l.includes(ROOT_TMP)), 'the app log says it, without the folder');
    eq(await listen(() => press(B)), '', 'the other computer backs up too'); ok(existsSync(path.join(B.domains, 'd/wiki/concepts/new-a.md')) && names(read(B.domains, E)) === 'e0 eb ea', 'and has everything');
    eq(await listen(() => press(A, page('a2'))), '', 'and so does the next press'); ok(remoteBlob(remote, 'd/wiki/concepts/new-a2.md') === '# a2\n', 'which sends its page');
  }
  {
    const { A, B } = await pair(); await press(B, add('b1', 2)); const said = []; const real = console.error; let rounds = 0;
    const { __setHandoffFilesForTest } = await import('../src/brain/handoff-files.js');
    __setHandoffFilesForTest({ hook: async (step, f) => { if (step === 'computed' && f.endsWith('.mcp-write-log.jsonl')) { rounds++; const t = readFileSync(f); unlinkSync(f); writeFileSync(f + '.x', ''); writeFileSync(f, t); unlinkSync(f + '.x'); } } });
    console.error = (...a) => { said.push(a.join(' ')); };
    try { await press(A, add('a1', 3)); } finally { console.error = real; __setHandoffFilesForTest(); }
    eq(rounds, 5, 'PREMISE: the file was exchanged under Backup five times');
    ok(said.some((l) => /a write log did not stand still/.test(l)), '★ giving up is said in the app log');
    const quiet = []; console.error = (...a) => { quiet.push(a.join(' ')); };
    try { await press(B, add('b2', 5)); await press(A, add('a2', 6)); } finally { console.error = real; }
    ok(!quiet.some((l) => /stand still|is a link/.test(l)), 'an ordinary meeting says neither');
  }
  {
    // Any other trouble still stops the press: going on would settle the merge without this computer's lines.
    const { A, B } = await pair(); await press(B, add('b1', 2)); A.use();
    const { __setHandoffFilesForTest } = await import('../src/brain/handoff-files.js');
    __setHandoffFilesForTest({ hook: async (step, f) => { if (step === 'computed' && f.endsWith('.mcp-write-log.jsonl')) throw Object.assign(new Error('no space left'), { code: 'ENOSPC' }); } });
    let threw = ''; try { await press(A, add('a1', 3)); } catch (e) { threw = String(e.message); } finally { __setHandoffFilesForTest(); }
    ok(threw, 'a full disk there still stops the press'); await press(A); eq(log(A), 'old b1 a1', '★ and the next one has every line');
  }

  section('8. The other computer still has v4.25.0');
  {
    const { A, B } = await pair();
    await press(A, add('a1', 2)); oldPress(B, add('b1', 3), 'pc-20261228T100000Z');
    eq(log(B), 'old a1', 'PREMISE: it keeps git’s text and puts its own beside it');
    await press(A, add('a2', 4)); eq(log(A), 'old a1 b1 a2', '★ its lines come out of its copy'); eq(copies(A).length, 0, 'and the copy goes');
    oldPress(B, add('b2', 5), 'pc-20261228T110000Z'); ok(log(B).includes('b1'), 'the older version gets its own lines back in the file');
    await press(A); eq(log(A), 'old a1 b1 a2 b2', 'meeting after meeting nothing is lost or doubled'); eq(copies(A).length, 0, 'and no copy stays');
  }
} catch (err) { failed++; failures.push(err.stack); console.error(err); } finally {
  __setDomainsDirOverride(null); __setSyncTestOverrides({});
  rmSync(ROOT_TMP, { recursive: true, force: true });
}
console.log(`\ntest-write-log-records: ${passed} passed, ${failed} failed`);
for (const f of failures) console.log(`  ✗ ${f}`);
process.exit(failed ? 1 : 0);
