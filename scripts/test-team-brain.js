#!/usr/bin/env node
/**
 * test-team-brain.js — OFFLINE suite: TEAM'S BRAIN (owner-approved 2026-12-02,
 * B-11…B-17, B-24, B-27; pictures t1–t6).
 *
 * Drives the REAL code: views/team/model.js and page.js directly, and the
 * page's composition in views/shared.js (teamMainHtml and everything it calls)
 * LIFTED by brace-match into a sandbox with only I/O and the shell stubbed —
 * the house technique of test-shared-brain-behaviour.js.
 *
 *   §1 B-24 — a copy that is behind is a STATE, never a need: pullState over
 *      a fuzz of times is ready|off only; no string this page draws says
 *      "In sync" (any case), in either mode, in any state.
 *   §2 B-27 — Combine says what waits: "N people sent since" from each
 *      person's last send against the last combine; "Nothing new to combine"
 *      and NO button when nobody sent since; never a total price.
 *   §3 B-12 — the list: one action per row; the ONE primary is the first row
 *      that needs you; a pull is never primary; read-only rows send nothing.
 *   §4 the REAL page, every state, both modes: one primary by state (one while
 *      pages wait; none when nothing needs you; an open confirm owns it);
 *      never-hide parity (pageParityFaults over the Simple and Pro renders);
 *      the price and the reason line ON the Send row in Simple; skipped pages
 *      and a rejected token said in Simple; no sidebar markup.
 *   §5 the drawers: Invite (three steps, Copy the invite code, never a
 *      token-shaped string), This connection (Leave… in it, its consequences
 *      on asking), a person (Remove only for an admin, never for yourself),
 *      Start or join (two doors, Continue).
 */
import './test-helpers/format-globals.js';
import './test-helpers/net-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';
// v4.20.0: the token's one door (views/projects/doors.js), found by the lifted functions as a global.
globalThis.setupDoor = (await import('../src/public/next/views/projects/doors.js')).setupDoor;

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/public/next/views/shared.js'), 'utf8');
const APP = readFileSync(join(ROOT, 'src/public/next/app.js'), 'utf8');

const TM = await import('../src/public/next/views/team/model.js');
const TP = await import('../src/public/next/views/team/page.js');
const SBM = await import('../src/public/next/views/shared-brain/model.js');
const SBP = await import('../src/public/next/views/shared-brain/page.js');
const { notice } = await import('../src/public/next/shared/notice.js');
const { statusChip } = await import('../src/public/next/shared/status.js');
const { button, infoTip } = await import('../src/public/next/shared/button.js');
const { explainerMark } = await import('../src/public/next/shared/explainer.js');
const { identitySlotClass } = await import('../src/public/next/shared/sidebar.js');
const { primaryCount } = await import('../src/public/next/shared/bands.js');
const DR = await import('../src/public/next/shared/drawer.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 1400) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const IN_SYNC = /\bin[\s-]+sync\b/i;

const NOW = Date.now();
const ago = (h) => new Date(NOW - h * 3600 * 1000).toISOString();
const DAY = 24;
const EST = { model: 'm', modelLabel: 'Flash Lite 3.5', costNote: 'priced', push: { pages: 23, usdLow: 0.02, usdHigh: 0.11 }, resolve: { usd: 0.0005 } };
const LAB = {
  id: 'c-lab', label: 'Lab Notes', storage_type: 'github', github_repo_owner: 'lab', github_repo_name: 'lab-notes', github_branch: 'main',
  shared_domain: 'lab-notes', shared_brain_slug: 'lab-notes', local_domains: ['early-computing'], has_admin_token: true, read_only: false,
  pending_pages: 23, pending_retry_pages: 0, permanent_skip: [], last_push_at: ago(DAY), last_pull_at: ago(DAY), last_synthesis_at: ago(4 * DAY),
  last_contribution_at: ago(DAY), fellow_id: 'f-you', estimate: EST,
};
const STAR = {
  id: 'c-star', label: 'Star Club', storage_type: 'github', github_repo_owner: 'club', github_repo_name: 'star', github_branch: 'main',
  shared_domain: 'star', shared_brain_slug: 'star-club', local_domains: ['night-sky'], has_admin_token: false, read_only: false,
  pending_pages: 0, pending_retry_pages: 0, permanent_skip: [], last_push_at: ago(3 * DAY), last_pull_at: ago(6 * DAY),
  last_contribution_at: ago(3 * DAY), fellow_id: 'f-you2', estimate: { ...EST, push: { pages: 0, usdLow: 0, usdHigh: 0 } },
};
const BOOK = {
  id: 'c-book', label: 'Book Circle', storage_type: 'github', github_repo_owner: 'b', github_repo_name: 'c', github_branch: 'main',
  shared_domain: 'book', shared_brain_slug: 'book-circle', local_domains: [], has_admin_token: false, read_only: true,
  pending_pages: 0, last_pull_at: ago(DAY), fellow_id: 'f-you3', estimate: null,
};
const MEMBERS = [
  { fellow_id: 'f-you', display_name: 'Mira', pages: 57, submissions: 104, first_contributed_at: ago(90 * DAY), last_contributed_at: ago(DAY) },
  { fellow_id: 'f-river', display_name: 'River', pages: 48, submissions: 77, first_contributed_at: ago(60 * DAY), last_contributed_at: ago(2 * DAY) },
  { fellow_id: 'f-sam', display_name: 'Sam', pages: 15, submissions: 19, first_contributed_at: ago(30 * DAY), last_contributed_at: ago(21 * DAY) },
];

// ═════════════════════════════════════════════════════════════════════════
section('§1 B-24 — a copy that is behind is a state, never a need; never "In sync"');
{
  const kinds = new Set();
  for (let h = 0; h < 24 * 400; h += 7) {
    const s = TM.pullState({ last_pull_at: ago(h) }, NOW);
    kinds.add(s.kind);
    if (IN_SYNC.test(s.text)) { ok(false, 'pullState never says In sync', s.text); break; }
  }
  ok([...kinds].every((k) => k === 'ready' || k === 'off'), 'pullState over 1,372 ages is ready or off only (never needs-you)', [...kinds].join(','));
  eq(TM.pullState({ last_pull_at: ago(DAY) }, NOW).kind, 'ready', 'a pull 1 day ago reads ✓');
  eq(TM.pullState({ last_pull_at: ago(6 * DAY) }, NOW).kind, 'off', 'a pull 6 days ago reads ○ (neutral)');
  ok(/^Updated 6 days ago$/.test(TM.pullState({ last_pull_at: ago(6 * DAY) }, NOW).text), '…and says "Updated 6 days ago"', TM.pullState({ last_pull_at: ago(6 * DAY) }, NOW).text);
  eq(TM.pullState({}, NOW).text, 'No updates yet', 'never updated: "No updates yet" (○)');
  const rows = TM.listRows([STAR], { now: NOW });
  ok(rows[0].action && rows[0].action.kind === 'pull' && rows[0].action.primary === false, 'an old pull offers Get updates, SECONDARY (never the primary)');
  eq(TM.listRows([{ ...STAR, last_pull_at: ago(2) }], { now: NOW })[0].action, null, 'a recent pull offers no button at all');
}
function eq(a, b, name) { ok(a === b, name, 'got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); }

// ═════════════════════════════════════════════════════════════════════════
section('§2 B-27 — Combine says what waits, honestly');
{
  const cs = TM.combineState(LAB, MEMBERS, 'f-you');
  eq(cs.count, 2, 'two people sent after the last combine (4 days ago): You 1 day ago, River 2 days ago');
  eq(cs.text, '2 people sent since', '"2 people sent since"');
  ok(cs.canRun === true && cs.kind === 'waiting', '…the neutral WAITING mark (V-1 a: ● filled dot, never the hollow ring) with Combine offered', cs.kind);
  const one = TM.combineState({ ...LAB, last_synthesis_at: ago(1.5 * DAY) }, MEMBERS, 'f-you');
  eq(one.text, '1 person sent since', 'one person: "1 person sent since"');
  ok(/You sent since the last combine/.test(TM.combineLine({ ...LAB, last_synthesis_at: ago(1.5 * DAY) }, one, NOW)), 'the line names who', TM.combineLine({ ...LAB, last_synthesis_at: ago(1.5 * DAY) }, one, NOW));
  const none = TM.combineState({ ...LAB, last_synthesis_at: ago(2) }, MEMBERS, 'f-you');
  ok(none.text === 'Nothing new to combine' && none.canRun === false && none.count === 0, 'nobody since: "Nothing new to combine", no button');
  const never = TM.combineState({ ...LAB, last_synthesis_at: null }, MEMBERS, 'f-you');
  eq(never.count, 3, 'never combined: everyone who sent is waiting');
  eq(TM.combineState(LAB, null).kind, 'unknown', 'the people not read yet: unknown, never a count');
  const line = TM.combineLine({ ...LAB, last_synthesis_at: ago(2) }, none, NOW);
  ok(/free · where two people disagree, the page shows both facts and who said each/.test(line) && !/\bAI\b/.test(line), 'the line says what a disagreement looks like, and that it is free', line);
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 B-12 — the list: one action per row; the first need is the one primary');
{
  const rows = TM.listRows([STAR, LAB, { ...LAB, id: 'c-lab2', label: 'Lab 2' }, BOOK], { now: NOW });
  const prim = rows.filter((r) => r.action && r.action.primary);
  ok(prim.length === 1 && prim[0].id === 'c-lab', 'exactly one primary: the FIRST row that needs you (Lab Notes)', JSON.stringify(rows.map((r) => [r.id, r.action])));
  eq(rows[2].action.primary, false, 'a second row that needs you is secondary');
  ok(rows[3].readOnly && rows[3].send.kind === 'none' && rows[3].from.length === 0, 'a read-only row sends nothing and draws "—"');
  eq(TM.sendState({ ...LAB, pending_pages: null }).kind, 'unknown', 'a pending count that could not be taken is "Not counted", never "All sent"');
  eq(TM.sendState({ ...LAB, pending_pages: 0, last_contribution_at: null }).kind, 'off', 'nothing sent yet and nothing waiting: "Nothing to send yet"');
  ok(TM.rowMeta({ people: 0, pages: null }) === 'nobody has sent pages yet', 'zero people reads "nobody has sent pages yet", never "0 people" (gate F10)');
}

// ═════════════════════════════════════════════════════════════════════════
// THE REAL COMPOSITION, lifted from views/shared.js
// ═════════════════════════════════════════════════════════════════════════
function extract(source, name) {
  const fm = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`).exec(source);
  if (fm) {
    const start = fm.index + (fm[0].startsWith('\n') ? 1 : 0);
    let p = source.indexOf('(', start); let pd = 0;
    for (; p < source.length; p++) { if (source[p] === '(') pd++; else if (source[p] === ')') { pd--; if (pd === 0) { p++; break; } } }
    let i = source.indexOf('{', p); let d = 0;
    for (; i < source.length; i++) { if (source[i] === '{') d++; else if (source[i] === '}') { d--; if (d === 0) { i++; break; } } }
    return source.slice(start, i).replace(/^export\s+/, '');
  }
  const cm = new RegExp(`(?:^|\\n)const ${name} =`).exec(source);
  if (!cm) throw new Error(`extract: "${name}" not found`);
  let i = cm.index + (cm[0].startsWith('\n') ? 1 : 0);
  const start = i; let d = 0;
  for (; i < source.length; i++) {
    const c = source[i];
    if ('({['.includes(c)) d++; else if (')}]'.includes(c)) d--; else if (c === ';' && d === 0) { i++; break; }
  }
  return source.slice(start, i);
}
const TOP = new Set([...SRC.matchAll(/(?:^|\n)(?:export\s+)?(?:async\s+)?function ([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1])
  .concat([...SRC.matchAll(/(?:^|\n)const ([A-Za-z_$][\w$]*) =/g)].map((m) => m[1])));
const STUBBED = new Set(['render', 'loadCohortDetails', 'onShowInvite', 'loadRevokeMembers', 'refreshConnections', 'loadConnections',
  'loadAll', 'startShared', 'stopShared', 'notifyHost', 'onCardButton', 'wireListeners', 'copyInviteToken', 'runRevoke', 'wireTeam',
  'SHELL_HOST', 'onSharedRailClick', 'onSharedBeforeUnload', 'renderSidebar', 'renderMain', 'loadTeamPeople', 'loadTeamStats', 'teamCache']);
function lift(roots) {
  const order = []; const seen = new Set();
  const visit = (n) => {
    if (seen.has(n) || STUBBED.has(n) || !TOP.has(n)) return;
    seen.add(n);
    const body = extract(SRC, n);
    for (const m of body.matchAll(/\b([A-Za-z_$][\w$]*)\b/g)) if (m[1] !== n) visit(m[1]);
    order.push([n, body]);
  };
  roots.forEach(visit);
  return order;
}
const LIFTED = lift(['teamMainHtml', 'teamDrawerContent', 'freshState', 'freshTeam', 'ensureCard', 'teamOneConfirm', 'teamAgeTick', 'teamDrawerAct', 'teamInviteInput']);
const appEscape = extract(APP, 'escapeHtml');

function sandbox() {
  const env = { pro: false, busy: new Set() };
  const deps = {
    TM, TP, SBM, SBP, notice, statusChip, button, infoTip, explainerMark, identitySlotClass,
    isPro: () => env.pro, setPro: () => {}, onProChange: () => () => {},
    icon: () => '<svg></svg>', isCurrentMount: () => true,
    reportAsyncActionFailure: () => {}, reportAsyncMountFailure: () => {},
    isDomainWriteBusy: (d) => env.busy.has(d), getDomainWriteLabel: () => 'pull',
    gatedLoader: () => '<p class="STUB-loader">Loading…</p>', navigate: () => {},
    openSharedBrainWizard: (mode, o) => { env.wizard = { mode, opts: o }; }, closeReader: () => { env.closed = (env.closed || 0) + 1; },
    openReader: () => 1, isCurrentReader: () => true, closeSharedBrainWizardIfOpen: () => {}, isSharedBrainWizardOpen: () => false,
    render: () => { env.renders = (env.renders || 0) + 1; }, loadCohortDetails: () => Promise.resolve(), onShowInvite: () => Promise.resolve(), loadRevokeMembers: () => Promise.resolve(),
    refreshConnections: () => Promise.resolve(), loadConnections: () => Promise.resolve(), loadAll: () => Promise.resolve(),
    loadTeamPeople: () => {}, loadTeamStats: () => {},
    fetch: () => new Promise(() => {}),
    localStorage: { getItem: () => null, setItem: () => {} },
  };
  const names = Object.keys(deps);
  const body = appEscape + '\n' +
    'let state; let myMountToken = 7; let loadGate = null; let viewMounted = true; let tbPendingConfirm = null; let tbPendingOpen = null;\n' +
    'const SHELL_HOST = Object.freeze({ mode: "view", el: null }); let hostCtx = SHELL_HOST;\n' +
    'const teamCache = { connections: null, enabled: null, names: null, people: {} };\n' +
    'let tb;\n' +
    LIFTED.map(([, b]) => b).join('\n\n') + '\n' +
    'state = freshState(); state.loading = false; state.enabled = true; tb = freshTeam();\n' +
    'return { teamMainHtml, teamDrawerContent, ensureCard, teamOneConfirm, teamAgeTick, teamDrawerAct, teamInviteInput, get state() { return state; }, set state(v) { state = v; }, get tb() { return tb; }, set tb(v) { tb = v; }, fresh: () => freshState(), freshTeam: () => freshTeam(), setPending: (v) => { tbPendingConfirm = v; } };';
  const box = new Function('__env', ...names, body)(env, ...names.map((n) => deps[n]));
  return { box, env };
}

const STATS = { 'early-computing': { name: 'Early Computing', pages: 312 }, 'night-sky': { name: 'Night Sky', pages: 48 }, 'shared-lab-notes': { name: 'Lab Notes', pages: 120 }, 'shared-star-club': { name: 'Star Club', pages: 260 } };
function view(o) {
  const { box, env } = sandbox();
  box.state = Object.assign(box.fresh(), { loading: false, enabled: true }, o.state || {});
  box.state.connections = o.connections || [];
  box.tb = Object.assign(box.freshTeam(), { stats: STATS, openId: o.open || null, people: o.people || {} });
  for (const [id, over] of Object.entries(o.cards || {})) Object.assign(box.ensureCard(id), over);
  env.pro = !!o.pro;
  for (const b of o.busy || []) env.busy.add(b);
  return { html: box.teamMainHtml(), box, env };
}
function both(label, o) {
  const s = view({ ...o, pro: false });
  const p = view({ ...o, pro: true });
  const faults = pageParityFaults({ simpleTabs: { team: s.html }, proTabs: { team: p.html } });
  ok(faults.length === 0, label + ': never-hide parity over the REAL render, both modes', faults.join('\n      '));
  ok(!IN_SYNC.test(words(s.html)) && !IN_SYNC.test(words(p.html)), label + ': never "In sync"');
  ok(!/class="sidebar|sb-conn-list/.test(s.html), label + ': no sidebar markup (B-11)');
  // v4.11.1 words: "on this computer", never "on this Mac"; no "·" before a
  // marker; no line that ends in "·".
  for (const [mode, h] of [['Simple', s.html], ['Pro', p.html]]) {
    const bad = [];
    if (/\bthis Mac\b/.test(words(h))) bad.push('"this Mac"');
    const before = h.match(/·\s*(?:<(?!\/)[^>]*>\s*)*<span class="kit-mk\b/g);
    if (before) bad.push('a "·" before a marker: ' + before[0].slice(0, 80));
    const end = h.match(/·\s*<\/(?:p|span|div|dd|td|li|h2|button)>/g);
    if (end) bad.push('a line ending in "·": ' + end[0]);
    if (bad.length) ok(false, label + ' (' + mode + '): the words rules', bad.join('; '));
  }
  return { simple: s.html, pro: p.html, sw: words(s.html), pw: words(p.html), box: s.box };
}
const PEOPLE_LAB = { 'c-lab': { members: MEMBERS, self: 'f-you', at: ago(0.1) } };

// ═════════════════════════════════════════════════════════════════════════
section('§4 the REAL page: every state, both modes; one primary by state');
{
  const L = both('the list (t1)', { connections: [LAB, STAR, BOOK], people: PEOPLE_LAB });
  eq(primaryCount(L.simple), 1, 'the list with pages waiting: exactly ONE primary');
  ok(/Send 23/.test(L.sw) && /Send 23 ≈ \$0\.020?–\$0\.11/.test(L.sw), 'the primary is "Send 23" with its price ON it (Simple)', L.sw.slice(0, 600));
  ok(/AI summaries only/.test(L.sw), 'the reason in its short form on the narrow cell (Simple)');
  ok(/You send/.test(L.sw) && /You get/.test(L.sw) && /From your domain/.test(L.sw) && !/→/.test(L.sw), 'the columns are the legend: "You send · You get" (V-6 a), no arrow heads');
  // V-6 (a) / B-12: ONE action per row, in both modes — a row that waits to
  // send offers only Send; "Not pulled yet" is a state, never a second button.
  for (const [mode, h] of [['Simple', L.simple], ['Pro', L.pro]]) {
    const rowsHtml = h.split('<tr class="tb-tr').slice(1);
    const counts = rowsHtml.map((r) => (r.split('</tr>')[0].match(/<button\b[^>]*data-sb-action=/g) || []).length);
    ok(rowsHtml.length >= 3 && counts.every((c) => c <= 1), mode + ': every list row has at most ONE action button', JSON.stringify(counts));
  }
  // v4.18.0 gate (e2e-setup-world dead chevron: "Team's brain: main: › not a press in 'Lab Notes …'"):
  // a › means the WHOLE row opens — the row's one open control (the name) is in the same row as
  // the ›, and its press covers the row (team.css), with the row's own controls above it.
  {
    const rows = L.simple.split('<tr class="tb-tr').slice(1).map((r) => r.split('</tr>')[0]).filter((r) => /data-tb-row=/.test(r));
    ok(rows.length >= 3 && rows.every((r) => /class="tb-open" data-tb-act="open"/.test(r) && /tb-td-chev/.test(r) && r.indexOf('tb-open') < r.indexOf('tb-td-chev')),
      'every list row with a › carries its one open control (the name) in the same row', rows.length);
    const tcss = readFileSync(join(ROOT, 'src/public/next/views/team/team.css'), 'utf8');
    ok(/\.tb-tr\[data-tb-row\] \{ position: relative; \}/.test(tcss) && /\.tb-tr\[data-tb-row\] \.tb-open::after \{ content: ""; position: absolute; inset: 0; \}/.test(tcss)
      && /\.tb-tr\[data-tb-row\] button:not\(\.tb-open\)[^{]*\{ position: relative; z-index: 1; \}/.test(tcss),
      'team.css: the name\'s press covers the whole row (so the › is inside a press); Send / Get updates / ⓘ sit above it');
  }
  const notPulled = both('the list, a row that waits to send and was never updated', { connections: [{ ...LAB, last_pull_at: null }] });
  ok(/No updates yet/.test(notPulled.sw) && (notPulled.simple.match(/data-sb-action=/g) || []).length === 1 && /data-sb-action="push-open"/.test(notPulled.simple),
    'a row that waits to send offers only Send; its "○ No updates yet" is a state');
  ok(/Updated 6 days ago/.test(L.sw) && /Get updates/.test(L.sw), 'Star Club: ○ Updated 6 days ago with Get updates');
  ok(/Start or join/.test(L.sw), 'Start or join is a header button');
  ok(/3 people/.test(L.sw), 'the people who sent, counted from the cached members');

  const quiet = both('the list, nothing waits', { connections: [STAR, BOOK] });
  eq(primaryCount(quiet.simple), 0, 'nothing needs you: NO primary on the list (B-24)');

  const conf = both('the list, Send’s confirm open', { connections: [LAB, STAR], cards: { 'c-lab': { pushConfirmOpen: true } } });
  eq(primaryCount(conf.simple), 1, 'a confirm open: still ONE primary (the confirm owns it)');
  ok(/Nothing has been sent yet/.test(conf.sw) && /spends API credits/.test(conf.sw), 'the confirm says the price and that nothing was sent (Simple)');

  const loading = view({ state: { loading: true } });
  ok(/aria-busy="true"/.test(loading.html) && /Reading your Shared Brains/.test(words(loading.html)), 'loading: a skeleton shaped like the list, with words for a screen reader');
  const off = both('Shared Brain off', { state: { enabled: false } });
  ok(/Join/.test(off.sw) && /Start a new one/.test(off.sw) && /turns it on/.test(off.sw), 'off: the two doors, and that joining turns it on');
  const empty = both('in none', { connections: [] });
  ok(/no Shared Brain yet/.test(empty.sw) && /Start a new one/.test(empty.sw), 'empty: the same two doors');
  const err = both('list error', { state: { listError: 'The server did not answer.' } });
  ok(/Could not load your Shared Brain connections/.test(err.sw) && /Try again/.test(err.sw), 'a list error is said, with Try again');

  const A = both('admin page (t3)', { connections: [LAB, STAR], open: 'c-lab', people: PEOPLE_LAB });
  eq(primaryCount(A.simple), 1, 'admin page with pages waiting: exactly ONE primary (Send)');
  ok(/23 pages from Early Computing are ready to send/.test(A.sw), 'the Send row says what waits, from where');
  ok(/The group gets an AI summary of each page, never your original files/.test(A.sw), 'the reason line rides the Send row (Simple, gate-3 #6 words)');
  ok(/Send 23 ≈ \$0\.020?–\$0\.11/.test(A.sw), 'the price is ON Send (Simple)');
  ok(/Send and receive/.test(A.sw) && /Get updates/.test(A.sw) && /Combine/.test(A.sw), '"Send and receive": Get updates and Combine');
  ok(/2 people sent since/.test(A.sw) && !/per difference/.test(A.sw), 'Combine: what waits, and no price on a button that costs nothing');
  for (const [mode, h] of [['Simple', A.simple], ['Pro', A.pro]]) {
    const synth = (h.match(/data-tb-rowkey="synth"[\s\S]*?<span class="tb-row-act">/) || [''])[0];
    ok(/data-state="waiting"/.test(synth) && /kit-mk-waiting/.test(synth) && !/data-state="off"/.test(synth),
      mode + ': "2 people sent since" is the neutral WAITING mark (● filled dot), never the hollow ○ ring (V-1 a)', synth.slice(0, 400));
  }
  ok(/Updated 1 day ago/.test(A.sw), '"Updated 1 day ago", never "In sync"');
  // v4.11.2 (gate F3, owner): "Pages sent" and "Share of pages sent", the same words in both modes.
  ok(/Who wrote it/.test(A.sw) && /River/.test(A.sw) && /48 pages sent · 40%/.test(A.sw) && /Pages sent · Share of pages sent/.test(A.sw), '"Who wrote it": people who sent, each with their pages sent and share of pages sent (Simple)');
  // v4.24.0 (what v4.23.0 lost, row 25): Pro has the people as a table, so that they can be compared; each row still opens its person.
  { const heads = [...A.pro.matchAll(/<th scope="col"[^>]*>(?:<span class="visually-hidden">)?([^<]+)/g)].map((m) => m[1].trim()); const rows = (A.pro.match(/data-tb-act="person"/g) || []).length;
    ok(['Pages sent', 'Share of pages sent', 'Sends', 'Last sent', 'First sent'].every((x) => heads.includes(x)) && rows > 1 && rows === (A.simple.match(/data-tb-act="person"/g) || []).length && !/tb-people-table/.test(A.simple), '★ Pro: people as a table with Sends and First sent; Default keeps the list', { heads, rows }); }
  ok(/As of/.test(A.sw), 'the cached people are dated ("As of …")');
  ok(/As of [^.]*Check again/.test(A.sw) && !/Read again|Refresh/.test(A.sw + A.pw), 'V-8 (a): the re-read beside "As of" is "Check again" (shared/verbs.js), never "Read again" or "Refresh", both modes');
  ok(/This connection/.test(A.sw) && !/Leave/.test(A.sw), 'This connection is a row; Leave is not on the page (it is in the drawer)');
  ok(/Ask Lab Notes/.test(A.sw), 'Ask ‹name› in the header (its copy is on this computer)');
  ok(/How Lab Notes moves/.test(A.simple), 'the flow picture (B-17) is drawn, named');
  ok(/kit-viz-flow/.test(A.simple), '…as the kit flow component');
  {
    // v4.23.0: one version. Sends and First sent are the person's drawer; the
    // connection's facts are the connection drawer's.
    const d = view({ connections: [LAB], open: 'c-lab', people: PEOPLE_LAB });
    const pid = TM.peopleRows(PEOPLE_LAB['c-lab'].members, PEOPLE_LAB['c-lab'].self)[1].id;
    const person = d.box.teamDrawerContent({ kind: 'person', connId: 'c-lab', personId: pid });
    const conn = d.box.teamDrawerContent({ kind: 'connection', connId: 'c-lab' });
    ok(person && /Sends/.test(words(person.bodyHtml)) && /First sent/.test(words(person.bodyHtml)) && /data-explainer="team\.sends"/.test(person.bodyHtml) && !/Times sent/.test(words(person.bodyHtml)), 'the person drawer: "Sends" with its ⓘ (never "Times sent"), first sent', person && words(person.bodyHtml));
    ok(conn && /Repository/.test(words(conn.bodyHtml)) && /Pages that failed to send/.test(words(conn.bodyHtml)) && /Admin code/.test(words(conn.bodyHtml)), 'the connection drawer: repository, failed pages, admin code', conn && words(conn.bodyHtml));
  }
  ok(/Pages sent/.test(A.sw) && /Share of pages sent/.test(A.sw) && /data-explainer="team\.pages-sent"/.test(A.simple)
    && !/>Pages<\/th>|>Share<\/th>/.test(A.simple), 'F3: "Pages sent" and "Share of pages sent" with their ⓘ (never bare Pages / Share)');

  const M = both('member page, all sent (t2)', { connections: [STAR], open: 'c-star', people: { 'c-star': { members: [], self: 'f-you2', at: ago(1) } } });
  eq(primaryCount(M.simple), 0, 'a member with nothing to send: NO primary (Get updates is secondary)');
  ok(/All sent/.test(M.sw) && /Updated 6 days ago/.test(M.sw), '✓ All sent · ○ Updated 6 days ago');
  ok(!/Combine/.test(M.sw), 'a member has no Combine row');

  const R = both('read-only page', { connections: [BOOK], open: 'c-book' });
  ok(!/Send your pages/.test(R.sw) && /Get updates/.test(R.sw), 'a read-only member: no Send row; Get updates');

  const SK = both('skipped pages + a rejected token', {
    connections: [{ ...LAB, permanent_skip: ['concepts/a.md', 'concepts/b.md'] }], open: 'c-lab', people: PEOPLE_LAB,
    cards: { 'c-lab': { tokenCheck: { kind: 'rejected', message: 'GitHub said the token is not valid.' } } },
  });
  ok(/2 pages failed to send/.test(SK.sw) && /Retry on next send/.test(SK.sw), 'skipped pages: a warning row with its one button (Simple)');
  ok(/GitHub rejected the stored GitHub token/.test(SK.sw), 'a rejected token is said on the page (Simple)');

  const C2 = both('Send confirm + Combine confirm requested together', { connections: [LAB], open: 'c-lab', people: PEOPLE_LAB, cards: { 'c-lab': { synthesizeConfirmOpen: true } } });
  eq(primaryCount(C2.simple), 1, 'Combine’s confirm open: ONE primary (the confirm’s); Send steps down');
  ok(/Combine the new sends now\?/.test(C2.sw) && /Nothing has been written yet/.test(C2.sw), 'the Combine confirm says what it does and that nothing is written yet');
  const sb = sandbox().box;
  Object.assign(sb.ensureCard('c-a'), { synthesizeConfirmOpen: true });
  Object.assign(sb.ensureCard('c-b'), { pushConfirmOpen: true });
  sb.teamOneConfirm('push-open');
  ok(!sb.ensureCard('c-a').synthesizeConfirmOpen && !sb.ensureCard('c-b').pushConfirmOpen, 'opening a confirm closes every other simple confirm (one at a time)');

  const out = both('an outcome', { connections: [LAB], open: 'c-lab', people: PEOPLE_LAB, cards: { 'c-lab': { message: 'Combined: 38 pages written.', lastAction: 'synthesize', error: false } } });
  ok(/Combined\./.test(out.sw) && !/Synthesis/.test(out.sw), 'an outcome says "Combined", never "Synthesis" (B-16)');
  // Fix round A (gate #12, t6): a pull's outcome is said in BOTH modes, in plain words.
  const pullOut = both('a pull outcome', { connections: [LAB], open: 'c-lab', people: PEOPLE_LAB, cards: { 'c-lab': { message: 'Updates received: 23 new, 1 updated, 0 unchanged. Local domain: shared-lab-notes', lastAction: 'pull', error: false } } });
  for (const [mode, t] of [['Simple', pullOut.sw], ['Pro', pullOut.pw]]) {
    ok(/Got the group’s updates\./.test(t) && /Got 23 new pages, 1 updated, 0 unchanged\./.test(t) && !/Pull complete|Local domain/.test(t) && !/Got[^.]*shared-lab-notes/.test(t),
      mode + ': the pull outcome says "Got 23 new pages, 1 updated, 0 unchanged." — no log words, no slug', (t.match(/.{60}(Pull complete|Local domain|shared-lab-notes).{60}/g) || []).join(' | ') || t.slice(0, 200));
  }
  eq(TM.pullOutcomeWords('Updates received: 1 new, 0 updated. Local domain: x'), 'Got 1 new page, 0 updated.', 'one new page is singular');
  eq(TM.pullOutcomeWords('Something else.'), 'Something else.', 'any other message passes through');

  const pend = view({ connections: [LAB], open: 'c-lab', people: PEOPLE_LAB });
  pend.box.setPending('c-lab');
  const h2 = pend.box.teamMainHtml();
  ok(/Nothing has been sent yet/.test(words(h2)), "Home's Send opens this page WITH Send's priced confirm open (never skipped)");

  const GH = both('admin GitHub page', { connections: [{ ...LAB, storage_type: 'github' }], open: 'c-lab', people: PEOPLE_LAB });
  ok(/Invite/.test(GH.sw), 'an admin of a GitHub Shared Brain has Invite in the header');
  const LOCAL = both('admin local page', { connections: [{ ...LAB, storage_type: 'local', local_storage_path: '/x' }], open: 'c-lab', people: PEOPLE_LAB });
  ok(!/\bInvite\b/.test(LOCAL.sw), 'a local-folder brain has no Invite (an invite names a GitHub repository)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4b fix round A — a stale reading never says "Nothing new" (M1); one people count (gate #10); the confirm keeps its price (m22)');
{
  // M1: the model.
  const fresh = TM.combineState({ ...LAB, last_synthesis_at: ago(2) }, MEMBERS, 'f-you', { at: ago(0.05), now: NOW });
  ok(fresh.text === 'Nothing new to combine' && fresh.canRun === false, 'a CURRENT reading with nobody since: "Nothing new to combine", no button');
  const old = TM.combineState({ ...LAB, last_synthesis_at: ago(2) }, MEMBERS, 'f-you', { at: ago(1), now: NOW });
  ok(old.kind === 'unknown' && old.canRun === true && old.text === 'None seen' && old.asOf === '1 hr ago' && old.asOfAt && !/Nothing new/.test(old.text),
    'a reading older than ' + TM.PEOPLE_FRESH_MS / 60000 + ' min: neutral "None seen · as of ‹age›", and Combine KEEPS its button', JSON.stringify(old));
  const beforeMine = TM.combineState({ ...LAB, last_synthesis_at: ago(30), last_contribution_at: ago(0.02) }, MEMBERS.map((m) => ({ ...m, last_contributed_at: ago(40) })), 'f-you', { at: ago(0.05), now: NOW });
  ok(beforeMine.canRun === true && beforeMine.kind === 'unknown', 'a reading taken before this computer’s own last send is not current either', JSON.stringify(beforeMine));
  const some = TM.combineState(LAB, MEMBERS, 'f-you', { at: ago(5), now: NOW });
  ok(some.text === '2 people sent since' && some.canRun, 'what a reading DID see is still said (2 people sent since), with the button');
  // M1: the REAL page, stale reading → the Combine button is drawn, dated.
  const stalePeople = { 'c-lab': { members: MEMBERS.map((m) => ({ ...m, last_contributed_at: ago(5 * DAY) })), self: 'f-you', at: ago(2) } };
  const S = both('admin page, an old reading', { connections: [LAB], open: 'c-lab', people: stalePeople });
  ok(/data-sb-action="synthesize-open"/.test(S.simple) && /None seen · as of/.test(S.sw) && !/Nothing new to combine/.test(S.sw),
    'the page: a stale reading keeps Combine and says "None seen · as of ‹age›", never "Nothing new"', S.sw.slice(0, 400));
  const F = both('admin page, a current reading, nobody since', { connections: [LAB], open: 'c-lab', people: { 'c-lab': { ...stalePeople['c-lab'], at: ago(0.02) } } });
  ok(!/data-sb-action="synthesize-open"/.test(F.simple) && /Nothing new to combine/.test(F.sw), 'control: a current reading with nobody since draws "Nothing new to combine" and no button');
  // Gate #10: one figure for the list and the page.
  eq(TM.peopleCount(LAB, { members: [], at: ago(48) }), null, 'a reading of nobody, from before this computer sent: no figure (never "nobody has sent yet")');
  eq(TM.peopleCount({ ...LAB, last_contribution_at: null }, { members: [], at: ago(1) }), 0, 'never sent, nobody read: 0 (said "nobody has sent yet")');
  eq(TM.peopleCount(LAB, { members: [], at: ago(1) }), null, 'a reading of nobody AFTER this computer sent is impossible, so it says nothing either');
  eq(TM.peopleCount(LAB, { members: MEMBERS, at: ago(1) }), 3, 'three people: 3');
  const empty = { 'c-lab': { members: [], self: 'f-you', at: ago(48) } };
  const L = both('list, empty old reading', { connections: [LAB], people: empty });
  const P = both('page, empty old reading', { connections: [LAB], open: 'c-lab', people: empty });
  ok(!/nobody has sent/.test(L.sw) && !/nobody has sent/.test(P.sw), 'the list and the page agree: neither says "nobody has sent yet" after this computer sent');
  // Audit survivor m22: the Combine confirm keeps its cost sentence.
  const C = both('Combine confirm open', { connections: [LAB], open: 'c-lab', people: PEOPLE_LAB, cards: { 'c-lab': { synthesizeConfirmOpen: true } } });
  const confirmSrc = C.simple.slice(C.simple.indexOf('Combine the new sends now?'));
  const cost = SBM.synthCostWords();
  ok(cost && words(confirmSrc).includes(words(cost)) && !/\$|per difference/.test(words(confirmSrc).slice(0, 400)), 'the Combine confirm SAYS what it costs (' + words(cost) + ')', words(confirmSrc).slice(0, 300));
}

// ═════════════════════════════════════════════════════════════════════════
section('§4c fix round A (audit M5) — model-read and user-read text names Team’s brain and Send, never the retired places');
{
  const { readdirSync } = await import('node:fs');
  // Comments are history notes; only what a model or a user READS is scanned.
  const code = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/gm, '$1');
  const STALE = /Shared Brain view|Push contributions|Run synthesis|Pull updates|Domains › its shared/;
  const STALE_DOC = /Shared Brain view|Shared Brain tab|Push contributions|push contributions|Run synthesis|Pull updates|pull updates|Domains › its shared/;
  const files = [
    ...readdirSync(join(ROOT, 'skills/my-curator')).filter((f) => f.endsWith('.md')).map((f) => 'skills/my-curator/' + f),
    ...readdirSync(join(ROOT, 'src/brain')).filter((f) => f.endsWith('.js')).map((f) => 'src/brain/' + f),
    ...readdirSync(join(ROOT, 'src/routes')).filter((f) => f.endsWith('.js')).map((f) => 'src/routes/' + f),
    ...readdirSync(join(ROOT, 'mcp/tools')).filter((f) => f.endsWith('.js')).map((f) => 'mcp/tools/' + f),
    'mcp/util.js', 'src/public/next/shared/user-errors.js',
    // Merge leftover b (2026-12-03): the view's older renderers (the section's Combine row, the
    // card's actions and confirms) said Push contributions / Run synthesis / Pull updates.
    'src/public/next/views/shared.js',
    'src/public/next/views/shared-brain/model.js', 'src/public/next/views/shared-brain/page.js',
  ];
  const hits = [];
  for (const f of files) {
    const raw = readFileSync(join(ROOT, f), 'utf8');
    const t = f.endsWith('.md') ? raw : code(raw);
    t.split('\n').forEach((line, i) => { if (STALE.test(line)) hits.push(f + ':' + (i + 1) + ' ' + line.trim().slice(0, 90)); });
  }
  ok(files.length > 30 && hits.length === 0, 'no skill page, server message, MCP tool or error sentence sends anyone to a retired place (' + files.length + ' files)', hits.join('\n      '));
  // CONTROL: the scan sees a planted stale phrase in a string, and ignores one in a comment.
  ok(STALE.test(code("x = 'then run Push contributions';")) && !STALE.test(code('// Push contributions moved')), 'CONTROL — the scan catches a string and skips a comment');
  // Reaudit N2: the scan reaches the user docs, llm-docs and the README. A
  // HISTORY note (a line saying what a thing was called, when it changed, or
  // that it is retired) and an image's alt text are allowed; the historical
  // records themselves (docs/dev/, CHANGELOG-ARCHIVE, the roadmaps, the design
  // archive) are not scanned.
  const DOC_SKIP = /^(docs\/dev\/|docs\/architecture\.md|docs\/roadmap|docs\/design-system-source\.md|docs\/spec\/|docs\/images\/)/;
  // A rename note only — "(was Push)", "it was *Run synthesis*", "what was Pull is",
  // "retired", "until December 2026" — never any line that merely contains "was".
  const HISTORY = /\((it )?was\b|\bit was \*?[A-Z]|\bwhat was\b|\bwas (Push|Pull|Run synthesis|Members)\b|\bretired\b|\brenamed\b|\buntil (December|v\d)|^\s*!\[/;
  const walkMd = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkMd(dir + '/' + e.name) : e.name.endsWith('.md') ? [dir + '/' + e.name] : []));
  const docFiles = ['README.md', ...walkMd('docs'), ...walkMd('llm-docs')].filter((f) => !DOC_SKIP.test(f));
  const docHits = [];
  for (const f of docFiles) {
    readFileSync(join(ROOT, f), 'utf8').split('\n').forEach((line, i) => {
      if (STALE_DOC.test(line) && !HISTORY.test(line)) docHits.push(f + ':' + (i + 1) + ' ' + line.trim().slice(0, 90));
    });
  }
  ok(docFiles.length > 20 && docHits.length === 0, 'no user doc, llm-doc or README line sends anyone to a retired place, history notes aside (' + docFiles.length + ' files)', docHits.join('\n      '));
  ok(STALE_DOC.test('then click Send contributions in the Shared Brain view') && !HISTORY.test('then click Send contributions in the Shared Brain view')
    && HISTORY.test('**Send** (was Send contributions)')
    && !HISTORY.test('the token expired or was deleted; use Replace token on the Shared Brain tab'), 'CONTROL — the docs scan catches a current instruction and lets a history note through');
  // The mirror CLAUDE.md written into every new mirror domain names the new place.
  const sbSrc = readFileSync(join(ROOT, 'src/brain/sharedbrain.js'), 'utf8');
  ok(/Get updates\*\* on this Shared Brain\\'s page in the app\\'s Team\\'s brain/.test(sbSrc) && /\*\*Send\*\* on this Shared Brain\\'s page in Team\\'s brain/.test(sbSrc),
    'the read-only copy’s CLAUDE.md template says Get updates and Send, in Team’s brain');
  const mcpGuide = readFileSync(join(ROOT, 'docs/mcp-user-guide.md'), 'utf8');
  const util = readFileSync(join(ROOT, 'mcp/util.js'), 'utf8');
  ok(/then press "Send" on that Shared Brain's page, from the Team’s brain view\./.test(util) && mcpGuide.includes('then press "Send" on that Shared Brain\'s page, from the Team’s brain view.'),
    'docs/mcp-user-guide.md quotes mcp/util.js’s refusal as it is');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4d v4.19.0 — the projects that use a Shared Brain, and the Team projects to join');
{
  const FOUND = [{ key: 'u100-7f3c9a21', name: 'ticket-search', owner: 'Ana Kos', joined: false }, { key: 'u100-00000001', name: 'docs-site', owner: 'Ana Kos', joined: true }];
  const withP = (projects, o = {}) => { const v = view({ connections: [LAB], open: 'c-lab', people: PEOPLE_LAB, ...o }); v.box.tb.projects = { 'c-lab': projects }; return v.box.teamMainHtml(); };
  const none = withP(undefined);
  ok(none === withP({ found: [], readers: [] }) && !/Projects<\/h2>/.test(none), '★ no Team project and no reader: the page is byte for byte the page it was');
  const h = withP({ found: FOUND, readers: ['notes'] });
  const t = words(h);
  ok(t.includes('Used by your projects notes and docs-site') && t.includes('Ana Kos works on the project “ticket-search” with this team Join…'), 'one row says which projects use it; one per Team project to join', t.slice(-400));
  const doors = [...h.matchAll(/data-setup-door="([^"]*)"/g)].map((m) => JSON.parse(m[1].replace(/&quot;/g, '"')));
  ok(doors.length === 1 && doors[0].flow === 'team-join' && doors[0].section === 'team' && doors[0].args.key === 'u100-7f3c9a21' && doors[0].args.connection === 'c-lab', 'ONE Join, a door into Setup with the project’s key and this connection', doors);
  ok(h.startsWith(none.slice(0, none.indexOf('tb-conn-card'))) , 'it stands below everything that was there: nothing above it moves when it arrives');
  eq(primaryCount(h), 1, 'and Join is never a primary');
  ok(withP({ found: FOUND, readers: [] }, { pro: true }).includes('Join…'), 'Pro and Simple alike');
  const evil = withP({ found: [{ key: 'u1-00000001', name: '<img src=x>', owner: '<img src=y>', joined: false }], readers: [] });
  ok(!/<img/.test(evil), 'a project’s and a person’s name are text');
  ok(TM.projectRows('c', { found: [{ key: 'k', name: 'a · b', owner: null, joined: false }] })[0].title === 'Someone works on the project “a · b” with this team', 'a name with the separator in it stays whole');

  // WHEN it asks: the real teamAskProjects over recorded requests.
  const calls = []; let answer = { ok: true, projects: FOUND };
  const st = { loading: false, connections: [LAB, STAR] };
  const mk = new Function('state', 'findConnection', 'mirrorDomainFor', 'isCurrentMount', 'render', 'fetch', 'teamCache', 'let viewMounted = true; let tb = { openId: null, projects: {} };\n' + extract(SRC, 'teamAskProjects') + '\nreturn { ask: () => teamAskProjects(7), get tb() { return tb; } };');
  let box = null;
  box = mk(st, (id) => st.connections.find((c) => c.id === id), (c) => 'shared-' + c.shared_brain_slug, () => true, () => { box && box.ask(); },
    (url, o) => { calls.push((o && o.method ? o.method + ' ' : '') + url); return Promise.resolve({ ok: !!answer || !/find/.test(url), json: async () => (/find/.test(url) ? answer : { projects: [{ domain: 'd', project: 'notes', knowledgeDomains: ['d', 'shared-lab-notes'] }, { domain: 'd', project: 'own' }, { domain: 'd', project: 'else', knowledgeDomains: ['d'] }] }) }); }, { projects: {} });
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0)); };
  const finds = () => calls.filter((c) => c === 'POST /api/team/find').length;
  box.ask(); await settle();
  eq(calls.length, 0, 'the list asks nothing');
  box.tb.openId = 'c-lab'; box.ask(); box.ask(); await settle(); box.ask(); await settle();
  ok(finds() === 1 && box.tb.projects['c-lab'].found.length === 2 && box.tb.projects['c-lab'].readers.join() === 'notes', '★ opening the page asks GitHub once, however often it repaints; who reads it comes from one local request', calls);
  eq(calls.join(' | '), 'POST /api/team/find | /api/memory', 'two requests in all, whatever the number of projects');
  box.tb.projectsAsked = null; answer = null; box.ask(); await settle();
  ok(finds() === 2 && box.tb.projects['c-lab'].found.length === 2, 'a failed ask keeps the last answer');
  ok(box.tb.projects['c-lab'].findFailed === true && withP(box.tb.projects['c-lab']).includes('The Curator could not look for Team projects just now.'), '★ second review 11: a failed search says so in Projects (it never looks like "no Team projects"), and keeps the last answer');
  ok(withP({ found: [], readers: [], findFailed: true }).includes('could not look for Team projects') && !withP({ found: [], readers: [] }).includes('could not look'), '…and a search that answered "none" does not');
  const wire = extract(SRC, 'wireTeam');
  ok(/was === 'pull' && tb\.projectsAsked === id\) tb\.projectsAsked = null/.test(wire) && wire.indexOf('tb.projectsAsked = null') < wire.indexOf('teamAskProjects(token)') && !/setInterval|setTimeout/.test(extract(SRC, 'teamAskProjects')), 'after Get updates it asks again; there is no timer in it');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 the drawers');
{
  const inv = TP.inviteDrawer({ name: 'Lab Notes', collaboratorsUrl: 'https://github.com/lab/lab-notes/settings/access', repoPath: 'lab/lab-notes', code: 'cur_inv_abc', loading: false });
  const iw = words(inv.drawer.headHtml + inv.bodyHtml + inv.drawer.footHtml);
  ok(/Invite someone to Lab Notes/.test(iw) && /Add them on GitHub/.test(iw) && /Send them the code/.test(iw) && /They join/.test(iw), 'Invite: a three-step rail');
  ok(/Copy the invite code/.test(iw) && /Open GitHub/.test(iw), 'Invite: Open GitHub and Copy the invite code');
  ok(/not a password, not your admin code/.test(iw), 'Invite: says it is not a password and not the admin code');
  ok(!/cur_inv_abc|sbat_/.test(inv.bodyHtml), 'Invite: the code is never drawn as a field (copy only), no admin code');
  ok(/Copied ✓/.test(words(TP.inviteDrawer({ name: 'x', code: 'c', copied: true }).bodyHtml)), 'Invite: Copied ✓ after the copy');

  const cd = TP.connectionDrawer({ name: 'Lab Notes', github: true, facts: TM.connectionFacts(LAB), admin: true, leavesLine: 'An AI summary of each page.' });
  const cw = words(cd.drawer.headHtml + cd.bodyHtml + cd.drawer.footHtml);
  ok(/Leave Lab Notes…/.test(cw), 'This connection: Leave ‹name›… is in the drawer (F11)');
  ok(!/Check now|Replace GitHub token/.test(cw) && /Rotate…/.test(cw), 'This connection: no token field and no check to press (the page checks when it opens); Rotate… (admin)');
  const lf = TM.connectionFacts(LAB);
  ok(cd.bodyHtml.includes('href="' + lf.repoUrl + '"') && cw.includes(lf.repoName + ' · ' + lf.branch) && cw.includes('Your copy ' + lf.copy), 'This connection: the repository as a link, its branch, your copy by name (v4.23.0: the page has no facts grid)');
  const folder = words(TP.connectionDrawer({ name: 'x', facts: { repo: 'a folder', copy: 'x', failed: 0 } }).bodyHtml);
  ok(/Where it lives a folder on this computer/.test(folder) && !/Repository/.test(folder), 'This connection: a Shared Brain kept in a folder says so, never "Repository"');
  const ask = TP.connectionDrawer({ name: 'Lab Notes', github: true, facts: TM.connectionFacts(LAB), leaveAsk: true, leaveWords: 'Your knowledge files stay.', leaveExtra: 'You are this Shared Brain’s admin.' });
  const aw = words(ask.bodyHtml + ask.drawer.footHtml);
  ok(/Leave Lab Notes\?/.test(aw) && /Your knowledge files stay/.test(aw) && /admin/.test(aw), 'Leave asks first and says what it removes');

  const rows = TM.peopleRows(MEMBERS, 'f-you');
  const pd = TP.personDrawer({ person: rows[1], canRemove: true });
  ok(/Remove River…/.test(words(pd.drawer.footHtml)), 'a person: Remove ‹name›… for an admin');
  ok(!/Remove/.test(words(TP.personDrawer({ person: rows[0], canRemove: true }).drawer.footHtml)), 'never Remove yourself');
  ok(!/Remove/.test(words(TP.personDrawer({ person: rows[1], canRemove: false }).drawer.footHtml)), 'a member cannot Remove');

  const sj = TP.startJoinDrawer({ chosen: 'join' });
  const sw = words(sj.bodyHtml + sj.drawer.footHtml);
  ok(/Join/.test(sw) && /Start a new one/.test(sw) && /The invite code/.test(sw) && /Continue to join/.test(sw), 'Start or join: two doors, the join steps, the invite code, Continue');
  ok(/the app does not create it/.test(words(TP.startJoinDrawer({ chosen: 'start' }).bodyHtml)), 'Start: the repository is made on GitHub first');
  // R5 (v4.11.2 fix round, picture t5): the title carries its ⓘ, one plain sentence.
  {
    const mk = DR.drawerMarkup(TP.startJoinDrawer({ chosen: 'join' }));
    const row = (/<div class="kit-drawer-title-row">([\s\S]*?)<\/div>/.exec(mk) || [])[1] || '';
    ok(/Start or join a Shared Brain/.test(row) && /data-explainer="team\.start-join"/.test(row), 'R5: "Start or join a Shared Brain" has its ⓘ beside the title (team.start-join)', row.slice(0, 300));
  }
  // v4.11.2 (E7): the drawer carries Team's brain, so the wizard rail's ring is drawn in its colour.
  ok(/<div class="kit-drawer" data-kit-drawer data-brain="team">[\s\S]*data-rail-kind="wizard"/.test(DR.drawerMarkup(sj)), 'E7: the Start or join drawer carries data-brain="team" around its wizard rail');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5b0 R2 (v4.11.2 fix round) — "your first send" only when the members reading has no entry for you');
{
  const NOWr = Date.parse('2026-12-03T12:00:00.000Z');
  const base = { ...LAB, id: 'c-r2', fellow_id: 'f-you', pending_pages: 7, last_push_at: null, last_contribution_at: null };
  const reading = (mine) => ({ members: [{ fellow_id: 'f-ana', last_contributed_at: '2026-11-20T00:00:00.000Z' }, ...(mine ? [{ fellow_id: 'f-you', pages: 7, last_contributed_at: mine }] : [])], self: 'f-you' });
  const line = (conn, people) => TM.sendRowWords(conn, { now: NOWr, people }).line.split(' · ')[0];
  ok(line(base, reading(null)) === 'your first send', 'R2: no entry for you in the reading → "your first send"', line(base, reading(null)));
  // B-2 (v4.12.0): RETIRED BY NAME — "R2: you sent before from ANOTHER
  // computer … → new or changed since ‹that send›": the count is taken from
  // THIS computer's watermark, so a date from another computer's send named a
  // moment the count was not measured from. Now: no date, and never "your first send".
  ok(line(base, reading('2026-12-01T12:00:00.000Z')) === 'new or changed pages',
    'B-2: you sent before from ANOTHER computer (your entry, no push here) → "new or changed pages" (no date the count was not taken from), never "your first send"', line(base, reading('2026-12-01T12:00:00.000Z')));
  {
    const hereOld = { ...base, last_push_at: '2026-11-01T00:00:00.000Z' };
    ok(line(hereOld, reading('2026-12-01T12:00:00.000Z')) === line(hereOld, null) && /since 4 weeks ago|since 1 month ago|since /.test(line(hereOld, null)),
      'B-2: with a push here, the date is THIS computer’s watermark even when your entry from another computer is later', [line(hereOld, reading('2026-12-01T12:00:00.000Z')), line(hereOld, null)]);
  }
  const here = { ...base, last_push_at: '2026-12-02T12:00:00.000Z' };
  ok(line(here, reading('2026-11-01T00:00:00.000Z')) === line(here, null) && /^new or changed since /.test(line(here, null)),
    'R2: the later of this computer\'s push and your entry dates it', [line(here, reading('2026-11-01T00:00:00.000Z')), line(here, null)]);
  ok(line(base, null) === 'new or changed pages', 'R2: no reading yet and no send from here → "new or changed pages" (no claim it cannot back)', line(base, null));
  // The page: "Who wrote it" says You · 7 pages sent, so the Send row may not say "your first send".
  const R2P = both('r2 sent before', { connections: [{ ...base, estimate: { ...EST, push: { pages: 7, usdLow: 0.004, usdHigh: 0.022 } } }], open: 'c-r2',
    people: { 'c-r2': { ...reading(new Date(NOWr - 2 * 86400000).toISOString()), at: ago(0.01) } } });
  ok(!/your first send/.test(R2P.sw) && /new or changed pages/.test(R2P.sw), 'R2/B-2: the page with your entry in Who wrote it never says "your first send" (Simple), and names no date from another computer', (R2P.sw.match(/.{0,40}(first send|changed since).{0,40}/) || [''])[0]);
}

section('§5b v4.11.1 t3 — the first send: no stepper; "N to send" twice; Combine ⓘ; "Not run yet"; "Nothing to get yet"');
{
  const FIELD = { ...LAB, id: 'c-field', label: 'Field Notes', github_repo_owner: 'field', github_repo_name: 'cedar-notes', shared_brain_slug: 'cedar-notes',
    local_domains: ['night-sky'], pending_pages: 6, last_push_at: null, last_pull_at: null, last_synthesis_at: null, last_contribution_at: null, pushed_count: 0,
    estimate: { ...EST, push: { pages: 6, usdLow: 0.004, usdHigh: 0.022 } } };
  const T3 = both('t3 first send', { connections: [FIELD], open: 'c-field', people: { 'c-field': { members: [], self: 'f-you', at: ago(0.01) } } });
  for (const [mode, h, w] of [['Simple', T3.simple, T3.sw], ['Pro', T3.pro, T3.pw]]) {
    ok(!/Before your first send/.test(w) && !/kit-viz-steps|kit-steps/.test(h), mode + ': no "Before your first send" stepper (the Send row is the next step)');
    const counted = (w.match(/\b6 to send\b/g) || []).length;
    ok(counted === 1 && /6 pages from Night Sky are ready to send/.test(w), mode + ': "6 to send" once (the header) + the Send row; never a third time', counted + ' × "6 to send"');
    const pill = (h.match(/<g class="kit-flow-pill[^"]*kit-viz-need[^>]*>[\s\S]*?<\/g>/) || [''])[0];
    ok(/>to send</.test(pill) && !/\d/.test(words(pill)), mode + ': the flow edge says "to send" with no number', words(pill));
    ok(/your first send · The group gets an AI summary of each page, never your original files/.test(w), mode + ': the band line: your first send · the one sentence (the reading has no entry for you)');
    ok(/Send 6 ≈ \$0\.004/.test(w), mode + ': Send 6 carries its price');
    ok(/Combine what people sent/.test(w) && /data-explainer="team\.combine"/.test(h), mode + ': Combine is "Combine what people sent" with an ⓘ');
    ok(/Not run yet/.test(w) && !/Nothing new to combine/.test(w), mode + ': a never-run Combine reads "Not run yet"');
    // v4.17.0 (P2, SIMPLIFY #22): "nobody has sent" is said ONCE on the screen (the facts line), never again by a row.
    ok((w.match(/nobody has sent/gi) || []).length <= 1, mode + ': "nobody has sent" said at most once on the screen', (w.match(/.{40}nobody has sent.{20}/gi) || []).join(' | '));
    const combineRow = (h.match(/data-tb-rowkey="synth"[\s\S]*?tb-row-line[\s\S]*?<\/div>/) || [''])[0];
    ok(/data-state="off"/.test(combineRow) && !/data-state="ready"/.test(combineRow) && !/synthesize-open/.test(combineRow), mode + ': …as ○ (never ✓) with no Combine button', combineRow.slice(0, 300));
    const pullRow = (h.match(/data-tb-rowkey="pull"[\s\S]*?<\/div>/) || [''])[0];
    ok(/Nothing to get yet/.test(words(pullRow)) && /data-state="off"/.test(pullRow) && !/data-sb-action="pull"/.test(pullRow), mode + ': an empty shared wiki reads "○ Nothing to get yet", no button', words(pullRow));
    ok(/>Field Notes</.test(h) && /shared wiki · empty so far/.test(h) && />get updates</.test(h), mode + ': the flow: the name, "shared wiki · empty so far", the edge "get updates"');
  }
  eq(primaryCount(T3.simple), 1, 't3: ONE primary (Send 6)');
  ok(typeof TM.firstSteps === 'undefined', 'firstSteps is retired (nothing draws a first-send stepper)');
  // Mutation #7 guard, at the model: a never-run Combine with nobody is never ✓.
  const never = TM.combineState({ ...FIELD }, [], 'f-you', { at: ago(0.01) });
  ok(never.kind === 'off' && never.canRun === false && never.text === 'Not run yet', 'model: never run + nobody → ○ "Not run yet" (the facts line says nobody has sent)', JSON.stringify(never));
  const ready = TM.combineState({ ...LAB, last_synthesis_at: ago(2) }, MEMBERS, 'f-you', { at: ago(0.05) });
  ok(ready.kind === 'ready' && ready.asOf && ready.asOfAt, '"Nothing new to combine" always carries its "as of ‹age›"', JSON.stringify(ready));
  // TM.getState: empty only when nobody has sent and nothing was combined.
  eq(TM.getState(FIELD, { members: [], at: ago(0.01) }).text, 'Nothing to get yet', 'getState: nobody sent, never combined → Nothing to get yet');
  eq(TM.getState(FIELD, null).empty, false, 'getState: the people not read → the pull state (never "nothing")');
  eq(TM.getState({ ...FIELD, last_synthesis_at: ago(3) }, { members: [], at: ago(0.01) }).empty, false, 'getState: a Combine ran → the pull state');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5c v4.11.1 t6 (V-3 a) — ONE connection block; the token checked in the same read; shares add to 100; "You"');
{
  const T = (token, extra) => both('t6 ' + (token ? token.verdict : 'no reading'), { connections: [LAB], open: 'c-lab',
    people: { 'c-lab': { members: MEMBERS, self: 'f-you', at: ago(0.03), token }, ...(extra || {}) } });
  const W = T({ verdict: 'works', checked_at: ago(0.01) });
  for (const [mode, h, w] of [['Simple', W.simple, W.sw], ['Pro', W.pro, W.pw]]) {
    eq((w.match(/This connection/g) || []).length, 1, mode + ': "This connection" is said ONCE (one block, never a heading and a row)');
    ok(/GitHub token works · checked just now/.test(w), mode + ': the token was checked in the members read: "✓ GitHub token works · checked just now"', w.slice(w.indexOf('This connection') - 10, w.indexOf('This connection') + 160));
    ok(/data-age-at="[^"]+" data-age-text>just now</.test(h), mode + ': …its age ticks (shared/age-ticker.js)');
    ok(!/not checked/i.test(w), mode + ': never "not checked"');
  }
  {
    const v = view({ connections: [LAB], open: 'c-lab', people: PEOPLE_LAB });
    const drawer = v.box.teamDrawerContent({ kind: 'connection', connId: 'c-lab' }).bodyHtml;
    const dw = words(drawer);
    ok(/Repository lab\/lab-notes · main/.test(dw), 'the connection drawer: Repository by owner/name with its branch', dw);
    ok(/Your copy Lab Notes · read-only, on this computer/.test(dw) && !/shared-lab-notes/.test(dw), 'Your copy by NAME, never the slug', dw);
    v.box.tb.stats = null;
    const h = words(v.box.teamDrawerContent({ kind: 'connection', connId: 'c-lab' }).bodyHtml);
    ok(/Your copy Lab Notes · read-only, on this computer/.test(h) && !/shared-lab-notes/.test(h), 'domains not read yet: Your copy by the brain’s name, never the slug', h);
    ok(!/tb-facts-inrow/.test(W.pro), 'the facts are not repeated on the page');
  }
  const off = T({ verdict: 'unreachable', checked_at: ago(0.01) });
  ok(/Can’t check now/.test(off.sw) && /Can’t check now/.test(off.pw) && !/GitHub token works/.test(off.sw), 'offline: "○ Can’t check now" (both modes)');
  const rej = T({ verdict: 'rejected', checked_at: ago(0.01) });
  ok(/GitHub token rejected/.test(rej.sw) && /GitHub token rejected/.test(rej.pw), 'a rejected token: "✕ GitHub token rejected" (both modes)');
  const inc = T({ verdict: 'inconclusive', checked_at: ago(0.01) });
  ok(/Can’t tell yet/.test(inc.sw) && !/GitHub token works/.test(inc.sw), 'no record to read: "Can’t tell yet", never ✓ (honest)');
  const reading = both('t6 reading', { connections: [LAB], open: 'c-lab' });
  ok(/Checking…/.test(reading.sw), 'while the read runs: "Checking…"');
  const local = both('t6 local folder', { connections: [{ ...LAB, storage_type: 'local', local_storage_path: '/x' }], open: 'c-lab', people: PEOPLE_LAB });
  ok(!/GitHub token works|Can’t check now|Checking…/.test(local.sw), 'a local-folder Shared Brain has no token, so no token mark');
  // Who wrote it: shares by LARGEST REMAINDER, summing to exactly 100.
  const three = [{ fellow_id: 'a', pages: 1 }, { fellow_id: 'b', pages: 1 }, { fellow_id: 'c', pages: 1 }];
  const sh = TM.peopleRows(three, 'a').map((r) => r.share);
  ok(sh.reduce((x, y) => x + y, 0) === 100 && JSON.stringify(sh) === '[34,33,33]', 'three equal senders: 34 + 33 + 33 = 100 (plain rounding says 99)', JSON.stringify(sh));
  const odd = [{ fellow_id: 'a', pages: 57 }, { fellow_id: 'b', pages: 48 }, { fellow_id: 'c', pages: 15 }, { fellow_id: 'd', pages: 5 }];
  const s2 = TM.peopleRows(odd, 'a').map((r) => r.share);
  ok(s2.reduce((x, y) => x + y, 0) === 100, 'four senders (57/48/15/5): the shares add to 100', JSON.stringify(s2));
  let bad = 0;
  for (let n = 2; n <= 7; n++) for (let seed = 1; seed < 60; seed++) {
    const vals = Array.from({ length: n }, (_, i) => ((seed * (i + 3) * 7919) % 97) + 1);
    const out = TM.largestRemainder(vals);
    if (out.reduce((x, y) => x + y, 0) !== 100 || out.some((x, i) => Math.abs(x - (vals[i] / vals.reduce((a, b) => a + b, 0)) * 100) >= 1)) bad++;
  }
  eq(bad, 0, 'largestRemainder over 354 page mixes: always 100, each share within 1 point of the exact share');
  ok([...W.sw.matchAll(/pages? sent · (\d+)%/g)].map((m) => Number(m[1])).reduce((a, b) => a + b, 0) === 100, 'the people rows’ shares add up to 100%', W.sw);
  // The REAL read (loadTeamPeople, lifted): the members reply's `token` is what the page draws.
  {
    const fns = ['loadTeamPeople', 'teamTokenFromReply'].map((n) => extract(SRC, n)).join('\n');
    const mk = (reply, okStatus) => new Function('findConnection', 'ensureCard', 'classifyTokenCheck', 'tokenCheckApplies', 'errorFromResponse', 'plainError', 'fetch', 'TM',
      'let tb = { people: {} }; const teamCache = { people: {} }; let viewMounted = true; const isCurrentMount = () => true; const render = () => {};\n' + fns +
      '\nreturn { run: (id) => loadTeamPeople(7, id, false), get tb() { return tb; } };')(
      () => LAB, () => ({}), () => ({ kind: 'rejected' }), () => true, (r, b, m) => new Error(m), (e) => String(e && e.message),
      () => Promise.resolve({ ok: okStatus, status: okStatus ? 200 : 502, json: () => Promise.resolve(reply) }), TM);
    const box = mk({ members: MEMBERS, self_fellow_id: 'f-you', cached_at: ago(0.01), token: { verdict: 'works', checked_at: ago(0.01) } }, true);
    box.run('c-lab');
    await new Promise((r) => setTimeout(r, 20));
    const got = box.tb.people['c-lab'];
    ok(got && got.token && got.token.verdict === 'works', 'the page’s read keeps the members reply’s token verdict (V-3: one read answers both)', JSON.stringify(got && got.token));
    const page = both('t6 from the real read', { connections: [LAB], open: 'c-lab', people: { 'c-lab': got } });
    ok(/GitHub token works · checked just now/.test(page.sw), '…and This connection draws it: "GitHub token works · checked just now"');
    const box2 = mk({ error: 'GitHub could not be reached.', token: { verdict: 'unreachable', checked_at: ago(0) } }, false);
    box2.run('c-lab');
    await new Promise((r) => setTimeout(r, 20));
    const page2 = both('t6 offline read', { connections: [LAB], open: 'c-lab', people: { 'c-lab': box2.tb.people['c-lab'] } });
    ok(/Can’t check now/.test(page2.sw) && /Who wrote it could not be read/.test(page2.sw), 'a read that failed: "Can’t check now" beside the people error');
  }
  ok(/<span class="tb-avatar is-you" aria-hidden="true">You<\/span>/.test(W.pro) && /<span class="tb-avatar is-you" aria-hidden="true">You<\/span>/.test(W.simple), 'the You avatar reads "You" (both modes), never "YO"');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5c2 v4.11.2 A3 — an OLDER token verdict never overrides a newer one (the real loadTeamPeople and teamTokenFromReply)');
{
  const NET = await import('../src/public/next/shared/net.js');
  const STUB2 = new Set([...STUBBED].filter((n) => n !== 'loadTeamPeople'));
  const order = []; const seen2 = new Set();
  const visit = (n) => {
    if (seen2.has(n) || STUB2.has(n) || !TOP.has(n)) return;
    seen2.add(n);
    const b = extract(SRC, n);
    for (const m of b.matchAll(/\b([A-Za-z_$][\w$]*)\b/g)) if (m[1] !== n) visit(m[1]);
    order.push(b);
  };
  ['loadTeamPeople', 'teamTokenFromReply', 'freshState', 'freshTeam', 'ensureCard'].forEach(visit);
  const conn = { id: 'c1', storage_type: 'github', github_repo_owner: 'lab', github_repo_name: 'lab-notes', github_pat: 'x', enabled: true };
  const mk = (c = conn) => {
    const io = { replies: [] };
    const deps = {
      TM, SBM, userMessageFrom: NET.userMessageFrom, errorFromResponse: NET.errorFromResponse, plainError: NET.plainError,
      isCurrentMount: () => true, render: () => {}, notice, statusChip, button, infoTip, explainerMark, icon: () => '',
      fetch: () => { const r = io.replies.shift(); return Promise.resolve({ ok: r.status === 200, status: r.status, json: async () => r.body }); },
    };
    const names = Object.keys(deps);
    const body = appEscape + '\nlet state; let myMountToken = 7; let viewMounted = true;\n' +
      'const teamCache = { connections: null, enabled: null, names: null, people: {} }; let tb;\n' + order.join('\n\n') + '\n' +
      'state = freshState(); state.loading = false; state.enabled = true; state.connections = [__conn]; tb = freshTeam();\n' +
      'return { load: (fresh, bg) => new Promise((r) => { loadTeamPeople(7, __conn.id, fresh, bg); setTimeout(r, 5); }), get tb() { return tb; }, card: () => ensureCard(__conn.id) };';
    const box = new Function('__conn', ...names, body)(c, ...names.map((n) => deps[n]));
    return { box, io };
  };
  const T1 = '2026-12-03T10:00:00.000Z'; const T2 = '2026-12-03T10:05:00.000Z';
  {
    // works (T1) → a failed read says rejected (T2) → a background reply dated T1 (an older cached reading) says works.
    const { box, io } = mk();
    io.replies.push({ status: 200, body: { members: [{ fellow_id: 'f' }], token: { verdict: 'works', checked_at: T1 } } });
    await box.load(true, false);
    io.replies.push({ status: 502, body: { error: 'The token was refused.', code: 'github-token-rejected', token: { verdict: 'rejected', checked_at: T2 } } });
    await box.load(true, true);
    const afterFail = box.tb.people.c1.token;
    io.replies.push({ status: 200, body: { members: [{ fellow_id: 'f' }], cached_at: T1, token: { verdict: 'works', checked_at: T1 } } });
    await box.load(false, true);
    ok(afterFail.verdict === 'rejected' && box.tb.people.c1.token.verdict === 'rejected' && box.tb.people.c1.token.checked_at === T2,
      'A3: ok → fail → an OLDER "works" reply keeps the newer "rejected" (never "✓ GitHub token works" from a stale reading)', box.tb.people.c1.token);
    ok(box.card().tokenCheck && box.card().tokenCheck.kind === 'rejected',
      'S6: …and the "rejected the stored token" notice stays (an OLDER works never clears it)', box.card().tokenCheck);
    const T3 = '2026-12-03T10:09:00.000Z';
    io.replies.push({ status: 200, body: { members: [{ fellow_id: 'f' }], token: { verdict: 'works', checked_at: T3 } } });
    await box.load(true, true);
    ok(box.tb.people.c1.token.verdict === 'works' && box.card().tokenCheck === null,
      'control: a NEWER works read takes over and clears the notice', [box.tb.people.c1.token, box.card().tokenCheck]);
  }
  {
    // A6 (owner option b): a token GitHub lets read but not send.
    const { box, io } = mk();
    io.replies.push({ status: 200, body: { members: [{ fellow_id: 'f' }], token: { verdict: 'read-only', checked_at: T1 } } });
    await box.load(true, false);
    const mk2 = TM.tokenMark(box.tb.people.c1.token, { now: Date.parse(T1) });
    ok(box.tb.people.c1.token.verdict === 'read-only' && mk2 && mk2.kind === 'error' && mk2.text === 'Can’t send · read only' && box.card().tokenCheck && box.card().tokenCheck.kind === 'read-only',
      'A6: a GitHub read-only token reads "✕ Can’t send · read only" and opens its notice (said in Simple and Pro alike: one mark, one notice)', JSON.stringify([mk2, box.card().tokenCheck]));
  }
  {
    // M2 (v4.11.2 fix round): a READ-ONLY member never sends, so a token that
    // reads but cannot send does everything this connection does.
    const { box, io } = mk({ ...conn, read_only: true });
    io.replies.push({ status: 200, body: { members: [{ fellow_id: 'f' }], token: { verdict: 'read-only', checked_at: T1 } } });
    await box.load(true, false);
    const mk3 = TM.tokenMark(box.tb.people.c1.token, { now: Date.parse(T1) });
    ok(box.tb.people.c1.token.verdict === 'works' && mk3 && mk3.text === 'GitHub token works' && !box.card().tokenCheck,
      'M2: a read-only member’s token that cannot send reads "GitHub token works" and draws NO notice', JSON.stringify([mk3, box.card().tokenCheck]));
  }
  ok(TM.newerToken({ verdict: 'rejected', checked_at: T2 }, { verdict: 'works', checked_at: T1 }).verdict === 'rejected'
    && TM.newerToken({ verdict: 'works', checked_at: T1 }, { verdict: 'rejected', checked_at: T2 }).verdict === 'rejected'
    && TM.newerToken(null, { verdict: 'works', checked_at: T1 }).verdict === 'works' && TM.newerToken({ verdict: 'works', checked_at: T1 }, null).verdict === 'works',
  'newerToken keeps the later of two verdicts, whichever order they arrive in');
}

section('§5d reaudit minor 5 — a reading repaints at 10 min (shared/age-ticker.js onTick) and keeps Combine');
{
  const MIN = 60000;
  // A reading 6 minutes old, nobody new since the last combine: "Nothing new to combine · as of 6 min ago".
  const reading = { 'c-lab': { members: MEMBERS.map((m) => ({ ...m, last_contributed_at: ago(5 * DAY) })), self: 'f-you', at: new Date(NOW - 6 * MIN).toISOString() } };
  const v = view({ connections: [{ ...LAB, last_synthesis_at: ago(2) }], open: 'c-lab', people: reading });
  ok(/Nothing new to combine · as of 6 min ago/.test(words(v.html)), 'a current reading: "Nothing new to combine · as of ‹age›"', words(v.html).match(/Combine what people sent.{0,160}/));
  v.env.renders = 0;
  ok(v.box.teamAgeTick(NOW + 1 * MIN) === false && v.env.renders === 0, 'at 7 min: no repaint (the words still hold)');
  ok(v.box.teamAgeTick(NOW + 5 * MIN) === true && v.env.renders === 1, 'at 11 min: ONE repaint (the reading turned stale)');
  const after = view({ connections: [{ ...LAB, last_synthesis_at: ago(2) }], open: 'c-lab', people: { 'c-lab': { ...reading['c-lab'], at: new Date(NOW - 11 * MIN).toISOString() } } });
  ok(/None seen · as of 11 min ago/.test(words(after.html)) && /data-sb-action="synthesize-open"/.test(after.html) && !/Nothing new/.test(words(after.html)),
    '…which says "None seen · as of 11 min ago" and keeps Combine');
  ok(after.box.teamAgeTick(NOW + 60 * MIN) === false, 'a stale reading drawn stale: no further repaints (never once a second)');
  const flow = view({ connections: [{ ...LAB, last_synthesis_at: ago(2) }], open: 'c-lab', people: reading, cards: { 'c-lab': { rotateConfirmOpen: true } } });
  flow.env.renders = 0;
  ok(flow.box.teamAgeTick(NOW + 5 * MIN) === false && flow.env.renders === 0, 'never while a typed confirm is open (rotate): it waits for the next paint');
  // The clock: shared/age-ticker.js calls onTick listeners each pass.
  const AT = await import('../src/public/next/shared/age-ticker.js');
  let seen = 0;
  const off = AT.subscribeAgeTicker({ onTick: () => { seen++; } });
  const called = AT.runTickListeners(NOW);
  off();
  const after2 = AT.runTickListeners(NOW);
  ok(called >= 1 && seen === 1 && after2 === 0, 'age-ticker: an onTick listener is called on a pass and let go on unsubscribe', called + '/' + seen + '/' + after2);
  // …and the RUNNING clock calls it (a fake document, one real interval).
  {
    const hadDoc = 'document' in globalThis;
    const prev = globalThis.document;
    globalThis.document = { querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' };
    let ticks = 0;
    const stop = AT.subscribeAgeTicker({ onTick: () => { ticks++; } });
    await new Promise((r) => setTimeout(r, AT.AGE_TICK_MS + 250));
    stop();
    if (hadDoc) globalThis.document = prev; else delete globalThis.document;
    ok(ticks >= 1, 'age-ticker: the running clock calls onTick each pass (' + ticks + ' in ' + (AT.AGE_TICK_MS + 250) + ' ms)');
  }
  ok(/subscribeAgeTicker\(\{ onTick: \(now\) => teamAgeTick\(now\) \}\)/.test(SRC), 'CROSS-CHECK: Team\u2019s brain subscribes teamAgeTick to the one clock');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5e owner bug (live v4.11.0) — a long Shared Brain name stays INSIDE its flow node; edge labels never overlap a node; "get updates"');
{
  const { flowDiagram } = await import('../src/public/next/shared/viz.js');
  const NAME_PX = 7.4, CAP_PX = 6.4;
  const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([a-z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  function geometry(html) {
    const svg = html.slice(html.indexOf('<svg'), html.indexOf('</svg>'));
    const nodes = [...svg.matchAll(/<g class="kit-flow-node[^"]*"[^>]*>([\s\S]*?)<\/g><\/g>|<g class="kit-flow-node[^"]*"[^>]*>([\s\S]*?<\/text>)(?=<g class="kit-flow-node|<g class="kit-flow-pill|$)/g)];
    const boxes = [...svg.matchAll(/<rect class="kit-flow-box"([^>]*)\/>/g)].map((m) => { const a = attrs(m[1]); return { x: +a.x, y: +a.y, w: +a.width, h: +a.height }; });
    const texts = [...svg.matchAll(/<text class="(kit-viz-t-name|kit-viz-t-cap)"([^>]*)>([^<]*)<\/text>/g)].map((m) => { const a = attrs(m[2]); return { cls: m[1], x: +a.x, y: +a.y, s: m[3].replace(/&amp;/g, '&').replace(/&#39;/g, "'") }; });
    const pills = [...svg.matchAll(/<g class="kit-flow-pill[^"]*"[^>]*><rect([^>]*)\/>/g)].map((m) => { const a = attrs(m[1]); return { x: +a.x, y: +a.y, w: +a.width, h: +a.height }; });
    return { nodes, boxes, texts, pills };
  }
  function faults(html) {
    const g = geometry(html);
    const out = [];
    for (const t of g.texts) {
      const pill = g.pills.find((p) => t.x >= p.x && t.x <= p.x + p.w && t.y >= p.y && t.y <= p.y + p.h + 2);
      if (pill) { if (t.x + t.s.length * CAP_PX > pill.x + pill.w + 1) out.push('pill text "' + t.s + '" runs past its pill'); continue; }
      const box = g.boxes.find((b) => t.x >= b.x && t.x <= b.x + b.w && t.y >= b.y && t.y <= b.y + b.h);
      if (!box) { out.push('text "' + t.s + '" sits in no node and no pill'); continue; }
      const right = t.x + t.s.length * (t.cls === 'kit-viz-t-name' ? NAME_PX : CAP_PX);
      if (right > box.x + box.w - 6) out.push('"' + t.s + '" runs past its node (' + Math.round(right) + ' > ' + (box.x + box.w - 6) + ')');
      if (t.y > box.y + box.h - 6) out.push('"' + t.s + '" runs below its node');
    }
    for (const p of g.pills) for (const b of g.boxes) {
      const xs = p.x < b.x + b.w && p.x + p.w > b.x;
      const ys = p.y < b.y + b.h && p.y + p.h > b.y;
      if (xs && ys) out.push('a pill (x ' + Math.round(p.x) + '…' + Math.round(p.x + p.w) + ') overlaps a node (x ' + b.x + '…' + (b.x + b.w) + ')');
    }
    return out;
  }
  const LONG = { ...LAB, label: 'Silver Harbor Shared Brain' };
  for (const [label, conn, extra] of [
    ['the owner’s long name', LONG, {}],
    ['a longer name still', { ...LAB, label: 'The Northern Hemisphere Amateur Astronomy Collective Shared Brain' }, {}],
    ['one unbroken word', { ...LAB, label: 'Supercalifragilisticexpialidociouswiki' }, {}],
    ['a long count on a loud edge', LONG, { loud: true }],
  ]) {
    const fm = TM.flowModel(conn, { otherNames: ['River', 'Sam'], pages: 1234 });
    if (extra.loud) fm.edges = fm.edges.map((e) => (e.from === 'you' ? { ...e, quiet: false, waiting: 123456 } : e));
    const html = flowDiagram({ ...fm, showText: false });
    const f = faults(html);
    ok(f.length === 0, label + ': every line inside its node, every label clear of every node', f.join('; '));
    ok(html.includes('<title>' + conn.label.replace(/&/g, '&amp;') + ' — shared wiki'), label + ': the FULL name is the node’s <title> (hover)');
    ok(words(html).includes(conn.label + ' (Team’s brain)') || words(html).includes(conn.label + ' ('), label + ': …and in the text alternative', words(html).slice(0, 200));
  }
  // CONTROL: the check sees a line that overflows (the pre-fix geometry).
  const bad = '<svg><rect class="kit-flow-box" x="8" y="8" width="176" height="60" rx="12"/><text class="kit-viz-t-name" x="50" y="34">Silver Harbor Shared Brain</text></svg>';
  ok(faults(bad).length === 1, 'CONTROL: the geometry check catches the owner’s overflow', faults(bad).join('; '));
  const W = both('long-name page', { connections: [LONG], open: 'c-lab', people: PEOPLE_LAB });
  ok(faults(W.simple).length === 0 && />get updates</.test(W.simple) && !/>pull</.test(W.simple), 'the REAL page: the long name fits; the pull edge says "get updates", never "pull"', faults(W.simple).join('; '));
}

// ═════════════════════════════════════════════════════════════════════════
section('§5f t5 Join (V-2 a) — the invite pasted in the drawer, read with no request; Continue opens the wizard at the token step; the token field never in the drawer');
{
  const { decodeInviteToken, encodeInviteToken } = await import('../src/routes/sharedbrain.js');
  const META = { repo: 'lab/lab-notes', name: 'Lab Notes', shared_domain: 'lab-notes', branch: 'main', storage_type: 'github', data_handling_terms: 'contributor_retains' };
  const good = encodeInviteToken(META);
  const raw = (o) => 'sbi_' + Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const cases = [
    ['a real invite', good],
    ['with spaces around it', '  ' + good + '\n'],
    ['an old invite (no storage type, no terms)', raw({ v: 1, repo: 'a/b', name: 'Old', shared_domain: 'old' })],
    ['a name with é and ü', raw({ v: 1, repo: 'a/b', name: 'Café Über', shared_domain: 'cafe' })],
    ['no prefix', good.slice(4)], ['bad characters', 'sbi_abc$def'], ['not JSON', 'sbi_' + Buffer.from('nope').toString('base64url')],
    ['a newer version', raw({ ...META, v: 9 })], ['no version', raw({ ...META })], ['a bad repo', raw({ ...META, v: 1, repo: 'not a repo' })],
    ['a repo "."', raw({ ...META, v: 1, repo: 'a/.' })], ['a two-line name', raw({ ...META, v: 1, name: 'A\nB' })], ['a long name', raw({ ...META, v: 1, name: 'x'.repeat(201) })],
    ['a bad folder name', raw({ ...META, v: 1, shared_domain: '-x' })], ['a bad branch', raw({ ...META, v: 1, branch: 'a..b' })],
    ['a local-folder invite', raw({ ...META, v: 1, storage_type: 'local' })], ['unknown terms', raw({ ...META, v: 1, data_handling_terms: 'sell-it' })],
    ['an array payload', 'sbi_' + Buffer.from('[1]').toString('base64url')],
  ];
  let agree = 0;
  for (const [label, code] of cases) {
    let server; try { server = { ok: true, metadata: decodeInviteToken(code.trim()) }; } catch (e) { server = { ok: false, error: e.message }; }
    const client = TM.decodeInvite(code);
    const same = client.ok === server.ok && (!client.ok || JSON.stringify(client.metadata) === JSON.stringify(server.metadata));
    if (same) agree++; else ok(false, 'decodeInvite agrees with the server: ' + label, JSON.stringify({ client, server }));
  }
  eq(agree, cases.length, 'decodeInvite (in the page, no request) agrees with the server’s decodeInviteToken on all ' + cases.length + ' codes');
  // A11 (v4.11.2): RETIRED BY NAME the source-text pin "decodeInvite makes no
  // request" (a regex over String(TM.decodeInvite)). Now behaviour: every
  // request API is armed to record, and every code above is decoded.
  {
    const calls = [];
    const saved = { fetch: globalThis.fetch, XHR: globalThis.XMLHttpRequest, beacon: globalThis.navigator && globalThis.navigator.sendBeacon };
    globalThis.fetch = () => { calls.push('fetch'); return new Promise(() => {}); };
    globalThis.XMLHttpRequest = function () { calls.push('xhr'); };
    try { if (globalThis.navigator) globalThis.navigator.sendBeacon = () => { calls.push('beacon'); return true; }; } catch { /* read-only navigator */ }
    try { for (const [, code] of cases) TM.decodeInvite(code); TM.decodeInvite(good); }
    finally {
      globalThis.fetch = saved.fetch; globalThis.XMLHttpRequest = saved.XHR;
      try { if (globalThis.navigator) globalThis.navigator.sendBeacon = saved.beacon; } catch { /* read-only */ }
    }
    eq(calls.length, 0, 'decodeInvite makes no request (fetch, XMLHttpRequest and sendBeacon armed; ' + (cases.length + 1) + ' codes decoded)');
  }
  // A10 (v4.11.2): a non-string branch is a refusal on both sides, never a throw.
  for (const [label, br] of [['a numeric branch', 5], ['an object branch', {}], ['an array branch', ['main']], ['a true branch', true]]) {
    const code = raw({ ...META, v: 1, branch: br });
    let client; let threw = '';
    try { client = TM.decodeInvite(code); } catch (e) { threw = e.message; }
    let server; try { decodeInviteToken(code); server = { ok: true }; } catch (e) { server = { ok: false, error: e.message }; }
    ok(!threw && client && client.ok === false && /branch/.test(client.error || '') && server.ok === false && !/is not a function|Cannot read/.test(server.error),
      'A10: ' + label + ' — the page refuses with a message (no throw), and the server refuses it as invalid (no TypeError)', JSON.stringify({ threw, client, server }));
  }

  const html = (dr) => dr.drawer.headHtml + dr.bodyHtml + dr.drawer.footHtml;
  const empty = TP.startJoinDrawer({ chosen: 'join' });
  const ew = words(html(empty));
  ok(/Step 1 of 4/.test(ew) && /The invite/.test(ew) && /Your GitHub token/.test(ew), 'a WIZARD rail: "Step 1 of 4", The invite → Your GitHub token → …');
  ok(/The invite code/.test(ew) && /Paste it here/.test(ew) && /not a password/.test(ew) && /Steps 2–4 continue on the page/.test(ew), 'the section "The invite code": paste it here, not a password; steps 2–4 continue on the page');
  ok(/class="tb-door is-on"[^>]*data-tb-act="door-join"[\s\S]*?tb-door-chosen/.test(empty.bodyHtml), 'the chosen door is tinted (is-on) and carries ✓');
  const fields = (html(empty).match(/<(input|textarea|select)\b[^>]*>/g) || []);
  ok(fields.length === 1 && /id="tb-invite-code"/.test(fields[0]) && !/type="password"/.test(html(empty)) && !/sbw-pat|github_pat|ghp_/.test(html(empty)),
    'V-2: the drawer holds ONE field, the invite code; never the GitHub token (no password field)', fields.join(' | '));
  ok(/data-tb-act="continue"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-tb-act="continue"/.test(empty.drawer.footHtml), 'Continue to join waits (aria-disabled) until the code reads');
  const read = TP.startJoinDrawer({ chosen: 'join', invite: { text: good, ...TM.decodeInvite(good) } });
  ok(/Invite for: Lab Notes · lab\/lab-notes/.test(words(read.bodyHtml)) && /data-state="ready"/.test(read.bodyHtml) && !/aria-disabled/.test(read.drawer.footHtml.split('data-tb-act="continue"')[0].split('<button').pop() + read.drawer.footHtml.split('data-tb-act="continue"')[1].split('>')[0]),
    'a read code: "✓ Invite for: Lab Notes · lab/lab-notes", and Continue lights up');
  // v4.11.2 (gate F5): no hollow ring before "Paste it here" (it read as a radio button).
  ok(!/tb-now-ring/.test(TP.startJoinDrawer({ chosen: 'join' }).bodyHtml.split('tb-invite-row')[1] || 'tb-now-ring'), 'F5: the paste row has no ring that reads as a radio button');
  const start = TP.startJoinDrawer({ chosen: 'start' });
  ok(!/tb-invite-code/.test(start.bodyHtml) && /Continue to start/.test(words(start.drawer.footHtml)), 'Start: no paste field; Continue to start');

  // The REAL press: paste → Continue → the wizard opens WITH the read invite.
  const { box, env } = sandbox();
  box.state = Object.assign(box.fresh(), { loading: false, enabled: true });
  box.tb = Object.assign(box.freshTeam(), { drawer: { kind: 'start-join', chosen: 'join' } });
  const fakeRoot = { els: {}, querySelector(sel) { return this.els[sel] || null; } };
  const status = { innerHTML: '' }; const go = { attrs: { 'aria-disabled': 'true' }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } };
  fakeRoot.els['#tb-invite-status'] = status; fakeRoot.els['#tb-continue'] = go;
  box.teamInviteInput('sbi_nonsense!', fakeRoot);
  ok(go.attrs['aria-disabled'] === 'true' && /never has/.test(words(status.innerHTML)), 'a bad paste: the reason under the field; Continue stays off', status.innerHTML);
  box.teamInviteInput(good, fakeRoot);
  ok(!go.attrs['aria-disabled'] && /Invite for: Lab Notes/.test(words(status.innerHTML)), 'a real paste: ✓ read, Continue on — in place, no repaint');
  const cont = { getAttribute: (k) => (k === 'data-door' ? 'join' : null) };
  box.teamDrawerAct(7, 'continue', cont);
  ok(env.wizard && env.wizard.mode === 'join' && env.wizard.opts.invite && env.wizard.opts.invite.token === good && env.wizard.opts.invite.metadata.repo === 'lab/lab-notes',
    'Continue opens the page’s wizard in join mode WITH the read invite (token + metadata)', JSON.stringify(env.wizard && { mode: env.wizard.mode, invite: env.wizard.opts.invite && env.wizard.opts.invite.metadata }));
  const box2 = sandbox();
  box2.box.state = Object.assign(box2.box.fresh(), { loading: false, enabled: true });
  box2.box.tb = Object.assign(box2.box.freshTeam(), { drawer: { kind: 'start-join', chosen: 'join' } });
  box2.box.teamDrawerAct(7, 'continue', cont);
  ok(!box2.env.wizard, 'Continue with no read invite does nothing (the wizard never opens at step 1 behind a lit button)');

  // The wizard: where it opens (its own function, lifted).
  const WSRC = readFileSync(join(ROOT, 'src/public/next/views/shared-brain-wizard.js'), 'utf8');
  const wizardStartStep = new Function(extract(WSRC, 'wizardStartStep') + '\nreturn wizardStartStep;')();
  const inv = { token: good, metadata: TM.decodeInvite(good).metadata };
  eq(wizardStartStep('join', inv), 3, 'the wizard opens at the TOKEN step ("Your token") with a read invite');
  eq(wizardStartStep('join', null), 1, '…at step 1 without one');
  eq(wizardStartStep('create', inv), 1, '…and Start always begins at its own step 1');
  // A11 (v4.11.2): RETIRED BY NAME the source-text pins "CROSS-CHECK:
  // openSharedBrainWizard uses it" and "CROSS-CHECK: it opens at step 3,
  // focuses the token field, and has the server read the code again". Now the
  // REAL openSharedBrainWizard and startFromReadInvite run in a harness: the
  // DOM, the binders and the network are stubs that record what happened.
  const wizardRun = async (o) => {
    const log = []; const els = {}; const reqs = [];
    const el = (id) => els[id] || (els[id] = { id, value: '', disabled: true, textContent: '', className: '', focus() { log.push('focus:' + id); } });
    const lifted = ['DRAWER_JOIN_LABELS', 'DRAWER_JOIN_INDEX', 'STEP_LABELS', 'STEP_TOTAL', 'freshState', 'isFresh', 'setInviteMetadata',
      'stepCountLabel', 'stepSequence', 'wizardStartStep', 'startFromReadInvite', 'openSharedBrainWizard'].map((n) => extract(WSRC, n)).join('\n');
    const body = 'let root = null; let wizardGen = 0; let state;\n' +
      'const byId = (id) => __el(id); const document = { createElement: () => ({}), body: { appendChild() {} }, addEventListener() {}, activeElement: null };\n' +
      'const window = { addEventListener() {} }; const wizardShellHtml = () => ""; const onWizardKeydown = () => {}; const onWizardBeforeUnload = () => {};\n' +
      'const bindChrome = () => {}, bindStep1 = () => {}, bindStep2 = () => {}, bindAdminStep1 = () => {}, bindAdminStep2 = () => {}, bindStep3 = () => {}, bindStep4 = () => {}, bindStep5 = () => {};\n' +
      'const resetPatVerdict = () => { __log.push("reset-pat"); }; const fillInvitePreview = (m) => { __log.push("preview:" + (m && m.name)); };\n' +
      'const plainInviteError = (e) => "REFUSED: " + e; const checkClash = async () => __o.clash || null;\n' +
      'const goToStep = (n) => { state.step = n; const q = stepSequence(state.mode, state.fromDrawer === true, n); __log.push("step " + n + " · " + stepCountLabel(q.step, q.total)); };\n' +
      'const fetch = async (url, init) => { __reqs.push(url); return { json: async () => __o.reply }; };\n' +
      lifted + '\nreturn { open: openSharedBrainWizard, get state() { return state; } };';
    const w = new Function('__el', '__log', '__reqs', '__o', body)(el, log, reqs, o);
    w.open('join', { invite: o.invite });
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0));
    return { log, els, reqs, state: w.state };
  };
  {
    const serverMeta = { ...inv.metadata, name: 'Lab Notes (server)' };
    const okRun = await wizardRun({ invite: inv, reply: { valid: true, metadata: serverMeta } });
    ok(okRun.log.find((x) => x.startsWith('step ')) === 'step 3 · Step 2 of 4' && okRun.log.includes('focus:sbw-pat-input') && okRun.reqs.includes('/api/sharedbrain/parse-invite'),
      'openSharedBrainWizard with a read invite opens the TOKEN step, focuses the token field and has the server read the code again', okRun.log);
    ok(okRun.state.step === 3 && okRun.state.inviteMetadata && okRun.state.inviteMetadata.name === 'Lab Notes (server)',
      'A9: after the server confirms, the wizard uses the SERVER\'s metadata (j.metadata), not only the page\'s decode', okRun.state.inviteMetadata);
    const noInv = await wizardRun({ invite: null, reply: null });
    ok(noInv.log.find((x) => x.startsWith('step ')) === 'step 1 · Step 1 of 5' && noInv.reqs.length === 0, '…without a read invite it opens at step 1 of its own five, with no request', noInv.log);
    // S3 (audit survivor): the server refuses the invite the drawer read → back to step 1, the reason said.
    const refused = await wizardRun({ invite: inv, reply: { valid: false, error: 'bad version' } });
    ok(refused.state.step === 1 && /REFUSED: bad version/.test(refused.els['sbw-step1-status'] && refused.els['sbw-step1-status'].textContent) && refused.state.inviteMetadata === null,
      'S3: when the SERVER refuses the invite the drawer read, the wizard goes back to step 1 and says why (the read metadata dropped)', refused.log);
    const clash = await wizardRun({ invite: inv, reply: { valid: true, metadata: serverMeta }, clash: 'You are already connected.' });
    ok(clash.state.step === 1 && /already connected/.test(clash.els['sbw-step1-status'].textContent), '…and the same for a clash with a connection this computer has', clash.log);
  }
  // A9 (v4.11.2): the drawer's "Step 1 of 4" and the page's count are ONE sequence.
  {
    const stepSequence = new Function(['DRAWER_JOIN_LABELS', 'DRAWER_JOIN_INDEX', 'STEP_LABELS', 'STEP_TOTAL', 'stepSequence'].map((n) => extract(WSRC, n)).join('\n') + '\nreturn stepSequence;')();
    const seen = [1, 2, 3, 4, 5].map((n) => stepSequence('join', true, n).step);
    const pips = [1, 2, 3, 4, 5].map((n) => stepSequence('join', true, 1).pipOf(n)).filter((x) => x > 0);
    const drawer = words(html(TP.startJoinDrawer({ chosen: 'join' })));
    const drawerLabels = ['The invite', 'Your GitHub token', 'What you share', 'Join'];
    ok(JSON.stringify(seen) === '[1,1,2,3,4]' && stepSequence('join', true, 3).total === 4 && JSON.stringify(pips) === '[1,2,3,4]'
      && JSON.stringify(stepSequence('join', true, 1).labels) === JSON.stringify(drawerLabels) && drawerLabels.every((l) => drawer.includes(l)) && /Step 1 of 4/.test(drawer),
    'A9: a drawer join reads Step 1 of 4 in the drawer, then Step 2 → 3 → 4 of 4 on the page, with the drawer\'s own labels — no "of 5", no skipped number', { seen, pips });
    ok(stepSequence('join', false, 3).step === 3 && stepSequence('join', false, 3).total === 5 && stepSequence('create', true, 2).total === 5,
      '…a wizard not begun in the drawer keeps its own five steps');
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 v4.11.1 — the AI-paid button is ONE shape: the price inside after a dot, no divider (gate-3 #7)');
{
  const css = readFileSync(join(ROOT, 'src/public/next/shared/button.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const all = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)];
  const rules = (sel) => all.filter((m) => m[1].split(',').map((x) => x.trim()).includes(sel)).map((m) => m[2]).join(';');
  const paidRules = all.filter((m) => /kit-btn-(paid|cost|label)/.test(m[1])).map((m) => m[2]).join(';');
  ok(rules('.kit-btn-cost') && !/border/.test(paidRules), 'no rule of the paid button draws a border (the divider is gone)', paidRules.slice(0, 300));
  ok(/content:\s*"(\\00B7|·)"/.test(rules('.kit-btn-cost::before')), 'the price follows a dot, drawn by .kit-btn-cost::before', rules('.kit-btn-cost::before'));
  ok(!/padding-right:\s*0/.test(rules('.kit-btn-paid')), 'the paid button keeps its own padding (one face, not a split face)', rules('.kit-btn-paid'));
  const b = button({ kind: 'primary', size: 'sm', label: 'Send 6', paid: { low: 0.004, high: 0.022 } });
  ok((b.match(/<span class="kit-btn-cost">/g) || []).length === 1 && !/kit-btn-sep|kit-btn-div/.test(b) && /Send 6/.test(words(b)) && /≈ \$0\.004/.test(words(b)),
    'the same API: one label and one cost inside ONE <button>, no divider element', b);
}

// V-4 (owner, 2026-12-03): the backup verb is "Back up now" everywhere. A stale-word scan.
{
  const { readdirSync, statSync } = await import('node:fs');
  const files = [];
  const walk = (p) => {
    let st; try { st = statSync(p); } catch { return; }
    if (st.isDirectory()) { for (const n of readdirSync(p)) walk(join(p, n)); }
    // docs/glossary.md lists "Sync now" in its Never-say column on purpose.
    else if (/\.(js|mjs|md|css|html)$/.test(p) && !/docs\/glossary\.md$/.test(p)) files.push(p);
  };
  for (const d of ['src/public/next/views', 'src/public/next/shared', 'docs', 'llm-docs']) walk(join(ROOT, d));
  files.push(join(ROOT, 'src/brain/setup-check.js'));
  const stale = [];
  for (const f of files) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (!/Sync now/.test(line)) return;
      if (/was \u201cSync now\u201d|was "Sync now"|renamed|formerly/i.test(line)) return;
      stale.push(f.slice(ROOT.length + 1) + ':' + (i + 1));
    });
  }
  ok(stale.length === 0, 'V-4: "Sync now" appears nowhere in views, shared, setup-check, docs or llm-docs (the verb is "Back up now")', stale.slice(0, 5).join(', '));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
