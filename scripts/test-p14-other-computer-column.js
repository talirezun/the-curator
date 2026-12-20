#!/usr/bin/env node
/**
 * test-p14-other-computer-column.js — v4.18.0, the owner's finding P14.
 * OFFLINE: the server's project setup (setup-check.js collectProjectSetup)
 * over a two-computer fixture, then the project page's grid and Pro table
 * (projects/model.js harnessGrid, page.js tableWithComputers) over its result.
 *
 * The owner's case: Antigravity saved on the Mac mini (A, this computer); the
 * Claude app's Code tab merged and saved on the MacBook Pro (B) under scope
 * `claude-code`; both had backed up, B's computers-file backup 23 hours ago.
 * On A the Claude app's row knew "it last saved 2 min ago on MacBook Pro",
 * yet its MacBook Pro column said "No save there" and the column header
 * "as of its backup 23 hr ago".
 *
 *   §1 ONE mapping (setup-check.js creditedRowOf): the row's save and the
 *      column's save are the same save, from the same computer.
 *   §2 the column header's "as of" is the newest arrival: the newest save
 *      when it is newer than the backup; the backup when that is newer; the
 *      fast lane's arrival when the lane is on.
 *   §3 Pro's table carries the same column words.
 *   §4 a terminal Claude Code save (credited to Claude Code) stays Claude Code's.
 *   §5 Home's computer node says shared/arrivals.js' words (v4.19.0).
 */
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let pass = 0;
let fail = 0;
const ok = (c, label, detail) => {
  if (c) { pass++; console.log('  ✓ ' + label); }
  else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : '')); }
};
const section = (t) => console.log('\n' + t);

const TMP = mkdtempSync(path.join(os.tmpdir(), 'p14-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });

const SC = await import('../src/brain/setup-check.js');
const IU = await import('../src/brain/in-use.js');
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');

const NOW = Date.parse('2026-12-14T13:00:00.000Z');
const MIN = 60e3;
const HR = 60 * MIN;
const iso = (ago) => new Date(NOW - ago).toISOString();
const A = 'sams-mac-mini-a1b2c3';
const B = 'pat-macbook-pro-d4e5f6';

const emptyHome = path.join(TMP, 'home');
mkdirSync(emptyHome, { recursive: true });
const machineRows = SC.collectMachineSetup({ home: emptyHome, repo: '', skillsDir: null, domainsDir: path.join(TMP, 'domains') });

/** The route's rule (routes/setup.js rowOfPair): another computer's save has no sessions here. */
const rowOfPair = (connected) => (p) => IU.rowOfSave(
  { at: Date.parse(p && (p.writtenAt || p.lastWriteAt)), harnessId: IU.CLAUDE_CODE_ROW },
  { sessions: [], connected },
);

function setup(pairs, connected = ['claude-desktop']) {
  return SC.collectProjectSetup({
    domain: 'projects', project: 'cedar-notes', pairs, machine: { ids: [A] }, machineRows,
    repo: null, template: '', usedHere: ['claude-desktop', 'antigravity'], rowOfPair: rowOfPair(connected), now: NOW,
  });
}
/** GET /api/computers, as computer A sees it. */
const computersResp = (o = {}) => ({
  ok: true,
  thisComputer: { key: 'install:a1b2c3', name: 'Mac mini', machineIds: [A], installIds: ['a1b2c3'] },
  others: [{ key: 'install:d4e5f6', name: 'MacBook Pro', machineIds: [B], installIds: ['d4e5f6'],
    lastBackupAt: o.backupAt === undefined ? iso(23 * HR) : o.backupAt, lastBackupKnown: o.backupAt !== null, ...(o.lane ? { route: 'lane', laneAt: o.lane } : { route: 'backup', laneAt: null }) }],
});

const PAIRS = [
  { scope: 'antigravity', machine: A, harness: 'Antigravity', writtenAt: iso(12 * MIN) },
  { scope: 'claude-code', machine: B, harness: 'Claude Code', writtenAt: iso(2 * MIN) },
];

section('§1 one mapping: the row and its other-computer column name the same save');
const data = setup(PAIRS);
const app = data.tools.find((t) => t.id === 'claude-desktop');
ok(app && app.saved && app.saved.at === iso(2 * MIN) && app.saved.machine === B && app.saved.thisMachine === false,
  'fixture: the Claude app row’s own save is B’s, 2 min ago (“it last saved 2 min ago on MacBook Pro”)', app && app.saved);
const gB = data.physical.find((g) => !g.thisComputer);
const sB = gB ? gB.installs.flatMap((i) => i.saves) : [];
ok(sB.length === 1 && sB[0].rowId === 'claude-desktop' && sB[0].tool === 'claude-code' && sB[0].label === 'Claude',
  'B’s save is credited to the Claude app’s row (rowId), and named "Claude": nothing says which Claude on another computer', sB);
const grid = M.harnessGrid(data, { now: NOW, pro: true, names: M.computerNameMap(computersResp()) });
const col = grid && grid.computers.find((c) => !c.here);
const appRow = grid && grid.rows.find((r) => r.id === 'claude-desktop');
const cell = appRow && col ? appRow.cells[col.id] : null;
ok(col && col.name === 'MacBook Pro', 'the other column is “MacBook Pro”', col);
ok(cell && cell.kind === 'ready' && cell.text === 'Can continue' && cell.quiet === 'saved 2 min ago', 'the Claude app’s MacBook Pro cell: “Can continue”, saved 2 min ago (v4.19.0 §10: there a save proves it)', cell);
ok(cell && cell.at === app.saved.at, '…the very save the row names', { cell, saved: app.saved });
const agRow = grid && grid.rows.find((r) => r.id === 'antigravity');
ok(agRow && agRow.cells[col.id].text === 'no save from there yet' && agRow.cells[col.id].kind === 'off', 'Antigravity never saved on B: “no save from there yet” there, never amber', agRow && agRow.cells[col.id]);

section('§2 the header’s “as of” is the newest arrival from that computer');
ok(col && col.sub === 'as of its newest save, 2 min ago' && col.asOf === iso(2 * MIN) && col.asOfKind === 'save',
  'a save newer than the backup: “as of its newest save, 2 min ago” (never “as of its backup 23 hr ago”)', col);
ok(col && !/23 hr/.test(col.sub), '…the older computers-file time is not used', col && col.sub);
{
  // v4.19.0: the DRAWN header (e2e-world-v412 a1 G6): the mark once replaced the time, so the column said "via Backup" and no time.
  const drawn = (g) => (/<span role="columnheader"[^>]*data-col="c0">.*?<\/strong>(.*?)<\/span><\/div>/.exec(P.harnessGridHtml(g)) || ['', ''])[1];
  const said = (g) => drawn(g).replace(/<[^>]+>/g, '').trim();
  ok(said(grid) === 'as of its newest save, 2 min ago' && /data-route="curator"/.test(drawn(grid)), '★ the drawn header says the time, beside The Curator’s mark', drawn(grid));
  ok(said(M.harnessGrid(data, { now: NOW, names: M.computerNameMap(computersResp({ lane: iso(30e3) })) })) === 'last change 2 min ago', '…with the lane on too');
  const g2 = M.harnessGrid(data, { now: NOW, names: M.computerNameMap(computersResp({ backupAt: iso(1 * MIN) })) });
  const c2 = g2.computers.find((c) => !c.here);
  ok(c2.sub === 'as of its backup 1 min ago' && c2.asOfKind === 'backup', 'a backup newer than every save names the backup', c2);
  const g3 = M.harnessGrid(data, { now: NOW, names: M.computerNameMap(computersResp({ lane: iso(30e3) })) });
  const c3 = g3.computers.find((c) => !c.here);
  ok(c3.sub === 'last change 2 min ago', 'the lane on: “last change ‹when it was made there›” (v4.19.0 §9.1), never the time its copy arrived', c3);
  ok(c3.asOfKind === 'lane' && c3.asOf === iso(2 * MIN), '…timed by the change itself, not by the copy’s arrival 30 s ago', c3);
  const g4 = M.harnessGrid(data, { now: NOW, names: M.computerNameMap(computersResp({ backupAt: null })) });
  const c4 = g4.computers.find((c) => !c.here);
  ok(c4.sub === 'as of its newest save, 2 min ago', 'no backup known: the newest save still dates the column', c4);
}

section('§3 Pro’s table carries the same column');
{
  const tbl = P.tableWithComputers({ columns: [{ id: 'here', label: 'Mac mini' }], rows: [{ tool: 'claude-desktop', cells: {} }, { tool: 'antigravity', cells: {} }] }, grid);
  const pc = tbl.columns.find((c) => c.id === 'pc-' + col.id);
  ok(pc && pc.label === 'MacBook Pro' && pc.sub === 'as of its newest save, 2 min ago', 'Pro’s column header: “MacBook Pro · as of its newest save, 2 min ago”', pc);
  const r = tbl.rows.find((x) => x.tool === 'claude-desktop');
  // v4.21.0 (design B, HARNESSTAB): a ready cell for another computer says when it was saved, not a second "Can continue".
  ok(r && r.cells['pc-' + col.id] && r.cells['pc-' + col.id].kind === 'ready' && r.cells['pc-' + col.id].text === 'saved 2 min ago', 'Pro’s Claude app cell says the same: ready, saved 2 min ago', r && r.cells);
}

section('§4 a terminal Claude Code save stays Claude Code’s (the same rule, other answer)');
{
  // Neither Claude row connected here: rowOfSave credits Claude Code.
  const d = SC.collectProjectSetup({
    domain: 'projects', project: 'cedar-notes', pairs: PAIRS, machine: { ids: [A] }, machineRows,
    repo: null, template: '', usedHere: ['claude-code', 'antigravity'], rowOfPair: rowOfPair([]), now: NOW,
  });
  const cc = d.tools.find((t) => t.id === 'claude-code');
  const s = d.physical.find((g) => !g.thisComputer).installs.flatMap((i) => i.saves);
  ok(cc && cc.saved.machine === B && s[0] && s[0].rowId === 'claude-code', 'credited to Claude Code: the row and the column agree', { saved: cc && cc.saved, s });
  const g = M.harnessGrid(d, { now: NOW, names: M.computerNameMap(computersResp()) });
  const c = g.computers.find((x) => !x.here);
  const row = g.rows.find((x) => x.id === 'claude-code');
  ok(row && row.cells[c.id].text === 'Can continue' && row.cells[c.id].quiet === 'saved 2 min ago', 'Claude Code’s MacBook Pro cell: “Can continue”, saved 2 min ago', row && row.cells);
  ok(!g.rows.some((x) => x.id === 'claude-desktop' && x.cells[c.id].kind === 'ready'), '…and the Claude app row has no save there', g.rows.map((x) => [x.id, x.cells[c.id]]));
}

section('§5 Home’s computer node says shared/arrivals.js’ words (v4.19.0, contract §9.1)');
{
  // RETIRED BY NAME (v4.19.0): 'Home = the project page’s column header', 'an older server’s backup-first asOf: Home still says the
  // newest arrival' and 'the lane on: Home and the column both say “kept in step · ‹age›”'. A computer now says its LAST CHANGE
  // while the lane is on, and its backup while it is off; arrivals() decides it for Home, the widget and (package U2) this column.
  const HM = await import('../src/public/next/views/home/model.js');
  const { arrivals } = await import('../src/public/next/shared/arrivals.js');
  for (const [on, want] of [[false, 'as of its backup 1 min ago'], [true, 'last change 2 min ago']]) {
    const lane = { on, sentAt: iso(MIN), checkedAt: iso(MIN), arrivedAt: iso(MIN), backupConnected: true };
    const c = { key: 'install:d4e5f6', name: 'MacBook Pro', sentAt: iso(2 * MIN), backupAt: iso(MIN) };
    const h = HM.presenceModel({ ok: true, lane, here: [], hereIdle: [], others: [{ ...c, saves: [{ harnessId: 'claude-desktop', wroteAs: 'claude-code', label: 'Claude app', at: iso(2 * MIN) }] }] }, { now: NOW }).others[0];
    ok(h.asOf === want && h.asOf === arrivals({ lane, computers: [c], now: NOW }).others[0].words, 'the lane ' + (on ? 'on' : 'off') + ': “' + want + '”', h.asOf);
  }
}

rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-p14-other-computer-column: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
