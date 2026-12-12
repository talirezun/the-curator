#!/usr/bin/env node
/**
 * test-setup-overview-project.js — OFFLINE. v4.16.1, the owner's check of
 * the live v4.16.0 Setup panel and Handoffs tab:
 *
 *   §1 WHICH PROJECT: Setup's Agents' brain section reports on the project the
 *      person is looking at (?project=domain/project, from Agents' brain ›
 *      project), else the MOST RECENTLY ACTIVE one — never "the first one
 *      found" (v4.16.0 reported posts/posts on Agents' brain › curator). The
 *      brief and foundations are read from THAT project (a fixture project
 *      with a brief and three foundations, one with none), over real HTTP.
 *   §2 THE FOLDER, by the v4.14.2 rule: a need (To do) only for a project in
 *      use on this computer; otherwise "Set up later"; no folder item at all
 *      for a knowledge-only project (a domain's own project). Pure + route.
 *   §3 NO CODE WORD IN SETUP'S SIMPLE TEXT: the rendered panel in Simple (each
 *      section open in turn, over the route's real answers), and every
 *      installer refusal's simple sentence, hold no `[a-z]+_[a-z_]+` token.
 *   §4 THE RING STANDS STILL: Setup's head ring draws no orbit (the running
 *      animation); the kit ring still does for running work (dumb control);
 *      the stylesheet drops the transition under reduced motion.
 *   §5 THE HANDOFFS BANNER: the red "did not survive" only for a real loss of
 *      content; a normalisation ("noted") is at most a quiet Pro line; a
 *      dropped foundations-read receipt is an info line; the banner quotes the
 *      note that reports the loss, not the first note. Over the real store
 *      classifier with the owner's own two notes.
 *   §6 overviewQuery: the panel's query names the viewed project.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = mkdtempSync(path.join(os.tmpdir(), 'setup-ov-project-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_TEST_INSTALL_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_SETUP_HOME = path.join(TMP, 'home');
process.env.CURATOR_TEST_LOG_DIR = path.join(TMP, 'ud', 'logs');
process.env.CURATOR_NO_OPEN = '1';
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.CURATOR_TEST_INSTALL_HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);

const cfg = await import('../src/brain/config.js');
cfg.__setDomainsDirOverride(DOM);
const WS = await import('../src/brain/working-state.js');
const R = await import('../src/routes/setup-connect.js');
const OV = await import('../src/routes/setup-overview.js');
const SM = await import('../src/public/next/views/setup/model.js');
const SP = await import('../src/public/next/views/setup/page.js');
const PR = await import('../src/public/next/shared/progress-ring.js');
const PM = await import('../src/public/next/views/projects/model.js');
const PP = await import('../src/public/next/views/projects/page.js');
const { REASONS, reasonWords } = await import('../src/brain/setup-install/words.js');
const express = (await import('express')).default;

let pass = 0;
let fail = 0;
function ok(c, name, detail) {
  if (c) { pass++; console.log(`  ✓ ${name}`); return; }
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 500) : ''}`);
}
const section = (s) => console.log(`\n${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── The world ──────────────────────────────────────────────────────────────
// `aaa` sorts first and its own project has an OLDER save: v4.16.0's "first
// one found" picked it. `work` holds `curator` (brief + 3 foundations, the
// newest save) and `bare` (a save, no brief, no foundations).
function mkDomain(d) {
  mkdirSync(path.join(DOM, d, 'wiki', 'entities'), { recursive: true });
  writeFileSync(path.join(DOM, d, 'CLAUDE.md'), `# ${d}\n`);
  writeFileSync(path.join(DOM, d, 'wiki', 'index.md'), '# Index\n');
}
mkDomain('aaa');
mkDomain('work');
const must = (r, what) => { if (!r || r.ok === false) { console.log('fixture failed:', what, JSON.stringify(r).slice(0, 300)); process.exit(1); } return r; };
must(await WS.saveWorkingState('aaa', { headline: 'old default save', nowState: 'x'.repeat(120), harness: 'antigravity' }), 'aaa save');
await sleep(30);
must(await WS.createProject('work', 'bare'), 'create bare');
must(await WS.saveWorkingState('work', { project: 'bare', headline: 'bare save', nowState: 'y'.repeat(120), harness: 'claude-code' }), 'bare save');
// createProject writes a template brief; `bare` is a project whose brief is gone (like v4.16.0's posts/posts).
rmSync(path.join(DOM, 'work', 'state', 'bare', 'project.md'), { force: true });
await sleep(30);
must(await WS.createProject('work', 'curator'), 'create curator');
must(await WS.saveProjectBriefText('work', 'curator', '# Curator\n\nThe standing brief.\n' + 'Rule.\n'.repeat(400), { harness: 'test', allowCreate: true }), 'curator brief');
for (const n of ['architecture', 'decisions', 'runbook']) must(await WS.saveFoundation('work', 'curator', { slug: n + '.md', text: `# ${n}\n\nBody of ${n}.\n` }), 'foundation ' + n);
must(await WS.saveWorkingState('work', { project: 'curator', headline: 'newest save', nowState: 'z'.repeat(120), harness: 'claude-code' }), 'curator save');

const NOW = Date.now();
// The seams: no usage log, no sessions, and "in use here" per project (re-set per case).
const seam = (use) => R.__setSetupDeps({ usage: { used: {}, started: {} }, sessions: [], now: NOW, projectUse: use });
seam({});

const app = express();
app.use(express.json());
app.use('/api/setup/connect', OV.default);
app.use('/api/setup/connect', R.default);
const server = app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const PORT = server.address().port;
async function overview(q) {
  const res = await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/overview${q || ''}`);
  return { status: res.status, body: await res.json() };
}
const agentsOf = (ov) => ov.sections.find((s) => s.id === 'agents-brain');
const itemOf = (sec, id) => (sec && sec.items || []).find((i) => i.id === id) || null;

try {
  // ─────────────────────────────────────────────────────────────────────
  section('§1 — which project the Agents\' brain section reports on');
  {
    const viewed = await overview('?project=' + encodeURIComponent('work/curator'));
    const s = agentsOf(viewed.body);
    ok(viewed.status === 200 && s && s.shown, 'the overview answers with an Agents\' brain section');
    ok(s.project && s.project.domain === 'work' && s.project.project === 'curator' && s.project.source === 'viewing', '★ ?project=work/curator reports on work/curator (the project being looked at)', JSON.stringify(s.project));
    ok(itemOf(s, 'project').words.simple === 'Project curator', 'the section names it: "Project curator"', itemOf(s, 'project').words.simple);
    ok(itemOf(s, 'brief').state === 'ready' && itemOf(s, 'brief').words.simple === 'Brief saved', '★ the brief is read from THAT project (a real brief → Brief saved)', JSON.stringify(itemOf(s, 'brief')));
    ok(itemOf(s, 'foundations').state === 'ready' && itemOf(s, 'foundations').words.simple === '3 foundations', '★ its foundations are counted (3, not 0)', JSON.stringify(itemOf(s, 'foundations')));
    ok(s.state === 'ready', 'brief + a handoff → the section is ready', s.state);

    const bare = agentsOf((await overview('?project=work/bare')).body);
    ok(bare.project.project === 'bare' && itemOf(bare, 'brief').state === 'needs-you' && itemOf(bare, 'brief').words.simple === 'Write the brief', '★ a project with NO brief says Write the brief (the other direction)', JSON.stringify(itemOf(bare, 'brief')));
    ok(itemOf(bare, 'foundations').state === 'off' && itemOf(bare, 'foundations').words.simple === 'Foundations (optional)', '...and no foundations is the optional row', JSON.stringify(itemOf(bare, 'foundations')));

    const none = agentsOf((await overview('')).body);
    ok(none.project.domain === 'work' && none.project.project === 'curator' && none.project.source === 'recent', '★ with no project named: the MOST RECENTLY ACTIVE one (work/curator), never the first found (aaa/aaa)', JSON.stringify(none.project));
    const ghost = agentsOf((await overview('?project=work/nope')).body);
    ok(ghost.project.project === 'curator' && ghost.project.source === 'recent', 'a named project that does not exist falls back to the most recent', JSON.stringify(ghost.project));

    // Pure: recency from a call on this computer that named a project.
    const rows = [
      { domain: 'aaa', project: 'aaa', writtenAt: '2026-12-01T10:00:00.000Z' },
      { domain: 'work', project: 'curator', writtenAt: '2026-12-10T10:00:00.000Z' },
      { domain: 'work', project: 'bare', writtenAt: '2026-12-05T10:00:00.000Z' },
    ];
    const use = new Map([['bare', { lastUsedAt: '2026-12-11T09:00:00.000Z' }]]);
    ok(OV.pickSetupProject(rows, {}).project === 'curator', 'pure: the newest save wins');
    ok(OV.pickSetupProject(rows, { useByName: use }).project === 'bare', 'pure: a newer call naming a project on this computer wins over an older save');
    ok(OV.pickSetupProject(rows, { wanted: ['aaa', 'aaa'], useByName: use }).source === 'viewing', 'pure: the viewed project wins over recency');
    ok(OV.pickSetupProject([], {}) === null, 'pure: no projects → null (the section is not shown)');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§2 — the project\'s folder, by the v4.14.2 rule');
  {
    seam({ 'work/curator': false });
    const idleOv = (await overview('?project=work/curator')).body;
    ok(agentsOf(idleOv).state === 'ready' && !!agentsOf(idleOv).nowYouCan, '★ v4.16.1 an IDLE project without a folder (Set up later): the section is Done and its Now you can line stands', agentsOf(idleOv).state);
    const idle = itemOf(agentsOf(idleOv), 'folder');
    ok(idle && idle.state === 'off' && /^Set up later/.test(idle.words.simple), '★ a project NOT in use here: "Set up later", never To do', JSON.stringify(idle));
    seam({ 'work/curator': true });
    const used = itemOf(agentsOf((await overview('?project=work/curator')).body), 'folder');
    ok(used && used.state === 'needs-you' && used.words.simple === 'Choose the project’s folder', '★ a project in use here: Choose the project\'s folder (To do)', JSON.stringify(used));
    const usedOv = (await overview('?project=work/curator')).body;
    const usedSec = agentsOf(usedOv);
    ok(usedSec.state === 'needs-you' && usedSec.nowYouCan === null, '★ v4.16.1 a project IN USE without a folder (To do): the section header is To do and the Now you can line is not shown', usedSec.state);
    ok(usedOv.sections.filter((x) => x.shown && x.counted && x.state === 'ready').length === usedOv.ready && usedOv.sections.find((x) => x.id === 'agents-brain').state !== 'ready', '★ v4.16.1 the section is not counted ready (N of M follows the rows)', JSON.stringify({ idle: idleOv.ready, used: usedOv.ready, next: usedOv.next }));
    ok(usedOv.ready === idleOv.ready - 1, '...exactly one fewer ready than the idle case', JSON.stringify({ idle: idleOv.ready, used: usedOv.ready }));
    seam({ 'aaa/aaa': true });
    const k = agentsOf((await overview('?project=aaa/aaa')).body);
    ok(k.project.project === 'aaa' && itemOf(k, 'folder') === null, '★ a knowledge-only project (a domain\'s own) has no folder item, even in use', JSON.stringify(k.items.map((i) => i.id)));
    cfg.setProjectRepo('work', 'curator', path.join(TMP, 'repo'));
    const set = itemOf(agentsOf((await overview('?project=work/curator')).body), 'folder');
    ok(set && set.state === 'ready', 'a recorded folder is ready', JSON.stringify(set));
    cfg.setProjectRepo('work', 'curator', null);
    seam({});
    // Pure.
    ok(OV.folderItem({ repo: null, knowledgeOnly: false, inUse: null }).state === 'off', 'pure: in use not known → Set up later (never a need on a guess)');
    ok(OV.folderItem({ repo: '/x', knowledgeOnly: true, inUse: true }) === null, 'pure: knowledge-only → no item, whatever else');
    // The one line that says what the folder is for, in Simple, while it is not set.
    const ov = (await overview('?project=work/curator')).body;
    const html = SP.panelHtml(ov, { pro: false, open: 'agents-brain' });
    ok(html.includes('su-folder-why') && html.includes(SM.FOLDER_WHY.replace(/’/g, '’')), '★ Simple says in one line what the folder is for (CLAUDE.md / AGENTS.md)', SM.FOLDER_WHY);
    ok(/CLAUDE\.md or AGENTS\.md/.test(SM.FOLDER_WHY) && SM.FOLDER_WHY.split(/\s+/).length <= 25, '...one line, naming the two files');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§3 — no code word in Setup\'s Simple text');
  {
    const CODE = /\b[a-z]+_[a-z_]+\b/;
    const textOf = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
    // Every section open in turn, over the route's real answers (in use and not).
    const faults = [];
    for (const use of [{}, { 'work/curator': true }]) {
      seam(use);
      for (const q of ['', '?project=work/curator', '?project=work/bare', '?project=aaa/aaa']) {
        const ov = (await overview(q)).body;
        for (const s of ov.sections) {
          const t = textOf(SP.panelHtml(ov, { pro: false, open: s.id }));
          const m = CODE.exec(t);
          if (m) faults.push(`${q || '(none)'} ${s.id}: "${m[0]}"`);
        }
      }
    }
    seam({});
    ok(faults.length === 0, '★ the rendered Simple panel holds no code token, every section open', faults.join(' | '));
    // Every installer refusal's simple sentence, and an unknown code.
    const bad = Object.entries(REASONS).filter(([, pair]) => CODE.test(pair[0])).map(([k]) => k);
    ok(bad.length === 0, '★ every refusal\'s simple sentence is words, never its code', bad.join(', '));
    ok(!CODE.test(reasonWords('some_new_code').simple), '★ an unknown refusal code says words in Simple (the code stays in Pro)', reasonWords('some_new_code').simple);
    ok(/some_new_code/.test(reasonWords('some_new_code').pro), '...and Pro keeps the code (dumb control: the guard is about Simple only)');
    // Dumb cross-check: the guard's regex does see the v4.16.0 words.
    ok(CODE.test(textOf('<b>No folder recorded (repo_not_set)</b>')), 'control: the guard catches "(repo_not_set)"');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§4 — the Setup ring stands still');
  {
    const fig = { known: true, counted: 6, ready: 5, done: false, need: true };
    const head = SP.headHtml({ fig, title: 'Setup · 5 of 6 ready', next: 'Next: Agents\' brain', dots: [], countNote: '' });
    ok(head.includes('su-ring') && !head.includes('pring-orbit'), '★ the panel head\'s ring draws no orbit (no running animation)', head.slice(0, 300));
    ok(/5\/6|5 of 6/.test(head), '...and it still shows the count');
    const running = PR.progressRingHtml({ size: 52, stages: ['a', 'b', 'c'], stage: 1, stageProgress: 0 });
    ok(running.includes('pring-orbit'), 'control: the kit ring still orbits for RUNNING work (still is opt-in)');
    ok(!PR.progressRingHtml({ size: 52, stages: ['a', 'b', 'c'], stage: 1, stageProgress: 0, still: true }).includes('pring-orbit'), 'still:true → no orbit');
    const mini = SP.miniRingHtml({ counted: 6, ready: 5, size: 24, className: 'rail-setup-mini' });
    ok(!/pring-orbit|animation/.test(mini), 'the rail\'s mini ring is static markup');
    const css = readFileSync(path.join(ROOT, 'src/public/next/views/setup/setup.css'), 'utf8');
    ok(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.mini-ring \.mini-ring-seg[^}]*transition: none/.test(css), 'reduced motion: no transition on the Setup rings');
    ok(/\.su-ring \.pring-orbit \{ display: none; \}/.test(css), 'belt: an orbit inside Setup\'s ring is never drawn');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§5 — the Handoffs banner says loss only when content was lost');
  {
    const OBS = 'observations: no observation time was supplied for 1 observation(s), so the save time was recorded as the observation time — the observation itself is unchanged';
    const FR = 'foundationsRead: dropped 1 entry — each must be a document slug like architecture.md paired with its 64-hex sha256';
    const BODY = 'nextSteps: truncated to 40 items (was 52)';
    const HEAD = 'headline: truncated to 200 chars (was 244)';
    const red = (list) => list.find((n) => n.tone === 'error' && /did not survive/.test(n.title));
    // The store's own verdicts for these notes (the real classifier).
    const kOwner = WS.classifySaveNotes([OBS, FR]);
    const kNoted = WS.classifySaveNotes([OBS]);
    ok(kNoted === 'noted' && kOwner === 'trimmed', 'store: the observation note alone is "noted"; with the foundations-read drop the store says "trimmed" (its fail-safe)', kNoted + ' / ' + kOwner);

    const noted = PM.nowNotices({ lastSaveKind: kNoted, lastSaveNotes: [OBS], lastSaveNote: OBS });
    ok(!red(noted) && noted.length === 0, '★ a NOTED save shows no banner at all', JSON.stringify(noted));
    ok(PM.savedNotedLine(kNoted, [OBS], true).includes('the content itself was stored in full'), '...Pro has one quiet line saying how it was normalised');
    ok(PM.savedNotedLine(kNoted, [OBS], false) === '', '...and Simple has none');

    const owner = PM.nowNotices({ lastSaveKind: kOwner, lastSaveNotes: [OBS, FR], lastSaveNote: OBS });
    ok(!red(owner), '★ the owner\'s save (observation + a dropped foundations-read entry) shows NO red "did not survive"', JSON.stringify(owner));
    const info = owner.find((n) => n.tone === 'info');
    ok(info && info.title === 'The last handoff was saved in full.' && /1 entry in its list of foundations read was not kept/.test(info.line), '...it says the handoff was saved in full and what the receipt lost', JSON.stringify(info));

    const lost = PM.nowNotices({ lastSaveKind: WS.classifySaveNotes([OBS, BODY]), lastSaveNotes: [OBS, BODY], lastSaveNote: OBS });
    const r = red(lost);
    ok(!!r, '★ a save whose BODY was cut short keeps the red banner (the other direction)', JSON.stringify(lost));
    ok(r && r.line.includes(BODY) && !r.line.includes('observation time'), '★ the banner quotes the note that reports the loss, not the first note', r && r.line);

    const clipped = PM.nowNotices({ lastSaveKind: WS.classifySaveNotes([HEAD]), lastSaveNotes: [HEAD] });
    ok(!red(clipped) && clipped.some((n) => n.tone === 'info' && /shortened/.test(n.title)), 'a clipped headline is the quiet info notice, never the red one', JSON.stringify(clipped));
    ok(!!red(PM.nowNotices({ lastSaveKind: 'trimmed' })), 'fail-safe: "trimmed" with no notes to read stays red');
    ok(!!red(PM.nowNotices({ lastSaveKind: 'trimmed', lastSaveNotes: ['__document: truncated to the budget'] })), 'fail-safe: a loss on no recognised field stays red');

    // v4.16.1b — the budget-trim receipt note counts N; labels agree; a clipped headline beside a receipt trim is still said.
    const BUD = 'foundationsRead: 3 item(s) omitted over the state size budget';
    const budLoss = PM.saveLoss(WS.classifySaveNotes([BUD]), [BUD]);
    ok(budLoss.kind === 'receipt' && budLoss.receipts === 3, '★ "foundationsRead: 3 item(s) omitted over the state size budget" counts 3 receipts', JSON.stringify(budLoss));
    ok(PM.saveLoss('trimmed', [FR]).receipts === 1 && PM.saveLoss('trimmed', ['foundationsRead: dropped 2 entries']).receipts === 2, '...and "dropped N" still counts N');
    const budInfo = PM.nowNotices({ lastSaveKind: 'trimmed', lastSaveNotes: [BUD] }).find((n) => n.tone === 'info');
    ok(budInfo && /3 entries in its list of foundations read were not kept/.test(budInfo.line), '...and the banner says 3 entries', budInfo && budInfo.line);
    const both = PM.nowNotices({ lastSaveKind: 'trimmed', lastSaveNotes: [HEAD, BUD] });
    const bothInfo = both.find((n) => n.tone === 'info');
    ok(!red(both) && bothInfo && /3 entries/.test(bothInfo.line) && /shortened/.test(bothInfo.line) && bothInfo.line.includes(HEAD), '★ a clipped headline beside a receipt trim: the info line keeps the "shortened" disclosure and quotes the headline note', JSON.stringify(both));
    const jr = PM.journalNotes([BUD], 'trimmed');
    ok(/^The handoff was saved in full/.test(jr) && !/dropped or truncated/.test(jr), '★ journalNotes labels a receipt-only save the way the banner does ("saved in full")', jr);
    ok(/^A summary or label was shortened \(nothing in the handoff was lost\)/.test(PM.journalNotes([HEAD], 'clipped')), '...a clipped one as shortened, not lost');
    ok(/^Some content was dropped or truncated: /.test(PM.journalNotes([BODY], 'trimmed')), '...a real loss still says so (the other direction)');
    ok(PM.savedNotedLine('trimmed', [BUD], true) === '', 'savedNotedLine stays empty for a non-noted verdict');

    // Rendered: the quiet Pro line appears only in Pro.
    const base = { notices: [], hasSave: false, rail: { steps: [], actions: [] }, needs: [] };
    const proHtml = PP.nowPanel({ ...base, pro: true, savedNote: PM.savedNotedLine('noted', [OBS], true) });
    const simpleHtml = PP.nowPanel({ ...base, pro: false, savedNote: PM.savedNotedLine('noted', [OBS], false) });
    ok(proHtml.includes('data-prj-save-noted') && !simpleHtml.includes('data-prj-save-noted'), 'the normalisation line is drawn in Pro only, as a plain line (not a notice)');
    ok(!/role="alert"/.test(proHtml), '...and nothing in it is an alert');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§6 — the panel names the viewed project in its query');
  {
    ok(SM.overviewQuery({}) === '', 'nothing → no query');
    ok(SM.overviewQuery({ agentsOnly: true }) === '?agentsOnly=1', 'agents only');
    ok(SM.overviewQuery({ viewed: { domain: 'projects', project: 'curator' } }) === '?project=projects%2Fcurator', '★ the viewed project travels as project=domain/project');
    ok(SM.overviewQuery({ agentsOnly: true, viewed: { domain: 'd', project: 'p' } }) === '?agentsOnly=1&project=d%2Fp', 'both');
    ok(SM.overviewQuery({ viewed: { domain: 'a/b', project: 'c' } }) === '', 'a name with a slash is never sent');
    const wire = readFileSync(path.join(ROOT, 'src/public/next/views/setup/wire.js'), 'utf8');
    ok(/overviewQuery\(\{ agentsOnly: S\.ui\.agentsOnly, viewed \}\)/.test(wire) && /curator:viewed-project/.test(wire), 'the wire reads the overview with the viewed project, and re-reads on a change (driven for real by e2e-setup)');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§7 — "project in use here" is computed for real (no projectUse seam), by the SAME rule as Home');
  {
    const DAY = 24 * 3600 * 1000;
    const AT = (ms) => ({ lastAt: NOW - ms });
    const sess = (o) => ({ sid: 's' + Math.random(), client: 'codex', app: null, pid: null, firstAt: NOW - 1, calls: 3, projects: ['idle'], lastProject: 'idle', saveAts: [], ...o });
    must(await WS.createProject('work', 'idle'), 'create idle');
    const real = (sessions) => { R.__setSetupDeps({ usage: { used: {}, started: {} }, sessions, now: NOW }); };   // projectUse NOT seamed
    const folderOf = async (q) => itemOf(agentsOf((await overview(q)).body), 'folder');
    const Q = '?project=work/idle';

    real([]);
    const none = await folderOf(Q);
    ok(none && none.state === 'off' && /^Set up later/.test(none.words.simple), 'no session and no save from here: Set up later', JSON.stringify(none));

    real([sess(AT(2 * DAY))]);
    const inside = await folderOf(Q);
    ok(inside && inside.state === 'needs-you', '★ a listed harness (codex) named the project 2 days ago: To do (real computation)', JSON.stringify(inside));

    real([sess(AT(20 * DAY))]);
    const outside = await folderOf(Q);
    ok(outside && outside.state === 'off', '★ the same session 20 days ago (outside the 14-day window): Set up later', JSON.stringify(outside));

    real([sess({ ...AT(2 * DAY), client: 'mystery-thing' })]);
    const unattributed = await folderOf(Q);
    ok(unattributed && unattributed.state === 'off', '★ an UNATTRIBUTED session naming the project (no listed harness): Set up later, as on Home', JSON.stringify(unattributed));
    // Home's side: the very same facts through attachInUse (routes/setup.js).
    const { attachInUse } = await import('../src/routes/setup.js');
    const homeSays = async (sessions) => {
      const result = { tools: [{ id: 'codex' }, { id: 'claude-code' }], toFix: [] };
      await attachInUse({ project: 'idle', pairs: [], machineIds: [], result, facts: { sessions, open: [], connected: [] }, now: NOW });
      return result.projectUse.inUse;
    };
    ok((await homeSays([sess({ ...AT(2 * DAY), client: 'mystery-thing' })])) === false && (await homeSays([sess(AT(2 * DAY))])) === true && (await homeSays([sess(AT(20 * DAY))])) === false, 'Home\'s attachInUse gives the same three answers on the same facts');

    // A real save from this computer (work/bare was saved by claude-code just now).
    real([]);
    const saved = await folderOf('?project=work/bare');
    ok(saved && saved.state === 'needs-you', '★ a real, recent save from this computer credited to a listed harness: To do (real computation)', JSON.stringify(saved));
    seam({});
  }
} finally {
  server.close();
}

console.log(`\n${fail ? '✗' : '✓'} test-setup-overview-project: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
