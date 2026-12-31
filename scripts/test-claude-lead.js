#!/usr/bin/env node
/**
 * test-claude-lead.js — OFFLINE. CLAUDE.md as a one-line `@AGENTS.md` lead:
 *
 *   §1 fresh folder: claude-code only, claude-desktop only, antigravity only,
 *      claude-code + antigravity, claude-desktop + antigravity; Simple and Pro
 *      preview words; no claude_code_stops_reading_agents_md warning
 *   §2 already-broken project (AGENTS.md + .curator-project written by the
 *      app's writers, no CLAUDE.md): repaired with one press through the
 *      existing instructions flow (views/setup/flows/instructions.js); outcome
 *      wording; antigravity-only leaves CLAUDE.md absent with no warning
 *   §3 existing CLAUDE.md cases: own text (appends @AGENTS.md keeping every
 *      byte; Undo returns exact bytes); old full Curator section (updates
 *      section, never removes it; Undo returns exact bytes); symlink to
 *      AGENTS.md (nothing to write, no warning)
 *   §4 planAll ("all projects in one press") treats CLAUDE.md holding only
 *      `@AGENTS.md` as up to date; keepLocal hides the new CLAUDE.md in
 *      .git/info/exclude and Undo restores cleanly
 *   §5 general invariant over all states and harness sets: no instructions
 *      warning exists (setup-check + left.js instructionsNeed) whose plan has
 *      nothing to write, and applying the plan clears every instructions warning
 *   §9 to §12 the second reading: a pointer only to a file that holds the section; put away and
 *      other computers; a press that writes or says why; .claude/CLAUDE.md that has the section
 */
import './test-helpers/format-globals.js';
import { makeWorld, counter, snapshotReal, realHomeProblems } from './test-helpers/setup-install-world.js';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}

process.env.CURATOR_NO_OPEN = '1';
const REAL = snapshotReal();
const W = makeWorld('claude-lead');
const { ok, eq, section, done } = counter();
const DOM = path.join(W.TMP, 'domains');
mkdirSync(DOM, { recursive: true });

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const M = await import('../src/brain/mcp-install.js');
M.__setPlatformOverride('darwin');
const WS = await import('../src/brain/working-state.js');
const SC = await import('../src/brain/setup-install/instructions-scan.js');
const SW = await import('../src/brain/setup-install/section-write.js');
const { defaultIO } = await import('../src/brain/setup-install/common.js');
const { planSetup, applySetup, planUndo, executeUndo } = await import('../src/brain/setup-install/index.js');
const CHK = await import('../src/brain/setup-check.js');
const AI = await import('../src/public/next/shared/agent-instructions.js');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const ALL = await import('../src/routes/setup-instructions-all.js');
const LEFT = await import('../src/public/next/views/setup/left.js');
const WIDE = await import('../src/public/next/views/setup/wide.js');
const TREE = await import('../src/public/next/views/setup/tree.js');
const ITEMS = await import('../src/public/next/views/setup/items.js');
const HM = await import('../src/public/next/views/home/model.js');
const { flow: instrFlow, instructionsOutcome } = await import('../src/public/next/views/setup/flows/instructions.js');
const PM = await import('../src/public/next/views/projects/model.js');
const express = (await import('express')).default;

const io = defaultIO();
const D = 'proj';
const PJ = 'lead-app';
const CURRENT = AI.composeProjectSection({ domain: D, project: PJ });
const OLDER = SW.knownCompositions({ domain: D, project: PJ }).find((c) => !c.current).text;
const LAUNCH = { command: '/app/node', args: [] };

mkdirSync(path.join(DOM, D, 'wiki'), { recursive: true });
writeFileSync(path.join(DOM, D, 'CLAUDE.md'), '# proj\n');
await WS.createProject(D, PJ, {});

const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@t',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@t',
};
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).trim();

let seq = 0;
function makeDir(files = {}) {
  const dir = path.join(W.TMP, `dir-${++seq}`);
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    const abs = path.join(dir, name);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

function makeGitRepo(files = {}) {
  const dir = makeDir(files);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', 'init');
  return dir;
}

/** Build a broken project (AGENTS.md + .curator-project, no CLAUDE.md) using the app's own writers. */
async function makeBrokenByWriters() {
  const dir = makeDir();
  cfg.setProjectRepo(D, PJ, dir);
  setDetected(['antigravity']);
  const inp = await R.buildSetupInput({ harnesses: ['antigravity'], role: 'build', domain: D, project: PJ, parts: ['instructions'] });
  const pl = planSetup(inp);
  await applySetup(inp, R.installerCtx(), { expectBasis: pl.basis });
  return dir;
}

function setDetected(harnesses) {
  const det = Object.fromEntries(harnesses.map((h) => [h, true]));
  R.__setSetupDeps({
    launch: { launch: LAUNCH, launcherState: { required: false, present: true, message: null } },
    clis: { checked: true, byBin: {} },
    detected: det,
    usage: { used: {}, started: {} },
    presence: { here: [] },
    machineRows: [],
    env: {},
  });
}

const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);
app.use('/api/setup/connect', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const PORT = server.address().port;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const post = async (u, body) => {
  const res = await fetch(`${ORIGIN}/api/setup/connect${u}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', Origin: ORIGIN },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

try {
  // ─────────────────────────────────────────────────────────────────────
  section('§1 fresh folder with each harness set (Simple & Pro preview words)');
  {
    // 1a. claude-code only → CLAUDE.md gets full section, no AGENTS.md
    const rCC = makeDir();
    cfg.setProjectRepo(D, PJ, rCC);
    setDetected(['claude-code']);
    const inCC = await R.buildSetupInput({ harnesses: ['claude-code'], role: 'build', domain: D, project: PJ, parts: ['instructions'] });
    const plCC = planSetup(inCC);
    await applySetup(inCC, R.installerCtx(), { expectBasis: plCC.basis });
    eq('claude-code only: CLAUDE.md gets the full section, no AGENTS.md', [existsSync(path.join(rCC, 'AGENTS.md')), readFileSync(path.join(rCC, 'CLAUDE.md'), 'utf8')], [false, CURRENT]);

    // 1b. claude-desktop only → CLAUDE.md gets full section, no AGENTS.md
    const rCD = makeDir();
    cfg.setProjectRepo(D, PJ, rCD);
    setDetected(['claude-desktop']);
    const inCD = await R.buildSetupInput({ harnesses: ['claude-desktop'], role: 'build', domain: D, project: PJ, parts: ['instructions'] });
    const plCD = planSetup(inCD);
    await applySetup(inCD, R.installerCtx(), { expectBasis: plCD.basis });
    eq('claude-desktop only: CLAUDE.md gets the full section, no AGENTS.md', [existsSync(path.join(rCD, 'AGENTS.md')), readFileSync(path.join(rCD, 'CLAUDE.md'), 'utf8')], [false, CURRENT]);

    // 1c. antigravity only → AGENTS.md gets full section, NO CLAUDE.md, no warning
    const rAG = makeDir();
    cfg.setProjectRepo(D, PJ, rAG);
    setDetected(['antigravity']);
    const inAG = await R.buildSetupInput({ harnesses: ['antigravity'], role: 'build', domain: D, project: PJ, parts: ['instructions'] });
    const plAG = planSetup(inAG);
    await applySetup(inAG, R.installerCtx(), { expectBasis: plAG.basis });
    eq('antigravity only: AGENTS.md gets section, no CLAUDE.md written', [existsSync(path.join(rAG, 'CLAUDE.md')), readFileSync(path.join(rAG, 'AGENTS.md'), 'utf8')], [false, CURRENT]);

    // 1d. claude-code + antigravity → AGENTS.md full section + CLAUDE.md `@AGENTS.md\n`
    const rBoth = makeDir();
    cfg.setProjectRepo(D, PJ, rBoth);
    setDetected(['claude-code', 'antigravity']);
    const scBoth = await post('/instructions/scan', { domain: D, project: PJ });
    eq('claude-code + antigravity scan: create-with-lead, AGENTS.md + CLAUDE.md, no warning', [scBoth.body.recommendation.rule, scBoth.body.recommendation.create, scBoth.body.recommendation.warn], ['create-with-lead', ['AGENTS.md', 'CLAUDE.md'], null]);
    ok('scan why (Simple & Pro) says CLAUDE.md gets one line pointing to AGENTS.md', /one line that points to AGENTS\.md/.test(scBoth.body.recommendation.why.simple) && /@AGENTS\.md/.test(scBoth.body.recommendation.why.pro), scBoth.body.recommendation.why);
    const inBoth = await R.buildSetupInput({ harnesses: ['antigravity'], role: 'build', domain: D, project: PJ, parts: ['instructions'] });
    const plBoth = planSetup(inBoth);
    const clItem = plBoth.items.find((i) => i.id === 'instructions:CLAUDE.md');
    ok('preview words (Simple & Pro) for lead CLAUDE.md say one line pointing to AGENTS.md, not The Curator\'s section',
      clItem && clItem.leadTo === 'AGENTS.md' && /one line that points to AGENTS\.md/.test(clItem.words.simple) && !/Curator's section/.test(clItem.words.simple) && /@AGENTS\.md/.test(clItem.words.pro),
      clItem && clItem.words);
    await applySetup(inBoth, R.installerCtx(), { expectBasis: plBoth.basis });
    eq('claude-code + antigravity: AGENTS.md = section, CLAUDE.md = @AGENTS.md\\n', [readFileSync(path.join(rBoth, 'AGENTS.md'), 'utf8'), readFileSync(path.join(rBoth, 'CLAUDE.md'), 'utf8')], [CURRENT, '@AGENTS.md\n']);

    // 1e. claude-desktop + antigravity → AGENTS.md full section + CLAUDE.md `@AGENTS.md\n`
    const rDesk = makeDir();
    cfg.setProjectRepo(D, PJ, rDesk);
    setDetected(['claude-desktop', 'antigravity']);
    const inDesk = await R.buildSetupInput({ harnesses: ['antigravity'], role: 'build', domain: D, project: PJ, parts: ['instructions'] });
    const plDesk = planSetup(inDesk);
    await applySetup(inDesk, R.installerCtx(), { expectBasis: plDesk.basis });
    eq('claude-desktop + antigravity: AGENTS.md = section, CLAUDE.md = @AGENTS.md\\n', [readFileSync(path.join(rDesk, 'AGENTS.md'), 'utf8'), readFileSync(path.join(rDesk, 'CLAUDE.md'), 'utf8')], [CURRENT, '@AGENTS.md\n']);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§2 already-broken project (AGENTS.md + .curator-project, no CLAUDE.md) repaired in one press');
  {
    for (const harnesses of [['claude-code'], ['claude-desktop'], ['claude-code', 'antigravity']]) {
      const tag = harnesses.join('+');
      const dir = await makeBrokenByWriters();
      const agentsBefore = readFileSync(path.join(dir, 'AGENTS.md'), 'utf8');
      cfg.setProjectRepo(D, PJ, dir);
      setDetected(harnesses);

      // Drive the real instructions flow in card mode against the real HTTP server
      const changedEvents = [];
      const fakeApi = {
        post: async (url, body) => (await post(url.replace('/api/setup/connect', ''), body)).body,
        render() {},
        focus() { return false; },
        changed(d) { changedEvents.push(d); },
        copy: async () => true,
        overview: () => null,
      };
      const st = instrFlow.init({ args: { domain: D, project: PJ, card: true } });
      await instrFlow.load(st, fakeApi);
      ok(`${tag}: card flow auto-plans CLAUDE.md lead (step 2, writes: true, not "Nothing would change")`,
        st.step === 2 && st.plan && st.plan.writes === true && !instrFlow.settled(st),
        { step: st.step, writes: st.plan && st.plan.writes, error: st.planError });
      const htmlSimple = instrFlow.html(st, { pro: false });
      const htmlPro = instrFlow.html(st, { pro: true });
      ok(`${tag}: card preview in Simple & Pro shows lead wording and not "Nothing would change"`,
        /one line that points to AGENTS\.md/.test(htmlSimple) && !/Nothing would change/.test(htmlSimple) && !/Nothing would change/.test(htmlPro),
        htmlSimple.slice(0, 300));
      await instrFlow.press('apply', null, st, fakeApi);
      eq(`${tag}: one press creates CLAUDE.md = @AGENTS.md\\n and keeps AGENTS.md byte-identical`,
        [readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8'), readFileSync(path.join(dir, 'AGENTS.md'), 'utf8')],
        ['@AGENTS.md\n', agentsBefore]);
      ok(`${tag}: outcome says CLAUDE.md points to AGENTS.md (not "The Curator's section") and fires changed`,
        st.outcome && /one line that points to AGENTS\.md/.test(st.outcome.text) && !/Curator’s section/.test(st.outcome.text) && changedEvents.length === 1,
        st.outcome);
    }

    // Antigravity only on the same folder: no CLAUDE.md written, no warning
    const dirAG = await makeBrokenByWriters();
    cfg.setProjectRepo(D, PJ, dirAG);
    setDetected(['antigravity']);
    const scAG = await post('/instructions/scan', { domain: D, project: PJ });
    eq('antigravity only on AGENTS.md + .curator-project: nothing to write or create, a13 done',
      [scAG.body.recommendation.write, scAG.body.recommendation.create, scAG.body.a13, existsSync(path.join(dirAG, 'CLAUDE.md'))],
      [[], [], SC.A13.DONE, false]);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§3 existing CLAUDE.md: own text, old full section, symlink to AGENTS.md, Undo');
  {
    // 3a. Existing CLAUDE.md with own text (no Curator section) beside AGENTS.md
    const ownText = '# Team rules\r\nKeep commits small.\r\n';
    const rOwn = await makeBrokenByWriters();
    writeFileSync(path.join(rOwn, 'CLAUDE.md'), ownText);
    cfg.setProjectRepo(D, PJ, rOwn);
    setDetected(['claude-code', 'antigravity']);
    const pOwn = await post('/instructions/plan', { domain: D, project: PJ, files: ['CLAUDE.md'] });
    const itOwn = pOwn.body.items.find((i) => i.id === 'instructions:CLAUDE.md');
    ok('own text: preview adds one line pointing to AGENTS.md (never full section) and no conflict warning',
      pOwn.status === 200 && pOwn.body.writes === true && itOwn.leadTo === 'AGENTS.md' && /one line that points to AGENTS\.md/.test(itOwn.words.simple) && /@AGENTS\.md/.test(itOwn.words.pro) && !pOwn.body.warn,
      pOwn.body);
    const aOwn = await post('/instructions/apply', { token: pOwn.body.token });
    const afterOwn = readFileSync(path.join(rOwn, 'CLAUDE.md'), 'utf8');
    ok('own text: every existing byte kept, only @AGENTS.md appended (CRLF preserved)',
      aOwn.status === 200 && afterOwn.startsWith(ownText) && afterOwn === `${ownText}\r\n@AGENTS.md\r\n` && !afterOwn.includes('working state lives in The Curator'),
      JSON.stringify(afterOwn));
    const upOwn = await post('/undo-plan', { runId: aOwn.body.runId });
    const udOwn = await post('/undo', { token: upOwn.body.token });
    eq('own text: Undo returns the exact original bytes', [udOwn.body.ok, readFileSync(path.join(rOwn, 'CLAUDE.md'), 'utf8')], [true, ownText]);

    // 3b. Existing CLAUDE.md with an old full Curator section beside AGENTS.md
    const oldClaude = `# Notes\n\n${OLDER}\n# Footer\n`;
    const rOld = await makeBrokenByWriters();
    writeFileSync(path.join(rOld, 'CLAUDE.md'), oldClaude);
    cfg.setProjectRepo(D, PJ, rOld);
    setDetected(['claude-code', 'antigravity']);
    const pOld = await post('/instructions/plan', { domain: D, project: PJ, files: ['CLAUDE.md'] });
    const itOld = pOld.body.items.find((i) => i.id === 'instructions:CLAUDE.md');
    ok('old full section: updates the section (action update, not a lead)',
      pOld.status === 200 && itOld && itOld.action === 'update' && !itOld.leadTo && /replace The Curator's section/.test(itOld.words.simple),
      itOld);
    const aOld = await post('/instructions/apply', { token: pOld.body.token });
    const afterOld = readFileSync(path.join(rOld, 'CLAUDE.md'), 'utf8');
    ok('old full section: section updated, surrounding text kept, never removed',
      aOld.status === 200 && afterOld.includes('# Notes') && afterOld.includes('# Footer') && afterOld.includes('working state lives in The Curator') && !afterOld.includes('@AGENTS.md'),
      afterOld);
    const upOld = await post('/undo-plan', { runId: aOld.body.runId });
    const udOld = await post('/undo', { token: upOld.body.token });
    eq('old full section: Undo returns the exact original bytes', [udOld.body.ok, readFileSync(path.join(rOld, 'CLAUDE.md'), 'utf8')], [true, oldClaude]);

    // 3c. CLAUDE.md as a symlink to AGENTS.md
    const rSym = await makeBrokenByWriters();
    symlinkSync('AGENTS.md', path.join(rSym, 'CLAUDE.md'));
    cfg.setProjectRepo(D, PJ, rSym);
    setDetected(['claude-code', 'claude-desktop', 'antigravity']);
    const scSym = await post('/instructions/scan', { domain: D, project: PJ });
    eq('symlink CLAUDE.md -> AGENTS.md: nothing to write or create, no warning',
      [scSym.body.recommendation.write, scSym.body.recommendation.create, scSym.body.recommendation.warn],
      [[], [], null]);
    const inSym = await R.buildSetupInput({ harnesses: ['claude-code', 'claude-desktop'], role: 'build', domain: D, project: PJ, parts: ['instructions'] });
    const plSym = planSetup(inSym);
    eq('symlink CLAUDE.md -> AGENTS.md: plan has nothing to write', plSym.writes, false);
    const chkSym = CHK.collectProjectSetup({
      domain: D, project: PJ, pairs: [],
      machine: { ids: ['m1'], installIds: ['1'], installs: [] },
      machineRows: [], home: W.HOME,
      repo: { path: rSym, source: 'set', exists: true },
      marker: { present: true, line: `${D}/${PJ}`, namesThis: true },
      template: AI.TEMPLATE,
      addedTools: ['claude-code', 'claude-desktop', 'antigravity'],
    });
    eq('symlink CLAUDE.md -> AGENTS.md: no instructions warning in setup-check', chkSym.toFix.filter((f) => /^block-/.test(f.kind || '')), []);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§4 planAll treats @AGENTS.md as up to date; keepLocal hides new CLAUDE.md');
  {
    const rAll = await makeBrokenByWriters();
    writeFileSync(path.join(rAll, 'CLAUDE.md'), '@AGENTS.md\n');
    ALL.__setDepsForTest({
      repos: { [`${D}/${PJ}`]: rAll },
      listed: async () => true,
      backupOwner: null,
      domainsDir: DOM,
      home: W.HOME,
      platform: 'darwin',
    });
    const pa = await ALL.planAll();
    const row = pa.projects.find((p) => p.domain === D && p.project === PJ);
    const cf = row && row.files.find((f) => f.name === 'CLAUDE.md');
    eq('planAll: CLAUDE.md holding @AGENTS.md counts as current with importedFrom AGENTS.md and 0 items to write',
      [cf && cf.state, cf && cf.importedFrom, pa.items.length],
      ['current', 'AGENTS.md', 0]);
    ALL.__setDepsForTest(null);

    // keepLocal with claude-code + antigravity in a real git repo
    const rGit = makeGitRepo({ 'README.md': '# app\n' });
    cfg.setProjectRepo(D, PJ, rGit);
    setDetected(['claude-code', 'antigravity']);
    const pk = await post('/instructions/plan', { domain: D, project: PJ, files: ['AGENTS.md', 'CLAUDE.md'], keepLocal: true });
    const exItem = pk.body.items.find((i) => i.part === 'exclude');
    ok('keepLocal: exclude item lists AGENTS.md, CLAUDE.md and .curator-project',
      pk.status === 200 && exItem && exItem.names.includes('AGENTS.md') && exItem.names.includes('CLAUDE.md') && exItem.names.includes('.curator-project'),
      exItem);
    const ak = await post('/instructions/apply', { token: pk.body.token });
    const exText = readFileSync(path.join(rGit, '.git', 'info', 'exclude'), 'utf8');
    eq('keepLocal applied: CLAUDE.md = @AGENTS.md\\n, git status clean, exclude has /CLAUDE.md',
      [ak.status, readFileSync(path.join(rGit, 'CLAUDE.md'), 'utf8'), git(rGit, 'status', '--porcelain'), exText.includes('/CLAUDE.md')],
      [200, '@AGENTS.md\n', '', true]);
    const upk = await post('/undo-plan', { runId: ak.body.runId });
    const udk = await post('/undo', { token: upk.body.token });
    eq('keepLocal Undo: removes CLAUDE.md, AGENTS.md, .curator-project and restores exclude',
      [udk.body.ok, existsSync(path.join(rGit, 'CLAUDE.md')), existsSync(path.join(rGit, 'AGENTS.md')), readFileSync(path.join(rGit, '.git', 'info', 'exclude'), 'utf8').includes('/CLAUDE.md')],
      [true, false, false, false]);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§5 general invariant: no instructions warning whose plan has nothing to write');
  {
    const harnessSets = [
      ['claude-code'],
      ['claude-desktop'],
      ['antigravity'],
      ['claude-code', 'antigravity'],
      ['claude-desktop', 'antigravity'],
    ];
    const builders = [
      ['empty', () => makeDir()],
      ['agents-and-marker-only', () => makeBrokenByWriters()],
      ['agents-plus-lead', async () => { const d = await makeBrokenByWriters(); writeFileSync(path.join(d, 'CLAUDE.md'), '@AGENTS.md\n'); return d; }],
      ['agents-plus-own-claude', async () => { const d = await makeBrokenByWriters(); writeFileSync(path.join(d, 'CLAUDE.md'), '# My notes\n'); return d; }],
      ['agents-plus-old-claude', async () => { const d = await makeBrokenByWriters(); writeFileSync(path.join(d, 'CLAUDE.md'), `# Notes\n\n${OLDER}`); return d; }],
      ['agents-plus-symlink', async () => { const d = await makeBrokenByWriters(); symlinkSync('AGENTS.md', path.join(d, 'CLAUDE.md')); return d; }],
      ['own-claude-only', () => makeDir({ 'CLAUDE.md': '# My notes\n', '.curator-project': `${D}/${PJ}\n` })],
      ['current-claude-only', () => makeDir({ 'CLAUDE.md': CURRENT, '.curator-project': `${D}/${PJ}\n` })],
    ];

    const checkWarnings = async (dir, harnesses) => {
      const chk = CHK.collectProjectSetup({
        domain: D, project: PJ, pairs: [],
        machine: { ids: ['m1'], installIds: ['1'], installs: [] },
        machineRows: [], home: W.HOME,
        repo: { path: dir, source: 'set', exists: true },
        marker: { present: existsSync(path.join(dir, '.curator-project')), line: `${D}/${PJ}`, namesThis: true },
        template: AI.TEMPLATE,
        addedTools: harnesses,
      });
      ALL.__setDepsForTest({
        repos: { [`${D}/${PJ}`]: dir },
        listed: async () => true,
        backupOwner: null,
        domainsDir: DOM,
        home: W.HOME,
        platform: 'darwin',
      });
      const pa = await ALL.planAll();
      ALL.__setDepsForTest(null);
      const row = pa.projects.find((p) => p.domain === D && p.project === PJ);
      const states = row ? row.files : [];
      const blockFixes = chk.toFix.filter((f) => /^block-/.test(f.kind || ''));
      const needs = blockFixes.map((f) => ({ cls: 'instructions', tool: f.tool }));
      const leftNeed = LEFT.instructionsNeed(needs, states);
      return { blockFixes, leftNeed };
    };

    for (const [stateName, build] of builders) {
      for (const harnesses of harnessSets) {
        const label = `${stateName} [${harnesses.join('+')}]`;
        const dir = await build();
        cfg.setProjectRepo(D, PJ, dir);
        setDetected(harnesses);
        const before = await checkWarnings(dir, harnesses);
        const hasWarning = before.blockFixes.length > 0 || !!before.leftNeed;
        if (hasWarning) {
          const sc = await post('/instructions/scan', { domain: D, project: PJ });
          const recFiles = [...new Set([...(sc.body.recommendation.write || []), ...(sc.body.recommendation.create || [])])];
          const inp = await R.buildSetupInput({ harnesses, role: 'build', domain: D, project: PJ, parts: ['instructions'] });
          const pl = planSetup(inp);
          ok(`${label}: warning has a non-empty fix (scan recommends files and plan writes)`,
            recFiles.length > 0 && pl.writes === true,
            { blockFixes: before.blockFixes.map((x) => `${x.tool}:${x.file}`), leftNeed: before.leftNeed && before.leftNeed.sentence, recFiles, writes: pl.writes });
          const ap = await applySetup(inp, R.installerCtx(), { expectBasis: pl.basis });
          ok(`${label}: apply succeeds and clears all instructions warnings`,
            ap.ok === true,
            ap);
          const after = await checkWarnings(dir, harnesses);
          eq(`${label}: zero instructions warnings after apply`,
            [after.blockFixes.length, after.leftNeed],
            [0, null]);
        } else {
          // Verify no false conflict warning either
          eq(`${label}: no instructions warning`, [before.blockFixes.length, before.leftNeed], [0, null]);
        }
      }
    }
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§6 outcome helper directly');
  {
    const oLeadOnly = instructionsOutcome([{ part: 'instructions', fileName: 'CLAUDE.md', outcome: 'created', leadTo: 'AGENTS.md' }], false);
    ok('lead-only outcome says one line pointing to AGENTS.md', /one line that points to AGENTS\.md/.test(oLeadOnly.text) && !/section/.test(oLeadOnly.text), oLeadOnly);
    const oBoth = instructionsOutcome([
      { part: 'instructions', fileName: 'AGENTS.md', outcome: 'created' },
      { part: 'instructions', fileName: 'CLAUDE.md', outcome: 'created', leadTo: 'AGENTS.md' },
    ], false);
    ok('section + lead outcome names both truthfully', /Curator’s section/.test(oBoth.text) && /CLAUDE\.md now points to AGENTS\.md/.test(oBoth.text), oBoth);
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§7 Fault A: idle broken project (AGENTS.md + .curator-project, never used)');
  {
    // Add one wiki page so Your brain is ready and Home/Setup start counts stay at 0.
    mkdirSync(path.join(DOM, D, 'wiki', 'entities'), { recursive: true });
    writeFileSync(path.join(DOM, D, 'wiki', 'entities', 'seed.md'), '# Seed\n');

    const idleDir = await makeBrokenByWriters();
    cfg.setProjectRepo(D, PJ, idleDir);
    const get = async (urlPath) => {
      const res = await fetch(`${ORIGIN}/api/setup/connect${urlPath}`);
      return { status: res.status, body: await res.json() };
    };
    const mkRow = (id, label) => ({
      id, label,
      bridge: { state: 'ok' },
      skills: { state: 'ok', installed: [{ skill: 'my-curator', status: 'current' }, { skill: 'curator-continuity', status: 'current' }] },
      files: [{ present: true, via: 'own' }],
      instructionNames: id === 'claude-code' || id === 'claude-desktop' ? ['CLAUDE.md'] : ['AGENTS.md'],
      configured: true,
    });
    const setWorld = (rows) => {
      R.__setSetupDeps({
        launch: { launch: LAUNCH, launcherState: { required: false, present: true, message: null } },
        clis: { checked: true, byBin: {} },
        detected: Object.fromEntries(rows.map((r) => [r.id, true])),
        usage: { used: {}, started: {} },
        sessions: [],
        presence: { here: [] },
        machineRows: rows,
        envKey: true,
        computer: { name: 'Mac mini', named: true, platform: 'darwin' },
        backup: { configured: false, computers: [] },
        projectUse: { [`${D}/${PJ}`]: false },
        needs: { ok: true, computing: false, projects: [{ domain: D, slug: PJ, needs: [], checkedAt: new Date().toISOString(), inUse: false }] },
        snoozes: [],
        env: {},
      });
    };

    // World: Claude Code + Claude app + Antigravity connected, project never used.
    setWorld([mkRow('claude-code', 'Claude Code'), mkRow('claude-desktop', 'Claude app'), mkRow('antigravity', 'Antigravity')]);
    const ovBoth = (await get('/overview')).body;
    const itemBoth = (await get(`/item?id=${encodeURIComponent(`project:${D}/${PJ}`)}`)).body;
    const abBoth = ovBoth.sections.find((s) => s.id === 'agents-brain');
    const pItemBoth = [...(abBoth.items || []), ...((abBoth.fold && abBoth.fold.items) || []), ...(abBoth.rest || [])].find((i) => i.id === `project:${D}/${PJ}`);
    ok('overview carries instructionsMissing for idle broken project',
      Array.isArray(pItemBoth && pItemBoth.instructionsMissing) && pItemBoth.instructionsMissing.some((m) => m.file === 'CLAUDE.md' && m.absent === true),
      pItemBoth);
    const claudeFileRow = (itemBoth.rows || []).find((r) => r.id === 'file:CLAUDE.md');
    ok('/item emits file:CLAUDE.md needs-you with instructions press',
      !!claudeFileRow && claudeFileRow.state === 'needs-you' && !!claudeFileRow.act && claudeFileRow.act.target.flow === 'instructions',
      itemBoth.rows);

    const lmBoth = LEFT.leftModel(ovBoth, {});
    const pLineBoth = lmBoth.projects.find((l) => l.key === `project:${D}/${PJ}`);
    ok('leftModel project line shows Needs you and carries Update step',
      !!pLineBoth && pLineBoth.word === 'Needs you' && pLineBoth.markKind === 'needs-you' && !!pLineBoth.step && pLineBoth.step.verb === 'Update' && pLineBoth.step.file === 'CLAUDE.md',
      pLineBoth);
    const treeRowBoth = TREE.treeRows(lmBoth, { row: 'left', kid: null }).find((r) => r.key === `project:${D}/${PJ}`);
    ok('tree.js shows amber needs-you (not green tick) for idle broken project',
      !!treeRowBoth && treeRowBoth.markKind === 'needs-you' && treeRowBoth.word === 'Needs you',
      treeRowBoth);
    const dmBoth = ITEMS.drillModel(itemBoth);
    const partsBoth = WIDE.projectParts(dmBoth, pLineBoth, null);
    const instrPartBoth = partsBoth.find((r) => r.title === 'Agent instructions');
    ok('wide.js projectParts shows amber Agent instructions with CLAUDE.md reason',
      !!instrPartBoth && instrPartBoth.kind === 'needs-you' && /CLAUDE\.md/.test(instrPartBoth.sub),
      instrPartBoth);
    const pageHtmlBoth = WIDE.projectHtml(pLineBoth, null, { dm: dmBoth });
    ok('wide.js projectHtml renders the Update card for idle broken project',
      /su-card-2/.test(pageHtmlBoth) && /Update…/.test(pageHtmlBoth),
      pageHtmlBoth.slice(0, 400));

    // Home rows and "N left" counts are UNCHANGED for idle projects.
    const homeBoth = HM.homeLevels([], lmBoth);
    eq('idle broken project does not inflate Setup "N left" or Home badge/rows',
      [lmBoth.count, lmBoth.needs.length, homeBoth.badge, homeBoth.amber.concat(homeBoth.red).some((r) => r.key === `left:project:${D}/${PJ}`)],
      [0, 0, 0, false]);

    // World: Antigravity ONLY → stays green / ready (CLAUDE.md is not needed).
    setWorld([mkRow('antigravity', 'Antigravity')]);
    const ovAnti = (await get('/overview')).body;
    const itemAnti = (await get(`/item?id=${encodeURIComponent(`project:${D}/${PJ}`)}`)).body;
    const abAnti = ovAnti.sections.find((s) => s.id === 'agents-brain');
    const pItemAnti = [...(abAnti.items || []), ...((abAnti.fold && abAnti.fold.items) || []), ...(abAnti.rest || [])].find((i) => i.id === `project:${D}/${PJ}`);
    ok('Antigravity-only: overview has no instructionsMissing', !pItemAnti.instructionsMissing, pItemAnti);
    ok('Antigravity-only: /item has no file:CLAUDE.md and file:AGENTS.md is ready',
      !(itemAnti.rows || []).some((r) => r.id === 'file:CLAUDE.md') && (itemAnti.rows || []).some((r) => r.id === 'file:AGENTS.md' && r.state === 'ready'),
      itemAnti.rows);
    const lmAnti = LEFT.leftModel(ovAnti, {});
    const pLineAnti = lmAnti.projects.find((l) => l.key === `project:${D}/${PJ}`);
    ok('Antigravity-only: leftModel project line is Ready with no step',
      !!pLineAnti && pLineAnti.word === 'Ready' && pLineAnti.markKind === 'ready' && !pLineAnti.step,
      pLineAnti);
    const instrPartAnti = WIDE.projectParts(ITEMS.drillModel(itemAnti), pLineAnti, null).find((r) => r.title === 'Agent instructions');
    ok('Antigravity-only: wide.js Agent instructions stays green ready',
      !!instrPartAnti && instrPartAnti.kind === 'ready' && instrPartAnti.sub === '',
      instrPartAnti);

    // "Three steps": step 2 is not ticked while an agent here misses its file, though another one is told.
    const told = (missing) => PM.connectChecklist({ harnessRows: [{ id: 'antigravity', connected: true }], setup: { tools: [{ id: 'antigravity', block: { state: 'ok' } }] }, instructionsMissing: missing }).find((st) => st.key === 'tell').done;
    eq('step 2: not done while an instruction file is missing; done otherwise', [told(true), told(false)], [false, true]);
    eq('step 2 reads Setup’s line: it says the file is missing', pLineBoth.missing === true, true);
    eq('…and says nothing for Antigravity only', lmAnti.projects.filter((l) => l.missing === true).length, 0);

  }

  // ─────────────────────────────────────────────────────────────────────
  section('§8 Fault B: project page re-reads setup on curator:changed and curator:setup-changed');
  {
    const memSrc = readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'src', 'public', 'next', 'views', 'memory.js'), 'utf8');
    ok('memory.js registers changedHandler on both CHANGED and SETUP_CHANGED',
      /addEventListener\(CHANGED,\s*changedHandler\)/.test(memSrc) && /addEventListener\('curator:setup-changed',\s*changedHandler\)/.test(memSrc));
    ok('memory.js cleans up both CHANGED and SETUP_CHANGED on teardown',
      /removeEventListener\(CHANGED,\s*changedHandler\)/.test(memSrc) && /removeEventListener\('curator:setup-changed',\s*changedHandler\)/.test(memSrc));
    ok('changedHandler calls loadSetup for the active project without a timer',
      /changedHandler\s*=\s*\(e?\)\s*=>\s*\{[\s\S]*?loadSetup\(state\.activeDomain,\s*state\.activeProject,\s*mountToken,\s*false\)/.test(memSrc));
  }
  // ─────────────────────────────────────────────────────────────────────
  // Second reading of v4.26.1. A pointer is written only to a file that holds the section, "here" is this computer,
  // and a warning always has a press that writes something or says why not.
  const file = (dir, n) => { try { return readFileSync(path.join(dir, n), 'utf8'); } catch { return null; } };
  /** The card's own way: scan, plan (a warning confirmed only when asked), press. */
  const pressCard = async (dir, { confirm = false } = {}) => {
    cfg.setProjectRepo(D, PJ, dir);
    const scan = (await post('/instructions/scan', { domain: D, project: PJ })).body;
    const rec = scan.recommendation;
    const files = [...new Set([...rec.write, ...rec.create])];
    const plan = files.length ? await post('/instructions/plan', { domain: D, project: PJ, files, ...(confirm ? { confirmWarning: true } : {}) }) : { status: 0, body: {} };
    const applied = plan.body.token ? (await post('/instructions/apply', { token: plan.body.token })).body : null;
    return { scan, rec, files, plan, applied };
  };
  const refusals = (x) => ((x.plan.body.items) || []).filter((i) => i.action === 'refuse').map((i) => `${i.fileName}:${i.reason}`);
  const OTHER = AI.composeProjectSection({ domain: D, project: 'another-app' });
  await WS.createProject(D, 'another-app', {});
  const BIG = 'A rule of mine.\n'.repeat(1600);   // 25,600 bytes: over Antigravity's 24,000

  section('§9 A1: CLAUDE.md leads to AGENTS.md only when AGENTS.md holds the section');
  {
    const NOT_TEXT = Buffer.from('\ufeffRules', 'utf16le');
    const unable = [
      ['a) too big for Antigravity', BIG, 'AGENTS.md:block_cap'],
      ['b) the section of another project', OTHER, 'AGENTS.md:block_wrong_project'],
      ['c) not readable text', NOT_TEXT, 'AGENTS.md:unreadable_text'],
    ];
    setDetected(['claude-code', 'antigravity']);
    for (const [label, agents, why] of unable) {
      const own = makeDir({ 'AGENTS.md': agents, 'CLAUDE.md': '# My rules\n' });
      const x = await pressCard(own);
      eq(`${label}: his own CLAUDE.md gets the whole section, no pointer, and his words stay`, file(own, 'CLAUDE.md'), `# My rules\n\n${CURRENT}`);
      eq(`${label}: the preview says why AGENTS.md is not changed`, refusals(x), [why]);
      ok(`${label}: AGENTS.md is as it was`, readFileSync(path.join(own, 'AGENTS.md')).equals(Buffer.from(agents)));
      ok(`${label}: no word of a pointer`, !/points? to/.test(JSON.stringify([x.rec.why, x.plan.body.items.map((i) => i.words)])), x.rec.why);

      const none = makeDir({ 'AGENTS.md': agents });
      const y = await pressCard(none);
      eq(`${label}, no CLAUDE.md: asked first (a new one stops Claude Code reading AGENTS.md), nothing written`,
        [y.rec.warn && y.rec.warn.code, y.plan.status, y.plan.body.reason, file(none, 'CLAUDE.md')],
        ['claude_code_stops_reading_agents_md', 409, 'instruction_rule_conflict', null]);
      await pressCard(none, { confirm: true });
      eq(`${label}, no CLAUDE.md, confirmed: the whole section`, file(none, 'CLAUDE.md'), CURRENT);
    }

    // d) AGENTS.md is on the remote and not here: the Connect door plans both files.
    const bare = makeDir(); git(bare, 'init', '-q', '--bare', '-b', 'main');
    const there = makeGitRepo({ 'CLAUDE.md': '# My rules\n' });
    git(there, 'remote', 'add', 'origin', bare); git(there, 'push', '-q', '-u', 'origin', 'main');
    const here = path.join(W.TMP, `dir-${++seq}`); git(W.TMP, 'clone', '-q', bare, here);
    writeFileSync(path.join(there, 'AGENTS.md'), '# Theirs\n'); git(there, 'add', '-A'); git(there, 'commit', '-q', '-m', 'agents'); git(there, 'push', '-q');
    git(here, 'fetch', '-q');
    cfg.setProjectRepo(D, PJ, here);
    const inp = await R.buildSetupInput({ harnesses: ['claude-code', 'antigravity'], role: 'build', domain: D, project: PJ, parts: ['instructions'] });
    const pl = planSetup(inp);
    const it = (n) => pl.items.find((i) => i.fileName === n);
    eq('d) on the remote, not here: AGENTS.md refused, CLAUDE.md gets the section and no pointer',
      [it('AGENTS.md').reason, it('CLAUDE.md').action, it('CLAUDE.md').leadTo || null, it('CLAUDE.md').diff.after === CURRENT], ['file_on_remote', 'add', null, true]);

    // Still a pointer where it works: a big AGENTS.md with only Claude here has no limit.
    setDetected(['claude-code']);
    const big = makeDir({ 'AGENTS.md': BIG });
    await pressCard(big);
    eq('Claude only, the same big AGENTS.md: section there, one line in CLAUDE.md', [file(big, 'AGENTS.md').includes(CURRENT), file(big, 'CLAUDE.md')], [true, '@AGENTS.md\n']);
  }

  section('§10 A2 and A3: put away, and on another computer');
  {
    const SETS = async (dir) => { const x = await pressCard(dir); return [x.scan.harnessesHere, file(dir, 'CLAUDE.md')]; };
    setDetected(['claude-code', 'claude-desktop', 'antigravity']);
    await WS.setNotUsed(D, PJ, 'claude-code', true);
    await WS.setNotUsed(D, PJ, 'claude-desktop', true);
    eq('A2: both Claudes put away in this project: no CLAUDE.md', await SETS(makeDir({ 'AGENTS.md': '# a\n' })), [['antigravity'], null]);
    await WS.setNotUsed(D, PJ, 'claude-desktop', false);
    eq('A2: one of them back: CLAUDE.md again', await SETS(makeDir({ 'AGENTS.md': '# a\n' })), [['claude-desktop', 'antigravity'], '@AGENTS.md\n']);
    await WS.setNotUsed(D, PJ, 'claude-code', false);

    setDetected(['antigravity']);
    const saved = await WS.saveWorkingState(D, { project: PJ, scope: 'claude-code', harness: 'claude-code', headline: 'Invented', nowState: 'Invented.' });
    const pair = path.join(DOM, D, 'state', PJ, 'claude-code');
    renameSync(path.join(pair, saved.machine), path.join(pair, 'winpc-1234abcd'));
    eq('A3: a Claude save from another computer makes no CLAUDE.md here', await SETS(makeDir({ 'AGENTS.md': '# a\n' })), [['antigravity'], null]);
    renameSync(path.join(pair, 'winpc-1234abcd'), path.join(pair, saved.machine));
    eq('A3: the same save from this computer does', await SETS(makeDir({ 'AGENTS.md': '# a\n' })), [['claude-code', 'antigravity'], '@AGENTS.md\n']);
    rmSync(pair, { recursive: true, force: true });
  }

  section('§11 A4: a warning has a press that writes, or a reason');
  {
    setDetected(['claude-code', 'antigravity']);
    const out = path.join(W.TMP, 'outside.md'); writeFileSync(out, '# elsewhere\n');
    for (const [label, to] of [['a link outside the project', out], ['a dead link', path.join(W.TMP, 'gone.md')]]) {
      const dir = makeDir({ 'AGENTS.md': CURRENT, '.curator-project': `${D}/${PJ}\n` });
      symlinkSync(to, path.join(dir, 'CLAUDE.md'));
      const x = await pressCard(dir);
      eq(`${label}: the press says why (not "nothing would change")`, refusals(x), ['CLAUDE.md:symlink']);
      ok(`${label}: in words that exist`, /is a link/.test(((x.plan.body.items || []).find((i) => i.fileName === 'CLAUDE.md') || { words: {} }).words.simple || ''));
    }
    for (const [label, text] of [['in a code block', '# Mine\n```\n@AGENTS.md\n```\n'], ['in a comment', '# Mine\n<!--\n@AGENTS.md\n-->\n']]) {
      const dir = makeDir({ 'AGENTS.md': CURRENT, 'CLAUDE.md': text });
      await pressCard(dir);
      eq(`a pointer only ${label} is none: the line is added`, file(dir, 'CLAUDE.md'), `${text}\n@AGENTS.md\n`);
    }
    for (const [label, text] of [['an open code block', '# Mine\n```\ncode\n'], ['eight other imports', Array.from({ length: 8 }, (_, i) => `@r${i}.md`).join('\n') + '\n']]) {
      const dir = makeDir({ 'AGENTS.md': CURRENT, 'CLAUDE.md': text });
      await pressCard(dir);
      const once = file(dir, 'CLAUDE.md');
      await pressCard(dir);
      eq(`${label}: a new line would not be read, so the section itself; a second press adds nothing`, [once === `${text}\n${CURRENT}`, file(dir, 'CLAUDE.md') === once], [true, true]);
    }
    const inline = makeDir({ 'AGENTS.md': CURRENT, 'CLAUDE.md': 'See @AGENTS.md for rules.\n' });
    await pressCard(inline);
    eq('a pointer inside a sentence counts, as for the check', file(inline, 'CLAUDE.md'), 'See @AGENTS.md for rules.\n');
    const wrongLead = makeDir({ 'AGENTS.md': OTHER, 'CLAUDE.md': '@AGENTS.md\n' });
    await pressCard(wrongLead);
    eq('a pointer that leads to another project’s section: this project’s own is added', file(wrongLead, 'CLAUDE.md'), `@AGENTS.md\n\n${CURRENT}`);
  }

  section('§12 A6: .claude/CLAUDE.md that has the section is good');
  {
    setDetected(['claude-code', 'antigravity']);
    const check = (dir) => CHK.collectProjectSetup({ domain: D, project: PJ, pairs: [], machine: { ids: ['m1'], installIds: ['1'], installs: [] }, machineRows: [], home: W.HOME,
      repo: { path: dir, source: 'set', exists: true }, marker: { present: true, line: `${D}/${PJ}`, namesThis: true }, template: AI.TEMPLATE, addedTools: ['claude-code', 'claude-desktop'] })
      .toFix.filter((f) => /^block/.test(f.kind || '')).length;
    for (const [label, files] of [
      ['.claude/CLAUDE.md holds it', { '.claude/CLAUDE.md': CURRENT }],
      ['.claude/CLAUDE.md leads to AGENTS.md', { '.claude/CLAUDE.md': '@../AGENTS.md\n' }],
      ['CLAUDE.local.md leads to AGENTS.md', { 'CLAUDE.local.md': '@AGENTS.md\n' }],
    ]) {
      const dir = makeDir({ 'AGENTS.md': CURRENT, ...files });
      const x = await pressCard(dir);
      eq(`${label}: nothing to write, no warning, no second CLAUDE.md`, [x.files, check(dir), file(dir, 'CLAUDE.md')], [[], 0, null]);
    }
    const bare = makeDir({ 'AGENTS.md': CURRENT, '.claude/CLAUDE.md': '# Mine\n' });
    ok('.claude/CLAUDE.md without it: the warning', check(bare) > 0);
    await pressCard(bare);
    eq('…and CLAUDE.md is made', file(bare, 'CLAUDE.md'), '@AGENTS.md\n');
    const alone = makeDir({ '.claude/CLAUDE.md': CURRENT });
    setDetected(['claude-code']);
    await pressCard(alone);
    eq('Claude only, the section in .claude/CLAUDE.md and no other file: nothing is made', [file(alone, 'CLAUDE.md'), file(alone, 'AGENTS.md')], [null, null]);
  }
} finally {
  R.__setSetupDeps(null);
  ALL.__setDepsForTest(null);
  server.close();
  rmSync(W.TMP, { recursive: true, force: true });
}

section('the real home');
eq('untouched', realHomeProblems(REAL), []);
done('test-claude-lead');
