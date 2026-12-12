#!/usr/bin/env node
/**
 * test-sync-behaviour.js — OFFLINE. The Sync page's BEHAVIOUR, through the
 * REAL code of views/sync.js (phase 5, CONTRACT-sync-v480).
 *
 * scripts/test-sync-page.js renders views/sync/{model,page}.js alone. This
 * suite renders what the VIEW draws: functions are cut out of views/sync.js by
 * brace-matching (this repo's house technique) and run with `new Function`
 * against the REAL kit, model, page, deletion card, backup report and connect
 * decisions; only the shell (app.js), the listbox trigger and I/O are stood in.
 *
 *   §A NEVER-HIDE over the REAL render, in BOTH modes, every Pro tab: one
 *      fixture per item of PROPOSAL-phase5 (b)'s Sync list — the deletion
 *      question, every error with its technical detail, the token panel on a
 *      token error, "Two sync histories over one folder", "Waiting on another
 *      write", the run outcome (pruned and kept included), the backup report,
 *      the no-revert note, the connect decisions (adopt, foreign, overwrite N,
 *      review) and the Disconnect confirm. pageParityFaults over the SHOWN
 *      panels, plus a positive check that each item's words are on screen in
 *      Simple, and that the alerts sit outside every tab panel.
 *   §B the layouts: Simple has no tabs, no Push only; Pro has the strip, the
 *      tabs, Push only / Pull only on Changes; a remembered Pro tab falls
 *      back to Now with Pro off; the not-connected page is today's card in
 *      both modes.
 *   §C v4.5.1's kept read, intact: only a CONNECTED read seeds; the seeded page
 *      says " — checking…" from its first paint, now inside the sentence;
 *      held, then shown; the readings kept include the phase 5 ones; never a
 *      form, a token, a question or an outcome.
 *   §D background paints wait, pressed paints never do: holdsInput,
 *      paintIdle's retry, refreshExtras painting only what changed.
 *   §E focus: the key a repaint restores (an id with its caret, a page
 *      action); a settled confirmed run whose button is Pro's falls back to
 *      Back up now, never body.
 */
import './test-helpers/format-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/public/next/views/sync.js'), 'utf8');

const SM = await import('../src/public/next/views/sync/model.js');
const SP = await import('../src/public/next/views/sync/page.js');
const { activeTab, tabs } = await import('../src/public/next/shared/tabs.js');
const { thisComputerLine } = await import('../src/public/next/shared/computer-name.js');
const { domainIdentityClass } = await import('../src/public/next/shared/sidebar.js');
const { deletionCardHtml } = await import('../src/public/next/shared/sync-deletion-card.js');
const { backupReportHtml, backupWarningsHtml, connectReviewHtml } = await import('../src/public/next/views/sync-backup.js');
const { isCatalogueCode } = await import('../src/public/next/shared/user-errors.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 900) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

/** Cut a top-level function (optionally exported, optionally async) out of the source. */
function extract(name) {
  const m = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`).exec(SRC);
  if (!m) throw new Error(`extract: "${name}" not found in views/sync.js`);
  let start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let i = SRC.indexOf('{', SRC.indexOf(')', start));
  // Skip a default-parameter object: find the body brace after the parameter list.
  let p = SRC.indexOf('(', start); let pd = 0;
  for (; p < SRC.length; p++) { if (SRC[p] === '(') pd++; else if (SRC[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
  i = SRC.indexOf('{', p);
  let d = 0;
  for (; i < SRC.length; i++) { if (SRC[i] === '{') d++; else if (SRC[i] === '}') { d--; if (d === 0) { i++; break; } } }
  return SRC.slice(start, i).replace(/^export\s+/, '');
}
function extractConst(name) {
  const m = new RegExp(`(?:^|\\n)(?:export\\s+)?const ${name} = [\\s\\S]*?;\\n`).exec(SRC);
  if (!m) throw new Error(`extractConst: "${name}" not found`);
  return m[0].trim().replace(/^export\s+/, '');
}

const LIFT = ['freshState', 'renderConfigured', 'renderTokenPanel', 'renderDisconnect', 'tokenPanelOpen', 'tokenErrorCodes',
  'syncErrorHtml', 'sharedBrainRowLines', 'formatSyncTime', 'checkingNoteHtml', 'errorHtml', 'syncNowButtonHtml',
  'runButtonsHtml', 'filesRegionHtml', 'splitDetail', 'crossWriteBusy', 'activeWriteInfo', 'crossWriteTitle',
  'renderUnconfigured', 'connectFormOpen', 'renderSetupDecision', 'foreignDecisionHtml', 'asideOutcomeHtml', 'keptNotConnected', 'renderMain', 'seedFromLastRead', 'snapshotSyncReadings', 'seedFromSyncRun',
  'holdsInput', 'focusKeyOf', 'readingsKey', 'extrasKey', 'paintIdle', 'refreshExtras', 'loadPending', 'loadRemote', 'keepLastRead',
  // Sync fix round: the figure marks, the failed status read, the kept
  // set-aside outcome, the two foreign-card presses and focus.
  'checkingFigureHtml', 'statusReadFailedHtml', 'loadStatus', 'applyStatusReading', 'forgetAsideIfConnected', 'keptAsideOutcome', 'keepAsideOutcome',
  'onForeignUse', 'onForeignAsideGo', 'focusFirst', 'safeActive', 'foreignDecision', 'todayStamp'];
const CONSTS = ['SPLIT_TITLE', 'SM_BACK_UP_NOW', 'MODE_HINTS', 'CHECKING_HOLD_MS', 'IDLE_RETRY_MS'];

function build(env) {
  const body = `
    let pro = false;
    const isPro = () => pro;
    let busy = false;
    const isAnyWriteBusy = () => busy;
    const getDomainWriteLabel = (d) => (busy && d === 'articles' ? 'ingest' : null);
    const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const icon = (n) => '<svg data-icon="' + n + '"></svg>';
    const thisMachine = () => 'Mac';
    const renderListboxHtml = (cfg) => '<span class="lb"><button type="button" class="lb-btn" id="' + cfg.id + '" data-lb-trigger="' + cfg.id + '">' + cfg.triggerText + '</button>'
      + '<span data-stub-options="' + cfg.options.map((o) => o.value + (o.disabled ? ':off' : '')).join(',') + '"></span></span>';
    const SYNC_RUN_KINDS = ['sync', 'push', 'pull'];
    let lastRead = null;
    let state = null;
    const renders = [];
    let mounted = true;
    const isCurrentMount = () => mounted;
    let mainHtml = '';
    const setMain = (h) => { mainHtml = h; };
    const gatedLoader = () => '<div class="stub-loader"></div>';
    const loadGate = null;
    const render = (t) => { renders.push(t); };
    const preserveMainScroll = (fn) => fn();
    let listboxOpen = false;
    const isListboxOpen = () => listboxOpen;
    const focused = [];
    const doc = { activeElement: null, body: { tagName: 'BODY' }, getElementById: (id) => ({ id, focus() { focused.push(id); }, value: '' }), contains: () => true };
    let asideKept = null;
    const connects = [];
    function onConnect() { connects.push(state.setupForm.repoUrl); }
    const document = doc;
    const timers = [];
    const setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
    const clearTimeout = () => {};
    let idleRetry = null;
    let fetchImpl = null;
    const fetch = (u, init) => fetchImpl(u, init);
    const userMessageFrom = (e) => ({ error: String(e && e.message || e) });
    // v4.12.1 (F1): loadStatus reads through the ONE store (shared/sync-status.js);
    // this stand-in is the store's own reading shape over this box's fetch.
    async function readSyncStatus() { try { const res = await fetch('/api/sync/status'); let data = null; let parseError = null; try { data = await res.json(); } catch (e) { parseError = e; } return { ok: !!res.ok, status: res.status || 0, data, parseError, networkError: null }; } catch (e) { return { ok: false, status: 0, data: null, parseError: null, networkError: e }; } }
    let unsubscribeStatus = null; function onSyncStatus() { return () => {}; }
    let queuedStatus = null; let ownStatusSeq = 0;
    ${CONSTS.map(extractConst).join('\n')}
    ${LIFT.map(extract).join('\n')}
    state = freshState();
    return {
      setPro: (v) => { pro = v; }, setBusy: (v) => { busy = v; },
      get state() { return state; }, set state(v) { state = v; },
      fresh: () => { state = freshState(); return state; },
      renderConfigured, renderUnconfigured, seedFromLastRead, snapshotSyncReadings, seedFromSyncRun,
      holdsInput, focusKeyOf, paintIdle, refreshExtras, readingsKey,
      renders, timers, doc, setListbox: (v) => { listboxOpen = v; }, setMounted: (v) => { mounted = v; },
      setFetch: (f) => { fetchImpl = f; }, get lastRead() { return lastRead; }, set lastRead(v) { lastRead = v; },
      renderMain: (t) => { renderMain(t); return mainHtml; },
      loadStatus, keptAsideOutcome, keepAsideOutcome, onForeignUse, onForeignAsideGo, foreignDecision,
      connects, focused, get asideKept() { return asideKept; },
    };
  `;
  // v4.12.0: the Backup page's parts renderConfigured now draws with.
  return new Function('SM', 'SP', 'activeTab', 'domainIdentityClass', 'deletionCardHtml', 'backupReportHtml', 'connectReviewHtml', 'isCatalogueCode',
    'backupWarningsHtml', 'thisComputerLine', 'tabs', body)(
    SM, SP, activeTab, domainIdentityClass, deletionCardHtml, backupReportHtml, connectReviewHtml, isCatalogueCode,
    backupWarningsHtml, thisComputerLine, tabs);
}

const V = build();
const NOW_ISO = new Date(Date.now() - 2 * 3600 * 1000).toISOString();
const STATUS = { configured: true, repoUrl: 'https://github.com/you/knowledge-backup', lastSync: NOW_ISO, changesCount: 22, uncommittedCount: 18, splitSyncRepo: false, adoptedSyncRepo: false, workTree: '/Users/x/Knowledge', workTreeShown: '~/Knowledge' };
const REMOTE = { configured: true, remoteChecked: true, behindFiles: 3, checkedAt: new Date().toISOString(), byDomain: { work: 3 } };
const PENDING = { configured: true, up: { total: 2, byDomain: { articles: 2 }, files: [{ path: 'articles/a.md', change: 'new', domain: 'articles' }, { path: 'articles/b.md', change: 'changed', domain: 'articles' }], truncated: false }, down: { total: 3, byDomain: { work: 3 }, files: [], truncated: false }, heldBack: 0 };

/** Render the connected column with `setup` applied to a fresh state, in a mode and on a tab. */
function columnFor(setup, pro, tab) {
  V.setPro(pro);
  const st = V.fresh();
  Object.assign(st, { loading: false, status: { ...STATUS }, remote: REMOTE, pending: PENDING, domains: ['articles', 'work'], sb: { enabled: true, connections: [] } });
  if (tab) st.tab = tab;
  if (setup) setup(st, V);
  const html = V.renderConfigured(st.status);
  V.setBusy(false);
  return html;
}
/** The column as SHOWN: a hidden panel is not on screen. */
const shownOf = (html) => html.replace(/<section class="syn-panel"[^>]* hidden>[\s\S]*?<\/section>/g, '');
const panelsOf = (html) => [...html.matchAll(/<section class="syn-panel"[^>]*data-syn-panel="([a-z]+)"/g)].map((m) => m[1]);

// ═══════════════════════════════════════════════════════════════════════════
section('§A never-hide over the REAL render, both modes, every tab');
// ═══════════════════════════════════════════════════════════════════════════
const DELETE_OUT = { count: 7, pages: 7, direction: 'out', byDomain: [{ domain: 'articles', count: 5 }, { domain: 'work', count: 2 }], sample: ['articles/wiki/a.md'], confirmToken: 'tok-1' };
const FIXTURES = [
  ['the deletion question (out)', (st) => { st.deletionAsk = { kind: 'sync', details: DELETE_OUT, confirmed: [], outcome: {} }; }, /would delete 7 pages from your GitHub backup \(articles 5 · work 2\)/],
  ['the deletion question (in)', (st) => { st.deletionAsk = { kind: 'pull', details: { ...DELETE_OUT, direction: 'in' }, confirmed: [], outcome: {} }; }, /would delete 7 pages on this computer/],
  ['a run error with its technical detail and catalogue code', (st) => { st.actionError = 'GitHub has changes this computer does not have. Press Back up now to bring them in first.'; st.actionErrorDetail = 'rejected: fetch first'; st.actionErrorCode = 'sync-remote-ahead'; }, /GitHub has changes this computer does not have\..*Technical detail \(for support\): rejected: fetch first \(code: sync-remote-ahead\)/],
  ['a status read error with its detail', (st) => { st.statusError = 'Sync could not read the repository. Check the folder.'; st.statusErrorDetail = 'fatal: not a git repository'; }, /Sync could not read the repository\..*fatal: not a git repository/],
  ['a token error opens the token panel beside it', (st) => { st.actionError = 'GitHub refused the token. Paste a new one.'; st.actionErrorCode = 'sync-token-rejected'; }, /GitHub refused the token\..*Replace the GitHub token.*Check and save/],
  ['a Replace token form with its own error', (st) => { st.tokenForm = { ...st.tokenForm, open: true, error: 'GitHub did not accept that token. Nothing was changed.', detail: 'HTTP 401', code: null }; }, /GitHub did not accept that token\..*Technical detail \(for support\): HTTP 401/],
  ['two backup histories over one folder', (st) => { st.status.splitSyncRepo = true; }, /Two backup histories over one folder.*open Connection and choose Disconnect/],
  ['waiting on another write', (st, v) => { v.setBusy(true); }, /Waiting on another write.*A write \(ingest\) is running for domain "articles"/],
  ['the run outcome, pruned and kept', (st) => { st.actionMessage = 'Updated 3 files from GitHub, removed 1 folder deleted on another computer (old), kept 1 folder that still holds local files (notes).'; }, /Updated 3 files from GitHub, removed 1 folder deleted on another computer \(old\), kept 1 folder/],
  ['the backup report', (st) => { st.backup = { configured: true, nestedRepos: ['vault'], rawSources: { count: 2, files: ['a/raw/lecture-4.pdf', 'a/raw/lecture-5.pdf'] }, credentialsLeftOut: { count: 1, files: ['a/.env'] }, obsidianFiles: { count: 0, files: [] }, ownRules: { count: 0, files: [] }, nonDomain: [], housekeepingCount: 0, brokenLinks: [], credentialsInRepo: { count: 0, files: [] } }; }, /One folder is not backed up/],
  // v4.12.0: the report's WARNING stays on the page (never-hide); its lists
  // (secrets left out, raw sources) moved into the drawers (C-11).
  // RETIRED (v4.12.0, C-11): 'the no-revert note (always)' — it is in the Connection drawer (b5).
  ['the Disconnect confirm', (st) => { st.disconnectConfirmOpen = true; }, /Disconnect this repository\? Your local wiki files stay exactly as they are/],
];
for (const [name, setup, re] of FIXTURES) {
  const simple = columnFor(setup, false);
  const simpleShown = shownOf(simple);
  const proTabs = {};
  for (const t of ['now', 'changes', 'connection']) proTabs[t] = shownOf(columnFor(setup, true, t));
  const faults = pageParityFaults({ simpleTabs: { now: simpleShown }, proTabs, proOnly: ['changes', 'connection'] });
  ok(faults.length === 0, name + ': nothing protected is Pro-only (pageParityFaults over the shown panels)', faults.join('\n'));
  ok(re.test(words(simpleShown)), name + ': its words are on screen in Simple', words(simpleShown).slice(0, 700));
  for (const t of ['changes', 'connection']) ok(re.test(words(proTabs[t])), name + ': ...and in Pro with the ' + t + ' tab selected', words(proTabs[t]).slice(0, 400));
}
{
  // v3.99.2's rule, kept: only a code a person can look up in the published
  // catalogue reaches the support line.
  const off = columnFor((st) => { st.actionError = 'Could not connect.'; st.actionErrorDetail = 'x'; st.actionErrorCode = 'pull-would-overwrite'; }, false);
  ok(!/code: pull-would-overwrite/.test(words(off)) && /Technical detail \(for support\): x/.test(words(off)), 'a code outside the catalogue is not shown on the support line');
}
{
  // The alerts are a sibling of the panels, never inside one.
  const html = columnFor((st) => { st.deletionAsk = { kind: 'sync', details: DELETE_OUT, confirmed: [], outcome: {} }; st.actionMessage = 'x.'; }, true, 'connection');
  const alertsAt = html.indexOf('data-syn-alerts');
  const firstPanel = html.indexOf('<section class="syn-panel"');
  ok(alertsAt > 0 && alertsAt < firstPanel && html.slice(alertsAt, firstPanel).includes('btn-deletions-confirm'), 'the deletion question sits in the alerts, before every panel');
}
// Connect decisions: the not-connected page, both modes (it reads no mode at all).
const DECISIONS = [
  ['adopt', { kind: 'adopt', originUrl: 'https://github.com/you/k' }, /This folder is already backed up/],
  ['foreign', { kind: 'foreign', originUrl: 'https://***@github.com/other/x.git', repoUrl: 'https://github.com/other/x', folder: '~/Old/.knowledge-git' },
    // The CLEAN address on its own line, never the masked https://***@… form (screen review 2, audit 11).
    /Another copy of The Curator already backs up this folder.*keeps its Backup connection in ~\/Old\/\.knowledge-git ?\..*backs this knowledge folder up to a different repository from the one you typed: https:\/\/github\.com\/other\/x Connecting.*Use that repository instead.*your files stay as they are.*renamed, never deleted.*Use that repository instead Set that connection aside… Cancel$/],
  // Amendment 1: no readable origin — only the set-aside way out, never a button that cannot work.
  ['foreign, no address', { kind: 'foreign', originUrl: null, repoUrl: null, folder: '~/Old/.knowledge-git' },
    /from the one you typed: a repository The Curator could not read.*Set that connection aside… Cancel$/],
  ['foreign, the confirm', { kind: 'foreign', originUrl: 'x', repoUrl: 'https://github.com/o/x', folder: '~/Old/.knowledge-git', asideName: '.knowledge-git-set-aside-2026-11-30', aside: { confirm: true } },
    /^Connect a GitHub.*Set that connection aside\? The Curator will rename the folder ~\/Old\/\.knowledge-git to \.knowledge-git-set-aside-2026-11-30 ?, in the same place\. Nothing is deleted.*Set it aside Keep it$/],
  ['foreign, a refusal', { kind: 'foreign', originUrl: 'x', folder: '~/Old/.knowledge-git', aside: { confirm: true, error: 'The other connection is in use: git is writing in it.', code: 'set-aside-busy' } },
    /The other connection is in use: git is writing in it\..*Set it aside Keep it$/],
  ['overwrite N', { kind: 'overwrite', count: 4, sample: ['a/wiki/x.md', 'a/wiki/y.md'], createCount: 0 }, /Starting from GitHub’s copy would overwrite 4 files.*a\/wiki\/x\.md.*…and 2 more/],
  ['review', { kind: 'review', backup: { nestedRepos: [], credentialsLeftOut: { count: 1, files: ['a/.env'] }, nonDomain: [{ name: 'Inbox', isFolder: true, files: 3 }], backedUpFiles: 9 } }, /Inbox \(3 files\)/],
];
for (const [name, decision, re] of DECISIONS) {
  const outs = [false, true].map((pro) => {
    V.setPro(pro);
    const st = V.fresh();
    st.setupForm.decision = decision;
    return V.renderUnconfigured();
  });
  ok(outs[0] === outs[1], 'connect decision "' + name + '": identical in both modes (today\'s card, unchanged)');
  ok(re.test(words(outs[0])), 'connect decision "' + name + '": its words', words(outs[0]).slice(-500));
}

{
  // Amendment 1: the set-aside outcome, under the connect form, in both modes: where it went and how to undo.
  const outs = [false, true].map((pro) => {
    V.setPro(pro);
    const st = V.fresh();
    st.setupForm.asideOutcome = { from: '~/Old/.knowledge-git', to: '~/Old/.knowledge-git-set-aside-2026-11-30', undo: 'To undo, rename .knowledge-git-set-aside-2026-11-30 back to .knowledge-git (in ~/Old), with this computer\'s Sync disconnected.' };
    return V.renderUnconfigured();
  });
  ok(outs[0] === outs[1], 'the set-aside outcome: identical in both modes');
  ok(/That connection is set aside ~\/Old\/\.knowledge-git is now ~\/Old\/\.knowledge-git-set-aside-2026-11-30\. Nothing was deleted\. To undo, rename \.knowledge-git-set-aside-2026-11-30 back to \.knowledge-git/.test(words(outs[0])) && /role="status"/.test(outs[0]) && /id="btn-sync-connect"/.test(outs[0]),
    'the set-aside outcome says where it went and how to undo, with Connect beside it', words(outs[0]));
  const st = V.fresh();
  st.setupForm.asideOutcome = { from: '<b>', to: '<i>', undo: '<u>' };
  ok(!/<b>|<i>|<u>/.test(V.renderUnconfigured()), 'the set-aside outcome is escaped');
  const st2 = V.fresh();
  st2.setupForm.decision = { kind: 'foreign', originUrl: '<img src=x>', repoUrl: 'https://github.com/o/x', folder: '<script>' };
  ok(!/<img|<script>/.test(V.renderUnconfigured()), 'the foreign card escapes the folder and the address');
}

{
  // e2e-navigation G4 at 375 px: a return to a page last read as NOT connected
  // paints an INERT picture of the card in its first frame (the kept read is
  // still not seeded, test-nav-transition 2.8); with no kept read, or a kept
  // connected one still loading, or a kept read that failed, the plain header.
  const st = V.fresh();
  st.loading = true;
  st.setupForm.repoUrl = '';
  V.lastRead = { status: { configured: false }, domains: [], readAt: 1 };
  const h = V.renderMain(1);
  ok(/data-syn-placeholder/.test(h) && /<div class="syn-held" inert aria-hidden="true"><div class="sync-setup-card" data-syn-connect>/.test(h) && /Not connected\./.test(words(h)) && !/stub-loader/.test(h),
    'a kept not-connected read: the card, inert and hidden from the reader, until the read lands', h.slice(0, 300));
  ok(st.loading === true && !st.revalidating, '...and the state is NOT seeded (still loading)');
  V.lastRead = { status: { configured: false }, statusError: 'x', domains: [] };
  ok(!/data-syn-placeholder/.test(V.renderMain(1)), 'a kept read that failed: no picture');
  V.lastRead = null;
  ok(!/data-syn-placeholder/.test(V.renderMain(1)) && /Reading the Backup status/.test(V.renderMain(1)), 'no kept read: the header that says it is reading');
  st.loading = false;
  st.status = { configured: false };
  // v4.17.0 (P2, A8): the not-connected page's ONE connect control is the
  // door into Setup › Backup; the form only after "choose how they combine".
  ok(!/inert/.test(V.renderMain(1)) && /id="syn-connect-door"/.test(V.renderMain(1)) && /"flow":"backup-connect"/.test(V.renderMain(1).replace(/&quot;/g, '"'))
    && !/id="setup-repo-url"/.test(V.renderMain(1)) && !/id="btn-sync-connect"/.test(V.renderMain(1)), 'once read: the live card — the door into Setup, no form');
  st.setupForm.manual = true;
  ok(/id="setup-repo-url"/.test(V.renderMain(1)) && /id="btn-sync-connect"/.test(V.renderMain(1)) && !/id="syn-connect-door"/.test(V.renderMain(1)),
    '...the form after "choose how they combine": one connect control at a time (no door beside it)');
  st.setupForm.manual = false;
}

// ═══════════════════════════════════════════════════════════════════════════
section('§B the two layouts');
// ═══════════════════════════════════════════════════════════════════════════
{
  const simple = columnFor(null, false);
  // v4.12.0 (C-11): Simple has NO tabs and no panels — the glance, the needs
  // and the rows sit in the column. RETIRED (v4.12.0, C-11 — the Backup page): "Simple: one panel, Now",
  // "Simple: Back up now and \"···\"", "\"···\" holds Replace token… and
  // Disconnect…" (they live in the Connection drawer, b5), "Simple: the More in
  // Pro line" (its words), "a remembered Pro tab with Pro off: Now, shown",
  // "the Down chip at a checked zero", "Pro: every marked tile…" and "Pro: the
  // figure strip sits in .syn-strip" (the tiles are gone; the glance's numbers
  // are the tiles), the backup report's and the no-revert note's words on the
  // page (moved into the drawers and needs, C-11).
  ok(JSON.stringify(panelsOf(simple)) === '[]' && /data-syn-glance/.test(simple) && /data-syn-list/.test(simple), 'Simple: no panels — the glance and the rows in the column', panelsOf(simple));
  ok(!/role="tablist"/.test(simple) && !/id="btn-sync-push"/.test(simple) && !/id="btn-sync-pull"/.test(simple), 'Simple: no tab strip, no Send only / Get updates only (proposal (c)1)');
  ok(/id="btn-sync-now"/.test(simple) && !/id="sync-more"/.test(simple), 'Simple: Back up now, and no "···" (Replace token… and Disconnect… are in the Connection drawer)');
  ok(/More in Pro/.test(words(simple)) && /data-syn-act="pro-on"/.test(simple), 'Simple: the quiet More in Pro line with Turn on Pro');
  ok(!/DOMAINS BACKED UP/i.test(simple), 'the sidebar list is gone');
  const pro = columnFor(null, true, 'changes');
  ok(JSON.stringify(panelsOf(pro)) === '["now","changes","connection"]', 'Pro: Now · Changes · Connection', panelsOf(pro));
  ok(/<section class="syn-panel"[^>]*data-syn-panel="now"[^>]* hidden>/.test(pro) && !/data-syn-panel="changes"[^>]* hidden>/.test(pro), 'Pro: the remembered tab is shown, the others hidden (never removed)');
  ok(/id="btn-sync-push"/.test(pro) && /id="btn-sync-pull"/.test(pro), 'Pro: Send only and Get updates only on Changes');
  ok(/data-kit-table="syn-domains"/.test(pro) && /data-kit-table="syn-files"/.test(pro), 'Pro: By domain and Files');
  ok(/~\/Knowledge · the folder cannot change while connected/.test(words(pro)), 'Pro: the bound folder from /status');
  const fallback = columnFor(null, false, 'connection');
  ok(JSON.stringify(panelsOf(fallback)) === '[]' && /data-syn-glance/.test(fallback), 'a remembered Pro tab with Pro off: the Simple column, no panel');
  const busy = columnFor((st, v) => { v.setBusy(true); }, false);
  ok(/id="btn-sync-now"[^>]* disabled/.test(busy) && /Waiting on another write/.test(words(busy)), 'a write elsewhere: Back up now disabled, and the notice says why');
  const running = columnFor((st) => { st.acting = 'sync'; }, true, 'changes');
  ok(/sync-now-icon is-spinning/.test(running) && /Backing up…/.test(running) && /id="btn-sync-push"[^>]* disabled/.test(running), 'a running sync: the icon turns, every run button waits');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§C v4.5.1\'s kept read, intact');
// ═══════════════════════════════════════════════════════════════════════════
{
  const st = V.fresh();
  V.seedFromLastRead(st, { status: { configured: false }, domains: [] });
  ok(st.loading === true && st.revalidating !== true, 'a kept NOT-connected read is never painted ahead (audit M2)');
  const st2 = V.fresh();
  const read = { status: STATUS, domains: ['a'], sb: null, identity: { a: 2 }, remote: REMOTE, pending: PENDING, readAt: 1 };
  V.seedFromLastRead(st2, read);
  ok(st2.loading === false && st2.revalidating === true && st2.checkingShown === false, 'a kept connected read: painted, revalidating, the mark held');
  ok(st2.remote === REMOTE && st2.pending === PENDING && st2.identity.a === 2, 'phase 5\'s readings come back with it');
  V.setPro(false);
  const html = V.renderConfigured(st2.status);
  ok(/<p class="kit-op-status"><span class="kit-op-status-text">22 changes<\/span><span class="syn-head-rest"> on this computer are not backed up\.<\/span><span class="sync-checking"> — checking…<\/span><\/p>/.test(html), 'the seeded page says " — checking…" from its first paint, right after the sentence', html.slice(html.indexOf('kit-op-status'), html.indexOf('kit-op-status') + 300));
  st2.checkingShown = true;
  ok(/<span class="sync-checking is-shown"> — checking…<\/span>/.test(V.renderConfigured(st2.status)), 'after the hold the mark is drawn shown (a repaint keeps it)');
  st2.revalidating = false;
  ok(!/sync-checking/.test(V.renderConfigured(st2.status)), 'a current read carries no mark');
  const live = V.fresh();
  Object.assign(live, { status: STATUS, remote: REMOTE, pending: PENDING, identity: {}, domains: [], actionMessage: 'x', deletionAsk: { a: 1 }, disconnectConfirmOpen: true });
  live.tokenForm.token = 'ghp_typed';
  live.setupForm.token = 'ghp_typed2';
  const snap = V.snapshotSyncReadings(live, 5);
  ok(JSON.stringify(Object.keys(snap).sort()) === JSON.stringify(['backup', 'computers', 'domains', 'identity', 'originals', 'overview', 'pending', 'readAt', 'remote', 'sb', 'status', 'statusError', 'statusErrorCode', 'statusErrorDetail']),
    'the kept read is READINGS only: never a form, a token, a question, a decision or an outcome', Object.keys(snap).join());
  ok(!JSON.stringify(snap).includes('ghp_typed'), '...no typed token in it');
  const fresh = V.fresh();
  ok(fresh.actionMessage === null && fresh.deletionAsk === null && fresh.tokenForm.token === '' && fresh.disconnectConfirmOpen === false && fresh.remote === null && fresh.pending === null && fresh.tab === 'now',
    'freshState per visit: no outcome, question, token or form; no reading');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§D background paints wait; pressed paints never do');
// ═══════════════════════════════════════════════════════════════════════════
{
  const page = { closest: (s) => (s === '.syn-page' ? {} : null) };
  const input = { tagName: 'INPUT', closest: page.closest };
  const outside = { tagName: 'INPUT', closest: () => null };
  const button = { tagName: 'BUTTON', closest: page.closest };
  const d = (a) => ({ activeElement: a, body: { tagName: 'BODY' } });
  ok(V.holdsInput(d(null), true) === true, 'an open listbox holds a background paint');
  ok(V.holdsInput(d(input), false) === true, 'a focused field on the page holds it');
  ok(V.holdsInput(d(outside), false) === false, 'a field elsewhere does not');
  ok(V.holdsInput(d(button), false) === false, 'a focused button does not (a repaint restores it)');
  V.fresh();
  V.renders.length = 0; V.timers.length = 0;
  V.setListbox(true);
  V.paintIdle(7);
  ok(V.renders.length === 0 && V.timers.length === 1 && V.timers[0].ms === 700, 'paintIdle with a menu open: no paint, a retry in 700 ms');
  V.setListbox(false);
  V.timers[0].fn();
  ok(V.renders.length === 1, '...the retry paints once the menu has closed');
  V.setMounted(false);
  V.renders.length = 0;
  V.paintIdle(7);
  ok(V.renders.length === 0, 'a stale mount never paints');
  V.setMounted(true);
  // refreshExtras: pending, then remote, then pending again only when the Down count moved; repaints only on change.
  const st = V.fresh();
  Object.assign(st, { loading: false, status: STATUS, remote: REMOTE, pending: PENDING });
  const calls = [];
  V.setFetch(async (u) => {
    calls.push(u);
    if (u === '/api/sync/pending') return { ok: true, status: 200, json: async () => PENDING };
    return { ok: true, status: 200, json: async () => REMOTE };
  });
  V.renders.length = 0;
  await V.refreshExtras(9);
  ok(calls.join() === '/api/sync/pending,/api/sync/remote-status', 'the lists first, then the Down count (no second list read when it did not move)', calls.join());
  ok(V.renders.length === 0, 'readings identical to what is shown: NOTHING repaints (nothing blinks)', V.renders.length);
  calls.length = 0;
  V.setFetch(async (u) => {
    calls.push(u);
    if (u === '/api/sync/pending') return { ok: true, status: 200, json: async () => ({ ...PENDING, down: { ...PENDING.down, total: 5 } }) };
    return { ok: true, status: 200, json: async () => ({ ...REMOTE, behindFiles: 5 }) };
  });
  await V.refreshExtras(9);
  ok(calls.join() === '/api/sync/pending,/api/sync/remote-status,/api/sync/pending', 'the Down count moved: the lists are read again (the remote ref changed)', calls.join());
  ok(V.renders.length >= 1 && V.state.remote.behindFiles === 5, 'a changed reading repaints', V.renders.length);
  const before = V.renders.length;
  V.setListbox(true);
  V.setFetch(async (u) => (u === '/api/sync/pending' ? { ok: true, status: 200, json: async () => ({ ...PENDING, up: { ...PENDING.up, total: 9 } }) } : { ok: true, status: 200, json: async () => ({ ...REMOTE, behindFiles: 5 }) }));
  V.timers.length = 0;
  await V.refreshExtras(9);
  ok(V.renders.length === before && V.timers.length >= 1, 'a background landing with the menu open waits (no paint, a retry)');
  await V.refreshExtras(9, true);
  ok(V.renders.length > before, 'a PRESSED refresh (Try again) paints at once, menu or not');
  V.setListbox(false);
  V.setFetch(async (u) => (u === '/api/sync/pending' ? { ok: false, status: 500, json: async () => ({ error: 'git said no' }) } : { ok: true, status: 200, json: async () => REMOTE }));
  V.state.pending = null;
  await V.refreshExtras(9, true);
  ok(V.state.pendingState === 'error' && V.state.pendingError === 'git said no', 'a failed list: the error kept for its notice (Try again)');
  V.setFetch(async (u) => (u === '/api/sync/pending' ? { ok: true, status: 200, json: async () => PENDING } : { ok: true, status: 200, json: async () => ({ configured: true, remoteChecked: false, behindFiles: null, remoteError: 'Could not reach GitHub.' }) }));
  await V.refreshExtras(9, true);
  ok(V.state.remote.behindFiles === null && /↓ not checked/.test(words(V.renderConfigured(STATUS))) && !/↓ 0 to bring in/.test(words(V.renderConfigured(STATUS))), 'a failed check: "↓ not checked", never 0');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§E focus');
// ═══════════════════════════════════════════════════════════════════════════
{
  ok(V.focusKeyOf(null) === null, 'nothing focused: nothing to restore');
  const k = V.focusKeyOf({ id: 'syn-files-filter', selectionStart: 3, selectionEnd: 3, getAttribute: () => null });
  ok(k && k.id === 'syn-files-filter' && k.caret.start === 3, 'a field keeps its id and its caret');
  const a = V.focusKeyOf({ id: '', getAttribute: (n) => (n === 'data-syn-act' ? 'open-shared' : null) });
  ok(a && a.attr === 'data-syn-act' && a.value === 'open-shared', 'a row action is found again by its page action');
  ok(V.focusKeyOf({ id: 'sync-token-input', getAttribute: () => null }) === null, 'the token field: its own focusPending owns it');
  // onSyncRunChanged's fallback: Push only / Pull only are Pro's; with Pro off the confirmed run's button is gone.
  const fn = extract('onSyncRunChanged');
  ok(/document\.getElementById\(btnId\) \|\| document\.getElementById\('btn-sync-now'\)/.test(fn), 'a settled confirmed run whose button is gone falls back to Back up now (never body)');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§F the fix round (sync-v8): M1, the counts, the marks, the another-install card');
// ═══════════════════════════════════════════════════════════════════════════
{
  // M1 — a status READ that failed is never "Not connected" and never the form.
  for (const pro of [false, true]) {
    V.setPro(pro);
    const st = V.fresh();
    st.loading = false;
    st.statusReadFailed = { error: 'The Curator could not be reached.', detail: 'ECONNREFUSED', code: null };
    const h = V.renderMain(1);
    ok(!/id="setup-repo-url"/.test(h) && !/Not connected\./.test(words(h)) && /The Backup status could not be read\./.test(words(h)) && /data-syn-act="status-retry"/.test(h) && /Try again/.test(words(h)) && /ECONNREFUSED/.test(words(h)),
      'M1 ' + (pro ? 'Pro' : 'Simple') + ': a failed read with nothing kept says so, with Try again and its detail — no connect form', words(h).slice(0, 400));
    st.status = { configured: false };
    ok(!/id="setup-repo-url"/.test(V.renderMain(1)), 'M1 ' + (pro ? 'Pro' : 'Simple') + ': ...even over an earlier not-connected read');
    st.status = { ...STATUS };
    const kept = V.renderMain(1);
    ok(/id="btn-sync-now"/.test(kept) && /The Backup status could not be read\./.test(words(kept)) && /Connected to github\.com\/you\/knowledge-backup/.test(words(kept)),
      'M1 ' + (pro ? 'Pro' : 'Simple') + ': over a kept CONNECTED read, the page stays and the failure is said above it');
  }
  // loadStatus: a 500, an unreadable body, a body with no `configured` — a failed read; the kept status untouched.
  for (const [label, res] of [
    ['a 500', { ok: false, status: 500, json: async () => ({ error: 'Sync could not read its folder.', code: 'sync-failed' }) }],
    ['an HTML page', { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } }],
    ['no configured field', { ok: true, status: 200, json: async () => ({ hello: 1 }) }],
  ]) {
    const st = V.fresh();
    st.status = { ...STATUS };
    V.setFetch(async () => res);
    await V.loadStatus(1);
    ok(st.statusReadFailed && st.status.configured === true && st.status.changesCount === 22, 'loadStatus, ' + label + ': a failed read, the kept connected status untouched', JSON.stringify(st.statusReadFailed));
  }
  const ok200 = V.fresh();
  ok200.statusReadFailed = { error: 'x' };
  V.setFetch(async () => ({ ok: true, status: 200, json: async () => ({ configured: false }) }));
  await V.loadStatus(1);
  ok(ok200.statusReadFailed === null && ok200.status.configured === false, 'a good read clears the failure');

  // Audit 6 — the set-aside outcome is kept until a CONNECTED read.
  V.keepAsideOutcome({ from: '~/a/.knowledge-git', to: '~/a/.knowledge-git-set-aside-2026-11-30', undo: 'u', already: false });
  V.setFetch(async () => ({ ok: true, status: 200, json: async () => ({ configured: false }) }));
  V.fresh(); await V.loadStatus(1);
  ok(V.keptAsideOutcome() && V.keptAsideOutcome().to.endsWith('set-aside-2026-11-30'), 'the set-aside outcome survives a not-connected read');
  const withDecision = V.fresh();
  withDecision.setupForm.asideOutcome = V.keptAsideOutcome();
  withDecision.setupForm.decision = { kind: 'adopt', originUrl: 'x' };
  ok(/That connection is set aside/.test(words(V.renderUnconfigured())), '...and stays on screen above a decision card');
  V.setFetch(async () => ({ ok: true, status: 200, json: async () => ({ ...STATUS }) }));
  V.fresh(); await V.loadStatus(1);
  ok(V.keptAsideOutcome() === null, 'a CONNECTED read ends it');

  // Audit 7 — the checking mark on every stale figure (rows' chips, Pro's tiles).
  for (const pro of [false, true]) {
    const html = columnFor((st) => { st.revalidating = true; st.checkingShown = false; }, pro);
    const marks = (html.match(/class="sync-checking sync-checking-figure"/g) || []).length;
    ok(marks === 2, (pro ? 'Pro' : 'Simple') + ': the glance’s "to send" and "to bring in" carry the held figure mark', marks);
    const shown = columnFor((st) => { st.revalidating = true; st.checkingShown = true; }, pro);
    ok(/sync-checking sync-checking-figure is-shown">checking…/.test(shown), (pro ? 'Pro' : 'Simple') + ': after the hold the figure marks are drawn shown');
    ok(!/sync-checking/.test(columnFor(null, pro)), (pro ? 'Pro' : 'Simple') + ': a current read carries no mark at all');
    if (pro) {
      // v4.8.0 rebase (e2e-navigation G4 at 375 px in Pro): a marked tile's
      // figure is its own box (overview figureBox), never a bare text node
      // beside the mark — else the value is no leaf and the first frame
      // reads as unpainted (7/10).
      ok(!/cur-ov-value/.test(html), 'Pro: no figure tiles (C-11: the glance’s numbers are the tiles)');
    }
  }

  // Audit 5 — heldBack is said; the Down chip reads "Nothing new" at a checked zero.
  const held = columnFor((st) => { st.status.heldBack = 2; }, false);
  ok(/2 files look like keys or passwords, so Backup never sends them/.test(words(held)), 'Simple: the glance says what Sync holds back (heldBack)');
  const zero = columnFor((st) => { st.remote = { ...REMOTE, behindFiles: 0 }; }, false);
  ok(/↓ 0 to bring in/.test(words(zero)), 'a checked zero: "↓ 0 to bring in" (a measured zero, said with what it counts)');

  // Audit 8 / survivor x12 — a deletion question is re-seeded on a return.
  const back = V.fresh();
  const outcome = { kind: 'sync', ok: false, error: 'Asks first.', code: 'sync-deletions-need-confirm', details: { ...DELETE_OUT }, confirmed: ['t0'], seen: false };
  V.seedFromSyncRun(back, null, outcome);
  ok(back.deletionAsk && back.deletionAsk.details.confirmToken === 'tok-1' && back.deletionAsk.confirmed[0] === 't0' && back.deletionAsk.outcome === outcome,
    'a return re-seeds the unanswered deletion question from the run\'s outcome (its token and the confirmed ones)');

  // Survivor x4 + audit 9 — Use that repository fills the CLEAN address and keeps what was typed.
  const u = V.fresh();
  u.setupForm.repoUrl = 'https://github.com/me/mine';
  u.setupForm.decision = V.foreignDecision({ originUrl: 'https://***@github.com/friend/x.git', repoUrl: 'https://github.com/friend/x', folder: '~/a/.knowledge-git' });
  V.connects.length = 0;
  V.onForeignUse(1);
  ok(u.setupForm.repoUrl === 'https://github.com/friend/x' && V.connects[0] === 'https://github.com/friend/x' && !/\*\*\*/.test(V.connects[0]), 'Use that repository: the clean address, then the check (never the masked one)', V.connects.join());
  ok(u.setupForm.typedRepoUrl === 'https://github.com/me/mine', '...and what was typed is kept, to be said and put back');
  u.setupForm.decision = { kind: 'adopt', originUrl: 'x', typedRepoUrl: u.setupForm.typedRepoUrl, repoUrl: u.setupForm.repoUrl };
  ok(/You typed https:\/\/github\.com\/me\/mine ?\. Connect uses https:\/\/github\.com\/friend\/x ?instead; Cancel puts your address back\./.test(words(V.renderUnconfigured())), 'the adopt card says what was typed and that Cancel puts it back', words(V.renderUnconfigured()).slice(0, 600));

  // Survivor f15 — the confirm sends the folder it named.
  const g = V.fresh();
  g.setupForm.decision = V.foreignDecision({ originUrl: null, repoUrl: null, folder: '~/a/.knowledge-git' });
  let sent = null;
  V.setFetch(async (url, init) => ({ ok: true, status: 200, json: async () => ({ ok: true, already: false, from: '~/a/.knowledge-git', to: '~/a/.knowledge-git-set-aside-2026-11-30', undo: 'u' }) }));
  const realFetch = V.setFetch;
  V.setFetch(async (url, init) => { sent = { url, body: init && init.body }; return { ok: true, status: 200, json: async () => ({ ok: true, already: false, from: '~/a/.knowledge-git', to: '~/a/.knowledge-git-set-aside-2026-11-30', undo: 'u' }) }; });
  await V.onForeignAsideGo(1);
  ok(sent && sent.url === '/api/sync/set-aside-foreign' && JSON.parse(sent.body).folder === '~/a/.knowledge-git', 'Set it aside sends the folder the confirm named', sent && sent.body);
  ok(V.keptAsideOutcome() && V.keptAsideOutcome().to.endsWith('-2026-11-30') && g.setupForm.asideOutcome, 'the outcome is shown and kept until connected');
  void realFetch;

  // Survivor f20 — Pro's run buttons say Push only and Pull only.
  const pro = columnFor(null, true, 'changes');
  ok(/>Send only</.test(pro) && />Get only</.test(pro), 'Pro Changes: "Send only" and "Get only", by those words');

  // 375 px / the strip — the figures sit in a wrapper that breaks only at a space.
  ok(!/<div class="syn-strip">/.test(pro) && /data-syn-glance/.test(pro), 'Pro: no figure strip; the glance in Now');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
