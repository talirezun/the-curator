#!/usr/bin/env node
/**
 * test-sync-page.js — OFFLINE. The Sync page's model and markup
 * (views/sync/{model,page}.js, phase 5, CONTRACT-sync-v480), in plain Node,
 * in both modes.
 *
 *   §1 the ONE status sentence, from real-shaped readings — including every
 *      count that could not be taken (said, never drawn as 0).
 *   §2 the Up, Down and Shared Brain rows: words and chips (closed vocabulary).
 *   §3 Pro's figure strip, By domain and Files models (filter, window, cap).
 *   §4 the header in both modes: Simple has no strip and no tabs; Pro has
 *      Now · Changes · Connection; the checking mark sits INSIDE the sentence.
 *   §5 the panels: Now's quiet lines (the no-undo line in both modes, "More in
 *      Pro" in Simple only); Changes; Connection's rows and the token fact.
 *   §6 the alerts' parts: an error in full (title, rest, support line), an
 *      outcome, a warning; the "···" options, disabled while busy.
 *   §7 the kit guard: page.js and the sync.css layout block draw no `syn-`
 *      class that names a row, chip, note, table or fold; the page imports
 *      only kit parts.
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf, protectedTexts } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/public/next/views/sync/model.js');
const P = await import('../src/public/next/views/sync/page.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

const NOW = Date.parse('2026-11-30T12:00:00Z');
const H2 = new Date(NOW - 2 * 3600 * 1000).toISOString();
const M4 = new Date(NOW - 4 * 60 * 1000).toISOString();
const status = { configured: true, repoUrl: 'https://github.com/you/knowledge-backup', lastSync: H2, changesCount: 22, uncommittedCount: 18, unpushedCommits: 1 };
const remote = { configured: true, remoteChecked: true, behindFiles: 3, behindCommits: 1, checkedAt: M4, byDomain: { work: 3 } };

// ═══════════════════════════════════════════════════════════════════════════
section('§1 the ONE status sentence');
{
  const s = M.statusSentence({ status, remote }, NOW);
  ok(s === 'Backed up to github.com/you/knowledge-backup. Last backed up 2 hr ago. 22 changes here are not on GitHub yet; 3 on GitHub are not here yet.', 'the mockup\'s sentence, from readings', s);
  ok(M.statusSentence({ status: { ...status, changesCount: 0 }, remote: { ...remote, behindFiles: 0 } }, NOW).endsWith('Everything here is on GitHub; nothing new on GitHub.'), 'nothing either way');
  ok(M.statusSentence({ status: { ...status, changesCount: 1 }, remote: { ...remote, behindFiles: 1 } }, NOW).endsWith('1 change here is not on GitHub yet; 1 on GitHub is not here yet.'), 'singulars');
  const unknownUp = M.statusSentence({ status: { ...status, changesCount: null }, remote }, NOW);
  ok(/The changes here could not be counted;/.test(unknownUp) && !/\b0 changes/.test(unknownUp), 'a local count that could not be taken is SAID, never 0', unknownUp);
  const failed = M.statusSentence({ status, remote: { configured: true, remoteChecked: false, behindFiles: null } }, NOW);
  ok(/GitHub could not be checked for changes\.$/.test(failed) && !/\b0 on GitHub/.test(failed), 'a failed remote check is said, never 0 (P5-D6)', failed);
  ok(/checking GitHub for changes\.$/.test(M.statusSentence({ status, remote: null, remoteLoading: true }, NOW)), 'a check still running says so');
  ok(/; GitHub not checked yet\.$/.test(M.statusSentence({ status, remote: null, remoteLoading: false }, NOW)), 'no reading yet is "not checked yet", never a failure (e2e: right after connecting)');
  ok(M.downRow(null, false, NOW).meta === 'Not checked yet' && M.downRow(null, false, NOW).status.kind === 'unknown', 'the Down row says the same');
  ok(/No backup recorded yet on this computer\./.test(M.statusSentence({ status: { ...status, lastSync: null }, remote }, NOW)), 'no recorded sync: "No backup recorded yet", never "never"');
  ok(M.repoShown('git@github.com:you/k.git') === 'github.com/you/k' && M.repoShown('https://github.com/a/b.git') === 'github.com/a/b', 'the repository shown without scheme or .git');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 the rows');
{
  const up = M.upRow(status);
  ok(up.title === 'Up · this computer → GitHub' && up.meta === '22 files changed here since the last backup (4 in commits not yet pushed)', 'Up: N files, the committed part named', up.meta);
  ok(up.status.kind === 'needs-you' && up.status.count === 22 && up.status.label === 'to send', 'Up chip: "22 to send"');
  ok(M.upRow({ ...status, changesCount: 0 }).status.kind === 'ready' && M.upRow({ ...status, changesCount: null }).status.kind === 'unknown', 'Up chip: Ready at 0, Unknown when not counted');
  const down = M.downRow(remote, false, NOW);
  ok(down.meta === '3 files changed on another computer · checked 4 min ago', 'Down: N files · checked ‹age›', down.meta);
  ok(down.status.kind === 'needs-you' && down.status.label === 'to bring in', 'Down chip: "3 to bring in"');
  const dn = M.downRow({ configured: true, remoteChecked: false, behindFiles: null, remoteError: 'Could not reach GitHub to check for incoming changes.', checkedAt: M4 }, false, NOW);
  ok(/^Could not be checked: Could not reach GitHub/.test(dn.meta) && dn.status.kind === 'unknown' && !/\b0\b/.test(dn.meta), '"could not be checked" when null — never 0', dn.meta);
  ok(M.downRow(null, true, NOW).meta === 'Checking GitHub…', 'not read yet: "Checking GitHub…"');
  ok(M.downRow({ ...remote, behindFiles: 0 }, false, NOW).meta === 'Nothing new on GitHub · checked 4 min ago', 'Down at 0');
  const sb = M.sharedBrainRow(['Group Notes · pushed 2 days ago']);
  ok(sb.title === 'Shared Brain' && sb.meta === 'Separate from this backup — Group Notes · pushed 2 days ago', 'Shared Brain: separate from this backup', sb.meta);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 Pro\'s models');
{
  const tiles = M.syncTiles({ status, remote, domains: ['articles', 'work', 'lectures', 'business'] }, NOW);
  ok(tiles.map((t) => t.label).join(' · ') === 'Not on GitHub · In commits · Not here yet · Last backed up · Domains', 'five tiles, the mockup\'s order');
  ok(tiles[0].value === '22' && tiles[1].value === '4' && tiles[2].value === '3' && tiles[3].value === '2 hr ago' && tiles[4].value === '4', 'their figures', JSON.stringify(tiles));
  ok(M.syncTiles({ status: { ...status, changesCount: null }, remote: null, domains: [] }, NOW).slice(0, 3).every((t) => t.value === 'unknown'), 'an unknown figure is "unknown", never 0');
  const pending = {
    up: { total: 3, byDomain: { articles: 2, lectures: 1 }, files: [
      { path: 'articles/wiki/concepts/retry-storm.md', change: 'changed', domain: 'articles' },
      { path: 'articles/wiki/concepts/new.md', change: 'new', domain: 'articles' },
      { path: 'lectures/wiki/w1.md', change: 'deleted', domain: 'lectures' }], truncated: false },
    down: { total: 2, byDomain: { work: 2 }, files: [{ path: 'work/a.md', change: 'new', domain: 'work' }, { path: 'README.md', change: 'changed', domain: '' }], truncated: false },
  };
  const rows = M.byDomainRows({ domains: ['articles', 'business', 'lectures', 'work'], pending, remote });
  ok(JSON.stringify(rows) === JSON.stringify([
    { domain: 'articles', up: 2, down: 0 }, { domain: 'business', up: 0, down: 0 }, { domain: 'lectures', up: 1, down: 0 }, { domain: 'work', up: 0, down: 2 }]), 'By domain: every domain, Up and Down', JSON.stringify(rows));
  const unknownDown = M.byDomainRows({ domains: ['a'], pending: { up: { byDomain: {} } }, remote: { remoteChecked: false, behindFiles: null } });
  ok(unknownDown[0].down === null, 'Down unknown → null per row, never 0');
  const fr = M.fileRows({ pending, dir: 'up', filter: '', all: false });
  ok(fr.rows.length === 3 && fr.rows[0].change === 'changed' && fr.rows[2].domain === 'lectures', 'Files (Up): rows with change and domain');
  ok(M.filesShownLine(fr, '') === 'Showing 3 of 3', 'Showing N of M');
  const frd = M.fileRows({ pending, dir: 'down', filter: '', all: false });
  ok(frd.rows[1].domain === 'top level', 'a top-level file is in "top level"');
  const ff = M.fileRows({ pending, dir: 'up', filter: 'NEW', all: false });
  ok(ff.rows.length === 1 && M.filesShownLine(ff, 'NEW') === 'Showing 1 of 1 matching “NEW”', 'the filter: case-insensitive, said', M.filesShownLine(ff, 'NEW'));
  const many = { up: { total: 1234, files: Array.from({ length: 200 }, (_, i) => ({ path: 'b/p' + i + '.md', change: 'new', domain: 'b' })), truncated: true, byDomain: { b: 1234 } } };
  const fm = M.fileRows({ pending: many, dir: 'up', filter: '', all: false });
  ok(fm.rows.length === M.FILES_WINDOW && fm.more === 150, 'a window of 50, the rest behind Show all');
  ok(M.filesShownLine(fm, '') === 'Showing 50 of 1,234 · the list stops at 200 files; the counts are complete', 'the cap is said, with the true total', M.filesShownLine(fm, ''));
  ok(M.fileRows({ pending: many, dir: 'up', filter: '', all: true }).rows.length === 200, 'Show all: every listed file');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 the header, both modes');
{
  const base = { sentence: M.statusSentence({ status, remote }, NOW), statusMark: '<span class="sync-checking"> — checking…</span>', primaryHtml: '<button id="btn-sync-now">Back up now</button>', menuHtml: '<button id="sync-more">···</button>', tiles: M.syncTiles({ status, remote, domains: ['a'] }, NOW), tab: 'changes', connected: true };
  const simple = P.syncHeader({ ...base, pro: false });
  const pro = P.syncHeader({ ...base, pro: true });
  // 2026-12-02 (B-25): the place reads Backup on screen; the view id stays sync.
  ok(/<p class="kit-op-kicker"><span>Backup<\/span><\/p><h1 class="kit-op-title">Backup and your computers<\/h1>/.test(simple), 'kicker Backup, title "Backup and your computers" (the object page)');
  ok(/<p class="kit-op-status"><span class="kit-op-status-text">Backed up to [^<]*not here yet\.<\/span><span class="sync-checking"> — checking…<\/span><\/p>/.test(simple), 'the checking mark sits INSIDE the status paragraph, after the counts it qualifies');
  ok(!/role="tablist"/.test(simple) && !/cur-ov/.test(simple), 'Simple: no tab strip, no figure strip');
  ok(/data-kit-tabs="synt"/.test(pro) && /cur-ov/.test(pro), 'Pro: the tab strip and the figure strip');
  ok(/aria-selected="true"[^>]*data-kit-tab="changes"/.test(pro), 'Pro: the remembered tab is the selected one');
  ok([...pro.matchAll(/data-kit-tab="([a-z]+)"/g)].map((m) => m[1]).join() === 'now,changes,connection', 'Now · Changes · Connection');
  ok(/id="btn-sync-now"/.test(simple) && /id="sync-more"/.test(simple) && /sync-page-info/.test(simple), 'Back up now, "···" and the page ⓘ in both');
  const notConnected = P.syncHeader({ pro: true, sentence: M.NOT_CONNECTED_SENTENCE, connected: false });
  ok(!/role="tablist"/.test(notConnected) && !/cur-ov/.test(notConnected), 'not connected: no tabs and no strip in either mode');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 the panels');
{
  const rows = [M.upRow(status), M.downRow(remote, false, NOW), { ...M.sharedBrainRow(['x']), action: { label: 'Open', attrs: { 'data-syn-act': 'open-shared' } } }];
  const sNow = P.nowPanel({ active: true, rows });
  const sFoot = P.footChild({ pro: false, backupHtml: '<div class="sync-backup">B</div>' });
  const pFoot = P.footChild({ pro: true, backupHtml: '<div class="sync-backup">B</div>' });
  const sw = words(sNow);
  const fw = words(sFoot);
  ok(/Up · this computer → GitHub/.test(sw) && /Down · GitHub → this computer/.test(sw) && /Shared Brain/.test(sw), 'Now: the three rows');
  ok(/22 to send/.test(sw) && /3 to bring in/.test(sw), 'their chips');
  ok(/class="sync-backup"/.test(sFoot) && /class="sync-backup"/.test(pFoot), 'the foot holds the backup report in BOTH modes (under every tab)');
  ok(fw.includes(M.SYNC_UNDO_NOTE) && words(pFoot).includes(M.SYNC_UNDO_NOTE), 'the no-undo line in BOTH modes, never-pro');
  ok(/data-never-pro>The Curator has no revert control/.test(pFoot), '...marked data-never-pro');
  ok(fw.includes(M.MENU_NOTE), 'where Disconnect lives');
  ok(fw.includes('More in Pro: Send only and Get only, changes by domain, the list of files. Turn on Pro ›'), 'Simple: the one quiet "More in Pro" line, with Turn on Pro');
  ok(!/More in Pro/.test(words(pFoot)), 'Pro: no "More in Pro"');
  ok(/data-syn-act="open-shared"/.test(sNow) && /data-syn-act="pro-on"/.test(sFoot), 'Open (Shared Brain) and Turn on Pro are page actions');
  ok(/ hidden>/.test(P.nowPanel({ pro: true, active: false, rows })), 'a panel that is not the tab is hidden, never removed');
  const ch = P.changesPanel({ active: true, runButtonsHtml: '<button id="btn-sync-push">Send only</button><button id="btn-sync-pull">Get updates only</button>', domainRows: [{ domain: 'articles', up: 2, down: null }], dotOf: () => 'cur-sb-dot-2', filter: 'x"y', dir: 'down', upTotal: 3, downTotal: 2, filesHtml: '<p>F</p>' });
  ok(/id="btn-sync-push"/.test(ch) && /id="btn-sync-pull"/.test(ch), 'Changes: Send only and Get updates only');
  ok(/data-kit-table="syn-domains"/.test(ch) && /cur-sb-dot-2/.test(ch) && />unknown</.test(ch), 'By domain: the kit table, the identity dot, an unknown Down said as such');
  ok(/value="x&quot;y"/.test(ch), 'the filter value is escaped');
  ok(/aria-checked="true"[^>]*data-kit-seg="down">Down 2</.test(ch) && /data-kit-seg="up">Up 3</.test(ch), 'Up / Down segmented, with the counts, Down selected');
  const files = P.filesRegion({ rows: [{ path: '<script>.md', change: 'new', domain: 'a' }], more: 2, listed: 3 }, 'Showing 1 of 3', null, 'ready');
  ok(/&lt;script&gt;\.md/.test(files) && !/<script>/.test(files), 'a file path is escaped');
  ok(/id="syn-files-all"/.test(files), 'Show all when more are listed');
  ok(/aria-busy="true"/.test(P.filesRegion(null, '', null, 'loading')), 'reading: said, busy');
  const conn = P.connectionPanel({ active: true, repo: 'github.com/you/k', token: M.tokenFact({ token: 'works', tokenEndsAt: new Date(Date.now() + 243 * 864e5).toISOString() }), folder: '~/Knowledge', busy: false });
  const cw = words(conn);
  ok(/Repository github\.com\/you\/k · branch main/.test(cw) && /Open GitHub access/.test(cw) && !/Replace/.test(cw), 'Connection: the repository, and one door to its token');
  ok(/Folder this backup is bound to ~\/Knowledge · the folder cannot change while connected/.test(cw), 'the bound folder, ~-relative');
  ok(/GitHub token works · 8 months left · on this computer only/.test(cw), 'the token fact: it works, how long, and where it is', cw);
  ok(/Disconnect this repository/.test(cw) && /data-syn-act="disconnect-open"[^>]*>|<button[^>]*data-kit-btn="destructive"[^>]*data-syn-act="disconnect-open"/.test(conn)
    && /<button[^>]*data-kit-btn="destructive"[^>]*>.*?Disconnect…/.test(conn), 'Disconnect… — the kit destructive outline that opens its confirm (SIMPLIFY #24)');
  ok(/Not recorded yet/.test(words(P.connectionPanel({ active: true, repo: 'r', folder: null }))), 'no folder recorded: said, not guessed');
  ok((P.connectionPanel({ active: true, repo: 'r', folder: 'f', busy: true }).match(/aria-disabled="true"/g) || []).length === 1, 'busy: Disconnect is aria-disabled; the door to the token is not');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 the alerts\' parts and the menu');
{
  const e = P.errorNotice('GitHub refused the token. The token for x was rejected.', 'remote: Invalid token', 'sync-token-rejected', 'sync-action-error');
  ok(/role="alert"/.test(e) && /id="sync-action-error"/.test(e), 'an error: role=alert, its id');
  ok(/<p class="kit-notice-title">GitHub refused the token\.<\/p><p class="kit-notice-line">The token for x was rejected\.<\/p>/.test(e), 'the first sentence is the title, nothing dropped');
  ok(/Technical detail \(for support\): <code>remote: Invalid token \(code: sync-token-rejected\)<\/code>/.test(e), 'the support line, in full');
  ok(protectedTexts(e).length > 0, 'the pro-guard sees it as protected');
  const o = P.outcomeNotice('Sync complete — updated 3 files from GitHub.');
  ok(/role="status"/.test(o) && /data-never-pro/.test(o) && /id="sync-outcome"/.test(o), 'an outcome: role=status, never-pro');
  ok(/kit-notice-attention/.test(P.attentionNotice('Waiting on another write', 'An ingest is running.')), 'a warning: the attention tone');
  ok(M.splitFirstSentence('One. Two three.').title === 'One.' && M.splitFirstSentence('No stop').line === '', 'splitFirstSentence');
  ok(M.supportLine('d', 'c') === 'd (code: c)' && M.supportLine('', 'c') === 'code: c' && M.supportLine('', '') === '', 'supportLine');
  ok(P.syncMenuOptions === undefined, 'no "···" menu: Replace GitHub token… and Disconnect… live in Connection only (one control each)');
  ok(P.alertsChild(['', null, '<b>x</b>']) === '<div class="syn-alerts" data-syn-alerts aria-live="polite"><b>x</b></div>', 'the alerts child keeps only what is drawn');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 the kit guard');
{
  const pageSrc = readFileSync(join(ROOT, 'src/public/next/views/sync/page.js'), 'utf8');
  const css = readFileSync(join(ROOT, 'src/public/next/views/sync.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const classes = new Set([...pageSrc.matchAll(/\bsyn-[a-z0-9-]+/g), ...css.matchAll(/\.syn-[a-z0-9-]+/g)].map((m) => m[0].replace(/^\./, '')));
  const bad = [...classes].filter((c) => /(row|chip|pill|badge|note|notice|table|fold|status|tab)(s)?(-|$)/.test(c.replace(/^syn-/, '')));
  ok(classes.size > 5 && bad.length === 0, 'no `syn-` class names a row, chip, note, table, tab or fold', [...classes].join(' ') + ' | bad: ' + bad.join(' '));
  const imports = [...pageSrc.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
  ok(imports.every((p) => /^\.\.\/\.\.\/shared\/(object-page|tabs|row|status|notice|table|overview|explainer|format|bands|button|icons|drawer)\.js$/.test(p) || p === './model.js' || p === '../projects/doors.js'), 'page.js imports only kit parts and its model', imports.join(' '));
  ok(!/document\.|window\./.test(pageSrc.replace(/\/\/.*$/gm, '')) && !/document\.|window\./.test(readFileSync(join(ROOT, 'src/public/next/views/sync/model.js'), 'utf8').replace(/\/\/.*$/gm, '')), 'model.js and page.js are DOM-free');
}

{
  // Sync fix round (audit 5, screen review 1): one counting rule, said.
  const st = { configured: true, changesCount: 4, uncommittedCount: 4, heldBack: 1 };
  ok(/4 files changed here since the last backup · 1 file looks like a key or password, so Backup never sends it/.test(M.upRow(st).meta), 'Up row: the held-back file is said, never counted', M.upRow(st).meta);
  ok(!/key or password/.test(M.upRow({ ...st, heldBack: 0 }).meta), '…and nothing is said when none is held back');
  const zero = M.downRow({ remoteChecked: true, behindFiles: 0, checkedAt: M4 }, false, NOW);
  ok(zero.status.kind === 'ready' && zero.status.label === 'Nothing new', 'Down chip at a checked zero: "Nothing new"');
  ok(M.downRow({ remoteChecked: false, behindFiles: null }, false, NOW).status.kind === 'unknown', '…and Unknown when it could not be checked (never "Nothing new")');
  const pending = { up: { total: 2, files: [{ path: 'a/x.md', change: 'new', domain: 'a' }, { path: 'a/y.md', change: 'new', domain: 'a' }], truncated: false, heldBack: 1 },
    down: { total: 3, files: [{ path: 'b/z.md', change: 'new', domain: 'b' }, { path: 'b/w.md', change: 'new', domain: 'b' }], truncated: false, unnamed: 1 }, heldBack: 1 };
  const down = M.fileRows({ pending, dir: 'down', filter: '', all: false });
  ok(/^Showing 2 of 3 · 1 file has a name that looks like a key or password, so it is counted but not named$/.test(M.filesShownLine(down, '')), 'Down: the unnamed file is counted and said', M.filesShownLine(down, ''));
  const up = M.fileRows({ pending, dir: 'up', filter: '', all: false });
  ok(/^Showing 2 of 2 · not counted: 1 file looks like a key or password, so Backup never sends it$/.test(M.filesShownLine(up, '')), 'Up: the held-back file is said', M.filesShownLine(up, ''));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
