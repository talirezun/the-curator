#!/usr/bin/env node
/**
 * test-instructions-scan.js — OFFLINE. v4.17.0 package I (owner A10 + A13,
 * contract §3.5.3–§3.5.4, research C): the instruction-file scan and its
 * routes, over REAL temp git repositories.
 *
 *   §1 who reads what (precedence) and THE RULE, every row: AGENTS.md only →
 *      add there, never create CLAUDE.md; CLAUDE.md only + Claude Code /
 *      OpenCode → CLAUDE.md; CLAUDE.md only + Codex / Antigravity → create
 *      AGENTS.md, section in both, warn when OpenCode is here; both → both;
 *      neither → AGENTS.md if a non-Claude harness is here, else CLAUDE.md
 *   §2 the scan over real repositories: block states, git facts, A13 a–e
 *      (done · update-available · missing-for-harness · not-committed ·
 *      none-anywhere), a file the remote has → never created here
 *   §3 GEMINI.md is never written (the planner drops it; the route refuses it)
 *   §4 the routes: /instructions/scan (gate, allow-list, read-only),
 *      /instructions/plan (a choice the rule warns about needs the warning
 *      confirmed: instruction_rule_conflict), /instructions/apply (token,
 *      plan_changed, a run of kind "instructions", Undo), keepLocal
 *   §5 Connect follows the rule: a Claude Code connect in an AGENTS.md-only
 *      repository adds to AGENTS.md, never creates CLAUDE.md
 */
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const W = makeWorld('instrscan');
const REAL = snapshotReal();
const { ok, eq, section, done } = counter();
const SC = await import('../src/brain/setup-install/instructions-scan.js');
const SW = await import('../src/brain/setup-install/section-write.js');
const AI = await import('../src/public/next/shared/agent-instructions.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const io = defaultIO();
const D = 'proj';
const PJ = 'site';
const CURRENT = AI.composeProjectSection({ domain: D, project: PJ }); // v4.17.1 (R4/A30): the short section
const OLDER = SW.knownCompositions({ domain: D, project: PJ }).find((c) => !c.current).text;
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
let n = 0;
/** A repository with a bare remote; `files` committed and pushed, `local` written but not committed. */
function repo(files = {}, local = {}) {
  const base = path.join(W.TMP, `r${++n}`);
  const bare = `${base}.git`;
  mkdirSync(base, { recursive: true });
  git(W.TMP, 'init', '-q', '--bare', '-b', 'main', bare);
  git(base, 'init', '-q', '-b', 'main');
  git(base, 'remote', 'add', 'origin', bare);
  for (const [f, t] of Object.entries(files)) writeFileSync(path.join(base, f), t);
  git(base, 'add', '-A');
  git(base, 'commit', '-q', '--allow-empty', '-m', 'c');
  git(base, 'push', '-q', '-u', 'origin', 'main');
  for (const [f, t] of Object.entries(local)) writeFileSync(path.join(base, f), t);
  return base;
}
const scan = (r, here) => SC.scanInstructions({ repo: r, domain: D, project: PJ, harnessesHere: here, io, platform: 'darwin' });
const byName = (s, nme) => s.files.find((f) => f.name === nme);

section('§1 who reads what, and THE RULE');
{
  const P = (...a) => new Set(a);
  eq('Claude Code and the Claude app read CLAUDE.md only', [SC.readsOf('claude-code', P('AGENTS.md')), SC.readsOf('claude-code', P('AGENTS.md', 'CLAUDE.md')), SC.readsOf('claude-code', P('AGENTS.md', 'CLAUDE.local.md')), SC.readsOf('claude-desktop', P('AGENTS.md')), SC.readsOf('claude-desktop', P('CLAUDE.md'))], [[], ['CLAUDE.md'], [], [], ['CLAUDE.md']]);
  eq('OpenCode: AGENTS.md wins; CLAUDE.md only without it', [SC.readsOf('opencode', P('AGENTS.md', 'CLAUDE.md')), SC.readsOf('opencode', P('CLAUDE.md'))], [['AGENTS.md'], ['CLAUDE.md']]);
  eq('Codex: AGENTS.md only; Antigravity: AGENTS.md and GEMINI.md, never CLAUDE.md', [SC.readsOf('codex', P('CLAUDE.md')), SC.readsOf('antigravity', P('CLAUDE.md', 'AGENTS.md', 'GEMINI.md'))], [[], ['AGENTS.md', 'GEMINI.md']]);
  eq('a custom harness: AGENTS.md', SC.readsOf('cursor', P('AGENTS.md', 'CLAUDE.md')), ['AGENTS.md']);
  const rule = (present, here) => { const r = SC.ruleFor({ present: new Set(present), harnessesHere: here }); return [r.rule, r.write, r.create, r.warn]; };
  eq('AGENTS.md only (+ Claude Code) → add there and create CLAUDE.md lead', rule(['AGENTS.md'], ['claude-code']), ['add-with-lead', ['AGENTS.md'], ['CLAUDE.md'], null]);
  eq('AGENTS.md only (+ Antigravity only) → add there; never create CLAUDE.md', rule(['AGENTS.md'], ['antigravity']), ['add-to-existing', ['AGENTS.md'], [], null]);
  eq('CLAUDE.md only + Claude Code / OpenCode only → add to CLAUDE.md', rule(['CLAUDE.md'], ['claude-code', 'opencode']), ['add-to-existing', ['CLAUDE.md'], [], null]);
  eq('CLAUDE.md only + Codex → create AGENTS.md, section in both', rule(['CLAUDE.md'], ['claude-code', 'codex']), ['create-agents', ['CLAUDE.md'], ['AGENTS.md'], null]);
  eq('CLAUDE.md only + Antigravity + OpenCode → …and warn OpenCode stops reading CLAUDE.md', rule(['CLAUDE.md'], ['antigravity', 'opencode']), ['create-agents', ['CLAUDE.md'], ['AGENTS.md'], 'opencode_stops_reading_claude_md']);
  eq('CLAUDE.md only + a custom harness → AGENTS.md too', rule(['CLAUDE.md'], ['cursor'])[2], ['AGENTS.md']);
  eq('both → add to both', rule(['CLAUDE.md', 'AGENTS.md'], ['codex']), ['add-to-both', ['CLAUDE.md', 'AGENTS.md'], [], null]);
  eq('neither + Claude Code and Codex → create AGENTS.md and CLAUDE.md lead', rule([], ['claude-code', 'codex']), ['create-with-lead', [], ['AGENTS.md', 'CLAUDE.md'], null]);
  eq('neither + only Codex → AGENTS.md', rule([], ['codex']), ['create', [], ['AGENTS.md'], null]);
  eq('neither + only Claude Code → CLAUDE.md', rule([], ['claude-code']), ['create', [], ['CLAUDE.md'], null]);
  eq('neither + the Claude app and Claude Code → CLAUDE.md', rule([], ['claude-desktop', 'claude-code']), ['create', [], ['CLAUDE.md'], null]);
  eq('creating a lead CLAUDE.md beside AGENTS.md carries no conflict warning', SC.conflictsOf({ present: new Set(['AGENTS.md']), harnessesHere: ['claude-code'] }, ['CLAUDE.md']), []);
  eq('…and creating AGENTS.md beside CLAUDE.md with OpenCode here', SC.conflictsOf({ present: new Set(['CLAUDE.md']), harnessesHere: ['opencode'] }, ['AGENTS.md']), ['opencode_stops_reading_claude_md']);
  eq('adding to existing files carries none', SC.conflictsOf({ present: new Set(['CLAUDE.md', 'AGENTS.md']), harnessesHere: ['opencode'] }, ['AGENTS.md', 'CLAUDE.md']), []);
}

section('§2 the scan over real repositories (A13)');
{
  const a = await scan(repo({ 'AGENTS.md': CURRENT }), ['codex', 'claude-code']);
  eq('(a) AGENTS.md current, CLAUDE.md absent with Claude Code here → missing-for-harness; CLAUDE.md lead created', [a.a13, byName(a, 'AGENTS.md').block, a.recommendation.write, a.recommendation.create], ['missing-for-harness', 'current', [], ['CLAUDE.md']]);
  eq('…git facts: tracked, pushed', [byName(a, 'AGENTS.md').git.tracked, byName(a, 'AGENTS.md').git.unpushed, byName(a, 'AGENTS.md').git.uncommitted], [true, false, false]);
  eq('…readBy: who reads AGENTS.md here (not Claude Code — it reads CLAUDE.md)', byName(a, 'AGENTS.md').readBy.sort(), ['antigravity', 'codex', 'opencode']);
  const b = await scan(repo({ 'AGENTS.md': `# Team\n\n${OLDER}` }), ['codex']);
  eq('(b) an earlier block → update-available (never a need); written as an update', [b.a13, byName(b, 'AGENTS.md').block, b.recommendation.write], ['update-available', 'older', ['AGENTS.md']]);
  const c = await scan(repo({ 'CLAUDE.md': CURRENT }), ['claude-code', 'antigravity']);
  eq('(c) Antigravity here reads no file the repository has → missing-for-harness; AGENTS.md created', [c.a13, c.recommendation.rule, c.recommendation.create], ['missing-for-harness', 'create-agents', ['AGENTS.md']]);
  const d = await scan(repo({}, { 'AGENTS.md': CURRENT }), ['codex']);
  eq('(d) a current file never committed → not-committed (untracked)', [d.a13, byName(d, 'AGENTS.md').git.untracked], ['not-committed', true]);
  const dr = repo({ 'AGENTS.md': '# Team\n' });
  writeFileSync(path.join(dr, 'AGENTS.md'), `# Team\n\n${CURRENT}`);
  git(dr, 'commit', '-qam', 'local');
  const d2 = await scan(dr, ['codex']);
  eq('(d) committed but not pushed → not-committed', [d2.a13, byName(d2, 'AGENTS.md').git.unpushed], ['not-committed', true]);
  const e = await scan(repo({ 'README.md': 'x' }), ['codex']);
  eq('(e) no instruction file anywhere → none-anywhere; AGENTS.md created', [e.a13, e.recommendation.create], ['none-anywhere', ['AGENTS.md']]);
  // A file the remote has (fetched, not yet merged here): never created a second time.
  const up = repo({ 'README.md': 'x' });
  const other = path.join(W.TMP, `clone${n}`);
  git(W.TMP, 'clone', '-q', `${up}.git`, other);
  writeFileSync(path.join(other, 'AGENTS.md'), CURRENT);
  git(other, 'add', 'AGENTS.md'); git(other, 'commit', '-qm', 'agents'); git(other, 'push', '-q');
  git(up, 'fetch', '-q');
  const f = await scan(up, ['codex']);
  eq('a file the remote has but this copy lacks → not created; "update it with git pull first"', [f.recommendation.create, f.recommendation.warn && f.recommendation.warn.code, f.a13 !== 'none-anywhere'], [[], 'file_on_remote', true]);
  ok('…said in both layouts, with git pull', /git pull/.test(f.recommendation.warn.words.simple) && f.recommendation.warn.words.pro.length > 0);
  const g = await scan(repo({ 'GEMINI.md': `# x\n\n${OLDER}`, 'AGENTS.md': CURRENT }), ['antigravity']);
  eq('GEMINI.md: an old block is reported, read-only (never writable, never recommended)', [byName(g, 'GEMINI.md').block, byName(g, 'GEMINI.md').writable, g.recommendation.write.includes('GEMINI.md')], ['older', false, false]);
  const ed = await scan(repo({ 'AGENTS.md': CURRENT.replace('lives in The Curator', 'lives in The Curator (my note)') }), ['codex']);
  eq('a section the person edited is theirs: never in "write"', [byName(ed, 'AGENTS.md').block, byName(ed, 'AGENTS.md').writable, ed.recommendation.write], ['edited', false, []]);
}

section('§3 GEMINI.md is never written');
{
  const r = repo({ 'GEMINI.md': '# g\n' });
  const p = planSetup({ harnesses: ['antigravity'], role: 'build', domain: D, project: PJ, parts: ['instructions'], repo: r, platform: 'darwin', home: W.HOME, env: {}, launch: { command: '/x', args: [] }, domainsDir: path.join(W.TMP, 'domains'), instructionFiles: ['GEMINI.md', 'AGENTS.md'] });
  eq('the planner drops GEMINI.md from a choice; AGENTS.md alone is planned', p.items.filter((i) => i.part === 'instructions').map((i) => i.fileName), ['AGENTS.md']);
}

section('§4 the routes');
{
  const R = await import('../src/routes/setup-connect.js');
  const cfg = await import('../src/brain/config.js');
  const { getDomainsDir } = cfg;
  const { readRuns } = await import('../src/brain/setup-install/runs.js');
  mkdirSync(path.join(getDomainsDir(), D, 'wiki'), { recursive: true });
  writeFileSync(path.join(getDomainsDir(), D, 'CLAUDE.md'), '# proj\n');
  // v4.21.0 (F2): Setup's routes answer only for a project that is here.
  await (await import('../src/brain/working-state.js')).createProject(D, PJ, {});
  const express = (await import('express')).default;
  const app = express();
  app.use(express.json());
  app.use('/api/setup/connect', R.default);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const ORIGIN = `http://127.0.0.1:${server.address().port}`;
  const call = async (u, body, origin = ORIGIN) => { const r = await fetch(`${ORIGIN}/api/setup/connect${u}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  try {
    const r = repo({ 'CLAUDE.md': '# Team rules\n' });
    cfg.setProjectRepo(D, PJ, r);
    R.__setSetupDeps({ launch: { launch: { command: '/x', args: [] }, launcherState: { required: false, present: true, message: null } }, harnessesHere: ['claude-code', 'opencode', 'codex'], clis: { checked: true, byBin: {} }, detected: {}, env: {} });
    const before = readFileSync(path.join(r, 'CLAUDE.md'), 'utf8');
    eq('scan: no Origin → 403', (await call('/instructions/scan', { domain: D, project: PJ }, null)).status, 403);
    eq('scan: an extra key → 400', (await call('/instructions/scan', { domain: D, project: PJ, repo: '/etc' })).status, 400);
    const s = await call('/instructions/scan', { domain: D, project: PJ });
    eq('scan: the rule (CLAUDE.md only, Codex and OpenCode here) with its warning', [s.status, s.body.recommendation.rule, s.body.recommendation.warn && s.body.recommendation.warn.code], [200, 'create-agents', 'opencode_stops_reading_claude_md']);
    ok('scan: read-only (the folder unchanged, no run recorded)', readFileSync(path.join(r, 'CLAUDE.md'), 'utf8') === before && !existsSync(path.join(r, 'AGENTS.md')) && readRuns().rows.length === 0);
    eq('plan: GEMINI.md → 400 (never written)', (await call('/instructions/plan', { domain: D, project: PJ, files: ['GEMINI.md'] })).status, 400);
    const c = await call('/instructions/plan', { domain: D, project: PJ, files: ['AGENTS.md'] });
    eq('plan: creating AGENTS.md beside CLAUDE.md with OpenCode here, unconfirmed → 409 instruction_rule_conflict, with the warning\'s words', [c.status, c.body.reason, c.body.warn && c.body.warn[0].code], [409, 'instruction_rule_conflict', 'opencode_stops_reading_claude_md']);
    const p = await call('/instructions/plan', { domain: D, project: PJ, files: ['AGENTS.md', 'CLAUDE.md'], confirmWarning: true });
    ok('plan (confirmed): a preview, a token, the share words (commit and push)', p.status === 200 && p.body.token && /Commit and push/.test(p.body.repoWords), p.body);
    writeFileSync(path.join(r, 'CLAUDE.md'), '# Team rules, edited\n');
    const moved = await call('/instructions/apply', { token: p.body.token });
    eq('apply after the file moved → 409 plan_changed, nothing written', [moved.status, moved.body.reason, existsSync(path.join(r, 'AGENTS.md'))], [409, 'plan_changed', false]);
    const p2 = await call('/instructions/plan', { domain: D, project: PJ, files: ['AGENTS.md', 'CLAUDE.md'], confirmWarning: true });
    const NS = await import('../src/brain/needs-summary.js');
    const computed = [];
    NS.__setSharedNeedsSummaryDeps({ listProjects: async () => [], compute: async (d, pj) => { computed.push(`${d}/${pj}`); return { needs: [], checkedAt: new Date().toISOString() }; }, inUseOf: null });
    const a = await call('/instructions/apply', { token: p2.body.token });
    ok('B amendment 6: after /instructions/apply the project is re-checked in the ONE needs summary', computed.includes(`${D}/${PJ}`), computed);
    NS.__setSharedNeedsSummaryDeps(null);
    ok('apply: AGENTS.md created and CLAUDE.md gets @AGENTS.md lead, an undoable run of kind "instructions"', a.status === 200 && existsSync(path.join(r, 'AGENTS.md')) && readFileSync(path.join(r, 'CLAUDE.md'), 'utf8') === '# Team rules, edited\n\n@AGENTS.md\n' && readRuns().rows.some((x) => x.runId === a.body.runId && x.kind === 'instructions') && a.body.undoWords, a.body);
    eq('the token is single use', (await call('/instructions/apply', { token: p2.body.token })).body.reason, 'token_invalid');
    const up = await call('/undo-plan', { runId: a.body.runId });
    const ud = await call('/undo', { token: up.body.token });
    ok('Undo puts both back', ud.body.ok && !existsSync(path.join(r, 'AGENTS.md')) && readFileSync(path.join(r, 'CLAUDE.md'), 'utf8') === '# Team rules, edited\n', ud.body);
    // keepLocal through the route.
    const r2 = repo({ 'README.md': 'x' });
    cfg.setProjectRepo(D, PJ, r2);
    const k = await call('/instructions/plan', { domain: D, project: PJ, files: ['AGENTS.md'], keepLocal: true });
    ok('keepLocal: the preview carries the exclude item and the stays-here words', k.status === 200 && k.body.items.some((i) => i.part === 'exclude') && /this computer only/.test(k.body.repoWords), k.body);
    const ka = await call('/instructions/apply', { token: k.body.token });
    ok('…applied: AGENTS.md exists and git does not offer it', ka.status === 200 && existsSync(path.join(r2, 'AGENTS.md')) && git(r2, 'status', '--porcelain') === '', git(r2, 'status', '--porcelain'));
    eq('keepLocal must be a boolean', (await call('/instructions/plan', { domain: D, project: PJ, files: ['AGENTS.md'], keepLocal: 'yes' })).status, 400);

    section('§5 Connect follows the rule');
    const r3 = repo({ 'AGENTS.md': '# Team agents\n' });
    cfg.setProjectRepo(D, PJ, r3);
    const input = await R.buildSetupInput({ harnesses: ['claude-code'], role: 'build', domain: D, project: PJ, parts: ['instructions'] });
    const plan = planSetup(input);
    eq('a Claude Code connect in an AGENTS.md-only repository adds to AGENTS.md and creates a CLAUDE.md lead', plan.items.filter((i) => i.part === 'instructions').map((i) => [i.fileName, i.action, i.leadTo || null]), [['AGENTS.md', 'add', null], ['CLAUDE.md', 'add', 'AGENTS.md']]);
  } finally { R.__setSetupDeps(null); server.close(); }
}

section('§6 the real home');
eq('untouched', realHomeProblems(REAL), []);
done('test-instructions-scan');
