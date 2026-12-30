/**
 * A whole small world for the suites of "The cloud records": the person's server (the BUILT cloud/dist/worker.mjs), a bare
 * repository as their GitHub, and computers of which every press is a process of its own (cloud-press.mjs).
 *
 * `rule()` ASKS THE BARE REPOSITORY, never a computer: every save the server has let go, and every one the published list
 * says it may let go, must stand on `main`, line by line. It counts in a dumb way on purpose (letters and digits only, over
 * all texts of main), so that it shares no code with what it checks. Offline, invented data.
 */
import { execFile, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as H from './cloud-worker-harness.mjs';

const PRESS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'cloud-press.mjs');
export const SERVER = 'curator-abc123';
export const hasSql = H.hasSql;
const letters = (s) => String(s).normalize('NFC').toLowerCase().replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&(?:lt|gt|amp|quot);/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

export async function makeWorld(T, { home = ['work'], projects = [['work', 'site']] } = {}) {
  mkdirSync(T, { recursive: true });
  const gitEnv = { ...process.env, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, GIT_TERMINAL_PROMPT: '0' };
  const remote = path.join(T, 'remote.git'); execFileSync('git', ['init', '--bare', '-q', '-b', 'main', remote], { env: gitEnv });
  const git = (...a) => execFileSync('git', ['--git-dir', remote, '-c', 'core.quotepath=false', ...a], { env: gitEnv, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
  const quiet = (fn, none) => { try { return fn(); } catch { return none; } };

  // GitHub as the server reads it: the branch curator-cloud of the bare repository, as it is now.
  const gh = H.fakeGitHub({}); const plain = gh.fetch;
  gh.fetch = async (...a) => { const oid = quiet(() => git('rev-parse', 'refs/heads/curator-cloud').trim(), null); gh.branchMissing = !oid; if (oid && oid !== gh.oid) { const kept = new Map(); gh.oid = oid; gh.files = { has: (p) => gh.files.get(p) !== null, get: (p) => { if (!kept.has(p)) kept.set(p, quiet(() => git('show', `${oid}:${p}`), null)); return kept.get(p); } }; } return plain(...a); };
  globalThis.fetch = gh.fetch;
  const worker = await H.loadWorker(T); const env = H.makeEnv(); let offline = false;
  const http = createServer(async (req, res) => {
    globalThis.fetch = gh.fetch;   // each world its own GitHub, also when a later one was made
    const parts = []; for await (const c of req) parts.push(c);
    if (offline === 'filter') { res.writeHead(403, { 'content-type': 'text/html' }); res.end('<html>Blocked by the web filter</html>'); return; }
    if (offline) { req.socket.destroy(); return; }
    if (/take$/.test(req.url)) world.asked.push(JSON.parse(Buffer.concat(parts).toString() || '{}'));
    const r = await H.request(worker, env, req.url, { method: req.method, headers: req.headers.authorization ? { authorization: req.headers.authorization, 'content-type': 'application/json' } : {}, ...(parts.length && req.method !== 'GET' ? { body: Buffer.concat(parts) } : {}) });
    res.writeHead(r.status, { 'content-type': 'application/json' }); res.end(await r.text());
  });
  await new Promise((r) => { http.listen(0, '127.0.0.1', r); }); http.unref();

  const world = {
    T, remote, git, gh, env, worker, asked: [], bodies: new Map(),
    set offline(v) { offline = v; },
    /** Presses that ended with their lock still there. `foreignLock`: the suite holds one itself. */
    locksLeft: [], foreignLock: false,
    admin: async (what, body = {}) => (globalThis.fetch = gh.fetch, await H.admin(worker, env, `/admin/saves/${what}`, body)).json,
    look: () => worker.__test.forgetBranch(),
    onMain: (p) => quiet(() => git('show', `main:${p}`), null),
    files: () => quiet(() => git('ls-tree', '-r', '-z', '--name-only', 'main'), '').split('\0').filter(Boolean),
    manifest: () => quiet(() => JSON.parse(git('show', 'curator-cloud:manifest.json')), null),
    /** GitHub refuses every push to main (or to the branch of the phone's copy) until it is called with false. */
    refuse(on, branch = 'main') { const hook = path.join(remote, 'hooks/pre-receive'); mkdirSync(path.dirname(hook), { recursive: true }); if (on) writeFileSync(hook, `#!/bin/sh\nwhile read a b r; do [ "$r" = refs/heads/${branch} ] && exit 1; done\nexit 0\n`, { mode: 0o755 }); else rmSync(hook, { force: true }); },
    /** A save from the phone, as the app sends it. Kept here too, for rule(). */
    async save(who, tool, args) {
      globalThis.fetch = gh.fetch;
      const r = await H.tool(worker, env, world.apps[who], tool, args); const a = JSON.parse(r.text);
      if (a.saved) world.bodies.set(a.n, JSON.parse(db().prepare('SELECT body FROM saves WHERE n = ?').get(a.n).body));
      return a;
    },
    read: async (who, tool, args) => { globalThis.fetch = gh.fetch; const r = await H.tool(worker, env, world.apps[who], tool, args); return quiet(() => JSON.parse(r.text), r.text); },
    /** → what is wrong, [] when THE RULE holds. */
    rule({ dropped = [] } = {}) {
      const m = world.manifest(); const settled = db()?.prepare("SELECT v FROM meta WHERE k = 'own:settled'").get()?.v || 0; const through = Math.max(settled, m?.cloud?.through || 0); const all = world.files(); const wrong = [];
      const text = letters(all.filter((p) => /\.(md|jsonl|txt|from-cloud)$/.test(p) && !/^\.curator\/cloud-saves\/[^/]+\.jsonl$/.test(p)).map((p) => world.onMain(p)).join('\n').replace(/\\n/g, ' ').replace(/\\"/g, '"'));
      const lines = all.filter((p) => /^\.curator\/cloud-saves\/[^/]+\.jsonl$/.test(p)).flatMap((p) => world.onMain(p).split('\n').filter(Boolean).map((l) => JSON.parse(l)));
      for (let n = 1; n <= through; n++) {
        if (dropped.includes(n)) continue;
        if (!lines.some((l) => l.server === SERVER && l.n === n)) { wrong.push([n, 'no line in a ledger of main']); continue; }
        const { domain, project, scope, base_saved_at, model, ...rest } = world.bodies.get(n) || {};
        const walk = (v, key) => { if (typeof v === 'string') { if (['path', 'id', 'state'].includes(key)) return; for (const l of v.split('\n')) if (letters(l) && !text.includes(letters(l))) wrong.push([n, l.slice(0, 80)]); } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, Array.isArray(v) ? key : k); };
        walk(rest);
      }
      return wrong;
    },
    pcs: [],
    computer(name, { root: appRoot = null } = {}) {
      const root = path.join(T, name); const base = path.join(root, 'vault'), homeDir = path.join(root, 'app'), user = path.join(root, 'user'); for (const d of [base, homeDir, user]) mkdirSync(d, { recursive: true });
      const pc = {
        name, base, user, id: null, at: (p) => path.join(base, p), text: (p) => quiet(() => readFileSync(path.join(base, p), 'utf8'), null),
        write(p, t) { mkdirSync(path.dirname(path.join(base, p)), { recursive: true }); writeFileSync(path.join(base, p), t); },
        remove: (p) => rmSync(path.join(base, p), { recursive: true, force: true }),
        all: () => readdirSync(base, { recursive: true }).map((f) => String(f).split(path.sep).join('/')).filter((f) => !f.startsWith('.git') && statSync(path.join(base, f)).isFile()),
        run: (what, more = {}, { stopAt = 0 } = {}) => new Promise((resolve) => {
          execFile(process.execPath, [PRESS], { env: { ...gitEnv, TZ: 'UTC', PRESS: JSON.stringify({ do: what, base, home: homeDir, remote, root: appRoot, port: http.address().port, ...more }), ...(stopAt ? { STOP_AT: String(stopAt) } : {}), CURATOR_TEST_USER_DATA_DIR: user, CURATOR_TEST_LOG_FALLBACK_DIR: user, CURATOR_NO_OPEN: '1' }, maxBuffer: 1 << 26 },
            (err, out, stderr) => { const last = String(out).trim().split('\n').pop(); const a = quiet(() => JSON.parse(last), null); if (a?.lockLeft && !world.foreignLock) world.locksLeft.push(what); resolve(a || { ok: false, killed: !!err?.signal, message: String(stderr || err).slice(0, 500) }); });
        }),
        async press(more, o) { const r = await pc.run('press', more, o); pc.last = r; return r; },
        ledger: () => (pc.text(`.curator/cloud-saves/${pc.id}.jsonl`) || '').split('\n').filter(Boolean).map((l) => JSON.parse(l)),
      };
      world.pcs.push(pc); return pc;
    },
    close: () => new Promise((r) => { http.closeAllConnections?.(); http.close(r); }),
  };
  function db() { return env.PAIRING.instances.get('saves')?.ctx.storage.db; }
  world.db = db;
  const must = (r) => { if (!r.ok) throw new Error(`world: ${JSON.stringify(r).slice(0, 700)}`); return r.value; };

  const one = world.one = world.computer('one'); one.id = must(await one.run('id'));
  must(await one.run('brains', { domains: home, projects })); must(await one.run('connect', { mode: 'push' })); must(await one.run('server', { worker: SERVER, secret: H.ADMIN, domains: home }));
  /** A second computer of the same person, with the same GitHub; the key of the server stays on the first. CURATOR_STORIES_OTHER=<folder>: it runs that copy of the app. */
  world.second = async () => { const two = world.computer('two', { root: process.env.CURATOR_STORIES_OTHER || null }); two.id = must(await two.run('id')); must(await two.run('connect', { mode: 'pull' })); return two; };
  must(await one.press()); world.look();
  world.apps = { claude: (await H.signIn(worker, env)).access_token, chatgpt: (await H.signIn(worker, env, 'https://chatgpt.com/connector_platform_oauth_redirect')).access_token };
  /** The switch, as Setup sets it: on the server, and noted in the settings. One backup carries the projects that take notes. */
  world.on = async () => { must(await one.run('records', { recording: { claude: true, chatgpt: true } })); must(await one.press()); world.look(); const r = await world.admin('recording', { recording: { claude: true, chatgpt: true } }); if (!r.ok) throw new Error(JSON.stringify(r)); };
  return world;
}
