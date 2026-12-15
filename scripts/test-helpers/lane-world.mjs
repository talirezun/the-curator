/**
 * scripts/test-helpers/lane-world.mjs — v4.18.0: simulated computers for the
 * fast lane's offline suites. Each computer has its own user-data folder
 * (identity files, settings, the sync git folder, the lane folder) and its own
 * knowledge folder; every "GitHub" is a local bare repository. REAL git, argv
 * only, GIT_CONFIG_GLOBAL=/dev/null, no network.
 *
 * Import this FIRST: it sets CURATOR_TEST_USER_DATA_DIR / CURATOR_TEST_DOMAINS_DIR
 * before any src/ module loads. One computer is ACTIVE at a time in this process
 * (activate()); `spawnComputer()` runs a command as a computer in a CHILD
 * process, which is how computers act in parallel.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, lstatSync, existsSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { createHash } from 'crypto';
import { execFileSync, spawn } from 'child_process';
import { fileURLToPath } from 'url';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./own-temp.cjs');

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '..', '..');
export const ROOT_TMP = removeOnExit(mkdtempSync(path.join(tmpdir(), 'curator-lane-')));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(ROOT_TMP, 'boot-user-data');
process.env.CURATOR_TEST_DOMAINS_DIR = path.join(ROOT_TMP, 'boot-domains');
process.env.CURATOR_NO_OPEN = '1';
process.env.GIT_CONFIG_GLOBAL = '/dev/null';
process.env.GIT_CONFIG_NOSYSTEM = '1';
process.env.HOME = path.join(ROOT_TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_DOMAINS_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });

export const paths = await import('../../src/brain/paths.js');
export const config = await import('../../src/brain/config.js');
export const sync = await import('../../src/brain/sync.js');
export const ws = await import('../../src/brain/working-state.js');
export const lane = await import('../../src/brain/lane.js');
export const laneRead = await import('../../src/brain/lane-read.js');
export const computers = await import('../../src/brain/computers.js');

export function git(args, { gitDir, workTree, input, env, ok = [0] } = {}) {
  const argv = [];
  if (gitDir) argv.push(`--git-dir=${gitDir}`);
  if (workTree) argv.push(`--work-tree=${workTree}`);
  argv.push(...args);
  try {
    return execFileSync('git', argv, { input, env: { ...process.env, ...(env || {}) }, cwd: ROOT_TMP, stdio: ['pipe', 'pipe', 'pipe'] }).toString();
  } catch (e) {
    if (ok.includes(e.status)) return String(e.stdout || '');
    throw new Error(`git ${args.join(' ')}: ${String(e.stderr || e.message).slice(0, 400)}`);
  }
}

let n = 0;
export function makeRemote() {
  const dir = path.join(ROOT_TMP, `remote-${++n}.git`);
  git(['init', '-q', '--bare', '-b', 'main', dir]);
  return dir;
}

/**
 * A computer. `id` is its install id (hex), `host` its host slug. With
 * `cloneOf`, its user-data identity files are COPIED from that computer (a
 * cloned disk); with `join`, it connects to the remote with mode 'pull'.
 */
export function makeComputer(tag, remote, { id, host = `mac-${tag}`, identityFrom = null } = {}) {
  const base = path.join(ROOT_TMP, `c-${tag}-${++n}`);
  const c = { tag, remote, base, userData: path.join(base, 'user-data'), domainsDir: path.join(base, 'domains'), host, id };
  mkdirSync(c.userData, { recursive: true });
  mkdirSync(c.domainsDir, { recursive: true });
  c.gitDir = path.join(c.userData, '.knowledge-git');
  c.configFile = path.join(c.userData, '.sync-config.json');
  if (identityFrom) {
    for (const f of ['.curator-install-id', '.curator-machine-id']) writeFileSync(path.join(c.userData, f), readFileSync(path.join(identityFrom.userData, f)));
    c.id = identityFrom.id; c.machine = identityFrom.machine;
  } else {
    writeFileSync(path.join(c.userData, '.curator-install-id'), `${id}\n`);
    c.machine = `${host}-${id}`;
    writeFileSync(path.join(c.userData, '.curator-machine-id'), `${c.machine}\n`);
  }
  return c;
}

export function activate(c) {
  paths.__setUserDataDirOverride(c.userData);
  config.__setDomainsDirOverride(c.domainsDir);
  sync.__setSyncTestOverrides({ gitDir: c.gitDir, configFile: c.configFile });
  ws.__resetInstallIdCache();
  laneRead.__resetLaneViewForTest();
  lane.__resetLaneForTest();
}

export function seedDomain(c, slug) {
  mkdirSync(path.join(c.domainsDir, slug, 'wiki', 'concepts'), { recursive: true });
  writeFileSync(path.join(c.domainsDir, slug, 'CLAUDE.md'), '# schema\n');
  writeFileSync(path.join(c.domainsDir, slug, 'wiki', 'index.md'), '# index\n');
  writeFileSync(path.join(c.domainsDir, slug, 'wiki', 'log.md'), '# log\n');
}

/** Connect Backup (mode 'push' for the first computer, 'pull' for the others). */
export async function connect(c, mode) {
  activate(c);
  await sync.setup(`file://${c.remote}`, 't', mode);
  for (const [k, v] of [['user.email', 'lane@example.invalid'], ['user.name', 'Lane Test'], ['commit.gpgsign', 'false'], ['gc.auto', '0']]) git(['config', k, v], { gitDir: c.gitDir });
}

/** Publish this computer's file (the receiver's "known computers"), as a Backup does. */
export async function publish(c, name) {
  activate(c);
  await computers.publishComputerFile({ domainsDir: c.domainsDir, installId: c.id, syncConfigured: true, setting: name || `Computer ${c.tag}`, siblings: [], osName: '' });
}

export function handoff(who, i, extra = '') {
  return {
    headline: `handoff from ${who} #${i}${extra}`,
    nowState: `${who} was here at ${i}. `.repeat(20),
    decisions: [`${who} decided ${i}`], nextSteps: [`${who} next ${i}`],
  };
}

export async function save(c, domain, scope, who, i, opts = {}) {
  activate(c);
  const r = await ws.saveWorkingState(domain, { scope, ...(opts.project ? { project: opts.project } : {}), ...handoff(who, i, opts.extra || '') });
  if (!r.ok) throw new Error(`save failed: ${r.message || JSON.stringify(r).slice(0, 300)}`);
  return r;
}

export async function enable(c) {
  activate(c);
  return lane.setFastLaneEnabled(true);
}

export async function tick(c) {
  activate(c);
  return lane.runLaneOnce();
}

export async function read(c, domain, scope, opts = {}) {
  activate(c);
  return ws.readWorkingState(domain, { scope, ...opts });
}

const sha = (b) => createHash('sha256').update(b).digest('hex');
function walk(root, prefix = '') {
  const out = [];
  let ents = [];
  try { ents = readdirSync(path.join(root, prefix), { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    const st = lstatSync(path.join(root, rel));
    if (st.isDirectory()) out.push(...walk(root, rel));
    else out.push(`${rel} ${st.isSymbolicLink() ? 'L' : sha(readFileSync(path.join(root, rel)))}`);
  }
  return out;
}
/** Everything Backup owns: work tree bytes, index, HEAD, main, FETCH_HEAD, origin/main, git state. */
export function backupFingerprint(c) {
  const rd = (f) => { try { return sha(readFileSync(path.join(c.gitDir, f))); } catch { return null; } };
  const rev = (r) => git(['rev-parse', '-q', '--verify', r], { gitDir: c.gitDir, ok: [1] }).trim() || null;
  return {
    status: git(['--no-optional-locks', 'status', '--porcelain=v1', '-uall'], { gitDir: c.gitDir, workTree: c.domainsDir }),
    head: rev('HEAD'), main: rev('refs/heads/main'), originMain: rev('refs/remotes/origin/main'),
    index: rd('index'), fetchHead: rd('FETCH_HEAD'), mergeHead: rd('MERGE_HEAD'), headFile: rd('HEAD'),
    heads: git(['for-each-ref', '--format=%(refname)', 'refs/heads/'], { gitDir: c.gitDir }),
    worktree: sha(walk(c.domainsDir).join('\n')),
  };
}
export function fpDiff(a, b) { return Object.keys(a).filter((k) => a[k] !== b[k]); }

/** Run one command as computer `c` in a CHILD process (real parallelism). Resolves the JSON it prints. */
export function spawnComputer(c, cmd, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(HERE, 'lane-computer.mjs'), cmd, ...args.map(String)], {
      env: { ...process.env, CURATOR_TEST_USER_DATA_DIR: c.userData, CURATOR_TEST_DOMAINS_DIR: c.domainsDir },
      cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = ''; let err = '';
    // A child that does not answer in 45 s is killed and reported (never a hung suite).
    const killer = setTimeout(() => { try { child.kill('SIGKILL'); } catch { /* gone */ } }, 45000);
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.on('close', (code) => {
      clearTimeout(killer);
      const last = out.trim().split('\n').pop();
      try { resolve(JSON.parse(last)); } catch { reject(new Error(`child ${cmd} exited ${code}: ${err.slice(0, 600)} ${out.slice(0, 300)}`)); }
    });
  });
}

export function cleanup() { try { rmSync(ROOT_TMP, { recursive: true, force: true }); } catch { /* leave it */ } }
export { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync, path };
