#!/usr/bin/env node
/**
 * test-pro-guard.js — "Pro only REVEALS" (v4.2, build contract 2026-11-26).
 *
 * A warning, a cost line, a refusal, a confirm or an outcome is never behind
 * Pro. Two independent checks from scripts/test-helpers/pro-guard.js run over
 * RENDERED markup:
 *   rule 1 (structural): no `data-detail="pro"` element is or contains one;
 *   rule 2 (parity, the dumb cross-check): every protected text the Pro
 *           render shows is VISIBLE in the simple render.
 *
 *   §1  each check catches the real kit's own warning surfaces when they are
 *       put behind proAttr() — a monitor loud entry, a cost line from
 *       formatUsdHonest, the ai-run line, a refusal (renderStatus error), a
 *       Context to-fix note — and does NOT flag ordinary detail (an evidence
 *       line, a table column). Positive and negative controls, every run.
 *   §3  Settings › General's Pro block, rendered from the real pro.js.
 *
 *   §5  (v4.23.0) ONLY HOME HAS TWO LEVELS: nobody but Home and the switch
 *       reads the state, in any spelling; and Home's Pro page shows the needs
 *       it is given, whole and behind nothing.
 *
 *   §6  (v4.23.0) THE TWO HOMES SAY THE SAME of what matters: both pages are
 *       drawn by views/home.js's own paint() from one reading, on a calm day,
 *       on bad ones and when parts could not be read, and every need, warning
 *       and word about the backup on Default's Home stands on Pro's.
 *
 *   §7  (v4.24.0) PRO HAS THE PICTURES, in their order; Default neither shows, loads nor reads them.
 */
import { proGuardFaults, parityFaults, protectedTexts, protectedReason } from './test-helpers/pro-guard.js';

let passed = 0, failed = 0;
function ok(cond, label, detail) {
  if (cond) { passed++; console.log('  ✓ ' + label); }
  else { failed++; console.log('  ✗ ' + label + (detail !== undefined ? `\n      ${String(detail).slice(0, 900)}` : '')); }
}
const section = (t) => console.log('\n' + t);

const P = await import('../src/public/next/shared/pro.js');
const { renderMonitor } = await import('../src/public/next/shared/monitor.js');
const { formatUsdHonest } = await import('../src/public/next/shared/format-usd.js');
const { renderRunsOn } = await import('../src/public/next/shared/ai-run.js');
const { renderStatus } = await import('../src/public/next/shared/text.js');
const S = await import('../src/public/next/views/setup-step.js');

// The mark a Pro-only part wore until v4.23.0. The app has none any more (§5); the checks still read it.
const MARK = ' data-detail="pro"';
const pro = (inner) => '<div' + MARK + '>' + inner + '</div>';

// ════════════════════════════════════════════════════════════════════════
section('§1 the checks catch the kit\'s real warning surfaces (controls)');
{
  const loud = renderMonitor({ id: 'm', label: 'Session start', lines: [{ key: 'reads', value: '12 KB' }],
    loud: [{ text: 'Over the reading budget by 4 KB.', tone: 'warn' }] });
  const cost = '<p class="ing-cost">This reading costs about ' + formatUsdHonest(0.042) + '.</p>';
  const runs = renderRunsOn({ model: 'gemini-x', modelLabel: 'Gemini X', provider: 'gemini' }) || '';
  const refusal = renderStatus ? renderStatus({ tone: 'error', title: 'Could not save', detail: 'The settings file could not be read.' }) : '';
  const toFix = S.toFixNotes({ toFix: [{ kind: 'marker-uncommitted', text: '.curator-project is not committed.', detail: 'A clone will not know it.' }] });
  const evidence = '<div class="mem-setup-ev"><p class="mem-setup-ev-p">~/.claude.json names my-curator</p></div>';
  const column = '<table><tr><th>LAST SAVED</th></tr><tr><td>2 min ago</td></tr></table>';

  ok(/cur-mon-loud/.test(loud) && proGuardFaults(pro(loud)).length > 0, 'rule 1 flags a monitor loud entry behind Pro', proGuardFaults(pro(loud)));
  ok(proGuardFaults(pro(cost)).length > 0, `rule 1 flags a cost line (${formatUsdHonest(0.042)}) behind Pro`);
  ok(runs && proGuardFaults(pro(runs)).length > 0, 'rule 1 flags the ai-run line behind Pro', runs);
  ok(refusal && proGuardFaults(pro(refusal)).length > 0, 'rule 1 flags a refusal (renderStatus) behind Pro', refusal);
  ok(/mem-setup-note/.test(toFix) && proGuardFaults(pro(toFix)).length > 0, 'rule 1 flags a Context to-fix note behind Pro');
  ok(proGuardFaults('<section' + MARK + '><div><div>' + toFix + '</div></div></section>').length > 0, '…and when it is nested three levels inside the Pro element');
  ok(proGuardFaults('<p class="mem-setup-note"' + MARK + '>x</p>').length > 0, '…and when the protected element itself carries the marker');
  ok(proGuardFaults(pro('<button class="btn cfd-confirm">Delete</button>')).length > 0, 'rule 1 flags a confirm control behind Pro');

  // v4.2.0 fix (audit M3): the surfaces the first list missed, by class and by meaning.
  ok(proGuardFaults(pro('<p class="cur-mon-note">The handoff was trimmed to fit.</p>')).length > 0, 'rule 1 flags the monitor\'s note (cur-mon-note) behind Pro');
  ok(proGuardFaults(pro('<p class="bk-note">Your harness’s share is not set.</p>')).length > 0, 'rule 1 flags a meter note (bk-note) behind Pro');
  ok(proGuardFaults(pro('<div class="mem-note"><span>The reading budget was not changed.</span></div>')).length > 0, 'rule 1 flags a step-4 notice or save error (mem-note) behind Pro');
  ok(proGuardFaults(pro('<span class="mem-hr-fix">AGENTS.md has no Curator block.</span>')).length > 0, 'rule 1 flags a harness row\'s to-fix line behind Pro');
  ok(proGuardFaults(pro('<p class="brand-new-warning">x</p>')).length > 0, 'rule 1 flags a NEW class whose last word says warning (by meaning, not by list)');
  ok(proGuardFaults(pro('<div id="mem-ss-budget-error">x</div>')).length > 0, 'rule 1 flags an element whose id names an error');
  ok(proGuardFaults(pro('<div data-never-pro><p class="tx-desc">could not be measured</p></div>')).length > 0, 'rule 1 flags a data-never-pro element (the failed measurement)');
  ok(proGuardFaults(pro('<p class="mem-setup-note-text">x</p>')).length === 0, 'NEGATIVE control: a class that only CONTAINS "note" mid-name is not protected by meaning');
  ok(parityFaults('<p class="cur-mon-note">Trimmed.</p><span class="cur-mon-warn">read first 14k · 58 KB</span>', '<span class="cur-mon-warn">read first 14k</span>').length === 1,
    'rule 2: the compact form may drop a byte size, never the note itself');
  ok(proGuardFaults(pro(evidence)).length === 0, 'NEGATIVE control: an evidence line behind Pro is fine (detail)');
  ok(proGuardFaults(pro(column)).length === 0, 'NEGATIVE control: a table column behind Pro is fine');
  ok(proGuardFaults(loud + cost + toFix + evidence).length === 0, 'NEGATIVE control: warnings NOT behind Pro are fine');

  // Rule 2, alone: a view that re-renders per mode and drops a warning in simple.
  ok(parityFaults(toFix + evidence, evidence).length === 1, 'rule 2 flags a to-fix shown in Pro but missing from the simple render');
  ok(parityFaults(toFix + evidence, toFix).length === 0, 'rule 2 passes when the simple render keeps it (and drops only detail)');
  ok(parityFaults(toFix, pro(toFix)).length === 1, 'rule 2 counts a warning the simple render has only behind data-detail="pro" as missing');
  ok(protectedTexts(loud + toFix).length >= 2, 'protectedTexts reads both the loud entry and the to-fix note (anti-vacuity)');
}

// ════════════════════════════════════════════════════════════════════════
section('§3 Settings › General: the Pro block');
{
  P.__resetPro(); P.__setProEnv({});
  const sw = P.proSwitchHtml({ id: 'settings-pro-switch' });
  ok(proGuardFaults(sw).length === 0 && !/data-detail="pro"/.test(sw), 'the switch itself is never Pro-only (it is how you get to Pro)');
}

// v4.4.0 re-audit item 2: a REFUSAL is protected by its class's last word
// (the Domain page's lifecycle refusal, a project form's, any `*-refusal`),
// not only by the list — removing `refusal` from the meaning rule is red here.
console.log('\n§ refusal is protected by meaning');
for (const cls of ['dm-lc-refusal', 'dm-proj-refusal', 'kit-refusal']) {
  ok(!!protectedReason({ tag: 'p', attrs: { class: cls } }), `class "${cls}" is protected (a refusal is never Pro-only)`);
}
ok(!protectedReason({ tag: 'p', attrs: { class: 'dm-refusals-list' } }), 'CONTROL: the rule reads the LAST word (a "refusals-list" is not one)');

// ════════════════════════════════════════════════════════════════════════
section('§5 only Home, Ask and the switch read Pro (v4.23.0, v4.24.0)');
{
  const { readFileSync, readdirSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const path = await import('node:path');
  const SRC = fileURLToPath(new URL('../src/', import.meta.url));
  const code = (f) => readFileSync(path.join(SRC, f), 'utf8').replace(/^\s*\/\/.*$/gm, '').replace(/^\s*\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/gm, '');
  const files = readdirSync(SRC, { recursive: true }).map((f) => String(f).split(path.sep).join('/')).filter((f) => /\.(js|mjs|css|html)$/.test(f) && !/\/vendor\//.test(f));
  // The state itself, its import, its attribute on <html>, the marks a Pro-only part wore, the door to it.
  const READS = /curator-next-pro|PRO_MIRROR_KEY|uiDetail|ui-detail|UiDetail|shared\/pro\.js|\.\/pro\.js|\bisPro\b|onProChange|data-pro(?![-\w])|data-pro-drawn|data-pro-mark|data-detail|\bproAttr\b|proMarkAttr|proDrawnAttr|moreInProLine|More in Pro|Turn on Pro/;
  const MAY = (f) => ['brain/config.js', 'routes/config.js', 'public/next/shared/pro.js', 'public/next/shared/pro.css', 'public/next/app.js', 'public/next/index.html', 'public/next/shell.css', 'public/next/views/home.js', 'public/next/views/memory.js',
    'public/next/views/chat.js', // v4.24.0 (owner's yes, lost/LIST.md 17, 18, 20): the model and the time under each answer, the running thoughts, the options openly. Default has the same facts one press away; no need, warning or price is among them (test-chat-page.js)
    'public/next/shared/model-chooser.js', 'public/next/views/settings/ai-tab.js', // v4.24.0 (decision 29): a model's exact technical name, and the painting again when the switch moves
    'public/next/views/domains.js', 'public/next/views/shared.js', // v4.24.0 (owner's yes, lost/LIST.md 10 and 25): what was written last under each domain; people as a table
  ].includes(f) || f.startsWith('public/next/views/home/');
  ok(files.length > 300 && READS.test(code('public/next/shared/pro.js')) && READS.test(code('public/next/app.js')), `the search reads the app's own files (${files.length}) and finds the switch (anti-vacuity)`);
  // ONE exception, by name: at the update, Pro on means the Pages tab keeps its table (views/domains.js reads the switch's
  // stored word once, then its own choice). That one word there, once; anything else it reads is a fault like anybody's.
  const once = code('public/next/views/domains.js');
  ok((once.match(/curator-next-pro/g) || []).length <= 1, 'views/domains.js reads the stored word once at most');
  const seen = (f) => (f === 'public/next/views/domains.js' ? once.replace('curator-next-pro', '') : code(f));
  const strangers = files.filter((f) => !MAY(f) && READS.test(seen(f)));
  ok(!strangers.length, 'every other screen has ONE version: nobody else reads Pro', strangers.map((f) => f + ' (' + READS.exec(seen(f))[0] + ')').join('\n      '));
  // v4.24.0 (owner): a project has its pictures in Pro. views/memory.js reads the switch for that, in prjPro() and where a
  // paint wires them; Default's page (page.js nowHtml) stands for everyone who has it off. All projects, its first page in
  // Pro (views/projects/all/), asks four times: the arrival, the row in the list, and the switch while it is open.
  { const mem = code('public/next/views/memory.js'); ok((mem.match(/\bisPro\(\)/g) || []).length <= 7 && /function prjPro\(\) \{\s*if \(!isPro\(\)\) return null;/.test(mem) && /import\('\.\/projects\/pictures\/project\.js'\)/.test(mem) && !/from '\.\/projects\/pictures\//.test(mem), 'a project’s page: Pro gives it its pictures, loaded only then, and nothing else reads the switch there'); }
  // app.js draws the switch and starts it, shell.css dresses it on the rail; neither decides anything by it.
  ok(!/\bisPro\b|onProChange|uiDetail/.test(code('public/next/app.js')), 'the shell only draws the switch');

  const { register } = await import('node:module');
  const STUB = 'export const icon = () => "<svg></svg>"; export const escapeHtml = (s) => String(s); export const openReader = () => {}; export const currentMountToken = () => 1;';
  register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));
  const { workPageHtml } = await import('../src/public/next/views/home/work/page.js');
  const needs = '<section class="hm-needs" data-never-pro><h2>Needs you</h2><p>Travel MacBook saved newer handoffs</p></section>';
  for (const [name, m] of [['read', null], ['while it is read', {}], ['when the reading failed', { error: 'x' }]]) {
    const html = workPageHtml({ range: 'week', data: null, ...(m || {}), needsHtml: needs });
    ok(/<aside class="wk-side"[^>]*>$/.test(html.slice(0, html.indexOf(needs))) && !/<details|cur-fold/.test(html) && !proGuardFaults(html).length, `Pro's Home shows the needs whole, behind nothing (${name})`);
  }
}

// ════════════════════════════════════════════════════════════════════════
section('§6 what Default Home says of needs, warnings and the backup, Pro Home says (v4.23.0)');
{
  const { readFileSync } = await import('node:fs');
  const { functionSource } = await import('./test-helpers/source-scan.js');
  const { parseHtml, textOf } = await import('./test-helpers/pro-guard.js');
  const HM = await import('../src/public/next/views/home/model.js');
  const HP = await import('../src/public/next/views/home/page.js');
  const { workPageHtml } = await import('../src/public/next/views/home/work/page.js');
  const src = readFileSync(new URL('../src/public/next/views/home.js', import.meta.url), 'utf8');
  const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const item = (key, level, title) => ({ key, kind: 'agent', level, title, detail: 'd', target: { section: 'connect' }, section: 'connect', projects: [] });

  /** One Home as paint() draws it: Default's markup, or Pro's whole page with what paint() handed it. */
  function draw(data, { pro, left = { known: true, projects: [], items: [] }, told = true }) {
    let html = ''; let given = null;
    const names = ['splitNeeds', 'needsOf', 'modelOf', 'setupsAgents', 'paint'];
    const env = {
      ...HP, HM, homeCache: data, setupLeftNow: () => left, setupTold: () => told, setupOverview: () => null, harnessItems: () => [], snoozeRule: null, snoozeItems: null,
      askModel: () => null, firstShows: () => false, mountFirst: () => {}, carryCards: () => [], isCurrentMount: () => true, showsWork: () => pro, leaveWork: () => {}, painted: false,
      setMain: (h) => { html = h; }, patchMain: (h) => { html = h; }, loadWork: () => {}, workOn: false, workPage: { renderWork: (el, c) => { given = c; } },
      document: { getElementById: () => ({}) }, goFromWork: () => {}, bind: () => {}, setHomeNeedsCount: () => {},
    };
    new Function('env', 'let { ' + Object.keys(env).join(', ') + ' } = env;\n' + names.map((n) => functionSource(src, n)).join('\n') + '\npaint(1);')(env);
    return pro ? workPageHtml({ data: null, range: 'week', ...given }) : html;
  }
  /** Everything on a page that is a need, a warning or a word nobody may miss, as text. The ask box's price is Ask's own. */
  function says(html) {
    const out = new Set();
    (function walk(n, id) {
      const a = n.attrs || {};
      if (a.id === 'hm-askbox') return;
      if ('data-never-pro' in a || 'data-need' in a || 'data-hm-clear' in a || 'data-hm-act' in a) out.add((a['data-need'] || a['data-hm-act'] || '') + '|' + textOf(n).replace(/\s+/g, ' ').trim());
      for (const c of n.children || []) walk(c, id);
    })(parseHtml(html));
    return out;
  }
  const domains = [{ slug: 'd', displayName: 'D', pageCount: 3, health: { count: 0, choices: 0, free: 0, stale: false, scannedAt: ago(1) } }];
  const base = { domains, team: { enabled: false, connections: [] }, projects: [], taskNeeds: [], sync: { configured: true, needs: [] }, missing: [], known: ['you', 'team', 'agents', 'tasks', 'backup', 'setup'], presence: null, folder: '~/Curator' };
  const question = [{ kind: 'tasks', domain: 'd', project: 'p', tasks: [{ id: 'T-001', why: 'blocked', question: 'May I?' }] }];
  const days = {
    'a calm day': [base, /Nothing needs you right now/],
    'only on this computer': [{ ...base, sync: { configured: false } }, /only on this computer/],
    'automatic backup paused': [{ ...base, sync: { configured: true, needs: [], auto: { enabled: true, paused: 'waiting-for-back-up-now' } } }, /automatic backup paused/],
    'a bad day': [{ ...base, taskNeeds: question, sync: { configured: true, needs: [{ id: 'last-run-failed' }, { id: 'secret-in-repo' }], auto: { enabled: true, paused: 'failed' } } }, /The last backup failed/, { left: { known: true, projects: [], items: [item('harness:codex', 'red', 'Codex'), item('project:d/p', 'grey', 'p')] } }],
    'nothing could be read': [{ ...base, domains: [], team: null, sync: null, missing: ['you', 'team', 'agents', 'tasks', 'backup', 'presence'], known: [] }, /could not be read just now/],
    'only the computers’ connection could not be read': [{ ...base, missing: ['presence'], known: [] }, /Your computers’ connection could not be read just now, so this list may miss something/],
    'Setup could not be read': [base, /Setup could not be read just now, so this list may miss something/, { left: { known: false, projects: [], items: [] } }],
    'Setup is still being read': [base, /Setup not checked yet/, { left: { known: false, projects: [], items: [] }, told: false }],
  };
  for (const [name, [data, must, o]] of Object.entries(days)) {
    const def = says(draw(data, { pro: false, ...o })); const html = draw(data, { pro: true, ...o }); const pro = says(html);
    const lost = [...def].filter((x) => !pro.has(x));
    ok(def.size > 0 && [...def].some((x) => must.test(x)) && !lost.length && !proGuardFaults(html).length, `${name}: Pro’s Home says all of it (${def.size})`, { def: [...def], lost });
    if (data.missing.length || (o && o.left && !o.left.known)) ok(!/Nothing needs you right now/.test(html), `${name}: and neither Home says that nothing needs you right now`);
  }
  ok(says('<p data-never-pro>a</p><section id="hm-askbox"><b data-never-pro>$1</b></section>').size === 1, 'the comparison reads a protected line, and leaves the ask box’s price out');
}

// ════════════════════════════════════════════════════════════════════════
section('§7 PRO HAS THE PICTURES (v4.24.0, owner 2026-12-23): for all projects, live, and Default neither shows nor reads them');
{
  const { readFileSync, readdirSync } = await import('node:fs');
  const DIR = new URL('../src/public/next/views/home/', import.meta.url);
  const code = (f) => readFileSync(new URL(f, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const { workPageHtml, ALL_PROJECTS } = await import('../src/public/next/views/home/work/page.js');
  const { homePageHtml } = await import('../src/public/next/views/home/page.js');
  const now = new Date().toISOString();
  const home = { known: ['you', 'team', 'agents', 'backup', 'presence'], missing: [], domains: [{ slug: 'd' }], team: { enabled: false, connections: [] }, projects: [], projectCount: 2, sync: { configured: true, changesCount: 0, needs: [], lastSync: now, repoUrl: 'https://github.com/a/b' }, folder: '~/Curator',
    presence: { ok: true, thisComputer: { name: 'Studio Mac' }, here: [{ id: 'codex', label: 'Codex', state: 'in-use-now', inUseNow: true, lastUsedAt: now, project: { domain: 'd', project: 'p' } }], others: [{ key: 'x', name: 'Travel MacBook', backupAt: now, saves: [{ harnessId: 'claude-code', label: 'Claude Code', at: now, domain: 'd', project: 'p' }] }], lane: { on: false, backupConnected: true }, cloud: { setUp: false } } };
  const html = workPageHtml({ data: null, range: 'week', needsHtml: '<b id="n">N</b>', home });
  const at = (s) => html.indexOf(s);
  const order = [ALL_PROJECTS, '>Who is working where<', '>Saves<', 'id="n"', '>How your knowledge moves<'].map(at);
  ok(order.every((x, i) => x > 0 && (i === 0 || x > order[i - 1])), '★ Pro’s Home, in this order: all your projects · Who is working where · the saves, the needs at their side · How your knowledge moves', order);
  ok(/Codex[\s\S]*in use now[\s\S]*Your backup[\s\S]*Travel MacBook[\s\S]*Claude Code/.test(html) && !/<details|cur-fold/.test(html), 'with the agents, the computers and what is between them, behind nothing');
  const def = homePageHtml({ levels: { red: [], amber: [], grey: [] }, unchecked: {}, missing: [], known: [], carry: [], ask: null, presence: null, folder: '' });
  ok(!/hm-presence|hm-map|Who is working where|How your knowledge moves/.test(def), 'Default’s Home has neither');
  const stat = (f) => [...code(f).matchAll(/^\s*(?:import|export)[^;]*?from '([^']+)'/gm)].map((x) => x[1]);
  ok(['../home.js', 'page.js', 'model.js', 'carry.js', 'ask-box.js'].every((f) => !stat(f).some((x) => /pictures\/|work\//.test(x))) && /import\('\.\/home\/work\/page\.js'\)/.test(code('../home.js')), '★ Default does not even load them: only Pro’s page names them, and it is loaded when Pro opens');
  const files = readdirSync(new URL('pictures/', DIR)).filter((f) => f.endsWith('.js'));
  ok(files.length === 8 && files.every((f) => !/\bfetch\(|setInterval|EventSource|WebSocket|XMLHttpRequest/.test(code('pictures/' + f))), '★ and they ask nothing and have no timer that repeats: they are drawn from Home’s own reading (' + files.length + ' files)');
}

P.__resetPro();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
