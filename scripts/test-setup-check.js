#!/usr/bin/env node
/**
 * test-setup-check.js — v3.77.0. The Setup check's derivation
 * (src/brain/setup-check.js): what it reads on a machine, what it concludes,
 * and what it must never return.
 *
 * Everything runs against a FIXTURE home and a fixture git repository under the
 * OS temp dir. The real ~/.claude.json, ~/.gemini and Claude Desktop's config
 * are never opened: `home` is a parameter of every collector, and §0 asserts
 * the fixture paths are the only ones in the results.
 *
 * What it exists to stop:
 *   §1 a JSONC reader that eats a `//` inside a string, or refuses a trailing comma.
 *   §2 the two false negatives measured on the maintainer's Mac, 2026-09-26:
 *      Claude Code's entry under `projects["<repo>"]` in ~/.claude.json, and
 *      Claude Code configured ONLY through Claude Desktop's config; and
 *      opencode's `opencode.jsonc`.
 *   §3 Antigravity configured in some of its files and not others read as fine.
 *   §4 skills: a stale copy read as current; Claude's account-held skills read
 *      as "missing" instead of "can't check here".
 *   §5 hooks: a hook file the tool does not load (Antigravity's user file,
 *      observed 2026-09-26) read as wired.
 *   §6 PRIVACY: another server's name or `env` value in any result.
 *   §7 the instruction block: current / outdated / wrong project / absent / cap.
 *   §8 the marker, through real git: untracked, committed.
 *   §9 the project view: evidence overriding an absent config entry, a save
 *      under another tool's scope flagged, a session-named scope NOT flagged,
 *      a handoff waiting on GitHub named by machine.
 *  §10 a READ that writes: every fixture file's bytes and mtime are compared.
 *
 * v3.78.0:
 *  §11 an empty / invalid / unopenable config file turning a WORKING tool red
 *      (measured 2026-09-28), or read as absent (EACCES); alone, it is a
 *      to-fix line naming the file with a reveal.
 *  §12 one Mac with a Mac app, a source checkout and a hostname alias shown as
 *      three computers — it is one computer, two installs, three names.
 *  §13 a repository candidate offered whose marker names another project, or
 *      that is outside home or not here.
 *  §14 DeepSeek Harness read from `cordis.yml` (rewritten on every launch) or
 *      a commented line counted; other entries leaking from the line-scan.
 *
 * v3.80.0:
 *  §17 Remove offered on a row it would not take away (a tool that SAVED, or
 *      one whose MCP settings here name us), a guide pointed at a config file
 *      that is not there as if it were, or a reveal path for a missing file.
 *  §15 a tool called ready without a save from here; a custom tool's
 *      assumed AGENTS.md raised as a to-fix line.
 *
 * v3.79.0:
 *  §16 the block-cap line firing on a long file whose block is at the top; a
 *      wrong-name save shown twice, or with a copy button when the
 *      instructions are already current; a to-fix button with no label; the
 *      marker commands not pushing; sync-incoming not naming the computer;
 *      travels and per-computer saves missing.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500)}` : ''}`); }
};
const section = (t) => console.log(`\n${t}`);

// v4.6.0 (P5-D12): every to-fix line ANY case below produces is collected,
// so the closing section can hold each one to its Simple twin.
const S_REAL = await import('../src/brain/setup-check.js');
const SEEN_TO_FIX = [];
const S = new Proxy(S_REAL, {
  get(t, k) {
    const v = t[k];
    if (k === 'collectProjectSetup' && typeof v === 'function') {
      return (...a) => { const r = v(...a); if (r && Array.isArray(r.toFix)) SEEN_TO_FIX.push(...r.toFix); return r; };
    }
    return v;
  },
});

// v3.88.1: the fixtures' server scripts (/x/mcp/server.js) are made up; a
// COMMAND is still probed on the real disk, as before. The launch-file rule
// itself is proved at the end of this suite (missingLaunchFiles).
S.__setLaunchExists((p) => /(^|[\\/])mcp[\\/]server\.js$/i.test(p) || existsSync(p));
// v3.87.0: the user-visible machine word follows the platform. This suite's
// wording assertions are the macOS strings, so pin darwin — they then hold on
// a Linux CI runner and on Windows too. The per-platform words are tested below.
S.__setSetupPlatform('darwin');
const { TEMPLATE, SECTION_TEMPLATE } = await import('../src/public/next/shared/agent-instructions.js');

// ── Fixture ────────────────────────────────────────────────────────────────
const ROOT = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-setup-')));
const HOME = path.join(ROOT, 'home');
const HOME2 = path.join(ROOT, 'home2');
const REPO = path.join(ROOT, 'ott');
const DOMAINS = path.join(ROOT, 'domains');
const SECRET = 'sk-FAKE-planted-9f8e7d6c5b4a';
const OTHER = 'zz-other-server-name';
for (const d of [HOME, HOME2, REPO, DOMAINS]) mkdirSync(d, { recursive: true });
const w = (f, text) => { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, text); };
const other = { [OTHER]: { command: '/usr/bin/other', env: { API_KEY: SECRET } } };
const ours = { command: '/bin/sh', args: ['/x/mcp/server.js', '--domains-path', DOMAINS] };

// Claude Code: top level has only OTHER; our entry is under projects[REPO].
w(path.join(HOME, '.claude.json'), JSON.stringify({ mcpServers: other, projects: { [REPO]: { mcpServers: { 'my-curator': ours, ...other } } } }));
// Antigravity: named in an observed file, present-but-not-named in the documented one (the one Setup writes).
w(path.join(HOME, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: other }));
w(path.join(HOME, '.gemini', 'antigravity', 'mcp_config.json'), JSON.stringify({ mcpServers: { 'my-curator': ours, ...other } }));
// Antigravity hooks: ONLY the user file (observed not loaded).
w(path.join(HOME, '.gemini', 'config', 'hooks.json'), JSON.stringify({ 'my-curator': { PreInvocation: [{ type: 'command', command: '/usr/local/bin/my-curator hook session-start --harness antigravity' }] }, zzz: { Stop: [{ command: `echo ${SECRET}` }] } }));
// opencode: JSONC with comments, a URL in a string, a trailing comma.
w(path.join(HOME, '.config', 'opencode', 'opencode.jsonc'), `{
  // my servers
  "$schema": "https://opencode.ai/config.json", /* block */
  "mcp": {
    "my-curator": { "type": "local", "command": ["/bin/sh", "/x/mcp/server.js", "--domains-path", "${DOMAINS}"], },
    "${OTHER}": { "type": "local", "command": ["x"], "environment": { "K": "${SECRET}" } },
  },
}
`);
// Skills: Antigravity plugin install — curator-continuity exact, my-curator stale.
const pluginSkills = path.join(HOME, '.gemini', 'config', 'plugins', 'the-curator', 'skills');
cpSync(path.join(REPO_ROOT, 'skills', 'curator-continuity'), path.join(pluginSkills, 'curator-continuity'), { recursive: true });
cpSync(path.join(REPO_ROOT, 'skills', 'my-curator'), path.join(pluginSkills, 'my-curator'), { recursive: true });
writeFileSync(path.join(pluginSkills, 'my-curator', 'SKILL.md'), `${readFileSync(path.join(pluginSkills, 'my-curator', 'SKILL.md'), 'utf8')}\nold line\n`);
// HOME2: Claude Code only via Claude Desktop's config (the maintainer's case).
w(path.join(HOME2, '.claude.json'), JSON.stringify({ mcpServers: {} }));
w(path.join(HOME2, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'), JSON.stringify({ mcpServers: { 'my-curator': ours, ...other } }));

// The repo: git, CLAUDE.md with the current block, AGENTS.md without one.
// v4.17.1 (R4/A30): the current text in a file is the short section.
const block = (dp, p) => SECTION_TEMPLATE.split('{{DOMAIN_PROJECT}}').join(dp).split('{{PROJECT}}').join(p);
const git = (...args) => execFileSync('git', args, { cwd: REPO, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).toString();
git('init', '-q');
w(path.join(REPO, 'CLAUDE.md'), `# ott\n\n## Working state\n\n${block('projects/ott', 'ott')}\n## More\n`);
w(path.join(REPO, 'AGENTS.md'), '# ott agents\n\nNo Curator block here.\n');
git('add', 'CLAUDE.md', 'AGENTS.md');
git('commit', '-q', '-m', 'init');
w(path.join(REPO, '.curator-project'), 'projects/ott\n');

// ── The census taken BEFORE any collector runs (§10) ──────────────────────
function census(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const f = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== '.git') walk(f); continue; }
      const st = statSync(f);
      out[f] = `${createHash('sha256').update(readFileSync(f)).digest('hex')}:${st.mtimeMs}`;
    }
  };
  walk(dir);
  return out;
}
const before = census(ROOT);

const skillsDir = path.join(REPO_ROOT, 'skills');
const machine = S.collectMachineSetup({ home: HOME, repo: REPO, skillsDir, domainsDir: DOMAINS });
const row = (rows, id) => rows.find((r) => r.id === id);

section('§0  the fixture is the only thing read');
{
  const all = JSON.stringify(machine);
  const files = [...all.matchAll(/"file":"([^"]+)"/g)].map((m) => m[1]);
  ok(files.length > 0 && files.every((f) => f.startsWith(ROOT)), 'every file in the result is under the fixture root', files.filter((f) => !f.startsWith(ROOT)));
}

section('§1  JSONC');
{
  const t = S.stripJsonComments('{"u":"https://a//b", /* c */ "x":[1,2,], // tail\n}');
  let j = null; try { j = JSON.parse(t); } catch { /* */ }
  ok(j && j.u === 'https://a//b' && j.x.length === 2, 'a // inside a string survives; comments and trailing commas go', t);
  const r = S.readJsonFile(path.join(HOME, '.config', 'opencode', 'opencode.jsonc'));
  ok(r.present && r.jsonc === true && r.json?.mcp?.['my-curator'], 'opencode.jsonc is read, flagged jsonc');
}

section('§2  the measured false negatives');
{
  const cc = row(machine, 'claude-code');
  ok(cc.bridge.state === 'ok', 'Claude Code: an entry under projects["<repo>"] in ~/.claude.json counts as configured', cc.bridge);
  const f = cc.files.find((x) => x.file.endsWith('.claude.json'));
  ok(f && f.named && f.at === 'project', '…and the file record says it was found at project scope', f);
  const m2 = S.collectMachineSetup({ home: HOME2, repo: REPO, skillsDir, domainsDir: DOMAINS });
  const cc2 = row(m2, 'claude-code');
  // v4.11.1 (owner, 2026-12-03): the Claude app and the Claude Code CLI are
  // TWO products. Retired pin: "Claude Code configured ONLY in Claude
  // Desktop's config reads as configured, via that file".
  ok(cc2.bridge.state === 'none' && cc2.bridge.via === 'readAlso' && cc2.bridge.appOnly === true && cc2.bridge.word === 'not connected in the terminal',
    'Claude Code named ONLY in the Claude app\'s file is NOT configured: "not connected in the terminal"', cc2.bridge);
  // v4.11: the behaviour is DOCUMENTED now (code.claude.com/docs/en/desktop):
  // the Code tab loads the chat's servers, the Terminal and VS Code do not.
  // RETIRED BY NAME: "with the dated observation carried verbatim (and a
  // short, dated note for the cell)" — the cell's note now says WHICH surface
  // is connected, and the observation keeps its first date.
  ok(/Documented/.test(cc2.bridge.observation || '') && /first observed on 2026-09-26/i.test(cc2.bridge.observation || '')
    && /Code tab/.test(cc2.bridge.note || '') && /Terminal, VS Code and JetBrains do not/.test(cc2.bridge.note || ''),
  // Retired pin: "…documented now: the note says the Code tab uses it and the Terminal and VS Code do not, and the observation keeps its first date" (surfacesOnly is gone).
  '…the note says the Claude app’s Chat and Code tab use that file and the Terminal, VS Code and JetBrains do not; the observation keeps its first date', cc2.bridge);
  // A readAlso entry whose launch file is gone is "to fix", not "configured".
  const HOME3 = path.join(ROOT, 'home3');
  w(path.join(HOME3, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'),
    JSON.stringify({ mcpServers: { 'my-curator': { command: path.join(ROOT, 'no-such-launcher'), args: [] } } }));
  const cc3 = row(S.collectMachineSetup({ home: HOME3, repo: REPO, skillsDir, domainsDir: DOMAINS }), 'claude-code');
  // RETIRED BY NAME (v4.11.2, audit A8): "a Claude Desktop entry pointing at
  // a missing launcher is to fix for Claude Code too". Claude Code is credited
  // AND blamed only from its own file: the broken entry is the Claude app's.
  ok(cc3.bridge.state === 'none' && cc3.bridge.alsoBroken === true && !/missing file/.test(cc3.bridge.word),
    'a Claude Desktop entry pointing at a missing launcher is NOT Claude Code\'s to fix: Claude Code is simply not set up (A8)', cc3.bridge);
  const cd3 = row(S.collectMachineSetup({ home: HOME3, repo: REPO, skillsDir, domainsDir: DOMAINS }), 'claude-desktop');
  ok(cd3.bridge.state === 'fix' && /missing file/.test(cd3.bridge.word), '…control: it IS the Claude app\'s to fix', cd3.bridge);
  // A1: an own file that parses only after a trailing comma is stripped is
  // not valid JSON to the Claude app — not configured, the bad file named.
  const HOME4 = path.join(ROOT, 'home4');
  w(path.join(HOME4, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'),
    '{"mcpServers":{"my-curator":{"command":"x","args":[]},},}');
  const cd4 = row(S.collectMachineSetup({ home: HOME4, repo: REPO, skillsDir, domainsDir: DOMAINS }), 'claude-desktop');
  ok(cd4.bridge.state === 'fix' && /not valid JSON/.test(cd4.bridge.word) && S.machineRowVerdicts(cd4, HOME4).namedOwn === false
    && /not valid JSON/.test((S.machineRowVerdicts(cd4, HOME4).ownFix || {}).word || ''),
  'A1: a trailing-comma file naming my-curator is NOT configured for the Claude app (strict JSON); ownFix names the file', [cd4.bridge, S.machineRowVerdicts(cd4, HOME4)]);
  const cc4 = row(S.collectMachineSetup({ home: HOME4, repo: REPO, skillsDir, domainsDir: DOMAINS }), 'claude-code');
  ok(cc4.bridge.state !== 'fix', 'A8: …and that broken Claude app file is never Claude Code\'s to fix', cc4.bridge);
  const noRepo = S.collectMachineSetup({ home: HOME, repo: '', skillsDir, domainsDir: DOMAINS });
  ok(row(noRepo, 'claude-code').bridge.state !== 'ok', 'control: without the repo path the projects[] entry is not found (nothing else configures it)', row(noRepo, 'claude-code').bridge);
  const oc = row(machine, 'opencode');
  ok(oc.bridge.state === 'ok', 'opencode: configured in opencode.jsonc (command as one array)', oc.bridge);
}

section('§3  Antigravity, three files');
{
  const ag = row(machine, 'antigravity');
  ok(ag.bridge.state === 'fix' && /not in 1 of 2 files/.test(ag.bridge.word), 'named in an observed file, absent from the documented one → to fix (Connect writes that one), counted', ag.bridge);
}

section('§3b  Antigravity: a workspace .agents/mcp_config.json (v3.84.1) is the workspace\'s own');
{
  const HC = path.join(ROOT, 'st-ws'); const RC = path.join(ROOT, 'st-ws-repo');
  w(path.join(HC, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { 'my-curator': ours } }));
  // The workspace file exists and names ONLY another server: that must not turn a working user setup red.
  w(path.join(RC, '.agents', 'mcp_config.json'), JSON.stringify({ mcpServers: other }));
  const c = row(S.collectMachineSetup({ home: HC, repo: RC, skillsDir, domainsDir: DOMAINS }), 'antigravity');
  ok(c.bridge.state === 'ok', 'a working user file plus a workspace file that names another server stays ok', c.bridge);
  ok(c.files.some((f) => f.file === path.join(RC, '.agents', 'mcp_config.json') && f.present && !f.named), '…while the workspace file IS read (present, not naming us)', c.files);
  // And the OLD rule still bites for two USER files.
  const d = row(S.collectMachineSetup({ home: HOME, repo: REPO, skillsDir, domainsDir: DOMAINS }), 'antigravity');
  ok(d.bridge.state === 'fix' && /not in 1 of 2 files/.test(d.bridge.word), '…and the documented file without the entry still counts', d.bridge);
}

section('§3c  Antigravity: the documented file decides, another file is a note (v4.22.0, C1 F1)');
{
  const DEAD = { command: '/nowhere/node', args: ['/nowhere/mcp/server.js', '--domains-path', DOMAINS] };
  const world = (name, main, extra) => {
    const H = path.join(ROOT, 'ag-' + name);
    w(path.join(H, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: main }));
    if (extra) w(path.join(H, '.gemini', 'antigravity', 'mcp_config.json'), JSON.stringify({ mcpServers: extra }));
    const r = row(S.collectMachineSetup({ home: H, repo: '', skillsDir, domainsDir: DOMAINS }), 'antigravity');
    const p = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs: [], machine: { ids: [] }, machineRows: [r], repo: null, template: TEMPLATE, addedTools: ['antigravity'] });
    return { b: r.bridge, own: S.machineRowVerdicts(r, H).ownFix, fix: p.toFix.filter((f) => f.tool === 'antigravity' && /bridge/.test(f.kind)), lines: p.tools.find((t) => t.id === 'antigravity').evidence.find((e) => e.heading === 'MCP bridge').lines.join('\n') };
  };
  const good = { 'my-curator': ours };
  const one = world('one', good, null);
  ok(one.b.state === 'ok' && !one.b.strays && !one.fix.length, 'only the documented file: connected, nothing said', one.b);
  const without = world('without', good, {});
  ok(without.b.state === 'ok' && !without.b.strays && !without.b.fileNotes && !without.fix.length && !/not in/.test(without.b.word) && without.b.count === '1 of 1 file', '★ another file without our entry is no fault and no note', without.b);
  const both = world('both', good, good);
  ok(both.b.state === 'ok' && !both.b.strays && both.b.count === '2 of 2 files', 'another file with a good entry: connected, nothing said', both.b);
  const dead = world('dead', good, { 'my-curator': DEAD });
  ok(dead.b.state === 'ok' && !dead.fix.length && dead.own === null, '★ another file with a dead entry: not a failure Connect could never clear', dead.b);
  ok(dead.b.strays.length === 1 && /antigravity\/mcp_config\.json/.test(dead.b.strays[0].text) && /starts a file that isn’t on this computer/.test(dead.b.strays[0].text) && /replace its “my-curator” entry with the current one, then restart Antigravity/.test(dead.b.strays[0].text) && dead.lines.includes(dead.b.strays[0].text), '★ …but said, with the file and what to do', [dead.b.strays, dead.lines]);
  const mainDead = world('main-dead', { 'my-curator': DEAD }, good);
  ok(mainDead.b.state === 'fix' && /missing file/.test(mainDead.b.word) && !!mainDead.own, '★ a dead entry in the DOCUMENTED file is still a failure, whatever the other file holds', mainDead.b);
  const only = world('only-dead', {}, { 'my-curator': DEAD });
  ok(only.b.state === 'fix', 'no entry in the documented file and a dead one elsewhere: still to fix', only.b);
}

section('§4  skills');
{
  const ag = row(machine, 'antigravity');
  // v4.17.0 (owner rule A9): by KNOWN VERSIONS, never "equal or not". A copy
  // that matches nothing this app shipped may be NEWER: it works, never a fix.
  ok(ag.skills.state === 'ok' && /2 of 2 working · newer than this app, or changed by you/.test(ag.skills.word) && (ag.skills.newer || []).join() === 'my-curator',
    'A9: a my-curator matching no known version reads as working, newer than this app or changed by you — never "outdated"', ag.skills);
  ok(ag.skills.installed.find((x) => x.skill === 'my-curator').status === 'unknown' && ag.skills.installed.find((x) => x.skill === 'curator-continuity').status === 'current',
    'A9: …each copy carries its status (unknown, current)', ag.skills.installed);
  // The same folder, listed as an EARLIER shipped version → an optional update, never a fix.
  const staleHashes = Object.fromEntries(readdirSync(path.join(pluginSkills, 'my-curator')).map((f) => [f, createHash('sha256').update(readFileSync(path.join(pluginSkills, 'my-curator', f))).digest('hex')]));
  const knownOld = { 'my-curator': [{ from: 'v1.0.0', to: 'v1.2.0', files: staleHashes }], 'curator-continuity': [] };
  const agOld = row(S.collectMachineSetup({ home: HOME, repo: REPO, skillsDir, domainsDir: DOMAINS, knownSkills: knownOld }), 'antigravity');
  ok(agOld.skills.state === 'optional' && agOld.skills.word === 'Update available · still works' && (agOld.skills.older || []).join() === 'my-curator',
    'A9: a copy equal to an EARLIER shipped version is "Update available · still works" (optional, never fix)', agOld.skills);
  ok(agOld.skills.installed.find((x) => x.skill === 'my-curator').status === 'older' && agOld.skills.installed.find((x) => x.skill === 'my-curator').knownFrom === 'v1.0.0',
    'A9: …the copy is "older", with the release it shipped in', agOld.skills.installed);
  ok(typeof agOld.skills.canUpdate === 'boolean', 'A9: …and the cell says whether the installer can write the folder (the door)', agOld.skills);
  const cc = row(machine, 'claude-code');
  ok(cc.skills.state === 'cant-check' && /Claude account/.test(cc.skills.note || ''), 'Claude Code with no local skills: can\'t check here (account-held), never "missing"', cc.skills);
  const noCopy = S.collectMachineSetup({ home: HOME, repo: REPO, skillsDir: path.join(ROOT, 'nope'), domainsDir: DOMAINS });
  ok(row(noCopy, 'antigravity').skills.state === 'cant-check', 'an app with no skills/ to compare with says so rather than calling copies stale');
}

section('§5  hooks');
{
  const ag = row(machine, 'antigravity');
  // Not "to fix": the observation (2026-09-26) shows the user-file hook RAN
  // and its injection was not seen used — not that the file is ignored.
  ok(ag.hooks.state === 'unmeasured' && /user file only · not seen working/.test(ag.hooks.word) && ag.hooks.suggestScope === 'project',
    'hooks only in ~/.gemini/config/hooks.json: "wired in the user file only · not seen working", suggesting project scope — never "to fix"', ag.hooks);
  ok(ag.hooks.files.some((f) => f.observation && /2026-09-26/.test(f.observation)), '…the file carries the dated observation, verbatim');
  w(path.join(REPO, '.agents', 'hooks.json'), JSON.stringify({ 'my-curator': { PreInvocation: [{ command: '/usr/local/bin/my-curator hook session-start --harness antigravity' }] } }));
  const m3 = S.collectMachineSetup({ home: HOME, repo: REPO, skillsDir, domainsDir: DOMAINS });
  ok(row(m3, 'antigravity').hooks.state === 'unmeasured' && row(m3, 'antigravity').hooks.word === 'wired · unmeasured', 'with <repo>/.agents/hooks.json: wired · unmeasured (no suggestion)', row(m3, 'antigravity').hooks);
  rmSync(path.join(REPO, '.agents'), { recursive: true, force: true });
}

section('§6  privacy');
{
  const all = JSON.stringify(machine) + JSON.stringify(S.collectMachineSetup({ home: HOME2, repo: REPO, skillsDir }));
  ok(!all.includes(SECRET), 'no planted env value anywhere in the result');
  ok(!all.includes(OTHER), 'no other server\'s name anywhere in the result');
  ok(!all.includes('/usr/bin/other'), 'no other server\'s command');
  // The INSPECTOR itself, not only the collector that picks fields from it:
  // doctor spreads an inspector's result into its --json report.
  const direct = S.harnessTargets({ home: HOME, project: REPO })
    .flatMap((t) => [...t.mcp, ...t.mcpAlso].map((m) => S.inspectMcpFile(m, { projectsKey: t.projectsKey, repo: REPO })));
  const hooksDirect = [S.inspectHookFile('antigravity', path.join(HOME, '.gemini', 'config', 'hooks.json'))];
  const d = JSON.stringify(direct) + JSON.stringify(hooksDirect);
  ok(direct.length > 5 && !d.includes(SECRET) && !d.includes(OTHER), 'inspectMcpFile / inspectHookFile results carry no planted value or other name', d.slice(0, 300));
}

section('§7  the instruction block');
{
  const opts = { domain: 'projects', project: 'ott', template: TEMPLATE };
  const cur = S.inspectInstructionFile(path.join(REPO, 'CLAUDE.md'), opts);
  ok(cur.hasBlock && cur.current && cur.atTop && !cur.wrongProject, 'CLAUDE.md: current, at the top, this project', cur);
  const none = S.inspectInstructionFile(path.join(REPO, 'AGENTS.md'), opts);
  ok(none.present && !none.hasBlock, 'AGENTS.md: present, no block');
  const old = path.join(ROOT, 'old.md');
  w(old, block('projects/ott', 'ott').replace('and call it again when the user says continue or resume. ', ''));
  ok(S.inspectInstructionFile(old, opts).hasBlock && !S.inspectInstructionFile(old, opts).current, 'a block one sentence off the current text is outdated');
  const wrong = path.join(ROOT, 'wrong.md');
  w(wrong, block('projects/curator', 'curator'));
  const wr = S.inspectInstructionFile(wrong, opts);
  ok(wr.wrongProject && wr.namesProject === 'projects/curator', 'a block for another project is named as such', wr);
  const deep = path.join(ROOT, 'deep.md');
  w(deep, `${'x'.repeat(30000)}\n${block('projects/ott', 'ott')}`);
  const dp = S.inspectInstructionFile(deep, { ...opts, cap: 24000 });
  ok(!dp.atTop && dp.overCap && dp.blockPastCap, 'a block 30 KB down a 24,000-byte-capped file: not at the top, past the cap', dp);
  // ── RE-WRAPPED IS CURRENT; DIFFERENT WORDS ARE NOT (v3.77.0 screen review) ──
  // The owner's paste or editor re-wraps the block. Every word identical,
  // the lines broken elsewhere: current. The orchestrator measured this on the
  // real ott-framework repo — exact substring false, whitespace-normalised true.
  const curBlock = block('projects/ott', 'ott');
  const reflow = (s, width) => {
    const words = s.split(/\s+/).filter(Boolean);
    const out = []; let line = '';
    for (const w of words) { if (line && (line + ' ' + w).length > width) { out.push(line); line = w; } else line = line ? line + ' ' + w : w; }
    if (line) out.push(line);
    return out.join('\n');
  };
  const wrapped = path.join(ROOT, 'wrapped.md');
  w(wrapped, `# ott\n\n## Working state\n\n${reflow(curBlock, 62)}\n\n  More text.\n`);
  const wr2 = S.inspectInstructionFile(wrapped, opts);
  ok(!readFileSync(wrapped, 'utf8').includes(curBlock.trimEnd()) && wr2.hasBlock && wr2.current && wr2.atTop,
    'the current block RE-WRAPPED at 62 columns (no exact substring) is current, at the top', wr2);
  const wrappedTab = path.join(ROOT, 'wrapped-tab.md');
  w(wrappedTab, reflow(curBlock, 100).replace(/ /g, (m, i) => (i % 7 === 0 ? '\t' : m)));
  ok(S.inspectInstructionFile(wrappedTab, opts).current, '…and with tabs and wider lines too');
  const oneWord = path.join(ROOT, 'one-word.md');
  w(oneWord, reflow(curBlock.replace('first action of every session', 'second action of every session'), 62));
  const ow = S.inspectInstructionFile(oneWord, opts);
  ok(ow.hasBlock && !ow.current, 'a re-wrapped block that differs in ONE word is not current', ow);
  // The REAL older texts, verbatim from the tags (projects/ott substituted).
  const V372 = [
    "This repository's working state lives in The Curator (project `projects/ott`, see",
    '`.curator-project`). At the START of every session call the my-curator MCP tool',
    '`get_working_state` with project "ott" and scope "latest" and read the standing',
    'brief before acting. SAVE with `save_working_state` under project "ott", scope',
    '"main", after every material decision and at least every ten tool calls, and ALWAYS',
    'before you stop; a save overwrites, so send the complete state each time.',
  ].join('\n');
  const V376 = [
    "This repository's working state lives in The Curator (project `projects/ott`, see",
    '`.curator-project`). At the START of every session call the my-curator MCP tool',
    '`get_project_context` with project "ott" and read the standing brief and latest',
    'handoff before acting. SAVE with `save_working_state` under project "ott" with the',
    '`scope` argument set to your tool\'s name — "claude-code" if you are Claude Code,',
    '"antigravity" if you are Antigravity, "opencode" if you are opencode, otherwise your',
    'tool\'s own name, lowercase and hyphenated. Pass `scope` explicitly every time, and never',
    'save under another tool\'s scope. Save after every material',
    'decision, at least every ten tool calls, and ALWAYS before you stop; a save overwrites,',
    'so send the complete state each time. Pass `harness` as that same name and `model` as',
    'your exact model id if you know it (omit it otherwise — never search files for it), and',
    'record the `seen` map as `foundations_read`.',
  ].join('\n');
  for (const [name, text] of [['v3.72/v3.74 (scope "main", get_working_state)', V372], ['v3.76.0 (no "continue" sentence)', V376]]) {
    const f = path.join(ROOT, `old-${name.slice(0, 5)}.md`);
    w(f, `## Working state\n\n${text}\n`);
    const r = S.inspectInstructionFile(f, opts);
    ok(r.hasBlock && !r.current && !r.wrongProject && r.namesProject === 'projects/ott', `the real ${name} block: present, this project, OUTDATED`, r);
    const f2 = path.join(ROOT, `old-${name.slice(0, 5)}-wrapped.md`);
    w(f2, reflow(text, 70));
    ok(S.inspectInstructionFile(f2, opts).hasBlock && !S.inspectInstructionFile(f2, opts).current, `…and still OUTDATED when re-wrapped`);
  }
  const crlf = path.join(ROOT, 'crlf.md');
  w(crlf, block('projects/ott', 'ott').replace(/\n/g, '\r\n'));
  ok(S.inspectInstructionFile(crlf, opts).current, 'CRLF line endings still read as current');
}

section('§8  the marker, through git');
{
  const m = await S.inspectMarker(REPO, { domain: 'projects', project: 'ott' });
  ok(m.present && m.namesThis && m.git.repo && m.git.tracked === false && m.git.uncommitted === true, 'untracked marker: present, names this project, NOT tracked', m);
  git('add', '.curator-project'); git('commit', '-q', '-m', 'marker');
  const m2 = await S.inspectMarker(REPO, { domain: 'projects', project: 'ott' });
  ok(m2.git.tracked === true && m2.git.uncommitted === false, 'after a commit: tracked, clean', m2.git);
  ok(m2.git.upstream === null && m2.git.unpushed === null, 'no upstream: "pushed" is not claimed either way', m2.git);
  const other2 = await S.inspectMarker(REPO, { domain: 'projects', project: 'curator' });
  ok(other2.present && !other2.namesThis, 'the same marker read for another project does not name it');
  const plain = await S.inspectMarker(ROOT, { domain: 'projects', project: 'ott' });
  ok(plain.present === false && plain.git.repo === false, 'a folder outside git: no marker, not a repository');
}

section('§9  the project view');
{
  const now = Date.now();
  const iso = (msAgo) => new Date(now - msAgo).toISOString();
  const pairs = [
    { scope: 'claude-code', machine: 'mac-a-111111', harness: 'Claude Code', writtenAt: iso(40 * 60e3) },
    { scope: 'main', machine: 'mac-b-222222', harness: 'Antigravity', writtenAt: iso(2 * 3600e3), curator: '3.76.0' },
    { scope: 'session-2026-09-26-ux', machine: 'mac-a-111111', harness: 'OpenCode', writtenAt: iso(3 * 3600e3) },
  ];
  // A machine view where Claude Code has NO config entry at all.
  const emptyHome = path.join(ROOT, 'emptyhome');
  mkdirSync(emptyHome, { recursive: true });
  const bare = S.collectMachineSetup({ home: emptyHome, repo: REPO, skillsDir, domainsDir: DOMAINS });
  const marker = await S.inspectMarker(REPO, { domain: 'projects', project: 'ott' });
  const r = S.collectProjectSetup({
    domain: 'projects', project: 'ott', pairs, machine: { ids: ['mac-a-111111'] },
    machineRows: bare, repo: { path: REPO, source: 'set' }, marker, template: TEMPLATE,
    sync: { incoming: ['projects/state/ott/antigravity/mac-b-222222/current.md', 'projects/wiki/x.md', 'other/state/ott/x/mac-c/current.md'] },
    // v4.17.1 (owner A32): the save is a usage-log call; the stamps say so.
    callStamps: { used: { 'claude-code': iso(40 * 60e3) }, started: {} }, now,
  });
  const cc = r.tools.find((t) => t.id === 'claude-code');
  // v4.21.0 gate fix (case b): with NO entry in either file, nothing says the Code tab made the save, so the rule
  // every harness has stands (W4's set-apart is case a only, below).
  ok(cc && cc.bridge.state === 'ok' && cc.bridge.word === 'working', 'Claude Code with no entry found (in neither file) but a save from THIS machine (a call 40 min ago) reads "working" — evidence first', cc?.bridge);
  // v4.21.0 (WP8 W4, case a): ONLY the Claude app has an entry (HOME2: my-curator in its file alone). The same
  // claude-code save and call are the Code tab's: the terminal row never reads "working" from them.
  {
    const appOnlyRows = S.collectMachineSetup({ home: HOME2, repo: REPO, skillsDir, domainsDir: DOMAINS });
    ok(row(appOnlyRows, 'claude-code').bridge.appOnly === true && row(appOnlyRows, 'claude-desktop').configured === true, 'fixture: in HOME2 only the Claude app names my-curator');
    const ra = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs, machine: { ids: ['mac-a-111111'] }, machineRows: appOnlyRows,
      repo: { path: REPO, source: 'set' }, marker, template: TEMPLATE, callStamps: { used: { 'claude-code': iso(40 * 60e3) }, started: {} }, now });
    const cca = ra.tools.find((t) => t.id === 'claude-code');
    ok(cca && cca.bridge.state !== 'ok' && cca.bridge.word !== 'working', '★ W4 (case a): only the Claude app has an entry: the terminal row does NOT read "working" from a claude-code save and call (the Code tab\'s)', cca?.bridge);
  }
  const ag = r.tools.find((t) => t.id === 'antigravity');
  ok(ag && ag.saved.state === 'fix' && ag.saved.wrongScope, 'Antigravity\'s newest save under "main" is flagged', ag?.saved);
  // v3.79.0: its block is MISSING, so the wrong save joins the block line
  // (which carries the fix) instead of a second line saying the same thing.
  ok(!r.toFix.some((f) => f.kind === 'wrong-scope' && f.tool === 'antigravity')
    && /That is why its (\d{1,2} [A-Z][a-z]{2}|last) save went under “main”\./.test(r.toFix.find((f) => f.kind === 'block-missing' && f.tool === 'antigravity')?.detail || ''),
    '…and the block line explains it (no separate wrong-name line)', r.toFix.filter((f) => f.tool === 'antigravity'));
  const oc = r.tools.find((t) => t.id === 'opencode');
  ok(oc && oc.saved.state === 'ok', 'a session-named scope (the standing brief\'s own rule) is NOT flagged', oc?.saved);
  ok(ag.block.state === 'fix' && ag.block.word === 'missing', 'Antigravity reads AGENTS.md/GEMINI.md: the block is missing for it', ag.block);
  ok(cc.block.state === 'ok', 'Claude Code reads CLAUDE.md: current', cc.block);
  ok(r.toFix.some((f) => f.kind === 'block-missing' && f.file === 'AGENTS.md'), 'the fix names AGENTS.md');
  const b = r.computers.find((c) => c.machine === 'mac-b-222222');
  ok(b && b.waiting === 1 && b.curator === '3.76.0', 'the other computer: one handoff waiting on GitHub, its Curator version from its newest save', b);
  ok(r.toFix.some((f) => f.kind === 'sync-incoming'), 'a waiting handoff is a to-fix line (sync before starting)');
  ok(r.computers[0].thisMachine === true, 'this computer is listed first');
  ok(!r.toFix.some((f) => f.kind.startsWith('marker')), 'a committed marker naming this project raises nothing');
  const noRepo = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs, machine: { ids: [] }, machineRows: bare, repo: null, template: TEMPLATE });
  ok(noRepo.tools.every((t) => t.block.state === 'not-checked' || t.block.state === 'none'), 'no repository set: every block cell is "not checked", nothing red', noRepo.tools.map((t) => t.block));
  const gone = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs, machine: { ids: [] }, machineRows: bare,
    repo: { path: path.join(ROOT, 'not-here'), source: 'set', exists: false }, template: TEMPLATE });
  ok(gone.toFix.some((f) => f.kind === 'repo-missing' && f.fix.kind === 'change-repo'), 'a folder set but not on this computer is a to-fix line (its checks did not run)');
  ok(S.incomingMachine('projects/state/foundations/x/y/z.md', 'projects', 'projects') === null, 'foundations are never read as a machine');
  ok(S.incomingMachine('projects/state/main/mac-a/current.md', 'projects', 'projects') === 'mac-a', 'the domain\'s own project: <scope>/<machine>');
}

section('§10b skills evidence names the project folder it did not look in (v4.2, audit bug 11)');
{
  // OpenCode's skills live in <repo>/.agents (and ~/.claude). With no project
  // folder set, the check only reaches ~/.claude, so "Looked in: ~/.claude"
  // alone contradicted its step's ".agents/skills/".
  const h = path.join(ROOT, 'skills-home');
  mkdirSync(h, { recursive: true });
  const noRepoRows = S.collectMachineSetup({ home: h, repo: '', skillsDir, domainsDir: DOMAINS });
  const withRepoRows = S.collectMachineSetup({ home: h, repo: REPO, skillsDir, domainsDir: DOMAINS });
  const skillLines = (rows, repo) => {
    const r = S.collectProjectSetup({ domain: 'projects', project: 'ott', home: h, pairs: [], addedTools: ['opencode'], machine: { ids: [] }, machineRows: rows, repo, template: TEMPLATE });
    const oc = r.tools.find((t) => t.id === 'opencode');
    return ((oc && oc.evidence) || []).find((e) => e.heading === 'Skills')?.lines || [];
  };
  const none = skillLines(noRepoRows, null);
  // fixup1: re-pointed to S0's verified OpenCode roots (LOCATIONS.md): ~/.agents, ~/.config/opencode,
  // ~/.claude at user level; .agents, .opencode, .claude in the project.
  ok(none.some((l) => /^Looked in: ~\/\.agents, ~\/\.config\/opencode, ~\/\.claude\./.test(l)) && none.some((l) => /^Not looked in yet: \.agents, \.opencode, \.claude in the project’s folder/.test(l)),
    'no folder set: OpenCode says it looked in ~/.claude AND that .agents in the project is not looked in yet', none);
  const set = skillLines(withRepoRows, { path: REPO, source: 'set' });
  ok(!set.some((l) => /Not looked in yet/.test(l)), 'folder set: nothing is left unlooked', set);
  const cc = noRepoRows.find((x) => x.id === 'claude-code');
  ok(cc && cc.skills.notLookedIn.length === 1, 'claude-code (~/.claude and .claude) names its project root too', cc && cc.skills);
  const cursor = noRepoRows.find((x) => x.id === 'cursor');
  ok(cursor && cursor.skills.notLookedIn.length === 0, 'CONTROL: a harness with no project root names none');
}

section('§11 config file states (v3.78.0): empty, invalid, unopenable');
{
  const agWorking = { mcpServers: { 'my-curator': ours, ...other } };
  // (a) The measured case, 2026-09-28: an EMPTY antigravity/mcp_config.json
  // beside a WORKING config/mcp_config.json. The tool stays ok; the empty
  // file is a note, never a to-fix.
  const HA = path.join(ROOT, 'st-a');
  w(path.join(HA, '.gemini', 'config', 'mcp_config.json'), JSON.stringify(agWorking));
  w(path.join(HA, '.gemini', 'antigravity', 'mcp_config.json'), '');
  const a = row(S.collectMachineSetup({ home: HA, repo: '', skillsDir, domainsDir: DOMAINS }), 'antigravity');
  const emptyRec = a.files.find((f) => f.file.endsWith(path.join('antigravity', 'mcp_config.json')));
  ok(emptyRec && emptyRec.status === 'empty' && emptyRec.display === '~/.gemini/antigravity/mcp_config.json', 'the empty file reads status "empty", with a ~ display path', emptyRec);
  ok(a.bridge.state === 'ok', 'an empty file BESIDE a working file: the tool stays ok', a.bridge);
  ok((a.bridge.fileNotes || []).some((n) => n.status === 'empty' && /is empty/.test(n.text) && /another file names my-curator/.test(n.text)), '…and the empty file is carried as a note', a.bridge.fileNotes);
  const pa = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs: [], machine: { ids: [] }, machineRows: [a], repo: null, template: TEMPLATE, addedTools: ['antigravity'] });
  ok(!pa.toFix.some((f) => f.tool === 'antigravity' && /bridge/.test(f.kind)), '…so the project view raises no bridge to-fix for it', pa.toFix);
  const agRow = pa.tools.find((t) => t.id === 'antigravity');
  ok(agRow.evidence.some((e) => e.heading === 'MCP bridge' && e.lines.some((l) => /antigravity\/mcp_config\.json: is empty/.test(l))), 'the reader\'s evidence names the empty file', agRow.evidence);

  // (b) The same empty file ALONE: to fix, naming the file, with a reveal.
  const HB = path.join(ROOT, 'st-b');
  w(path.join(HB, '.gemini', 'antigravity', 'mcp_config.json'), '  \n');
  const b = row(S.collectMachineSetup({ home: HB, repo: '', skillsDir, domainsDir: DOMAINS }), 'antigravity');
  ok(b.bridge.state === 'fix' && b.bridge.badFile?.status === 'empty', 'an empty (whitespace-only) file alone: to fix', b.bridge);
  const pb = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs: [], machine: { ids: [] }, machineRows: [b], repo: null, template: TEMPLATE, addedTools: ['antigravity'] });
  const fb = pb.toFix.find((f) => f.tool === 'antigravity' && f.kind === 'bridge-file');
  const emptyFile = path.join(HB, '.gemini', 'antigravity', 'mcp_config.json');
  ok(fb && fb.text === 'Antigravity’s MCP settings file (~/.gemini/antigravity/mcp_config.json) is empty, so Antigravity can’t reach The Curator on this computer.', 'the to-fix text names the file (v3.79.0 wording; A26 "this computer")', fb);
  ok(fb && /^Open Antigravity once \(it fills the file\), then Check again\./.test(fb.detail) && /reveal it and fix or delete it/.test(fb.detail), '…the detail says what to do', fb?.detail);
  ok(fb && fb.fix.kind === 'reveal' && fb.fix.path === emptyFile && fb.fix.label === 'Reveal mcp_config.json', '…and the fix reveals that exact file', fb?.fix);
  ok(fb && fb.fixes.map((x) => x.kind).join() === 'reveal,recheck,settings' && fb.fixes.every((x) => x.label), '…then Check again and Tools on this Mac, each labelled', fb?.fixes);
  ok(pb.tools.find((t) => t.id === 'antigravity').status === 'to-fix', 'the tool\'s one word is "to-fix"');

  // (c) invalid JSON alone: to fix; beside a working file: a note.
  const HC = path.join(ROOT, 'st-c');
  w(path.join(HC, '.gemini', 'antigravity', 'mcp_config.json'), '{ "mcpServers": ');
  const c = row(S.collectMachineSetup({ home: HC, repo: '', skillsDir, domainsDir: DOMAINS }), 'antigravity');
  ok(c.bridge.state === 'fix' && c.bridge.badFile?.status === 'invalid' && /not valid JSON/.test(c.bridge.word), 'invalid JSON alone: to fix, "not valid JSON"', c.bridge);
  w(path.join(HC, '.gemini', 'config', 'mcp_config.json'), JSON.stringify(agWorking));
  const c2 = row(S.collectMachineSetup({ home: HC, repo: '', skillsDir, domainsDir: DOMAINS }), 'antigravity');
  ok(c2.bridge.state === 'ok' && c2.bridge.fileNotes?.[0]?.status === 'invalid', 'invalid JSON beside a working file: ok, with a note', c2.bridge);

  // (d) EACCES: surfaced as "unopenable" — it used to read as absent.
  const HD = path.join(ROOT, 'st-d');
  const locked = path.join(HD, '.gemini', 'antigravity', 'mcp_config.json');
  w(locked, JSON.stringify(agWorking));
  chmodSync(locked, 0o000);
  let canRead = true;
  try { readFileSync(locked); } catch { canRead = false; }
  if (!canRead) {
    const r = S.readJsonFile(locked);
    ok(r.present === true && r.status === 'unopenable' && /EACCES|EPERM/.test(r.readError || ''), 'readJsonFile: an EACCES file is present and "unopenable", not absent', r);
    const d = row(S.collectMachineSetup({ home: HD, repo: '', skillsDir, domainsDir: DOMAINS }), 'antigravity');
    ok(d.bridge.state === 'fix' && d.bridge.badFile?.status === 'unopenable' && /could not be opened/.test(d.bridge.word), 'the only file that could carry the entry is unopenable: to fix', d.bridge);
    const pd = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs: [], machine: { ids: [] }, machineRows: [d], repo: null, template: TEMPLATE, addedTools: ['antigravity'] });
    const fd = pd.toFix.find((f) => f.kind === 'bridge-file');
    ok(fd && fd.fix.path === locked && /permission/i.test(fd.detail), '…a to-fix line with a reveal and a permissions hint', fd);
  } else {
    ok(true, 'running as a user who can read a 0000 file (root) — the EACCES arm cannot be staged here');
  }
  chmodSync(locked, 0o600);
  const all = JSON.stringify(S.collectMachineSetup({ home: HC, repo: '', skillsDir, domainsDir: DOMAINS }));
  ok(!all.includes(SECRET) && !all.includes(OTHER), 'privacy holds on every new state (no planted value, no other server name)');
}

section('§12 computers grouped by installation (v3.78.0)');
{
  // The maintainer's MacBook: a Mac app (3e8f1d), a source checkout (c04d6b),
  // and that checkout's pre-D10 hostname alias (mac-c04d6b). One computer,
  // two installs, three names. And one other computer.
  const now = Date.now();
  const iso = (m) => new Date(now - m * 60e3).toISOString();
  const pairs = [
    { scope: 'claude-code', machine: 'pat-macbook-pro-3e8f1d', harness: 'Claude Code', writtenAt: iso(10), curator: '3.78.0' },
    { scope: 'antigravity', machine: 'pat-macbook-pro-c04d6b', harness: 'Antigravity', writtenAt: iso(20) },
    { scope: 'antigravity', machine: 'mac-c04d6b', harness: 'Antigravity', writtenAt: iso(600) },
    { scope: 'antigravity', machine: 'pat-mac-mini-9e9e9e', harness: 'Antigravity', writtenAt: iso(30) },
  ];
  const machine = { ids: ['pat-macbook-pro-3e8f1d', 'pat-macbook-pro-c04d6b'], installIds: ['3e8f1d', 'c04d6b'], installs: [{ installId: '3e8f1d', kind: 'app' }, { installId: 'c04d6b', kind: 'source' }] };
  const r = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs, machine, machineRows: [], repo: null, template: TEMPLATE, sync: { configured: true } });
  ok(r.counts.computers === 2 && r.counts.installs === 3 && r.counts.machineNames === 4, '3 local names + 1 remote: 2 computers, 3 installs, 4 names', r.counts);
  const here = r.physical.find((p) => p.thisComputer);
  ok(here && here.installs.length === 2, 'this Mac is ONE physical group holding both installs', r.physical);
  const src = r.computers.find((c) => c.key === 'install:c04d6b');
  ok(src && src.names.length === 2 && src.primary === 'pat-macbook-pro-c04d6b' && src.aliases[0] === 'mac-c04d6b', 'the alias joins its install\'s row; the newest-saved name is primary', src);
  ok(src.thisComputer === true && src.installKind === 'source', '…this computer, a source install', src);
  const app = r.computers.find((c) => c.key === 'install:3e8f1d');
  ok(app && app.thisComputer && app.installKind === 'app' && app.curatorVersion === '3.78.0' && app.sync?.configured === true, 'the app install: this computer, kind app, its version, and the sync facts (this computer only)', app);
  const mini = r.computers.find((c) => c.key === 'install:9e9e9e');
  ok(mini && !mini.thisComputer && !mini.sync, 'the other computer carries no sync facts', mini);
  ok(r.tools.find((t) => t.id === 'antigravity').saved.thisMachine === true, 'Antigravity\'s newest save (the source install\'s) is this computer\'s');
  const r3 = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs: pairs.slice(2), machine, machineRows: [], repo: null, template: TEMPLATE });
  ok(r3.tools.find((t) => t.id === 'antigravity').saved.thisMachine === false, 'with only the alias and the mini, the newest is the mini\'s — not this computer (control)');
  // Only the exact ids (the v3.77.0 input): the alias still matches by install id.
  const r2 = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs: pairs.slice(0, 3), machine: { ids: ['pat-macbook-pro-c04d6b'] }, machineRows: [], repo: null, template: TEMPLATE });
  ok(r2.computers.find((c) => c.key === 'install:c04d6b')?.thisComputer === true && r2.computers.find((c) => c.key === 'install:3e8f1d')?.thisComputer === false,
    'given only one machine id, its alias matches by install id and the other install does not');
  // v3.79.0 — an EXACT tie (two saves stamped in the same millisecond): the
  // name that is this Mac's current machine id is primary, in either input
  // order; with no current id, lexical order — never the input order.
  {
    const at = '2026-09-28T12:00:00.000Z';
    const a = { scope: 'antigravity', machine: 'mac-c04d6b', harness: 'Antigravity', writtenAt: at };
    const b = { scope: 'antigravity', machine: 'pat-macbook-pro-c04d6b', harness: 'Antigravity', writtenAt: at };
    const opts = { domain: 'projects', project: 'ott', isHere: () => true, currentIds: ['pat-macbook-pro-c04d6b'] };
    const p1 = S.groupComputers([a, b], opts).rows[0];
    const p2 = S.groupComputers([b, a], opts).rows[0];
    ok(p1.primary === 'pat-macbook-pro-c04d6b' && p2.primary === 'pat-macbook-pro-c04d6b' && p1.aliases.join() === 'mac-c04d6b',
      'an exact same-millisecond tie: the current machine id is primary, whatever the input order', { p1: p1.names, p2: p2.names });
    const n1 = S.groupComputers([b, a], { ...opts, currentIds: [] }).rows[0];
    const n2 = S.groupComputers([a, b], { ...opts, currentIds: [] }).rows[0];
    ok(n1.primary === n2.primary && n1.primary === 'mac-c04d6b', '…with no current id known, lexical order — the same in either input order (control)', { n1: n1.names, n2: n2.names });
    const viaProject = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs: [a, b], machine: { ids: ['pat-macbook-pro-c04d6b'] }, machineRows: [], repo: null, template: TEMPLATE });
    ok(viaProject.computers[0].primary === 'pat-macbook-pro-c04d6b', '…and collectProjectSetup passes this Mac\'s machine ids through', viaProject.computers[0].names);
  }
  // A bare hostname (no install id) never matches by installation.
  const g = S.groupComputers([{ machine: 'mac', harness: 'x', writtenAt: iso(1) }, { machine: 'mac-pro', harness: 'x', writtenAt: iso(1) }], { domain: 'projects', project: 'ott', isHere: () => false });
  ok(g.rows.length === 2 && g.rows.every((x) => x.names.length === 1), 'names with no install id are one row each — never merged by hostname');
}

section('§13 repository candidates (v3.78.0)');
{
  const HOMEC = path.join(ROOT, 'cand-home');
  const good = path.join(HOMEC, 'code', 'ott');
  const otherProj = path.join(HOMEC, 'code', 'someone-else');
  const bare = path.join(HOMEC, 'code', 'ott-clone');
  const outside = path.join(ROOT, 'outside-home');
  w(path.join(good, '.curator-project'), 'projects/ott\n');
  w(path.join(otherProj, '.curator-project'), 'projects/zzz\n');
  w(path.join(bare, '.git', 'config'), '[core]\n\tbare = false\n[remote "origin"]\n\turl = git@github.com:acme/OTT.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n');
  w(path.join(outside, '.curator-project'), 'projects/ott\n');
  const sources = [
    { path: otherProj, why: 'claude-code' }, { path: good, why: 'claude-code' }, { path: bare, why: 'claude-code' },
    { path: outside, why: 'claude-code' }, { path: path.join(HOMEC, 'gone'), why: 'hook-log' }, { path: good, why: 'hook-log' },
  ];
  const c = S.findRepoCandidates({ home: HOMEC, domain: 'projects', project: 'ott', sources, githubRepos: ['acme/ott'] });
  ok(c.length === 2 && c[0].path === good && c[0].why === 'claude-code' && c[0].display === '~/code/ott', 'the folder whose marker names this project is offered, once, with its source', c);
  ok(c[1] && c[1].path === bare && c[1].why === 'git-remote' && /GitHub repository/.test(c[1].whyText), 'a marker-less folder whose origin is the mirrored repository is offered as git-remote', c[1]);
  const s = JSON.stringify(c);
  ok(!s.includes('someone-else') && !s.includes('outside-home') && !s.includes('gone'), 'a folder naming ANOTHER project, one outside home, and one that is not here never leave');
  ok(S.findRepoCandidates({ home: HOMEC, domain: 'projects', project: 'ott', sources, githubRepos: [] }).length === 1, 'no mirrored repository: no git-remote match (control)');
  ok(S.originRepoOf(bare) === 'acme/ott' && S.originRepoOf(good) === null, 'originRepoOf reads .git/config, no subprocess');
  const many = Array.from({ length: 8 }, (_, i) => path.join(HOMEC, 'many', String(i)));
  for (const d of many) w(path.join(d, '.curator-project'), 'projects/ott\n');
  ok(S.findRepoCandidates({ home: HOMEC, domain: 'projects', project: 'ott', sources: many.map((p) => ({ path: p, why: 'claude-code' })) }).length === S.REPO_CANDIDATE_MAX, `at most ${S.REPO_CANDIDATE_MAX}`);
}

section('§14 DeepSeek Harness: cordis.patch.yml, line-scanned (v3.78.0)');
{
  const HX = path.join(ROOT, 'dsh-home');
  const { mcpEntryFor } = await import('../src/brain/harness-adapters.js');
  const entry = mcpEntryFor('dsh', { command: '/opt/node', args: ['/x/mcp/server.js', '--domains-path', DOMAINS] });
  // A profile layer carrying our entry (as the app hands it out) beside another server with a secret.
  w(path.join(HX, '.dsh', 'profiles', 'tui', 'cordis.patch.yml'), `# mine\n${entry.text}- insert:\n    - id: ${OTHER}\n      name: '@deepseek-ai/dsh-mcp-client'\n      config:\n        serverName: ${OTHER}\n        env:\n          K: ${SECRET}\n`);
  w(path.join(HX, '.dsh', 'cordis.patch.yml'), '');
  const t = S.harnessTargets({ home: HX, project: '' }).find((x) => x.id === 'dsh');
  ok(t && t.mcp.some((m) => m.file === path.join(HX, '.dsh', 'cordis.patch.yml')) && t.mcp.some((m) => m.expanded && m.file.endsWith(path.join('profiles', 'tui', 'cordis.patch.yml'))),
    'the home-level layer and each profile\'s layer are read — never cordis.yml', t?.mcp);
  const d = row(S.collectMachineSetup({ home: HX, repo: '', skillsDir, domainsDir: DOMAINS }), 'dsh');
  ok(d.bridge.state === 'ok' && d.files.some((f) => f.named && f.lineScan), 'our entry, as handed out, is found by the line-scan → configured', d.bridge);
  ok((d.bridge.fileNotes || []).some((n) => n.status === 'empty'), 'the empty home-level layer is a note beside it');
  ok(!JSON.stringify(d).includes(SECRET) && !JSON.stringify(d).includes(OTHER), 'no other entry\'s name or env value leaves the line-scan');
  w(path.join(HX, '.dsh', 'profiles', 'tui', 'cordis.patch.yml'), '# serverName: my-curator\n- insert: []\n');
  ok(row(S.collectMachineSetup({ home: HX, repo: '', skillsDir, domainsDir: DOMAINS }), 'dsh').bridge.state !== 'ok', 'a commented-out line does not count (control)');
}

section('§15 per-tool status, parts and evidence; custom tools (v3.78.0)');
{
  const now = Date.now();
  const iso = (m) => new Date(now - m * 60e3).toISOString();
  const emptyHome = path.join(ROOT, 'emptyhome');
  const bare = S.collectMachineSetup({ home: emptyHome, repo: REPO, skillsDir, domainsDir: DOMAINS });
  const marker = await S.inspectMarker(REPO, { domain: 'projects', project: 'ott' });
  const pairs = [
    { scope: 'claude-code', machine: 'mac-a-111111', harness: 'Claude Code', writtenAt: iso(5) },
    { scope: 'zed', machine: 'mac-b-222222', harness: 'Zed', writtenAt: iso(9) },
    { scope: 'my-agent', machine: 'mac-a-111111', harness: 'My Agent', writtenAt: iso(7) },
  ];
  const r = S.collectProjectSetup({
    domain: 'projects', project: 'ott', pairs, machine: { ids: ['mac-a-111111'] }, machineRows: bare,
    repo: { path: REPO, source: 'set' }, marker, template: TEMPLATE, customTools: [{ id: 'fancy bot', label: 'Fancy Bot' }],
    callStamps: { used: { 'claude-code': iso(5) }, started: {} }, now,
  });
  const cc = r.tools.find((t) => t.id === 'claude-code');
  // v4.21.0 gate fix: no entry in either file (case b), so the save proves it as for every harness (case a: §9).
  ok(cc.status === 'ready', 'Claude Code: saved here under its own scope, bridge proven, block current → ready', cc);
  ok(['mcp', 'skills', 'block', 'hooks'].every((k) => cc.parts[k] && typeof cc.parts[k].state === 'string' && typeof cc.parts[k].word === 'string'), 'four parts, each {state, word}', cc.parts);
  ok(Array.isArray(cc.evidence) && ['Saved', 'MCP bridge', 'Skills', 'Instruction block', 'Hooks'].every((h) => cc.evidence.some((e) => e.heading === h && e.lines.length)), 'evidence: a heading per part, each with lines', cc.evidence.map((e) => e.heading));
  ok(cc.evidence.find((e) => e.heading === 'Instruction block').reveal === path.join(REPO, 'CLAUDE.md'), 'the block evidence reveals the instruction file');
  const zed = r.tools.find((t) => t.id === 'zed');
  ok(zed.status !== 'ready', 'a tool whose only save is from another computer is never ready', zed.status);
  const fancy = r.tools.find((t) => t.id === 'fancy bot');
  ok(fancy && fancy.custom === true && fancy.userAdded === true && fancy.label === 'Fancy Bot' && fancy.instructionFile === 'AGENTS.md', 'a custom tool gets a row: custom, AGENTS.md', fancy);
  ok(fancy.status === 'no-save' && !r.toFix.some((f) => f.tool === 'fancy bot'), 'a custom tool that never saved: "no-save", and nothing it cannot know is a to-fix line', r.toFix.filter((f) => f.tool === 'fancy bot'));
  ok(fancy.block.state === 'unmeasured' && /AGENTS\.md has no Curator block/.test(fancy.block.word), 'its block cell reads AGENTS.md, labelled as an assumption (unmeasured, not red)', fancy.block);
  const mine = r.tools.find((t) => t.id === 'my agent');
  ok(mine && mine.custom && mine.userAdded === false && mine.status === 'partly', 'an unknown tool seen only in a save: custom, saved under its own name here → partly (block not proven)', mine);
}

section('§16 to-fix lines, the block cap, travels and saves (v3.79.0)');
{
  const opts = { domain: 'projects', project: 'ott', template: TEMPLATE };
  const cur = block('projects/ott', 'ott');
  const labelled = [];   // every item this section produces, for (h)
  const run = (o) => { const r = S.collectProjectSetup({ domain: 'projects', project: 'ott', template: TEMPLATE, home: ROOT, ...o }); labelled.push(...r.toFix); return r; };

  // (a) block offsets and mtime
  {
    const f = path.join(ROOT, 'offsets.md');
    const text = `# ott\n\nIntro.\n\n## Working state\n\n${cur}\n## More\n\nOwner text.\n`;
    w(f, text);
    const r = S.inspectInstructionFile(f, opts);
    const slice = text.slice(r.blockStart, r.blockEnd);
    ok(r.current && slice.startsWith('## Working state') && slice.trimEnd().endsWith(cur.trimEnd().slice(-40)) && !slice.includes('## More'),
      'block offsets: from its "## Working state" heading to the end of the block, before the next heading', { start: r.blockStart, end: r.blockEnd, tail: slice.slice(-60) });
    ok(Number.isFinite(r.mtimeMs) && Math.abs(r.mtimeMs - statSync(f).mtimeMs) < 1, 'inspectInstructionFile returns the file\'s mtimeMs');
    const a = S.analyseInstructionText(text.replace(/\n/g, '\r\n'), opts);
    ok(a.current && a.blockStart === r.blockStart && a.blockEndBytes > r.blockEndBytes, 'CRLF: the same char offsets into the LF text; bytes counted on disk (larger)', { a: a.blockEndBytes, r: r.blockEndBytes });
    const noHead = S.analyseInstructionText(`Some text.\n\n${cur}\n# Next\n`, opts);
    ok(noHead.blockStart === 'Some text.\n\n'.length, 'with no heading above it, the block starts at its lead sentence', noHead.blockStart);
  }

  // (b) block-cap fires ONLY when the block does not fit in what the tool reads
  {
    const capRepo = path.join(ROOT, 'caprepo');
    mkdirSync(capRepo, { recursive: true });
    const filler = (n) => `${'x'.repeat(99)}\n`.repeat(Math.ceil(n / 100)).slice(0, n);
    const agRun = (agents) => {
      w(path.join(capRepo, 'AGENTS.md'), agents);
      const r = run({ pairs: [], machine: { ids: [] }, machineRows: [], repo: { path: capRepo, source: 'set' }, addedTools: ['antigravity'] });
      return { r, cap: r.toFix.find((f) => f.kind === 'block-cap'), ag: r.tools.find((t) => t.id === 'antigravity') };
    };
    const top = agRun(`## Working state\n\n${cur}\n\n## Notes\n\n${filler(30000)}`);
    ok(!top.cap && top.ag.block.state === 'ok', 'a 30 KB AGENTS.md with the block AT THE TOP: no cap line (v3.78.0 fired on overCap here)', top.r.toFix);
    const mid = agRun(`${filler(3000)}\n## Working state\n\n${cur}\n`);
    ok(!mid.cap && mid.ag.block.state === 'ok', 'a block 3 KB down (past "the top", well inside 24,000 bytes): no cap line', mid.r.toFix);
    const deep = agRun(`${filler(30000)}\n## Working state\n\n${cur}\n`);
    ok(deep.cap && deep.cap.text === 'Antigravity reads only the first 24,000 bytes of AGENTS.md, and the Curator instructions start after that.' && deep.cap.detail === 'Move them to the top, then commit and push.',
      'a block starting 30 KB down: "…start after that." / "Move them to the top…"', deep.cap);
    const straddle = agRun(`${filler(23500)}\n## Working state\n\n${cur}\n`);
    ok(straddle.cap && /run past that\.$/.test(straddle.cap.text), 'a block starting inside the cap and ending past it: "…run past that."', straddle.cap);
    ok(deep.cap.fixes.map((x) => x.kind).join() === 'reveal,copy-command', '…its buttons: Reveal AGENTS.md, the git command', deep.cap.fixes);
  }

  // (c) a wrong-name save when the instructions here are CURRENT
  const curRepo = path.join(ROOT, 'currepo');
  w(path.join(curRepo, 'AGENTS.md'), `## Working state\n\n${cur}\n`);
  const edited = Date.parse('2026-09-24T12:00:00Z');
  utimesSync(path.join(curRepo, 'AGENTS.md'), edited / 1000, edited / 1000);
  const agSave = (machine, at) => [{ scope: 'main', machine, harness: 'Antigravity', writtenAt: at }];
  {
    const r = run({ pairs: agSave('mac-b-222222', '2026-09-25T12:00:00Z'), machine: { ids: ['mac-a-111111'] }, machineRows: [], repo: { path: curRepo, source: 'set' } });
    const ws = r.toFix.find((f) => f.kind === 'wrong-scope');
    ok(ws && ws.text === 'Antigravity’s last save (25 Sep, on mac-b-222222) went under “main”, not its own name “antigravity”.', 'current block, another computer: the line names the date and the computer', ws);
    ok(ws && /^Your instructions here are already current, so this clears the next time Antigravity saves — after that computer runs git pull\.$/.test(ws.detail), '…"already current… clears the next time… git pull"', ws?.detail);
    ok(ws && ws.fixes.length === 0 && ws.fix === null && ws.at === '2026-09-25T12:00:00Z' && ws.machine === 'mac-b-222222' && ws.thisMachine === false, '…NO copy button; at / machine / thisMachine carried', ws);
    ok(!/scope/i.test(`${ws.text} ${ws.detail}`), '…and the words say "name", never "scope"');
    // Agents setup fix round (audit minor 4): Simple names the computer as the
    // app does (mac-b, not its folder id mac-b-222222) and never the agent's id.
    // Fix round 1 (G3): a raw hostname ("mac-b") is never a name either: a
    // computer with no computer file reads "Unnamed computer" (v4.19.0, F7).
    ok(ws && ws.simpleText === 'Antigravity’s last save (25 Sep, on an unnamed computer) went under “main”, not under its own name.' && !/mac-b|“antigravity”/.test(`${ws.simpleText} ${ws.simpleDetail}`),
      '…its Simple twin says the computer\'s name, not its folder id, and not the agent\'s internal id', ws && ws.simpleText);
    const unpushed = run({ pairs: agSave('mac-b-222222', '2026-09-25T12:00:00Z'), machine: { ids: ['mac-a-111111'] }, machineRows: [], repo: { path: curRepo, source: 'set' }, instructionGit: { 'AGENTS.md': { committed: false, pushed: null } } });
    const wu = unpushed.toFix.find((f) => f.kind === 'wrong-scope');
    ok(wu && /not yet committed and pushed/.test(wu.detail) && wu.fixes.length === 1 && /git push$/.test(wu.fixes[0].command), 'current here but NOT committed: say so, and offer the commit-and-push command (that computer cannot pull it yet)', wu);
    const here = run({ pairs: agSave('mac-a-111111', '2026-09-23T12:00:00Z'), machine: { ids: ['mac-a-111111'] }, machineRows: [], repo: { path: curRepo, source: 'set' } });
    const wh = here.toFix.find((f) => f.kind === 'wrong-scope');
    ok(wh && /on this computer\)/.test(wh.text) && wh.detail === 'Your instructions here are already current, so this clears the next time Antigravity saves.' && !wh.savedAfterInstructions, 'this computer, saved BEFORE the file last changed: "clears the next time"', wh);
    const after = run({ pairs: agSave('mac-a-111111', '2026-09-25T12:00:00Z'), machine: { ids: ['mac-a-111111'] }, machineRows: [], repo: { path: curRepo, source: 'set' } });
    const wa = after.toFix.find((f) => f.kind === 'wrong-scope');
    ok(wa && wa.savedAfterInstructions === true && /ask it to save under “antigravity”/.test(wa.detail) && /If that session started before the change/.test(wa.detail) && wa.fixes.length === 0,
      'this Mac, saved AFTER the file last changed: says so, hedged (a session reads the file when it starts), asks for its own name', wa);
  }

  // (c2) S3 (6.1 audit, 2026-12-01): NO folder set — the wrong-name line says
  // its OWN problem and carries its own fix alone. "The folder is not set" is
  // the project's one problem, said once by the page (never in this line).
  {
    const r = run({ pairs: agSave('mac-a-111111', '2026-09-25T12:00:00Z'), machine: { ids: ['mac-a-111111'] }, machineRows: [], repo: null });
    const ws = r.toFix.find((f) => f.kind === 'wrong-scope' && f.tool === 'antigravity');
    ok(ws && ws.fixes.map((x) => x.kind).join() === 'copy-block' && !/folder|Set the/i.test(ws.detail) && /paste them at the top of AGENTS\.md if they are not there\.$/.test(ws.detail),
      'no folder set: the wrong-name line carries Copy the instructions ALONE and says nothing of the folder', ws && [ws.detail, ws.fixes]);
  }

  // (d) an OUTDATED block: one line, the block's, which explains the save
  {
    const oldRepo = path.join(ROOT, 'oldrepo');
    // v4.17.1: an earlier text is a need in AGENTS.md only when it holds the sentence Antigravity refuses (v3.76.1 does).
    const AIx = await import('../src/public/next/shared/agent-instructions.js');
    w(path.join(oldRepo, 'AGENTS.md'), AIx.renderTemplate(AIx.composeKnownBlock(AIx.KNOWN_BLOCKS.find((e) => e.id === 'v3.76.1')), { domain: 'projects', project: 'ott' }) + '\n');
    const r = run({ pairs: agSave('mac-b-222222', '2026-09-25T12:00:00Z'), machine: { ids: ['mac-a-111111'] }, machineRows: [], repo: { path: oldRepo, source: 'set' } });
    const bo = r.toFix.find((f) => f.kind === 'block-outdated');
    ok(!r.toFix.some((f) => f.kind === 'wrong-scope'), 'outdated block + wrong save: no separate wrong-name line');
    ok(bo && bo.text === `AGENTS.md in ${S.tildeUnder(ROOT, oldRepo)} has an earlier version of The Curator’s instructions, and one sentence in it can stop Google Antigravity from reaching its models (it answers “models unavailable”, HTTP 429).`
      && /That is why its 25 Sep save went under “main”\.$/.test(bo.detail) && bo.at === '2026-09-25T12:00:00Z', '…the block line names the file and folder, and mentions the save', bo);
    ok(bo && bo.fixes.map((x) => x.kind + ':' + x.label).join(' | ') === `copy-block:Copy instructions | reveal:Reveal AGENTS.md | copy-command:Copy the git command that commits and pushes it`
      && bo.fixes[1].path === path.join(oldRepo, 'AGENTS.md') && bo.fixes[2].cwd === oldRepo && /^git add -- AGENTS\.md && git commit -m ".+" -- AGENTS\.md && git push$/.test(bo.fixes[2].command),
      '…buttons: Copy instructions · Reveal AGENTS.md · the git command (run in the folder)', bo?.fixes);
    const miss = path.join(ROOT, 'missrepo');
    mkdirSync(miss, { recursive: true });
    const m = run({ pairs: [], machine: { ids: [] }, machineRows: [], repo: { path: miss, source: 'set' }, addedTools: ['antigravity'] });
    const bm = m.toFix.find((f) => f.kind === 'block-missing');
    // Agents setup fix round (audit minor 6): the file is not there at all, and the line says so.
    ok(bm && bm.absent === true && bm.text === `AGENTS.md is not in ${S.tildeUnder(ROOT, miss)}, so Antigravity doesn’t know this project and may overwrite another agent harness’s handoff.`
      && /^There is no instruction file AGENTS\.md in .+ yet,/.test(bm.simpleText)
      && /Paste them at the very top \(create the file if it isn’t there\), then commit and push\.$/.test(bm.detail), 'block-missing, the file absent: the contract\'s two lines, saying it is not there', bm);
    writeFileSync(path.join(miss, 'AGENTS.md'), '# Agents\nnothing here\n');
    const m2 = run({ pairs: [], machine: { ids: [] }, machineRows: [], repo: { path: miss, source: 'set' }, addedTools: ['antigravity'] });
    const bm2 = m2.toFix.find((f) => f.kind === 'block-missing');
    ok(bm2 && !bm2.absent && bm2.text === `AGENTS.md in ${S.tildeUnder(ROOT, miss)} has no Curator instructions, so Antigravity doesn’t know this project and may overwrite another agent harness’s handoff.`,
      'CONTROL: a file that is there without the block says it has no Curator instructions', bm2);
  }

  // (e)(f) the marker, through real git
  {
    const gRepo = path.join(ROOT, 'grepo');
    mkdirSync(gRepo, { recursive: true });
    const g = (...args) => execFileSync('git', args, { cwd: gRepo, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).toString();
    g('init', '-q');
    w(path.join(gRepo, 'README.md'), '# g\n');
    g('add', 'README.md'); g('commit', '-q', '-m', 'i');
    const other = [{ scope: 'claude-code', machine: 'mac-b-222222', harness: 'Claude Code', writtenAt: '2026-09-25T12:00:00Z' }];
    let mk = await S.inspectMarker(gRepo, { domain: 'projects', project: 'ott' });
    const withOther = run({ pairs: other, machine: { ids: ['mac-a-111111'] }, machineRows: [], repo: { path: gRepo, source: 'set' }, marker: mk });
    const mm = withOther.toFix.find((f) => f.kind === 'marker-missing');
    ok(mm && mm.text === `${S.tildeUnder(ROOT, gRepo)} has no .curator-project, so agents and hooks can’t tell which project this folder is.` && /^If it exists on another computer, run git pull here\./.test(mm.detail)
      && mm.fixes[0].command === 'git pull' && mm.fixes[0].label === 'Copy git pull' && mm.fixes[0].cwd === gRepo, 'marker missing, another computer has saved: offer git pull first', mm);
    const alone = run({ pairs: [], machine: { ids: [] }, machineRows: [], repo: { path: gRepo, source: 'set' }, marker: mk });
    const ma = alone.toFix.find((f) => f.kind === 'marker-missing');
    ok(ma && ma.detail === 'Create it, then commit and push.' && /^printf '%s\\n' projects\/ott > \.curator-project && git add -- \.curator-project && git commit -m ".+" -- \.curator-project && git push$/.test(ma.fixes[0].command),
      'marker missing, no other computer: one command that creates, commits and pushes it', ma?.fixes?.[0]);
    // Fix round B (gate #2): the plain twin names no path, and the fix a view
    // leads with is a MESSAGE for the agent harness (never a command; D6).
    const PATHY = /(^|[\s(“"'])(~?\/|[A-Za-z]:\\)[^\s]*[\/\\]|[^\s]+\/\.[a-z]/;
    ok(ma && /^This folder isn’t marked as this project yet\./.test(ma.simpleText) && !PATHY.test(ma.simpleText) && ma.simpleText.includes(path.basename(gRepo)),
      'gate #2: the Simple twin says "This folder isn’t marked as this project yet." and names the folder by its last name, no path', ma && ma.simpleText);
    const mmsg = ma && ma.fixes.find((f) => f.kind === 'copy-message');
    ok(mmsg && mmsg.label === 'Copy a message for your agent harness' && /create a file named \.curator-project/.test(mmsg.message) && mmsg.message.includes('projects/ott')
      && /commit \.curator-project/.test(mmsg.message) && /push it/.test(mmsg.message) && !/printf|git add/.test(mmsg.message),
      'gate #2: …and it offers a message asking the agent harness to create the file, commit and push (no shell command in it)', mmsg);
    const mmm = mm && mm.fixes.find((f) => f.kind === 'copy-message');
    ok(mmm && /^Please mark this folder/.test(mmm.message) && /Pull the latest changes first/.test(mmm.message), 'gate #2: another computer saved: the message asks it to pull first', mmm && mmm.message);
    // Run the offered create command's FIRST half for real: it writes the marker this project reads.
    execFileSync('/bin/sh', ['-c', ma.fixes[0].command.split(' && ')[0]], { cwd: gRepo });
    mk = await S.inspectMarker(gRepo, { domain: 'projects', project: 'ott' });
    ok(mk.present && mk.namesThis, '…and that command writes a marker naming this project (run for real)', mk);
    const un = run({ pairs: [], machine: { ids: [] }, machineRows: [], repo: { path: gRepo, source: 'set' }, marker: mk });
    const mu = un.toFix.find((f) => f.kind === 'marker-uncommitted');
    ok(mu && mu.text === `${S.tildeUnder(ROOT, gRepo)}/.curator-project isn’t committed to the project’s git repository.` && mu.detail === 'Your other computers get it only after you commit and push it here, then pull there.'
      && / && git push$/.test(mu.fixes[0].command) && mu.fixes[0].label === 'Copy the git command that commits and pushes it', 'marker uncommitted: the command commits AND pushes', mu);
    w(path.join(gRepo, '.curator-project'), 'projects/zzz\n');
    mk = await S.inspectMarker(gRepo, { domain: 'projects', project: 'ott' });
    const wr = run({ pairs: [], machine: { ids: [] }, machineRows: [], repo: { path: gRepo, source: 'set' }, marker: mk });
    const mw = wr.toFix.find((f) => f.kind === 'marker-wrong');
    ok(mw && mw.text === `${S.tildeUnder(ROOT, gRepo)}/.curator-project says projects/zzz, so every agent here opens projects/zzz.` && mw.detail === 'Change it to projects/ott, then commit and push.', 'marker wrong: says what it names and what to change it to', mw);
    const gone = run({ pairs: [], machine: { ids: [] }, machineRows: [], repo: { path: path.join(ROOT, 'nope-repo'), source: 'set', exists: false } });
    ok(gone.toFix.find((f) => f.kind === 'repo-missing')?.text === `${S.tildeUnder(ROOT, path.join(ROOT, 'nope-repo'))} isn’t on this computer.` && !gone.toFix.some((f) => /^block-/.test(f.kind)),
      'a folder not on this computer: one line, and its files are not reported missing beside it', gone.toFix.map((f) => f.kind));
    // v4.17.0 (owner A26): ONE machine word on every platform — "this computer".
    for (const [plat, word] of [['win32', 'computer'], ['linux', 'computer'], ['darwin', 'computer']]) {
      S.__setSetupPlatform(plat);
      try {
        const g = run({ pairs: [], machine: { ids: [] }, machineRows: [], repo: { path: path.join(ROOT, 'nope-repo'), source: 'set', exists: false } });
        const t = g.toFix.find((f) => f.kind === 'repo-missing')?.text;
        ok(t === `${S.tildeUnder(ROOT, path.join(ROOT, 'nope-repo'))} isn’t on this ${word}.`, `${plat}: the folder line says "this ${word}"`, t);
        ok(S.FIX.settings().label === "Open Setup › Agents", `${plat}: the settings fix reads "Open Setup › Agents" (v3.88.0: Tools on this Mac merged into it)`, S.FIX.settings());
        ok(!/this (Mac|PC)\b/.test(JSON.stringify(g)), `${plat}: no "this Mac" / "this PC" anywhere in the result`, g);
      } finally { S.__setSetupPlatform('darwin'); }
    }
    ok(S.machineWord('win32') === 'computer' && S.machineWord('darwin') === 'computer' && S.machineWord('') === 'computer', 'A26: machineWord is "computer" on every platform');
  }

  // (g) sync-incoming names the computer; (i)(j) travels and saves
  {
    const pairs = [
      { scope: 'main', machine: 'mac-b-222222', harness: 'Antigravity', writtenAt: '2026-09-25T12:00:00Z', curator: '3.78.0' },
      { scope: 'antigravity', machine: 'mac-b-222222', harness: 'Antigravity', writtenAt: '2026-09-20T12:00:00Z' },
      { scope: 'claude-code', machine: 'mac-a-111111', harness: 'Claude Code', writtenAt: '2026-09-26T12:00:00Z' },
    ];
    const r = run({ pairs, machine: { ids: ['mac-a-111111'] }, machineRows: [], repo: { path: curRepo, source: 'set' }, marker: { present: true, namesThis: true, line: 'projects/ott', git: { repo: false } },
      sync: { configured: true, incoming: ['projects/state/ott/main/mac-b-222222/current.md'] } });
    const si = r.toFix.find((f) => f.kind === 'sync-incoming');
    ok(si && si.text === 'An unnamed computer saved a newer handoff; it’s waiting in your backup on GitHub.' && si.detail === 'Back up now before you start the agent.' && si.machine === 'mac-b-222222' && si.fix.kind === 'sync' && si.fix.label === 'Back up now',
      'sync-incoming names the computer by its NAME, never its folder id or a raw hostname (F7: "Unnamed computer" until its file names it), one line per computer', si);
    const cloudM = 'cloud-a1b2c3-web', rc = run({ pairs: [{ scope: 'claude', machine: cloudM, harness: 'Claude', writtenAt: '2026-09-27T12:00:00Z' }, pairs[2]], machine: { ids: ['mac-a-111111'] }, machineRows: [], repo: { path: curRepo, source: 'set' }, marker: { present: true, namesThis: true, line: 'projects/ott', git: { repo: false } },
      sync: { configured: true, incoming: ['projects/state/ott/claude/' + cloudM + '/current.md'] } }).toFix.find((f) => f.kind === 'sync-incoming');
    ok(rc && rc.text === 'Claude & ChatGPT saved a newer handoff; it’s waiting in your backup on GitHub.', 'a handoff from the cloud that waits in the backup is said too, and not as a computer', rc);
    const t = r.tools.find((x) => x.id === 'claude-code');
    ok(t.parts.mcp.travels === 'this-computer' && t.parts.skills.travels === 'this-computer' && t.parts.hooks.travels === 'this-computer' && t.parts.block.travels === 'project-git', 'tool parts: mcp/skills/hooks travel nowhere (this computer), the block by the project\'s git', t.parts);
    ok(t.block.files.length && t.block.files.every((f) => f.travels === 'project-git'), 'repository file rows (block.files) carry travels: project-git');
    ok(r.repo.travels === 'project-git' && r.repo.marker.travels === 'project-git', 'the repository and its marker: project-git');
    const b = r.computers.find((c) => c.primary === 'mac-b-222222');
    ok(b.travels === 'personal-sync' && b.saves.length === 1 && b.saves[0].tool === 'antigravity' && b.saves[0].scope === 'main' && b.saves[0].at === '2026-09-25T12:00:00Z'
      && b.saves[0].ownScope === false && b.saves[0].wrongScope === true && b.saves[0].curator === '3.78.0' && b.saves[0].label === 'Antigravity' && b.saves[0].travels === 'personal-sync',
      'computers: travels personal-sync; saves = each tool\'s NEWEST save, with the name it went under', b);
    const a = r.computers.find((c) => c.thisComputer);
    ok(a.saves.length === 1 && a.saves[0].ownScope === true, '…own name flagged ownScope', a.saves);
  }

  // (h) every fix button has a label, and `fix` is always `fixes[0]`
  {
    // Add the bridge and skills kinds to what this section produced.
    const HB = path.join(ROOT, 'st-b');
    // v4.17.0 (A9): the only skills to-fix is a MISSING skill — this home has curator-continuity only.
    cpSync(path.join(REPO_ROOT, 'skills', 'curator-continuity'), path.join(HB, '.gemini', 'config', 'plugins', 'the-curator', 'skills', 'curator-continuity'), { recursive: true });
    const b = row(S.collectMachineSetup({ home: HB, repo: '', skillsDir, domainsDir: DOMAINS }), 'antigravity');
    run({ pairs: [], machine: { ids: [] }, machineRows: [b], repo: null, addedTools: ['antigravity'] });
    run({ pairs: [], machine: { ids: [] }, machineRows: machine, repo: { path: REPO, source: 'set' }, addedTools: ['antigravity', 'claude-code'] });
    run({ pairs: [], machine: { ids: [] }, machineRows: machine, repo: null, addedTools: ['antigravity', 'claude-code'] });
    const kinds = new Set(labelled.map((f) => f.kind));
    const fixKinds = new Set(labelled.flatMap((f) => f.fixes.map((x) => x.kind)));
    ok(['wrong-scope', 'block-missing', 'block-outdated', 'block-cap', 'marker-missing', 'marker-uncommitted', 'marker-wrong', 'repo-missing', 'sync-incoming', 'bridge-file', 'bridge', 'skills'].every((k) => kinds.has(k)), 'this section produced every to-fix kind', [...kinds]);
    ok(['reveal', 'copy-block', 'copy-command', 'copy-marker', 'copy-snippet', 'download-skill', 'sync', 'change-repo', 'settings', 'recheck'].every((k) => fixKinds.has(k)), '…and every fix kind', [...fixKinds]);
    const unlabelled = labelled.flatMap((f) => f.fixes.filter((x) => typeof x.label !== 'string' || !x.label.trim()).map((x) => `${f.kind}/${x.kind}`));
    ok(unlabelled.length === 0, 'every fix button carries a label', unlabelled);
    ok(labelled.every((f) => f.fix === (f.fixes[0] || null)), '`fix` is always `fixes[0]` (or null)');
    ok(labelled.every((f) => typeof f.text === 'string' && f.text && typeof f.detail === 'string' && f.detail), 'every item has both lines: text and detail');
    ok(!labelled.some((f) => /\bscope\b/i.test(`${f.text} ${f.detail}`)), 'no to-fix line says "scope"', labelled.filter((f) => /\bscope\b/i.test(`${f.text} ${f.detail}`)).map((f) => f.text));
    const sk = labelled.find((f) => f.kind === 'skills' && f.tool === 'antigravity');
    ok(sk && sk.reason === 'missing' && sk.fixes.filter((x) => x.kind === 'download-skill').map((x) => x.skill).join() === 'my-curator' && /has the curator-continuity skill but not my-curator/.test(sk.text) && /\(in ~\/st-b\/\.gemini\/config\/plugins\/the-curator\/skills\)\.$/.test(sk.text),
      'skills: names the MISSING skill and its folder, and downloads ONLY that skill', sk);
    ok(!labelled.some((f) => f.kind === 'skills' && f.reason !== 'missing'), 'A9: no skills to-fix is ever anything but a missing skill (an older or newer copy is never a need)', labelled.filter((f) => f.kind === 'skills').map((f) => f.reason));
    const br = labelled.find((f) => f.kind === 'bridge' && f.tool === 'antigravity');
    ok(br && /~\/\.gemini\/antigravity\/mcp_config\.json/.test(br.text) && br.fixes.map((x) => x.kind).join() === 'copy-snippet,reveal', 'bridge "not in every file": names the file; Copy MCP entry · Reveal', br);
  }
  ok(S.shq("it's") === `'it'\\''s'` && S.shq('AGENTS.md') === 'AGENTS.md' && S.shq('a b') === "'a b'", 'shell quoting: safe words bare, the rest single-quoted');
}

section('§17 what a setup guide and a Remove need (v3.80.0)');
{
  // One fixture home: Windsurf's config exists but does not name us, Antigravity
  // names us (so it is CONFIGURED here), Codex has no file at all.
  const H = path.join(ROOT, 'guidehome');
  w(path.join(H, '.codeium', 'windsurf', 'mcp_config.json'), JSON.stringify({ mcpServers: other }));
  w(path.join(H, '.gemini', 'config', 'mcp_config.json'), JSON.stringify({ mcpServers: { 'my-curator': ours } }));
  const rows = S.collectMachineSetup({ home: H, repo: REPO, skillsDir, domainsDir: DOMAINS });
  const marker = await S.inspectMarker(REPO, { domain: 'projects', project: 'ott' });
  const iso = new Date(Date.now() - 60e3).toISOString();
  const r = S.collectProjectSetup({
    domain: 'projects', project: 'ott', home: H, machine: { ids: ['mac-a-111111'] }, machineRows: rows,
    pairs: [{ scope: 'claude-code', machine: 'mac-a-111111', harness: 'Claude Code', writtenAt: iso }],
    repo: { path: REPO, source: 'set' }, marker, template: TEMPLATE,
    addedTools: ['windsurf', 'codex', 'claude-code', 'antigravity'], customTools: [{ id: 'fancy bot', label: 'Fancy Bot' }],
  });
  const t = (id) => r.tools.find((x) => x.id === id);
  // removable: why each row is listed decides it.
  ok(t('windsurf').userAdded === true && t('windsurf').removable?.ok === true, 'a known tool the owner added, never saved, not configured here: removable', t('windsurf').removable);
  ok(t('claude-code').removable?.ok === false && t('claude-code').removable.why === 'saved', 'a tool that has SAVED stays (its saves are the record), even though it was also added', t('claude-code').removable);
  ok(t('antigravity').removable?.ok === false && t('antigravity').removable.why === 'configured', 'a tool whose MCP settings here name The Curator stays', t('antigravity').removable);
  ok(t('fancy bot').removable?.ok === true && t('fancy bot').userAdded === true, 'a custom tool the owner named: removable');
  const r2 = S.collectProjectSetup({ domain: 'projects', project: 'ott', home: H, machine: { ids: [] }, machineRows: rows, pairs: [], repo: null, template: TEMPLATE, addedTools: [] });
  ok(r2.tools.find((x) => x.id === 'antigravity')?.userAdded === false && r2.tools.find((x) => x.id === 'antigravity').removable.ok === false,
    'CONTROL: a configured tool nobody added is not "userAdded" and not removable');
  // reads: every row says which files it reads (a custom tool: the AGENTS.md convention).
  // v4.11: Devin Desktop (Windsurf) reads AGENTS.md (docs.devin.ai, 2026-12-02).
  ok(JSON.stringify(t('windsurf').reads) === '["AGENTS.md"]' && JSON.stringify(t('codex').reads) === '["AGENTS.md"]'
    && JSON.stringify(t('antigravity').reads) === '["AGENTS.md","GEMINI.md"]' && JSON.stringify(t('fancy bot').reads) === '["AGENTS.md"]', 'reads: the files each tool reads');
  // mcpTarget: the file that names us, else the first that exists, else the first; `file` only when it exists.
  const wsT = t('windsurf').mcpTarget;
  ok(wsT && wsT.display === '~/.codeium/windsurf/mcp_config.json' && wsT.file === path.join(H, '.codeium', 'windsurf', 'mcp_config.json') && wsT.exists === true && wsT.format === 'json',
    'Windsurf: its existing config file (the legacy one, the only one present), with the absolute path for Reveal', wsT);
  const cxT = t('codex').mcpTarget;
  ok(cxT && cxT.display === '~/.codex/config.toml' && !('file' in cxT) && cxT.exists === false && cxT.format === 'toml', 'Codex: no file yet — the display path only, never a path to reveal', cxT);
  ok(t('antigravity').mcpTarget?.display === '~/.gemini/config/mcp_config.json', 'Antigravity: the file that already names my-curator', t('antigravity').mcpTarget);
  ok(t('fancy bot').mcpTarget === null && t('fancy bot').skillsTarget === null, 'a custom tool: no target and no skills folder claimed');
  // v4.11: Devin Desktop's skills folder is documented now (~/.agents/skills,
  // ~/.config/devin/skills). RETIRED BY NAME: "…/ not known" — no MCP harness
  // in the table has an unknown skills folder any more.
  ok(t('antigravity').skillsTarget?.verified === true && t('antigravity').skillsTarget.path === '~/.gemini/config/skills/'
    && t('antigravity').skillsTarget.roots.some((r) => r.display === '.agents/skills') && t('antigravity').skillsTarget.roots.some((r) => r.display === '~/.gemini/skills') && t('claude-code').skillsTarget?.accountHeld === true
    && t('windsurf').skillsTarget?.verified === true && t('windsurf').skillsTarget.path === '~/.agents/skills'
    && t('windsurf').skillsTarget.roots.some((r) => r.display === '~/.config/devin/skills'),
  'skillsTarget: verified folder / account-held / Devin Desktop\'s documented folders', [t('antigravity').skillsTarget, t('claude-code').skillsTarget, t('windsurf').skillsTarget]);
  // instructionFixes: the file's own doors, where its block is not ok.
  const fx = t('codex').instructionFixes;
  ok(Array.isArray(fx) && fx.map((x) => x.kind).join() === 'copy-block,reveal,copy-command' && fx[1].path === path.join(REPO, 'AGENTS.md') && /git add -- AGENTS\.md/.test(fx[2].command),
    'a tool whose block is not current: copy, reveal and the commit-and-push command for its file', fx);
  // v4.11: Devin Desktop reads AGENTS.md now, so it gets the file's doors.
  ok(t('windsurf').instructionFixes.map((x) => x.kind).join() === 'copy-block,reveal,copy-command' && JSON.stringify(r2.tools.find((x) => x.id === 'antigravity').instructionFixes) === '[]',
    'Devin Desktop (it reads AGENTS.md) gets the file\'s doors; none with no repository set', t('windsurf').instructionFixes);
  ok(!JSON.stringify(r).includes(SECRET) && !JSON.stringify(r).includes(OTHER), 'privacy holds on the new fields (no other server\'s name or value)');
}

section('§10 a read writes nothing');
{
  const after = census(ROOT);
  // §5 created and removed .agents/, and §7/§9 created fixture files on purpose;
  // every file that existed BEFORE the collectors ran must be byte- and
  // mtime-identical, git's own directory excepted (the §8 commits).
  const changed = Object.keys(before).filter((f) => after[f] !== before[f] && !f.startsWith(path.join(REPO, '.curator-project')));
  ok(changed.length === 0, 'no pre-existing fixture file was modified by a collector', changed);
}

section('§12 an entry whose launch files are gone (v3.88.1, the owner\'s Windows PC)');
{
  const OLD_NODE = 'C:\\Program Files\\nodejs-uninstalled\\node.exe';
  const OLD_SRV = 'C:\\Users\\Tester\\the-curator-old\\mcp\\server.js';
  const none = () => false;
  const all = () => true;
  ok(JSON.stringify(S.missingLaunchFiles(OLD_NODE, [OLD_SRV, '--domains-path', 'C:\\d'], none)) === JSON.stringify([OLD_NODE, OLD_SRV]),
    'a Windows command AND its server.js argument are both judged (command first)');
  ok(S.missingLaunchFiles(OLD_NODE, [OLD_SRV], all).length === 0, '…and nothing is missing when both exist');
  ok(S.missingLaunchFiles('/opt/gone/node', ['/x/mcp/server.js'], (p) => p !== '/opt/gone/node').join() === '/opt/gone/node', 'a POSIX command is still judged');
  ok(S.missingLaunchFiles('node', ['relative/mcp/server.js'], none).length === 0, 'a bare command and a relative script are never judged (PATH / cwd decide)');
  ok(S.missingLaunchFiles(OLD_NODE, ['--domains-path', 'C:\\gone'], none).join() === OLD_NODE, 'the knowledge folder is not a launch file');
  ok(S.missingLaunchFiles(OLD_NODE, [], () => { throw new Error('EACCES'); }).join() === OLD_NODE, 'a probe that throws counts as missing');
  // Through the Setup check itself, on the real disk.
  S.__setLaunchExists(null);
  const H = path.join(ROOT, 'home-launch');
  mkdirSync(path.join(H, 'Library', 'Application Support', 'Claude'), { recursive: true });
  writeFileSync(path.join(H, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'),
    JSON.stringify({ mcpServers: { 'my-curator': { command: OLD_NODE, args: [OLD_SRV, '--domains-path', DOMAINS] } } }));
  const cdRow = S.collectMachineSetup({ home: H, repo: REPO, skillsDir: null, domainsDir: DOMAINS }).find((x) => x.id === 'claude-desktop');
  const f = cdRow && cdRow.files.find((x) => x.named);
  ok(f && f.commandMissing === true && f.missingFiles.join() === `${OLD_NODE},${OLD_SRV}`, 'Setup flags a Windows launch line whose files are gone', f);
  ok(cdRow && cdRow.bridge.state === S.STATES.FIX && cdRow.bridge.word === 'launch line points at a missing file', 'Setup\'s bridge cell says so', cdRow && cdRow.bridge);
}

section('§D12 every to-fix line has a Simple twin, in the Simple words (v4.6.0, P5-D12)');
{
  // The Simple words (D4): agent, the setup text, the instruction file, the
  // notes — never MCP, JSON, snippet, marker or a `state/` path.
  // A file's own NAME or path (mcp_config.json, ~/.cursor/mcp.json) is a fact
  // the person needs to find it, not jargon: it is taken out before the check.
  const FILE = /(?:~?\/)?[\w.\/-]*\.(?:jsonc?|toml|md)\b/gi;
  const BAN = /\bMCP\b|JSON|snippet|marker|state\//i;
  const BANNED = { test: (s) => BAN.test(String(s).replace(FILE, '')) };
  const kinds = new Set(SEEN_TO_FIX.map((f) => f.kind));
  ok(kinds.size >= 8, 'the cases above produce at least 8 kinds of to-fix line (' + [...kinds].join(', ') + ')');
  // Audit M4: the cases built on disk above never reach every branch of the
  // bridge to-fix (the "other" one fell back to its technical text and stayed
  // green with its twin deleted). Each branch is driven here directly.
  const bf = (o) => Object.assign({ named: true, via: 'own', present: true, status: 'ok', file: '/h/.cursor/mcp.json', display: '~/.cursor/mcp.json' }, o);
  for (const m of [
    { files: [bf({ commandMissing: true })], bridge: { word: 'launch line points at a missing file' } },
    { files: [bf({ otherFolder: true })], bridge: { word: 'reads another folder' } },
    { files: [bf({}), bf({ named: false, file: '/h/.cursor/b.json', display: '~/.cursor/b.json' })], bridge: { word: 'partial' } },
    { files: [], bridge: { word: 'outdated' } },
  ]) SEEN_TO_FIX.push(S.__bridgeItem('cursor', 'Cursor', m));
  ok(new Set(SEEN_TO_FIX.filter((f) => f.kind === 'bridge').map((f) => f.reason)).size >= 4, 'every branch of the bridge to-fix is among the lines checked');
  const noTwin = SEEN_TO_FIX.filter((f) => typeof f.simpleText !== 'string' || !f.simpleText || typeof f.simpleDetail !== 'string');
  ok(noTwin.length === 0, 'every to-fix line carries simpleText and simpleDetail', noTwin.map((f) => f.kind));
  const tech = SEEN_TO_FIX.filter((f) => BANNED.test(f.simpleText || '') || BANNED.test(f.simpleDetail || ''));
  ok(tech.length === 0, 'no Simple twin says MCP, JSON, snippet, marker or state/', tech.map((f) => f.kind + ': ' + f.simpleText + ' / ' + f.simpleDetail));
  const fixes = SEEN_TO_FIX.flatMap((f) => f.fixes || []);
  const noLabel = fixes.filter((x) => typeof x.simpleLabel !== 'string' || !x.simpleLabel || BANNED.test(x.simpleLabel));
  ok(fixes.length > 0 && noLabel.length === 0, 'every fix carries a simpleLabel in the Simple words (' + fixes.length + ' fixes)', noLabel.map((x) => x.kind + ': ' + x.simpleLabel));
  // The technical words stay for Pro and the steps reader (additive).
  ok(SEEN_TO_FIX.some((f) => /MCP|marker|\.curator-project/.test(f.text || '')), 'the technical text is unchanged beside it (Pro and the reader keep it)');
  ok(S.FIX.settings().label === 'Open Setup › Agents', 'the settings door says "Open Setup › Agents" (P5-D3)');
}

rmSync(ROOT, { recursive: true, force: true });
section('§O4 (v4.11.2) — where new skills are offered, which skill changed and which is current');
{
  // v4.17.0 (A9): "changed in this update" is an EARLIER shipped copy (status older).
  const st = (m) => (m === true ? 'current' : 'older');
  const mk = (a, b) => [{ skill: 'my-curator', dir: '/x/my-curator', match: a, status: st(a) }, { skill: 'curator-continuity', dir: '/x/curator-continuity', match: b, status: st(b) }];
  ok(S.skillsChangeLine([{ skill: 'my-curator', dir: '/x/my-curator', match: false, status: 'unknown' }]) === '', 'A9: a copy that matches nothing known is never "changed in this update" (it may be newer)');
  ok(S.skillsChangeLine(mk(false, true)) === 'my-curator changed in this update · curator-continuity is current', 'one differs, one identical: "my-curator changed in this update · curator-continuity is current"', S.skillsChangeLine(mk(false, true)));
  ok(S.skillsChangeLine(mk(true, false)) === 'curator-continuity changed in this update · my-curator is current', '…the other way round, by the comparison', S.skillsChangeLine(mk(true, false)));
  ok(S.skillsChangeLine(mk(false, false)) === 'my-curator and curator-continuity changed in this update', 'both differ: both named as changed, none as current', S.skillsChangeLine(mk(false, false)));
  ok(S.skillsChangeLine(mk(true, true)) === '', 'both identical: nothing to say (nothing is offered)');
  // Through the real check: a harness's two installed skills, one edited.
  const H5 = path.join(ROOT, 'home-o4');
  const ag = row(S.collectMachineSetup({ home: H5, repo: REPO, skillsDir, domainsDir: DOMAINS }), 'antigravity');
  const fixture = { ...ag, skills: { state: S.STATES.OPTIONAL, roots: ['/x'], installed: mk(false, true) } };
  const v = S.machineRowVerdicts(fixture, H5);
  ok(v.skill === null, 'A9: an older shipped skill gives NO to-fix verdict (it still works; the update is optional)', v.skill);
}

section('v4.12.0 re-audit A-5 — a number command, a double BOM');
{
  const H6 = path.join(ROOT, 'home-a5');
  const f = path.join(H6, '.cursor', 'mcp.json');
  const ins = (text) => { w(f, text); return S.inspectMcpFile({ file: f, kind: 'json', key: 'mcpServers' }, {}); };
  const num = ins(JSON.stringify({ mcpServers: { 'my-curator': { command: 42, args: ['/x/mcp/server.js'] } } }));
  ok(num.named === true && num.commandAbsent === true, 'a numeric command is no launch command (never Ready)', JSON.stringify(num));
  const bool = ins(JSON.stringify({ mcpServers: { 'my-curator': { command: true } } }));
  ok(bool.commandAbsent === true, 'a boolean command is no launch command');
  const str = ins(JSON.stringify({ mcpServers: { 'my-curator': { command: '/usr/local/bin/node', args: ['/x/mcp/server.js'] } } }));
  ok(str.named === true && !str.commandAbsent, 'control: a string command is a command');
  const one = ins('\uFEFF' + JSON.stringify({ mcpServers: { 'my-curator': { command: 'node' } } }));
  ok(one.status === 'ok' && one.named === true, 'one byte-order mark is set aside (ok)', JSON.stringify(one));
  const two = ins('\uFEFF\uFEFF' + JSON.stringify({ mcpServers: { 'my-curator': { command: 'node' } } }));
  ok(two.status === 'invalid' && !two.named, 'a second byte-order mark: invalid, never "off"', JSON.stringify(two));
}

section('v4.12.0 re-audit A-7 — a remote (url) or goose (cmd) entry is never "no launch command"');
{
  // The exemption in entryFacts: an entry that launches by `cmd` (goose) or
  // is reached by a URL (`url`, `serverUrl`, `httpUrl`) has no `command` and
  // still works. Each key alone, so dropping any ONE clause reds one check;
  // and through the whole check (collectMachineSetup + machineRowVerdicts),
  // so the row never reads "needs you" for it.
  const H7 = path.join(ROOT, 'home-a7');
  const f = path.join(H7, '.cursor', 'mcp.json');
  const ins = (entry) => { w(f, JSON.stringify({ mcpServers: { 'my-curator': entry } })); return S.inspectMcpFile({ file: f, kind: 'json', key: 'mcpServers' }, {}); };
  for (const [k, v] of [['url', 'https://example.test/mcp'], ['serverUrl', 'https://example.test/mcp'], ['httpUrl', 'https://example.test/mcp'], ['cmd', 'goose']]) {
    const r = ins({ [k]: v });
    ok(r.named === true && !r.commandAbsent, 'A-7: an entry with only `' + k + '` is a launch (never commandAbsent)', JSON.stringify(r));
    const cu = row(S.collectMachineSetup({ home: H7, repo: REPO, skillsDir, domainsDir: DOMAINS }), 'cursor');
    const file = cu && (cu.files || []).find((x) => x.file === f);
    const vv = cu && S.machineRowVerdicts(cu, H7);
    ok(!!file && file.named === true && !file.noCommand && vv && !vv.ownFix && vv.namedOwn === true,
      'A-7: …and through the whole check, `' + k + '` alone is a working own entry (no noCommand, no ownFix)', JSON.stringify({ file, ownFix: vv && vv.ownFix }));
  }
  const none = ins({ args: ['x'] });
  ok(none.named === true && none.commandAbsent === true, 'A-7 control: no command, no cmd, no url — commandAbsent', JSON.stringify(none));
  const cuN = row(S.collectMachineSetup({ home: H7, repo: REPO, skillsDir, domainsDir: DOMAINS }), 'cursor');
  const vN = S.machineRowVerdicts(cuN, H7);
  ok(vN.ownFix && /no launch command/i.test(vN.ownFix.word), 'A-7 control: …which the whole check reads as a broken own entry', vN.ownFix);
}

section('v4.12.0 C-1 · C-2 — computers by sibling files and by name (groupComputers, sentences, payload)');
{
  const now = Date.now();
  const iso = (m) => new Date(now - m * 60e3).toISOString();
  const file = (id, name, siblings = [], nameSource = 'user', updatedAt = '2026-12-04T09:00:00.000Z') => ({ id, v: 1, name, nameSource, platform: 'darwin', siblings, updatedAt });
  // This computer: 3e8f1d. Another computer: a Mac app (aa11bb) and its
  // source checkout (cc22dd) — two installs, one computer, both waiting.
  const pairs = [
    { scope: 'claude-code', machine: 'sams-mac-mini-3e8f1d', harness: 'Claude Code', writtenAt: iso(5) },
    { scope: 'antigravity', machine: 'sams-macbook-pro-aa11bb', harness: 'Antigravity', writtenAt: iso(10) },
    { scope: 'opencode', machine: 'sams-macbook-pro-cc22dd', harness: 'OpenCode', writtenAt: iso(20) },
  ];
  const machine = { ids: ['sams-mac-mini-3e8f1d'], installIds: ['3e8f1d'], installs: [{ installId: '3e8f1d', kind: 'app' }] };
  const sync = { configured: true, incoming: [
    'projects/state/ott/antigravity/sams-macbook-pro-aa11bb/current.md',
    'projects/state/ott/opencode/sams-macbook-pro-cc22dd/current.md',
  ] };
  const run = (computerFiles, extra = {}) => S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs, machine, machineRows: [], repo: null, template: TEMPLATE, sync, computerFiles, ...extra });

  // (a) ONE side declares the sibling edge (the checkout never backs up, so it has no file).
  const one = run([file('aa11bb', 'Studio laptop', ['cc22dd'])], { thisComputerName: 'Desk Mac' });
  const other = one.physical.filter((g) => !g.thisComputer);
  ok(other.length === 1 && other[0].installs.length === 2 && one.counts.computers === 2 && one.counts.installs === 3,
    'C-2: a sibling declared by ONE side joins both installs into one computer (2 computers, 3 installs)', [one.counts, other.map((g) => g.installs.map((i) => i.key))]);
  ok(other[0] && other[0].name === 'Studio laptop' && other[0].named === true && other[0].key === 'install:aa11bb'
    && other[0].installs.every((i) => i.computerName === 'Studio laptop'),
    'C-1: the computer carries the name its file gives, on the group and on each of its rows', other[0]);
  const here = one.physical.find((g) => g.thisComputer);
  ok(here && here.name === 'Desk Mac' && here.installs[0].computerName === 'Desk Mac' && one.physical[0] === here,
    'C-1: this computer is first and named by its own setting (thisComputerName)', here);
  const inc = one.toFix.filter((f) => f.kind === 'sync-incoming');
  ok(inc.length === 1 && inc[0].waiting === 2 && inc[0].text === 'Studio laptop saved a newer handoff; it’s waiting in your backup on GitHub.'
    && inc[0].simpleText === 'Studio laptop saved newer handoffs; they’re waiting in your backup on GitHub.'
    && inc[0].computerName === 'Studio laptop' && inc[0].machine === 'sams-macbook-pro-aa11bb',
    'C-1/C-2: ONE "newer handoff" line for the computer (both installs\' waiting added), by its name; machine keeps the raw id', inc);
  ok(!JSON.stringify(inc.map((f) => [f.text, f.simpleText])).includes('aa11bb'), '…no raw install id in its words');
  // Fix round 2 (H1): each row says WHICH saves wait (one per scope), not only the files.
  const wrow = one.physical.flatMap((g) => g.installs).find((i) => i.waiting > 0);
  ok(wrow && Array.isArray(wrow.waitingScopes) && wrow.waitingScopes.length === 1 && wrow.waitingScopes.length < wrow.waiting + 1, 'H1: an install with incoming state files names the saves waiting (its scopes, one per save)', wrow && [wrow.waiting, wrow.waitingScopes]);
  // v4.13.0 (N-9) supersedes H7/E4's "note": the word is "handoff" on Agents' brain.
  ok(!/Personal Sync|\bnotes?\b/.test(inc[0].simpleText) && /handoffs/.test(inc[0].simpleText), 'N-9 (was H7/E4): the line says "handoffs", never "note"; and "your backup on GitHub" — never "handoff" or "Personal Sync"');

  // (b) the OTHER side declares it — same one computer.
  const two = run([file('cc22dd', 'Studio laptop', ['aa11bb'])]);
  ok(two.physical.filter((g) => !g.thisComputer).length === 1, 'C-2: the edge declared by the other side alone joins them too');

  // (c) control: no computer file — two installs stay two computers (a hostname is never the proof).
  const none = run([]);
  const noneOther = none.physical.filter((g) => !g.thisComputer);
  ok(noneOther.length === 2 && none.counts.computers === 3, 'control: with no computer file, two remote installs stay two computers (the host part is never proof)', none.counts);
  const noneInc = none.toFix.filter((f) => f.kind === 'sync-incoming');
  ok(noneInc.length === 2 && noneInc.every((f) => /^MacBook Pro( · 2)? saved a newer handoff;/.test(f.text)) && noneInc.some((f) => /^MacBook Pro · 2 /.test(f.text)),
    'C-1: with no file, the host part is tidied ("sams-macbook-pro" → "MacBook Pro") and the second computer of one name is " · 2"', noneInc.map((f) => f.text));

  // (d) the wrong-name save sentence names the computer by its name (Simple).
  const wsPairs = [{ scope: 'main', machine: 'sams-macbook-pro-aa11bb', harness: 'Antigravity', writtenAt: '2026-09-25T12:00:00Z' }];
  const ws = S.collectProjectSetup({ domain: 'projects', project: 'ott', pairs: wsPairs, machine, machineRows: [], repo: null, template: TEMPLATE, computerFiles: [file('aa11bb', 'Studio laptop')] })
    .toFix.find((f) => f.kind === 'wrong-scope');
  ok(ws && /on Studio laptop\) went under “main”/.test(ws.simpleText) && ws.machine === 'sams-macbook-pro-aa11bb', 'C-1: the wrong-name save\'s Simple line names "Studio laptop"; machine keeps the raw id', ws && ws.simpleText);

  // (e) a sibling of THIS computer (declared by this computer's file) is this computer, not "another computer".
  const sib = run([file('3e8f1d', 'Desk Mac', ['aa11bb'])]);
  const sibHere = sib.physical.find((g) => g.thisComputer);
  ok(sibHere && sibHere.installs.some((i) => i.key === 'install:aa11bb') && !sib.toFix.some((f) => f.kind === 'sync-incoming' && f.machine === 'sams-macbook-pro-aa11bb'),
    'C-2: an install this computer\'s file names as its sibling joins this computer (no "another computer" line for it)', sib.physical.map((g) => [g.thisComputer, g.installs.map((i) => i.key)]));

  // (f) resolveComputers is the one rule: a bare hostname of this computer joins it.
  const rc = S.resolveComputers({ machines: ['desk', 'sams-mac-mini-3e8f1d', 'sams-macbook-pro-aa11bb'], hereInstalls: ['3e8f1d'], isHere: (m) => m === 'desk' || m === 'sams-mac-mini-3e8f1d', hereName: 'Desk Mac' });
  ok(rc.groups.filter((g) => g.here).length === 1 && rc.nameOf('desk') === 'Desk Mac' && rc.nameOf('sams-macbook-pro-aa11bb') === 'MacBook Pro',
    'resolveComputers: this computer is ONE group (a bare hostname of it included), named by its setting; another by its tidied host part', rc.groups);

  // (g) v4.17.0 (SIMPLIFY #13, one computer, one name): a computer known here ONLY
  // by its handoffs waiting in the backup (no save of it on this computer yet) is
  // named by its RECORDED name when its computer file has one, else "Another
  // computer" — never its raw machine id (the owner saw "travel-macbook-7b2e20").
  const onlyIncoming = (computerFiles, machineId) => S.collectProjectSetup({ domain: 'projects', project: 'ott',
    pairs: [{ scope: 'claude-code', machine: 'sams-mac-mini-3e8f1d', harness: 'Claude Code', writtenAt: iso(5) }],
    machine, machineRows: [], repo: null, template: TEMPLATE, computerFiles,
    sync: { configured: true, incoming: ['projects/state/ott/claude-code/' + machineId + '/current.md'] } })
    .toFix.filter((f) => f.kind === 'sync-incoming');
  const rec = onlyIncoming([file('7b2e20', 'Travel MacBook')], 'qz-7b2e20');
  ok(rec.length === 1 && rec[0].computerName === 'Travel MacBook' && /^Travel MacBook saved newer handoffs;/.test(rec[0].simpleText) && rec[0].machine === 'qz-7b2e20',
    '#13: an incoming-only computer is named by its recorded name ("Travel MacBook"); machine keeps the raw id', rec);
  const anon = onlyIncoming([], 'qz-7b2e20');
  ok(anon.length === 1 && anon[0].computerName === 'Unnamed computer' && anon[0].unnamed === true && /^An unnamed computer saved newer handoffs;/.test(anon[0].simpleText),
    '#13: with no recorded name it is "Unnamed computer" (F7), never "Another computer"', anon.map((f) => f.simpleText));
  ok(![...rec, ...anon].some((f) => /qz|7b2e20/.test(f.text + ' ' + f.simpleText + ' ' + f.computerName)), '#13: never the raw machine id in its words', [...rec, ...anon].map((f) => f.simpleText));
}

section('§20 v4.13.0 (N-6, N-7, §1.5): the Claude app row, the Claude Code row only when found or used, no prose in a cell');
{
  const now = Date.now();
  const iso = (msAgo) => new Date(now - msAgo).toISOString();
  const pairs = [
    { scope: 'claude-code', machine: 'mac-a-111111', harness: 'claude-code', writtenAt: iso(40 * 60e3) },
    { scope: 'antigravity', machine: 'mac-a-111111', harness: 'Antigravity', writtenAt: iso(50 * 60e3) },
  ];
  // A home where the Claude app's own settings file names my-curator and ~/.claude.json does not.
  S.__setLaunchExists((p) => /(^|[\\/])mcp[\\/]server\.js$/i.test(p) || existsSync(p));
  S.__setSetupPlatform('darwin');
  const HOMEX = path.join(ROOT, 'home-claude-app');
  w(path.join(HOMEX, '.claude.json'), JSON.stringify({ mcpServers: {} }));
  w(path.join(HOMEX, 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json'), JSON.stringify({ mcpServers: { 'my-curator': ours } }));
  const rows2 = S.collectMachineSetup({ home: HOMEX, repo: REPO, skillsDir, domainsDir: DOMAINS });
  const base = { domain: 'projects', project: 'ott', pairs, machine: { ids: ['mac-a-111111'] }, machineRows: rows2, repo: { path: REPO, source: 'set' }, template: TEMPLATE };
  // The route's rule (rowOfSave): the Claude app is connected here, so this save is its Code tab's.
  const r = S.collectProjectSetup({ ...base, rowOfPair: () => 'claude-desktop', usedHere: ['claude-desktop'] });
  const app = r.tools.find((t) => t.id === 'claude-desktop');
  ok(app && app.label === 'Claude app' && app.place === 'Code tab', '★ the Claude app row: label "Claude app", place "Code tab"', JSON.stringify(app && { label: app.label, place: app.place }));
  ok(app && app.bridge.state === 'ok', 'Connected = its own settings file (claude_desktop_config.json names my-curator)', app && app.bridge);
  ok(app && app.skills.state === 'cant-check' && app.skills.marker === 'cant-check' && app.skills.info === 'claude-app-skills' && !('note' in app.skills), '★ Has The Curator’s skills: cant-check — a marker + ⓘ key, never prose', app && app.skills);
  ok(app && (app.reads || []).join() === 'CLAUDE.md' && (app.block.files || []).map((f) => f.name).join() === 'CLAUDE.md', '★ Knows this project = CLAUDE.md, read as for Claude Code (never "reads no instruction file")', app && { block: app.block, reads: app.reads });
  ok(app && app.saved.state === 'ok' && app.saved.scope === 'claude-code' && app.saved.ownScope === true && app.saved.wrongScope === false, '★ Saved from here = the Claude Code saves credited to it; under claude-code is its OWN name, never "another name"', app && app.saved);
  ok(!r.toFix.some((f) => f.tool === 'claude-desktop' && (f.kind === 'wrong-scope' || f.kind === 'skills')), '…so no "Saves under another name" and no skills fix for it');
  ok(app && app.shownBecause === 'found', 'shownBecause: found (its own file)');
  ok(!r.tools.some((t) => t.id === 'claude-code'), '★ the Claude Code row is NOT emitted: its own setup is not found and it was not used here', r.tools.map((t) => t.id));
  // Used here (the CLI called): the row is emitted, shownBecause used.
  const r2 = S.collectProjectSetup({ ...base, rowOfPair: () => 'claude-desktop', usedHere: ['claude-desktop', 'claude-code'] });
  const cc2 = r2.tools.find((t) => t.id === 'claude-code');
  ok(cc2 && cc2.shownBecause === 'used' && cc2.label === 'Claude Code (terminal)', '★ used here → the Claude Code row is emitted (shownBecause used)', cc2 && cc2.shownBecause);
  // Found (its own ~/.claude.json names my-curator): emitted, shownBecause found.
  const rows1 = S.collectMachineSetup({ home: HOME, repo: REPO, skillsDir, domainsDir: DOMAINS });
  const ccRow = rows1.find((x) => x.id === 'claude-code');
  if (ccRow && ccRow.configured) {
    const r3 = S.collectProjectSetup({ ...base, machineRows: rows1, rowOfPair: () => 'claude-code', usedHere: [] });
    const cc3 = r3.tools.find((t) => t.id === 'claude-code');
    ok(cc3 && cc3.shownBecause === 'found', 'its own setup found → emitted, shownBecause found', cc3 && cc3.shownBecause);
  } else ok(true, '(fixture HOME has no Claude Code entry — found case covered by the cross-check below)');
  // Cold gate 2: a harness used here with no settings file and no save still has its row.
  const r5 = S.collectProjectSetup({ ...base, rowOfPair: () => 'claude-code', usedHere: ['codex'] });
  ok(r5.tools.some((t) => t.id === 'codex'), '★ a harness in use here (Codex: a call, no setup found, no save) has its row in the grid', r5.tools.map((t) => t.id));
  // v4.14.2: a harness used on ANOTHER project here is still found here: it keeps its row on this one.
  const r6 = S.collectProjectSetup({ ...base, rowOfPair: () => 'claude-code', usedHere: [], usedElsewhere: ['opencode'] });
  ok(r6.tools.some((t) => t.id === 'opencode'), '★ a harness used here on another project (OpenCode) keeps its row on this project (Set up later), never vanishes', r6.tools.map((t) => t.id));
  ok(!S.collectProjectSetup({ ...base, rowOfPair: () => 'claude-code', usedHere: [], usedElsewhere: ['no-such-harness'] }).tools.some((t) => t.id === 'no-such-harness'), 'an unknown id in usedElsewhere adds no row');
  // The journal's word when the rule credits Claude Code.
  const r4 = S.collectProjectSetup({ ...base, rowOfPair: () => 'claude-code', usedHere: [] });
  ok(r4.tools.some((t) => t.id === 'claude-code' && t.saved.state === 'ok') && r4.tools.find((t) => t.id === 'claude-desktop')?.saved?.state === 'none',
    'a save credited to Claude Code stays on its row; the Claude app row then has no save (never both)', r4.tools.map((t) => [t.id, t.saved.state]));
  // N-7: no prose in any cell of any row.
  const cells = r.tools.flatMap((t) => ['saved', 'bridge', 'skills', 'block', 'hooks'].map((k) => [t.id, k, t[k]]));
  ok(cells.every(([, , c]) => !c || !('note' in c)), '★ N-7: no cell carries a prose `note`', cells.filter(([, , c]) => c && 'note' in c).map(([i, k, c]) => `${i}.${k}: ${c.note}`).join(' | '));
  ok(cells.every(([, , c]) => !c || (typeof c.marker === 'string' && (c.info === null || S.CELL_INFO_KEYS.includes(c.info)))), 'every cell: a marker, and an ⓘ key from the closed set (or none)', JSON.stringify(cells.filter(([, , c]) => c && !S.CELL_INFO_KEYS.includes(c.info) && c.info !== null)));
  ok((app.evidence || []).length > 0, 'the sentences stay in the drawer’s evidence');
  // A save from ANOTHER computer under claude-code, the Claude app connected here: credited to the Claude app (§6-2 c).
  const iu = await import('../src/brain/in-use.js');
  ok(iu.rowOfSave({ at: now - 1000, harnessId: 'claude-code' }, { sessions: [], connected: ['claude-desktop'] }) === 'claude-desktop', '§6-2 (c) with the Claude app connected');
  S.__setLaunchExists(null);
}


console.log(`\n${failed ? '✗' : '✓'} test-setup-check: ${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
