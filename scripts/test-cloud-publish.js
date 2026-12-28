#!/usr/bin/env node
/**
 * Phone & web, WP2 (v4.21.0): the cloud index is published after a Backup push
 * (src/brain/cloud-publish.js, one marked call in sync.js pushCore).
 *
 *   §1  GATE   With Phone & web off, Backup's git commands and the files it
 *              writes are those of Backup without the call (v4.20.0's sync.js:
 *              this file's sync.js with the marked lines taken out, run from a
 *              copy of the app). Each run is a child process with GIT_TRACE; the
 *              commands (paths, ids and times made neutral) and the file lists
 *              must be equal. The same run with Phone & web ON must differ, so
 *              the comparison can see a difference.
 *   §2  PUBLISH  after a push: a commit on `curator-cloud` whose parent is the
 *              last one (so only new objects travel), the chain cut after N, asOf = the backup commit's time, the source commit
 *              named, only ticked domains, answers equal the local tools; a
 *              second backup reuses an unchanged domain by blob id, keeps page
 *              IDs, sends few new files and few git children; nothing changed →
 *              nothing pushed.
 *   §3  NEVER FAILS A BACKUP  GitHub refusing the branch → Backup pushed, one
 *              quiet line; a newer index from another computer is kept; an older
 *              one is replaced; a deleted branch is made again only while the
 *              server answers (AUDIT421 I3: never after a Remove elsewhere).
 *
 * Real git against local bare repositories (file://). Isolation:
 * CURATOR_TEST_USER_DATA_DIR, CURATOR_TEST_DOMAINS_DIR, a fake HOME,
 * CURATOR_NO_OPEN, __setSyncTestOverrides. No network, no paid call.
 */

import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, cpSync, symlinkSync, existsSync, rmSync, statSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { execFileSync, spawnSync } from 'child_process';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { removeOnExit } = require('./test-helpers/own-temp.cjs');
const TMP = removeOnExit(mkdtempSync(path.join(tmpdir(), 'curator-cloud-publish-')));
const REPO_ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const TMP_USER = path.join(TMP, 'userdata');
const TMP_HOME = path.join(TMP, 'home');
for (const d of [TMP_USER, TMP_HOME, path.join(TMP, 'dd')]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = TMP_USER;
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(TMP, 'dd');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = TMP_HOME;
delete process.env.DOMAINS_PATH;

let passed = 0, failed = 0;
function ok(cond, msg, extra) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); }
  else { failed++; console.log(`  ✗ ${msg}${extra !== undefined ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''}`); }
}
const section = (t) => console.log(`\n${t}\n`);
const gitRun = (args, opts = {}) => execFileSync('git', args, { cwd: TMP, stdio: 'pipe', ...opts }).toString();

// ── fixtures ────────────────────────────────────────────────────────────────
const page = (type, tags, body) => `---\ntype: ${type}\ntags: [${tags.join(', ')}]\n---\n${body}`;
const WORDS = 'lumen quartz basalt meridian cobalt fennel harbor juniper lattice marble nectar orchid pylon quiver russet saffron'.split(' ');
function writeTree(dir, files) {
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), body);
  }
  return dir;
}
function domainFiles(name, n) {
  const f = { [`${name}/CLAUDE.md`]: `# ${name}\n`, [`${name}/wiki/log.md`]: '# Log\n' };
  const rows = [];
  for (let i = 0; i < n; i++) {
    const w = WORDS[i % WORDS.length], v = WORDS[(i * 7 + 3) % WORDS.length];
    const slug = `${name}-page-${String(i).padStart(3, '0')}`;
    f[`${name}/wiki/${i % 2 ? 'concepts' : 'entities'}/${slug}.md`] = page(i % 2 ? 'concept' : 'entity', [w],
      `# ${name} page ${i}\n\nAbout ${w} and ${v}. ${WORDS.slice(0, 1 + (i % 9)).join(' ')}.\n\n## Related\n- [[${name}-page-${String((i * 5 + 1) % n).padStart(3, '0')}]]\n`);
    rows.push(`| [[${slug}]] | about ${w} |`);
  }
  f[`${name}/wiki/index.md`] = `# Index\n\nLast updated: 2026-12-01\n\n| Page | Description |\n|---|---|\n${rows.join('\n')}\n`;
  return f;
}
let n = 0;
const fresh = (name) => { const d = path.join(TMP, `${name}-${++n}`); mkdirSync(d, { recursive: true }); return d; };
function bareRemote() {
  const remote = path.join(fresh('remote'), 'r.git');
  gitRun(['init', '--bare', '-q', '-b', 'main', remote]);
  return { remote, url: `file://${remote}` };
}
const rgit = (remote, args) => gitRun(['--git-dir', remote, ...args]);

// ── §1 THE GATE: off is v4.20.0, run in child processes ─────────────────────

section('§1 Phone & web off: Backup runs the same git commands and writes the same files as v4.20.0');

const MARK_START = '  // ── v4.21.0 Phone & web (WP2), MARKED';
const live = readFileSync(path.join(REPO_ROOT, 'src/brain/sync.js'), 'utf8');
const startAt = live.indexOf(MARK_START);
const endLine = '  const phoneStarted = await startPhoneCopy();\n\n';
const endAt = live.indexOf(endLine, startAt);
const spreadLine = '    ...(phoneStarted ? { phoneStarted } : {}),\n';
ok(startAt > 0 && endAt > startAt && live.split(spreadLine).length === 2, 'the marked call is where this suite expects it (one block, one result line)');
// v4.21.0 (WP5): the second marked block, in the nothing-to-send branch (a press sends an index that is behind).
const MARK2 = '    // ── v4.21.0 Phone & web (WP5), MARKED';
const end2 = '    const phoneStarted = opts.automatic ? false : await startPhoneCopy();\n\n';
const spread2 = ', ...(phoneStarted ? { phoneStarted } : {}) }, safety);';
const s2 = live.indexOf(MARK2); const e2 = live.indexOf(end2, s2);
ok(s2 > 0 && e2 > s2 && live.split(spread2).length === 2, 'the second marked block (nothing to send) is where this suite expects it');
const noWp5 = live.slice(0, s2) + live.slice(e2 + end2.length).replace(spread2, ' }, safety);');
const at1 = noWp5.indexOf(MARK_START); const e1 = noWp5.indexOf(endLine, at1);
const noCall = noWp5.slice(0, at1) + noWp5.slice(e1 + endLine.length).replace(spreadLine, '');
// The one function both blocks call.
const fnAt = noCall.indexOf('/** Claude & ChatGPT: start the phone\'s copy after this backup'); const fnEnd = noCall.indexOf('\n}\n\n', fnAt) + 4;
const stripped = noCall.slice(0, fnAt) + noCall.slice(fnEnd);
ok(fnAt > 0 && !/cloud-publish|phoneStarted|startPhoneCopy/.test(stripped) && stripped.length < live.length, 'with the marked lines out, sync.js names nothing of Phone & web');

// The copy of the app that runs v4.20.0's Backup: every module as it is, sync.js without the call.
const OLD_APP = path.join(TMP, 'app-v4200');
for (const d of ['src', 'mcp']) {
  cpSync(path.join(REPO_ROOT, d), path.join(OLD_APP, d), {
    recursive: true,
    filter: (src) => { try { return statSync(src).isDirectory() || /\.(m?js|cjs|json)$/.test(src); } catch { return false; } },
  });
}
cpSync(path.join(REPO_ROOT, 'package.json'), path.join(OLD_APP, 'package.json'));
writeFileSync(path.join(OLD_APP, 'src/brain/sync.js'), stripped);
const nm = require.resolve('jsonrepair').split(`${path.sep}node_modules${path.sep}`)[0] + `${path.sep}node_modules`;
symlinkSync(nm, path.join(OLD_APP, 'node_modules'), 'dir');

const DRIVER = path.join(TMP, 'driver.mjs');
writeFileSync(DRIVER, `
import { writeFileSync, appendFileSync, mkdirSync } from 'fs';
import path from 'path';
const [appRoot, root, mode, url] = process.argv.slice(2);
const sync = await import(path.join(appRoot, 'src/brain/sync.js'));
const { __setDomainsDirOverride } = await import(path.join(appRoot, 'src/brain/config.js'));
if (mode === 'on') { const cp = await import(path.join(appRoot, 'src/brain/cloud-publish.js')); cp.__setCloudRecordForTest({ domains: ['alpha'] }); cp.__setServerProbeForTest(() => true); }
const vault = path.join(root, 'vault');
sync.__setSyncTestOverrides({ gitDir: path.join(root, 'gitdir'), configFile: path.join(root, 'sync-config.json') });
__setDomainsDirOverride(vault);
await sync.setup(url, 't', 'push');
const p = path.join(vault, 'alpha/wiki/entities/alpha-page-000.md');
appendFileSync(p, '\\nAn edited line.\\n');
mkdirSync(path.join(vault, 'alpha/wiki/concepts'), { recursive: true });
writeFileSync(path.join(vault, 'alpha/wiki/concepts/brand-new.md'), '---\\ntype: concept\\ntags: []\\n---\\n# Brand new\\n\\nA new page.\\n');
appendFileSync(process.env.GIT_TRACE, '=== PUSH ===\\n');
const r = await sync.push();
const J = await import(path.join(appRoot, 'src/brain/sync-job.js'));
await J.phoneJobSettled();
const ph = J.getSyncJob().phone;
if (ph) r.cloudIndex = ph.result || { ok: false, line: ph.line };
process.stdout.write(JSON.stringify({ keys: Object.keys(r).sort(), pushed: r.pushed, cloudIndex: r.cloudIndex || null }));
`);

function runVariant(appRoot, mode) {
  const root = fresh(`gate-${mode}`);
  // The same layout under every root, so paths are made neutral by one replace.
  writeTree(path.join(root, 'vault'), domainFiles('alpha', 30));
  const { remote, url } = bareRemote();
  const user = path.join(root, 'user'); mkdirSync(user);
  const home = path.join(root, 'home'); mkdirSync(home);
  const trace = path.join(root, 'trace.log');
  const r = spawnSync(process.execPath, [DRIVER, appRoot, root, mode, url], {
    cwd: TMP, encoding: 'utf8', timeout: 120000,
    env: { ...process.env, CURATOR_TEST_USER_DATA_DIR: user, CURATOR_TEST_DOMAINS_DIR: path.join(root, 'vault'), HOME: home, CURATOR_NO_OPEN: '1', GIT_TRACE: trace },
  });
  let out = null; try { out = JSON.parse(r.stdout); } catch { out = null; }
  const neutral = (s) => s.split(root).join('<ROOT>').split(remote).join('<REMOTE>').split(appRoot).join('<APP>')
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, '<ISO>').replace(/incoming-[A-Za-z0-9]+/g, 'incoming-<R>').replace(/\b[0-9a-f]{40,64}\b/g, '<ID>').replace(/\d{1,2}:\d{2}( [AP]M)?/g, '<TIME>').replace(/\b\d{9,}\b/g, '<NUM>');
  const text = existsSync(trace) ? readFileSync(trace, 'utf8') : '';
  const after = text.slice(text.indexOf('=== PUSH ===') + 1);
  const commands = after.split('\n').filter((l) => /trace: (built-in|exec|run_command):/.test(l))
    .map((l) => neutral(l.replace(/^.*?trace: /, ''))).sort();
  const files = [];
  const walk = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const r2 = rel ? `${rel}/${e.name}` : e.name;
      if (r2 === 'trace.log') continue;
      if (e.isDirectory()) walk(path.join(d, e.name), r2);
      else files.push(r2.replace(/objects\/[0-9a-f]{2}\/[0-9a-f]+$/, 'objects/<loose>').replace(/pack-[0-9a-f]+/, 'pack-<ID>'));
    }
  };
  walk(root, '');
  // Each run is its own install: its id (a computer file's name) is made neutral too.
  const ids = (() => { try { return readdirSync(path.join(root, 'vault/.curator/computers')).map((f) => f.replace(/\.json$/, '')); } catch { return []; } })();
  const neutralId = (s) => ids.reduce((t, id) => t.split(id).join('<INSTALL>'), s);
  for (let i = 0; i < commands.length; i++) commands[i] = neutralId(commands[i]);
  commands.sort();
  for (let i = 0; i < files.length; i++) files[i] = neutralId(files[i]);
  files.sort();
  return { out, stderr: r.stderr, commands, files: files.sort(), remote };
}

const before = runVariant(OLD_APP, 'off');
const off = runVariant(REPO_ROOT, 'off');
const on = runVariant(REPO_ROOT, 'on');
ok(before.out && before.out.pushed === true && off.out && off.out.pushed === true, 'both Backups pushed', [before.out, off.out, before.stderr.slice(0, 300), off.stderr.slice(0, 300)]);
ok(before.commands.length > 10, `the trace saw Backup's git commands (${before.commands.length})`);
const diff = (a, b) => {
  const left = a.filter((x, i) => x !== b[i]);
  return `${a.length} vs ${b.length}; first difference: ${left[0] || '(length)'} / ${b.find((x, i) => x !== a[i]) || ''}`;
};
ok(JSON.stringify(off.commands) === JSON.stringify(before.commands), 'Phone & web off: the same git commands as v4.20.0', diff(off.commands, before.commands));
ok(JSON.stringify(off.files) === JSON.stringify(before.files), 'Phone & web off: the same files written as v4.20.0', diff(off.files, before.files));
ok(JSON.stringify(off.out.keys) === JSON.stringify(before.out.keys) && off.out.cloudIndex === null, 'Phone & web off: the same result fields (no cloudIndex)');
ok(!rgit(off.remote, ['for-each-ref', '--format=%(refname)']).includes('curator-cloud'), 'Phone & web off: no curator-cloud branch on GitHub');
// The control: the comparison sees a difference when Phone & web is on.
ok(on.out && on.out.cloudIndex && on.out.cloudIndex.ok === true && on.out.cloudIndex.pushed === true, 'Phone & web on: the index is published with the backup', [on.out, on.stderr.slice(0, 400)]);
ok(JSON.stringify(on.commands) !== JSON.stringify(before.commands) && on.commands.some((c) => c.includes('fast-import')), 'the control: with Phone & web on the commands differ (fast-import, push of curator-cloud)');

// ── §2 PUBLISH, in this process ────────────────────────────────────────────

section('§2 the index after a push');

const sync = await import('../src/brain/sync.js');
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
const CP = await import('../src/brain/cloud-publish.js');
const { createCloudIndexReader } = await import('../src/brain/cloud-index-read.js');
const { createStorageAdapter } = await import('../mcp/storage/local.js');
const { invalidateGraph } = await import('../mcp/graph.js');
const { searchWikiHandler } = await import('../mcp/tools/search.js');
const { getNodeHandler } = await import('../mcp/tools/nodes.js');

ok(await CP.cloudPublishEnabled() === false, 'with no Phone & web record on this computer, publishing is off');
const J = await import('../src/brain/sync-job.js');
/** Back up, then wait for the phone's copy: `cloudIndex` is how that job ended (absent when none was started). */
async function pushAll(o) {
  const res = await sync.push(o);
  await J.phoneJobSettled();
  const ph = res.phoneStarted ? J.getSyncJob().phone : null;
  return { ...res, ...(ph ? { cloudIndex: ph.result || { ok: false, line: ph.line, code: ph.code }, phone: ph } : {}) };
}
const R = bareRemote();
const vault = writeTree(fresh('vault'), { ...domainFiles('alpha', 40), ...domainFiles('beta', 25) });
const home = fresh('computer');
const gitDir = path.join(home, '.knowledge-git');
sync.__setSyncTestOverrides({ gitDir, configFile: path.join(home, '.sync-config.json') });
__setDomainsDirOverride(vault);
process.env.CURATOR_TEST_DOMAINS_DIR = vault;   // the MCP adapter (the index's reader of pages) reads the same folder
await sync.setup(R.url, 't', 'push');
const lgit = (args) => gitRun([`--git-dir=${gitDir}`, `--work-tree=${vault}`, ...args]);
const remoteTree = (ref = 'curator-cloud') => new Map(rgit(R.remote, ['ls-tree', '-r', ref]).split('\n').filter(Boolean).map((l) => { const [meta, p] = l.split('\t'); return [p, meta.split(' ')[2]]; }));
const remoteText = (p, ref = 'curator-cloud') => { try { return rgit(R.remote, ['show', `${ref}:${p}`]); } catch { return null; } };
const readerOfRemote = () => createCloudIndexReader(async (p) => remoteText(p));

const CC = await import('../src/brain/cloud-config.js');
// The server's answer (AUDIT421 I3): stood in, never a request. `serverUp` false = the server was removed.
let serverUp = true;
const probed = [];
CP.__setServerProbeForTest(async (a) => { probed.push(a); return serverUp; });
CC.writeCloudSettings({ on: true, worker: 'curator-abc123', subdomain: 'demo', accountId: 'a'.repeat(32), domains: ['alpha'] });
ok(await CP.cloudPublishEnabled() === true && JSON.stringify((await CP.cloudPublishRecord()).domains) === '["alpha"]', 'Phone & web set up here (cloud-config.js): publishing is on, for the ticked domains');
writeFileSync(path.join(vault, 'alpha/wiki/entities/alpha-page-001.md'), page('entity', ['lumen'], '# alpha page 1\n\nAbout lumen, edited once. [[alpha-page-002]]\n'));
const first = await pushAll();
ok(first.pushed === true && first.cloudIndex && first.cloudIndex.ok === true && first.cloudIndex.pushed === true, 'a Backup push publishes the index', first.cloudIndex);
ok(rgit(R.remote, ['rev-list', '--count', 'curator-cloud']).trim() === '1', 'the first index is one commit with no parent');
rgit(R.remote, ['config', 'receive.unpackLimit', '1']);   // every push is kept as one pack, so what travelled can be counted
const mainSha = rgit(R.remote, ['rev-parse', 'main']).trim();
const mainTime = new Date(Number(rgit(R.remote, ['log', '-1', '--format=%ct', 'main']).trim()) * 1000).toISOString();
const man = JSON.parse(remoteText('manifest.json'));
ok(man.asOf === mainTime, `asOf is the backup commit's time (${man.asOf})`, `${man.asOf} vs ${mainTime}`);
ok(man.source && man.source.commit === mainSha, 'the manifest names the backup commit it was built from');
ok(JSON.stringify(man.list_domains.domains) === '["alpha"]' && ![...remoteTree().keys()].some((p) => p.includes('beta')), 'only the ticked domain is in the index');
ok(rgit(R.remote, ['ls-tree', '-r', '--name-only', 'main']).split('\n').every((p) => !p.startsWith('d/') && p !== 'manifest.json'), 'main holds none of the index files');
{
  const { readPublished } = await import('../src/brain/cloud-config.js');
  const rec = readPublished();
  ok(rec && rec.asOf === mainTime && rec.commit === rgit(R.remote, ['rev-parse', 'curator-cloud']).trim(), 'the publish record (Home\'s "as of backup") names the backup time and the index commit', rec);
}
ok(lgit(['rev-parse', 'refs/curator-cloud/published']).trim() === rgit(R.remote, ['rev-parse', 'curator-cloud']).trim(),
  'this computer remembers what it published (refs/curator-cloud/published)');
{
  const local = createStorageAdapter({ domainsPath: vault });
  let bad = 0;
  for (const q of ['lumen', 'quartz basalt', 'edited', 'alpha page', 'meridian', 'zzz']) {
    invalidateGraph();
    const a = await searchWikiHandler({ query: q, domain: 'alpha' }, local);
    const b = await readerOfRemote().searchWiki({ query: q, domain: 'alpha' });
    if (JSON.stringify(a) !== JSON.stringify(b)) bad++;
  }
  invalidateGraph();
  const a = await getNodeHandler({ slug: 'alpha-page-001', domain: 'alpha' }, local);
  const b = await readerOfRemote().getNode({ slug: 'alpha-page-001', domain: 'alpha' });
  ok(bad === 0 && JSON.stringify(a) === JSON.stringify(b), 'read from GitHub, the index answers search_wiki and get_node as the local tools do', `${bad} searches differ`);
}

// A second backup: one page added, beta ticked too.
CC.setCloudDomains(['alpha', 'beta']);
const treeBefore = remoteTree();
const idsBefore = JSON.parse(remoteText('d/alpha/slugs.json')).ids;
writeFileSync(path.join(vault, 'beta/wiki/concepts/beta-extra.md'), page('concept', ['fennel'], '# Beta extra\n\nfennel harbor.\n'));
const second = await pushAll();
ok(second.cloudIndex && second.cloudIndex.pushed === true && rgit(R.remote, ['rev-list', '--count', 'curator-cloud']).trim() === '2', 'the second publish continues the chain (its parent is the first)');
const treeAfter = remoteTree();
const alphaSame = [...treeBefore].filter(([p]) => p.startsWith('d/alpha/')).every(([p, sha]) => treeAfter.get(p) === sha);
ok(alphaSame, 'alpha (unchanged) is reused: every one of its files is the same blob');
ok(JSON.stringify(JSON.parse(remoteText('d/alpha/slugs.json')).ids) === JSON.stringify(idsBefore), 'alpha\'s page IDs are unchanged');

// Direct calls: what a publish costs, and nothing changed → nothing pushed.
const st = await CP.publishCloudIndex({ domains: ['alpha', 'beta'] });
ok(st.pushed === false && st.why === 'unchanged' && st.newBlobs === 0, 'no new backup and nothing changed: nothing is pushed', st);
ok(st.gitCalls <= 2, `…and it took ${st.gitCalls} git children (read only)`);
writeFileSync(path.join(vault, 'beta/wiki/concepts/beta-extra-2.md'), page('concept', ['fennel'], '# Beta extra two\n\nfennel orchid saffron.\n'));
lgit(['add', '-A']); lgit(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'x']);
const idsB = JSON.parse(remoteText('d/beta/slugs.json')).ids;
const packDir = path.join(R.remote, 'objects', 'pack');
const packsBefore = new Set(readdirSync(packDir));
const one = await CP.publishCloudIndex({ domains: ['alpha', 'beta'] });
{
  const sent = readdirSync(packDir).filter((f) => f.endsWith('.idx') && !packsBefore.has(f));
  const objects = sent.reduce((n2, f) => n2 + gitRun(['show-index'], { input: readFileSync(path.join(packDir, f)) }).split('\n').filter(Boolean).length, 0);
  const whole = rgit(R.remote, ['rev-list', '--objects', '--no-walk', 'curator-cloud']).split('\n').filter(Boolean).length
    + rgit(R.remote, ['ls-tree', '-r', '-t', 'curator-cloud']).split('\n').filter(Boolean).length;
  ok(sent.length === 1 && objects < whole / 2, `only new objects travel: ${objects} sent, the index has ${whole}`);
}
ok(one.pushed === true && one.gitCalls <= 6, `a one-page change is published with ${one.gitCalls} git children`, one);
ok(JSON.stringify(one.reused) === '["alpha"]', 'the unchanged domain is reused', one.reused);
ok(rgit(R.remote, ['rev-list', '--count', 'curator-cloud']).trim() === '3', 'the chain grows by one a publish');
CP.__setRerootAfterForTest(3);
writeFileSync(path.join(vault, 'beta/wiki/concepts/beta-extra-3.md'), page('concept', ['fennel'], '# Beta extra three\n\nfennel.\n'));
lgit(['add', '-A']); lgit(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'y']);
const cut = await CP.publishCloudIndex({ domains: ['alpha', 'beta'] });
ok(cut.pushed === true && rgit(R.remote, ['rev-list', '--count', 'curator-cloud']).trim() === '1', 'after N publishes the chain is cut: one parentless commit again (the branch never keeps more than N)');
CP.__setRerootAfterForTest(null);
const idsB2 = JSON.parse(remoteText('d/beta/slugs.json')).ids;
ok(idsB.every((s, i) => idsB2[i] === s) && idsB2.length === idsB.length + 2 && idsB2.slice(-2).join() === 'beta-extra-2,beta-extra-3', 'beta keeps every page ID over two publishes and a cut chain; each new page takes the next one', JSON.stringify([idsB.length, idsB2.length, idsB.filter((x, i) => idsB2[i] !== x).slice(0, 3), idsB2.slice(-3)]));
const alphaFiles = [...remoteTree().keys()].filter((p) => p.startsWith('d/alpha/')).length;
ok(one.newBlobs > 0 && one.newBlobs <= one.files - alphaFiles, `only changed files are new blobs: none of alpha's ${alphaFiles} (${one.newBlobs} of ${one.files})`);
{
  // The copy as v4.24.1 made it: the same backup and the same brains, but without the line that says it holds only his own words.
  const made = rgit(R.remote, ['cat-file', 'commit', 'curator-cloud']); const older = gitRun(['-C', R.remote, 'hash-object', '-t', 'commit', '-w', '--stdin'], { input: made.replace('Curator-Cloud-Holds: own\n', '') }).trim();
  rgit(R.remote, ['update-ref', 'refs/heads/curator-cloud', older]); const again = await CP.publishCloudIndex({ domains: ['alpha', 'beta'] });
  ok(made.includes('\nCurator-Cloud-Holds: own\n') && again.pushed === true && rgit(R.remote, ['rev-list', '--count', 'curator-cloud']).trim() === '1', 'AFTER THE UPDATE the copy of an older version is made again although nothing changed, and its older commits go', again);
  ok((await CP.publishCloudIndex({ domains: ['alpha', 'beta'] })).why === 'unchanged', 'once: the next time nothing is sent');
}

// ── §3 never fails a backup ──────────────────────────────────────────────────

section('§3 a failed publish never fails the backup');

const hook = path.join(R.remote, 'hooks', 'pre-receive');
writeFileSync(hook, '#!/bin/sh\nwhile read old new ref; do [ "$ref" = "refs/heads/curator-cloud" ] && { echo "no" >&2; exit 1; }; done\nexit 0\n', { mode: 0o755 });
writeFileSync(path.join(vault, 'alpha/wiki/entities/alpha-page-003.md'), page('entity', ['x'], '# alpha page 3\n\nRefused index.\n'));
const tipBefore = rgit(R.remote, ['rev-parse', 'curator-cloud']).trim();
const refusedAsOf = () => new Date(Number(lgit(['log', '-1', '--format=%ct']).trim()) * 1000 + 1000).toISOString();
const refused = await pushAll();
ok(refused.pushed === true && rgit(R.remote, ['rev-parse', 'main']).trim() === lgit(['rev-parse', 'HEAD']).trim(), 'GitHub refuses the index branch: the backup itself went through');
ok(refused.cloudIndex && refused.cloudIndex.ok === false && refused.cloudIndex.line.startsWith('Claude & ChatGPT index not updated: '), `one quiet line: "${refused.cloudIndex && refused.cloudIndex.line}"`);
ok(!/\/|https?:|file:/.test(refused.cloudIndex.line), 'the line names no path, address or token');
ok(rgit(R.remote, ['rev-parse', 'curator-cloud']).trim() === tipBefore, 'the index on GitHub is the previous one, untouched');
ok(CC.readPublished() && CC.readPublished().asOf < refusedAsOf(), 'Home still says the age of the index that IS on GitHub');
rmSync(hook);
{
  // The reason says "tried again at the next backup": also when that backup has nothing new to send.
  const retried = await pushAll();
  ok(retried.pushed === false && retried.cloudIndex && retried.cloudIndex.ok === true && retried.cloudIndex.pushed === true
    && JSON.parse(remoteText('manifest.json')).source.commit === lgit(['rev-parse', 'HEAD']).trim(), '★ after a failed publish, Back up now with nothing new sends the index', retried);
  ok(!(await pushAll()).cloudIndex, 'and only once');
}

// Another computer published a NEWER index: it stays.
function plantRemoteIndex(asOf) {
  const w = fresh('other');
  writeTree(w, { 'manifest.json': JSON.stringify({ format: 2, asOf }) });
  const g = (a) => gitRun(['--git-dir', path.join(w, '.git'), '--work-tree', w, ...a]);
  gitRun(['init', '-q', w]); g(['add', '-A']); g(['-c', 'user.name=o', '-c', 'user.email=o@o', 'commit', '-q', '-m', 'other']);
  g(['push', '-q', '--force', R.url, 'HEAD:refs/heads/curator-cloud']);
  return rgit(R.remote, ['rev-parse', 'curator-cloud']).trim();
}
const theirs = plantRemoteIndex('2999-01-01T00:00:00.000Z');
writeFileSync(path.join(vault, 'alpha/wiki/entities/alpha-page-004.md'), page('entity', ['x'], '# alpha page 4\n\nAfter another computer.\n'));
const kept = await pushAll();
ok(kept.cloudIndex && kept.cloudIndex.ok === true && kept.cloudIndex.pushed === false && rgit(R.remote, ['rev-parse', 'curator-cloud']).trim() === theirs,
  'another computer\'s newer index is kept (the lease saw it; nothing overwritten)', kept.cloudIndex);
plantRemoteIndex('2000-01-01T00:00:00.000Z');
writeFileSync(path.join(vault, 'alpha/wiki/entities/alpha-page-005.md'), page('entity', ['x'], '# alpha page 5\n\nNewer here.\n'));
const replaced = await pushAll();
ok(replaced.cloudIndex && replaced.cloudIndex.pushed === true && JSON.parse(remoteText('manifest.json')).source.commit === rgit(R.remote, ['rev-parse', 'main']).trim(),
  'an older index from another computer is replaced by this backup\'s', replaced.cloudIndex);
rgit(R.remote, ['update-ref', '-d', 'refs/heads/curator-cloud']);
// AUDIT421 I3: Remove on another computer deleted the server and the branch; its record has not reached
// this computer, whose settings still say on. Its next Backup must not make the branch again.
serverUp = false; probed.length = 0;
writeFileSync(path.join(vault, 'alpha/wiki/entities/alpha-page-0g1.md'), page('entity', ['x'], '# alpha gone 1\n\nAfter a Remove elsewhere.\n'));
const notAgain = await pushAll();
ok(notAgain.pushed === true && notAgain.cloudIndex && notAgain.cloudIndex.ok === false && notAgain.cloudIndex.code === 'server-gone' && remoteText('manifest.json') === null,
  '★ the branch removed on GitHub and the server gone: the backup goes through, the index branch is NOT made again', notAgain.cloudIndex);
ok(probed.length === 1 && probed[0] === 'https://curator-abc123.demo.workers.dev/mcp', 'the server was asked once, at its own address', probed);
ok(/did not answer/.test(notAgain.cloudIndex.line) && !/\/|https?:/.test(notAgain.cloudIndex.line), 'one quiet line that says why, with no address', notAgain.cloudIndex.line);
lgit(['update-ref', '-d', 'refs/curator-cloud/published']);
writeFileSync(path.join(vault, 'alpha/wiki/entities/alpha-page-0g2.md'), page('entity', ['x'], '# alpha gone 2\n\nNever published from here.\n'));
const firstGone = await pushAll();
ok(firstGone.cloudIndex && firstGone.cloudIndex.code === 'server-gone' && remoteText('manifest.json') === null && !rgit(R.remote, ['for-each-ref', '--format=%(refname)']).includes('curator-cloud'),
  '★ a computer that never published (a first publish) does not create the branch while the server is gone', firstGone.cloudIndex);
probed.length = 0;
serverUp = true;
writeFileSync(path.join(vault, 'alpha/wiki/entities/alpha-page-006.md'), page('entity', ['x'], '# alpha page 6\n\nBranch gone.\n'));
const again = await pushAll();
ok(again.cloudIndex && again.cloudIndex.pushed === true && remoteText('manifest.json') !== null && probed.length === 1, 'a deleted index branch is made again at the next backup while the server answers', again.cloudIndex);

section('§4 a press with nothing new to back up sends an index that is behind (v4.21.0)');
{
  CP.__setCloudRecordForTest({ domains: ['alpha'] });
  const first = await pushAll();   // the record before held other domains: this press brings the index in step
  ok(first.cloudIndex && first.cloudIndex.ok === true, 'a press whose index holds other domains sends it', first.cloudIndex);
  const quiet = await pushAll();
  ok(!quiet.cloudIndex && Array.isArray(CC.readPublished().domains) && CC.readPublished().domains.join() === 'alpha', 'nothing new, the index holds the ticked domains: no index work at all', { ci: quiet.cloudIndex, rec: CC.readPublished() });
  CP.__setCloudRecordForTest({ domains: ['alpha', 'beta'] });
  const auto = await pushAll({ automatic: true });
  ok(!auto.cloudIndex, 'automatic Backup never sends it (a press only)', auto.cloudIndex);
  const pressed = await pushAll();
  const m = JSON.parse(remoteText('manifest.json'));
  ok(pressed.cloudIndex && pressed.cloudIndex.ok === true && pressed.cloudIndex.pushed === true && JSON.stringify(m.domains || m).includes('beta') && CC.readPublished().domains.join() === 'alpha,beta',
    '★ other domains ticked: Back up now with nothing new sends the index with them', { ci: pressed.cloudIndex, rec: CC.readPublished() });
  CC.clearPublished();
  const fresh = await pushAll();
  ok(fresh.cloudIndex && fresh.cloudIndex.ok === true && CC.readPublished() && CC.readPublished().domains.join() === 'alpha,beta', '★ no index recorded from here (just set up): the press sends or confirms it, and records it', { ci: fresh.cloudIndex, rec: CC.readPublished() });
  ok(await CP.publishIfBehind() === null, 'then nothing is behind: publishIfBehind does nothing');
  const { getCloudPublishedPath } = await import('../src/brain/paths.js');
  for (const round of ['after the update', 'older app beside it again']) {
    const made = rgit(R.remote, ['cat-file', 'commit', 'curator-cloud']);
    const older = gitRun(['-C', R.remote, 'hash-object', '-t', 'commit', '-w', '--stdin'], { input: made.replace('Curator-Cloud-Holds: own\n', '') }).trim();
    rgit(R.remote, ['update-ref', 'refs/heads/curator-cloud', older]);
    const pubFile = getCloudPublishedPath();
    const rec = JSON.parse(readFileSync(pubFile, 'utf8')); delete rec.own; writeFileSync(pubFile, JSON.stringify(rec) + '\n');
    const remade = await pushAll();
    ok(remade.cloudIndex && remade.cloudIndex.ok === true && remade.cloudIndex.pushed === true
      && rgit(R.remote, ['cat-file', 'commit', 'curator-cloud']).includes('\nCurator-Cloud-Holds: own\n')
      && rgit(R.remote, ['rev-list', '--count', 'curator-cloud']).trim() === '1' && CC.readPublished()?.own === true,
      `★ Back up now (${round}) remakes an older copy without Curator-Cloud-Holds: own into 1 commit`, remade.cloudIndex);
    const quiet2 = await pushAll();
    ok(!quiet2.cloudIndex, `and the next press (${round}) sends nothing`, quiet2.cloudIndex);
  }
  CP.__setCloudRecordForTest(undefined);
}
CP.__setCloudRecordForTest(() => { throw new Error('record unreadable'); });
ok(await CP.publishIfBehind() === null, 'an unreadable record is "off": nothing runs');
CP.__setCloudRecordForTest(undefined);
// AUDIT421 M5: the real gate (cloud-config.js cloudPublishEnabled), not the seam: set up with no domain ticked goes on, so that the last one's text leaves.
CC.writeCloudSettings({ ...CC.readCloudSettings(), domains: [] });
ok(CC.readCloudSettings().on === true && JSON.stringify((await CP.cloudPublishRecord())?.domains) === '[]', 'set up with no domain ticked: the real gate says on, for the empty list');
CC.writeCloudSettings({ ...CC.readCloudSettings(), domains: ['alpha'] });
ok(JSON.stringify(await CP.cloudPublishRecord()) === JSON.stringify({ domains: ['alpha'], address: 'https://curator-abc123.demo.workers.dev/mcp' }), 'and on again with a domain: the record names the domains and the server address', await CP.cloudPublishRecord());
{
  // An older computer (v4.24.1) published the list for this commit and domains without `cloud`, while recording is on.
  CC.noteCloudRecording({ claude: true, chatgpt: false });
  const seeded = await pushAll();
  ok(seeded.cloudIndex && seeded.cloudIndex.ok === true && !!JSON.parse(remoteText('manifest.json')).cloud, 'recording on: backup publishes a list with cloud', seeded.cloudIndex);
  const oldMan = JSON.parse(remoteText('manifest.json'));
  delete oldMan.cloud;
  const wOld = fresh('old-pc');
  writeTree(wOld, { 'manifest.json': JSON.stringify(oldMan) });
  const gOld = (a) => gitRun(['--git-dir', path.join(wOld, '.git'), '--work-tree', wOld, ...a]);
  gitRun(['init', '-q', wOld]); gOld(['add', '-A']); gOld(['-c', 'user.name=o', '-c', 'user.email=o@o', 'commit', '-q', '-m', 'old-pc']);
  gOld(['push', '-q', '--force', R.url, 'HEAD:refs/heads/curator-cloud']);
  ok(!JSON.parse(remoteText('manifest.json')).cloud, 'setup: remote manifest has same source and domains, without cloud');
  CC.clearPublished();
  const rebuilt = await pushAll();
  const afterMan = JSON.parse(remoteText('manifest.json'));
  ok(rebuilt.cloudIndex && rebuilt.cloudIndex.ok === true && rebuilt.cloudIndex.pushed === true && !!afterMan.cloud,
    '★ list without cloud while recording is on: press publishes and adds cloud', [rebuilt.cloudIndex, !!afterMan.cloud]);
  const stay = await CP.publishCloudIndex({ domains: ['alpha'] });
  ok(stay.ok === true && stay.pushed === false && stay.why === 'unchanged', 'list with cloud, same source and domains: stays unchanged (no new push)', stay);
}
CC.writeCloudRemoved();
ok(await CP.cloudPublishEnabled() === false && await CP.publishIfBehind() === null, 'Phone & web removed: publishing is off again');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
