/**
 * backup-world.mjs — the two-computer world of test-backup-both-changed*.js.
 *
 * Two computers, real git, a bare local remote, the app's own sync(), the real
 * store, invented data. A and B both hold `lumina` (with saves of A and B),
 * `atlas`, and a small wiki.
 *
 * Speed (v4.21.0): building that world costs two backups and a push (about
 * 1.8 s, ~250 git children). It is built ONCE per kind (two computers, or one
 * identity copied onto two) and every section gets a byte copy of it, with
 * the folder names inside the copy's git config and sync settings rewritten
 * to the copy's own folder. Nothing else in the world holds a path (checked
 * by `assertNoTemplatePath` on every copy).
 *
 * Call `await openBackupWorld('<prefix>')` FIRST: it sets the environment
 * before any src/brain module is imported.
 */
import { execFileSync } from 'child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm, appendFile, cp, readdir, realpath, stat } from 'fs/promises';
import { existsSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { createRequire } from 'module';

const { removeOnExit } = createRequire(import.meta.url)('./own-temp.cjs');

export async function openBackupWorld(prefix) {
  const ROOT = removeOnExit(await mkdtemp(path.join(tmpdir(), prefix)));
  process.env.HOME = path.join(ROOT, 'home');
  process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT, 'floor-ud');
  process.env.CURATOR_TEST_DOMAINS_DIR = path.join(ROOT, 'floor-domains');
  process.env.CURATOR_TEST_LOG_FALLBACK_DIR = path.join(ROOT, 'logs');
  process.env.CURATOR_NO_OPEN = '1';
  for (const d of [process.env.HOME, process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_DOMAINS_DIR, process.env.CURATOR_TEST_LOG_FALLBACK_DIR]) await mkdir(d, { recursive: true });

  const { __setUserDataDirOverride } = await import('../../src/brain/paths.js');
  const config = await import('../../src/brain/config.js');
  const sync = await import('../../src/brain/sync.js');
  const WS = await import('../../src/brain/working-state.js');
  const T = await import('../../src/brain/trash-items.js');

  let passed = 0; let failed = 0;
  const ok = (label, cond, detail) => { if (cond) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ ' + label + (detail !== undefined ? '\n    └─ ' + String(detail).slice(0, 400) : '')); } };
  const eq = (label, a, b) => ok(label, JSON.stringify(a) === JSON.stringify(b), 'expected ' + JSON.stringify(b) + ', got ' + JSON.stringify(a));
  const section = (t) => console.log('\n' + t + '\n');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const git = (m, ...args) => execFileSync('git', ['--git-dir=' + m.gitDir, '--work-tree=' + m.domains, ...args], { stdio: 'pipe' }).toString();
  const layout = (base) => ({ gitDir: path.join(base, 'git'), domains: path.join(base, 'domains'), ud: path.join(base, 'ud'), cfg: path.join(base, 'sync.json') });
  async function computer(base, remote, id, clone) {
    const m = layout(base);
    for (const d of [m.gitDir, m.domains, m.ud]) await mkdir(d, { recursive: true });
    await writeFile(m.cfg, JSON.stringify({ repoUrl: remote, token: '' }));
    await writeFile(path.join(m.ud, '.curator-install-id'), id + '\n');
    git(m, 'init', '-q', '-b', 'main');
    for (const [k, v] of [['user.email', 'x@example.invalid'], ['user.name', 'x'], ['commit.gpgsign', 'false'], ['core.autocrlf', 'false']]) git(m, 'config', k, v);
    git(m, 'remote', 'add', 'origin', remote);
    if (clone) { git(m, 'fetch', '-q', 'origin'); git(m, 'checkout', '-q', '-B', 'main', 'origin/main'); }
    return m;
  }
  function at(m) {
    __setUserDataDirOverride(m.ud); config.__setDomainsDirOverride(m.domains);
    sync.__setSyncTestOverrides({ gitDir: m.gitDir, configFile: m.cfg }); WS.__resetInstallIdCache();
  }
  /** Back up now, answering "yes" to every "would delete" question. Returns the result or the refusal. */
  async function press(m) {
    at(m);
    const t = [];
    for (let i = 0; ; i++) {
      try { return { ok: true, r: await sync.sync({ confirmDeletions: t }) }; } catch (e) {
        const tok = e.curatorSyncDetails && e.curatorSyncDetails.confirmToken;
        if (!tok || i > 2) return { ok: false, err: e };
        t.push(tok);
      }
    }
  }
  const save = async (project, who, scope = 'one') => { await sleep(15); return WS.saveWorkingState('dom', { project, scope, headline: who, nowState: (who + ' was here. ').repeat(60) }); };
  const P = (m, rel) => path.join(m.domains, 'dom', ...rel.split('/'));
  const text = (m, rel) => readFile(P(m, rel), 'utf8').catch(() => null);
  const show = (m, rev, rel) => { try { return git(m, 'show', rev + ':dom/' + rel); } catch { return null; } };
  /** A marker text on disk, in HEAD and on GitHub (after a fetch), on one computer. */
  async function everywhere(m, rel, marker) {
    git(m, 'fetch', '-q', 'origin');
    const d = await text(m, rel);
    return [d, show(m, 'HEAD', rel), show(m, 'origin/main', rel)].map((x) => !!x && x.includes(marker));
  }
  const machineOf = (m) => { at(m); return WS.machineId(); };
  const pair = (m, project, scope, f = 'current.md') => `state/${project}/${scope}/${machineOf(m)}/${f}`;
  const mergeHead = (m) => existsSync(path.join(m.gitDir, 'MERGE_HEAD'));
  const projects = async (m) => { at(m); return (await WS.listProjects('dom')).projects.map((p) => p.project).sort(); };
  const logEntry = (m, who) => appendFile(P(m, 'wiki/log.md'), `\n## [2026-02-02] ingest | source of ${who}\n- entities/${who}.md\n`);
  const manifestLine = (m, who) => appendFile(P(m, 'wiki/.raw-manifest.jsonl'), JSON.stringify({ file: who + '.pdf', sha256: who.repeat(8) }) + '\n');

  /** Build the world once, the slow way: A makes it, pushes, B clones, both back up. */
  async function build(base, sameMachine) {
    const remote = path.join(base, 'remote');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
    const A = await computer(path.join(base, 'A'), remote, 'a1a1a1', false);
    await mkdir(P(A, 'wiki/entities'), { recursive: true });
    await writeFile(P(A, 'CLAUDE.md'), '# schema\n');
    await writeFile(P(A, 'wiki/index.md'), '# Index\n\n## Entities\n\n- [[acme]] — a company\n');
    await writeFile(P(A, 'wiki/log.md'), '# Log\n\n## [2026-01-01] ingest | first\n- entities/acme.md\n');
    await writeFile(P(A, 'wiki/entities/acme.md'), '---\ntitle: Acme\n---\n# Acme\n\n## Key Facts\n\n- Founded 1990\n- Makes anvils\n\n## Related\n\n- [[beta]]\n');
    await writeFile(P(A, 'wiki/entities/beta.md'), '---\ntitle: Beta\n---\n# Beta\n\n## Key Facts\n\n- A second company\n');
    at(A);
    await WS.createProject('dom', 'lumina', { brief: '# lumina\n\n' + 'What this project is for. '.repeat(20) });
    await WS.createProject('dom', 'atlas', {});
    await save('lumina', 'A one', 'one'); await save('lumina', 'A two', 'two');
    at(A); await sync.push();
    const B = await computer(path.join(base, 'B'), remote, sameMachine ? 'a1a1a1' : 'b2b2b2', true);
    if (!sameMachine) { at(B); await save('lumina', 'B one', 'one'); await press(B); await press(A); }
  }

  /** Every file under `dir` (relative), for the copy check. */
  async function walk(dir, rel = '') {
    const out = [];
    for (const e of await readdir(path.join(dir, rel), { withFileTypes: true })) {
      const r = path.join(rel, e.name);
      if (e.isDirectory()) out.push(...await walk(dir, r)); else out.push(r);
    }
    return out;
  }
  // The files of a world that name its folder: git's config (remote url, the
  // recorded work tree) and the sync settings (repoUrl). FETCH_HEAD names the remote.
  const PATH_FILES = ['A/git/config', 'B/git/config', 'A/sync.json', 'B/sync.json', 'A/git/FETCH_HEAD', 'B/git/FETCH_HEAD'];
  const templates = new Map();
  let seq = 0;
  /** Fail loudly if any file of a copy still names the template's folder (a world that would reach another world). */
  async function assertNoTemplatePath(base, names) {
    for (const rel of await walk(base)) {
      const st = await stat(path.join(base, rel));
      if (st.size > 4 * 1024 * 1024) continue;
      const s = (await readFile(path.join(base, rel))).toString('latin1');
      for (const n of names) if (s.includes(n)) throw new Error(`the world copy still names the template folder in ${rel}`);
    }
  }
  // On Windows one folder has three spellings in these files: as it is, with every backslash doubled (JSON, git's
  // config) and with forward slashes. A copy that kept one of them would back up into the template's remote.
  const spellings = (p) => [...new Set([p, p.replace(/\\/g, '\\\\'), p.replace(/\\/g, '/')])];
  /** A fresh copy of the world (built once per kind). */
  async function world({ sameMachine = false } = {}) {
    const kind = sameMachine ? 'same' : 'two';
    if (!templates.has(kind)) {
      const tb = path.join(ROOT, 'tpl-' + kind);
      await build(tb, sameMachine);
      templates.set(kind, { base: tb, real: await realpath(tb) });
    }
    const tpl = templates.get(kind);
    const base = path.join(ROOT, 'w' + (++seq));
    await cp(tpl.base, base, { recursive: true, preserveTimestamps: true });
    const real = await realpath(base);
    for (const rel of PATH_FILES) {
      const f = path.join(base, rel);
      if (!existsSync(f)) continue;
      const s = await readFile(f, 'utf8');
      let t = s;
      for (const [from, to] of [[tpl.real, real], [tpl.base, base]]) {
        const into = spellings(to); spellings(from).forEach((x, i) => { t = t.split(x).join(into[i] ?? to); });
      }
      await writeFile(f, t);
    }
    await assertNoTemplatePath(base, [...new Set([tpl.base, tpl.real].flatMap(spellings))]);
    return { A: layout(path.join(base, 'A')), B: layout(path.join(base, 'B')) };
  }

  async function close() {
    __setUserDataDirOverride(null); config.__setDomainsDirOverride(null); sync.__setSyncTestOverrides({});
    await rm(ROOT, { recursive: true, force: true });
  }
  const counts = () => ({ passed, failed });
  const fail = (e) => { failed++; console.log('  ✗ the suite threw: ' + (e && e.stack)); };

  return {
    ROOT, config, sync, WS, T, ok, eq, section, sleep, git, at, press, save, P, text, show, everywhere,
    machineOf, pair, mergeHead, projects, logEntry, manifestLine, world, close, counts, fail,
  };
}
