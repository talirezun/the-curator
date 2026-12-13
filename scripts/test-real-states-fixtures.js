#!/usr/bin/env node
/**
 * test-real-states-fixtures.js — OFFLINE. v4.17.1 GATE (G1): the owner's real
 * states (scripts/fixtures/real-states/) are safe to keep in a PUBLIC
 * repository, and still the states they claim to be.
 *
 *   §1 nothing personal and nothing secret: no credential-shaped string (the
 *      pre-commit hook's own pattern), no home folder, no owner or team name
 *      the aliases replaced, no machine name; every environment value, token,
 *      key and password in a JSON or TOML file is ***
 *   §2 the shapes the findings rest on are really there: OpenCode's two files
 *      (the vendor's `mcp.servers` block beside the old shape; the jsonc's
 *      comment line and its secret env value as ***), Codex's config.toml and
 *      its before-connect cut, Antigravity's 0-byte mcp_config.json on
 *      Windows, the Windows hash-named and version-named CLI folders, the
 *      lantern symlink, the git-ignored CLAUDE.md, the team repositories
 *   §3 the knowledge folder shape: 11 projects, a project name in two
 *      domains, a domain named like a project, the legacy flat layout
 *   §4 the sandbox builder reproduces the recorded git states exactly
 *      (tracked / ignored / symlink / branch / remote) — built, then read
 *      back with git
 *   §5 the guard of §1 catches what it must: each planted leak is red
 *      (mutation built in: the scanner is run on a copy with one leak each)
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, lstatSync, readlinkSync, existsSync } from 'node:fs';
import path from 'node:path';
import * as RW from './test-helpers/real-world.mjs';

let pass = 0; let fail = 0;
const ok = (c, m, d) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m + (d ? '  — ' + String(d).slice(0, 300) : '')); } };
const section = (t) => console.log('\n' + t);

// The pre-commit hook's credential pattern (.githooks/pre-commit), read from the hook itself.
const hook = readFileSync(path.join(RW.REPO, '.githooks', 'pre-commit'), 'utf8');
const PAT = new RegExp((hook.match(/^PATTERN='([^']+)'/m) || [])[1], 'g');
const PERSONAL = [/\/Users\/(?!<)/, /C:\\\\?Users\\\\?(?!owner|<)[A-Za-z]/i, /talir/i, /rezun/i, /\btali\b/i, /talis-/i, /emerald/i, /agentlink/i, /4thtech/i, /hashnet/i,
  /conduit/i, /lumina/i, /field-notes/i, /fieldnotes/i, /mountvacation/i, /mv-travel/i, /acb035/i, /macbook-pro-/i];
const SECRET_KEY = /(^|\.)(env|environment)\.|key|token|secret|pass(word)?/i;

/** Every problem in one file's text: [{kind, what}]. Exported shape so §5 can run it on planted copies. */
function leaks(rel, text) {
  const out = [];
  for (const m of text.match(PAT) || []) out.push({ kind: 'credential', what: m.slice(0, 12) + '…' });
  for (const re of PERSONAL) { const m = text.match(re); if (m) out.push({ kind: 'personal', what: m[0] }); }
  if (/\.(json|jsonc)$/.test(rel) && text.trim()) {
    let j = null;
    try { j = JSON.parse(text.replace(/^\s*\/\/.*$/gm, '')); } catch { out.push({ kind: 'parse', what: rel }); }
    const walk = (v, p) => {
      if (Array.isArray(v)) return v.forEach((x, i) => walk(x, p + '[' + i + ']'));
      if (v && typeof v === 'object') return Object.keys(v).forEach((k) => walk(v[k], p + '.' + k));
      if (typeof v === 'string' && SECRET_KEY.test(p) && v !== '***' && !/^\.?(ELECTRON_RUN_AS_NODE)$/.test(p.split('.').pop()) && !/\.(_about|placeholders|aliases|computers|knowledgeShape|capture)\b/.test(p)) out.push({ kind: 'unmasked', what: p });
    };
    if (j && !/manifest\.json$/.test(rel)) walk(j, '');
  }
  if (/\.toml$/.test(rel)) {
    let table = '';
    for (const line of text.split('\n')) {
      const t = line.match(/^\s*\[(.+)\]\s*$/);
      if (t) { table = t[1]; continue; }
      const kv = line.match(/^\s*([\w."-]+)\s*=\s*(.*)$/);
      if (!kv) continue;
      const [, k, v] = kv;
      if ((/\.env$/.test(table) || SECRET_KEY.test(k) || /^(notify|source|env_vars)$/.test(k)) && !/^"\*\*\*"$|^\["\*\*\*"\]$/.test(v.trim())) out.push({ kind: 'unmasked', what: table + '.' + k });
    }
  }
  return out;
}

const files = RW.fixtureFiles();
const textOf = (f) => f.bytes.toString('utf8');

section('§1 nothing personal and nothing secret in the committed real states');
ok(files.length > 40, 'the fixture tree is there', files.length);
for (const f of files) {
  const L = leaks(f.rel, textOf(f));
  ok(L.length === 0, `${f.rel}: no credential, personal name or unmasked secret`, JSON.stringify(L));
}
const version = JSON.parse(readFileSync(path.join(RW.REPO, 'package.json'), 'utf8')).version;
for (const f of files.filter((x) => !/(^|\/)(manifest|repos)\.json$/.test(x.rel))) {
  ok(!textOf(f).includes(version), `${f.rel}: holds no copy of the app's own version (${version})`);
}

section('§2 the shapes the findings rest on');
const rd = (rel) => readFileSync(path.join(RW.FIX, rel), 'utf8');
const ocj = JSON.parse(rd('macbook/home/.config/opencode/opencode.json'));
ok(ocj.mcp && ocj.mcp.servers && ocj.mcp.servers['my-curator'] && ocj.mcp.relay, 'opencode.json: the vendor\'s `mcp.servers.my-curator` beside the old-shape `mcp.relay` (A1, A15)');
const ocjc = rd('macbook/home/.config/opencode/opencode.jsonc');
ok(/^\s*\/\//.test(ocjc), 'opencode.jsonc keeps a comment line (JSON with comments)');
const ocjcJ = JSON.parse(ocjc.replace(/^\s*\/\/.*$/gm, ''));
ok(ocjcJ.mcp && Object.values(ocjcJ.mcp).some((s) => s && s.environment && Object.values(s.environment).every((v) => v === '***')), 'opencode.jsonc: a server with a secret environment value, scrubbed to ***');
const cx = rd('macbook/home/.codex/config.toml');
ok(/^\[mcp_servers\.my-curator\]$/m.test(cx) && /^\[mcp_servers\.node_repl\.env\]$/m.test(cx), 'Codex config.toml as found: my-curator and the node_repl env table');
const cxb = rd('macbook/variants/codex-config.before-connect.toml');
ok(!/my-curator/.test(cxb) && cx.startsWith(cxb.replace(/\n$/, '')), 'Codex before-connect is the as-found file cut before my-curator');
ok(lstatSync(path.join(RW.FIX, 'windows/home/.gemini/config/mcp_config.json')).size === 0, 'Windows: Antigravity\'s mcp_config.json is 0 bytes (A6)');
ok(existsSync(path.join(RW.FIX, 'windows/home/AppData/Local/OpenAI/Codex/bin/687af9035ca1144a/codex.exe')), 'Windows: Codex CLI in a hash-named folder (A4)');
ok(existsSync(path.join(RW.FIX, 'windows/home/AppData/Roaming/ai.opencode.desktop/cli/2.2.5-x64/opencode-cli.exe')), 'Windows: OpenCode CLI in a version-named folder (A7)');
ok(!existsSync(path.join(RW.FIX, 'windows/home/.config/opencode/opencode.json')), 'Windows: OpenCode has no config file yet (A7, A2 created-file case)');
const winBackups = RW.fixtureFiles(path.join(RW.FIX, 'windows/home/AppData/Roaming/Claude')).filter((f) => /\.curator-backup-/.test(f.rel));
ok(winBackups.length === 3, 'Windows: three old Claude-config backups beside the user\'s file (F4)', winBackups.length);
const repos = RW.readRepos('macbook');
const R = Object.fromEntries(repos.map((r) => [r.folder, r]));
ok(R['lantern-app'].files['AGENTS.md'].kind === 'symlink' && R['lantern-app'].files['AGENTS.md'].target === 'CLAUDE.md', 'lantern AGENTS.md is a symlink to CLAUDE.md (B2)');
ok(R['pipeline-agent'].files['CLAUDE.md'].git === 'ignored' && R['pipeline-agent'].files['AGENTS.md'].git === 'tracked', 'pipeline: CLAUDE.md git-ignored, AGENTS.md tracked (B3)');
ok(R.relay.team && R['civic-shield'].team && /team-org|partner-org/.test(R.relay.remote + R['civic-shield'].remote), 'relay and civic-shield are team repositories (B5)');
const sec = (folder, f) => { const s = R[folder].files[f].curatorSection; return s ? rd(`macbook/repos/${folder}/${f}`).split('\n').slice(s.startLine - 1, s.endLine).join('\n') : ''; };
ok(/if you are Claude Code/.test(sec('pipeline-agent', 'CLAUDE.md')) && /standing brief/.test(sec('notebook', 'AGENTS.md')), 'the earlier shipped wordings are kept (B1)');
ok(/the name exists in\s+two domains/.test(sec('civic-shield', 'CLAUDE.md')), 'civic-shield\'s section names the project in two domains (B1)');
ok(/Working state \(The Curator\)/.test(sec('lantern-app', 'CLAUDE.md')), 'lantern\'s hand-written section is kept');
ok(/^@AGENTS\.md$/m.test(rd('macbook/repos/relay/CLAUDE.md')) && /^@AGENTS\.md$/m.test(rd('macbook/repos/relay/GEMINI.md')), 'relay: CLAUDE.md and GEMINI.md import AGENTS.md');

section('§3 the knowledge folder shape');
const K = RW.readKnowledgeShape();
const projects = K.projects.filter((p) => p.project);
ok(projects.length === 11, '11 projects', projects.length);
ok(K.domains.length === 8 && K.domains.some((d) => d.domain === 'civic-shield') && projects.some((p) => p.project === 'civic-shield'), 'a domain named like a project (civic-shield)');
const names = projects.map((p) => p.project);
ok(names.some((n) => names.filter((x) => x === n).length > 1), 'one project name in two domains');
ok(projects.some((p) => p.scopes.some((s) => s.legacyFlat)), 'the legacy flat layout (current.md with no machine folder)');
ok(projects.some((p) => p.scopes.some((s) => s.saves.some((v) => v.machine && v.machine !== 'this-macbook-0a1b2c'))), 'saves from another computer');
ok(K.projects.some((p) => p.strayFile), 'a stray file in a state folder');

section('§4 the sandbox reproduces the recorded git states');
const base = RW.tempBase('fixtures');
try {
  const w = await RW.buildRealWorld(base, { knowledge: false });
  const g = (dir, ...a) => { try { return RW.git(a, { cwd: dir }).trim(); } catch { return null; } };
  for (const r of repos) {
    const dir = w.repos[r.project];
    ok(!!dir, `${r.folder}: built`);
    if (!dir) continue;
    ok(g(dir, 'rev-parse', '--abbrev-ref', 'HEAD') === r.branch, `${r.folder}: on its branch (${r.branch})`);
    ok(g(dir, 'remote', 'get-url', 'origin') === r.remote, `${r.folder}: its remote URL`);
    ok(g(dir, 'rev-parse', '--abbrev-ref', '@{u}') !== null, `${r.folder}: an upstream to compare with`);
    for (const [name, st] of Object.entries(r.files)) {
      const p = path.join(dir, name);
      if (st.kind === 'absent') { ok(!existsSync(p), `${r.folder}/${name}: absent`); continue; }
      if (st.kind === 'symlink') { ok(lstatSync(p).isSymbolicLink() && readlinkSync(p) === st.target, `${r.folder}/${name}: a symlink to ${st.target}`); }
      const tracked = g(dir, 'ls-files', '--error-unmatch', name) !== null;
      const ignored = g(dir, 'check-ignore', '-q', name) !== null;
      if (st.git === 'ignored') ok(!tracked && ignored, `${r.folder}/${name}: git-ignored`);
      else if (st.git === 'tracked') ok(tracked && !ignored, `${r.folder}/${name}: tracked`);
    }
  }
  const launcher = path.join(w.home, 'Library', 'Application Support', 'The Curator', 'bin', 'my-curator-mcp');
  ok(existsSync(launcher) && (lstatSync(launcher).mode & 0o111) !== 0, 'the launcher every harness entry names exists and runs');
  const oc = readFileSync(path.join(w.home, '.config', 'opencode', 'opencode.json'), 'utf8');
  ok(oc.includes(launcher) && !oc.includes('<HOME>'), 'the placeholder is filled with the sandbox home');
  ok(existsSync(path.join(w.home, '.agents', 'skills', 'my-curator', 'SKILL.md')), 'the skills v4.17.0 installed are there');
} finally { RW.removeBase(base); }

section('§5 the §1 guard catches each planted leak (mutation)');
const plants = [
  ['a.json', '{"mcp":{"x":{"environment":{"API_KEY":"live-value"}}}}', 'unmasked'],
  ['a.json', '{"k":"AIza' + 'A'.repeat(35) + '"}', 'credential'],
  ['b.md', 'see /Users/someone/Projects', 'personal'],
  ['c.toml', '[mcp_servers.x.env]\nTOKEN = "abc"\n', 'unmasked'],
  ['d.md', 'project emerald shield', 'personal'],
];
for (const [rel, text, kind] of plants) ok(leaks(rel, text).some((l) => l.kind === kind), `a planted ${kind} in ${rel} is caught`);
ok(leaks('e.json', '{"mcp":{"x":{"environment":{"API_KEY":"***"}}}}').length === 0, 'a masked value is not a leak (the guard is not blind-red)');

console.log(`\ntest-real-states-fixtures: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
