#!/usr/bin/env node
/**
 * test-p15-claude-app-skills.js — v4.18.0, the owner's finding P15.
 * OFFLINE, temp homes only (never the real ~/.claude).
 *
 * The Claude app's skills read "~/.claude/skills · read by Claude app ·
 * Unknown". MEASURED on the owner's Macs: the Claude app keeps a local copy of
 * the account's uploaded skills at ~/.claude/skills/synced/<account>/<skill>/
 * SKILL.md. The fixture is the owner's real copy (public skill text, an older
 * release, no stamp) under a FAKE account folder name.
 *
 *   §1 by CONTENT (skill-versions.js classifySkillMdText): the owner's copy is
 *      an earlier release; this app's SKILL.md is current; an edit is
 *      "changed"; CRLF line ends do not change the verdict.
 *   §2 the server (setup-check.js): "Update available · still works" + the
 *      one-line re-upload hint; "Up to date"; "Changed" (never downgraded);
 *      no synced folder → "can't check here" as before; off macOS unverified.
 *   §3 the Pro skills rows: the Claude app's OWN row (from your Claude account,
 *      a local copy), never "~/.claude/skills · read by Claude app"; Claude
 *      Code (terminal)'s folder is its own row; nothing shown twice.
 *   §4 privacy and safety: no account/org id in any payload; the synced
 *      folder is byte-identical (and no file added) after every read.
 */
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let pass = 0;
let fail = 0;
const ok = (c, label, detail) => {
  if (c) { pass++; console.log('  ✓ ' + label); }
  else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : '')); }
};
const section = (t) => console.log('\n' + t);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'scripts', 'fixtures', 'claude-app-synced');
const FAKE = '00000000-0000-4000-8000-000000000000_11111111-1111-4111-8111-111111111111';
const TMP = mkdtempSync(path.join(os.tmpdir(), 'p15-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });
process.env.CURATOR_TEST_SETUP_PLATFORM = 'darwin';

const V = await import('../src/brain/skill-versions.js');
const SC = await import('../src/brain/setup-check.js');
const M = await import('../src/public/next/views/projects/model.js');
const SS = await import('../src/public/next/views/setup-step.js');

const repoSkills = SC.repoSkillHashes(path.join(ROOT, 'skills'));
const known = V.knownSkillVersions();
const sha = (b) => createHash('sha256').update(b).digest('hex');
const ownerCopy = (n) => readFileSync(path.join(FIX, FAKE, n, 'SKILL.md'));
const appCopy = (n) => readFileSync(path.join(ROOT, 'skills', n, 'SKILL.md'));

/** A home whose ~/.claude/skills/synced is the fixture (optionally edited). */
let homes = 0;
function homeWith(edit) {
  const home = path.join(TMP, 'home' + (++homes));
  mkdirSync(path.join(home, '.claude', 'skills'), { recursive: true });
  if (edit !== null) {
    cpSync(FIX, path.join(home, '.claude', 'skills', 'synced'), { recursive: true });
    if (typeof edit === 'function') edit(path.join(home, '.claude', 'skills', 'synced', FAKE));
  }
  return home;
}
/** Every file under a folder → sha (the read-only proof). */
function tree(dir) {
  const out = {};
  const walk = (d, rel) => { for (const n of readdirSync(d).sort()) { const a = path.join(d, n); const st = statSync(a); if (st.isDirectory()) walk(a, rel + n + '/'); else out[rel + n] = sha(readFileSync(a)) + ':' + st.mtimeMs; } };
  walk(dir, '');
  return out;
}
const machine = (home) => SC.collectMachineSetup({ home, repo: '', skillsDir: null, repoSkills, domainsDir: path.join(TMP, 'domains') });
const appOf = (rows) => rows.find((r) => r.id === 'claude-desktop');
const project = (home) => {
  const machineRows = machine(home);
  return SC.collectProjectSetup({ domain: 'projects', project: 'p15', pairs: [], machine: { ids: ['sams-mac-mini-a1b2c3'] }, machineRows,
    repo: null, template: '', usedHere: ['claude-desktop', 'claude-code'], home, now: Date.parse('2026-12-14T13:00:00Z') });
};

section('§1 by content: the owner’s synced copy is an earlier release, matched without a stamp');
for (const n of ['my-curator', 'curator-continuity']) {
  ok(!V.readSkillStamp(ownerCopy(n).toString('utf8')), n + ': the owner’s copy carries no stamp (fixture)');
  const c = V.classifySkillMdText(ownerCopy(n), repoSkills[n], known[n]);
  ok(c.status === 'older' && /^v\d/.test(c.from || '') && /^v\d/.test(c.to || ''), n + ': the owner’s copy is a known earlier release (' + c.from + '–' + c.to + ')', c);
  ok(V.classifySkillMdText(appCopy(n), repoSkills[n], known[n]).status === 'current', n + ': this app’s own SKILL.md is current');
  ok(V.classifySkillMdText(ownerCopy(n).toString('utf8').replace(/\n/g, '\r\n'), repoSkills[n], known[n]).status === 'older', n + ': CRLF line ends: still that earlier release');
  ok(V.classifySkillMdText(ownerCopy(n).toString('utf8') + '\nMy own line.\n', repoSkills[n], known[n]).status === 'changed', n + ': an edited copy is “changed”, never older');
}

section('§2 the server: the Claude app’s skills, from the local copy');
{
  const home = homeWith();
  const before = tree(path.join(home, '.claude', 'skills', 'synced'));
  const app = appOf(machine(home));
  ok(app && app.skills.state === 'optional' && app.skills.word === 'Update available · still works', 'the owner’s copy: “Update available · still works” (optional, never a need)', app && app.skills);
  ok(app && app.skills.hint === SC.CLAUDE_APP_REUPLOAD_HINT && /Customize › Skills/.test(app.skills.hint) && /once per Claude account/.test(app.skills.hint), '…with the one-line re-upload hint', app && app.skills.hint);
  ok(app && app.skills.canUpdate === false, '…and the installer never writes there (canUpdate false)');
  const p = project(home);
  const t = p.tools.find((x) => x.id === 'claude-desktop');
  ok(t && t.skills.state === 'optional' && t.skills.source === 'claude-account' && t.skills.older.join() === 'my-curator,curator-continuity', 'the project row says the same (both skills older)', t && t.skills);
  ok(t && !p.toFix.some((f) => f.tool === 'claude-desktop' && /skill/.test(f.kind || '')), 'no to-fix line for the Claude app’s skills');
  const ev = (t.evidence || []).find((e) => e.heading === 'Skills');
  ok(ev && ev.lines.some((l) => /local copy of your Claude account’s skills: an earlier release’s/.test(l)) && !ev.reveal, 'the evidence names each skill by content, with no folder to reveal', ev);
  ok(SS.skillsUpdateLineOf(t) === SC.CLAUDE_APP_REUPLOAD_HINT, 'the step’s update line is the re-upload hint (never a folder we write)');
  ok(JSON.stringify(tree(path.join(home, '.claude', 'skills', 'synced'))) === JSON.stringify(before), 'READ-ONLY: the synced folder is byte-identical, nothing added');

  const cur = homeWith((acc) => { for (const n of ['my-curator', 'curator-continuity']) writeFileSync(path.join(acc, n, 'SKILL.md'), appCopy(n)); });
  const a2 = appOf(machine(cur));
  ok(a2.skills.state === 'ok' && a2.skills.word === 'Up to date' && !a2.skills.hint, 'this app’s own text: “Up to date”', a2.skills);

  const chg = homeWith((acc) => writeFileSync(path.join(acc, 'my-curator', 'SKILL.md'), Buffer.concat([appCopy('my-curator'), Buffer.from('\nMy note.\n')])));
  const a3 = appOf(machine(chg));
  ok(a3.skills.state === 'optional' && a3.skills.newer.join() === 'my-curator' && a3.skills.older.join() === 'curator-continuity', 'one changed + one older: the update is offered for the older one, the changed one is listed as changed', a3.skills);
  const chg2 = homeWith((acc) => { for (const n of ['my-curator', 'curator-continuity']) writeFileSync(path.join(acc, n, 'SKILL.md'), Buffer.concat([appCopy(n), Buffer.from('\nMy note.\n')])); });
  const a4 = appOf(machine(chg2));
  ok(a4.skills.state === 'ok' && a4.skills.word === 'Changed' && a4.skills.newer.length === 2, 'both changed: “Changed” (working, never downgraded)', a4.skills);

  const none = homeWith(null);
  const a5 = appOf(machine(none));
  ok(a5.skills.state === 'cant-check' && a5.skills.word === 'can’t check here', 'no synced folder: “can’t check here”, as before', a5.skills);
  const t5 = project(none).tools.find((x) => x.id === 'claude-desktop');
  ok(t5.skills.state === 'cant-check' && t5.skills.info === 'claude-app-skills', '…the project row keeps its marker and ⓘ', t5.skills);
  const empty = homeWith((acc) => { rmSync(path.join(acc, 'my-curator'), { recursive: true }); rmSync(path.join(acc, 'curator-continuity'), { recursive: true }); });
  ok(appOf(machine(empty)).skills.state === 'cant-check', 'a synced folder without The Curator’s skills: “can’t check here”');
  const w = SC.claudeAccountSkillsCopy({ home, platform: 'win32', repoSkills });
  ok(w && w.unverified === true && SC.claudeAppSkillsState(w) === null, 'off macOS the location is unverified: never read, “can’t check here”', w);
}

section('§3 the Pro skills rows: the Claude app’s own row, never ~/.claude/skills');
{
  const home = homeWith();
  // Claude Code (terminal)'s own folder holds this app's skills too.
  for (const n of ['my-curator', 'curator-continuity']) cpSync(path.join(ROOT, 'skills', n), path.join(home, '.claude', 'skills', n), { recursive: true });
  const d = project(home);
  const rows = M.skillsFolders(d);
  const app = rows.find((r) => r.id === 'claude-app-skills');
  ok(app && app.folder === 'Claude app’s own skills' && app.kind === 'update' && app.word === 'Update available', 'the Claude app’s row: “Claude app’s own skills” · Update available', app);
  ok(app && app.meta === 'from your Claude account, a local copy · still works · ' + SC.CLAUDE_APP_REUPLOAD_HINT, '…meta: from your Claude account, a local copy · still works · the hint', app && app.meta);
  ok(!rows.some((r) => r !== app && /Claude app/.test(r.meta)), 'no folder row says “read by Claude app”', rows.map((r) => r.folder + ' — ' + r.meta));
  ok(rows.filter((r) => /Claude app’s own skills/.test(r.folder)).length === 1, 'the Claude app’s skills are shown once');
  const none = M.skillsFolders(project(homeWith(null))).find((r) => r.id === 'claude-app-skills');
  ok(none && none.kind === 'unknown' && none.word === 'Unknown' && /can’t check here/.test(none.meta) && none.folder === 'Claude app’s own skills', 'no local copy: its own row, “Unknown · can’t check here”', none);
  const cur = homeWith((acc) => { for (const n of ['my-curator', 'curator-continuity']) writeFileSync(path.join(acc, n, 'SKILL.md'), appCopy(n)); });
  const r2 = M.skillsFolders(project(cur)).find((r) => r.id === 'claude-app-skills');
  ok(r2 && r2.kind === 'ready' && r2.word === 'Up to date' && r2.meta === 'from your Claude account, a local copy', 'current: “Up to date”', r2);
}

section('§3b one server fact on every screen: Setup’s item and the steps say the same, in the Claude app’s own sentence');
{
  const SO = await import('../src/routes/setup-overview.js');
  const IT = await import('../src/public/next/views/setup/items.js');
  const cases = [
    ['older', homeWith(), 'update', 'Update available · still works', /earlier release of The Curator; they still work\. To update, upload/],
    ['current', homeWith((acc) => { for (const n of ['my-curator', 'curator-continuity']) writeFileSync(path.join(acc, n, 'SKILL.md'), appCopy(n)); }), 'ready', 'Up to date', /^The skills in your Claude account are up to date\.$/],
    ['newer', homeWith((acc) => { for (const n of ['my-curator', 'curator-continuity']) writeFileSync(path.join(acc, n, 'SKILL.md'), Buffer.concat([appCopy(n), Buffer.from('\nMine.\n')])); }), 'ready', 'Changed', /changed, or newer than this app; The Curator leaves them as they are\./],
    [null, homeWith(null), 'unknown', 'can’t check here', null],
  ];
  for (const [word, home, state, simple, sentence] of cases) {
    const r = appOf(machine(home));
    ok(SO.skillsWordOf(r) === word, 'Setup’s left list: skillsWordOf = ' + word, SO.skillsWordOf(r));
    const row = SO.claudeAppSkillsRow(r);
    ok(row.state === state && row.words.simple === simple && !/synced|0000/.test(JSON.stringify(row)), 'Setup’s item row: ' + state + ' · “' + simple + '”', row);
    const line = IT.detailRow(row, { pro: false });
    ok(line.title === 'Skills' && line.sub.startsWith(simple) && (state !== 'update' || (line.word === 'Update available' && line.sub === simple + ' · ' + SC.CLAUDE_APP_REUPLOAD_HINT)),
      'the drawer line: Skills — “' + line.sub + '”' + (line.word ? ' · ' + line.word : ''), line);
    const t = project(home).tools.find((x) => x.id === 'claude-desktop');
    const said = SS.claudeAppSkillsSentence(t);
    ok(sentence ? sentence.test(said || '') : said === null, 'the steps’ own sentence: ' + (said || '(can’t check: its own words stand)'), said);
    ok(!/Both skills are installed/.test(said || ''), '…never “Both skills are installed”');
  }
  ok(SO.skillsWordOf({ id: 'codex', skills: { installed: [] } }) !== undefined, 'control: another harness still goes through its folder verdict');
  // The Claude app's Setup item (GET /api/setup/item?id=harness:claude-desktop) carries that row.
  const SCN = await import('../src/routes/setup-connect.js');
  const r0 = appOf(machine(cases[0][1]));
  SCN.__setSetupDeps({ machineRows: [r0], usage: { used: { 'claude-desktop': new Date().toISOString() }, started: {} } });
  const item = await SO.harnessItem({ harnessId: 'claude-desktop' }, Date.now());
  SCN.__setSetupDeps(null);
  const sk = item && item.rows.find((x) => x.id === 'skills');
  ok(sk && sk.state === 'update' && sk.words.simple === 'Update available · still works' && sk.sub.simple === SC.CLAUDE_APP_REUPLOAD_HINT, 'the Claude app’s Setup item: its skills row is the P15 state (never “a guided upload”)', item && item.rows);
}

section('§4 privacy: no account or organisation id leaves the reader');
{
  const home = homeWith();
  const json = JSON.stringify(machine(home)) + JSON.stringify(project(home)) + JSON.stringify(M.skillsFolders(project(home)));
  ok(!json.includes('00000000-0000-4000') && !json.includes('11111111-1111-4111') && !/synced/.test(json), 'no id, no synced/ path in any payload');
}

rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-p15-claude-app-skills: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
