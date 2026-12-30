#!/usr/bin/env node
/**
 * test-instructions-short-section.js — v4.17.1, package INS (owner decision
 * R4/A30; findings B1–B7). OFFLINE: temp folders, local git only, no network,
 * no real user data.
 *
 *   §1 B1  every text any release wrote is recognised: each KNOWN_BLOCKS
 *          composition, whole and as its first-k paragraphs, in both renderings,
 *          re-wrapped / CRLF / tabs / no final newline → planSection "update",
 *          and the bytes around it untouched. Plus the SHAPES found in the
 *          owner's real files (scripts/fixtures/instruction-sections, names and
 *          prose replaced): a re-wrapped v3.76.1 (sluice), v3.76.1 with the
 *          person's domain note inside (silver-harbor), the v4.16.0 four
 *          paragraphs (cedar-notes) → update; the person's own section under
 *          its own heading (lumina) and a team's bullet (agentlink) → left.
 *   §2 B4  ONE classifier: the overview's word (analyseInstructionText), the
 *          scan's word and the installer's action agree on every fixture.
 *   §3 B2  a link AGENTS.md → CLAUDE.md is said as that file; a link out of the
 *          folder is said too; neither is written through.
 *   §4 B3  a git-ignored CLAUDE.md is "kept on this computer (git-ignored)",
 *          never "not in the project's repository yet", never "not committed".
 *   §5 B7  a harness whose only step left is a first save of a project it never
 *          saved is "Not on this project": off, no need.
 *   §6 B5/B6 the one-press update over every project (routes/
 *          setup-instructions-all.js): preview per project and file, team
 *          repositories left by default, a tracked file in a team repository
 *          said and skipped unless chosen, ONE run, ONE Undo that puts every
 *          file back byte for byte, "N projects have changes to commit" (an
 *          ignored file is not one), a file changed after the preview refused.
 *   §7 R4  get_project_context delivers the four paragraphs as
 *          `agent_instructions`, and the short section in the file says to
 *          follow them.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import fsp from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let passed = 0;
let failed = 0;
const ok = (cond, label, detail) => {
  if (cond) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}${detail !== undefined ? `\n      ${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 900)}` : ''}`); }
};
const eq = (label, got, want) => ok(JSON.stringify(got) === JSON.stringify(want), label, `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const section = (t) => console.log(`\n${t}`);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.join(HERE, 'fixtures', 'instruction-sections');
const TMP = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'curator-short-section-')));
const USER_DATA = path.join(TMP, 'userdata');
const DOMAINS = path.join(TMP, 'domains');
const HOME = path.join(TMP, 'home');
for (const d of [USER_DATA, DOMAINS, HOME]) mkdirSync(d, { recursive: true });
process.env.CURATOR_TEST_USER_DATA_DIR = USER_DATA;
process.env.CURATOR_TEST_DOMAINS_DIR = DOMAINS;
process.env.CURATOR_NO_OPEN = '1';

const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOMAINS);
const AI = await import('../src/public/next/shared/agent-instructions.js');
const S = await import('../src/brain/setup-check.js');
const SW = await import('../src/brain/setup-install/section-write.js');
const SCAN = await import('../src/brain/setup-install/instructions-scan.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const GF = await import('../src/brain/git-facts.js');
const io = defaultIO();
const sha = (b) => createHash('sha256').update(b).digest('hex');
const gitEnv = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const git = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'pipe', env: gitEnv }).toString();
const fx = (name) => readFileSync(path.join(FIX, name), 'utf8');

let n = 0;
/** A fresh folder holding `files` (name → text); returns its path. */
function folder(files) {
  const dir = path.join(TMP, `f${++n}`);
  mkdirSync(dir, { recursive: true });
  for (const [k, v] of Object.entries(files)) writeFileSync(path.join(dir, k), v);
  return dir;
}
const plan = (dir, name, project, o = {}) => SW.planSection({ file: path.join(dir, name), domain: 'projects', project, io, platform: process.platform, ...o });

try {
  // ═══════════════════════════════════════════════════════════════════════
  section('§1  B1: every text a release wrote is recognised, in every whitespace form');
  {
    const P = 'harbor';
    const forms = {
      as: (t) => t,
      rewrapped: (t) => t.replace(/\n(?!\n)/g, ' ').replace(/(.{1,62})(\s+|$)/g, '$1\n'),
      crlf: (t) => t.replace(/\n/g, '\r\n'),
      tabs: (t) => t.replace(/ /g, (m, i) => (i % 9 === 0 ? '\t' : m)),
      'no final newline': (t) => t.replace(/\n+$/, ''),
    };
    let count = 0;
    const bad = [];
    for (const e of AI.KNOWN_BLOCKS) {
      for (let k = 1; k <= e.paragraphs.length; k++) {
        for (const dn of [false, true]) {
          const raw = AI.renderTemplate(`${AI.HEADING}\n\n${e.paragraphs.slice(0, k).join('\n')}`, { domain: 'projects', project: P, domainNeeded: dn });
          for (const [fname, f] of Object.entries(forms)) {
            const before = '# Harbor\n\nOur rules.\n\n';
            const after = '\n## Testing\n\nRun npm test.\n';
            const dir = folder({ 'CLAUDE.md': before + f(raw) + after });
            const p = plan(dir, 'CLAUDE.md', P, { domainNeeded: dn });
            count++;
            const next = p._next ? p._next.toString('utf8') : '';
            const kept = next.startsWith(before) && next.endsWith(after);
            if (p.action !== 'update' || !kept || !next.includes('Make your first action of every session')) bad.push(`${e.id} k=${k} dn=${dn} ${fname}: ${p.action} ${p.reason || ''}`);
          }
        }
      }
    }
    ok(bad.length === 0, `all ${count} texts (${AI.KNOWN_BLOCKS.length} releases × first-k paragraphs × 2 renderings × 5 whitespace forms) → update, the person's bytes around it kept`, bad.slice(0, 6));

    // The SHAPES the owner's real files had (B1's four repositories).
    const real = [
      ['rewrapped-claude.md', 'harbor', false, 'update', 'v3.76.1', 'sluice CLAUDE.md: v3.76.1 re-wrapped by an editor'],
      ['rewrapped-agents.md', 'harbor', false, 'update', 'v3.76.1', 'sluice AGENTS.md: the same, below the person\'s own lines'],
      ['domain-note-claude.md', 'beacon-yard', true, 'update', 'v3.76.1', 'silver-harbor CLAUDE.md: v3.76.1 with the person\'s domain note inside'],
      ['v4160-claude.md', 'quiet-notes', false, 'update', 'v4.16.0', 'cedar-notes CLAUDE.md: the v4.16.0 four paragraphs'],
    ];
    for (const [file, project, dn, want, id, label] of real) {
      const dir = folder({ 'CLAUDE.md': fx(file) });
      const p = plan(dir, 'CLAUDE.md', project, { domainNeeded: dn });
      ok(p.action === want && p.replaces === id, `${label} → ${want} (${id}), never block_edited`, [p.action, p.reason, p.replaces]);
      const nextText = p._next.toString('utf8');
      const END = 'not one that is missing.\n';
      const tail = fx(file).slice(fx(file).indexOf(END) + END.length);
      ok(nextText.endsWith(tail) && nextText.includes(AI.composeProjectSection({ domain: 'projects', project, domainNeeded: dn }).trimEnd()), `${label}: the short section in its place, the person's next section untouched`);
    }
    const dn = plan(folder({ 'CLAUDE.md': fx('domain-note-claude.md') }), 'CLAUDE.md', 'beacon-yard', { domainNeeded: true });
    // v4.18.0 (P11): the domain note is the app's earlier rendering, not the person's words: replaced whole, never left dangling.
    ok(!dn.additions && !dn.keepsWords, 'the domain note inside the old section is an earlier rendering (P11): nothing listed as kept', dn.additions);
    ok(!/the name exists in\s+two domains/.test(dn._next.toString('utf8')), '…and no dangling note after the short section (P11)');
    const own = plan(folder({ 'CLAUDE.md': fx('own-section-claude.md') }), 'CLAUDE.md', 'lantern');
    ok(own.action === 'none' && own.reason === 'block_custom' && own.replaceable === true, 'lumina CLAUDE.md shape: the person\'s own section (own heading) → left (none, block_custom: never a need), replaceable on request', own);
    const ownR = plan(folder({ 'CLAUDE.md': fx('own-section-claude.md') }), 'CLAUDE.md', 'lantern', { replaceCustom: true });
    const ownNext = ownR._next ? ownR._next.toString('utf8') : '';
    ok(ownR.action === 'update' && ownR.replacesCustom === true && ownNext.includes('## Hard stops that hold even before the brief is read\n\n- Never touch production data.\n')
      && ownNext.startsWith('# Lantern — guide for agents\n\nShort intro.') && !ownNext.includes('get_working_state'), '…and chosen, exactly that section is replaced; the text before and the next section stay', ownNext.slice(0, 300));
    const team = plan(folder({ 'AGENTS.md': fx('team-bullet-agents.md') }), 'AGENTS.md', 'relay');
    ok(team.action === 'none' && team.reason === 'block_custom' && team.replaceable === false, 'agentlink AGENTS.md shape: a team\'s own bullet → left, and never replaceable (no section of its own)', team);
    const ptr = plan(folder({ 'CLAUDE.md': fx('team-pointer-claude.md') }), 'CLAUDE.md', 'relay');
    ok(ptr.action === 'add', 'agentlink CLAUDE.md shape (a pointer to AGENTS.md, no calls): no section', ptr.action);
    const cur = plan(folder({ 'CLAUDE.md': AI.composeProjectSection({ domain: 'projects', project: 'harbor' }) }), 'CLAUDE.md', 'harbor');
    ok(cur.action === 'none', 'the short section itself → nothing to do');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§2  B4: one classifier — the overview, the scan and the installer agree');
  {
    const cases = [
      ['rewrapped-claude.md', 'harbor', false, 'update-ready', 'older', 'update'],
      ['domain-note-claude.md', 'beacon-yard', true, 'update-ready', 'older', 'update'],
      ['v4160-claude.md', 'quiet-notes', false, 'update-ready', 'older', 'update'],
      // v4.17.1 FIX1 (B1, A30): the person's own section is never a need: the installer has nothing to do.
      ['own-section-claude.md', 'lantern', false, 'custom', 'custom', 'none'],
    ];
    for (const [file, project, dn, overview, scanWord, action] of cases) {
      const dir = folder({ 'CLAUDE.md': fx(file) });
      const a = S.analyseInstructionText(fx(file), { domain: 'projects', project, domainNeeded: dn });
      const s = await SCAN.scanInstructions({ repo: dir, domain: 'projects', project, domainNeeded: dn, harnessesHere: ['claude-code'], io, platform: process.platform, gitFacts: async () => ({ ok: false }), gitRead: async () => ({ code: 1, stdout: '' }) });
      const p = plan(dir, 'CLAUDE.md', project, { domainNeeded: dn });
      eq(`${file}: overview "${overview}" · scan "${scanWord}" · installer "${action}"`, [a.blockState, s.files.find((f) => f.name === 'CLAUDE.md').block, p.action], [overview, scanWord, action]);
    }
    const ag = S.analyseInstructionText(fx('team-bullet-agents.md'), { domain: 'projects', project: 'relay' });
    ok(ag.blockState === 'custom' && ag.updateReady === false, 'a team\'s bullet: "custom" on the overview too (no update it could not make)');
    // The Setup check never makes the person's own section a need (R1).
    const repo = folder({ 'CLAUDE.md': fx('own-section-claude.md') });
    const r = S.collectProjectSetup({ domain: 'projects', project: 'lantern', pairs: [], machine: { ids: [] }, machineRows: [], home: HOME, repo: { path: repo, source: 'set' }, template: AI.TEMPLATE, addedTools: ['claude-code'] });
    const t = r.tools.find((x) => x.id === 'claude-code');
    ok(t && t.block.state === S.STATES.OK && t.block.word === 'your own instructions' && !r.toFix.some((f) => /^block-/.test(f.kind || '')), 'the person\'s own section: OK, "your own instructions", no to-fix line', t && t.block);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§3  B2: a link to another instruction file');
  {
    const dir = folder({ 'CLAUDE.md': fx('v4160-claude.md') });
    symlinkSync('CLAUDE.md', path.join(dir, 'AGENTS.md'));
    const s = await SCAN.scanInstructions({ repo: dir, domain: 'projects', project: 'quiet-notes', harnessesHere: ['claude-code', 'codex'], io, platform: process.platform, gitFacts: async () => ({ ok: false }), gitRead: async () => ({ code: 1, stdout: '' }) });
    const a = s.files.find((f) => f.name === 'AGENTS.md');
    ok(a.present && a.linkTo === 'CLAUDE.md' && a.block === 'older' && a.writable === false, 'AGENTS.md → CLAUDE.md: said as CLAUDE.md (its state), never written through', a);
    ok(!s.recommendation.write.includes('AGENTS.md') && s.recommendation.write.includes('CLAUDE.md'), '…the update writes CLAUDE.md once, which updates what both names read', s.recommendation);
    const out = folder({});
    writeFileSync(path.join(TMP, 'elsewhere.md'), '# elsewhere\n');
    symlinkSync(path.join(TMP, 'elsewhere.md'), path.join(out, 'AGENTS.md'));
    const s2 = await SCAN.scanInstructions({ repo: out, domain: 'projects', project: 'quiet-notes', harnessesHere: ['codex'], io, platform: process.platform, gitFacts: async () => ({ ok: false }), gitRead: async () => ({ code: 1, stdout: '' }) });
    const a2 = s2.files.find((f) => f.name === 'AGENTS.md');
    ok(a2.block === 'unreadable' && a2.reason === 'symlink_outside' && a2.writable === false, 'a link out of the folder: said (symlink_outside), never written', a2);
    const { default: _r, ...flows } = await import('../src/public/next/views/setup/flows/instructions.js');
    const rows = flows.scanRows(s, false);
    ok(rows.find((x) => x.name === 'AGENTS.md').sub.startsWith('a link to CLAUDE.md · gets the same section'), 'the flow\'s row says it in Simple', rows.find((x) => x.name === 'AGENTS.md'));
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§4  B3: a git-ignored file is kept on this computer, by the person\'s choice');
  {
    const dir = folder({ 'CLAUDE.md': fx('rewrapped-claude.md'), 'AGENTS.md': fx('rewrapped-agents.md'), '.gitignore': 'CLAUDE.md\n' });
    git(dir, 'init', '-q'); git(dir, 'add', '.gitignore', 'AGENTS.md'); git(dir, 'commit', '-qm', 'init');
    const g = await GF.gitFacts(dir, ['CLAUDE.md', 'AGENTS.md']);
    ok(g.ok && g.files['CLAUDE.md'].ignored === true && g.files['CLAUDE.md'].untracked === false && g.files['CLAUDE.md'].uncommitted === false, 'git facts: CLAUDE.md ignored (one status call, --ignored=matching)', g.files['CLAUDE.md']);
    ok(g.files['AGENTS.md'].ignored === false && g.files['AGENTS.md'].tracked === true, '…AGENTS.md tracked, not ignored');
    const rf = GF.fileRouteFact(g, 'CLAUDE.md');
    eq('its route fact is "ignored"', rf.state, 'ignored');
    const { routeOf } = await import('../src/public/next/shared/route.js');
    const w = routeOf('CLAUDE.md', rf);
    ok(w && w.words.simple === 'kept on this computer (git-ignored)' && !/repository yet/.test(w.words.simple), 'the route mark says "kept on this computer (git-ignored)", never "not in the project’s repository yet"', w && w.words);
    const s = await SCAN.scanInstructions({ repo: dir, domain: 'projects', project: 'harbor', harnessesHere: ['claude-code'], io, platform: process.platform });
    const { default: _d, ...flows } = await import('../src/public/next/views/setup/flows/instructions.js');
    ok(flows.scanRows(s, false).find((x) => x.name === 'CLAUDE.md').sub.includes('kept on this computer (git-ignored)'), 'the instructions flow says it too');
    const cur = AI.composeProjectSection({ domain: 'projects', project: 'harbor' });
    writeFileSync(path.join(dir, 'CLAUDE.md'), cur);
    writeFileSync(path.join(dir, 'AGENTS.md'), cur); git(dir, 'add', 'AGENTS.md'); git(dir, 'commit', '-qm', 'cur');
    const s2 = await SCAN.scanInstructions({ repo: dir, domain: 'projects', project: 'harbor', harnessesHere: ['claude-code'], io, platform: process.platform });
    ok(s2.a13 === 'done', 'an ignored CLAUDE.md with the current section: done on this computer (never "not committed")', s2.a13);
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§5  B7: a harness never used on this project is not a need');
  {
    const M = await import('../src/public/next/views/projects/model.js');
    const SS = await import('../src/public/next/views/setup-step.js');
    const fxd = (f) => JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'agents-setup', f), 'utf8'));
    const d = fxd('marker-missing.json');
    const t = d.tools.find((x) => x.id === 'antigravity');
    ok(!(t.saved && t.saved.at), 'SETUP: antigravity has never saved this project');
    const st = M.harnessState(t, d);
    ok(st.kind === 'off' && st.word === 'Ready to start', 'nothing missing, never saved here or anywhere: "Ready to start", off (v4.19.0 §10)', st);
    ok(!M.needsItems(d).some((it) => (it.tools || []).includes('antigravity')), '…and it names no need (Home, the sidebar and Setup count needsItems)', M.needsItems(d).map((x) => x.reason));
    const d2 = fxd('saved-only-elsewhere.json');
    const t2 = d2.tools.find((x) => x.id === 'antigravity');
    // v4.18.0 (P12): saved on another computer only — "Ready to start" (v4.19.0 §10), a quiet line, never a need here.
    ok(t2.saved && t2.saved.at && M.harnessState(t2, d2).word === 'Ready to start' && M.harnessState(t2, d2).kind === 'off', 'P12: a harness that saved this project on another computer only: "Ready to start", not a need here');
    // v4.17.1 FIX1 (B7 on the owner's real folder): the same rule for the
    // instructions step, and an earlier section that still works is never
    // "its instructions don't mention this project yet".
    const withBlock = (blk, saved) => {
      const d3 = JSON.parse(JSON.stringify(d));
      const t3 = d3.tools.find((x) => x.id === 'antigravity');
      t3.parts = { ...t3.parts, block: blk };
      t3.block = { ...t3.block, ...blk };
      if (saved) t3.saved = { state: 'ok', at: '2026-12-01T00:00:00Z', scope: 'antigravity', thisMachine: true, ownScope: true };
      return [t3, d3];
    };
    const mention = (dd) => M.needsItems(dd).filter((it) => /mention this project/.test(it.reason || ''));
    {
      const [t3, d3] = withBlock({ state: 'none', word: 'no section' }, false);
      ok(M.harnessState(t3, d3).kind === 'off' && mention(d3).length === 0, 'never saved here or anywhere, its instructions and first save left: "Not on this project", no "don\'t mention" need', [M.harnessState(t3, d3), mention(d3)]);
    }
    {
      const [t3, d3] = withBlock({ state: 'none', word: 'no section' }, true);
      ok(M.harnessState(t3, d3).kind === 'needs-you' && mention(d3).length === 1, 'CONTROL: a harness that saved this project and reads no section still needs its instructions', [M.harnessState(t3, d3), mention(d3)]);
    }
    {
      const [t3, d3] = withBlock({ state: 'optional', word: 'Update available', updateReady: true }, true);
      const blockStep = SS.toolGuideSteps(t3, d3).steps.find((x) => x.key === 'block');
      ok(blockStep && blockStep.state === 'done' && M.harnessState(t3, d3).kind === 'ready' && mention(d3).length === 0, 'an earlier section that still works ("Update available"): the instructions step is done, never "don\'t mention this project"', [blockStep && blockStep.state, M.harnessState(t3, d3).kind, mention(d3)]);
    }
    const { MARKER_WORDS } = await import('../src/public/next/shared/status.js');
    ok(MARKER_WORDS.off.includes(M.NOT_USED_HERE_WORD), 'the word is the existing "off" word (one word per state)');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§6  B5/B6: one press for every project on this computer');
  {
    const ALL = await import('../src/routes/setup-instructions-all.js');
    const EX = await import('../src/brain/setup-install/execute.js');
    const mk = (name, files, origin, track) => {
      const dir = path.join(TMP, 'repos', name);
      mkdirSync(dir, { recursive: true });
      for (const [k, v] of Object.entries(files)) writeFileSync(path.join(dir, k), v);
      git(dir, 'init', '-q');
      if (origin) git(dir, 'remote', 'add', 'origin', origin);
      if (track.length) { git(dir, 'add', ...track); git(dir, 'commit', '-qm', 'init'); }
      return dir;
    };
    const repos = {
      'projects/harbor': mk('harbor', { 'CLAUDE.md': fx('rewrapped-claude.md'), 'AGENTS.md': fx('rewrapped-agents.md'), '.gitignore': 'CLAUDE.md\n' }, 'https://github.com/owner-one/harbor.git', ['.gitignore', 'AGENTS.md']),
      'projects/beacon-yard': mk('beacon-yard', { 'CLAUDE.md': fx('domain-note-claude.md') }, 'git@github.com:team-two/beacon-yard.git', ['CLAUDE.md']),
      'projects/quiet-notes': mk('quiet-notes', { 'CLAUDE.md': fx('v4160-claude.md'), 'AGENTS.md': fx('v4160-claude.md') }, 'https://github.com/Owner-One/quiet-notes', ['CLAUDE.md', 'AGENTS.md']),
      'projects/lantern': mk('lantern', { 'CLAUDE.md': fx('own-section-claude.md') }, 'https://github.com/owner-one/lantern.git', ['CLAUDE.md']),
      'projects/relay': mk('relay', { 'AGENTS.md': fx('team-bullet-agents.md'), 'CLAUDE.md': fx('team-pointer-claude.md') }, 'https://github.com/team-two/relay.git', ['AGENTS.md', 'CLAUDE.md']),
      'projects/gone': path.join(TMP, 'repos', 'not-there'),
    };
    symlinkSync('CLAUDE.md', path.join(repos['projects/lantern'], 'AGENTS.md'));
    const state = path.join(TMP, 'install-state');
    mkdirSync(state, { recursive: true });
    const ctx = { runsFile: path.join(state, 'runs.jsonl'), backupsDir: path.join(state, 'backups'), lockFile: path.join(state, 'lock'), platform: process.platform, home: HOME };
    ALL.__setDepsForTest({ repos, listed: async () => true, backupOwner: 'owner-one', home: HOME, domainsDir: DOMAINS, platform: process.platform, ambiguous: new Map([['beacon-yard', ['projects', 'other']]]) });

    eq('owner of an https / ssh / no-.git URL', [ALL.ownerOfUrl('https://github.com/Owner-One/x'), ALL.ownerOfUrl('git@github.com:team-two/y.git'), ALL.ownerOfUrl('https://u:tok@github.com/a/b.git'), ALL.ownerOfUrl('')], ['owner-one', 'team-two', 'a', null]);
    // v4.17.1 review M2: only an origin owner that clearly differs from the Backup's is a team's.
    eq('whose: yours · team · yours (no Backup) · yours (no origin) · none', [ALL.repoOwnership({ originOwner: 'a', yourOwner: 'a', isRepo: true }), ALL.repoOwnership({ originOwner: 'b', yourOwner: 'a', isRepo: true }), ALL.repoOwnership({ originOwner: 'b', yourOwner: null, isRepo: true }), ALL.repoOwnership({ originOwner: null, yourOwner: 'a', isRepo: true }), ALL.repoOwnership({ isRepo: false })], ['yours', 'team', 'yours', 'yours', 'none']);

    const p = await ALL.planAll({});
    const P = (k) => p.projects.find((x) => `${x.domain}/${x.project}` === k);
    const F = (k, f) => (P(k).files || []).find((x) => x.name === f);
    eq('every project with a folder is in the preview, in one list', p.projects.map((x) => x.project), ['beacon-yard', 'gone', 'harbor', 'lantern', 'quiet-notes', 'relay']);
    ok(P('projects/gone').skipped === 'repo_missing', 'a folder that is gone: said, skipped');
    eq('harbor (yours): the ignored CLAUDE.md and the tracked AGENTS.md → update', [F('projects/harbor', 'CLAUDE.md').choice, F('projects/harbor', 'AGENTS.md').choice, P('projects/harbor').ownership], ['update', 'update', 'yours']);
    const by = F('projects/beacon-yard', 'CLAUDE.md');
    ok(P('projects/beacon-yard').ownership === 'team' && by.choice === 'keep' && by.left === 'team_tracked' && /team’s repository/.test(by.words.simple) && /cannot be kept on this computer only/.test(by.words.simple),
      'beacon-yard (a team\'s repository, tracked): left by default, and it says a tracked file cannot be kept on this computer only', by);
    ok(!/Words you added/.test(by.words.simple) && !/the name exists in two domains/.test(by.words.simple), '…and the domain note is not called the person\'s words (P11)', by.words.simple);
    eq('quiet-notes (yours, owner spelled with capitals): both files → update', [F('projects/quiet-notes', 'CLAUDE.md').choice, F('projects/quiet-notes', 'AGENTS.md').choice], ['update', 'update']);
    eq('lantern: the person\'s own section left, replaceable; AGENTS.md said as a link', [F('projects/lantern', 'CLAUDE.md').state, F('projects/lantern', 'CLAUDE.md').replaceable, F('projects/lantern', 'AGENTS.md').state, F('projects/lantern', 'AGENTS.md').linkTo], ['custom', true, 'link', 'CLAUDE.md']);
    eq('relay (team): its own bullet left, not replaceable; its pointer CLAUDE.md has no section', [F('projects/relay', 'AGENTS.md').state, F('projects/relay', 'AGENTS.md').replaceable, F('projects/relay', 'CLAUDE.md').state], ['custom', false, 'no-section']);
    eq('the plan writes exactly 4 files', p.items.map((x) => x.id).sort(), ['instructions:projects/harbor:AGENTS.md', 'instructions:projects/harbor:CLAUDE.md', 'instructions:projects/quiet-notes:AGENTS.md', 'instructions:projects/quiet-notes:CLAUDE.md']);
    ok(/updates 4 files in 2 projects/.test(ALL.planSummary(p.projects).simple), 'the preview\'s one line', ALL.planSummary(p.projects).simple);

    // The person chooses: update the team file, replace their own section.
    const choices = { 'projects/beacon-yard/CLAUDE.md': 'update', 'projects/lantern/CLAUDE.md': 'replace' };
    const p2 = await ALL.planAll(choices);
    eq('chosen: 6 writes', p2.items.length, 6);
    const files = p2.items.map((x) => x.file);
    const before = Object.fromEntries(files.map((f) => [f, readFileSync(f)]));
    const out = await EX.applyItems(async () => (await ALL.planAll(choices)).items, ctx, { kind: 'instructions', all: true });
    ok(out.ok && out.runId && out.results.every((r) => r.outcome === 'written' && r.backup), 'ONE run: every file written, each with its copy first', out.results.map((r) => r.outcome));
    const runs = readFileSync(ctx.runsFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    ok(new Set(runs.map((r) => r.runId)).size === 1, 'ONE run id in the run log');
    const again = await ALL.planAll(choices);
    ok(again.items.length === 0 && again.projects.every((x) => x.files.every((f) => f.state !== 'older')), 'afterwards nothing is left to update');
    ok(readFileSync(path.join(repos['projects/lantern'], 'AGENTS.md'), 'utf8').includes('Make your first action of every session'), 'lantern\'s AGENTS.md link now reads the short section too');
    const cs = ALL.commitSummary(p2.projects, out.results);
    ok(cs && cs.count === 4 && cs.words.simple === '4 projects have changes to commit' && cs.action === 'Let my agent commit them' && cs.projects.find((x) => x.project === 'harbor').files.join() === 'AGENTS.md', 'B6: ONE line — 4 projects have changes to commit (harbor\'s ignored CLAUDE.md is not one)', cs);
    ok(/harbor: AGENTS\.md\n/.test(cs.prompt) && !/harbor: CLAUDE\.md/.test(cs.prompt) && /quiet-notes: CLAUDE\.md and AGENTS\.md/.test(cs.prompt) && /git commit -m "[^"]+" -- <files>/.test(cs.prompt), '…with one prompt for an agent: each folder, only the files named', cs.prompt);
    ok(git(repos['projects/harbor'], 'log', '--oneline').trim().split('\n').length === 1, 'the app committed nothing');
    // ONE Undo.
    const u = EX.planUndo(out.runId, ctx);
    ok(u.ok && u.items.length === 6, 'one Undo covers all six files', u.reason);
    const uo = await EX.executeUndo(out.runId, ctx);
    ok(uo.ok && uo.complete, 'the Undo ran, complete');
    ok(files.every((f) => readFileSync(f).equals(before[f])), 'every file byte for byte as before');

    // A file changed after the preview is never written over (through the route).
    const express = (await import('express')).default;
    const R = (await import('../src/routes/setup-instructions-all.js')).default;
    ALL.__setDepsForTest({ repos, listed: async () => true, backupOwner: 'owner-one', home: HOME, domainsDir: DOMAINS, platform: process.platform, ambiguous: new Map([['beacon-yard', ['projects', 'other']]]), ctx, refresh: async () => {}, undoAnswer: async () => ({ ok: true, words: null }) });
    const app = express();
    app.use(express.json());
    app.use('/api/setup/instructions-all', R);
    const server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    const port = server.address().port;
    const call = async (url, body, origin = `http://127.0.0.1:${port}`) => {
      const res = await fetch(`http://127.0.0.1:${port}${url}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) });
      return { status: res.status, body: await res.json().catch(() => ({})) };
    };
    try {
      const pr = await call('/api/setup/instructions-all/plan', {});
      ok(pr.status === 200 && typeof pr.body.token === 'string' && pr.body.projects.length === 6 && /One Undo/.test(pr.body.backupWords) && /never commits/.test(pr.body.repoWords), 'POST /plan: the preview, a token, the copy and no-commit words', pr.body.summary);
      ok(!JSON.stringify(pr.body).includes('_next') && !JSON.stringify(pr.body).includes(TMP), 'the preview carries no bytes to write and no absolute path', JSON.stringify(pr.body).slice(0, 200));
      const foreign = await call('/api/setup/instructions-all/plan', {}, 'http://evil.example');
      ok(foreign.status === 403, 'another site\'s page cannot ask for it (origin refused)', foreign.status);
      const badChoice = await call('/api/setup/instructions-all/plan', { choices: { '../x/CLAUDE.md': 'update' } });
      ok(badChoice.status === 400, 'a choice that names no project file is refused', badChoice.body);
      const qn = path.join(repos['projects/quiet-notes'], 'CLAUDE.md');
      const moved = readFileSync(qn, 'utf8') + '\nA line added after the preview.\n';
      writeFileSync(qn, moved);
      const ap = await call('/api/setup/instructions-all/apply', { token: pr.body.token });
      ok(ap.status === 409 && ap.body.reason === 'plan_changed', 'a file changed after the preview → plan_changed, nothing written', ap.body);
      ok(readFileSync(qn, 'utf8') === moved && readFileSync(path.join(repos['projects/harbor'], 'AGENTS.md'), 'utf8') === fx('rewrapped-agents.md'), '…not even the files that did not change');
      const pr2 = await call('/api/setup/instructions-all/plan', {});
      const ap2 = await call('/api/setup/instructions-all/apply', { token: pr2.body.token });
      ok(ap2.status === 200 && ap2.body.runId && ap2.body.commit && ap2.body.commit.count === 2 && /One Undo/.test(ap2.body.undoWords.simple), 'POST /apply: one run, "2 projects have changes to commit", one Undo', ap2.body.commit && ap2.body.commit.words);
      const reuse = await call('/api/setup/instructions-all/apply', { token: pr2.body.token });
      ok(reuse.status === 409, 'a token is used once', reuse.body);
    } finally { server.close(); }
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§7  R4/A30: get_project_context delivers the full instructions');
  {
    for (const d of ['projects']) {
      mkdirSync(path.join(DOMAINS, d, 'wiki', 'entities'), { recursive: true });
      writeFileSync(path.join(DOMAINS, d, 'CLAUDE.md'), `# ${d}\n`);
      writeFileSync(path.join(DOMAINS, d, 'wiki', 'index.md'), '# Index\n');
    }
    const ws = await import('../src/brain/working-state.js');
    const c = await ws.createProject('projects', 'widget', {});
    ok(c.ok !== false, 'SETUP: a project', c);
    const MCP = await import('../mcp/tools/working-state.js');
    const r = await MCP.getProjectContextHandler({ project: 'widget', domain: 'projects' }, null);
    ok(r.ok && r.agent_instructions && r.agent_instructions.text === AI.agentInstructionsFor({ domain: 'projects', project: 'widget' }), 'the reply carries agent_instructions: the four measured paragraphs for this project', r.agent_instructions && r.agent_instructions.text.slice(0, 120));
    const keys = Object.keys(r);
    ok(keys.indexOf('agent_instructions') < keys.indexOf('current') || !('current' in r), '…before the recorded data it frames', keys);
    ok(/save_working_state/.test(r.agent_instructions.text) && /"claude-code" for Claude Code/.test(r.agent_instructions.text) && !AI.stopsAntigravity(r.agent_instructions.text), '…with the save rules, and nothing Antigravity refuses');
    ok(AI.SECTION_TEMPLATE.includes('Follow the agent instructions it\nreturns'), 'and the short section in the file says to follow what it returns');
  }

  // ═══════════════════════════════════════════════════════════════════════
  section('§8  Setup plan walks each domain state/ once per plan');
  {
    const ALL = await import('../src/routes/setup-instructions-all.js');
    const ws = await import('../src/brain/working-state.js');
    const names = ['alpha', 'beta', 'gamma'];
    const walkRepos = {};
    for (const p of names) {
      const c = await ws.createProject('projects', p, {});
      ok(c.ok !== false, `SETUP: project ${p}`, c);
      walkRepos[`projects/${p}`] = folder({ 'CLAUDE.md': AI.composeProjectSection({ domain: 'projects', project: p }) });
    }
    ALL.__setDepsForTest({
      repos: walkRepos, backupOwner: 'owner-one', home: HOME, domainsDir: DOMAINS,
      platform: process.platform, ambiguous: new Map(), gitFacts: async () => ({ ok: false }),
    });
    const stateDir = path.resolve(ws.stateRoot('projects'));
    const origReaddir = fsp.readdir;
    let walks = 0;
    fsp.readdir = function (...a) {
      if (path.resolve(String(a[0])) === stateDir) walks++;
      return origReaddir.apply(this, a);
    };
    syncBuiltinESMExports();
    try {
      const p1 = await ALL.planAll({});
      eq('plan lists all 3 projects in the domain', p1.projects.map((x) => x.project), names);
      eq('one planAll walks projects/state once (not once per project)', walks, 1);
      walks = 0;
      const p2 = await ALL.planAll({});
      eq('second planAll still lists all 3 projects', p2.projects.map((x) => x.project), names);
      eq('second planAll walks projects/state again (map does not outlive one plan)', walks, 1);
    } finally {
      fsp.readdir = origReaddir;
      syncBuiltinESMExports();
      ALL.__setDepsForTest({});
    }
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${failed ? '✗' : '✓'} test-instructions-short-section: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
