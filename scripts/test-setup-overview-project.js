#!/usr/bin/env node
/**
 * test-setup-overview-project.js — OFFLINE. v4.16.1, rewritten for v4.17.0
 * (package B, overview v2: no `pickSetupProject`, no `?project=`):
 *
 *   §1 NO "PROJECT ON SCREEN": Setup's Agents' brain lists EVERY project on
 *      this computer — in use here as rows, the rest in the fold — whatever
 *      page is open; `?project=` is refused (400); the brief and foundations
 *      never gate the section (DESIGN §5.5), except a project never saved
 *      anywhere ("Waiting for its first handoff").
 *   §2 THE FOLDER, by the v4.14.2 rule: a need (To do, "Set the folder…")
 *      only for a project in use on this computer; an idle one is in the fold
 *      with nothing needed; a knowledge-only project never needs one; the
 *      drill-in row says the same (GET /item).
 *   §3 NO CODE WORD IN SETUP'S SIMPLE TEXT: every Simple string of the v2
 *      overview (each world) and every installer refusal's simple sentence
 *      hold no `[a-z]+_[a-z_]+` token.
 *   §4 THE RING STANDS STILL (unchanged).
 *   §5 THE HANDOFFS BANNER (unchanged).
 *   §7 "in use here" is computed for real (no projectUse seam), by the SAME
 *      rule as Home (routes/setup.js attachInUse).
 */
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'setup-ov-project-')));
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
  fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500) : ''}`);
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
const BASE_DEPS = { usage: { used: {}, started: {} }, sessions: [], now: NOW, machineRows: [], computer: { name: 'Test Mac', named: true }, backup: { configured: false }, snoozes: [], needs: { ok: true, computing: false, projects: [] } };
const seam = (use) => R.__setSetupDeps({ ...BASE_DEPS, projectUse: use });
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
  section('§1 — no "project on screen": every project on this computer');
  {
    const refused = await overview('?project=' + encodeURIComponent('work/curator'));
    ok(refused.status === 400 && refused.body.reason === 'bad_request', '★ ?project= is refused (Setup is about this computer, not the page on screen)', refused);
    ok(typeof OV.pickSetupProject === 'undefined' && typeof OV.folderItem === 'undefined', '★ pickSetupProject and folderItem are gone');
    seam({ 'work/curator': true, 'work/bare': true, 'aaa/aaa': false });
    const ov = (await overview('')).body;
    const s = agentsOf(ov);
    const ids = [...s.items, ...((s.fold && s.fold.items) || [])].map((i) => i.id).sort();
    ok(ids.join() === 'project:aaa/aaa,project:work/bare,project:work/curator', '★ every project is listed (in use as rows, the rest in the fold)', ids);
    ok(s.items.map((i) => i.id).sort().join() === 'project:work/bare,project:work/curator' && s.fold.items[0].id === 'project:aaa/aaa', 'in use here → rows; not in use → the fold', [s.items.map((i) => i.id), s.fold.items.map((i) => i.id)]);
    ok(!s.items.some((i) => /brief|foundation/i.test(i.summary.simple)), '★ the brief and foundations never gate the section (bare has no brief, curator has one)', s.items.map((i) => i.summary.simple));
    must(await WS.createProject('work', 'unsaved'), 'create unsaved');
    const u = agentsOf((await overview('')).body);
    const un = u.items.find((i) => i.id === 'project:work/unsaved');
    ok(un && un.state === 'waiting' && un.mark.word.simple === 'Waiting for its first handoff', '★ the one exception: a project never saved anywhere is in use, "Waiting for its first handoff"', un);
    rmSync(path.join(DOM, 'work', 'state', 'unsaved'), { recursive: true, force: true });
    seam({});
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§2 — the project\'s folder, by the v4.14.2 rule');
  {
    const FOLDER = { needId: 'folder', title: 'This project’s folder is not set on Test Mac.' };
    const needs = { ok: true, computing: false, projects: ['curator', 'bare'].map((p) => ({ slug: p, domain: 'work', needs: [FOLDER], checkedAt: new Date(NOW - 60e3).toISOString(), inUse: true })) };
    R.__setSetupDeps({ ...BASE_DEPS, projectUse: { 'work/curator': true, 'work/bare': false }, needs });
    const ov = (await overview('')).body;
    const s = agentsOf(ov);
    const used = s.items.find((i) => i.id === 'project:work/curator');
    ok(used && used.state === 'needs-you' && used.act.target.flow === 'folder' && used.act.words.simple === 'Set the folder…', '★ a project in use here without a folder: To do, "Set the folder…"', used);
    const idle = s.fold.items.find((i) => i.id === 'project:work/bare');
    ok(idle && idle.state === 'off' && idle.mark.count === 0 && idle.summary.simple === 'Not in use here · nothing needed', '★ a project NOT in use here: in the fold, nothing needed (never To do)', idle);
    ok(s.state === 'needs-you' && s.nowYouCan === null, 'the section follows its rows (To do, no Now you can line)', s.state);
    ok(ov.sections.filter((x) => x.place === 'main' && x.counted && x.state === 'ready').length === ov.ready, 'N of M follows the rows');
    const row = (await (await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/item?id=project%3Awork%2Fcurator`)).json()).rows.find((r) => r.id === 'folder');
    ok(row && row.state === 'needs-you' && row.words.simple === 'Choose the project’s folder', 'the drill-in says the same (Choose the project\'s folder)', row);
    const rowIdle = (await (await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/item?id=project%3Awork%2Fbare`)).json()).rows.find((r) => r.id === 'folder');
    ok(rowIdle && rowIdle.state === 'off' && /^Set up later/.test(rowIdle.words.simple), '…and "Set up later" for the idle one', rowIdle);
    R.__setSetupDeps({ ...BASE_DEPS, projectUse: { 'aaa/aaa': true }, needs: { ok: true, computing: false, projects: [{ slug: 'aaa', domain: 'aaa', needs: [FOLDER], checkedAt: new Date(NOW - 60e3).toISOString(), inUse: true }] } });
    const k = agentsOf((await overview('')).body).items.find((i) => i.id === 'project:aaa/aaa');
    ok(k && k.mark.kind === 'ready' && k.state === 'ready', '★ a knowledge-only project (a domain\'s own) never needs a folder, even in use', k);
    const kr = (await (await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/item?id=project%3Aaaa%2Faaa`)).json()).rows.map((r) => r.id);
    ok(!kr.includes('folder'), '…and its drill-in has no folder row', kr);
    seam({});
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§3 — no code word in Setup\'s Simple text');
  {
    const CODE = /\b[a-z]+_[a-z_]+\b/;
    const simpleStrings = (o, out = []) => {
      if (Array.isArray(o)) { o.forEach((x) => simpleStrings(x, out)); return out; }
      if (o && typeof o === 'object') { for (const [k, v] of Object.entries(o)) { if (k === 'simple' && typeof v === 'string') out.push(v); else simpleStrings(v, out); } }
      return out;
    };
    const faults = [];
    for (const use of [{}, { 'work/curator': true }]) {
      seam(use);
      for (const t of simpleStrings((await overview('')).body)) { const m = CODE.exec(t); if (m) faults.push(`"${m[0]}" in "${t}"`); }
      for (const id of ['project:work/curator', 'project:aaa/aaa', 'backup', 'api-key']) {
        for (const t of simpleStrings(await (await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/item?id=${encodeURIComponent(id)}`)).json())) { const m = CODE.exec(t); if (m) faults.push(`${id}: "${m[0]}"`); }
      }
    }
    seam({});
    ok(faults.length === 0, '★ every Simple string of the overview and the drill-ins holds no code token', faults.join(' | '));
    // Every installer refusal's simple sentence, and an unknown code.
    const bad = Object.entries(REASONS).filter(([, pair]) => CODE.test(pair[0])).map(([k]) => k);
    ok(bad.length === 0, '★ every refusal\'s simple sentence is words, never its code', bad.join(', '));
    ok(!CODE.test(reasonWords('some_new_code').simple), '★ an unknown refusal code says words in Simple (the code stays in Pro)', reasonWords('some_new_code').simple);
    ok(/some_new_code/.test(reasonWords('some_new_code').pro), '...and Pro keeps the code (dumb control: the guard is about Simple only)');
    ok(CODE.test('No folder recorded (repo_not_set)'), 'control: the guard catches "(repo_not_set)"');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§4 — the Setup ring stands still');
  {
    const running = PR.progressRingHtml({ size: 52, stages: ['a', 'b', 'c'], stage: 1, stageProgress: 0 });
    ok(running.includes('pring-orbit'), 'control: the kit ring still orbits for RUNNING work (still is opt-in)');
    ok(!PR.progressRingHtml({ size: 52, stages: ['a', 'b', 'c'], stage: 1, stageProgress: 0, still: true }).includes('pring-orbit'), 'still:true → no orbit');
    const mini = SP.miniRingHtml({ counted: 6, ready: 5, size: 24, className: 'rail-setup-mini' });
    ok(!/pring-orbit|animation/.test(mini), 'the rail\'s mini ring is static markup');
    // v4.17.0 (integration): before the first reading the rail draws the SAME still
    // ring (one quiet segment), never the v1 dashed circle.
    const blank = SP.miniRingHtml({ counted: 0, ready: 0, size: 24, className: 'rail-setup-mini' });
    ok(/class="mini-ring rail-setup-mini"/.test(blank) && (blank.match(/mini-ring-seg/g) || []).length === 1 && !/is-done|dashed|pring-orbit/.test(blank),
      'the rail ring before any reading: one still, empty segment of the same ring', blank);
    const shell = readFileSync(path.join(ROOT, 'src/public/next/shell.css'), 'utf8');
    ok(!/rail-setup-blank|dashed/.test(shell.split('\n').filter((l) => /rail-setup/.test(l)).join('\n')), 'no dashed v1 placeholder is styled for the rail\'s Setup entry');
    const css = readFileSync(path.join(ROOT, 'src/public/next/views/setup/setup.css'), 'utf8');
    ok(/@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.mini-ring \.mini-ring-seg[^}]*transition: none/.test(css), 'reduced motion: no transition on the Setup rings');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§5 — the Handoffs banner says loss only when content was lost');
  {
    const OBS = 'observations: no observation time was supplied for 1 observation(s), so the save time was recorded as the observation time — the observation itself is unchanged';
    const FR = 'foundationsRead: dropped 1 entry — each must be a document slug like architecture.md paired with its 64-hex sha256';
    const BODY = 'nextSteps: truncated to 40 items (was 52)';
    const HEAD = 'headline: truncated to 200 chars (was 244)';
    const red = (list) => list.find((n) => n.tone === 'error' && /lost some words/.test(n.title));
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
    ok(r && r.actions[0].attrs['data-words'].includes(BODY) && !r.actions[0].attrs['data-words'].includes('observation time'), '★ the words for the agent quote the note that reports the loss, not the first note', r && r.line);

    const clipped = PM.nowNotices({ lastSaveKind: WS.classifySaveNotes([HEAD]), lastSaveNotes: [HEAD] });
    ok(clipped.length === 0 && [true, false].every((pro) => /was shortened\. Nothing in the handoff was lost\./.test(PM.savedNotedLine('clipped', [HEAD], pro))), 'a clipped headline is no card (the owner, 28 December: nothing to fix, no card), and one quiet line in the handoff itself, in Simple and in Pro', JSON.stringify(clipped));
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
    // v4.18.0 (P13): never on the Handoffs tab (Simple or Pro); in Pro, ONE quiet line inside that save's reader.
    const page = PP.projectPage({ title: 'p', domain: 'd', project: 'p', sentence: 's.', last: null, savedNote: PM.savedNotedLine('noted', [OBS], true) });
    ok(!page.includes('data-prj-save-noted') && !/normalised|observation time/.test(page), 'P13: the page never shows how a save was normalised', page.slice(0, 200));
    const proHtml = PP.noteDrawerBody({ parts: [], pro: true, savedNote: PM.savedNotedLine('noted', [OBS, OBS], true) });
    ok((proHtml.match(/data-prj-save-noted/g) || []).length === 1, 'P13: the save\'s panel draws it, as ONE plain line (not a notice)', proHtml.slice(0, 300));
    ok(/\(and 1 more\)$/.test(PM.savedNotedLine('noted', [OBS, OBS], true)), 'P13: several notes are one line ("and N more")');
    ok(!/role="alert"/.test(proHtml), '...and nothing in it is an alert');
  }

  // ─────────────────────────────────────────────────────────────────────
  section('§7 — "project in use here" is computed for real (no projectUse seam), by the SAME rule as Home');
  {
    const DAY = 24 * 3600 * 1000;
    const AT = (ms) => ({ lastAt: NOW - ms });
    const sess = (o) => ({ sid: 's' + Math.random(), client: 'codex', app: null, pid: null, firstAt: NOW - 1, calls: 3, projects: ['idle'], lastProject: 'idle', saveAts: [], ...o });
    must(await WS.createProject('work', 'idle'), 'create idle');
    // Saved once, from ANOTHER computer: the project exists everywhere, and is in use here only by this computer's own evidence.
    must(await WS.saveWorkingState('work', { project: 'idle', headline: 'elsewhere', nowState: 'e'.repeat(120), harness: 'codex', machine: 'other-computer' }), 'save idle elsewhere');
    const real = (sessions) => { R.__setSetupDeps({ ...BASE_DEPS, sessions }); };   // projectUse NOT seamed
    const groupOf = async (id) => { const sec = agentsOf((await overview('')).body); return [...sec.items, ...((sec.fold && sec.fold.items) || [])].find((i) => i.id === id) || null; };
    const ID = 'project:work/idle';

    real([]);
    const none = await groupOf(ID);
    ok(none && none.group === 'idle' && none.state === 'off', 'no session and no save from here: not in use (the fold, nothing needed)', none);

    real([sess(AT(2 * DAY))]);
    const inside = await groupOf(ID);
    ok(inside && inside.group === 'in-use', '★ a listed harness (codex) named the project 2 days ago: in use here (real computation)', inside);

    real([sess(AT(20 * DAY))]);
    const outside = await groupOf(ID);
    ok(outside && outside.group === 'idle', '★ the same session 20 days ago (outside the 14-day window): not in use', outside);

    real([sess({ ...AT(2 * DAY), client: 'mystery-thing' })]);
    const unattributed = await groupOf(ID);
    ok(unattributed && unattributed.group === 'idle', '★ an UNATTRIBUTED session naming the project (no listed harness): not in use, as on Home', unattributed);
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
    const saved = await groupOf('project:work/bare');
    ok(saved && saved.group === 'in-use', '★ a real, recent save from this computer credited to a listed harness: in use (real computation)', saved);
    seam({});
  }
  section('§8 — P9: one classifier, every surface; a linked AGENTS.md is ONE file (lumina shape)');
  {
    const { symlinkSync, copyFileSync } = await import('node:fs');
    const SC = await import('../src/brain/setup-check.js');
    const AI = await import('../src/public/next/shared/agent-instructions.js');
    must(await WS.createProject('work', 'lantern'), 'create lantern');
    must(await WS.saveWorkingState('work', { project: 'lantern', headline: 'lantern save', nowState: 'w'.repeat(120), harness: 'claude-code' }), 'lantern save');
    const repo = path.join(TMP, 'lantern-app');
    mkdirSync(repo);
    // The scrubbed real-state fixture: the person's own working-state section (lumina's shape).
    copyFileSync(path.join(ROOT, 'scripts', 'fixtures', 'real-states', 'macbook', 'repos', 'lantern-app', 'CLAUDE.md'), path.join(repo, 'CLAUDE.md'));
    symlinkSync('CLAUDE.md', path.join(repo, 'AGENTS.md'));
    cfg.setProjectRepo('work', 'lantern', repo);
    const item = await (await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/item?id=${encodeURIComponent('project:work/lantern')}`)).json();
    const files = (item.rows || []).filter((r) => /^file:/.test(r.id));
    const said = JSON.stringify(files);
    ok(files.length === 1 && files[0].id === 'file:CLAUDE.md', 'Setup lists ONE file: CLAUDE.md (AGENTS.md links to it)', files.map((r) => r.id));
    ok(files[0] && files[0].state !== 'update' && files[0].state !== 'needs-you' && !/Update available|older block/.test(said) && /Your own working-state section · left as it is/.test(said) && /AGENTS\.md links to it/.test(said),
      'Setup: the person\'s own section — no Update, no ◆, nothing to do', said.slice(0, 400));
    ok(!files[0] || !files[0].act, '…and no press');
    // The same file through the project page's reading.
    const r = SC.collectProjectSetup({ domain: 'work', project: 'lantern', pairs: [{ scope: 'claude-code', machine: 'm1', harness: 'claude-code', writtenAt: new Date().toISOString() }, { scope: 'codex', machine: 'm1', harness: 'codex', writtenAt: new Date().toISOString() }],
      machine: { ids: ['m1'] }, machineRows: [], home: path.join(TMP, 'home'), repo: { path: repo, source: 'set', exists: true }, template: AI.TEMPLATE, addedTools: ['claude-code', 'codex'] });
    const reading = { ...r, repo: { path: repo, exists: true } };
    const pf = PM.instructionFiles(reading);
    ok(pf.length === 1 && pf[0].name === 'CLAUDE.md' && pf[0].kind === 'ready' && /your own/.test(pf[0].word) && (pf[0].links || []).includes('AGENTS.md') && pf[0].readers.length === 2,
      'the project page: ONE file, CLAUDE.md, the person\'s own (no chip of a need), read by both harnesses', pf);
    ok(!PM.needsItems(reading, { machineWord: 'Mac' }).some((it) => /instruction|AGENTS|CLAUDE/i.test(it.reason || '')), 'the project page: no instructions need', PM.needsItems(reading, { machineWord: 'Mac' }).map((x) => x.reason));
    for (const t of r.tools) ok(t.block && t.block.state === 'ok', `${t.id}: its block step is OK (the classifier's word: your own)`, t.block && [t.block.state, t.block.word]);
    // A known older section: the quiet "Update available · still works", never ◆ "old".
    ok(JSON.stringify(PM.fileWord({ present: true, hasBlock: true, current: false, updateReady: true, blockState: 'update-ready' })) === JSON.stringify({ kind: 'update', word: 'Update available · still works' }), 'an earlier section: grey "Update available · still works" (one state, one word)');
    ok(SC.instructionLinkTo(path.join(repo, 'AGENTS.md')) === 'CLAUDE.md' && SC.instructionLinkTo(path.join(repo, 'CLAUDE.md')) === null, 'instructionLinkTo: the link names its target; the target is no link');
  }
  section('§10 — v4.26.0: CLAUDE.md imports a file with an older section: the need stays, under that file’s name');
  {
    const { symlinkSync } = await import('node:fs');
    const AI = await import('../src/public/next/shared/agent-instructions.js');
    const SW = await import('../src/brain/setup-install/section-write.js');
    must(await WS.createProject('work', 'imports'), 'create imports');
    const old = SW.knownCompositions({ domain: 'work', project: 'imports' }).find((c) => !c.current).text;
    const rowsOf = async (n, imported, files, links = {}) => {
      const repo = path.join(TMP, 'imports-' + n);
      mkdirSync(repo, { recursive: true });
      writeFileSync(path.join(repo, 'CLAUDE.md'), `@${imported}\n`);
      for (const [f, t] of Object.entries(files)) writeFileSync(path.join(repo, f), t);
      for (const [f, to] of Object.entries(links)) symlinkSync(to, path.join(repo, f));
      cfg.setProjectRepo('work', 'imports', repo);
      const item = await (await fetch(`http://127.0.0.1:${PORT}/api/setup/connect/item?id=${encodeURIComponent('project:work/imports')}`)).json();
      return (item.rows || []).filter((r) => /^file:/.test(r.id));
    };
    const needs = (r) => !!r && ['update', 'needs-you'].includes(r.state) && !!r.act;
    const a = await rowsOf('agents', 'AGENTS.md', { 'AGENTS.md': old });
    ok(a.length === 1 && a[0].id === 'file:AGENTS.md' && needs(a[0]), 'AGENTS.md imported: one row, named AGENTS.md, with the need', a.map((r) => [r.id, r.state]));
    const g = await rowsOf('gemini', 'GEMINI.md', { 'GEMINI.md': old });
    const gr = g.find((r) => r.id === 'file:CLAUDE.md');
    ok(gr && gr.state === 'update' && !gr.act && /in GEMINI\.md/.test(gr.words.simple), '★ GEMINI.md imported (its own row is read-only): a row still says the need and names it, with no press (nothing would be written)', g.map((r) => [r.id, r.state, r.words.simple]));
    mkdirSync(path.join(TMP, 'imports-docs', 'docs'), { recursive: true });
    const { scanInstructions } = await import('../src/brain/setup-install/instructions-scan.js');
    const { defaultIO } = await import('../src/brain/setup-install/common.js');
    writeFileSync(path.join(TMP, 'imports-docs', 'docs', 'a.md'), old);
    const d = await rowsOf('docs', 'docs/a.md', {});
    const dr = d.find((r) => r.id === 'file:CLAUDE.md');
    const plan = await scanInstructions({ repo: path.join(TMP, 'imports-docs'), domain: 'work', project: 'imports', harnessesHere: ['claude-code'], io: defaultIO(), platform: 'darwin' });
    ok(plan.recommendation.write.length === 0 && dr && dr.state === 'update' && !dr.act && /in docs\/a\.md/.test(dr.words.simple) && /never edits/.test(dr.sub && dr.sub.simple || ''), '★ docs/a.md imported: its plan writes nothing, so its row names the file and has no Update… press', [plan.recommendation.write, dr]);
    const l = await rowsOf('link', 'AGENTS.md', { 'GEMINI.md': old }, { 'AGENTS.md': 'GEMINI.md' });
    const lr = l.find((r) => r.id === 'file:CLAUDE.md');
    const lp = await scanInstructions({ repo: path.join(TMP, 'imports-link'), domain: 'work', project: 'imports', harnessesHere: ['claude-code', 'codex'], io: defaultIO(), platform: 'darwin' });
    ok(lp.recommendation.write.length === 0 && lr && lr.state === 'update' && !lr.act && /in AGENTS\.md/.test(lr.words.simple), '★ AGENTS.md is a link (no row of its own): the need stays, with no press (the plan writes nothing)', l.map((r) => [r.id, r.state, r.words.simple]));
  }
  section('§9 — orchestrateItems: cloud is not counted as a computer and cloud-only projects are skipped');
  {
    const at = new Date().toISOString();
    const pcA = { agent: 'claude-code/macbook-pro-111111', harness: 'claude-code', lastSaved: at };
    const pcB = { agent: 'codex/mac-mini-222222', harness: 'codex', lastSaved: at };
    const cloudA = { agent: 'claude/cloud-a1b2c3-web', harness: 'claude', lastSaved: at };
    const cloudB = { agent: 'chatgpt/cloud-a1b2c3-web', harness: 'chatgpt', lastSaved: at };
    const items = await OV.orchestrateItems([
      { domain: 'work', project: 'one-pc-cloud', on: false, eligible: true, agents: [pcA, cloudA] },
      { domain: 'work', project: 'two-pcs-cloud', on: false, eligible: true, agents: [pcA, pcB, cloudA] },
      { domain: 'work', project: 'cloud-only', on: false, eligible: true, agents: [cloudA, cloudB] },
    ]);
    const one = items.find((i) => i.id === 'orchestrate:work/one-pc-cloud');
    const two = items.find((i) => i.id === 'orchestrate:work/two-pcs-cloud');
    ok(one && one.summary.simple === '2 agents use this project', '1 computer + 1 cloud agent omits "on 2 computers"', one && one.summary);
    ok(two && two.summary.simple === '3 agents use this project, on 2 computers', '2 computers + 1 cloud agent counts 2 computers (not 3)', two && two.summary);
    ok(!items.some((i) => i.id === 'orchestrate:work/cloud-only'), '2 cloud agents without a computer agent are not listed as orchestratable', items.map((i) => i.id));
  }
} finally {
  server.close();
}

console.log(`\n${fail ? '✗' : '✓'} test-setup-overview-project: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
