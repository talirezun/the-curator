#!/usr/bin/env node
/**
 * test-sync-page.js — OFFLINE. The Sync page's model and markup
 * (views/sync/{model,page}.js, phase 5, CONTRACT-sync-v480), in plain Node,
 * one version for everyone.
 *
 *   §1 the ONE status sentence, from real-shaped readings — including every
 *      count that could not be taken (said, never drawn as 0).
 *   §2 the Up, Down and Shared Brain rows: words and chips (closed vocabulary).
 *   §3 By domain and Files models (filter, window, cap).
 *   §4 the header: no strip, no tabs (v4.23.0: one version); the checking mark
 *      sits INSIDE the sentence.
 *   §5 the panels: the changes drawer (Send only, Get only, By domain, Files) and
 *      the connection drawer (repository, branch, folder, token).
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
section('§3 the changes panel\'s models');
{
  const pending = {
    up: { total: 3, byDomain: { articles: 2, lectures: 1 }, files: [
      { path: 'articles/wiki/concepts/retry-storm.md', change: 'changed', domain: 'articles' },
      { path: 'articles/wiki/concepts/new.md', change: 'new', domain: 'articles' },
      { path: 'lectures/wiki/w1.md', change: 'deleted', domain: 'lectures' }], truncated: false },
    down: { total: 2, byDomain: { work: 2 }, files: [{ path: 'work/a.md', change: 'new', domain: 'work' }, { path: 'README.md', change: 'changed', domain: '' }], truncated: false },
  };
  const rows = M.byDomainRows({ pending, remote, names: { work: 'Work notes' } });
  ok(JSON.stringify(rows) === JSON.stringify([
    { domain: 'articles', name: 'articles', up: 2, down: 0 }, { domain: 'lectures', name: 'lectures', up: 1, down: 0 }, { domain: 'work', name: 'Work notes', up: 0, down: 2 }]), 'By domain: every domain where something waits, by its name, Up and Down', JSON.stringify(rows));
  const unknownDown = M.byDomainRows({ pending: { up: { byDomain: { a: 1 } } }, remote: { remoteChecked: false, behindFiles: null } });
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
section('§4 the header');
{
  const h = P.syncHeader({ sentence: M.statusSentence({ status, remote }, NOW), statusMark: '<span class="sync-checking"> — checking…</span>', primaryHtml: '<button id="btn-sync-now">Back up now</button>', menuHtml: '<button id="sync-more">···</button>', connected: true });
  // 2026-12-02 (B-25): the place reads Backup on screen; the view id stays sync.
  ok(/<h1 class="kit-op-title">Backup and your computers<\/h1>/.test(h), 'the title "Backup and your computers"');
  ok(/<p class="kit-op-status"><span class="kit-op-status-text">Backed up to [^<]*not here yet\.<\/span><span class="sync-checking"> — checking…<\/span><\/p>/.test(h), 'the checking mark sits INSIDE the status paragraph, after the counts it qualifies');
  ok(!/role="tablist"/.test(h) && !/cur-ov/.test(h), 'no tab strip, no figure strip');
  ok(/id="btn-sync-now"/.test(h) && /id="sync-more"/.test(h) && /sync-page-info/.test(h), 'Back up now, "···" and the page ⓘ');
  const page = P.backupPage({ backUpHtml: '', pictureHtml: '', alertsHtml: '', needsHtml: '', rowsHtml: '<div data-syn-list></div>' });
  ok(!/More in Pro|Turn on Pro/.test(words(page)), 'no "More in Pro" line anywhere on the page');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 the panels');
{
  const ch = P.changesDrawerBody({ runButtonsHtml: '<button id="btn-sync-push">Send only</button><button id="btn-sync-pull">Get only</button>', domainRows: [{ domain: 'articles', up: 2, down: null }], dotOf: () => 'cur-sb-dot-2', filter: 'x"y', dir: 'down', upTotal: 3, downTotal: 2, filesHtml: '<p>F</p>', filesError: null });
  ok(/id="btn-sync-push"/.test(ch) && /id="btn-sync-pull"/.test(ch), 'the changes panel: Send only and Get only, for everyone');
  ok(/data-kit-table="syn-domains"/.test(ch) && /cur-sb-dot-2/.test(ch) && />unknown</.test(ch), 'By domain: the kit table, the identity dot, an unknown Down said as such');
  ok(/value="x&quot;y"/.test(ch), 'the filter value is escaped');
  ok(/aria-checked="true"[^>]*data-kit-seg="down">Down 2</.test(ch) && /data-kit-seg="up">Up 3</.test(ch), 'Up / Down segmented, with the counts, Down selected');
  const head = (p, i) => M.changesPanelHead({ pending: p, incoming: i }).title;
  ok(head(3, 3) === '3 changes here · 3 on GitHub' && head(1, 0) === '1 change here' && head(0, 1) === '1 change waits on GitHub' && head(0, 4) === '4 changes wait on GitHub', 'the panel’s title counts what is here and what waits there, never "0 changes here"', head(0, 1));
  const bad = P.changesDrawerBody({ filesError: 'The Curator could not list the files.', domainRows: [], dir: 'up' });
  ok(/could not be read/.test(words(bad)) && /data-syn-act="pending-retry"/.test(bad), 'a list that could not be read says so, with Try again');
  ok(/aria-busy="true"/.test(P.changesDrawerBody({ domainRows: null, dir: 'up' })) && !/Nothing waits/.test(P.changesDrawerBody({ domainRows: null, dir: 'up' })), 'while the counts are read the panel says so, never "Nothing waits"');
  ok(/Nothing waits in either direction/.test(P.changesDrawerBody({ domainRows: [], dir: 'up' })), 'read, and nothing there: said');
  const named = M.byDomainRows({ pending: { up: { byDomain: { early: 2, '': 1 } } }, remote: null, names: M.domainNames({ thisComputer: { pendingDomains: [{ domain: 'early', name: 'Early Computing', count: 2 }, { domain: '', name: 'files at the top of the folder', count: 1 }] } }, null) });
  ok(named.map((x) => x.name).join('|') === 'Early Computing|files at the top of the folder', 'By domain says the name a person gave, never the slug', JSON.stringify(named));
  const files = P.filesRegion({ rows: [{ path: '<script>.md', change: 'new', domain: 'a' }], more: 2, listed: 3 }, 'Showing 1 of 3', null, 'ready');
  ok(/&lt;script&gt;\.md/.test(files) && !/<script>/.test(files), 'a file path is escaped');
  ok(/id="syn-files-all"/.test(files), 'Show all when more are listed');
  ok(/aria-busy="true"/.test(P.filesRegion(null, '', null, 'loading')), 'reading: said, busy');

  const facts = M.connectionFacts({ repo: 'you/k', branch: 'main', folder: '~/Knowledge', remotePrivate: true, remoteFiles: 312, thisName: 'Mac mini', others: [] });
  const k = Object.fromEntries(facts.map((f) => [f.k, f.v]));
  ok(k.Repository === 'github.com/you/k · private' && k.Branch === 'main', 'the connection panel: repository and branch', JSON.stringify(k));
  ok(k['This folder'] === '~/Knowledge · can’t change while connected', 'the bound folder, for everyone', k['This folder']);
  ok(k['On GitHub'] === '312 files', 'the number of files on GitHub', k['On GitHub']);
  ok(/^your knowledge folder · can’t change while connected$/m.test(M.connectionFacts({ repo: 'r', branch: 'main', folder: null, remoteFiles: null, thisName: '', others: [] }).map((f) => f.v).join('\n')), 'no folder recorded: “your knowledge folder”, never a guessed path');
  const bw = words(P.connectionDrawerBody(facts, M.tokenFact({ token: 'works', tokenEndsAt: new Date(Date.now() + 243 * 864e5).toISOString() })));
  ok(/works · 8 months left · on this computer only/.test(bw) && /Open GitHub access/.test(bw) && !/Replace/.test(bw), 'the token: it works, how long, where it is, and its one door', bw);
  ok(/stopped working · on this computer only/.test(words(P.connectionDrawerBody(facts, M.tokenFact({ token: 'refused' })))) && /Open GitHub access/.test(words(P.connectionDrawerBody(facts, M.tokenFact({ token: 'refused' })))), 'refused: said, with its one door');
  ok(/The Curator can’t undo a backup\./.test(bw), 'the no-undo note is in the panel');
  ok(!/More in Pro/.test(bw), 'no "More in Pro"');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 the alerts\' parts and the menu');
{
  const e = P.errorNotice('GitHub refused the token. The token for x was rejected.', 'remote: Invalid token', 'sync-token-rejected', 'sync-action-error');
  ok(/role="alert"/.test(e) && /id="sync-action-error"/.test(e), 'an error: role=alert, its id');
  ok(/<p class="kit-notice-title">GitHub refused the token\.<\/p><p class="kit-notice-line">The token for x was rejected\.<\/p>/.test(e), 'the first sentence is the title, nothing dropped');
  ok(/Technical detail \(for support\): <code>remote: Invalid token \(code: sync-token-rejected\)<\/code>/.test(e), 'the support line, in full');
  ok(protectedTexts(e).length > 0, 'the pro-guard sees it as protected');
  ok(/kit-notice-attention/.test(P.attentionNotice('Two backup histories', 'x')), 'a warning: the attention tone');
  ok(/class="kit-said"/.test(P.busyLine('A source is being added to articles.', 'sync-busy')) && /A source is being added to articles\./.test(P.busyLine('A source is being added to articles.', 'sync-busy')) && !/kit-notice|<button/.test(P.busyLine('x', 'sync-busy')), 'another write: one quiet line, no card and no button');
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
  ok(imports.every((p) => /^\.\.\/\.\.\/shared\/(object-page|tabs|row|status|notice|table|overview|explainer|format|bands|button|icons|drawer|live-steps|sync-deletion-card|verbs|put-away)\.js$/.test(p) || p === './model.js' || p === '../projects/doors.js'), 'page.js imports only kit parts and its model', imports.join(' '));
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
