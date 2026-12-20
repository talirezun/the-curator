#!/usr/bin/env node
/**
 * test-p15-claude-app-skills.js — v4.18.0, the owner's finding P15; §5-§6 v4.19.0 (the plugin place).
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
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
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
const machine = (home, extra = {}) => SC.collectMachineSetup({ home, repo: '', skillsDir: null, repoSkills, domainsDir: path.join(TMP, 'domains'), ...extra });
const appOf = (rows) => rows.find((r) => r.id === 'claude-desktop');
const project = (home, extra) => {
  const machineRows = machine(home, extra);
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
  ok(a5.skills.state === 'cant-check' && a5.skills.word === 'Not checked here', 'no synced folder: “Not checked here”, the one wording (v4.19.0, F15)', a5.skills);
  const t5 = project(none).tools.find((x) => x.id === 'claude-desktop');
  ok(t5.skills.state === 'cant-check' && t5.skills.info === 'claude-app-skills', '…the project row keeps its marker and ⓘ', t5.skills);
  const empty = homeWith((acc) => { rmSync(path.join(acc, 'my-curator'), { recursive: true }); rmSync(path.join(acc, 'curator-continuity'), { recursive: true }); });
  ok(appOf(machine(empty)).skills.state === 'cant-check', 'a synced folder without The Curator’s skills: “can’t check here”');
  for (const platform of ['win32', 'linux']) { const w = SC.claudeAccountSkillsCopy({ home, platform, repoSkills, env: {} }); ok(w && w.unverified === true && SC.claudeAppSkillsState(w) === null, platform + ' without the measured folder: unverified, “Not checked here”', w); }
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
  ok(app && /^v\d+\.\d+\.\d+(–v\d+\.\d+\.\d+)? in your account · v\d+\.\d+\.\d+ available$/.test(app.meta), '…meta: the version in your account · the version here (the hint is said once, in the skills step)', app && app.meta);
  ok(!rows.some((r) => r !== app && /Claude app/.test(r.meta)), 'no folder row says “read by Claude app”', rows.map((r) => r.folder + ' — ' + r.meta));
  ok(rows.filter((r) => /Claude app’s own skills/.test(r.folder)).length === 1, 'the Claude app’s skills are shown once');
  const none = M.skillsFolders(project(homeWith(null))).find((r) => r.id === 'claude-app-skills');
  ok(none && none.kind === 'unknown' && none.word === 'Not checked here' && /^No copy here · an upload counts on every computer$/.test(none.meta) && none.meta.length < 60 && none.folder === 'Claude app’s own skills', 'no local copy: “Not checked here · No copy here · an upload counts on every computer” (short, never “Unknown”)', none);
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
    ['not-checked', homeWith(null), 'unknown', 'Not checked here', null],
  ];
  for (const [word, home, state, simple, sentence] of cases) {
    const r = appOf(machine(home));
    ok(SO.skillsAnswerOf(r).status === word, 'Setup’s left list: the one answer = ' + word, SO.skillsAnswerOf(r));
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
  ok(SO.skillsAnswerOf({ id: 'codex', skills: { installed: [] } }).status === 'missing', 'control: another harness still goes through its folder verdict');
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

// ─────────────────────────────────────────────────────────────────────────
// v4.19.0 — the account's skills now live in PLUGINS (rpm/<plugin>/skills/…);
// the synced/ folder stopped changing. Synthetic ids and folders only.
// ─────────────────────────────────────────────────────────────────────────
const ACCT = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
const ORG = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000002';
const ORG2 = 'cccccccc-cccc-4ccc-8ccc-000000000003';
const NAMES = ['my-curator', 'curator-continuity'];
const OLD = (n) => ownerCopy(n); // an earlier release's text (the owner's fixture)
const NEW = (n) => appCopy(n);
const DAY = 86400000;
const T_OLD = Date.parse('2026-10-05T10:00:00Z');
const T_MID = Date.parse('2026-12-01T10:00:00Z');
const T_NEW = Date.parse('2026-12-14T13:04:25Z');
const setTime = (p, ms) => utimesSync(p, new Date(ms), new Date(ms));
/** ~/.claude/skills/synced/<acct>/<skill>/SKILL.md for each [name, text, mtime]. */
function addSynced(home, rows) {
  for (const [name, text, mtime] of rows) {
    const d = path.join(home, '.claude', 'skills', 'synced', ACCT + '_' + ORG, name);
    mkdirSync(d, { recursive: true });
    writeFileSync(path.join(d, 'SKILL.md'), text);
    setTime(path.join(d, 'SKILL.md'), mtime);
  }
}
/** sessions/<a>/<b>/rpm with a manifest listing `entries` and folders for those with `folder !== false`. */
function addPlugins(home, entries, { a = ACCT, b = ORG, rawManifest = null, rpmLink = false } = {}) {
  const rpm = path.join(home, 'Library', 'Application Support', 'Claude', 'local-agent-mode-sessions', a, b, 'rpm');
  mkdirSync(rpm, { recursive: true });
  const plugins = [];
  entries.forEach((e, i) => {
    const id = e.id || 'plugin_SYNTH' + a.slice(0, 2) + b.slice(0, 2) + i + e.name.replace(/[^a-z]/g, '').slice(0, 6);
    if (e.listed !== false) plugins.push({ id, name: e.name, updatedAt: e.updatedAt, marketplaceKind: e.kind || 'account_uploads', marketplaceName: 'My Uploads', convertedSkill: true });
    if (e.folder === false) return;
    const dir = path.join(rpm, id.replace(/[^A-Za-z0-9_-]/g, '_'), 'skills', e.name);
    mkdirSync(dir, { recursive: true });
    const md = path.join(dir, 'SKILL.md');
    if (e.link) { writeFileSync(path.join(TMP, 'target-' + i + '.md'), e.text); symlinkSync(path.join(TMP, 'target-' + i + '.md'), md); } else writeFileSync(md, e.text);
    if (e.mtime) setTime(md, e.mtime);
  });
  writeFileSync(path.join(rpm, 'manifest.json'), rawManifest !== null ? rawManifest : JSON.stringify({ lastUpdated: '2026-12-14T13:04:44Z', plugins }));
  return rpm;
}
const copyOf = (home, extra = {}) => SC.claudeAccountSkillsCopy({ home, platform: 'darwin', repoSkills, now: Date.parse('2026-12-15T10:00:00Z'), ...extra });
const statusOf = (c, n) => c && c.skills && (c.skills.find((x) => x.skill === n) || {}).status;
const bareHome = () => { const h = path.join(TMP, 'home' + (++homes)); mkdirSync(h, { recursive: true }); return h; };
const iso = (ms) => new Date(ms).toISOString();

section('§5 two places, newest real copy wins (v4.19.0)');
{
  // only the plugins (a Mac with no synced folder: the Mac mini)
  let h = bareHome();
  addPlugins(h, NAMES.map((n) => ({ name: n, text: OLD(n), updatedAt: iso(T_NEW), mtime: T_NEW })));
  let c = copyOf(h);
  ok(NAMES.every((n) => statusOf(c, n) === 'older') && c.missing.length === 0, 'only the plugin place: read, both older', c);
  ok(/^v\d+\.\d+\.\d+$/.test((c && c.here) || ''), 'the version this app ships is named (“here”): ' + (c && c.here), c);
  // only the old place
  h = bareHome(); addSynced(h, NAMES.map((n) => [n, OLD(n), T_OLD]));
  ok(NAMES.every((n) => statusOf(copyOf(h), n) === 'older'), 'only the synced folder: read as before');
  // neither
  ok(copyOf(bareHome()) === null, 'neither place: null (“no copy here”)');
  // both: a stale synced copy that EQUALS this app's text must not outvote a newer, older-release plugin copy
  h = bareHome();
  addSynced(h, NAMES.map((n) => [n, NEW(n), T_OLD]));
  addPlugins(h, NAMES.map((n) => ({ name: n, text: OLD(n), updatedAt: iso(T_NEW), mtime: T_NEW })));
  c = copyOf(h);
  ok(NAMES.every((n) => statusOf(c, n) === 'older'), 'both: the NEWER plugin copy (an earlier release) beats an old leftover that looks current', c);
  // both, the other way: a newer synced copy beats an older plugin copy
  h = bareHome();
  addSynced(h, NAMES.map((n) => [n, NEW(n), T_NEW + DAY]));
  addPlugins(h, NAMES.map((n) => ({ name: n, text: OLD(n), updatedAt: iso(T_MID), mtime: T_MID })));
  ok(NAMES.every((n) => statusOf(copyOf(h), n) === 'current'), 'both: a newer synced copy beats an older plugin copy (time decides, not the place)');
  // the owner's MacBook: synced = old releases (October), plugin = this app's text
  h = bareHome();
  addSynced(h, NAMES.map((n) => [n, OLD(n), T_OLD]));
  addPlugins(h, NAMES.map((n) => ({ name: n, text: NEW(n), updatedAt: iso(T_NEW), mtime: T_NEW })));
  ok(NAMES.every((n) => statusOf(copyOf(h), n) === 'current'), 'the MacBook case: an old synced copy no longer says “Update available” once the account’s plugin copy is current');
  // per skill: one skill newer in the plugin, the other only in synced
  h = bareHome();
  addSynced(h, NAMES.map((n) => [n, OLD(n), T_OLD]));
  addPlugins(h, [{ name: 'my-curator', text: NEW('my-curator'), updatedAt: iso(T_NEW), mtime: T_NEW }]);
  c = copyOf(h);
  ok(statusOf(c, 'my-curator') === 'current' && statusOf(c, 'curator-continuity') === 'older', 'per skill: each judged by its own newest copy', c);
  // several organisations: the newest wins whatever its folder order
  h = bareHome();
  addPlugins(h, NAMES.map((n) => ({ name: n, text: NEW(n), updatedAt: iso(T_NEW), mtime: T_NEW })), { b: ORG });
  addPlugins(h, NAMES.map((n) => ({ name: n, text: OLD(n), updatedAt: iso(T_MID), mtime: T_MID })), { b: ORG2 });
  ok(NAMES.every((n) => statusOf(copyOf(h), n) === 'current'), 'two organisations: the newest copy wins');
  h = bareHome();
  addPlugins(h, NAMES.map((n) => ({ name: n, text: OLD(n), updatedAt: iso(T_NEW), mtime: T_NEW })), { b: ORG });
  addPlugins(h, NAMES.map((n) => ({ name: n, text: NEW(n), updatedAt: iso(T_MID), mtime: T_MID })), { b: ORG2 });
  ok(NAMES.every((n) => statusOf(copyOf(h), n) === 'older'), '…and the newest wins in the other folder order too');
  // equal times: the cautious reading
  h = bareHome();
  addPlugins(h, NAMES.map((n) => ({ name: n, text: NEW(n), updatedAt: iso(T_NEW), mtime: T_NEW })), { b: ORG });
  addPlugins(h, NAMES.map((n) => ({ name: n, text: OLD(n), updatedAt: iso(T_NEW), mtime: T_NEW })), { b: ORG2 });
  ok(NAMES.every((n) => statusOf(copyOf(h), n) === 'older'), 'equal times: the copy that is out of date counts (never a stale copy called current)');
}

section('§5w Windows: %APPDATA%\\Claude\\rpm\\<id>\\<id> (F25, measured 2026-12-15)');
{
  const winHome = (entries, o = {}) => {
    const h = bareHome(); const a = o.a || ACCT; const b = o.b || ORG;
    const roaming = o.roaming || path.join(h, 'AppData', 'Roaming');
    const rpm = path.join(roaming, 'Claude', 'rpm', a, b); mkdirSync(rpm, { recursive: true });
    const plugins = entries.map((e, i) => { const id = 'plugin_WINSECRET' + i; const dir = path.join(rpm, id, 'skills', e.name); mkdirSync(dir, { recursive: true });
      const md = path.join(dir, 'SKILL.md'); if (e.link) { writeFileSync(path.join(TMP, 'win-target.md'), e.text); symlinkSync(path.join(TMP, 'win-target.md'), md); } else writeFileSync(md, e.text);
      return { id, name: e.name, updatedAt: iso(T_NEW), marketplaceKind: e.kind || 'account_uploads' }; });
    writeFileSync(path.join(rpm, 'manifest.json'), JSON.stringify({ plugins })); return h;
  };
  const win = (h, env = {}) => SC.claudeAccountSkillsCopy({ home: h, platform: 'win32', repoSkills, env, now: Date.parse('2026-12-15T10:00:00Z') });
  const crlf = (b) => Buffer.from(String(b).replace(/\r?\n/g, '\r\n'));
  let c = win(winHome(NAMES.map((n) => ({ name: n, text: NEW(n) }))));
  ok(NAMES.every((n) => statusOf(c, n) === 'current') && !c.missing.length, '★ both skills are read there', c);
  c = win(winHome(NAMES.map((n) => ({ name: n, text: crlf(NEW(n)) }))));
  ok(NAMES.every((n) => statusOf(c, n) === 'current'), '★ Windows line endings do not make a copy “changed” (the comparison is by content, the stamp is not needed)', c);
  c = win(winHome(NAMES.map((n) => ({ name: n, text: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), crlf(OLD(n))]) }))));
  ok(NAMES.every((n) => statusOf(c, n) === 'older'), '…nor a byte-order mark: an earlier release is still that release', c);
  const ids = JSON.stringify(c); ok(![ACCT, ORG, 'WINSECRET', 'rpm', 'AppData', TMP].some((x) => ids.includes(x)), '★ no id, plugin name or path leaves the function', ids);
  c = win(winHome([{ name: 'my-curator', text: NEW('my-curator'), link: true }, { name: 'curator-continuity', text: NEW('curator-continuity') }]));
  ok(statusOf(c, 'my-curator') === undefined && c.missing.join() === 'my-curator', '★ a link is never followed', c);
  ok(SC.skillsAnswer(SC.claudeAppSkillsState(c)).word === '1 of 2 skills', 'one of the two there: “1 of 2 skills”, as for every agent');
  ok(win(winHome(NAMES.map((n) => ({ name: n, text: NEW(n), kind: 'other' })))) === null, 'a plugin that is not your own upload does not count');
  const linked = bareHome(); const real = winHome(NAMES.map((n) => ({ name: n, text: NEW(n) }))); mkdirSync(path.join(linked, 'AppData', 'Roaming', 'Claude'), { recursive: true }); symlinkSync(path.join(real, 'AppData', 'Roaming', 'Claude', 'rpm'), path.join(linked, 'AppData', 'Roaming', 'Claude', 'rpm'));
  ok(win(linked).unverified === true, 'the rpm folder itself a link (a junction): not read', win(linked));
  ok(win(bareHome(), { APPDATA: path.join(real, 'AppData', 'Roaming') }).unverified === true, 'an %APPDATA% outside this person’s folder is never read');
  const moved = bareHome(); const other = path.join(moved, 'Profile', 'Roaming'); cpSync(path.join(real, 'AppData', 'Roaming'), other, { recursive: true });
  ok(NAMES.every((n) => statusOf(win(moved, { APPDATA: other }), n) === 'current'), 'one inside it is');
}

section('§5b what does NOT count');
{
  const one = (e, extra) => { const h = bareHome(); if (extra && extra.synced) addSynced(h, extra.synced); addPlugins(h, e, extra && extra.opts); return h; };
  const base = { name: 'my-curator', text: NEW('my-curator'), updatedAt: iso(T_NEW), mtime: T_NEW };
  const synOld = [['my-curator', OLD('my-curator'), T_OLD]];
  const viaSynced = (e, opts) => statusOf(copyOf(one([e], { synced: synOld, opts })), 'my-curator');
  ok(viaSynced(base) === 'current', 'control: a listed plugin copy counts');
  ok(viaSynced({ ...base, listed: false }) === 'older', 'a plugin folder the manifest does not list is a leftover: ignored');
  ok(viaSynced({ ...base, folder: false }) === 'older', 'a listed plugin whose folder is missing: skipped, never a fault');
  ok(viaSynced({ ...base, kind: 'other_catalog' }) === 'older', 'a plugin from another catalogue: ignored');
  ok(viaSynced({ ...base, name: 'something-else' }) === 'older', 'a plugin with another name: ignored');
  ok(viaSynced({ ...base, id: '../escape' }) === 'older', 'a plugin id that is a path: ignored');
  ok(viaSynced({ ...base, link: true }) === 'older', 'a SKILL.md that is a symlink: never followed');
  ok(viaSynced(base, { rawManifest: '{ not json' }) === 'older', 'a malformed manifest: no plugin copy');
  ok(viaSynced(base, { rawManifest: JSON.stringify({ plugins: 'nope' }) }) === 'older', 'a manifest whose plugins is not a list: no plugin copy');
  ok(viaSynced(base, { rawManifest: JSON.stringify({ plugins: [], pad: 'x'.repeat(1100 * 1024) }) }) === 'older', 'a manifest over 1 MB: not read');
  // a time that cannot be trusted falls back to the file's time
  ok(viaSynced({ ...base, updatedAt: 'not a date' }) === 'current', 'an unparsable updatedAt: the file’s time is used');
  ok(viaSynced({ ...base, updatedAt: iso(Date.parse('2027-06-01T00:00:00Z')), mtime: T_OLD - DAY }) === 'older', 'an updatedAt in the future: not trusted, the file’s (older) time is used');
  // a symlinked id folder or rpm is never walked
  const h = bareHome();
  const real = path.join(TMP, 'elsewhere');
  addPlugins(h, [base], { a: ACCT, b: ORG });
  const sessions = path.join(h, 'Library', 'Application Support', 'Claude', 'local-agent-mode-sessions');
  rmSync(path.join(sessions, ACCT), { recursive: true });
  mkdirSync(real, { recursive: true });
  symlinkSync(real, path.join(sessions, ACCT));
  ok(copyOf(h) === null, 'a linked account folder: never followed');
  // read-only + no ids out
  const h2 = bareHome();
  addSynced(h2, NAMES.map((n) => [n, OLD(n), T_OLD]));
  addPlugins(h2, NAMES.map((n) => ({ name: n, text: NEW(n), updatedAt: iso(T_NEW), mtime: T_NEW })));
  const before = JSON.stringify(tree(path.join(h2, 'Library'))) + JSON.stringify(tree(path.join(h2, '.claude')));
  const c = copyOf(h2);
  const out = JSON.stringify(c);
  ok(!out.includes('aaaaaaaa') && !out.includes('bbbbbbbb') && !/plugin_|rpm|synced/.test(out), 'no account, organisation or plugin id, no path, in the result', out);
  ok(JSON.stringify(tree(path.join(h2, 'Library'))) + JSON.stringify(tree(path.join(h2, '.claude'))) === before, 'READ-ONLY: both places byte-identical after the read');
  ok(SC.claudeAccountSkillsCopy({ home: h2, platform: 'linux', repoSkills }).unverified === true, 'off macOS: unverified, nothing read');
}

section('§6 every surface says the same (v4.19.0)');
{
  const h = homeWith(null);
  addPlugins(h, NAMES.map((n) => ({ name: n, text: OLD(n), updatedAt: iso(T_NEW), mtime: T_NEW })));
  const p = project(h);
  const t = p.tools.find((x) => x.id === 'claude-desktop');
  const WORDS = /^v\d+\.\d+\.\d+(–v\d+\.\d+\.\d+)? in your account · v\d+\.\d+\.\d+ available$/;
  ok(t.skills.state === 'optional' && WORDS.test(SS.skillsVersionWords(t)), 'the project page reads the plugin copy: “' + SS.skillsVersionWords(t) + '”', t.skills);
  const rows = M.skillsFolders(p);
  const app = rows.find((r) => r.id === 'claude-app-skills');
  ok(app.kind === 'update' && app.word === 'Update available' && WORDS.test(app.meta) && !/Customize/.test(app.meta), 'Pro row: ↑ Update available · the versions · no cut-off instruction', app);
  // v4.21.0 (owner H4): the skills check left the TABLE (it is the skills row above, said once); the harness drawer's step keeps it.
  const table = M.stepsTableModel(p, {});
  ok(!('curator' in table.rows.find((r) => r.tool === 'claude-desktop').cells), 'the table no longer repeats the skills check per harness');
  const cell = M.stepsRow(p.tools.find((x) => x.id === 'claude-desktop'), p, {}).cells.curator;
  ok(cell.kind === 'update' && cell.text === 'Update available' && WORDS.test(cell.line), 'the drawer’s skills step: the same marker, the same words, the same versions', cell);
  const said = SS.claudeAppSkillsSentence(t);
  ok(/earlier release/.test(said) && said.includes(SC.CLAUDE_APP_REUPLOAD_HINT), 'the step says how to update, in full', said);
  const ev = (t.evidence || []).find((e) => e.heading === 'Skills');
  ok(ev && ev.lines.some((l) => WORDS.test(l.replace(/\.$/, ''))), 'the evidence line carries the same versions', ev);
  // a FOLDER's older copy: the same marker and words as the Claude app's row
  const hf = homeWith(null);
  for (const n of NAMES) { mkdirSync(path.join(hf, '.claude', 'skills', n), { recursive: true }); writeFileSync(path.join(hf, '.claude', 'skills', n, 'SKILL.md'), OLD(n)); }
  // a synthetic list of releases (v4.17.1 = the fixture's text, v4.18.0 = this app's): a full older folder is then a KNOWN release
  const synth = Object.fromEntries(NAMES.map((n) => [n, [{ from: 'v4.17.1', to: 'v4.17.1', files: { 'SKILL.md': sha(OLD(n)) } }, { from: 'v4.18.0', to: 'v4.18.0', files: Object.fromEntries(Object.entries(repoSkills[n]).map(([k, v]) => [k, typeof v === 'string' ? v : v.sha])) }]]));
  const pf = project(hf, { knownSkills: synth });
  const fold = M.skillsFolders(pf).find((r) => r.id !== 'claude-app-skills');
  ok(fold && fold.kind === 'update' && fold.word === 'Update available' && /v\d+\.\d+\.\d+(–v\d+\.\d+\.\d+)? here · v\d+\.\d+\.\d+ available/.test(fold.meta) && !/Works|still works/.test(fold.word + fold.meta), 'a skills folder with an older copy: ↑ Update available · versions, not “Works · update available · still works”', fold);
  const tcell = M.stepsRow(pf.tools.find((x) => x.id === 'claude-code'), pf, {}).cells.curator;
  ok(tcell.kind === 'update' && tcell.text === 'Update available' && / here · v\d+\.\d+\.\d+ available/.test(tcell.line), 'its drawer step says the same', tcell);
  // no copy: not a fault, said once
  const none = project(homeWith(null)).tools.find((x) => x.id === 'claude-desktop');
  const nrow = M.claudeAppSkillsRow(none);
  ok(nrow.kind === 'unknown' && nrow.word === 'Not checked here' && /an upload counts on every computer/.test(nrow.meta), 'no copy: “Not checked here”, short; the full sentence is the drawer’s', nrow);
  const pn = project(homeWith(null));
  const ncell = M.stepsRow(pn.tools.find((x) => x.id === 'claude-desktop'), pn, {}).cells.curator;
  ok(ncell.kind === 'unknown' && ncell.text === 'not checked here', 'the drawer’s skills step says the same word', ncell);
  const SO = await import('../src/routes/setup-overview.js');
  const row = SO.claudeAppSkillsRow(appOf(machine(h)));
  ok(row.state === 'update' && WORDS.test((row.words.pro.split(' · ').slice(2).join(' · '))), 'Setup’s item: Pro carries the versions', row.words);
  const row0 = SO.claudeAppSkillsRow(appOf(machine(homeWith(null))));
  ok(row0.state === 'unknown' && /holds no copy/.test(row0.sub.simple) && /every computer on the same Claude account/.test(row0.sub.pro) && row0.sub.simple.length < row0.sub.pro.length, 'Setup’s item: no copy — short in Simple, the upload fact in Pro', row0.sub);
  // the drawer's skills step: the account's, what was found, how to update; never "this computer only" + "can't read"
  const g = (m) => (m.groups || []).find((x) => x.label === 'Skills');
  const dm = M.harnessDrawerModel(t, p, { pro: true, machineWord: 'computer' });
  const sg = g(dm);
  ok(sg && sg.route === 'your Claude account' && sg.rows[0].title === 'Its skills, in your Claude account' && /Update available · v/.test(sg.rows[0].sub) && sg.rows[0].sub.includes(SC.CLAUDE_APP_REUPLOAD_HINT), 'the drawer’s Skills group: your Claude account, what was found, how to update', sg);
  const dn = g(M.harnessDrawerModel(none, project(homeWith(null)), { pro: true, machineWord: 'computer' }));
  ok(dn && dn.route === 'your Claude account' && /^Not checked here\. This computer holds no copy/.test(dn.rows[0].sub) && !/can’t read/.test(JSON.stringify(dn)) && !/this computer only/.test(JSON.stringify(dn)), 'no copy: the drawer says so, never “this computer only” or “can’t read”', dn);
}

rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-p15-claude-app-skills: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
