#!/usr/bin/env node
/**
 * test-setup-routes.js — v3.77.0. The Setup check's HTTP surface
 * (src/routes/setup.js) on a loopback router, against a fixture: an isolated
 * user-data dir, domains dir and a FAKE home (the route's home seam), plus a
 * real git repository. The real home is never read.
 *
 * Exists to stop:
 *   §1 GET /machine listing every harness (only ones with something on this
 *      machine, or added), leaking another server's secret, or omitting the
 *      display path / the copyable entry.
 *   §2 GET /projects/… for an unknown domain or a traversal name answering 200;
 *      a project with no repository set showing red instead of "not checked".
 *   §3 PUT …/repo accepting a relative path, a missing folder or junk; the path
 *      landing anywhere but THIS machine's `.curator-config.json`; and the
 *      project check then reading the repo (marker untracked → a to-fix line;
 *      AGENTS.md without the block → a to-fix line naming it).
 *   §4 POST /reveal opening a path no check listed (and the revealer seam).
 *   §5 GET /skills/<name>.zip for an unknown name; a zip that is not a zip.
 *   §6 a GET that writes: the fake home and the repo are fingerprinted.
 *   §7 the evidence path end to end: a real save by "Antigravity" under `main`
 *      from THIS machine id shows as a wrong-scope to-fix line.
 *   v3.78.0:
 *   §9  the Mac app, a source checkout found through an MCP entry, and an alias
 *       read as three computers instead of 1 computer / 2 installs / 3 names.
 *   §10 ~/.claude.json's `projects` keys leaking (only a folder whose marker
 *       names this project may leave; no value under any key), and the hook
 *       log's repository not offered.
 *   §11 the tools menu without DeepSeek Harness or "Custom tool…"; a custom
 *       name that is not validated, capped at 12, or removable.
 *   §12 an empty config file's to-fix line with a reveal that is refused.
 *   v3.79.0:
 *   §14 the repository-file reader (GET …/file) serving a file outside its OWN
 *       allow-list — a traversal, an absolute path, a symlink out of the folder
 *       or to a non-instruction file inside it, a name only an unlisted tool
 *       reads, a project with no folder set — or mis-framing the block, or
 *       sending more than 256 KB of text.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync,
  cpSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600)}` : ''}`); }
};
const section = (t) => console.log(`\n${t}`);
const eq_ = (label, a, b) => ok(a === b, label, { got: a, want: b });

const TMP = mkdtempSync(path.join(os.tmpdir(), 'curator-setup-routes-'));
const USER_DATA = path.join(TMP, 'userdata');
const DOMAINS = path.join(TMP, 'domains');
const HOME = path.join(TMP, 'home');
const REPO = path.join(TMP, 'ott');
for (const d of [USER_DATA, DOMAINS, HOME, REPO]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
const SECRET = 'sk-FAKE-route-planted-7a6b5c';
const w = (f, text) => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, text); };

const { __setDomainsDirOverride, getProjectRepo, setProjectRepo, isAbsoluteRepoPath } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const store = await import('../src/brain/working-state.js');
const express = (await import('express')).default;
const R = await import('../src/routes/setup.js');
R.__setSetupHomeOverride(HOME);
// v3.87.0: the route's text says "this Mac" only on macOS; this suite asserts
// the macOS wording, so pin darwin (the same module instance the route uses).
(await import('../src/brain/setup-check.js')).__setSetupPlatform('darwin');
const revealed = [];
R.__setRevealer((target, cb) => { revealed.push(target); cb(null); });
// v4.12.0: this computer's OS name is a fixed fake (never the real one).
(await import('../src/brain/computers.js')).__setOsNameForTest(() => 'Someone’s Mac mini');

// Domain + project + saves.
const D = 'projects';
mkdirSync(path.join(DOMAINS, D, 'wiki', 'entities'), { recursive: true });
writeFileSync(path.join(DOMAINS, D, 'CLAUDE.md'), '# Domain: projects\n');
writeFileSync(path.join(DOMAINS, D, 'wiki', 'index.md'), '# Wiki Index\n');
await store.createProject(D, 'ott', { brief: '# Project brief — ott\n\n## Standing brief\n\nx\n' });
const s1 = await store.saveWorkingState(D, { project: 'ott', scope: 'main', harness: 'Antigravity', headline: 'agy on main', nowState: 'x', nextSteps: ['y'] });
if (!s1.ok) throw new Error(`fixture save: ${s1.reason}`);

// Fake home: Antigravity configured, another server with a secret.
w(path.join(HOME, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { 'my-curator': { command: '/bin/sh', args: [] }, zzother: { command: 'x', env: { K: SECRET } } } }));

// Repo: git, CLAUDE.md with nothing, AGENTS.md without the block, marker untracked.
const git = (...a) => execFileSync('git', a, { cwd: REPO, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
git('init', '-q');
w(path.join(REPO, 'AGENTS.md'), '# agents\n');
git('add', 'AGENTS.md'); git('commit', '-q', '-m', 'i');
w(path.join(REPO, '.curator-project'), `${D}/ott\n`);

function fingerprint(dir) {
  const out = [];
  (function walk(d) {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== '.git') walk(p); } else out.push(`${p} ${createHash('sha256').update(readFileSync(p)).digest('hex')}`);
    }
  })(dir);
  return out.join('\n');
}

const app = express();
app.use(express.json());
app.use('/api/setup', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const PORT = server.address().port;
async function call(method, url, body) {
  const res = await fetch(`http://127.0.0.1:${PORT}${url}`, {
    method, headers: { 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  let json = null; try { json = JSON.parse(buf.toString('utf8')); } catch { /* binary */ }
  return { status: res.status, body: json || {}, buf, type: res.headers.get('content-type') || '' };
}

try {
  const homeBefore = fingerprint(HOME);
  const repoBefore = fingerprint(REPO);

  section('§1  GET /machine');
  {
    const r = await call('GET', '/api/setup/machine');
    ok(r.status === 200 && r.body.ok, '200 ok', r.body);
    const ids = (r.body.harnesses || []).map((h) => h.id);
    ok(ids.includes('antigravity') && !ids.includes('zed') && !ids.includes('aider'), 'only harnesses with something on this machine are listed', ids);
    ok(!JSON.stringify(r.body).includes(SECRET) && !JSON.stringify(r.body).includes('zzother'), 'no other server\'s name or secret');
    const ag = r.body.harnesses.find((h) => h.id === 'antigravity');
    const f = ag.files.find((x) => x.named);
    ok(f && f.display === '~/.gemini/config/mcp_config.json', 'files carry a ~ display path beside the absolute one', f);
    ok(typeof r.body.copyEntries?.antigravity === 'string' || r.body.copyEntries?.antigravity === undefined, 'copyEntries is a text per harness when a launch line resolves');
    ok(Array.isArray(r.body.addable) && r.body.addable.some((a) => a.id === 'opencode'), 'the rest are offered as addable');
  }

  section('§2  GET /projects/… — refusals and the no-repo state');
  {
    ok((await call('GET', '/api/setup/projects/nope/ott')).status === 404, 'unknown domain → 404');
    ok((await call('GET', '/api/setup/projects/projects/..%2Fx')).status === 400, 'a traversal project name → 400');
    const r = await call('GET', `/api/setup/projects/${D}/ott`);
    ok(r.status === 200 && r.body.ok && r.body.repo === null, 'no repository set: repo is null', r.body.repo);
    const ag = (r.body.tools || []).find((t) => t.id === 'antigravity');
    ok(ag && ag.block.state === 'not-checked', 'the block cell reads "not checked", nothing red', ag?.block);
    ok(r.body.markerLine === `${D}/ott`, 'the marker line to copy is carried');
  }

  section('§3  PUT …/repo');
  {
    ok((await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: 'relative/x' })).status === 400, 'a relative path → 400');
    ok((await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: path.join(TMP, 'missing') })).status === 409, 'a folder that is not there → 409');
    ok((await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: 42 })).status === 400, 'junk → 400');
    // Audit F1: the knowledge folder (itself, a domain, a folder holding it), home and a
    // harness's own settings folder are refused with words in both layouts; nothing recorded.
    mkdirSync(path.join(HOME, '.claude', 'projects'), { recursive: true });
    mkdirSync(path.join(HOME, '.config', 'opencode'), { recursive: true });
    for (const [name, p, code] of [
      ['the knowledge folder', DOMAINS, 'repo_knowledge_folder'],
      ['a domain folder', path.join(DOMAINS, D), 'repo_knowledge_folder'],
      ['home', HOME, 'repo_is_home'],
      ['~/.claude', path.join(HOME, '.claude'), 'repo_harness_folder'],
      ['inside ~/.claude', path.join(HOME, '.claude', 'projects'), 'repo_harness_folder'],
      ['~/.config/opencode', path.join(HOME, '.config', 'opencode'), 'repo_harness_folder'],
    ]) {
      const f = await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: p });
      ok(f.status === 409 && f.body.reason === code && f.body.words?.simple && f.body.words?.pro?.includes(code) && getProjectRepo(D, 'ott') === null, `F1: ${name} → 409 ${code}, said in Simple and Pro, not recorded`, f.body);
    }
    // N1: a folder that merely HOLDS the knowledge folder (a repository whose domains/ it is) is accepted.
    const holder = path.join(TMP, 'holder');
    cpSync(DOMAINS, path.join(holder, 'domains'), { recursive: true });
    __setDomainsDirOverride(path.join(holder, 'domains'));
    const hd = await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: holder });
    const hin = await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: path.join(holder, 'domains') });
    __setDomainsDirOverride(DOMAINS);
    ok(hd.status === 200 && getProjectRepo(D, 'ott') === holder, 'N1: a folder holding the knowledge folder is recorded', hd.body);
    ok(hin.status === 409 && hin.body.reason === 'repo_knowledge_folder', 'N1: the knowledge folder itself is still refused', hin.body);
    // Audit F8: a Windows path is recorded and read back (drive and UNC); a value that
    // cannot be stored THROWS and never clears the record silently.
    for (const wp of ['C:\\Users\\me\\code\\ott', 'D:/work/ott', '\\\\server\\share\\ott']) {
      eq_(`F8: ${wp} is recorded and read back`, setProjectRepo(D, 'winp', wp), wp);
    }
    for (const bad of ['C:relative', '\\rooted-no-drive', 'relative/x', 'x\0y']) {
      let threw = false;
      try { setProjectRepo(D, 'winp', bad); } catch { threw = true; }
      ok(threw && getProjectRepo(D, 'winp') === '\\\\server\\share\\ott' && !isAbsoluteRepoPath(bad), `F8: ${JSON.stringify(bad)} throws and leaves the record as it was`);
    }
    setProjectRepo(D, 'winp', null);
    ok(getProjectRepo(D, 'winp') === null, 'F8: null clears');
    const r = await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: REPO });
    ok(r.status === 200 && getProjectRepo(D, 'ott') === path.resolve(REPO), 'an existing folder is stored for this machine', r.body);
    const cfg = JSON.parse(readFileSync(path.join(USER_DATA, '.curator-config.json'), 'utf8'));
    ok(cfg.projectRepos?.[`${D}/ott`] === path.resolve(REPO), '…in THIS install\'s .curator-config.json (user data, never under domains/)');
    ok(!existsSync(path.join(DOMAINS, D, 'state', 'ott', 'repo.json')) && !JSON.stringify(fingerprint(DOMAINS)).includes(REPO), 'nothing under the synced domains folder names the path');
    const p = await call('GET', `/api/setup/projects/${D}/ott`);
    const kinds = (p.body.toFix || []).map((f) => f.kind);
    ok(kinds.includes('marker-uncommitted'), 'untracked marker → "not committed" to fix', kinds);
    ok(kinds.includes('block-missing') && p.body.toFix.find((f) => f.kind === 'block-missing').file === 'AGENTS.md', 'AGENTS.md without the block → to fix, naming AGENTS.md', kinds);
    ok(p.body.repo?.display && p.body.repo.marker?.present === true, 'the repo and its marker are reported');
  }

  section('§4  POST /reveal');
  {
    ok((await call('POST', '/api/setup/reveal', { path: '/etc/passwd' })).status === 400, 'a path no check listed is refused');
    ok((await call('POST', '/api/setup/reveal', { path: 'relative' })).status === 400, 'a relative path is refused');
    const r = await call('POST', '/api/setup/reveal', { path: path.join(HOME, '.gemini', 'config', 'mcp_config.json') });
    ok(r.status === 200 && revealed.at(-1) === path.join(HOME, '.gemini', 'config', 'mcp_config.json'), 'a listed config file is revealed', r.body);
    const a = await call('POST', '/api/setup/reveal', { path: path.join(path.resolve(REPO), 'GEMINI.md') });
    ok(a.status === 200 && revealed.at(-1) === path.resolve(REPO), 'a listed instruction file that does not exist yet reveals its folder', a.body);
  }

  section('§5  GET /skills/<name>.zip');
  {
    ok((await call('GET', '/api/setup/skills/evil.zip')).status === 404, 'an unknown skill → 404');
    ok((await call('GET', '/api/setup/skills/..%2F..%2Fpackage.json')).status === 404, 'a traversal → 404');
    if (process.platform === 'darwin') {
      const z = await call('GET', '/api/setup/skills/my-curator.zip');
      ok(z.status === 200 && /zip/.test(z.type) && z.buf.slice(0, 2).toString() === 'PK', 'my-curator.zip is a zip', z.status);
    }
  }

  section('§6  the GETs wrote nothing outside the app\'s own config');
  {
    ok(fingerprint(HOME) === homeBefore, 'the fake home is byte-identical');
    ok(fingerprint(REPO) === repoBefore, 'the repository is byte-identical');
  }

  section('§7  a real save under another scope, end to end');
  {
    const r = await call('GET', `/api/setup/projects/${D}/ott`);
    const ag = r.body.tools.find((t) => t.id === 'antigravity');
    // v3.79.0 — AGENTS.md has no block, so the save is explained on the block line.
    const bm = r.body.toFix.find((f) => f.kind === 'block-missing' && f.tool === 'antigravity');
    ok(ag && ag.saved.wrongScope === true && !r.body.toFix.some((f) => f.kind === 'wrong-scope') && /That is why its .+ save went under “main”\.$/.test(bm?.detail || '') && bm.thisMachine === true,
      'Antigravity\'s save under "main" is explained on its block-missing line (one line, not two)', { saved: ag?.saved, bm });
    ok(bm && bm.fixes.map((x) => x.kind).join() === 'copy-block,reveal,copy-command' && bm.fixes[1].path === path.join(path.resolve(REPO), 'AGENTS.md'), '…Copy instructions · Reveal AGENTS.md · the git command', bm?.fixes);
    const rv = await call('POST', '/api/setup/reveal', { path: bm?.fixes?.[1]?.path });
    ok(rv.status === 200, '…and its Reveal path is on the reveal allow-list', rv.body);
    ok((r.body.computers || []).length === 1, 'one computer has saved', r.body.computers);
    // v3.77.0 (S5) — the Curator version is RECORDED by the save and read back.
    const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
    ok(r.body.computers[0].curator === version, 'the computer row names the Curator version its newest save was made with', r.body.computers[0]);
    const cur = readFileSync(path.join(DOMAINS, D, 'state', 'ott', 'main', r.body.computers[0].machine, 'current.md'), 'utf8');
    ok(new RegExp(`^_Machine: .* · Harness: Antigravity · Curator: ${version.replace(/\./g, '\\.')}_$`, 'm').test(cur),
      'the handoff\'s provenance line ends with `Curator: X.Y.Z` (additive, last)', cur.split('\n').find((l) => l.startsWith('_Machine')));
    // The EXISTING header reader (the v3.74.0 previous-handoff summary) must
    // still read Harness and Saved off a line that now ends in Curator: —
    // a second tool's save keeps the first as previous.md and parses it.
    await store.saveWorkingState(D, { project: 'ott', scope: 'main', harness: 'Claude Code', headline: 'cc on main', nowState: 'y', nextSteps: ['z'] });
    const again = await store.readWorkingState(D, { project: 'ott', scope: 'main' });
    ok(again.ok && again.previous && again.previous.harness === 'Antigravity' && typeof again.previous.writtenAt === 'string',
      'an existing reader still parses the provenance line (Harness and Saved intact beside Curator)', again.previous);
  }

  section('§9  one computer, two installs, three names (v3.78.0)');
  {
    // The maintainer's MacBook, 2026-09-28: the Mac app (acb035), a source
    // checkout (17d23c) and that checkout's pre-D10 alias (mac-17d23c).
    await store.createProject(D, 'fleet', { brief: '# Project brief — fleet\n\n## Standing brief\n\nx\n' });
    for (const [machine, harness, scope] of [['mac-17d23c', 'Antigravity', 'antigravity'], ['talis-macbook-pro-17d23c', 'Antigravity', 'antigravity'], ['talis-macbook-pro-acb035', 'Claude Code', 'claude-code']]) {
      // DISTINCT agent timestamps (v3.79.0): the store stamps a save with the
      // wall clock in ms, and two saves ~2 ms apart can in principle share a
      // millisecond. The primary name is "newest save", so the fixture makes
      // "newest" unambiguous rather than relying on the tie-break (which
      // test-setup-check §12 pins with an exact tie).
      const t0 = Date.now();
      while (Date.now() < t0 + 5) await new Promise((r) => setTimeout(r, 2));
      const s = await store.saveWorkingState(D, { project: 'fleet', scope, machine, harness, headline: machine, nowState: 'x', nextSteps: ['y'] });
      if (!s.ok) throw new Error(`fixture save ${machine}: ${s.reason}`);
    }
    const SUPPORT = path.join(HOME, 'Library', 'Application Support', 'The Curator');
    w(path.join(SUPPORT, '.curator-machine-id'), 'talis-macbook-pro-acb035\n');
    w(path.join(SUPPORT, '.curator-install-id'), 'acb035\n');
    // The checkout is found through the install Claude Desktop's my-curator entry launches.
    const SRC = path.join(TMP, 'src-checkout');
    w(path.join(SRC, 'package.json'), JSON.stringify({ name: 'the-curator' }));
    w(path.join(SRC, 'bin', 'curator.js'), '');
    w(path.join(SRC, '.curator-machine-id'), 'talis-macbook-pro-17d23c\n');
    w(path.join(SRC, '.curator-install-id'), '17d23c\n');
    w(path.join(HOME, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'),
      JSON.stringify({ mcpServers: { 'my-curator': { command: '/bin/sh', args: [path.join(SRC, 'mcp', 'server.js'), '--domains-path', DOMAINS] }, zzother: { env: { K: SECRET } } } }));
    const r = await call('GET', `/api/setup/projects/${D}/fleet`);
    ok(r.status === 200 && r.body.counts?.computers === 1 && r.body.counts.installs === 2 && r.body.counts.machineNames === 3,
      '1 computer, 2 installs, 3 names', r.body.counts);
    const here = (r.body.physical || []).find((p) => p.thisComputer);
    ok(here && here.installs.length === 2 && here.installs.every((i) => i.thisComputer), 'both installs are in this Mac\'s one physical group', r.body.physical);
    const src = r.body.computers.find((c) => c.key === 'install:17d23c');
    // Three separate checks (v3.79.0): one conjunction failed once and did not
    // say which part — each now names itself, with the evidence.
    ok(src && src.installKind === 'source', 'the checkout: kind source', { src, installs: r.body.machine?.installs });
    ok(src && src.primary === 'talis-macbook-pro-17d23c', 'the checkout: its newest-saved name is primary', { names: src?.names, saves: src?.saves });
    ok(src && src.aliases.join() === 'mac-17d23c', 'the checkout: the pre-D10 name is its alias', src?.aliases);
    ok(r.body.computers.find((c) => c.key === 'install:acb035')?.installKind === 'app', 'the Mac app install: kind app');
    ok(r.body.machine.installIds.includes('acb035') && r.body.machine.installIds.includes('17d23c'), 'the machine facts list both installation ids');
    ok(!JSON.stringify(r.body).includes(SECRET) && !JSON.stringify(r.body).includes('zzother'), 'no other server\'s name or secret');
  }

  section('§9b v4.12.0 C-1 · C-2 — the payload groups sibling installs by the computer files and carries their names');
  {
    // Another computer: a Mac app (aa11bb) and its source checkout (cc22dd);
    // only the app backs up, so only it has a computer file naming its sibling.
    for (const [machine, harness, scope] of [['studio-box-aa11bb', 'Antigravity', 'antigravity'], ['studio-box-cc22dd', 'OpenCode', 'opencode']]) {
      const s = await store.saveWorkingState(D, { project: 'fleet', scope, machine, harness, headline: machine, nowState: 'x', nextSteps: ['y'] });
      if (!s.ok) throw new Error(`fixture save ${machine}: ${s.reason}`);
    }
    const before = await call('GET', `/api/setup/projects/${D}/fleet`);
    ok(before.status === 200 && before.body.counts.computers === 3, 'control: with no computer file, the two remote installs are two computers', before.body.counts);
    w(path.join(DOMAINS, '.curator', 'computers', 'aa11bb.json'),
      JSON.stringify({ v: 1, name: 'Studio & Co', nameSource: 'user', platform: 'darwin', siblings: ['cc22dd'], updatedAt: '2026-12-04T09:00:00.000Z' }, null, 2) + '\n');
    const r = await call('GET', `/api/setup/projects/${D}/fleet`);
    const other = (r.body.physical || []).filter((g) => !g.thisComputer);
    ok(r.status === 200 && r.body.counts.computers === 2 && other.length === 1 && other[0].installs.length === 2,
      'C-2: with the file, the two remote installs are ONE computer (2 computers in all)', [r.body.counts, other.map((g) => g.installs.map((i) => i.key))]);
    ok(other[0] && other[0].name === 'Studio & Co' && other[0].named === true && other[0].key === 'install:aa11bb'
      && other[0].installs.every((i) => i.computerName === 'Studio & Co'),
      'C-1: the payload carries the computer\'s resolved name (as data; the views escape it) on the group and its rows', other[0]);
    const here = (r.body.physical || []).find((g) => g.thisComputer);
    ok(here && here.name === 'Mac mini' && here.named === true, 'C-1: this computer is named by its own resolved name (the default from a fake OS name)', here && [here.name, here.named]);
    // The kept reading (/last) is the payload minus file text: it carries the names too.
    let last = null;
    for (let i = 0; i < 50; i++) {
      last = await call('GET', `/api/setup/projects/${D}/fleet/last`);
      const g = last.body && last.body.reading && (last.body.reading.physical || []).find((x) => !x.thisComputer);
      if (g && g.name === 'Studio & Co') break;
      await new Promise((res) => setTimeout(res, 20));
    }
    const lg = last && last.body && last.body.reading && (last.body.reading.physical || []).find((x) => !x.thisComputer);
    ok(lg && lg.name === 'Studio & Co' && lg.installs.length === 2, 'C-1: the kept reading (/last) carries the resolved names and the grouping', last && last.body);
    rmSync(path.join(DOMAINS, '.curator'), { recursive: true, force: true });
  }

  section('§10 repository candidates, ~/.claude.json keys filtered (v3.78.0)');
  {
    const GOOD = path.join(HOME, 'code', 'fleet');
    const HOOKED = path.join(HOME, 'code', 'fleet-hooked');
    const PRIVATE = path.join(HOME, 'code', 'zz-private-client-work');
    w(path.join(GOOD, '.curator-project'), `${D}/fleet\n`);
    w(path.join(HOOKED, '.curator-project'), `${D}/fleet\n`);
    w(path.join(PRIVATE, '.curator-project'), `${D}/ott\n`);
    w(path.join(HOME, '.claude.json'), JSON.stringify({
      mcpServers: { zzother: { env: { K: SECRET } } },
      projects: { [PRIVATE]: { history: [SECRET], mcpServers: { zzother: {} } }, [GOOD]: { history: [SECRET] }, '/etc': {} },
    }));
    writeFileSync(path.join(USER_DATA, '.hook-activity.jsonl'), `${JSON.stringify({ ts: new Date().toISOString(), harness: 'antigravity', event: 'session-start', project: `${D}/fleet`, decision: 'inject', repo: HOOKED })}\n`);
    const r = await call('GET', `/api/setup/projects/${D}/fleet`);
    const c = r.body.repoCandidates || [];
    ok(c[0]?.path === GOOD && c[0].why === 'claude-code' && c[0].display === '~/code/fleet', 'a ~/.claude.json project folder whose marker names this project is offered', c);
    ok(c.some((x) => x.path === HOOKED && x.why === 'hook-log'), 'the hook log\'s session-start repository is offered', c);
    const s = JSON.stringify(r.body);
    ok(!s.includes('zz-private-client-work') && !s.includes(SECRET) && !s.includes('history'), 'a folder whose marker names ANOTHER project, and every value under any key, never leave', s.slice(0, 200));
    ok(Array.isArray(r.body.repoSuggestions) && r.body.repoSuggestions[0]?.root === GOOD && r.body.repoSuggestions[0].rootDisplay === '~/code/fleet', 'the v3.77.0 repoSuggestions field carries the same data');
    await call('PUT', `/api/setup/projects/${D}/fleet/repo`, { path: GOOD });
    const set = await call('GET', `/api/setup/projects/${D}/fleet`);
    ok(Array.isArray(set.body.repoCandidates) && set.body.repoCandidates.length === 0, 'with a repository set, no candidates are computed');
    ok(set.body.sync?.scope === 'all-domains' || set.body.sync?.configured === false, 'the sync facts say their scope is every domain', set.body.sync);
  }

  section('§11 the tools menu and custom tools (v3.78.0)');
  {
    const r = await call('GET', `/api/setup/projects/${D}/fleet`);
    const add = r.body.addable || [];
    const dsh = add.find((a) => a.id === 'dsh');
    ok(dsh && dsh.group === 'known' && dsh.measured === true && /cordis\.patch\.yml/.test(dsh.detail), 'DeepSeek Harness is addable, measured, naming cordis.patch.yml', dsh);
    ok(add.at(-1)?.id === '__custom' && add.at(-1).group === 'other', 'the last entry is "Custom tool…"', add.at(-1));
    ok(!add.some((a) => a.id === 'aider'), 'a tool with no MCP client is not offered');
    for (const bad of ['', 'x'.repeat(41), 'bad/name', 'semi;colon']) {
      const b = await call('PUT', '/api/setup/tools', { custom: { name: bad } });
      if (b.status !== 400) ok(false, `a bad name is refused: ${JSON.stringify(bad)}`, b.body);
    }
    ok(true, 'empty, 41 characters, a slash and a semicolon are each refused (400)');
    const a1 = await call('PUT', '/api/setup/tools', { custom: { name: 'Fancy  Bot' } });
    ok(a1.status === 200 && a1.body.custom.join() === 'Fancy Bot', 'a custom name is normalised and stored', a1.body);
    const cfg = JSON.parse(readFileSync(path.join(USER_DATA, '.curator-config.json'), 'utf8'));
    ok(cfg.setupCustomTools?.join() === 'Fancy Bot' && !JSON.stringify(fingerprint(DOMAINS)).includes('Fancy'), '…in this install\'s .curator-config.json, never under domains/');
    const k = await call('PUT', '/api/setup/tools', { custom: { name: 'claude code' } });
    ok(k.status === 200 && k.body.added?.known === true && k.body.ids.includes('claude-code') && !k.body.custom.includes('claude code'), 'a name that IS a known tool joins the known list instead');
    const g = await call('GET', `/api/setup/projects/${D}/fleet`);
    const fancy = g.body.tools.find((t) => t.id === 'fancy bot');
    ok(fancy && fancy.custom && fancy.mcpSnippet?.format === 'json' && /"mcpServers"/.test(fancy.mcpSnippet.text) && /"my-curator"/.test(fancy.mcpSnippet.text), 'the custom row carries a generic mcpServers entry', fancy);
    ok(fancy.instructionFile === 'AGENTS.md' && (process.platform !== 'darwin' || fancy.skillZips?.length === 2), '…AGENTS.md and the two skill .zip links');
    ok(fancy.status === 'no-save' && typeof fancy.parts?.mcp?.state === 'string', '…status no-save until it saves under its own name');
    ok(!/"env"/.test(fancy.mcpSnippet.text), '…with no env on this (macOS / checkout) launch line, as before');
    // The Windows app's launch line carries ELECTRON_RUN_AS_NODE; the generic
    // entry and every known row's snippet must carry it too (without it the
    // app's exe opens a second copy of the app instead of the bridge).
    const MR = await import('../src/routes/mcp.js');
    MR.__setMcpLaunchOverride({ style: 'app-binary', execPath: 'C:\\P\\The Curator.exe', serverPath: 'C:\\P\\resources\\app\\mcp\\server.js', realpath: (x) => x });
    let gw;
    try { gw = await call('GET', `/api/setup/projects/${D}/fleet`); } finally { MR.__setMcpLaunchOverride(null); }
    const fancyW = gw.body.tools.find((t) => t.id === 'fancy bot');
    const genericW = fancyW && JSON.parse(fancyW.mcpSnippet.text).mcpServers['my-curator'];
    ok(genericW && genericW.command === 'C:\\P\\The Curator.exe' && genericW.env?.ELECTRON_RUN_AS_NODE === '1',
      'Windows app: the custom row\'s generic entry carries env ELECTRON_RUN_AS_NODE=1', genericW);
    const knownW = gw.body.tools.filter((t) => !t.custom && t.mcpSnippet);
    ok(knownW.length > 0 && knownW.every((t) => /ELECTRON_RUN_AS_NODE/.test(t.mcpSnippet.text)),
      '…and so does every known tool\'s snippet', knownW.map((t) => t.id));
    await call('PUT', '/api/setup/tools', { ids: ['claude-code', 'dsh', 'cursor'] });
    const d2 = await call('GET', `/api/setup/projects/${D}/fleet`);
    const dshRow = d2.body.tools.find((t) => t.id === 'dsh');
    ok(dshRow && dshRow.mcpSnippet?.format === 'yaml' && dshRow.mcpSnippet.text.startsWith('- insert:') && dshRow.measured === true, 'the dsh row carries the Cordis patch entry (yaml), measured', dshRow?.mcpSnippet);
    for (let i = 0; i < 11; i++) await call('PUT', '/api/setup/tools', { custom: { name: `tool ${i}` } });
    const over = await call('PUT', '/api/setup/tools', { custom: { name: 'one too many' } });
    ok(over.status === 409 && over.body.reason === 'too_many', 'a 13th custom tool is refused (max 12)', over.body);
    const rm = await call('PUT', '/api/setup/tools', { removeCustom: 'FANCY bot' });
    ok(rm.status === 200 && !rm.body.custom.includes('Fancy Bot') && rm.body.custom.length === 11, 'removeCustom removes by normalised name', rm.body);
  }

  section('§11b v3.80.0: the menu\'s short facts, and taking a KNOWN tool back off the list');
  {
    const r = await call('GET', `/api/setup/projects/${D}/fleet`);
    const add = r.body.addable || [];
    const codex = add.find((a) => a.id === 'codex');
    ok(codex && JSON.stringify(codex.reads) === '["AGENTS.md"]' && codex.configPaths[0] === '~/.codex/config.toml' && typeof codex.detail === 'string',
      'addable carries `reads` and `configPaths` (own user path first), and still `detail` for an older view', codex);
    const kilo = add.find((a) => a.id === 'kilo');
    ok(kilo && kilo.measured === true && kilo.configPaths[0] === '~/.config/kilo/kilo.json', 'Kilo (v3.84.1: documented paths) is measured and names its own user path first', kilo);
    ok(add.filter((a) => a.group === 'known' && a.measured === false).every((a) => a.configPaths.length === 0), 'a tool that is not measured claims no config path');
    ok(add.at(-1)?.id === '__custom' && JSON.stringify(add.at(-1).reads) === '["AGENTS.md"]', 'Custom tool…: the AGENTS.md convention');
    // Windsurf: added, never saved, not configured → removable; its config
    // file exists here → Reveal is allowed for it.
    w(path.join(HOME, '.codeium', 'windsurf', 'mcp_config.json'), '{"mcpServers":{}}');
    const before = (await call('GET', `/api/setup/projects/${D}/fleet`)).body.addedTools || [];
    await call('PUT', '/api/setup/tools', { ids: [...before, 'windsurf'] });
    const g = await call('GET', `/api/setup/projects/${D}/fleet`);
    const ws = g.body.tools.find((t) => t.id === 'windsurf');
    ok(ws && ws.userAdded === true && ws.removable?.ok === true && ws.mcpTarget?.display === '~/.codeium/windsurf/mcp_config.json', 'an added Windsurf row: userAdded, removable, its config file named', ws && { r: ws.removable, t: ws.mcpTarget });
    const rv = await call('POST', '/api/setup/reveal', { path: ws?.mcpTarget?.file });
    ok(rv.status === 200 && revealed.at(-1) === path.join(HOME, '.codeium', 'windsurf', 'mcp_config.json'), 'the guide\'s "Reveal mcp_config.json" is on the reveal allow-list', rv.body);
    const off = await call('PUT', '/api/setup/tools', { ids: (g.body.addedTools || []).filter((x) => x !== 'windsurf') });
    ok(off.status === 200 && !off.body.ids.includes('windsurf'), 'PUT {ids} without it takes a known tool off this computer\'s list', off.body);
    const g2 = await call('GET', `/api/setup/projects/${D}/fleet`);
    ok(!g2.body.tools.some((t) => t.id === 'windsurf') && g2.body.addable.some((a) => a.id === 'windsurf'), '…the row is gone, and "+ Add a tool" offers it again');
  }

  section('§12 an empty config file: a to-fix line whose reveal is allowed (v3.78.0)');
  {
    w(path.join(HOME, '.cursor', 'mcp.json'), '');
    const r = await call('GET', `/api/setup/projects/${D}/fleet`);
    const f = (r.body.toFix || []).find((x) => x.tool === 'cursor' && x.kind === 'bridge-file');
    ok(f && f.text === 'Cursor’s MCP settings file (~/.cursor/mcp.json) is empty, so Cursor can’t reach The Curator on this computer.' && f.fix.kind === 'reveal' && f.fix.path === path.join(HOME, '.cursor', 'mcp.json'), 'an empty ~/.cursor/mcp.json alone is a to-fix line naming it, with a reveal', f);
    const rv = await call('POST', '/api/setup/reveal', { path: f?.fix?.path });
    ok(rv.status === 200 && revealed.at(-1) === path.join(HOME, '.cursor', 'mcp.json'), '…and that path is on the reveal allow-list', rv.body);
    w(path.join(HOME, '.gemini', 'antigravity', 'mcp_config.json'), '');
    const r2 = await call('GET', `/api/setup/projects/${D}/fleet`);
    ok(!(r2.body.toFix || []).some((x) => x.tool === 'antigravity' && x.kind === 'bridge-file'), 'an empty Antigravity file beside its working config raises nothing');
  }

  section('§13 no repository set: a candidate checkout is this Mac\'s install (screen review, 2026-09-28)');
  {
    // Three machine ids, NO repo set, and the checkout reachable only as a
    // repository candidate (no MCP entry points at it). Before the fix its
    // saves read as a second computer.
    await store.createProject(D, 'solo2', { brief: '# Project brief — solo2\n\n## Standing brief\n\nx\n' });
    for (const [machine, harness, scope] of [['mac-5d5d5d', 'Antigravity', 'antigravity'], ['talis-macbook-pro-5d5d5d', 'Antigravity', 'antigravity'], ['talis-macbook-pro-acb035', 'Claude Code', 'claude-code']]) {
      const s = await store.saveWorkingState(D, { project: 'solo2', scope, machine, harness, headline: machine, nowState: 'x', nextSteps: ['y'] });
      if (!s.ok) throw new Error(`fixture save ${machine}: ${s.reason}`);
    }
    const CO = path.join(HOME, 'code', 'solo2-checkout');
    w(path.join(CO, '.curator-project'), `${D}/solo2\n`);
    w(path.join(CO, 'package.json'), JSON.stringify({ name: 'the-curator' }));
    w(path.join(CO, 'bin', 'curator.js'), '');
    w(path.join(CO, '.curator-machine-id'), 'talis-macbook-pro-5d5d5d\n');
    w(path.join(CO, '.curator-install-id'), '5d5d5d\n');
    const cj = JSON.parse(readFileSync(path.join(HOME, '.claude.json'), 'utf8'));
    cj.projects[CO] = {};
    w(path.join(HOME, '.claude.json'), JSON.stringify(cj));
    const r = await call('GET', `/api/setup/projects/${D}/solo2`);
    ok(r.body.repo === null && (r.body.repoCandidates || []).some((c) => c.path === CO), 'no repository set; the checkout is a candidate', r.body.repoCandidates);
    ok(r.body.counts?.computers === 1 && r.body.counts.installs === 2 && r.body.counts.machineNames === 3, '1 computer, 2 installs, 3 names — not 2 computers', r.body.counts);
    const src = r.body.computers.find((c) => c.key === 'install:5d5d5d');
    ok(src && src.thisComputer === true && src.installKind === 'source', 'the candidate checkout\'s install is this computer, kind source', src);
  }

  section('§14 GET …/file — the repository-file reader and its own allow-list (v3.79.0)');
  {
    // v4.17.1 (R4/A30): the current text in a file is the short section.
    const { SECTION_TEMPLATE: TEMPLATE } = await import('../src/public/next/shared/agent-instructions.js');
    const blk = TEMPLATE.split('{{DOMAIN_PROJECT}}').join(`${D}/ott`).split('{{PROJECT}}').join('ott');
    const file = (project, name) => call('GET', `/api/setup/projects/${D}/${project}/file?name=${encodeURIComponent(name)}`);
    await call('GET', `/api/setup/projects/${D}/ott`);   // the tool list, as the view has it
    const noRepo = await file('solo2', 'AGENTS.md');
    ok(noRepo.status === 409 && noRepo.body.reason === 'repo_not_set', 'a project with no folder set → refused (409 repo_not_set)', noRepo.body);
    for (const bad of ['../x', '/etc/passwd', path.join(HOME, '.claude.json'), '.claude.json', 'package.json', 'AGENTS.md/../.git/config', '.git/config', '', '.rules']) {
      const r = await file('ott', bad);
      ok(r.status === 400 && r.body.reason === 'not_allowed', `a name not on the list is refused: ${JSON.stringify(bad)}`, r.body);
    }
    // .rules IS an instruction file (Zed's) — refused because no LISTED tool reads it.
    w(path.join(REPO, '.rules'), SECRET);
    ok((await file('ott', '.rules')).status === 400, '…including one only an UNLISTED tool reads, even when the file exists');

    const agents = `# agents\n\nIntro.\n\n## Working state\n\n${blk}\n\n## Other\n\nOwner text.\n`;
    w(path.join(REPO, 'AGENTS.md'), agents);
    const a = await file('ott', 'AGENTS.md');
    const b = a.body.block || {};
    ok(a.status === 200 && a.body.ok && a.body.exists === true && a.body.text === agents && a.body.bytes === Buffer.byteLength(agents) && a.body.truncated === false,
      'a real AGENTS.md: 200, its text, its size, not truncated', { status: a.status, keys: Object.keys(a.body) });
    ok(b.state === 'current' && b.pill === 'ok' && a.body.text.slice(b.start, b.end).startsWith('## Working state') && a.body.text.slice(b.start, b.end).includes("This repository's working state lives in The Curator") && !a.body.text.slice(b.start, b.end).includes('## Other'),
      '…block offsets frame exactly the Curator block, state current', b);
    ok(a.body.travels === 'project-git' && typeof a.body.mtime === 'string' && Number.isFinite(a.body.mtimeMs), '…travels project-git, mtime', { travels: a.body.travels, mtime: a.body.mtime });
    ok(a.body.cap && a.body.cap.bytes === 24000 && a.body.cap.tool === 'Antigravity' && a.body.cap.at === null, '…cap: Antigravity reads 24,000 bytes (the smallest cap of a LISTED tool; Codex is not listed); the whole file fits', a.body.cap);
    ok(a.body.git && a.body.git.committed === false && a.body.git.gitRepo === true, '…git: modified since the last commit → not committed', a.body.git);

    // Setup release (S2): a block that equals a KNOWN earlier composition is "update ready":
    // an OPTIONAL pill, never the fix pill (a known older block is not a need).
    {
      const AIm = await import('../src/public/next/shared/agent-instructions.js');
      const known = AIm.KNOWN_BLOCKS[0];
      const oldText = AIm.renderTemplate(`${AIm.HEADING}\n\n${AIm.composeKnownBlock(known)}`, { domain: D, project: 'ott', domainNeeded: false });
      w(path.join(REPO, 'AGENTS.md'), `# agents\n\n${oldText}\n\n## Other\n\nOwner text.\n`);
      const u = await file('ott', 'AGENTS.md');
      ok(u.body.block?.state === 'update-ready' && u.body.block.pill === 'optional' && u.body.block.updateReady === true,
        'a known earlier block reads update-ready with an OPTIONAL pill (never fix)', u.body.block);
      w(path.join(REPO, 'AGENTS.md'), `# agents\n\n${oldText.replace('every ten tool calls', 'every eleven tool calls')}\n`);
      const e = await file('ott', 'AGENTS.md');
      ok(e.body.block && e.body.block.state !== 'update-ready' && e.body.block.pill !== 'optional', 'a block the person changed is NOT update-ready', e.body.block);
    }

    const big = `## Working state\n\n${blk}\n\n## Log\n\n${'é'.repeat(200 * 1024)}\n`;   // é is 2 bytes: ~400 KB
    w(path.join(REPO, 'AGENTS.md'), big);
    const t = await file('ott', 'AGENTS.md');
    ok(t.status === 200 && t.body.truncated === true && Buffer.byteLength(t.body.text) <= 256 * 1024 && t.body.bytes === Buffer.byteLength(big) && !t.body.text.endsWith('�'),
      'a 400 KB file: truncated at 256 KB of text, on a character boundary; bytes = the whole file', { truncated: t.body.truncated, len: Buffer.byteLength(t.body.text || '') });
    ok(t.body.block?.state === 'current' && t.body.block.start === 0 && Number.isInteger(t.body.cap?.at) && Buffer.byteLength(t.body.text.slice(0, t.body.cap.at)) <= 24000 && Buffer.byteLength(t.body.text.slice(0, t.body.cap.at + 1)) > 24000,
      '…the block at the top, and cap.at is the character where 24,000 bytes end', { block: t.body.block, at: t.body.cap?.at });

    const missing = await file('ott', 'GEMINI.md');
    ok(missing.status === 200 && missing.body.exists === false && missing.body.text === '' && missing.body.block === null, 'an allowed file that is not there: 200, exists false (the reader explains what goes there)', missing.body);

    // Symlinks: out of the folder, and to a file inside that is not an instruction file.
    const outside = path.join(TMP, 'outside-secret.md');
    w(outside, `${SECRET}\n`);
    symlinkSync(outside, path.join(REPO, 'GEMINI.md'));
    const s1 = await file('ott', 'GEMINI.md');
    ok(s1.status === 403 && s1.body.reason === 'outside_folder' && !JSON.stringify(s1.body).includes(SECRET), 'GEMINI.md → a file OUTSIDE the folder: refused, nothing of it returned', s1.body);
    rmSync(path.join(REPO, 'GEMINI.md'));
    w(path.join(REPO, 'notes-secret.txt'), SECRET);
    symlinkSync(path.join(REPO, 'notes-secret.txt'), path.join(REPO, 'GEMINI.md'));
    const s2 = await file('ott', 'GEMINI.md');
    ok(s2.status === 403 && s2.body.reason === 'not_allowed' && !JSON.stringify(s2.body).includes(SECRET), 'GEMINI.md → a non-instruction file INSIDE the folder: refused', s2.body);
    rmSync(path.join(REPO, 'GEMINI.md'));
    symlinkSync('AGENTS.md', path.join(REPO, 'GEMINI.md'));
    const s3 = await file('ott', 'GEMINI.md');
    ok(s3.status === 200 && s3.body.text === big.slice(0, s3.body.text.length) && s3.body.block?.state === 'current', 'GEMINI.md → AGENTS.md (a common setup): served', s3.status);
    rmSync(path.join(REPO, 'GEMINI.md'));
    // The repository folder itself reached through a symlink still works; a
    // name escaping it does not.
    const LINK = path.join(TMP, 'ott-link');
    symlinkSync(REPO, LINK);
    await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: LINK });
    ok((await file('ott', 'AGENTS.md')).status === 200, 'a folder set through a symlink: realpath\'d, still served');
    await call('PUT', `/api/setup/projects/${D}/ott/repo`, { path: REPO });

    const mk = await file('ott', '.curator-project');
    ok(mk.status === 200 && mk.body.text === `${D}/ott\n` && mk.body.marker?.namesThis === true && mk.body.marker.committed === false && mk.body.marker.pushed === null && mk.body.block === null && mk.body.travels === 'project-git',
      '.curator-project: its line, names this project, not committed, pushed unknown (no upstream)', mk.body);
    ok(!JSON.stringify([a.body, t.body, mk.body]).includes(SECRET), 'no planted secret in any reader response');
    rmSync(path.join(REPO, '.rules')); rmSync(path.join(REPO, 'notes-secret.txt'));
  }

  section('§8  the Mac app ships the skills (S5)');
  {
    const yml = readFileSync(new URL('../desktop/electron-builder.yml', import.meta.url), 'utf8');
    const filter = yml.slice(yml.indexOf('files:'), yml.indexOf('extraResources:'));
    ok(/^\s+- skills\/\*\*\/\*\s*$/m.test(filter), 'desktop/electron-builder.yml copies skills/** into the app, beside src/ and mcp/', filter.slice(0, 400));
  }
} finally {
  server.close();
  rmSync(TMP, { recursive: true, force: true });
}
console.log(`\n${failed ? '✗' : '✓'} test-setup-routes: ${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
