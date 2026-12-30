// scripts/test-helpers/real-world.mjs — v4.17.1 GATE (finding G1): a sandbox
// computer built from the OWNER'S REAL STATES, scrubbed and frozen in
// scripts/fixtures/real-states/ (see manifest.json there for where each file
// came from and what was replaced).
//
// v4.17.0 passed every simulated world and failed on the owner's machines:
// the worlds were invented (a block the app wrote itself, one config file per
// harness, folders the app created). This builds the computer the app ACTUALLY
// met: the instruction sections the owner's repositories really hold (older
// shipped wordings, a hand-written one, a git-ignored CLAUDE.md, an AGENTS.md
// that is a symlink, team repositories), OpenCode's opencode.json + .jsonc
// pair with the vendor's own `mcp.servers` block, Codex's real config.toml
// shape, the Claude app's and Claude Code's MCP sections, Antigravity's
// layout, and the 11-project knowledge folder.
//
// Nothing here reads or writes outside the OS temp folder (the caller passes
// a base folder there). Git runs with the person's config switched off.
//
//   buildRealWorld(base, opts) → { base, home, domains, userData, repos, machine, env }
//   startRealServer(world, { preload, extraEnv, ipc, prefix }) → { origin, port, child, log(), stop() }
//   readManifest(), FIX
import { execFileSync, spawn } from 'node:child_process';
import {
  cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FIX = path.join(REPO, 'scripts', 'fixtures', 'real-states');
const STORE_OPS = path.join(REPO, 'scripts', 'fixtures', 'world-computers', 'store-ops.mjs');
const DAY = 86_400_000;
/** The moment the fixtures were captured: every "N days ago" is relative to it, then moved to `now`. */
export const CAPTURED_AT = Date.parse('2026-12-13T14:00:00Z');

export function readManifest() { return JSON.parse(readFileSync(path.join(FIX, 'manifest.json'), 'utf8')); }
export function readRepos(computer = 'macbook') { return JSON.parse(readFileSync(path.join(FIX, computer, 'repos.json'), 'utf8')); }
export function readKnowledgeShape() { return JSON.parse(readFileSync(path.join(FIX, 'knowledge-shape.json'), 'utf8')); }

export function git(args, { cwd, env = {} } = {}) {
  return execFileSync('git', args, {
    cwd,
    env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
      GIT_AUTHOR_NAME: 'Owner', GIT_AUTHOR_EMAIL: 'owner@example.invalid', GIT_COMMITTER_NAME: 'Owner', GIT_COMMITTER_EMAIL: 'owner@example.invalid', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).toString();
}

/** Every text file under `src` copied to `dst`, with the fixture placeholders filled. */
function copyTree(src, dst, fill) {
  for (const ent of readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) { mkdirSync(d, { recursive: true }); copyTree(s, d, fill); continue; }
    mkdirSync(path.dirname(d), { recursive: true });
    const buf = readFileSync(s);
    // 0-byte files stay 0 bytes (Antigravity's mcp_config.json on Windows); .keep marks a folder only.
    if (ent.name === '.keep') continue;
    writeFileSync(d, buf.length ? fill(buf.toString('utf8')) : buf);
  }
}

/** The two skills as v4.17.0 shipped them (what the owner's ~/.agents/skills held, byte-equal). */
function shippedSkill(name, tag) {
  const files = git(['ls-tree', '-r', '--name-only', tag, '--', `skills/${name}`], { cwd: REPO }).split('\n').filter(Boolean);
  const out = {};
  for (const f of files) out[path.relative(`skills/${name}`, f)] = execFileSync('git', ['show', `${tag}:${f}`], { cwd: REPO });
  return out;
}

/** The Curator section of THIS repository's CLAUDE.md / AGENTS.md at a release tag (public bytes). */
function curatorSectionAt(tag, file) {
  let text;
  try { text = execFileSync('git', ['show', `${tag}:${file}`], { cwd: REPO, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return null; }
  const lines = text.split('\n');
  const at = lines.findIndex((l) => /This repository's working state lives in The Curator/.test(l));
  if (at < 0) return null;
  let s = at; while (s > 0 && !/^#{1,6}\s/.test(lines[s])) s--;
  let e = at + 1; while (e < lines.length && !/^#{1,2}\s/.test(lines[e])) e++;
  return lines.slice(s, e).join('\n').replace(/\n+$/, '\n');
}

/**
 * One project folder, in the git state the manifest records:
 * tracked / tracked-modified / ignored / untracked / symlink / absent, its
 * branch, and an upstream (a local bare repository standing in for GitHub,
 * then the URL put back to the recorded https form so nothing can reach the
 * network: the app never fetches a project's repository).
 */
function buildRepo(home, base, spec, extraFiles = {}) {
  const dir = path.join(home, 'Projects', spec.folder);
  mkdirSync(dir, { recursive: true });
  const src = path.join(FIX, 'macbook', 'repos', spec.folder);
  git(['init', '-q', '-b', spec.branch || 'main', dir]);
  const ignored = [];
  const tracked = [];
  for (const [name, st] of Object.entries(spec.files)) {
    const p = path.join(dir, name);
    if (st.kind === 'absent') continue;
    if (st.kind === 'symlink') { symlinkSync(st.target, p); tracked.push(name); continue; }
    const text = extraFiles[name] !== undefined ? extraFiles[name] : readFileSync(path.join(src, name));
    writeFileSync(p, text);
    if (st.git === 'ignored') ignored.push(name); else if (st.git !== 'untracked') tracked.push(name);
  }
  writeFileSync(path.join(dir, 'README.md'), '# ' + spec.folder + '\n\nProject text that is not The Curator\'s.\n');
  tracked.push('README.md');
  if (ignored.length) { writeFileSync(path.join(dir, '.gitignore'), ignored.join('\n') + '\n'); tracked.push('.gitignore'); }
  git(['add', '--', ...tracked], { cwd: dir });
  git(['commit', '-q', '-m', 'project folder as found'], { cwd: dir });
  const bare = path.join(base, 'remotes', spec.folder + '.git');
  git(['init', '-q', '--bare', bare]);
  git(['remote', 'add', 'origin', bare], { cwd: dir });
  git(['push', '-q', '-u', 'origin', 'HEAD'], { cwd: dir });
  git(['remote', 'set-url', 'origin', spec.remote], { cwd: dir });
  return dir;
}

const shq = (x) => "'" + String(x).replace(/'/g, "'\\''") + "'";

function fillHome(home) {
  return (s) => s.split('<HOME>').join(home);
}

/**
 * Build the owner's MacBook as found on 2026-12-13 (before any v4.17.x run).
 *   opts.codex: 'as-found' (my-curator present, the default) | 'before-connect'
 *   opts.opencode: 'as-found' (the vendor's mcp.servers block, the default) | 'before-connect'
 *   opts.knowledge: true (default) — the 11-project knowledge folder
 *   opts.pagesPerDomain: wiki pages written per domain (default 4; the shape records the real counts)
 *   opts.uiDetail: 'simple' (default) | 'pro'
 *   opts.only: optional list of project ids ('projects/relay') to give folders to
 *   opts.otherServers: 'as-found' | 'inert' — 'inert' points every server that is
 *     not The Curator's at a command that cannot reach a network (for real vendor CLIs)
 */
export async function buildRealWorld(base, opts = {}) {
  const o = { codex: 'as-found', opencode: 'as-found', knowledge: true, pagesPerDomain: 4, uiDetail: 'simple', otherServers: 'as-found', now: Date.now(), ...opts };
  if (!path.resolve(base).startsWith(path.resolve(os.tmpdir())) && !path.resolve(base).startsWith('/private' + path.resolve(os.tmpdir())) && !String(base).includes('/tmp/')) {
    throw new Error('real-world: the base folder must be inside the OS temp folder: ' + base);
  }
  mkdirSync(base, { recursive: true });
  const home = path.join(base, 'home');
  const domains = path.join(base, 'domains');
  const userData = path.join(base, 'userdata');
  for (const d of [home, domains, userData, path.join(base, 'remotes'), path.join(base, 'apps')]) mkdirSync(d, { recursive: true });
  const M = readManifest();
  const mac = M.computers.macbook;
  const fill = fillHome(home);

  // ── home: harness settings as found ──────────────────────────────────
  copyTree(path.join(FIX, 'macbook', 'home'), home, fill);
  if (o.codex === 'before-connect') writeFileSync(path.join(home, '.codex', 'config.toml'), readFileSync(path.join(FIX, 'macbook', 'variants', 'codex-config.before-connect.toml')));
  if (o.opencode === 'before-connect') {
    // Before v4.17.0's run: the vendor's `mcp.servers` block (its only content) was not there.
    const f = path.join(home, '.config', 'opencode', 'opencode.json');
    const j = JSON.parse(readFileSync(f, 'utf8'));
    if (j.mcp) delete j.mcp.servers;
    writeFileSync(f, JSON.stringify(j, null, 2) + '\n');
  }
  if (o.otherServers === 'inert') inertOtherServers(home);
  // The launcher every harness entry on this MacBook names (the app keeps it in
  // its user-data folder's bin/). Here it starts THIS repository's MCP server on
  // the sandbox's own folders, so a harness that launches it reaches this world.
  const launcher = path.join(home, 'Library', 'Application Support', 'The Curator', 'bin', 'my-curator-mcp');
  mkdirSync(path.dirname(launcher), { recursive: true });
  writeFileSync(launcher, '#!/bin/sh\n'
    + `export CURATOR_TEST_USER_DATA_DIR=${shq(userData)}\nexport CURATOR_TEST_DOMAINS_DIR=${shq(domains)}\n`
    + `exec ${shq(process.execPath)} ${shq(path.join(REPO, 'mcp', 'server.js'))} "$@"\n`, { mode: 0o755 });
  // the two skills OpenCode and Codex read, installed by v4.17.0's Setup at 14:00
  for (const [where, s] of Object.entries(mac.skills || {})) {
    for (const name of s.names) {
      const files = shippedSkill(name, s.tag);
      for (const [rel, buf] of Object.entries(files)) {
        const f = path.join(home, where, name, rel);
        mkdirSync(path.dirname(f), { recursive: true });
        writeFileSync(f, buf);
      }
    }
  }

  // ── project folders ──────────────────────────────────────────────────
  const repos = {};
  for (const spec of readRepos('macbook')) {
    if (o.only && !o.only.includes(spec.project)) continue;
    repos[spec.project] = buildRepo(home, base, spec);
  }
  // this app's own repository (public): its CLAUDE.md / AGENTS.md sections at the tag the owner ran
  if (!o.only || o.only.includes('projects/curator')) {
    const tag = mac.curatorRepoTag;
    const files = {};
    for (const f of ['CLAUDE.md', 'AGENTS.md']) {
      const sec = curatorSectionAt(tag, f);
      files[f] = '# ' + f + '\n\nProject text that is not The Curator\'s.\n\n' + (sec || '');
    }
    const spec = { folder: 'curator-app', project: 'projects/curator', branch: 'main', remote: 'https://github.com/<owner>/curator-app.git',
      files: { 'CLAUDE.md': { kind: 'file', git: 'tracked' }, 'AGENTS.md': { kind: 'file', git: 'tracked' }, '.curator-project': { kind: 'file', git: 'tracked' } } };
    files['.curator-project'] = 'projects/curator\n';
    repos['projects/curator'] = buildRepo(home, base, spec, files);
  }

  // ── user data (this computer) ────────────────────────────────────────
  writeFileSync(path.join(userData, '.curator-install-id'), mac.installId + '\n', { mode: 0o600 });
  writeFileSync(path.join(userData, '.curator-machine-id'), mac.machine + '\n', { mode: 0o600 });
  writeFileSync(path.join(userData, '.curator-config.json'), JSON.stringify({
    domainsPath: domains, activeProvider: 'gemini', geminiApiKey: 'AIza-REAL-STATES-FAKE-not-a-credential', defaultDomain: 'projects', backgroundMode: 'tray',
    uiDetail: o.uiDetail, ui: { installOrigin: 'post', onboardingDismissed: '1', aiHealthDisclosureSeen: 'yes', setup: { dismissed: true, agentsOnly: false, messaging: null } },
    projectRepos: repos,
  }, null, 2) + '\n', { mode: 0o600 });
  writeFileSync(path.join(userData, 'ps-stub.txt'), '');

  // ── knowledge folder: the 11 projects ────────────────────────────────
  if (o.knowledge) await buildKnowledge({ domains, userData, home, base, now: o.now, pagesPerDomain: o.pagesPerDomain, machine: mac.machine });
  // The folder records name projects the replay above CREATES: a project made here forgets any record left
  // under its name (AUDIT421 I4), so the owner's records are written again once the projects exist, as on
  // the real computer, where each folder was chosen after its project was made.
  if (o.knowledge) {
    const cfgFile = path.join(userData, '.curator-config.json');
    writeFileSync(cfgFile, JSON.stringify({ ...JSON.parse(readFileSync(cfgFile, 'utf8')), projectRepos: repos }, null, 2) + '\n', { mode: 0o600 });
  }

  const env = serverEnv({ home, domains, userData, base });
  const world = { base, home, domains, userData, repos, machine: mac.machine, env };
  writeFileSync(path.join(base, 'real-world.json'), JSON.stringify({ ...world, env: undefined }, null, 2) + '\n');
  return world;
}

/** Every MCP server that is not The Curator's pointed at a command that cannot reach a network. */
function inertOtherServers(home) {
  const oc = path.join(home, '.config', 'opencode');
  for (const f of ['opencode.json', 'opencode.jsonc']) {
    const p = path.join(oc, f);
    if (!existsSync(p)) continue;
    let t = readFileSync(p, 'utf8');
    t = t.replace(/"command":\s*\[[^\]]*\]/g, (m) => (m.includes('my-curator') ? m : '"command": ["/usr/bin/false"]'))
      .replace(/"url":\s*"https?:[^"]*"/g, '"url": "http://127.0.0.1:9/mcp"');
    writeFileSync(p, t);
  }
}

function storeOps(env, ops) {
  if (!ops.length) return;
  try {
    execFileSync(process.execPath, [STORE_OPS, JSON.stringify(ops)], {
      cwd: REPO, stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, ...env, CURATOR_NO_OPEN: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
    });
  } catch (e) {
    throw new Error('real-world: the store refused an operation: ' + String(e.stderr || e.message).slice(0, 600));
  }
}

const HARNESS_WORD = { 'claude-code': 'Claude Code', antigravity: 'Antigravity', opencode: 'OpenCode', codex: 'Codex', 'claude-desktop': 'Claude' };

/** The knowledge folder in the recorded shape, written through The Curator's own store. */
export async function buildKnowledge({ domains, userData, home, base, now, pagesPerDomain = 4, machine }) {
  const shape = readKnowledgeShape();
  for (const d of shape.domains) {
    const dd = path.join(domains, d.domain);
    for (const sub of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(dd, 'wiki', sub), { recursive: true });
    mkdirSync(path.join(dd, 'raw'), { recursive: true });
    writeFileSync(path.join(dd, 'CLAUDE.md'), `# ${d.domain}\n\nA domain of the owner's knowledge folder (${d.pages} pages on the real computer).\n`);
    const n = Math.min(pagesPerDomain, d.pages);
    const idx = ['# Index', '', '## Concepts', ''];
    for (let i = 1; i <= n; i++) {
      const slug = `${d.domain}-topic-${i}`;
      const next = `${d.domain}-topic-${(i % n) + 1}`;
      writeFileSync(path.join(dd, 'wiki', 'concepts', slug + '.md'), `---\ntitle: "${d.domain} topic ${i}"\ntype: concept\ntags: []\n---\n\n# ${d.domain} topic ${i}\n\nSee [[${next}]].\n`);
      idx.push(`- [[${slug}]]`);
    }
    writeFileSync(path.join(dd, 'wiki', 'index.md'), idx.join('\n') + '\n');
    writeFileSync(path.join(dd, 'wiki', 'log.md'), '# Log\n');
  }
  // Saves, grouped by the computer that made them: this one, or another.
  const byMachine = new Map();
  const add = (m, op) => { if (!byMachine.has(m)) byMachine.set(m, []); byMachine.get(m).push(op); };
  const at = (daysAgo) => new Date(now - (daysAgo == null ? 30 : daysAgo) * DAY).toISOString();
  const flat = [];
  const noBrief = [];
  for (const p of shape.projects) {
    if (p.strayFile) { const f = path.join(domains, p.domain, 'state', p.strayFile); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, '# A stray note\n'); continue; }
    const oldest = Math.max(0, ...p.scopes.flatMap((s) => s.saves.map((v) => v.daysAgo || 0))) + 1;
    if (!p.brief) noBrief.push(p);
    add(machine, { op: 'createProject', at: at(oldest), domain: p.domain, project: p.project, brief: `# ${p.project} — brief\n\n## Goal\nThe owner's project ${p.project}.\n` });
    for (let i = 1; i <= Math.min(p.foundations, 3); i++) {
      add(machine, { op: 'saveFoundation', at: at(oldest), domain: p.domain, project: p.project, slug: `foundation-${i}.md`, role: i === 1 ? 'architecture' : 'decisions', title: `Foundation ${i}`, readFirst: i === 1, text: `# Foundation ${i}\n\nA reference document of ${p.project}.\n` });
    }
    for (const s of p.scopes) {
      for (const v of s.saves) {
        const m = v.machine || machine;
        const harness = HARNESS_WORD[s.scope] || (v.harness && v.harness !== 'null' ? v.harness : 'Claude Code');
        add(m, { op: 'save', at: at(v.daysAgo), domain: p.domain, project: p.project, scope: s.legacyFlat ? 'legacy-flat' : s.scope, harness, model: 'a-model',
          headline: `${p.project}: where it stands`, nowState: 'Recorded state of the work.', nextSteps: ['The next step.'] });
        if (s.legacyFlat) flat.push({ domain: p.domain, project: p.project, scope: s.scope, machine: m });
      }
    }
  }
  for (const [m, ops] of byMachine) {
    let ud = userData;
    if (m !== machine) {
      ud = path.join(base, 'other-computers', m);
      mkdirSync(ud, { recursive: true });
      writeFileSync(path.join(ud, '.curator-machine-id'), m + '\n', { mode: 0o600 });
      writeFileSync(path.join(ud, '.curator-config.json'), JSON.stringify({ domainsPath: domains }, null, 2) + '\n', { mode: 0o600 });
    }
    // every project must exist before a save from another computer lands in it
    ops.sort((a, b) => (a.op === 'createProject' ? -1 : 0) - (b.op === 'createProject' ? -1 : 0) || a.at.localeCompare(b.at));
    storeOps({ HOME: home, CURATOR_TEST_DOMAINS_DIR: domains, CURATOR_TEST_USER_DATA_DIR: ud }, ops);
  }
  // A project the owner never gave a brief (its folder holds handoffs only).
  for (const p of noBrief) rmSync(path.join(domains, p.domain, 'state', p.project, 'project.md'), { force: true });
  // The legacy layout one project still has: <scope>/current.md with no machine folder.
  for (const f of flat) {
    const from = path.join(domains, f.domain, 'state', f.project, 'legacy-flat');
    if (!existsSync(from)) continue;
    const to = path.join(domains, f.domain, 'state', f.project, f.scope);
    mkdirSync(to, { recursive: true });
    for (const m of readdirSync(from)) {
      const mp = path.join(from, m);
      if (!statSync(mp).isDirectory()) continue;
      for (const x of readdirSync(mp)) renameSync(path.join(mp, x), path.join(to, x));
    }
    rmSync(from, { recursive: true, force: true });
  }
}

export function serverEnv({ home, domains, userData, base }) {
  return {
    HOME: home, CURATOR_TEST_USER_DATA_DIR: userData, CURATOR_TEST_DOMAINS_DIR: domains,
    CURATOR_TEST_INSTALL_HOME: home, CURATOR_TEST_SETUP_HOME: home, CURATOR_TEST_INSTALL_PLATFORM: 'darwin',
    CURATOR_TEST_INSTALL_APPS_DIR: path.join(base, 'apps'), CURATOR_TEST_LOG_DIR: path.join(userData, 'logs'),
    CURATOR_NO_OPEN: '1', CURATOR_NO_BG_HEALTH: '1',
    CURATOR_TEST_BRIDGE_PS: path.join(userData, 'ps-stub.txt'), CURATOR_TEST_MCP_LAUNCHER_DIR: path.join(userData, 'launcher'),
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
  };
}

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });

/** The world-v412 stub: no Time Machine, no Finder, no outbound network. */
export const SERVER_STUB = path.join(REPO, 'scripts', 'fixtures', 'world-v412', 'server-stub.mjs');

export async function startRealServer(world, { preload = [], extraEnv = {}, timeoutMs = 40_000, ipc = false, prefix = [] } = {}) {
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL', 'CODEX_HOME', 'XDG_CONFIG_HOME', 'APPDATA', 'LOCALAPPDATA']) delete env[k];
  const port = await freePort();
  Object.assign(env, world.env, extraEnv, { PORT: String(port) });
  const args = [];
  for (const p of [SERVER_STUB, ...preload]) args.push('--import', /^(?:file|data|node):/.test(p) ? p : pathToFileURL(p).href);   // a bare C:\… is no address to node
  // `prefix`: a command the server runs under (the resource gate's slow-computer profile).
  const [file, ...argv] = [...prefix, process.execPath, ...args, path.join(REPO, 'src', 'server.js')];
  const child = spawn(file, argv, { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe', ...(ipc ? ['ipc'] : [])] });
  let log = '';
  const keep = (d) => { log += d; if (log.length > 400_000) log = log.slice(-200_000); };
  child.stdout.on('data', keep);
  child.stderr.on('data', keep);
  const origin = `http://localhost:${port}`;
  const t0 = Date.now();
  let up = false;
  while (Date.now() - t0 < timeoutMs) {
    if (child.exitCode !== null) break;
    try { if ((await fetch(origin + '/api/version')).ok) { up = true; break; } } catch { /* not yet */ }
    await delay(150);
  }
  const stop = async () => {
    if (child.exitCode !== null) return;
    try { child.kill('SIGTERM'); } catch { /* gone */ }
    for (let i = 0; i < 30 && child.exitCode === null; i++) await delay(100);
    if (child.exitCode === null) { try { child.kill('SIGKILL'); } catch { /* gone */ } }
  };
  if (!up) { await stop(); throw new Error('real-world server did not start:\n' + log.slice(-3000)); }
  return { origin, port, child, log: () => log, stop };
}

/** JSON over HTTP with the app's own Origin (the mutating routes refuse anything else). */
export function api(origin) {
  return async (method, url, body) => {
    const headers = { Origin: origin };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(origin + url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    let json = null;
    try { json = await r.json(); } catch { /* not json */ }
    return { status: r.status, body: json };
  };
}

/** A fresh base folder in the OS temp folder. */
export function tempBase(tag) {
  const b = path.join(os.tmpdir(), `curator-real-${tag}-${process.pid}-${Date.now().toString(36)}`);
  mkdirSync(b, { recursive: true });
  return b;
}

export function removeBase(base) {
  if (base && path.basename(base).startsWith('curator-real-')) rmSync(base, { recursive: true, force: true });
}

/** The fixture files, for hygiene checks: every file under FIX with its bytes. */
export function fixtureFiles(dir = FIX, out = []) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    const st = lstatSync(p);
    if (st.isDirectory()) fixtureFiles(p, out); else out.push({ path: p, rel: path.relative(FIX, p), bytes: readFileSync(p) });
  }
  return out;
}
export { cpSync };
