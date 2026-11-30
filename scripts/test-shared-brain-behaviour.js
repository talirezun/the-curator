#!/usr/bin/env node
/**
 * test-shared-brain-behaviour.js — OFFLINE. The Domain page's Shared Brain TAB,
 * driven through the REAL code of views/shared.js (v4.7.0,
 * CONTRACT-sharedbrain-v470).
 *
 * views/shared.js gathers its state into views/shared-brain/{model,page}.js in
 * `renderSharedTab`. That function, and every top-level function and constant
 * of views/shared.js it reaches, is cut out of the shipped file by
 * brace-matching (resolved transitively by name) and run with `new Function`
 * against the REAL kit, model and page modules. Only I/O is stood in for:
 * fetch, render, the loads that call GitHub, the wizard, the clock.
 *
 *   §A every state, both modes: loading, flag error, list error, flag off,
 *      in none, an orphaned mirror, a new admin brain, a member, a read-only
 *      member on the mirror, a contributor's mirror page — pageParityFaults
 *      over the REAL render (never-hide), plus a both-modes word check
 *   §B the never-hide list (PROPOSAL-phase5 (b)), item by item, in Simple:
 *      the pages waiting and their price, the push confirm, a push / pull
 *      outcome and error with its support line, skipped pages, the token
 *      verdict, another write running, Leave's consequences, the mirror's
 *      Pull, the shown-once admin token, the rotate confirm, a revoke outcome,
 *      the invite error, a synthesis confirm opened in Pro — and the checklist
 *   §C no internal id and no "cohort" in Simple; Pro's members by name
 *   §D the shown-once token survives a Pro toggle and a domain/tab re-point
 *      (mountSharedSection's same-mount arm); Run synthesis in both modes, rotate/invite/revoke Pro's;
 *      both Send buttons open ONE confirm, Cancel returns focus to the opener
 *   §E Join / Start IN PLACE (P5-D8): openSharedBrainFlow with the flag on
 *      and off (enable, then the wizard, this domain pre-ticked), a refusal
 *      said on the tab, and the domain page's "···" › Join / Start
 *   §F D9: the tab asks the estimate once per pending count; Pro's members are
 *      read only while the tab is shown; aria-disabled while busy; a press's
 *      focus key
 *   §G the guards, proven: a planted Pro-only notice IS a parity fault
 *
 * NOT ENFORCED HERE: the browser (real pointer presses, 375 px, focus after a
 * real press) — scripts/e2e-shared-brain.mjs (LIVE_LOCAL).
 */
import './test-helpers/format-globals.js';
import './test-helpers/net-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(join(ROOT, 'src/public/next/views/shared.js'), 'utf8');
const DOM = readFileSync(join(ROOT, 'src/public/next/views/domains.js'), 'utf8');
const APP = readFileSync(join(ROOT, 'src/public/next/app.js'), 'utf8');

const SBM = await import('../src/public/next/views/shared-brain/model.js');
const SBP = await import('../src/public/next/views/shared-brain/page.js');
const { notice } = await import('../src/public/next/shared/notice.js');
const { statusChip } = await import('../src/public/next/shared/status.js');
const { explainerMark } = await import('../src/public/next/shared/explainer.js');
const { identitySlotClass } = await import('../src/public/next/shared/sidebar.js');
const { formatAge } = await import('../src/public/next/shared/age.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 1200) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

// ── extraction (the house technique), resolved transitively ───────────────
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
// Stood in for (I/O, the shell, GitHub, the wizard) or held as sandbox state.
const STUBBED = new Set(['render', 'loadCohortDetails', 'onShowInvite', 'loadRevokeMembers', 'refreshConnections', 'loadConnections',
  'loadAll', 'startShared', 'stopShared', 'notifyHost', 'onCardButton', 'wireListeners', 'copyInviteToken', 'runRevoke',
  'SHELL_HOST', 'onSharedRailClick', 'onSharedBeforeUnload', 'renderSidebar', 'renderMain']);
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
const LIFTED = lift(['renderSharedTab', 'openSharedBrainFlow', 'sharedSectionShown', 'sbFocusAfter', 'sbFocusAfterPress', 'sbLastActionOf', 'restoreSbFocus',
  'mountSharedSection', 'freshState', 'ensureCard', 'classifyRevokeOutcome', 'freshRevokeAcc', 'absorbRevokeFrame', 'onTabAct']);
const appEscape = extract(APP, 'escapeHtml');

/** A fresh sandbox: the REAL lifted code over injected collaborators. */
function sandbox() {
  const env = {
    pro: false, busy: new Set(), mirrorPages: 418, fetches: [], renders: 0, cohortLoads: [], wizard: [], ls: new Map(), invites: [],
    describe: (s) => ({ slot: ({ articles: 3, 'shared-emerald': 9, notes: 5 })[s] || null, pages: s === 'shared-emerald' ? env.mirrorPages : null,
      name: ({ articles: 'Articles', notes: 'Notes', work: 'Work' })[s] || null }),
    fetchImpl: null,
  };
  const deps = {
    SBM, SBP, notice, statusChip, explainerMark, identitySlotClass, formatAge,
    isPro: () => env.pro,
    setPro: (v) => { env.pro = !!v; },
    onProChange: () => () => {},
    icon: () => '<svg></svg>',
    isCurrentMount: () => true,
    reportAsyncActionFailure: () => {},
    reportAsyncMountFailure: () => {},
    isDomainWriteBusy: (d) => env.busy.has(d),
    getDomainWriteLabel: () => 'pull',
    gatedLoader: () => '<p class="STUB-loader">Loading…</p>',
    navigate: () => {},
    openSharedBrainWizard: (mode, opts) => { env.wizard.push({ mode, domain: opts && opts.domain }); },
    closeSharedBrainWizardIfOpen: () => {},
    isSharedBrainWizardOpen: () => false,
    render: () => { env.renders++; },
    loadCohortDetails: (t, id) => { env.cohortLoads.push(id); return Promise.resolve(); },
    onShowInvite: (t, id) => { env.invites.push(id); return Promise.resolve(); },
    loadRevokeMembers: () => Promise.resolve(),
    refreshConnections: () => Promise.resolve(),
    loadConnections: () => Promise.resolve(),
    loadAll: () => Promise.resolve(),
    startShared: () => {}, stopShared: () => {}, notifyHost: () => {},
    copyInviteToken: () => {},
    fetch: (url, opts) => { env.fetches.push({ url, method: (opts && opts.method) || 'GET' }); return env.fetchImpl ? env.fetchImpl(url, opts) : new Promise(() => {}); },
    localStorage: { getItem: (k) => (env.ls.has(k) ? env.ls.get(k) : null), setItem: (k, v) => { env.ls.set(k, String(v)); } },
  };
  const names = Object.keys(deps);
  const body =
    appEscape + '\n' +
    'let state; let myMountToken = 7; let loadGate = null; let viewMounted = false; let lastReportedBusy = false; let lastReportedLens = "";\n' +
    'const SHELL_HOST = Object.freeze({ mode: "view", el: null });\n' +
    'let hostCtx = { mode: "section", el: { closest: () => null, contains: () => false, querySelectorAll: () => [] }, domain: "articles", describeDomain: __env.describe };\n' +
    LIFTED.map(([, b]) => b).join('\n\n') + '\n' +
    'state = freshState(); state.loading = false; state.enabled = true;\n' +
    'return { renderSharedTab, openSharedBrainFlow, sharedSectionShown, sbFocusAfter, sbFocusAfterPress, sbLastActionOf, mountSharedSection, ensureCard, onTabAct,' +
    '  classifyRevokeOutcome, freshRevokeAcc, absorbRevokeFrame,' +
    '  get state() { return state; }, set state(v) { state = v; }, get host() { return hostCtx; }, setDomain: (d) => { hostCtx.domain = d; }, fresh: () => freshState() };';
  const box = new Function('__env', ...names, body)(env, ...names.map((n) => deps[n]));
  return { box, env };
}

const NOW = Date.now();
const ago = (h) => new Date(NOW - h * 3600 * 1000).toISOString();
const FELLOW = 'bf356d1e-0000-4000-8000-000000000000';
const base = {
  id: 'c1', label: 'Emerald Shield', storage_type: 'github', github_repo_owner: 'acme', github_repo_name: 'emerald',
  github_branch: 'main', shared_domain: 'emerald', shared_brain_slug: 'emerald', local_domains: ['articles', 'work'],
  has_admin_token: true, read_only: false, pending_pages: 33, pending_retry_pages: 0, permanent_skip: [],
  last_push_at: null, last_pull_at: null, last_synthesis_at: null, fellow_id: FELLOW, data_handling_terms: 'contributor_retains',
};
const ESTIMATE = { model: 'gemini-3.5-flash-lite', modelLabel: 'Flash Lite 3.5', costNote: 'priced', push: { pages: 33, usdLow: 0.02, usdHigh: 0.12 }, resolve: { usd: 0.0005 } };

/** Render the tab in one mode for a connection list on a domain; `cards`
 *  pre-seeds card state; the estimate is pre-seeded too (no fetch). */
function render(o) {
  const { box, env } = o.sb || sandbox();
  box.state = Object.assign(box.fresh(), { loading: false, enabled: true }, o.state || {});
  box.state.connections = o.connections || [];
  for (const c of box.state.connections) {
    const p = typeof c.pending_pages === 'number' ? c.pending_pages : 0;
    box.state.estimates[c.id] = { key: p, value: o.estimate === undefined ? ESTIMATE : o.estimate };
  }
  for (const [id, over] of Object.entries(o.cards || {})) Object.assign(box.ensureCard(id), over);
  box.setDomain(o.domain || 'articles');
  env.pro = !!o.pro;
  if (o.mirrorPages !== undefined) env.mirrorPages = o.mirrorPages;
  for (const b of o.busy || []) env.busy.add(b);
  return { html: box.renderSharedTab(), box, env };
}
/** Both modes, plus the never-hide parity over the REAL render. */
function both(label, o) {
  const s = render({ ...o, pro: false });
  const p = render({ ...o, pro: true });
  const faults = pageParityFaults({ simpleTabs: { shared: s.html }, proTabs: { shared: p.html } });
  ok(faults.length === 0, label + ': never-hide parity over the REAL render, both modes', faults.join('\n      '));
  return { simple: s.html, pro: p.html, sw: words(s.html), pw: words(p.html) };
}

// ═════════════════════════════════════════════════════════════════════════
section('§A every state, both modes');
const S = {};
S.loading = both('loading', { state: { loading: true } });
ok(/STUB-loader/.test(S.loading.simple), 'loading: the delay-gated loader');
S.flagError = both('flag error', { state: { flagError: 'boom' } });
ok(/Could not tell whether Shared Brain is on\./.test(S.flagError.sw) && /boom/.test(S.flagError.sw) && /data-sb-act="retry-all"/.test(S.flagError.simple),
  'flag error: said, with its message and Try again');
S.listError = both('list error', { state: { listError: 'nope' } });
ok(/Could not load your Shared Brain connections\./.test(S.listError.sw) && /data-sb-act="retry-list"/.test(S.listError.simple), 'list error: said, with Try again');
S.off = both('flag off', { state: { enabled: false }, connections: [] });
ok(/Turn on Shared Brain and join…/.test(S.off.sw) && /id="sbp-join"/.test(S.off.simple), 'flag off: Join turns it on in the same press (P5-D8)');
ok(!/btn-sb-enable/.test(S.off.simple + S.off.pro), '…and the install toggle itself (#btn-sb-enable) is still not drawn on the tab');
S.none = both('in none', { connections: [base], domain: 'notes' });
ok(/This domain isn’t part of a Shared Brain/.test(S.none.sw) && /draws on Articles and Work/.test(S.none.sw),
  'in none: says so, and names the domains this install\'s brains draw on (display names)', S.none.sw);
ok(/Join with an invite…/.test(S.none.sw) && /Start a new Shared Brain…/.test(S.none.sw) && /Start a new Shared Brain…/.test(S.none.pw),
  'in none: Join, and Start in both modes (Simple quietly)');
ok(/Your shared brains/.test(S.none.pw) && !/Your shared brains/.test(S.none.sw), 'Pro lists your brains on the empty tab; Simple does not');
S.orphan = both('orphaned mirror', { connections: [base], domain: 'shared-gone' });
ok(/This mirror has no connection on this install\./.test(S.orphan.sw) && /Join with an invite…/.test(S.orphan.sw), 'an orphaned shared-* mirror says so and offers Join');
S.admin = both('new admin brain', { connections: [base], mirrorPages: null });
ok(/You have 33 pages ready to send\. You have not run a synthesis yet, so the shared wiki is empty until you do\./.test(S.admin.sw), 'admin: the ONE status sentence', S.admin.sw.slice(0, 300));
ok(/33 to send/.test(S.admin.sw) && /admin/.test(S.admin.sw) && /acme\/emerald/.test(S.admin.sw), 'admin: the identity row (role, "N to send", repo)');
S.member = both('member', { connections: [{ ...base, has_admin_token: false, pending_pages: 0, last_push_at: ago(30), last_contribution_at: ago(30), last_pull_at: ago(72) }] });
ok(!/Run synthesis|Admin token|Invite your group/.test(S.member.pw), 'a member sees no admin tools, in either mode');
const ro = { ...base, id: 'r1', has_admin_token: false, read_only: true, local_domains: [], pending_pages: null };
S.readOnly = both('read-only member on the mirror', { connections: [ro], domain: 'shared-emerald' });
ok(/Get the group’s updates/.test(S.readOnly.sw) && /data-sb-action="pull"/.test(S.readOnly.simple), 'read-only member, on the mirror: Pull is here (its one task)');
ok(!/data-sb-action="push-open"|synthesize-open/.test(S.readOnly.simple + S.readOnly.pro), '…and no Send, no synthesis');
ok(/data-sb-action="token-replace-open"/.test(S.readOnly.simple) && /data-sb-action="leave-open"/.test(S.readOnly.simple),
  '…Replace token and Leave are reachable from the mirror (no other page carries this brain)');
ok(!/Next steps/.test(S.readOnly.sw), '…and no checklist for a read-only member');
S.mirror = both('a contributor\'s mirror page', { connections: [base], domain: 'shared-emerald' });
ok(/This is the group’s shared wiki, read-only on this computer\. The shared wiki has 418 pages/.test(S.mirror.sw), 'the mirror page: its sentence from the local page count');
ok(!/data-sb-action="push-open"/.test(S.mirror.simple) && /data-sb-action="pull"/.test(S.mirror.simple), 'the mirror page carries Pull, not Send');
ok(Object.values(S).every((x) => x.simple !== x.pro || x === S.loading), '(control) Simple and Pro are different renders of the same states');

// ═════════════════════════════════════════════════════════════════════════
section('§B the never-hide list, in Simple');
{
  const s = S.admin.sw;
  ok(/Push summarises each page with Flash Lite 3\.5, which spends API credits: about \$0\.020–\$0\.12 for 33 pages\./.test(s),
    'the pages waiting and their price (D9), in Simple', s);
  const confirm = both('the push confirm', { connections: [base], cards: { c1: { pushConfirmOpen: true } } });
  ok(/Send 33 pages from Articles and Work\? Each is summarised with Flash Lite 3\.5 before it is sent — this spends API credits, about \$0\.020–\$0\.12 for 33 pages\. Nothing has been sent yet\./.test(confirm.sw),
    'the push confirm: question, model, price, "nothing has been sent yet"', confirm.sw);
  const okPush = both('a push outcome', { connections: [base], cards: { c1: { message: 'Pushed 33 pages.', error: false, lastAction: 'push' } } });
  ok(/Sent\. Pushed 33 pages\./.test(okPush.sw), 'a push outcome is a notice under Send');
  const msg = 'Error: GitHub didn’t accept the access token for this Shared Brain (behaviour test).';
  rememberErrorDetail(msg, 'pushDomain: GitHub PUT → 401: Bad credentials', 'github-token-rejected');
  const badPull = both('a pull error', { connections: [base], cards: { c1: { message: msg, error: true, lastAction: 'pull' } } });
  ok(/Pull did not finish\./.test(badPull.sw) && /Technical detail \(for support\): pushDomain: GitHub PUT → 401: Bad credentials \(code: github-token-rejected\)/.test(badPull.sw),
    'a pull error: the notice and its support line (detail + code)', badPull.sw);
  ok(/data-sb-token-input="c1"/.test(badPull.simple), '…and a token rejection opens Replace token in Simple');
  const synthOut = both('a synthesis outcome (both modes draw the synthesis row)', { connections: [base], cards: { c1: { message: 'Synthesis complete: 4 pages written.', error: false, lastAction: 'synthesize' } } });
  ok(/Synthesis finished\. Synthesis complete: 4 pages written\./.test(synthOut.sw), 'an admin outcome is shown in Simple too (pinned)');
  const skipped = both('skipped pages', { connections: [{ ...base, permanent_skip: ['concepts/retry-storm.md'] }] });
  ok(/Skipped pages 1 page skipped after repeated failures: concepts\/retry-storm\.md Needs you/.test(skipped.sw) && /data-sb-action="unskip"/.test(skipped.simple),
    'skipped pages: the row with Retry on next push', skipped.sw);
  const rejected = both('a rejected token', { connections: [base], cards: { c1: { tokenCheck: { kind: 'rejected', message: 'GitHub rejected the stored token. That is what an EXPIRED fine-grained token looks like.', detail: 'listMembers: … 401', code: 'github-token-rejected' } } } });
  ok(/GitHub rejected the stored token\./.test(rejected.sw) && /Technical detail \(for support\): listMembers: … 401 \(code: github-token-rejected\)/.test(rejected.sw),
    'a failing token check is a notice with its support line (detail + code)', rejected.sw);
  ok(/data-sb-token-input="c1"/.test(rejected.simple), '…and Replace token opens under it');
  const passed = both('a passing token check', { connections: [base], cards: { c1: { tokenCheck: { kind: 'ok', message: 'The stored token reached acme/emerald just now.' } } } });
  ok(!/kit-notice-error|kit-notice-attention/.test(passed.simple) && /Checked just now: it works/.test(passed.sw), 'a passing check is no notice: the row says it works');
  ok(/When the token expires, Push and Pull stop working, and GitHub sends no warning\./.test(S.admin.sw), 'the token\'s expiry consequence is printed, unfolded');
  const held = both('another write running', { connections: [base], busy: ['shared-emerald'] });
  ok(/Another write is already running\./.test(held.sw) && /aria-disabled="true" data-sb-action="pull"|data-sb-action="pull"[^>]*aria-disabled="true"/.test(held.simple),
    'another write running: said, and Pull is aria-disabled (focus stays on it)', held.simple.match(/<button[^>]*data-sb-action="pull"[^>]*>/));
  const leave = both('the leave confirm', { connections: [base], cards: { c1: { leaveConfirmOpen: true } } });
  ok(/Leave Emerald Shield\?/.test(leave.sw) && /33 pages not yet pushed stay unpushed/.test(leave.sw) && /your admin token is removed from this computer/.test(leave.sw),
    'Leave\'s consequences are on the confirm, in Simple', leave.sw);
  const once = both('the shown-once admin token', { connections: [base], cards: { c1: { shownAdminToken: 'sbat_SHOWN_ONCE_value_123' } } });
  ok(/sbat_SHOWN_ONCE_value_123/.test(once.sw) && /shown once/.test(once.sw), 'the shown-once admin token, LOUD in Simple');
  const rot = both('the rotate confirm (opened in Pro)', { connections: [base], cards: { c1: { rotateConfirmOpen: true } } });
  ok(/Rotate the admin token\?/.test(rot.sw) && /id="sb-rotate-token-c1"/.test(rot.simple), 'the rotate confirm stays on screen in Simple (pinned)');
  const sb = sandbox();
  const acc = sb.box.absorbRevokeFrame(sb.box.freshRevokeAcc(), { type: 'done', result: { ok: true, summary: 'Revocation complete: river’s data was erased.', erasure_complete: true, marker_active: false, marker_cleared: true, audit_record: { at: 'x' } } });
  const outcome = sb.box.classifyRevokeOutcome(acc);
  const rv = both('a revoke outcome', { sb, connections: [base], cards: { c1: { revokeOutcome: outcome } } });
  ok(/Revocation complete: river’s data was erased\./.test(rv.sw), 'a revoke outcome, LOUD in Simple', rv.sw.slice(0, 500));
  const partialAcc = sb.box.absorbRevokeFrame(sb.box.freshRevokeAcc(), { type: 'error', message: 'x', result: { ok: false, partial: true, erasure_complete: false, summary: 'Erasure NOT confirmed: 2 pages failed.', pages_failed: ['a', 'b'] } });
  const rv2 = both('a partial revoke', { sb, connections: [base], cards: { c1: { revokeOutcome: sb.box.classifyRevokeOutcome(partialAcc) } } });
  ok(/Erasure NOT confirmed/.test(rv2.sw), '"Erasure NOT confirmed" is said in Simple', rv2.sw.slice(0, 400));
  const inv = both('the invite error', { connections: [base], cards: { c1: { inviteOpen: true, inviteError: 'The invite token could not be re-generated.' } } });
  ok(/The invite token could not be made\./.test(inv.sw), 'the invite error is said in Simple (no helper open, no Pro row)');
  const syn = both('a synthesis confirm opened in Pro', { connections: [base], cards: { c1: { synthesizeConfirmOpen: true } } });
  ok(/Run a synthesis now\?/.test(syn.sw) && /about \$0\.0005 for each such pair/.test(syn.sw), 'a synthesis confirm opened in Pro stays in Simple, with its price per pair');
  ok(/Next steps/.test(S.admin.sw) && /Next steps/.test(S.admin.pw), 'the checklist is drawn in both modes');
  const left = both('a Leave that finished', { connections: [], domain: 'articles', state: { leftOutcome: { label: 'Emerald Shield' } } });
  ok(/You left Emerald Shield\./.test(left.sw), 'Leave\'s outcome is said on the tab after the connection is gone');
}

// ═════════════════════════════════════════════════════════════════════════
section('§C words: no internal id, no "cohort" in Simple; Pro\'s members by name');
{
  const all = Object.values(S).map((x) => x.sw).join(' ');
  ok(!/\bfellow\b/i.test(all) && !/bf356d1e/.test(all), 'no "fellow" and no fellow id anywhere in Simple');
  ok(!/\bcohort\b/i.test(all), 'no "cohort" anywhere in Simple');
  const cohortMsg = both('a server message that says cohort', { connections: [base], cards: { c1: { message: 'Pushed to the cohort.', error: false, lastAction: 'push' } } });
  ok(/Pushed to the group\./.test(cohortMsg.sw) && !/cohort/i.test(cohortMsg.sw), 'a message that says "cohort" is shown as "group"');
  const members = { members: [{ fellow_id: FELLOW, pages: 3, short_id: 'bf356d1e' }, { fellow_id: 'x', display_name: 'River', pages: 1, short_id: '3f9a2c11' }, { fellow_id: 'y', pages: 2, short_id: '9e8d7c66' }], selfFellowId: FELLOW };
  const p = render({ pro: true, connections: [base], cards: { c1: { cohort: members } } });
  const pw = words(p.html);
  ok(/Members/.test(pw) && /\byou\b/.test(pw) && /River/.test(pw) && /Unnamed member/.test(pw), 'Pro: members by name — "you", River, "Unnamed member"');
  ok(!/bf356d1e/.test(pw), '…and never your own id');
  ok((p.html.match(/data-sb-revoke-member=/g) || []).length === 2, 'the admin gets Revoke… per member, never for "you"');
  const pm = render({ pro: true, connections: [{ ...base, has_admin_token: false }], cards: { c1: { cohort: members } } });
  ok(!/data-sb-revoke-member/.test(pm.html), 'a member gets no Revoke…');
  ok(/To send/.test(pw) && /Contributors/.test(pw) && /Your share/.test(pw) && /50%/.test(pw), 'Pro\'s figure strip: To send · Skipped · Contributors · Your share (50%) · Mirror · Synthesis');
}

// ═════════════════════════════════════════════════════════════════════════
section('§D the shown-once token survives a Pro toggle and a re-point; admin tools are Pro\'s');
{
  const sb = sandbox();
  const first = render({ sb, connections: [base], cards: { c1: { shownAdminToken: 'sbat_KEEP_ME_1234567890' } } }).html;
  sb.env.pro = true;
  const afterPro = sb.box.renderSharedTab();
  sb.env.pro = false;
  const afterBack = sb.box.renderSharedTab();
  ok([first, afterPro, afterBack].every((h) => /sbat_KEEP_ME_1234567890/.test(h)), 'Simple → Pro → Simple: the shown-once token is on screen every time');
  // A tab switch or a domain switch re-points the SAME mount (the domain
  // page's mount token): the panel keeps its state.
  const renders = sb.env.renders;
  sb.box.mountSharedSection({ closest: () => null, contains: () => false, querySelectorAll: () => [] }, { domain: 'work', token: 7 });
  ok(sb.env.renders === renders + 1 && sb.box.ensureCard('c1').shownAdminToken === 'sbat_KEEP_ME_1234567890',
    'a re-point (same mount token) re-renders and KEEPS the card state — the token survives');
  sb.box.setDomain('articles');
  ok(/sbat_KEEP_ME_1234567890/.test(sb.box.renderSharedTab()), '…and is drawn again on the domain it was minted on');
  // v4.7.0 pre-audit: RETIRED by name — "P5-D7: Run synthesis is Pro's
  // (Simple names it and offers Turn on Pro)". The owner decided (2026-11-29):
  // Run synthesis is the admin's in BOTH modes.
  const simpleRows = (S.admin.simple.match(/data-sb-item="([a-z]+)"/g) || []).map((x) => x.slice(14, -1));
  ok(simpleRows.join() === 'leaves,send,synth,pull,token,leave',
    'owner decision: Simple\'s admin rows carry Run synthesis right after Send', simpleRows.join());
  const synthRow = (S.admin.simple.match(/<div class="sbp-item" data-sb-item="synth">[\s\S]*?<\/div>\s*<div class="sbp-item"/) || [''])[0];
  ok(/data-sb-action="synthesize-open"/.test(synthRow) && /Run synthesis…/.test(synthRow) && /about \$0\.0005 for each such pair/.test(words(synthRow)),
    '…with its button and its per-pair price, in Simple', words(synthRow));
  ok(/data-sb-step="synth"[\s\S]*?data-sb-action="synthesize-open"[\s\S]*?<\/li>/.test(S.admin.simple) && !/data-sb-act="pro-on"[^>]*>Turn on Pro ›<\/button><\/li>/.test(S.admin.simple),
    '…and the checklist\'s step 3 runs it in Simple (no Turn on Pro there)');
  ok(!/Rotate admin token…|Show invite token|data-sb-revoke-member/.test(S.admin.simple) && /Rotate admin token…/.test(S.admin.pro),
    'rotate, the invite token row and Revoke stay in Pro');
  const synSimple = render({ connections: [base], cards: { c1: { synthesizeConfirmOpen: true } }, pro: false });
  ok(/<div class="sbp-item" data-sb-item="synth">[\s\S]*?sbp-confirm[\s\S]*?Run a synthesis now\?/.test(synSimple.html)
    && (synSimple.html.match(/sbp-confirm/g) || []).length === 1,
    'Simple: the synthesis confirm opens under the Run synthesis row, once');
  const synOutS = render({ connections: [base], cards: { c1: { message: 'Synthesis complete: 4 pages written.', error: false, lastAction: 'synthesize' } }, pro: false });
  ok(/data-sb-item="synth">[\s\S]*?Synthesis finished\./.test(synOutS.html), 'Simple: a synthesis outcome sits under its row');
  const synErrS = render({ connections: [base], cards: { c1: { message: 'Synthesis failed: the provider refused.', error: true, lastAction: 'synthesize' } }, pro: false });
  ok(/data-sb-item="synth">[\s\S]*?Synthesis did not finish\./.test(synErrS.html), 'Simple: a synthesis error sits under its row');
  // REVIEW-screen-v470 item 2: both Send buttons open the SAME confirm in the
  // same place (under the Send row); the checklist's is the primary one.
  const stepSend = (S.admin.simple.match(/<li[^>]*data-sb-step="send"[\s\S]*?<\/li>/) || [''])[0];
  const rowSend = (S.admin.simple.match(/<div class="sbp-item" data-sb-item="send">[\s\S]*?kit-row-act[^>]*>/) || [''])[0];
  ok(/btn-primary[^>]*data-sb-action="push-open"/.test(stepSend) && /btn-secondary kit-row-act[^>]*data-sb-action="push-open"/.test(rowSend),
    'the checklist\'s Send… is primary, the row\'s secondary, and both press push-open');
  const pc = render({ connections: [base], cards: { c1: { pushConfirmOpen: true } }, pro: false });
  ok((pc.html.match(/sbp-confirm/g) || []).length === 1 && /data-sb-item="send">[\s\S]*?sbp-confirm/.test(pc.html) && !/data-sb-step="send"[^]*?sbp-confirm[^]*?<\/li>/.test(pc.html.split('sbp-rows')[0]),
    '…ONE confirm, under the Send row, whichever opened it');
  {
    const fb = sandbox();
    const card = fb.box.ensureCard('c1');
    ok(fb.box.sbFocusAfterPress(card, 'c1', 'push-open', 'c1:step-send') === 'c1:push-cancel', 'opening from the checklist: focus to the confirm\'s Cancel');
    ok(fb.box.sbFocusAfterPress(card, 'c1', 'push-cancel', 'c1:push-cancel') === 'c1:step-send', '…Cancel gives focus back to the checklist\'s Send…');
    fb.box.sbFocusAfterPress(card, 'c1', 'push-open', 'c1:push-open');
    ok(fb.box.sbFocusAfterPress(card, 'c1', 'push-cancel', 'c1:push-cancel') === 'c1:push-open', '…and to the row\'s Send… when the row opened it');
    fb.box.sbFocusAfterPress(card, 'c1', 'synthesize-open', 'c1:step-synth');
    ok(fb.box.sbFocusAfterPress(card, 'c1', 'push-cancel', 'c1:push-cancel') === 'c1:push-open', 'CONTROL: a different confirm\'s opener is not used');
  }
  ok(/You are this brain’s admin\. Rotating the admin token, removing a member and the invite token’s details are in Pro/.test(S.admin.sw) && /data-sb-act="pro-on"/.test(S.admin.simple) && !/You are this brain’s admin\./.test(S.admin.pw),
    'Simple: one sentence naming the admin tools + Turn on Pro ›; Pro: the tools themselves');
  ok(/Rotate admin token…/.test(S.admin.pw) && /Invite token/.test(S.admin.pw) && /Run synthesis/.test(S.admin.pw), 'Pro\'s Admin card: Run synthesis, Invite token, Admin token');
}

// ═════════════════════════════════════════════════════════════════════════
section('§E Join / Start in place (P5-D8)');
{
  const on = sandbox();
  on.box.state = Object.assign(on.box.fresh(), { loading: false, enabled: true });
  await on.box.openSharedBrainFlow('join');
  ok(on.env.wizard.length === 1 && on.env.wizard[0].mode === 'join' && on.env.wizard[0].domain === 'articles' && !on.env.fetches.length,
    'flag on: Join opens the wizard at once, with this domain pre-ticked, and posts nothing');
  await on.box.openSharedBrainFlow('create');
  ok(on.env.wizard[1] && on.env.wizard[1].mode === 'create', 'Start opens the wizard in create mode');

  const off = sandbox();
  off.box.state = Object.assign(off.box.fresh(), { loading: false, enabled: false });
  off.env.fetchImpl = () => Promise.resolve(new Response(JSON.stringify({ enabled: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
  const p = off.box.openSharedBrainFlow('join');
  ok(off.box.state.flagFlow === 'join' && /Turning Shared Brain on…/.test(off.box.renderSharedTab()), 'flag off: the press says it is turning Shared Brain on');
  await p;
  ok(off.env.fetches[0] && off.env.fetches[0].url === '/api/sharedbrain/enable-flag' && off.env.fetches[0].method === 'POST',
    '…POSTs /enable-flag in the same press');
  ok(off.box.state.enabled === true && off.env.wizard.length === 1 && off.env.wizard[0].mode === 'join', '…then opens the wizard');

  const refused = sandbox();
  refused.box.state = Object.assign(refused.box.fresh(), { loading: false, enabled: false });
  refused.env.fetchImpl = () => Promise.resolve(new Response(JSON.stringify({ error: 'Could not write the settings file.' }), { status: 500, headers: { 'content-type': 'application/json' } }));
  await refused.box.openSharedBrainFlow('join');
  const rw = words(refused.box.renderSharedTab());
  ok(!refused.env.wizard.length && /Shared Brain could not be turned on\./.test(rw), 'a refusal: no wizard, and the tab says so', rw);

  // The domain page's "···" › Join / Start (views/domains.js onDomainMenu, REAL).
  const calls = [];
  const menu = new Function('openDomainTab', 'focusId', 'openSharedBrainFlow', 'openLifecycle', 'openProjectLifecycle', 'DOMAIN_TABS_ID',
    extract(DOM, 'onDomainMenu') + '\nreturn onDomainMenu;')(
    (id) => calls.push('tab:' + id), (id) => { calls.push('focus:' + id); return true; }, (k, o) => calls.push('flow:' + k + (o && o.domain ? ':' + o.domain : '')), () => {}, () => {}, 'dmt');
  menu('join-shared', { slug: 'notes' });
  ok(calls.join() === 'tab:shared,focus:dmt-tab-shared,flow:join:notes', '"···" › Join a Shared Brain…: opens the tab, focuses it, opens the wizard IN PLACE (B-SB1), naming the domain on screen', calls.join());
  calls.length = 0;
  menu('start-shared', { slug: 'notes' });
  ok(calls.join() === 'tab:shared,focus:dmt-tab-shared,flow:create:notes', '"···" › Start a new Shared Brain…: the same, in create mode', calls.join());

  // The named domain is what the wizard pre-ticks, even when the hosted
  // section still points at another domain or is not a section at all.
  const named = sandbox();
  named.box.state = Object.assign(named.box.fresh(), { loading: false, enabled: true });
  named.box.setDomain('articles');
  await named.box.openSharedBrainFlow('join', { domain: 'notes' });
  ok(named.env.wizard[0] && named.env.wizard[0].domain === 'notes', 'Join from "···" pre-ticks the domain it names (not the section\'s)', JSON.stringify(named.env.wizard));
  named.box.host.mode = 'view';
  await named.box.openSharedBrainFlow('join', { domain: 'notes' });
  ok(named.env.wizard[1] && named.env.wizard[1].domain === 'notes', '…also when the panel is not hosted as a section');
  await named.box.openSharedBrainFlow('join');
  ok(named.env.wizard[2] && named.env.wizard[2].domain === undefined, 'CONTROL: the full view, naming nothing, pre-ticks nothing');
}

// ═════════════════════════════════════════════════════════════════════════
section('§F D9 fetch, Pro\'s members, busy controls, focus keys');
{
  const sb = sandbox();
  sb.box.state = Object.assign(sb.box.fresh(), { loading: false, enabled: true, connections: [base] });
  sb.box.renderSharedTab();
  sb.box.renderSharedTab();
  await new Promise((r) => setTimeout(r, 0));
  const est = sb.env.fetches.filter((f) => /\/api\/sharedbrain\/estimate\?pages=33$/.test(f.url));
  ok(est.length === 1, 'the estimate is asked ONCE for a pending count, however often the tab paints', sb.env.fetches.map((f) => f.url).join());
  sb.box.state.connections = [{ ...base, pending_pages: 5 }];
  sb.box.renderSharedTab();
  await new Promise((r) => setTimeout(r, 0));
  ok(sb.env.fetches.some((f) => /pages=5$/.test(f.url)), '…and again when the count changes');
  ok(!sb.env.fetches.some((f) => /api\.github|\/members/.test(f.url)), 'Simple never reads the members (no GitHub call)');
  sb.env.pro = true;
  sb.box.renderSharedTab();
  await new Promise((r) => setTimeout(r, 0));
  ok(sb.env.cohortLoads.join() === 'c1', 'Pro reads the members once the tab is shown');
  const hidden = sandbox();
  hidden.box.host.el = { closest: () => ({ hidden: true }), contains: () => false, querySelectorAll: () => [] };
  hidden.box.state = Object.assign(hidden.box.fresh(), { loading: false, enabled: true, connections: [base] });
  hidden.env.pro = true;
  hidden.box.renderSharedTab();
  await new Promise((r) => setTimeout(r, 0));
  ok(hidden.env.cohortLoads.length === 0, '…never while the tab is hidden');
  const busy = render({ connections: [base], cards: { c1: { acting: 'push', message: 'Processing concepts/x.md (3/33)' } } });
  ok(/data-sb-action="push-open"[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-sb-action="push-open"/.test(busy.html.replace(/data-sb-key="[^"]*" /g, '')) || /<button[^>]*data-sb-action="push-open"[^>]*aria-disabled="true"/.test(busy.html),
    'while a push runs, Send is aria-disabled (not disabled: focus stays on it)');
  ok(/Sending…/.test(words(busy.html)) && /Processing concepts\/x\.md \(3\/33\)/.test(words(busy.html)) && /data-status="working"/.test(busy.html), '…says Sending…, with the progress line and a Working chip');
  ok(busy.box.sbFocusAfter('c1', 'push-open') === 'c1:push-cancel' && busy.box.sbFocusAfter('c1', 'push-confirm') === 'c1:push-open'
    && busy.box.sbFocusAfter('c1', 'leave-open') === 'c1:leave-cancel', 'a press names where focus goes next: Cancel on a confirm, the row\'s action after it');
  ok(busy.box.sbLastActionOf('push-confirm') === 'push' && busy.box.sbLastActionOf('push-open') === null && busy.box.sbLastActionOf('token-copy') === 'rotate',
    'opening a confirm does not move the last outcome; running one does');
  const keys = [...render({ connections: [base] }).html.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
  // Turn on Pro › leaves with Pro on: its press moves focus to the tab itself.
  const keyless = keys.filter((b) => !/data-sb-key=|id="sbp-|id="btn-sb-|class="tx-vh-|data-kit-row-open|aria-expanded|kit-why|tx-info|data-sb-act="pro-on"/.test(b));
  ok(keyless.length === 0, 'every button on the tab carries a focus key (or an id)', keyless.join('\n'));
  const inv = sandbox();
  inv.box.state = Object.assign(inv.box.fresh(), { loading: false, enabled: true, connections: [base] });
  inv.box.onTabAct(7, 'c1', 'invite-helper', null);
  ok(inv.env.ls.get('curator-sb-invite-step:c1') === '1' && inv.env.invites.join() === 'c1', 'opening the invite helper marks step 2 (this computer) and derives the invite token');
  ok(/data-sb-step="invite"[^>]*>[^]*?✓/.test(inv.box.renderSharedTab()), '…and the step ticks');
}

// ═════════════════════════════════════════════════════════════════════════
section('§G the guards, proven');
{
  const planted = S.admin.pro.replace('<div class="sbp" data-sb-mode="pro">', '<div class="sbp" data-sb-mode="pro">' + notice({ tone: 'attention', title: 'A planted Pro-only warning.' }));
  ok(pageParityFaults({ simpleTabs: { shared: S.admin.simple }, proTabs: { shared: planted } }).length === 1,
    'CONTROL: a warning drawn only in Pro IS a parity fault (the guard can fail)');
  const hiddenCost = S.admin.simple.replace(/<p class="sbp-line sbp-rowline" data-never-pro>Push summarises[^<]*<\/p>/, '');
  ok(hiddenCost !== S.admin.simple && pageParityFaults({ simpleTabs: { shared: hiddenCost }, proTabs: { shared: S.admin.pro } }).length > 0,
    'CONTROL: Simple without the Send cost line IS a fault (the cost is never-hide)');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
