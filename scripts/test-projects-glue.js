#!/usr/bin/env node
/**
 * test-projects-glue.js — THE GLUE THAT BUILDS THE REAL MODELS, RUN (audit p7,
 * R-f / R-g: "the glue … is executed by no offline suite"; source-regex pins
 * turned back into behaviour pins). OFFLINE.
 *
 * Lifts the REAL views/memory.js functions (prjNowModel, prjNeeds,
 * prjFirstRail, prjAgentsModel, renderProjectsPage, prjSidebarMark,
 * prjCheckingShown, maybeLoadSetup, prjCopy, wireProjects, harnessDrawer…)
 * and runs them over the 17 real setup payloads with the real model.js and
 * page.js, so a page fact is proved by what the page DRAWS:
 *
 *   §1 audit M1 — before a first save, the needs-you items are drawn (under
 *      the rail) and COUNTED in the header and on the tab (A11);
 *   §2 one source: the sidebar marks the project when its page counts a need (m3);
 *   §3 the drawer HEAD says what harnessState says (A3), every payload;
 *   §4 audit M2 / G4: "Checking…" only with nothing to draw or after 400 ms;
 *      a kept-from-disk reading never draws a fresh "Resumes" (m6);
 *   §5 S1, S7, A5 and the step-down, by behaviour;
 *   §6 M4 the History window; m8 one monogram; M5 one short needs line;
 *   §7 A6 — the /last route refuses a bad name (in-process express).
 */

import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';
import { createRequire as __cr } from 'node:module';
const { removeOnExit } = __cr(import.meta.url)('./test-helpers/own-temp.cjs');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');
const S = await import('../src/public/next/views/setup-step.js');
const D = await import('../src/public/next/shared/drawer.js');
const BTN = await import('../src/public/next/shared/button.js');
const F = await import('../src/public/next/shared/format.js');
const BANDS = await import('../src/public/next/shared/bands.js');
const LABELS = await import('../src/public/next/shared/labels.js');
const STATUS = await import('../src/public/next/shared/status.js');
const MV = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');

let passed = 0; let failed = 0;
function ok(c, m, detail) {
  if (c) { passed++; console.log('  ✓ ' + m); }
  else { failed++; console.log('  ✗ ' + m + (detail !== undefined ? ' — ' + String(detail).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(h)).replace(/\s+/g, ' ').trim();

function liftSrc(src, name) {
  const m = new RegExp('(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ' + name + '\\s*\\(').exec(src);
  if (!m) throw new Error('lift: "' + name + '" not found');
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start), d = 0;
  for (; p < src.length; p++) { if (src[p] === '(') d++; else if (src[p] === ')') { d--; if (!d) { p++; break; } } }
  let i = src.indexOf('{', p); d = 0;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}') { d--; if (!d) { i++; break; } } }
  return src.slice(start, i).replace(/^export\s+/, "");
}
function liftMem(names, env) {
  const stub = () => '';
  const scope = new Proxy({}, {
    has: (t, k) => typeof k === 'string' && !names.includes(k),
    get: (t, k) => {
      if (k === Symbol.unscopables) return undefined;
      if (Object.prototype.hasOwnProperty.call(env, k)) return env[k];
      if (k in globalThis) return globalThis[k];
      return stub;
    },
    set: (t, k, v) => { env[k] = v; return true; },
  });
  // eslint-disable-next-line no-new-func
  return new Function('__scope', 'with (__scope) {\n' + names.map((n) => liftSrc(MV, n)).join('\n')
    + '\nreturn { ' + names.join(', ') + ' };\n}')(scope);
}

const FX = join(ROOT, 'scripts/fixtures/agents-setup');
const PAYLOADS = readdirSync(FX).filter((f) => f.endsWith('.json')).sort().map((f) => ({ name: f.replace(/\.json$/, ''), data: JSON.parse(readFileSync(join(FX, f), 'utf8')) }));
const payload = (n) => JSON.parse(JSON.stringify(PAYLOADS.find((p) => p.name === n).data));
const DRS = await import('../src/public/next/views/projects/doors.js');
const PMK = await import('../src/public/next/shared/project-mark.js');
const iso = (ms) => new Date(Date.now() - ms).toISOString();
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The Projects glue, lifted, over a setup payload and a project read. */
// Retired v4.13.0 (P3, the Handoffs tab): prjSavesPerDay, deleted from memory.js with the old History bars; no lifted function calls it.
const SNOOZE_RULE = await import('../src/public/next/shared/needs-snooze-rule.js');
const PA = await import('../src/public/next/shared/put-away.js');
const HMOD = await import('../src/public/next/views/home/model.js');
const NAMES = ['prjNowModel', 'prjLast', 'prjCantWork', 'prjWaysHtml', 'prjKnowNotices', 'prjFoot', 'prjNowSplit', 'prjSplitNotices', 'prjNeeds', 'prjPutItem', 'prjHarnessItem', 'prjSplitPut', 'prjKitNeeds', 'prjFirstRail', 'firstTaskPromptOf', 'prjMonoOf',
  'renderProjectsPage', 'prjCheckingShown', 'prjRowState', 'prjTaskWaits', 'prjReadClasses', 'prjSetupLine', 'prjNeedsPerson', 'prjSidebarMark', 'prjMarkOf', 'prjNeedRow', 'prjReasonWord', 'prjAgentsModel', 'harnessDrawer', 'formatAge', 'effectiveSave', 'splitHandoffPreamble', 'harnessOf'];
function glue(data, read, o = {}) {
  const calls = { page: null };
  const state = { activeDomain: 'early-computing', activeProject: 'exhibit-site', projectRead: read, detail: o.detail || null, wsDelete: null, wsDeleteOutcome: null, ...(o.state || {}) };
  const setup = o.setup !== undefined ? o.setup : { domain: 'early-computing', project: 'exhibit-site', data, loading: false };
  const env = {
    ...M, ...P, state, isPro: () => !!o.pro, thisMachine: () => 'Mac',
    setupFor: () => setup, setupKept: o.kept || new Map(), setupKeptAt: o.keptAt || new Map(), keyOf: (a, b) => a + '/' + b, activeKey: () => 'early-computing/exhibit-site',
    prjSeconds: (row) => { const t = Date.parse(row && (row.writtenAt || row.at)); return Number.isFinite(t) ? Math.round((Date.now() - t) / 1000) : null; },
    prjNewestDetail: () => o.detail || null, prjMachineName: (x) => x, prjCapture: () => o.capture || null, prjIsHere: () => true,
    prjHarnessRows: () => (data ? M.harnessRows(data, { machineWord: 'Mac' }) : null),
    newerOnAnotherMachine: () => null, unlistedCount: () => 0, firstNote: () => null, wsDeleteCardHtml: () => '', escapeHtml: esc,
    fmtSize: F.fmtSize, fmtCount: F.fmtCount, fmtAge: F.fmtAge, CAPTURE_WINDOW_DAYS: 30, PRJ_QUIET_CHECK_MS: 400,
    foundationsFacts: () => ({ docs: [], sources: [] }), foundationsBudgetWarning: () => '',
    // Retired v4.13.0 (What they read → read-wire.js): the prjKitFigure stub, its function is deleted and nothing lifted calls it.
    COPY_INSTRUCTIONS: P.COPY_INSTRUCTIONS, 
    kitCount: LABELS.count, kitMarker: STATUS.marker, prjNeedsSummary: o.needsSummary || null, SNOOZE_RULE, putOffUntil: PA.putOffUntil, putAwayItems: PA.putAwayItems, snoozeReasonId: HMOD.reasonId, prjPutNow: [],
    cachedCatalogue: () => null, loadCatalogue: () => Promise.resolve(null), myMountToken: 1, isCurrentMount: () => false,
    renderCopyOutcome: o.panel || (() => ''), prjTravel: () => o.travel || null, sessionStartFor: () => null, prjTasksResp: () => null, renderMarkdown: (t) => esc(t),
    renderListboxHtml: () => '', prjMoreCfg: () => ({}), prjSentence: () => 'sentence.',
    projectPage: (m) => { calls.page = m; return P.projectPage(m); },
    
    drawerContent: D.drawerContent, kitInfoTip: BTN.infoTip, toolReaderContent: () => null, hooksWordOf: S.hooksWord, effectiveFileOf: S.effectiveFile,
    // v4.17.0 (package P1): the doors into Setup and the ONE project mark.
    ...DRS, projectMark: PMK.projectMark, prjHereName: () => null, prjComputerNames: () => null, prjRouteFacts: () => null,
    routeOf: () => null, routeMarkHtml: () => '',
    connectionNotice: () => null, ageWordsFor: () => '', setupToolPickerCfg: () => ({}), customField: () => '', repoCandidatesOf: () => [], repoCheckedFiles: () => '', simpleRepo: () => '',
  };
  const api = liftMem(NAMES, env);
  return { api, calls, env, state };
}
const NOREAD = { scopes: [], brief: { present: true, text: 'x' } };
const READ = { scopes: [
  { scope: 'claude-code', machine: 'demo-mac-4d3e2f', headline: 'Checkout flow', harness: 'claude-code', harnessLabel: 'Claude Code', bytes: 1800, writtenAt: iso(27 * 60e3) }] };

// ═══════════════════════════════════════════════════════════════════════════
section('§1 audit M1 — before a first save the needs-you items are drawn AND counted (A11)');
{
  const d = payload('marker-missing');
  const g = glue(d, NOREAD);
  const items = g.api.prjNeeds(NOREAD);
  ok(items.length >= 2, 'control: the real payload has needs-you items with no save', items.length);
  const m = g.api.prjNowModel(NOREAD);
  ok(!!m.rail && Array.isArray(m.needs) && m.needs.length === items.length, 'prjNowModel draws the needs before a first save (never-hide)', m.needs && m.needs.length);
  const html = P.projectPage({ title: 'p', domain: 'early-computing', project: 'exhibit-site', sentence: 's.', ...m });
  const home = (/<section class="kit-home-needs"[\s\S]*?<\/section>/.exec(html) || [''])[0];
  ok(home && html.indexOf('kit-home-needs') < html.indexOf('data-viz="steps"'), 'they stand over the first-visit rail (v4.23.0: what needs you comes first)');
  ok(items.every((it) => words(home).includes(words(it.reason))), 'every item says its reason', words(home).slice(0, 200));
  ok(BANDS.primaryCount(home) === 0 && BANDS.primaryCount(html) <= 1, 'the rail’s pending step keeps the one primary; the rows’ fixes are secondary');
  g.api.renderProjectsPage();
  ok(g.calls.page && g.calls.page.needs.length === items.length, 'A11: the header and tab are given the REAL count (no save)', g.calls.page && g.calls.page.needs);
  const page = P.projectPage(g.calls.page);
  ok(new RegExp('kit-count-need[^>]*>(?:<span[^>]*></span>)?' + (page.match(/class="kit-home-need[ "]/g) || []).length + '<').test(page), 'the figure beside Needs you is the rows drawn', words(page).slice(0, 200));
}


// ═══════════════════════════════════════════════════════════════════════════
section('§1b v4.21.1 (P2): the project page says its changes to commit or push, once, with the list’s own door');
{
  const LF = await import('../src/public/next/views/setup/left.js');
  const PATH = 'project:early-computing/exhibit-site';
  const over = (commit) => LF.leftModel({ ok: true, v: 2, sections: [{ id: 'connect', items: [] }, { id: 'agents-brain', items: [{ id: PATH, title: 'exhibit-site', needs: [], folderSet: true, ...(commit ? { commit } : {}) }] }] }, {});
  const at = (data, commit) => { const g = glue(data, READ); g.env.setupLeftNow = () => over(commit); g.env.commitOf = LF.commitOf; return g; };
  const d = payload('ready');
  const before = at(d, null).api.prjNeeds(READ).length;
  const g = at(d, { folder: 'exhibit-site', files: ['AGENTS.md'] });
  const items = g.api.prjNeeds(READ);
  const it = items.find((x) => x.id === 'commit');
  ok(items.length === before + 1 && it && it.reason === 'Your other computers don’t have its note for your agents yet.' && /^AGENTS\.md · /.test(it.detail), '★ it is a row of the page’s own Needs you', items.map((x) => x.reason));
  const html = P.projectPage({ title: 'p', domain: 'd', project: 'p', sentence: 's.', needs: items, last: null });
  const line = over({ folder: 'exhibit-site', files: ['AGENTS.md'] }).projects[0];
  const same = (a) => JSON.stringify({ ...a, keepWork: 0 });
  ok(/Fix in Setup/.test(html) && same(JSON.parse(it.fix.attrs['data-setup-door'])) === same(DRS.statusTarget('early-computing', 'exhibit-site', line)), '★ its door is the list’s own', it.fix);
  ok(PMK.needClass(g.api.prjNeedRow(it, d)) === 'commit' && !PMK.raisesProject('commit'), 'the list keeps the word that says what to do, never a bare “Needs you”');
  g.api.renderProjectsPage(); ok(g.calls.page.needs.length === items.length, 'the tab counts the rows drawn', g.calls.page.needs);
  const calm = { ...payload('ready'), toFix: [], tools: [] };
  ok(at(calm, null).api.prjNeeds(READ).length === 0, 'control: a page with nothing else left', at(calm, null).api.prjNeeds(READ).map((n) => n.reason));
  const alone = at(calm, { folder: 'exhibit-site', files: ['AGENTS.md'] }).api.prjNowModel(READ);
  ok(alone.needs.length === 1, 'alone it is the one row', alone.needs.length);
  // The project file: the request names it, so its own row is not drawn beside it.
  for (const kind of ['marker-uncommitted', 'marker-unpushed']) {
    const x = payload('ready'); x.toFix = [{ kind, text: '.curator-project', detail: 'x', fix: { kind: 'copy-message', message: 'm', label: 'Copy' } }].concat(x.toFix || []);
    const drawn = (c) => at(x, c).api.prjNeeds(READ).filter((n) => n.id === 'commit' || /marker-un/.test(n.id)).map((n) => n.id).join();
    ok(drawn({ folder: 'exhibit-site', files: ['AGENTS.md', '.curator-project'] }) === 'commit' && drawn(null) === 'fix:' + kind + ':project' && drawn({ folder: 'exhibit-site', files: ['AGENTS.md'] }) === 'fix:' + kind + ':project,commit', '★ never twice: ' + kind + ' is drawn only when the request does not name that file', [drawn({ folder: 'exhibit-site', files: ['AGENTS.md', '.curator-project'] }), drawn(null)]);
    ok(drawn({ folder: 'exhibit-site', files: ['AGENTS.md', '.curator-project'], ask: true }) === '' && drawn({ folder: 'exhibit-site', files: ['.curator-project'], ask: true }) === '', '★ v4.26.0: GitHub is asked first: no yellow row on the project’s page, also not for ' + kind, drawn({ folder: 'exhibit-site', files: ['AGENTS.md', '.curator-project'], ask: true }));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 one source — the list marks the open project exactly when its page counts a need (m3)');
{
  for (const { name } of PAYLOADS) {
    const d = payload(name);
    const g = glue(d, READ);
    // owner Q2: "Folder not set" is a quiet line, not one of the rows counted
    const n = g.api.prjNeeds(READ).filter((x) => !(x && x.rawId === 'folder')).length;
    g.api.renderProjectsPage();
    const mark = g.api.prjSidebarMark({ domain: 'early-computing', project: 'exhibit-site', scopeCount: 1 });
    // v4.23.0 (picture 3): the list says WHETHER a project needs you (one mark); how many stands beside "Needs you" on its page.
    const marked = /data-state="needs-you"/.test(mark);
    ok(name === 'folder-not-set' ? g.calls.page.needs.length === 0 : marked === (n > 0) && g.calls.page.needs.length === n, name + ': the list ' + (marked ? 'marks it' : 'is quiet') + ', the page counts ' + g.calls.page.needs.length + ' of ' + n, mark);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 the drawer HEAD says what harnessState says (A3)');
{
  let cells = 0;
  for (const { name } of PAYLOADS) for (const pro of [false, true]) {
    const d = payload(name);
    const g = glue(d, READ, { pro });
    for (const t of d.tools) {
      const c = g.api.harnessDrawer(t.id);
      const st = M.harnessState(t, d, { machineWord: 'Mac' });
      const head = c.drawer.headHtml;
      cells++;
      // v4.21.0 colour table: a state with a door is the action chip ("◆ Add instructions ›"); its state word is
      // its meaning, kept in data-said and the aria-label (status.js stateDoor), never a second visible word.
      ok(new RegExp('data-state="' + st.kind + '"').test(head) && (!st.word || words(head).includes(st.word) || head.includes('data-said="' + st.word + '"')), name + ' · ' + t.id + (pro ? ' (Pro)' : '') + ': the head says ' + st.kind + ' / ' + st.word, words(head).slice(0, 120));
    }
  }
  ok(cells >= 60, 'control: drawer heads checked', cells);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 audit M2 / G4 and m6 — cached first, quiet re-check; a kept-from-disk reading never says a fresh Can continue');
{
  const g = glue(payload('ready'), READ);
  const now = 10_000;
  ok(g.api.prjCheckingShown(null, now) === true, 'nothing to draw: "Checking…" shows');
  ok(g.api.prjCheckingShown({ loading: false, data: {} }, now) === false, 'a reading, no check running: nothing shows');
  ok(g.api.prjCheckingShown({ loading: true, data: {}, since: now - 100 }, now) === false, 'a re-check over a reading, under 400 ms: NOTHING shows (G4, the first frame)');
  ok(g.api.prjCheckingShown({ loading: true, data: {}, since: now - 900 }, now) === true, '…over 400 ms: the quiet marker shows');
  ok(g.api.prjCheckingShown({ loading: true, data: null, since: now }, now) === true, 'loading with no data: shows');
  const calm = P.projectPage({ title: 'p', domain: 'd', project: 'p', sentence: 's.', checking: false, last: null });
  const busy = P.projectPage({ title: 'p', domain: 'd', project: 'p', sentence: 's.', checking: true, last: null });
  ok(/class="prj-checking" aria-hidden="true"/.test(calm) && /class="prj-checking" data-on="1"/.test(busy), 'the marker’s place is reserved in both (no layout shift); only data-on shows it');
  ok(!/Checking…/.test(calm.replace(/data-word="Checking…"/g, '')) && /class="kit-mk-word prj-checking-ph" data-word="Checking…"><\/span>/.test(calm) && />Checking…</.test(busy),
    'G4: while off, the reserved place has NO loading word in the page text (CSS draws it from data-word, same width); on, the word is real text');
  ok(!/kit-mk-spin/.test(calm.slice(calm.indexOf('prj-checking'), calm.indexOf('prj-checking') + 600)) && /<svg/.test(calm.slice(calm.indexOf('prj-checking'), calm.indexOf('prj-checking') + 600)) && /kit-mk-spin/.test(busy),
    'audit M3: the hidden Checking… place keeps its SVG (same width) but has NO spinning element; on, it spins');
  // Reaudit m11: the CSS backstop — whatever the markup, nothing animates in the hidden place.
  { const css = readFileSync(join(ROOT, 'src/public/next/views/projects/projects.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = [...css.matchAll(/(^|\})\s*([^{}]*\.prj-checking:not\(\[data-on\]\)[^{}]*)\{([^}]*)\}/gm)].find((m) => /animation/.test(m[3])) || null;
    const sels = rule ? rule[2].split(',').map((x) => x.trim()) : [];
    ok(!!rule && /animation:\s*none/.test(rule[3]) && sels.includes('.prj-checking:not([data-on]) svg') && sels.includes('.prj-checking:not([data-on]) svg *'),
      'm11: projects.css stops every animation under the hidden Checking… place (its svg and all inside)'); }
  const d = payload('ready');
  const kept = glue(d, READ, { setup: { domain: 'early-computing', project: 'exhibit-site', data: d, loading: true, keptAt: iso(3 * 86400e3), since: Date.now() } });
  const say = kept.api.prjNowModel(READ).foot.canContinue;
  ok(/checking…$/.test(say), 'm6: a reading kept on disk, while the check runs, counts no agent as able to continue', say);
  kept.api.renderProjectsPage();
  ok(/^as of /.test(kept.calls.page.asOf), 'm6: …and the header says how old it is ("as of ‹age›")', kept.calls.page.asOf);
  const fresh = glue(d, READ);
  ok(/here: [1-9]\d* of \d+$/.test(fresh.api.prjNowModel(READ).foot.canContinue), 'control: a fresh reading counts them', fresh.api.prjNowModel(READ).foot.canContinue);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 behaviour pins — S1, S7, A5, the step-down');
{
  // S1: the setup check starts with NO project read yet.
  const calls = [];
  // v4.26.0: a question and a stopped team have Home's key and Home's weight here too.
  const itemOf = (n, tr) => liftMem(['prjTaskItem', 'prjPutItem'], { state: { activeDomain: 'd', activeProject: 'p' }, SNOOZE_RULE }).prjTaskItem(n, tr);
  const qi = itemOf({ id: 'T-007', kind: 'blocked', reason: 'T-007 Labels', ask: { text: '“Which colour?”' } });
  ok(JSON.stringify(qi) === JSON.stringify(SNOOZE_RULE.askItem('d', 'p', 'T-007', 'Which colour?')) && SNOOZE_RULE.isSerious(qi.key), '★ put off: an agent’s question has one key on Home and here, and is serious');
  const ti = (reason) => itemOf({ id: 'team-stopped', dom: 'team-stopped', kind: 'stopped', reason: 'x', detail: 'y' }, { team: { connection: { reason } } });
  ok(ti('team-token-refused').key === 'refused:d/p' && SNOOZE_RULE.isSerious(ti('team-token-refused').key) && ti('team-no-access').key === 'team-stopped:d/p', '★ put off: a refused Team token is serious here too, another stop is not');
  ok(!SNOOZE_RULE.isSerious(itemOf({ id: 'T-008', kind: 'merge', reason: 'T-008' }).key), 'a merge that waits is a light one');
  const s1 = liftMem(['maybeLoadSetup'], { state: { activeDomain: 'd', activeProject: 'p', projectRead: null }, setupFor: () => null, keyOf: (a, b) => a + '/' + b,
    setupInFlight: null, loadSetup: (dm, pr) => { calls.push(dm + '/' + pr); return Promise.resolve(); }, reportAsyncMountFailure: () => {} });
  s1.maybeLoadSetup(1);
  ok(calls.join() === 'd/p', 'S1: the setup check starts on selection, before the project read lands', calls.join());
  // S7: "Copied ✓" is on the button BEFORE the clipboard answers; a refusal rolls it back.
  const attrs = new Map();
  const btn = { id: 'prj-copy-continue', getAttribute: () => null };
  const doc = { querySelectorAll: (sel) => (sel === '#prj-copy-continue' ? [{ setAttribute: (k, v) => attrs.set(k, v) }] : sel === '[data-prj-flash]' ? [...(attrs.has('data-prj-flash') ? [{ removeAttribute: () => attrs.delete('data-prj-flash') }] : [])] : []) };
  let resolveCopy; let rejectCopy;
  const toasts = [];
  const env7 = { document: doc, navigator: { clipboard: { writeText: () => new Promise((res, rej) => { resolveCopy = res; rejectCopy = rej; }) } }, showToast: (t) => toasts.push(t.tone),
    PRJ_FLASH_MS: 1500, setTimeout: () => 0, prjFlash: null,
    writeClipboard: async (t) => { try { await env7.navigator.clipboard.writeText(t); return true; } catch { return false; } }, markCopied: () => {} };
  const s7 = liftMem(['prjCopy', 'prjFlashOn', 'prjFlashApply'], env7);
  const pr = s7.prjCopy(btn, 'x', 'Copied');
  ok(attrs.get('data-prj-flash') === 'Copied ✓', 'S7: "Copied ✓" is on the pressed button before the clipboard promise resolves');
  resolveCopy(); await pr;
  ok(toasts.length === 0, '…and no success toast follows (D10: the pressed control answers)');
  const pr2 = s7.prjCopy(btn, 'x', 'Copied');
  rejectCopy(new Error('no')); await pr2;
  ok(!attrs.has('data-prj-flash') && toasts.includes('danger'), 'S7: a refused write rolls the face back, with a toast');
  // A5: the face is re-applied after every paint (wireProjects calls prjFlashApply before its once-guard).
  let applied = 0;
  const page = { __prjWired: true };
  liftMem(['wireProjects'], { maybeLoadNewest: () => {}, prjFlashApply: () => { applied++; }, tasksStore: { ensure: () => {} }, boardFlip: { after: () => {} }, document: { querySelector: (s) => (s === '.prj-page' ? page : null), getElementById: () => null } }).wireProjects(1);
  ok(applied === 1, 'A5: every paint re-applies "Copied ✓" (wireProjects, even when the page is already wired)');

}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 M5 one short needs line');
{
  for (const { name } of PAYLOADS) {
    const items = glue(payload(name), READ).api.prjNeeds(READ);
    // A row with a drawer is ONE short line (the sentence is in the drawer);
    // a row with no drawer keeps its own words (never-hide), in plain steps.
    for (const it of items) {
      ok(!/commit and push|Missing from it/i.test(it.detail || '') && (!it.opens || String(it.detail || '').length <= 160), name + ': "' + String(it.reason).slice(0, 50) + '" — one short line, no developer words', it.detail);
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§7 A6 — GET …/last refuses a bad name, an unknown domain, and answers a good one');
{
  const base = removeOnExit(mkdtempSync(join(os.tmpdir(), 'curator-last-')));
  const domains = join(base, 'domains'); mkdirSync(join(domains, 'work', 'wiki'), { recursive: true });
  writeFileSync(join(domains, 'work', 'CLAUDE.md'), '# work\n');
  process.env.CURATOR_TEST_DOMAINS_DIR = domains;
  const paths = await import('../src/brain/paths.js');
  paths.__setUserDataDirOverride(join(base, 'ud'));
  const cfg = await import('../src/brain/config.js');
  if (typeof cfg.__setDomainsDirOverride === 'function') cfg.__setDomainsDirOverride(domains);
  const express = (await import('express')).default;
  const router = (await import('../src/routes/setup.js')).default;
  const memRouter = (await import('../src/routes/memory.js')).default;
  const app = express(); app.use(express.json()); app.use('/api/setup', router); app.use('/api/memory', memRouter);
  const srv = await new Promise((res) => { const s = app.listen(0, '127.0.0.1', () => res(s)); });
  const url = 'http://127.0.0.1:' + srv.address().port + '/api/setup/projects/';
  const get = async (p) => { const r = await fetch(url + p); let b = null; try { b = await r.json(); } catch { b = null; } return { status: r.status, body: b }; };
  const bad = await get('work/..%2F..%2Fetc/last');
  ok(bad.status === 400, 'a traversal in the project name is refused (400)', bad.status);
  const bad2 = await get('..%2Fx/p/last');
  ok(bad2.status === 400 || bad2.status === 404, 'a bad domain is refused', bad2.status);
  const unk = await get('nope/p/last');
  ok(unk.status === 404, 'an unknown domain is 404', unk.status);
  // v4.21.0 (F2): Setup answers only for a project that is here.
  await fetch('http://127.0.0.1:' + srv.address().port + '/api/memory/work/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: 'fresh' }) });
  const none = await get('work/fresh/last');
  ok(none.status === 200 && none.body && none.body.ok === false && none.body.reason === 'no-reading', 'a good pair with no reading: 200 {ok:false, reason:"no-reading"}', JSON.stringify(none));
  const R = await import('../src/brain/setup-readings.js');
  await R.keepSetupReading('work', 'fresh', { ok: true, tools: [{ id: 'x', evidence: [{ heading: 'Agent instructions', lines: ['added “MY SECRET LINE”'] }] }] });
  const got = await get('work/fresh/last');
  ok(got.body && got.body.ok === true && got.body.reading.tools[0].id === 'x' && !JSON.stringify(got.body).includes('MY SECRET LINE'), 'a kept reading comes back WITHOUT its evidence lines (audit m4: no file text kept)', JSON.stringify(got.body).slice(0, 200));
  ok(await R.forgetSetupReading('work', 'fresh') === true && (await get('work/fresh/last')).body.reason === 'no-reading', 'forgetting a project’s reading (its delete) removes it');
  // The ROUTE forgets it (not only the module): a project deleted through the
  // app takes its kept reading with it (fix round p7, audit m4).
  const mem = 'http://127.0.0.1:' + srv.address().port + '/api/memory/work/projects';
  const made = await fetch(mem, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: 'doomed' }) });
  ok(made.ok, 'control: a project is created through the route', made.status);
  await R.keepSetupReading('work', 'doomed', { ok: true, tools: [{ id: 'y' }] });
  ok((await get('work/doomed/last')).body.ok === true, 'control: its reading is kept before the delete');
  // The file itself (the route may 404 once the project is gone, which would prove nothing).
  const { existsSync: ex } = await import('fs');
  const { createHash } = await import('crypto');
  const file = join(paths.getSetupReadingsDir(), createHash('sha256').update('work\ndoomed').digest('hex').slice(0, 32) + '.json');
  ok(ex(file), 'control: the kept reading’s file is on disk before the delete');
  const del = await fetch(mem + '/doomed', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: 'doomed', basis: (await (await fetch(mem + '/doomed/delete-preview')).json()).basis }) });
  ok(del.ok, 'the project is deleted through the route', del.status);
  let gone = false;
  for (let i = 0; i < 40 && !gone; i++) { gone = !ex(file); if (!gone) await new Promise((x) => setTimeout(x, 25)); }
  ok(gone, 'DELETE /api/memory/:domain/projects/:project forgets its kept reading (its file is gone)', file.slice(-40));
  srv.close();
  paths.__setUserDataDirOverride(null);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§8 merge leftover e — a Now card read after the last write never says "An agent saved here since you opened this page"');
{
  const W = Date.parse('2026-12-03T10:00:00.000Z');
  const mk = (nowAt, key, extra) => {
    const state = { activeDomain: 'work', activeProject: 'p', projects: [{ domain: 'work', project: 'p', lastWriteAt: new Date(W).toISOString() }],
      nowDetail: nowAt === null ? null : { key: key || 'work/p', d: {}, sig: 's', at: nowAt }, ...(extra || {}) };
    return liftMem(['prjNewestReadSinceWrite'], { state, activeKey: () => 'work/p' }).prjNewestReadSinceWrite();
  };
  ok(mk(W + 5) === true, 'the newest note read AFTER the write: the card shows it, no stale row');
  ok(mk(W - 5) === false && mk(null) === false, 'read before the write, or never read: the stale row stands');
  ok(mk(W + 5, 'work/other') === false, 'another project\'s read never counts');
  ok(mk(W - 5, null, { nowWant: { key: 'work/p', scope: 'main', sig: 't' } }) === true, 'a newer note the card has asked for: no row for the one read in between (it would come and go: two shifts)');
  ok(mk(W - 5, null, { nowWant: { key: 'work/p', scope: 'main', sig: 't' }, nowFailed: { id: 'x', key: 'work/p' } }) === false, '…unless that read FAILED: then the row stands');
  const src = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  ok(/staleWrite: !!state\.staleWrite && !prjNewestReadSinceWrite\(\)/.test(src) && /nowDetail = \{ key: w\.key, d: read\.data, sig: w\.sig, at: startedAt \}/.test(src),
    'the Now tab\'s notices ask it, and the newest read records when it started');
}

section('§9 v4.23.0 (picture 2) — an agent that can’t work: Setup’s own red line, once, on the page and in its sentence');
{
  const HMM = await import('../src/public/next/views/home/model.js');
  const RED = { key: 'harness:claude-code', kind: 'agent', level: 'red', title: 'Claude Code', detail: 'It failed to connect on this computer' };
  const at = (items, o = {}) => { const g = glue(payload('ready'), READ); Object.assign(g.env, { setupLeftNow: () => ({ known: true, items, projects: [] }), leftRow: HMM.leftRow, FIX_IN_SETUP: 'Fix in Setup',
    prjTasksResp: () => (o.tasks ? {} : null), tasksSentence: () => 'Orchestrated: one agent plans, 2 build.', tasksStore: { get: () => null }, prjTasksModel: () => ({ on: false }), prjPanelInput: () => ({}) }); return g; };
  const g = at([RED, { ...RED, key: 'harness:nobody-here' }, { ...RED, key: 'section:x', kind: 'section' }]);
  g.api.renderProjectsPage();
  const m = g.calls.page;
  ok(m.red.length === 1 && m.red[0].tool === 'claude-code' && m.red[0].reason === 'Claude Code' && m.red[0].detail === RED.detail && JSON.parse(m.red[0].fix.attrs['data-setup-door']).item === 'harness:claude-code',
    'only an agent of this project, in Setup’s words, with the door to it', JSON.stringify(m.red));
  ok(!m.needs.some((n) => n.tool === 'claude-code' && n.cls === 'connect'), '…and it is not an amber need too');
  const t = at([RED], { tasks: true }); t.api.renderProjectsPage();
  ok(t.calls.page.sentence === 'Orchestrated: one agent plans, 2 build. One can’t work.', 'the sentence says that one can’t work', t.calls.page.sentence);
  const c = at([], { tasks: true }); c.api.renderProjectsPage();
  ok(c.calls.page.red.length === 0 && c.calls.page.sentence === 'Orchestrated: one agent plans, 2 build.', 'CONTROL: with none, neither');
}

section('§10 v4.23.0 (picture 3) — an agent that waits for the person marks its project in the list, whatever Setup says of it');
{
  const p = { domain: 'early-computing', project: 'exhibit-site', scopeCount: 1 }; const other = { ...p, project: 'other' };
  const at = (o) => { const g = glue(payload('ready'), READ); Object.assign(g.env, { setupLeftNow: () => ({ known: true, items: [], projects: [{ ...p, word: 'Folder not set', markKind: 'off' }, { ...other, word: 'Folder not set', markKind: 'off' }] }),
    projectRowState: DRS.projectRowState, prjTasksResp: () => (o.open ? {} : null), prjTasksModel: () => ({ needs: o.open || [] }), prjNeedsSummary: o.waits ? { byKey: new Map(), waits: new Set(o.waits) } : null }); return g.api; };
  const open = at({ open: [{ id: 'T-001' }] });
  ok(open.prjRowState(p).word === 'Needs you' && open.prjNeedsPerson(p) === true && /data-state="needs-you"/.test(open.prjSidebarMark(p)), 'the open project: its own tasks say so', open.prjRowState(p));
  ok(at({ open: [], waits: ['early-computing/exhibit-site'] }).prjRowState(p).word === 'Folder not set', '…and say when nothing waits any more, before the summary is read again');
  const w = at({ waits: ['early-computing/other'] });
  ok(w.prjRowState(other).word === 'Needs you' && w.prjRowState(p).word === 'Folder not set', 'another project: GET /api/needs says so');
}

section('§11 v4.23.0 — before the first save the folder is a quiet line too, never a counted need');
{
  const m = glue(payload('folder-not-set'), NOREAD).api.prjNowModel(NOREAD);
  ok(!!m.rail && !!m.folderQuiet && m.folderQuiet.rawId === 'folder' && !m.needs.some((n) => n.rawId === 'folder'), 'the three steps, the quiet line with its door, and no need of it', JSON.stringify(m.needs.map((n) => n.id)));
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
