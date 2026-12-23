#!/usr/bin/env node
/**
 * test-one-version-keeps.js — OFFLINE (v4.23.0, audit F5): since every screen but Home has ONE version, what Pro kept in
 * sight has no second place. Each check runs the screen's own code.
 *
 *   §1 Backup: after a failed Back up now, Send only and Get only are one press away; what a failed run may not say
 *   §2 Settings: a moved or picked page-choosing model stands on the page, with its price note, not in the closed fold
 *   §3 Ask, a domain's Shared Brain tab, Health, What they read, Setup: a word or a door that said too little
 */
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { functionSource } from './test-helpers/source-scan.js';
import { parseHtml, textOf, proGuardFaults } from './test-helpers/pro-guard.js';

const STUB = 'export const icon = () => "<svg></svg>"; export const escapeHtml = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, ""); export const openReader = () => {}; export const currentMountToken = () => 1;';
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
const V = new URL('../src/public/next/views/', import.meta.url);
const src = (f) => readFileSync(new URL(f, V), 'utf8');
const mod = (f) => import(new URL(f, V));
let pass = 0; let fail = 0;
function ok(c, name, detail) { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 900) : '')); } }
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
/** The named functions of a file, over the names they use. */
const lift = (file, names, env, more = '') => new Function('env', 'let { ' + Object.keys(env).join(', ') + ' } = env;\n' + names.map((n) => functionSource(src(file), n)).join('\n') + '\n' + more)(env);

const FX = JSON.parse(readFileSync(new URL('fixtures/backup-v412/readings.json', import.meta.url), 'utf8'));
const SM = await mod('sync/model.js');
const SP = await mod('sync/page.js');
const LV = await mod('sync/live.js');

console.log('\n§1 Backup');
{
  const page = (outcome) => {
    const status = structuredClone(FX.statusSafe); const overview = structuredClone(FX.overviewSafe);
    if (outcome) { status.changesCount = 18; if (overview.thisComputer) overview.thisComputer.pending = 18; }
    const env = { state: { status, overview, originals: FX.originals, computers: FX.computers, remote: null, outcome, acting: null }, SM, SP, livePicture: LV.livePicture, crossWriteBusy: () => false, renderDisconnect: () => '', liveFrame: () => null,
      SYNC_RUN_KINDS: ['sync', 'push', 'pull'], live: null, runExtras: () => '', noteAge: () => '', phoneJobShown: () => null, isCatalogueCode: () => true, checkingNoteHtml: () => '', checkingFigureHtml: () => '', statusReadFailedHtml: () => '', errorHtml: () => '', backupWarningsHtml: () => '', crossWriteTitle: () => '', SPLIT_TITLE: '', splitDetail: () => '' };
    return lift('sync.js', ['renderConfigured'], env, 'return renderConfigured(state.status);');
  };
  for (const kind of ['sync', 'push', 'pull']) {
    const h = page({ kind, ok: false, error: 'GitHub refused the push. Nothing was sent.', code: 'sync-push-refused', at: new Date().toISOString() });
    ok(/data-syn-act="try-again"/.test(h) && /<button[^>]*data-syn-act="open-changes"[^>]*>(?:(?!<\/button>).)*Send only or Get only/s.test(h), `★ after a failed run (${kind}): Try again, and the panel with Send only and Get only`, words(h).slice(0, 400));
  }
  ok(!/Send only or Get only/.test(page(null)), 'nothing failed: no such line');

  const f = (o) => SM.backupFacts({ status: { ...structuredClone(FX.statusSafe), lastSync: FX.now, ...o }, remote: null, overview: null, originals: FX.originals, computers: FX.computers });
  const me = (o) => LV.livePicture({ f: f(o), now: Date.parse(FX.now) + 5000 }).me;
  const bad = me({ needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }], needsCount: 1 });
  ok(bad.sub === 'Last try failed' && bad.mark !== 'done', '★ the last run failed: this computer does not say when it "last backed up"', bad);
  ok(/^(Backed up|Last backup)/.test(me({ needs: [], needsCount: 0 }).sub), 'control: without a failure it does', me({ needs: [], needsCount: 0 }));
  const head = (pending, incoming) => SM.changesPanelHead({ pending, incoming }).title;
  ok(head(0, null) === 'No changes here · GitHub not checked' && head(0, 0) === '0 changes wait on GitHub' && head(3, null) === '3 changes here', '★ GitHub never asked is not "0 changes wait"', [head(0, null), head(0, 0), head(3, null)]);
}

console.log('\n§2 Settings, AI model and keys');
{
  const tab = (source, o = {}) => {
    const box = (name) => () => '<div>' + name + '</div>';
    const env = { state: { keys: {}, moreOpen: false, ...o }, escapeHtml: (s) => String(s), chatFacts: () => ({ price: '' }), chatRowHtml: box('ask'), crossWriteBusy: () => false, renderCrossWriteBanner: () => '', errorDetailHtml: () => '', renderFallbackBanner: () => '', settingsBlock: (a, b, c, d, body) => body, renderChatBlock: box('ask'),
      providerLabel: (p) => p, renderBuildMore: box('build more'), renderHealthLimits: box('limits'), renderAllModelsBlock: box('all models'), renderBuildBlock: box('build'), renderQualifyOutside: () => '', renderSimpleConnectBlock: box('keys'), renderVerifyBlock: () => '', limitsOutsideHtml: () => '',
      renderFoldRows: (x) => x, renderFoldRow: (x) => '<details' + (x.open ? ' open' : '') + '><summary>' + x.label + '</summary>' + x.bodyHtml + '</details>', kitRow: (x) => '<p>' + x.title + ' · ' + x.meta + '</p>' + x.control, pendingListboxes: [], renderListboxHtml: () => '', loadGate: null, gatedLoader: () => '',
      planningFacts: () => (source ? { provider: 'gemini', model: 'm2', source, label: 'Flash 4', list: [] } : null) };
    return lift('settings.js', ['planningRowHtml', 'renderAiTab'], env, 'return renderAiTab();');
  };
  const outside = (h) => h.replace(/<details[\s\S]*<\/details>/, '');
  const moved = tab('moved');
  ok(/Pages chosen by Flash 4/.test(outside(moved)) && /your pick moved to its successor/.test(outside(moved)) && /priced with the answer/.test(outside(moved)), '★ a pick that moved: the notice and what it costs stand on the page while the fold is closed', words(moved));
  ok(/your pick/.test(outside(tab('picked'))) && !proGuardFaults(moved).length, 'so does the person’s own pick');
  ok(!/Pages chosen by/.test(tab('default')) && /Pages chosen by/.test(tab('default', { moreOpen: true })), 'the app’s own choice stays with all models, in the fold');
  ok((tab('moved', { moreOpen: true }).match(/Pages chosen by/g) || []).length === 1, 'never twice');
  ok(/role="alert">Not saved/.test(outside(tab('default', { planningPickError: 'Not saved' }))), 'a pick that was not saved is said on the page');
}

console.log('\n§3 a word or a door that said too little');
{
  // Ask: the project of the next question changes in the background; the Options button names it.
  let patched = 0;
  lift('chat.js', ['patchProjectPicker'], { isCurrentMount: () => true, document: { getElementById: () => ({ innerHTML: '' }) }, isListboxOpen: () => false, paintWhenNoMenu: () => {}, pendingListboxes: [], optionsProjectHtml: () => '', projectPickerHtml: () => '', projectLbApi: null, mountListbox: () => null, decoratePill: () => {}, patchOptionsButton: () => { patched++; } }, 'patchProjectPicker(1);');
  ok(patched === 1, '★ Ask: when the project control changes, the Options button is said again');

  const SBP = await mod('shared-brain/page.js');
  const foot = (openId) => /<button[^>]*data-sb-act="open-page"[^>]*>/.exec(SBP.sharedTabHtml({ state: 'ready', blocks: [], words: { join: 'Join', start: 'Start' }, openId }))[0];
  const went = [];
  const act = (el) => lift('shared.js', ['onTabAct'], { ensureCard: () => null, goToTeamBrain: (id) => went.push(id), navigate: () => went.push('list') }, 'return onTabAct;')(1, null, 'open-page', el);
  ok(/data-sb-open="c1"/.test(foot('c1')) && !/data-sb-open/.test(foot('')), 'a domain’s Shared Brain tab: the door names the one Shared Brain');
  act({ getAttribute: (k) => (k === 'data-sb-open' ? 'c1' : null) }); act({ getAttribute: () => null });
  ok(went.join('|') === 'c1|', '★ …and opens it; with several, their list', went);

  const HM = await mod('domain/health-model.js');
  const line = (indexCheck) => HM.checksLine([], { counts: { indexCheck } });
  ok(line(undefined).line === '8 checks, 8 clear' && line('mirror').line === '8 checks, 6 clear, 2 not run' && line('unreadable').line === '8 checks, 7 clear, 1 not run' && !line('unreadable').clear.includes('the page list'), '★ Health: a check that was not run is not clear', [line('mirror'), line('unreadable')]);
  ok(/checksLine\(free\.concat\(choices\), report\)/.test(functionSource(src('domains.js'), 'renderYourBrainHealth')), 'the page hands it the report');

  // Pro's Home left open overnight: Home repaints once a minute, and the first repaint of a new day reads once.
  const WM = await mod('home/work/model.js');
  let looks = 0; const host = {};
  const repaint = lift('home/work/page.js', ['renderWork', 'savesOf'], { WM, savesSeen: '', ctx: null, host, paint: () => {}, data: { today: '2026-12-22' }, dayAsked: '', lookAgain: () => { looks++; } }, 'return (el) => { renderWork(el, {}); return (d) => { data = d; }; };');
  const setData = repaint(host); repaint(host); repaint(host);
  const first = looks; setData({ today: WM.dayOf(Date.now()) }); repaint(host);
  ok(first === 1 && looks === 1, '★ Pro’s Home: a new day is read once, not at every repaint', [first, looks]);

  // What they read › Refresh: the panel is closed before the answer.
  const refresh = async (r, open) => {
    const said = []; const st = { kind: open ? 'documents' : null };
    await lift('projects/read-wire.js', ['refreshMirrors'], { S: { destroyed: false, read: null }, docState: () => st, openDocuments: () => {}, write: async () => { if (!open) st.kind = null; return r; }, base: '', refreshOutcome: () => ({ said: ['Architecture'], failed: [] }), sourcesOf: () => [], said: () => {}, toast: (t) => said.push(t), afterWrite: async () => {}, doc: { getElementById: () => null } }, 'return refreshMirrors();');
    return said;
  };
  const good = await refresh({ ok: true, data: {} }, false); const bad = await refresh({ ok: false, error: 'The folder is gone.' }, false);
  ok(good.length === 1 && /Architecture/.test(good[0].lines.join()) && bad.length === 1 && /The folder is gone/.test(bad[0].lines.join()), '★ Refresh with its panel closed: the outcome and a failure are said', { good, bad });
  ok((await refresh({ ok: true, data: {} }, true)).length === 0, 'with the panel open it is said there, once');
  const RP = await mod('projects/read-page.js');
  const docs = (folder) => words(RP.documentsBody({ rows: [], readonly: false, refresh: { sources: [{ id: 's', title: 'Folder app', meta: '' }], changed: 0, folder } }));
  ok(/of the branch that is open, with changes that are not committed/.test(docs(true)) && !/branch/.test(docs(false)), '★ before the press: a folder is read as it is now', docs(true));

  // Setup: two folds of one name keep their own state across a repaint.
  const det = (open) => ({ id: '', open, querySelector: () => ({ textContent: 'Technical details' }) });
  const dom = (l) => ({ querySelectorAll: (s) => (s === 'details' ? l : []), contains: () => true });
  const after = [det(false), det(false)];
  lift('setup/wire.js', ['foldKey', 'keepTyped', 'restoreTyped'], { document: {}, a: dom([det(false), det(true)]), b: dom(after) }, 'restoreTyped(b, keepTyped(a));');
  ok(after[0].open === false && after[1].open === true, '★ Setup: the second “Technical details” opens without the first', after.map((x) => x.open));

  // Setup › Agents: a harness the person named here themself has its way off the list.
  const LF = await mod('setup/left.js'); const LAY = await mod('setup/layers.js');
  const m = LF.leftModel({ v: 2, ok: true, sections: [{ id: 'connect', items: [], own: ['Zed', '<b>'] }] }, {});
  const h = LAY.connectHtml(m);
  ok(m.ownAgents.length === 2 && /Named by you/.test(h) && /data-su-act="agent-own-remove" data-su-value="Zed"/.test(h) && !/<b>/.test(h) && !/Named by you/.test(LAY.connectHtml({ ...m, ownAgents: [] })), '★ Setup lists the agent harnesses named by hand, each with Remove', words(h));
  const S = { done: [], hiding: false, page: null }; const sent = [];
  const env = { S, doneSeq: 0, sendJson: async (...a) => { sent.push(a); return S.answer; }, refreshSetup: async () => { sent.push('read'); }, render: () => {}, focusId: (id) => sent.push(id) };
  const press = async (answer) => { S.answer = answer; await lift('setup/wire.js', ['removeOwn'], env, 'return removeOwn;')('Zed', { id: 'su-own-Zed' }); };
  await press({ ok: true });
  ok(JSON.stringify(sent[0]) === '["PUT","/api/setup/tools",{"removeCustom":"Zed"}]' && sent[1] === 'read' && sent[2] === 'su-new-custom' && S.done[0].kind === 'ready', 'the press takes it off the list, reads again and keeps the focus', sent);
  await press(null);
  ok(S.done[0].kind === 'error' && sent[sent.length - 1] === 'su-own-Zed', 'no answer: said, and the focus stays on the button', S.done[0]);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
