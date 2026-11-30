#!/usr/bin/env node
/**
 * test-sync-pending-route.js — OFFLINE. The Sync page's three new readings
 * (phase 5, P5-D5), against REAL git with a local bare repository as the
 * remote (no network, no GitHub, no token):
 *
 *   GET /api/sync/pending        what the next sync sends (up) and brings in
 *                                (down), by domain and by file, capped.
 *   /api/sync/remote-status      + byDomain (from the FULL incoming list).
 *   /api/sync/status             + workTree / workTreeShown (the recorded folder).
 *
 * The routes are served for real (src/routes/sync.js on an express app on a
 * free 127.0.0.1 port); brain/sync.js is pointed at temporary dirs through
 * its test seams (__setSyncTestOverrides, __setDomainsDirOverride), so no
 * real knowledge folder, sync repository or credential file is touched.
 *
 *   §1 not connected: 409 sync-not-configured; status configured:false.
 *   §2 a repository with nothing pending: zero, empty, nothing truncated.
 *   §3 up: new / changed / deleted / renamed, committed-not-pushed, grouped
 *      by domain, paths relative, the total equal to the status count minus
 *      what is held back; credential-shaped names and a plugin settings file
 *      holding a key never listed (only counted).
 *   §4 the cap: 230 files → 200 listed, truncated, the true total.
 *   §5 down: another computer's push, as last fetched; remote-status byDomain
 *      agrees, from the full list.
 *   §6 containment: the pure path test and the name-status parser.
 *   §7 the reads write nothing (work tree, HEAD, refs and the index unchanged).
 *   §8 workTree on /status, ~-relative.
 */
import { execSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, rm, readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';

import {
  __setSyncTestOverrides, push, getStatus, getPendingChanges, isContainedPendingPath,
  parseNameStatusZ, pendingDomainOf, PENDING_LIST_CAP, __testing as syncTesting,
} from '../src/brain/sync.js';
import { __setDomainsDirOverride } from '../src/brain/config.js';
import syncRouter from '../src/routes/sync.js';

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 800) : '')); }
}
const section = (t) => console.log('\n' + t);

const cleanup = [];
async function tmp(prefix) { const d = await mkdtemp(path.join(tmpdir(), prefix)); cleanup.push(d); return d; }
const GIT_ENV = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
function sh(gitDir, wt, args) {
  return execSync(['git', `--git-dir=${gitDir}`, `--work-tree=${wt}`, ...args].map((a) => JSON.stringify(a)).join(' '),
    { stdio: 'pipe', env: GIT_ENV }).toString('utf8');
}
function identity(gitDir, wt) {
  for (const [k, v] of [['user.email', 't@t'], ['user.name', 't'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) sh(gitDir, wt, ['config', k, v]);
}
async function machine(remote, label) {
  const gitDir = await tmp('sp-git-' + label + '-');
  const domains = await tmp('sp-dom-' + label + '-');
  const configFile = path.join(await tmp('sp-cfg-' + label + '-'), 'sync-config.json');
  sh(gitDir, domains, ['init', '-q', '-b', 'main']);
  identity(gitDir, domains);
  sh(gitDir, domains, ['remote', 'add', 'origin', remote]);
  await writeFile(configFile, JSON.stringify({ repoUrl: remote, token: '' }));
  return { gitDir, domains, configFile };
}
function use(m) {
  __setSyncTestOverrides({ gitDir: m.gitDir, configFile: m.configFile });
  __setDomainsDirOverride(m.domains);
}
async function seed(dir, slug, n = 2) {
  await mkdir(path.join(dir, slug, 'wiki', 'concepts'), { recursive: true });
  await writeFile(path.join(dir, slug, 'CLAUDE.md'), '# schema\n');
  for (let i = 0; i < n; i++) await writeFile(path.join(dir, slug, 'wiki', 'concepts', `c${i}.md`), `# c${i}\n`);
}
async function pushAll() {
  const opts = { confirmDeletions: [] };
  for (let i = 0; i < 4; i++) {
    try { return await push(opts); } catch (err) {
      if (err && /deletions-need-confirm/.test(err.curatorSyncCode || '')) { opts.confirmDeletions.push(err.curatorSyncDetails.confirmToken); continue; }
      throw err;
    }
  }
  throw new Error('push: too many questions');
}

// The routes, served for real.
const app = express();
app.use(express.json());
app.use('/api/sync', syncRouter);
const server = await new Promise((res) => { const s = app.listen(0, '127.0.0.1', () => res(s)); });
const origin = `http://127.0.0.1:${server.address().port}`;
const get = async (p) => { const r = await fetch(origin + p); return { status: r.status, body: await r.json() }; };

try {
  // ═══════════════════════════════════════════════════════════════════════
  section('§1 not connected');
  {
    const gitDir = path.join(await tmp('sp-none-'), 'no-git-dir');
    const configFile = path.join(await tmp('sp-none-cfg-'), 'absent.json');
    __setSyncTestOverrides({ gitDir, configFile });
    __setDomainsDirOverride(await tmp('sp-none-dom-'));
    const r = await get('/api/sync/pending');
    ok(r.status === 409 && r.body.code === 'sync-not-configured' && typeof r.body.error === 'string', 'GET /pending refuses with 409 sync-not-configured and a sentence', JSON.stringify(r));
    ok(!('up' in r.body) && !('down' in r.body), 'and lists nothing');
    const s = await get('/api/sync/status');
    ok(s.status === 200 && s.body.configured === false && !('workTree' in s.body), 'GET /status still answers configured:false, nothing added');
    const direct = await getPendingChanges();
    ok(direct.configured === false, 'getPendingChanges() alone answers configured:false');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§2 a repository with nothing pending');
  const remote = await tmp('sp-remote-');
  execSync(`git init -q --bare -b main "${remote}"`, { env: GIT_ENV });
  const A = await machine(remote, 'a');
  use(A);
  await seed(A.domains, 'articles', 3);
  await seed(A.domains, 'work', 2);
  await pushAll();
  {
    const r = await get('/api/sync/pending');
    ok(r.status === 200 && r.body.configured === true, '200 and configured', JSON.stringify(r).slice(0, 300));
    ok(r.body.up.total === 0 && r.body.up.files.length === 0 && Object.keys(r.body.up.byDomain).length === 0 && r.body.up.truncated === false, 'up: 0, no files, no domains, not truncated', JSON.stringify(r.body.up));
    ok(r.body.down.total === 0 && r.body.down.files.length === 0 && r.body.down.truncated === false, 'down: 0 (origin/main exists and HEAD has it all)', JSON.stringify(r.body.down));
    ok(r.body.heldBack === 0 && r.body.cap === PENDING_LIST_CAP && PENDING_LIST_CAP === 200, 'nothing held back; the cap is 200');
    const st = await getStatus();
    ok(st.changesCount === 0, 'agrees with /status (changesCount 0)');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§3 up: kinds, domains, the hygiene filter, agreement with /status');
  {
    // A commit made here and not pushed (as Pull only leaves one).
    await writeFile(path.join(A.domains, 'work', 'wiki', 'concepts', 'committed.md'), '# committed\n');
    // A credential-shaped name forced into that commit: Sync would never send it.
    await writeFile(path.join(A.domains, 'work', '.env'), 'OPENAI_API_KEY=sk-not-a-real-key-000000\n');
    sh(A.gitDir, A.domains, ['add', '-f', 'work/wiki/concepts/committed.md', 'work/.env']);
    sh(A.gitDir, A.domains, ['commit', '-q', '-m', 'local only']);
    // Uncommitted: a change, a deletion, a new file, a rename.
    await writeFile(path.join(A.domains, 'articles', 'wiki', 'concepts', 'c0.md'), '# c0 changed\n');
    await rm(path.join(A.domains, 'articles', 'wiki', 'concepts', 'c1.md'));
    await writeFile(path.join(A.domains, 'articles', 'wiki', 'concepts', 'brand-new.md'), '# new\n');
    await mkdir(path.join(A.domains, 'lectures', 'wiki'), { recursive: true });
    await writeFile(path.join(A.domains, 'lectures', 'wiki', 'week-1.md'), '# w1\n');
    // An Obsidian plugin's settings holding a key: held back by Sync.
    await mkdir(path.join(A.domains, 'articles', '.obsidian', 'plugins', 'ai'), { recursive: true });
    await writeFile(path.join(A.domains, 'articles', '.obsidian', 'plugins', 'ai', 'data.json'), JSON.stringify({ apiKey: 'sk-abcdefghijklmnopqrstuvwxyz' }));
    // ...and one holding no key: it is sent, so it is listed.
    await mkdir(path.join(A.domains, 'articles', '.obsidian', 'plugins', 'calm'), { recursive: true });
    await writeFile(path.join(A.domains, 'articles', '.obsidian', 'plugins', 'calm', 'data.json'), JSON.stringify({ theme: 'dark' }));

    const r = await get('/api/sync/pending');
    const up = r.body.up;
    const by = Object.fromEntries(up.files.map((f) => [f.path, f]));
    ok(by['articles/wiki/concepts/c0.md'] && by['articles/wiki/concepts/c0.md'].change === 'changed' && by['articles/wiki/concepts/c0.md'].committed === false, 'a changed page: change "changed", not committed', JSON.stringify(by['articles/wiki/concepts/c0.md']));
    ok(by['articles/wiki/concepts/c1.md'] && by['articles/wiki/concepts/c1.md'].change === 'deleted', 'a deleted page: change "deleted"');
    ok(by['articles/wiki/concepts/brand-new.md'] && by['articles/wiki/concepts/brand-new.md'].change === 'new', 'an untracked page: change "new"');
    ok(by['lectures/wiki/week-1.md'] && by['lectures/wiki/week-1.md'].domain === 'lectures', 'a new domain\'s file: grouped under its top folder');
    ok(by['work/wiki/concepts/committed.md'] && by['work/wiki/concepts/committed.md'].committed === true && by['work/wiki/concepts/committed.md'].change === 'new', 'a file in a commit not yet pushed: committed true');
    ok(by['articles/.obsidian/plugins/calm/data.json'], 'a plugin settings file with no key is listed (Sync sends it)');
    const json = JSON.stringify(r.body);
    ok(!/\.env/.test(json), 'the credential-shaped name is never in the answer', json.slice(0, 400));
    ok(!/plugins\/ai\/data\.json/.test(json), 'the plugin settings file holding a key is never in the answer');
    ok(r.body.heldBack === 2, 'both are COUNTED as held back (2), names withheld', r.body.heldBack);
    ok(up.files.every((f) => !path.isAbsolute(f.path) && !f.path.split('/').includes('..')), 'every path is relative to the knowledge folder');
    ok(up.byDomain.articles === 4 && up.byDomain.work === 1 && up.byDomain.lectures === 1, 'byDomain counts: articles 4 (changed, deleted, new, the keyless plugin file), work 1, lectures 1', JSON.stringify(up.byDomain));
    ok(up.total === Object.values(up.byDomain).reduce((a, b) => a + b, 0) && up.total === up.files.length, 'total = the sum by domain = the files listed (under the cap)');
    const st = await getStatus();
    ok(st.changesCount - r.body.heldBack === up.total, 'agreement: /status changesCount minus held back = up.total (one formula)', `${st.changesCount} - ${r.body.heldBack} vs ${up.total}`);
    ok(up.files.map((f) => f.path).join('\n') === up.files.map((f) => f.path).sort().join('\n'), 'files are listed in path order');

    // A rename, committed: the new path, as --name-only names it.
    sh(A.gitDir, A.domains, ['add', '-A', 'articles/wiki']);
    sh(A.gitDir, A.domains, ['mv', 'articles/wiki/concepts/c2.md', 'articles/wiki/concepts/c2-renamed.md']);
    const r2 = await get('/api/sync/pending');
    const ren = r2.body.up.files.find((f) => f.path === 'articles/wiki/concepts/c2-renamed.md');
    ok(ren && ren.change === 'renamed', 'a rename names its new path, change "renamed"', JSON.stringify(ren));
    const st2 = await getStatus();
    ok(st2.changesCount - r2.body.heldBack === r2.body.up.total, 'still agrees with /status after the rename', `${st2.changesCount} - ${r2.body.heldBack} vs ${r2.body.up.total}`);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§4 the cap');
  {
    await mkdir(path.join(A.domains, 'bulk', 'wiki'), { recursive: true });
    for (let i = 0; i < 230; i++) await writeFile(path.join(A.domains, 'bulk', 'wiki', `p${String(i).padStart(3, '0')}.md`), `# ${i}\n`);
    const r = await get('/api/sync/pending');
    ok(r.body.up.files.length === 200, 'at most 200 files are listed', r.body.up.files.length);
    ok(r.body.up.truncated === true, 'truncated is true');
    ok(r.body.up.byDomain.bulk === 230 && r.body.up.total >= 230 + 7, 'the counts are the true ones (bulk 230; the total over the cap)', JSON.stringify(r.body.up.byDomain));
    await rm(path.join(A.domains, 'bulk'), { recursive: true });
  }

  // Send everything up, so §5 starts from an agreed state.
  await pushAll();

  // ═══════════════════════════════════════════════════════════════════════
  section('§5 down: another computer\'s push, as last fetched');
  {
    const B = await machine(remote, 'b');
    sh(B.gitDir, B.domains, ['fetch', '-q', 'origin']);
    sh(B.gitDir, B.domains, ['checkout', '-q', '-b', 'tmp', 'origin/main']);
    sh(B.gitDir, B.domains, ['branch', '-q', '-f', 'main', 'origin/main']);
    sh(B.gitDir, B.domains, ['checkout', '-q', 'main']);
    await writeFile(path.join(B.domains, 'work', 'wiki', 'concepts', 'from-b.md'), '# b\n');
    await writeFile(path.join(B.domains, 'articles', 'wiki', 'concepts', 'from-b.md'), '# b\n');
    await writeFile(path.join(B.domains, 'articles', 'wiki', 'concepts', 'from-b-2.md'), '# b2\n');
    await writeFile(path.join(B.domains, 'work', 'secrets.json'), '{"k":"v"}');
    sh(B.gitDir, B.domains, ['add', '-f', '-A']);
    sh(B.gitDir, B.domains, ['commit', '-q', '-m', 'from b']);
    sh(B.gitDir, B.domains, ['push', '-q', 'origin', 'main']);

    use(A);
    const before = await get('/api/sync/pending');
    ok(before.body.down.total === 0, 'before a fetch: nothing known to be incoming (no fetch is made by /pending)', JSON.stringify(before.body.down));
    const rs = await get('/api/sync/remote-status');
    ok(rs.body.remoteChecked === true && rs.body.behindFiles === 4, 'remote-status fetched and counts 4 files (the raw count, unchanged)', JSON.stringify(rs.body));
    ok(rs.body.byDomain && rs.body.byDomain.articles === 2 && rs.body.byDomain.work === 1, 'remote-status byDomain (additive): articles 2, work 1 — the credential-shaped name not counted', JSON.stringify(rs.body.byDomain));
    const after = await get('/api/sync/pending');
    ok(after.body.down.total === 3 && after.body.down.byDomain.articles === 2 && after.body.down.byDomain.work === 1, 'after the fetch: down 3, by domain', JSON.stringify(after.body.down));
    ok(after.body.down.files.every((f) => f.change === 'new' && /from-b/.test(f.path)), 'each incoming file with its change');
    ok(!/secrets\.json/.test(JSON.stringify(after.body)), 'an incoming credential-shaped name is not listed');
    ok(after.body.down.commits === 1, 'the incoming commit count');

    // byDomain comes from the FULL incoming list, not the 20-path preview.
    await mkdir(path.join(B.domains, 'lectures', 'wiki'), { recursive: true });
    for (let i = 0; i < 24; i++) await writeFile(path.join(B.domains, 'lectures', 'wiki', `l${String(i).padStart(2, '0')}.md`), `# ${i}\n`);
    sh(B.gitDir, B.domains, ['add', '-A']);
    sh(B.gitDir, B.domains, ['commit', '-q', '-m', 'many from b']);
    sh(B.gitDir, B.domains, ['push', '-q', 'origin', 'main']);
    use(A);
    syncTesting.invalidateRemoteCache();
    const many = await get('/api/sync/remote-status');
    ok(many.body.files.length === 20 && many.body.behindFiles === 28, 'remote-status: the preview stays 20 paths, the count 28 (unchanged contract)', `${many.body.files.length} / ${many.body.behindFiles}`);
    ok(many.body.byDomain.lectures === 24 && many.body.byDomain.articles === 2 && many.body.byDomain.work === 1,
      'byDomain counts all 27 counted files, beyond the 20-path preview (lectures 24)', JSON.stringify(many.body.byDomain));
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§6 containment and parsing (pure)');
  {
    const base = path.join(tmpdir(), 'kf');
    for (const bad of ['', '/etc/passwd', '../x.md', 'a/../../x', 'a//b', './a', 'a/./b', 'C:\\x', 'a\0b']) ok(!isContainedPendingPath(bad, base), `refused: ${JSON.stringify(bad)}`);
    for (const good of ['a.md', 'articles/wiki/x.md', 'café/wiki/é.md', 'a b/c d.md']) ok(isContainedPendingPath(good, base), `kept: ${JSON.stringify(good)}`);
    ok(pendingDomainOf('articles/wiki/x.md') === 'articles' && pendingDomainOf('README.md') === '', 'the domain is the top folder; a top-level file has none');
    const parsed = parseNameStatusZ('M\0a/x.md\0R087\0a/old.md\0a/new.md\0D\0b/y.md\0A\0c/z.md\0C100\0a/s.md\0a/copy.md\0');
    ok(JSON.stringify(parsed) === JSON.stringify([['a/x.md', 'changed'], ['a/new.md', 'renamed'], ['b/y.md', 'deleted'], ['c/z.md', 'new'], ['a/copy.md', 'new']]), 'name-status -z: rename/copy take the new path', JSON.stringify(parsed));
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§7 the reads write nothing');
  {
    await writeFile(path.join(A.domains, 'articles', 'wiki', 'concepts', 'pending.md'), '# p\n');
    async function fingerprint(dir) {
      const h = createHash('sha256');
      const walk = async (d) => {
        for (const e of (await readdir(d, { withFileTypes: true })).sort((x, y) => (x.name < y.name ? -1 : 1))) {
          const p = path.join(d, e.name);
          if (e.isDirectory()) await walk(p);
          else { h.update(path.relative(dir, p)); h.update(await readFile(p)); }
        }
      };
      await walk(dir);
      return h.digest('hex');
    }
    const refs = () => sh(A.gitDir, A.domains, ['for-each-ref', '--format=%(refname) %(objectname)']) + sh(A.gitDir, A.domains, ['rev-parse', 'HEAD']);
    const t0 = await fingerprint(A.domains);
    const r0 = refs();
    const i0 = (await stat(path.join(A.gitDir, 'index'))).mtimeMs;
    const cfg0 = await readFile(path.join(A.gitDir, 'config'), 'utf8');
    for (let i = 0; i < 3; i++) await get('/api/sync/pending');
    ok(await fingerprint(A.domains) === t0, 'the knowledge folder is byte-identical after three reads');
    ok(refs() === r0, 'HEAD and every ref unchanged');
    ok((await stat(path.join(A.gitDir, 'index'))).mtimeMs === i0, 'the index is not rewritten');
    ok(await readFile(path.join(A.gitDir, 'config'), 'utf8') === cfg0, 'the repository config is not touched');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§8 workTree on /status');
  {
    const prevHome = process.env.HOME;
    process.env.HOME = path.dirname(A.domains);
    try {
      const s = await get('/api/sync/status');
      ok(s.body.workTree === A.domains, 'workTree is the recorded folder, as recorded', `${s.body.workTree} vs ${A.domains}`);
      ok(s.body.workTreeShown === '~/' + path.basename(A.domains), 'workTreeShown is ~-relative under the home folder', s.body.workTreeShown);
      const keys = Object.keys(s.body);
      ok(keys.indexOf('workTree') > keys.indexOf('adoptedSyncRepo') && keys[keys.length - 1] === 'workTreeShown', 'additive: appended after every earlier field', keys.join(','));
    } finally { process.env.HOME = prevHome; }
    const C = await machine(remote, 'c');
    use(C);
    await seed(C.domains, 'x', 1);
    const s2 = await get('/api/sync/status');
    ok(s2.body.configured === true && s2.body.workTree === null && s2.body.workTreeShown === null, 'nothing recorded yet (no sync from this folder): null, never a guess', JSON.stringify(s2.body));
    ok(typeof syncTesting === 'object', 'the brain module\'s test surface is intact');
  }
} finally {
  server.close();
  for (const d of cleanup) await rm(d, { recursive: true, force: true }).catch(() => {});
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
