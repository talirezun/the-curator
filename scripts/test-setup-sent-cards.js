#!/usr/bin/env node
/**
 * test-setup-sent-cards.js — OFFLINE. D2: the honest Setup cards (v4.26.0).
 *   §1 ask commit counted nowhere (Setup head/rail, Home needs, project page need, mark); without ask unchanged
 *   §2 no card before /sent answer; each verdict (only-here, newer, same, unknown, as-before) -> exact words, no amber, no Check again, no CLAUDE.md
 *   §3 project's own page in Setup (singular names, own request, nothing on same/unknown, clean list line)
 *   §4 newerPrompt names folders and files; the day is this computer's, another year is said
 *   §5 setup.js projectNeedsFor sets commit.ask ONLY with an origin remote and no Team (real temp git folders)
 */
import './test-helpers/format-globals.js';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire as __cr } from 'node:module';

const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');
const BASE = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-sent-cards-')));
const UD = path.join(BASE, 'ud');
const DOM = path.join(BASE, 'domains');
const FAKE_HOME = path.join(BASE, 'home');
for (const d of [UD, DOM, FAKE_HOME, path.join(UD, 'logs')]) mkdirSync(d, { recursive: true });

process.env.CURATOR_TEST_USER_DATA_DIR = UD;
process.env.CURATOR_TEST_DOMAINS_DIR = DOM;
process.env.CURATOR_TEST_INSTALL_HOME = FAKE_HOME;
process.env.CURATOR_TEST_SETUP_HOME = FAKE_HOME;
process.env.CURATOR_TEST_LOG_DIR = path.join(UD, 'logs');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = FAKE_HOME;
process.env.GIT_CONFIG_GLOBAL = path.join(BASE, 'no-gitconfig');
process.env.GIT_CONFIG_NOSYSTEM = '1';

{
  const { register } = await import('node:module');
  const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));}`;
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
}

const L = await import('../src/public/next/views/setup/left.js');
const V = await import('../src/public/next/views/setup/level.js');
const WI = await import('../src/public/next/views/setup/wide.js');
const HM = await import('../src/public/next/views/home/model.js');
const D = await import('../src/public/next/views/projects/doors.js');
const { projectMark } = await import('../src/public/next/shared/project-mark.js');
const { macOverview, macPlan } = await import('./fixtures/setup-left/macbook.mjs');

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const WS = await import('../src/brain/working-state.js');
const { startTeam } = await import('../src/brain/team-record.js');
const { currentSection } = await import('../src/brain/setup-install/section-write.js');
const { appendRun } = await import('../src/brain/setup-install/runs.js');
const { newRunId } = await import('../src/brain/setup-install/common.js');
const { projectNeedsFor } = await import('../src/routes/setup.js');

// The moments are counted from today; a day of another year is said with its year (§4b pins that rule at a fixed moment).
const noonAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(12, 0, 0, 0); return d; };
const daysAgo = (n) => noonAgo(n).toISOString();
const dayOf = (n) => { const d = noonAgo(n); return d.getDate() + ' ' + d.toLocaleString('en-GB', { month: 'long' }) + (d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear()); };
let passed = 0; let failed = 0;
const ok = (c, m, d) => {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m + (d !== undefined ? ' — ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) : '')); }
};
const section = (t) => console.log('\n' + t);

const afterRun = { ok: true, projects: macPlan().projects.map((p) => ({ ...p, files: p.files.map((f) => (f.writes ? { ...f, state: 'current', writes: false } : f)) })) };
const projectsOf = (o) => { const sec = o.sections.find((x) => x.id === 'agents-brain'); return [].concat(sec.items || [], (sec.fold && sec.fold.items) || [], sec.rest || []); };
const withCommits = (o, map) => {
  const c = JSON.parse(JSON.stringify(o));
  for (const it of projectsOf(c)) {
    const slug = String(it.id).split('/').pop();
    if (map[slug]) it.commit = map[slug];
  }
  return c;
};
const cleanOv = () => {
  const o = macOverview();
  const conn = o.sections.find((s) => s.id === 'connect');
  conn.items = conn.items.filter((i) => i.id !== 'harness:opencode' && i.id !== 'harness:codex');
  return o;
};

try {
  section('§1 ask commit counted nowhere; without ask unchanged');
  {
    const base = cleanOv();
    const settled = new Set(['projects/kite-relay', 'projects/silver-harbor']);
    const mClean = L.leftModel(base, { plan: afterRun, settled });
    const ovAsk = withCommits(base, {
      'cedar-notes': { folder: 'cedar-notes', files: ['CLAUDE.md'], ask: true },
      lantern: { folder: 'lantern', files: ['AGENTS.md'], ask: true },
    });
    const mAsk = L.leftModel(ovAsk, { plan: afterRun, settled });
    ok(mAsk.count === mClean.count && mAsk.count === 0, 'Setup head count ignores ask commits', [mAsk.count, mClean.count]);
    ok(L.leftTitle(mAsk) === 'Setup · nothing left' && L.railLeft(mAsk).left === 0, 'Setup title and rail count ignore ask commits');
    ok(mAsk.amber === 0 && mAsk.needs.length === 0 && !mAsk.items.some((i) => i.kind === 'commit'), 'no amber commit item for ask projects');
    const lv = HM.homeLevels([], mAsk);
    ok(lv.badge === 0 && lv.setupRows === 0 && lv.amber.length === 0 && lv.grey.length === 0, 'Home Needs-you and grey ignore ask commits');
    const lineCedar = mAsk.projects.find((l) => l.title === 'cedar-notes');
    ok(lineCedar && lineCedar.word === 'Ready' && lineCedar.markKind === 'ready' && !/Not sent yet|Not saved in git yet/.test(lineCedar.word), 'project list line reads as if nothing waited (no "Not sent yet")', lineCedar);
    ok(L.commitOf(mAsk, 'project:projects/cedar-notes') === null, 'commitOf returns null for ask project');
    ok(D.commitNeed({ ask: true, list: [{ files: ['CLAUDE.md'] }] }, 'projects', 'cedar-notes') === null, 'project page commitNeed returns null for ask commit');
    const pm = projectMark({ domain: 'projects', project: 'cedar-notes', needs: [{ needId: 'commit', ask: true }], checkedAt: new Date().toISOString(), inUse: true, savedAnywhere: true, knowledgeOnly: false });
    ok(pm.kind === 'ready' && pm.count === 0, 'shared/project-mark ignores commit row with ask: true', pm);

    // Without ask: completely unchanged
    const ovPlain = withCommits(base, { 'cedar-notes': { folder: 'cedar-notes', files: ['CLAUDE.md'] } });
    const mPlain = L.leftModel(ovPlain, { plan: afterRun, settled });
    ok(mPlain.count === 1 && mPlain.amber === 1 && mPlain.items.some((i) => i.kind === 'commit'), 'without ask: still counted once and amber');
    ok(mPlain.projects.find((l) => l.title === 'cedar-notes').word === 'Not sent yet', 'without ask: still says "Not sent yet"');
    ok(HM.homeLevels([], mPlain).setupRows === 1 && D.commitNeed(L.commitOf(mPlain, 'project:projects/cedar-notes'), 'projects', 'cedar-notes') !== null, 'without ask: Home and project page need unchanged');
  }

  section('§2 verdicts -> exact grey cards, no amber, no Check again, no CLAUDE.md, nothing before answer');
  {
    const base = cleanOv();
    const settled = new Set(['projects/kite-relay', 'projects/silver-harbor']);
    const ovAsk = withCommits(base, {
      'cedar-notes': { folder: 'holiday-flat', files: ['CLAUDE.md'], ask: true },
      lantern: { folder: 'watering-plan', files: ['CLAUDE.md', 'AGENTS.md'], ask: true },
      'river-gate': { folder: 'herb-shelf', files: ['CLAUDE.md'], ask: true },
    });
    for (const it of projectsOf(ovAsk)) {
      if (it.id === 'project:projects/cedar-notes') it.title = { simple: 'holiday-flat', pro: 'holiday-flat' };
      if (it.id === 'project:projects/lantern') it.title = { simple: 'watering-plan', pro: 'watering-plan' };
      if (it.id === 'project:projects/river-gate') it.title = { simple: 'herb-shelf', pro: 'herb-shelf' };
    }

    // Before /sent answer: no card and no word
    const mBefore = L.leftModel(ovAsk, { plan: afterRun, settled, sent: null });
    const hBefore = WI.leftHtml(mBefore, { here: 'This computer' });
    ok(mBefore.later.length === 0 && !mBefore.sentUnknown.sentence && !/New agent instructions|GitHub has a newer|Not sent yet|GitHub could not be asked/.test(hBefore), 'before /sent answer: no card and no word');

    // only-here (2 projects, oldest since) + newer (1 project) + same/unknown/as-before
    const sent = [
      { domain: 'projects', project: 'cedar-notes', verdict: 'only-here', since: daysAgo(14) },
      { domain: 'projects', project: 'lantern', verdict: 'only-here', since: daysAgo(11) },
      { domain: 'projects', project: 'river-gate', verdict: 'same', since: null },
    ];
    const m1 = L.leftModel(ovAsk, { plan: afterRun, settled, sent });
    ok(m1.count === 0 && m1.amber === 0 && m1.later.length === 1, 'only-here: grey later group only, not counted');
    const c1 = m1.later[0];
    const h1 = V.sentCardHtml(c1, { here: 'This computer' });
    ok(c1.title === 'New agent instructions, only here' && c1.says === `holiday-flat and watering-plan, since ${dayOf(14)}. Your agents work fine meanwhile.`, 'only-here exact title and oldest-since text', c1);
    ok(h1.includes('When you have time') && h1.includes('New agent instructions, only here') && h1.includes(`holiday-flat and watering-plan, since ${dayOf(14)}. Your agents work fine meanwhile.`), 'only-here card markup matches picture words');
    ok(h1.includes('This computer') && h1.includes('GitHub') && h1.includes('Your other computers') && h1.includes('is-lit'), 'only-here picture: This computer (lit) - - GitHub - - Your other computers');
    ok(h1.includes('Copy the request for my agent') && !/Check again/.test(h1) && !/CLAUDE\.md|AGENTS\.md/.test(h1) && !/kit-mk-needs-you|data-state="needs-you"/.test(h1), 'only-here: no Check again, no file names in visible words, no amber class', h1);
    ok(c1.prompt === L.commitPrompt(c1.list), 'only-here uses existing commitPrompt unchanged');

    // only-here without since
    const mNoSince = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [{ domain: 'projects', project: 'cedar-notes', verdict: 'only-here', since: null }] });
    ok(mNoSince.later[0].says === 'holiday-flat. Your agents work fine meanwhile.', 'only-here without since leaves out ", since …"', mNoSince.later[0].says);

    // newer (single + multiple + no since)
    const mNewer1 = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [{ domain: 'projects', project: 'cedar-notes', verdict: 'newer', since: daysAgo(7) }] });
    const cN1 = mNewer1.later[0];
    const hN1 = V.sentCardHtml(cN1, {});
    ok(mNewer1.count === 0 && cN1.title === 'GitHub has a newer holiday-flat' && cN1.says === `Since ${dayOf(7)}. Nothing is lost.`, 'newer single exact title and text', cN1);
    ok(hN1.includes('GitHub') && hN1.includes('This folder') && hN1.includes('is-lit') && hN1.includes('Copy the request for my agent'), 'newer picture: GitHub (lit) - - This folder + copy button');
    ok(!/Check again/.test(hN1) && !/CLAUDE\.md|AGENTS\.md/.test(hN1) && !/kit-mk-needs-you|data-state="needs-you"/.test(hN1), 'newer: no Check again, no file names, no amber');

    const mNewer2 = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [
      { domain: 'projects', project: 'cedar-notes', verdict: 'newer', since: null },
      { domain: 'projects', project: 'lantern', verdict: 'newer', since: null },
    ] });
    ok(mNewer2.later[0].title === 'GitHub has newer agent instructions' && mNewer2.later[0].says === 'holiday-flat and watering-plan. Nothing is lost.', 'several newer ones: the title is about the instructions, the line names the projects', mNewer2.later[0]);

    // same, unknown, as-before -> no card, not counted; unknown gets one quiet sentence
    const mQuiet = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [
      { domain: 'projects', project: 'cedar-notes', verdict: 'same', since: null },
      { domain: 'projects', project: 'lantern', verdict: 'unknown', since: null },
      { domain: 'projects', project: 'river-gate', verdict: 'as-before', since: daysAgo(14) },
    ] });
    ok(mQuiet.later.length === 0 && mQuiet.count === 0 && mQuiet.amber === 0, 'same, unknown, as-before show no card and count nothing', mQuiet.later);
    const wantOne = 'GitHub could not be asked whether watering-plan’s agent instructions were sent.';
    ok(mQuiet.sentUnknown && mQuiet.sentUnknown.sentence === wantOne, 'unknown (1 project): exact quiet sentence in leftModel', mQuiet.sentUnknown);
    const hQuiet = WI.leftHtml(mQuiet, { here: 'This computer' });
    ok(hQuiet.includes(wantOne) && !/su-nextcard|<button|kit-mk-needs-you|data-state="needs-you"/.test(hQuiet), 'unknown (1 project): quiet sentence in main Setup markup, no card, no button, no amber', hQuiet);
    const hNarrow = V.levelOneHtml({ done: [], card: '', rest: '', sentUnknown: V.sentUnknownHtml(mQuiet.sentUnknown.sentence), tree: '', recent: false });
    ok(hNarrow.includes(wantOne) && !/su-nextcard|<button|kit-mk-needs-you/.test(hNarrow), 'unknown (1 project): quiet sentence in narrow level-1 markup, no card', hNarrow);

    // unknown for 2 and 3 projects (namesOf joining)
    const mUnk2 = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [
      { domain: 'projects', project: 'cedar-notes', verdict: 'unknown', since: null },
      { domain: 'projects', project: 'lantern', verdict: 'unknown', since: null },
    ] });
    ok(mUnk2.sentUnknown.sentence === 'GitHub could not be asked whether the agent instructions of holiday-flat and watering-plan were sent.', 'unknown (2 projects): exact sentence', mUnk2.sentUnknown);
    const mUnk3 = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [
      { domain: 'projects', project: 'cedar-notes', verdict: 'unknown', since: null },
      { domain: 'projects', project: 'lantern', verdict: 'unknown', since: null },
      { domain: 'projects', project: 'river-gate', verdict: 'unknown', since: null },
    ] });
    ok(mUnk3.sentUnknown.sentence === 'GitHub could not be asked whether the agent instructions of holiday-flat, watering-plan and 1 more were sent.', 'unknown (3 projects): namesOf joins at most two + "and N more"', mUnk3.sentUnknown);

    // same / as-before only -> no unknown sentence
    const mSameOnly = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [
      { domain: 'projects', project: 'cedar-notes', verdict: 'same', since: null },
      { domain: 'projects', project: 'river-gate', verdict: 'as-before', since: daysAgo(14) },
    ] });
    ok(mSameOnly.sentUnknown.sentence === '' && !/GitHub could not be asked/.test(WI.leftHtml(mSameOnly, { here: 'This computer' })), 'same/as-before only: no unknown sentence');

    // only-here + unknown together -> grey card followed by quiet sentence, still count 0
    const mMixed = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [
      { domain: 'projects', project: 'cedar-notes', verdict: 'only-here', since: daysAgo(14) },
      { domain: 'projects', project: 'lantern', verdict: 'unknown', since: null },
    ] });
    const hMixed = WI.leftHtml(mMixed, { here: 'This computer' });
    ok(mMixed.count === 0 && hMixed.includes('New agent instructions, only here') && hMixed.includes(wantOne) && hMixed.indexOf('New agent instructions, only here') < hMixed.indexOf(wantOne), 'mixed only-here + unknown: quiet sentence appears under the later card');
    ok(HM.homeLevels([], m1).grey.length === 0 && HM.homeLevels([], mNewer1).grey.length === 0 && HM.homeLevels([], mQuiet).badge === 0, 'Home never shows /sent cards or counts unknown');
  }

  {
    const m = { needs: [], later: [{ kind: 'sent', key: 'sent:only-here' }] };
    ok(L.restWords(m, { items: [{ key: 'x' }] }) === 'when you have time', 'behind a needs card the grey cards are reachable, named without a number', L.restWords(m, { items: [{ key: 'x' }] }));
    ok(L.restWords(m, null) === '', 'with no needs card there is no door: they stand on level one', L.restWords(m, null));
    const one = { needs: [{ key: 's', group: 'start', title: 'Add your first source' }], later: m.later };
    ok(L.restWords(one, { items: [] }) === '1 more · when you have time', 'one more step plus grey cards: a door, never only "Then: …"', L.restWords(one, { items: [] }));
  }

  section('§3 project page in Setup: singular card for that project only');
  {
    const base = cleanOv();
    const settled = new Set(['projects/kite-relay', 'projects/silver-harbor']);
    const ovAsk = withCommits(base, {
      'cedar-notes': { folder: 'holiday-flat', files: ['CLAUDE.md'], ask: true },
      lantern: { folder: 'watering-plan', files: ['AGENTS.md'], ask: true },
      'river-gate': { folder: 'herb-shelf', files: ['CLAUDE.md'], ask: true },
    });
    const m = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [
      { domain: 'projects', project: 'cedar-notes', verdict: 'only-here', since: daysAgo(14) },
      { domain: 'projects', project: 'lantern', verdict: 'only-here', since: daysAgo(12) },
      { domain: 'projects', project: 'river-gate', verdict: 'same', since: null },
    ] });
    const own = L.sentOf(m, 'project:projects/cedar-notes');
    ok(own && own.says === `cedar-notes, since ${dayOf(14)}. Your agents work fine meanwhile.` && !/lantern/.test(own.prompt), 'project page gets singular card with its own request only', own);
    ok(L.sentOf(m, 'project:projects/river-gate') === null, 'same verdict gives nothing on project page');
    const line = m.projects.find((l) => l.key === 'project:projects/cedar-notes');
    const pgHtml = WI.projectHtml(line, null, { dm: { rows: [] }, sent: own, here: 'This computer' });
    ok(pgHtml.includes('New agent instructions, only here') && !/Check again/.test(pgHtml) && !/kit-mk-needs-you/.test(pgHtml), 'projectHtml draws the grey sent card with no amber or Check again');

    // Project page with verdict 'unknown' vs 'same' vs not yet answered
    const mUnkItem = L.leftModel(ovAsk, { plan: afterRun, settled, sent: [
      { domain: 'projects', project: 'cedar-notes', verdict: 'unknown', since: null },
      { domain: 'projects', project: 'river-gate', verdict: 'same', since: null },
    ] });
    const unkLine = mUnkItem.projects.find((l) => l.key === 'project:projects/cedar-notes');
    const unkText = L.sentUnknownOf(mUnkItem, unkLine.key);
    ok(unkText === 'GitHub could not be asked whether cedar-notes’s agent instructions were sent.', 'sentUnknownOf returns singular sentence for that project', unkText);
    const pgUnk = WI.projectHtml(unkLine, null, { dm: { rows: [] }, sent: L.sentOf(mUnkItem, unkLine.key), sentUnknown: unkText, here: 'This computer' });
    ok(pgUnk.includes(unkText) && !/su-nextcard|<button|kit-mk-needs-you/.test(pgUnk), 'projectHtml draws quiet unknown sentence with no card, button or amber', pgUnk);
    const sameLine = mUnkItem.projects.find((l) => l.key === 'project:projects/river-gate');
    ok(L.sentUnknownOf(mUnkItem, sameLine.key) === '' && !/GitHub could not be asked/.test(WI.projectHtml(sameLine, null, { dm: { rows: [] }, sent: null, sentUnknown: L.sentUnknownOf(mUnkItem, sameLine.key), here: 'This computer' })), 'same verdict draws no unknown sentence on project page');
    const mPending = L.leftModel(ovAsk, { plan: afterRun, settled, sent: null });
    ok(L.sentUnknownOf(mPending, unkLine.key) === '', 'not yet answered draws no unknown sentence on project page');
  }

  section('§4 newerPrompt names every folder with its files (test-setup-commit-request.js §6 follows it on real repositories)');
  {
    const p = L.newerPrompt([{ folder: 'holiday-flat', files: ['CLAUDE.md', 'AGENTS.md'] }, { folder: 'herb-shelf', files: ['.curator-project'] }]);
    ok(/^- holiday-flat: CLAUDE\.md and AGENTS\.md$/m.test(p) && /^- herb-shelf: \.curator-project$/m.test(p), 'lists each folder and its files', p);
    ok(L.newerPrompt([]) === '', 'empty list returns empty string');
  }

  section('§4b the day is this computer’s day; another year is said');
  {
    const src = 'import { fmtDayMonth as f } from ' + JSON.stringify(new URL('../src/public/next/shared/format.js', import.meta.url).href)
      + '; const n = Date.parse("2026-12-28T12:00:00Z"); console.log([f("2026-12-16T23:30:00Z", n), f("2025-12-31T23:30:00Z", n), f("2025-06-02T10:00:00Z", n), f("nonsense", n)].join("|"));';
    const said = (TZ) => execFileSync(process.execPath, ['--input-type=module', '-e', src], { env: { ...process.env, TZ }, encoding: 'utf8' }).trim();
    ok(said('Europe/Ljubljana') === '17 December|1 January|2 June 2025|', '★ 17 December, half past midnight in Slovenia, is the 17th', said('Europe/Ljubljana'));
    ok(said('UTC') === '16 December|31 December 2025|2 June 2025|', 'the same moment where the clock is UTC; last year’s date has its year', said('UTC'));
  }

  section('§5 setup.js projectNeedsFor sets commit.ask only with origin remote and no Team');
  {
    const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 't@example.invalid', GIT_TERMINAL_PROMPT: '0' };
    const g = (dir, args) => execFileSync('git', args, { cwd: dir, env: GIT_ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');

    mkdirSync(path.join(DOM, 'work', 'wiki', 'entities'), { recursive: true });
    writeFileSync(path.join(DOM, 'work', 'CLAUDE.md'), '# work\n');
    writeFileSync(path.join(DOM, 'work', 'wiki', 'index.md'), '# Index\n');

    async function mkRepo(slug, { withOrigin = true, team = false } = {}) {
      const root = path.join(BASE, 'repo-' + slug);
      const repo = path.join(root, 'work');
      mkdirSync(repo, { recursive: true });
      g(repo, ['init', '-q', '-b', 'main']);
      writeFileSync(path.join(repo, 'CLAUDE.md'), '# Notes\n');
      g(repo, ['add', 'CLAUDE.md']);
      g(repo, ['commit', '-q', '-m', 'init']);
      if (withOrigin) {
        const bare = path.join(root, 'origin.git');
        g(root, ['init', '-q', '--bare', '-b', 'main', bare]);
        g(repo, ['remote', 'add', 'origin', bare]);
        g(repo, ['push', '-q', '-u', 'origin', 'main']);
      }
      await WS.createProject('work', slug);
      cfg.setProjectRepo('work', slug, repo);
      const updated = `# Notes\n\n${currentSection({ domain: 'work', project: slug })}`;
      const fp = path.join(repo, 'CLAUDE.md');
      writeFileSync(fp, updated);
      appendRun({ runId: newRunId(), kind: 'instructions', at: new Date().toISOString(), items: [{ part: 'instructions', outcome: 'written', file: fp, shaAfter: sha256(updated) }] });
      if (team) {
        await WS.saveWorkingState('work', { project: slug, scope: 'claude-code', headline: 'init', nowState: 'x'.repeat(120), harness: 'claude-code' });
        await startTeam('work', slug, { expect: 0, repo: 'acme/team-repo', me: { id: 1001, login: 'alice', name: 'Alice' }, planner: `claude-code/${WS.machineId()}` });
      }
      return projectNeedsFor('work', slug);
    }

    const rWith = await mkRepo('has-origin', { withOrigin: true, team: false });
    ok(rWith && rWith.commit && rWith.commit.ask === true, 'origin remote + not Team -> commit.ask === true', rWith && rWith.commit);

    const rNo = await mkRepo('no-origin', { withOrigin: false, team: false });
    ok(rNo && rNo.commit && !rNo.commit.ask, 'no origin remote -> commit.ask not set', rNo && rNo.commit);

    const rTeam = await mkRepo('team-origin', { withOrigin: true, team: true });
    ok(rTeam && rTeam.commit && !rTeam.commit.ask, 'Team project with origin -> commit.ask not set', rTeam && rTeam.commit);
  }
} finally {
  try { rmSync(BASE, { recursive: true, force: true }); } catch { /* */ }
}

console.log('\n' + (failed ? '✗' : '✓') + ' test-setup-sent-cards: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
