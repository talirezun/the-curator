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
    pro: false, busy: new Set(), mirrorPages: 418, fetches: [], renders: 0, cohortLoads: [], wizard: [], ls: new Map(), invites: [], copies: [],
    describe: (s) => ({ slot: ({ articles: 3, 'shared-silver': 9, notes: 5 })[s] || null, pages: s === 'shared-silver' ? env.mirrorPages : null,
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
    copyInviteToken: (t, id) => { env.copies.push(id); },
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
  id: 'c1', label: 'Silver Harbor', storage_type: 'github', github_repo_owner: 'acme', github_repo_name: 'silver',
  github_branch: 'main', shared_domain: 'silver', shared_brain_slug: 'silver', local_domains: ['articles', 'work'],
  has_admin_token: true, read_only: false, pending_pages: 33, pending_retry_pages: 0, permanent_skip: [],
  last_push_at: null, last_pull_at: null, last_synthesis_at: null, fellow_id: FELLOW, data_handling_terms: 'contributor_retains',
};
// v4.20.0: the token's one door (views/projects/doors.js), found by the lifted functions as a global.
globalThis.setupDoor = (await import('../src/public/next/views/projects/doors.js')).setupDoor;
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
S.orphan = both('orphaned read-only copy', { connections: [base], domain: 'shared-gone' });
ok(/This read-only copy has no connection in this copy of The Curator\./.test(S.orphan.sw) && /Join with an invite…/.test(S.orphan.sw), 'an orphaned shared-* read-only copy says so and offers Join');
S.admin = both('new admin brain', { connections: [base], mirrorPages: null });
ok(/You have 33 pages ready to send\. You have not combined yet, so the shared wiki is empty until you do\./.test(S.admin.sw), 'admin: the ONE status sentence', S.admin.sw.slice(0, 300));
ok(/33 to send/.test(S.admin.sw) && /admin/.test(S.admin.sw) && /acme\/silver/.test(S.admin.sw), 'admin: the identity row (role, "N to send", repo)');
S.member = both('member', { connections: [{ ...base, has_admin_token: false, pending_pages: 0, last_push_at: ago(30), last_contribution_at: ago(30), last_pull_at: ago(72) }] });
ok(!/Combine…|data-sb-item="synth"|Admin token|Invite your group/.test(S.member.pw), 'a member sees no admin tools, in either mode');
const ro = { ...base, id: 'r1', has_admin_token: false, read_only: true, local_domains: [], pending_pages: null };
S.readOnly = both('read-only member on the read-only copy', { connections: [ro], domain: 'shared-silver' });
ok(/Get the group’s updates/.test(S.readOnly.sw) && /data-sb-action="pull"/.test(S.readOnly.simple), 'read-only member, on the read-only copy: Get updates is here (its one task)');
ok(!/data-sb-action="push-open"|synthesize-open/.test(S.readOnly.simple + S.readOnly.pro), '…and no Send, no synthesis');
ok(/data-setup-door="[^"]*github-token[^"]*sb:r1/.test(S.readOnly.simple) && /data-sb-action="leave-open"/.test(S.readOnly.simple),
  '…the door to its GitHub token (v4.20.0) and Leave are reachable from the read-only copy (no other page carries this brain)');
ok(!/Next steps/.test(S.readOnly.sw), '…and no checklist for a read-only member');
S.mirror = both('a member\'s read-only copy page', { connections: [base], domain: 'shared-silver' });
ok(/This is the group’s shared wiki, read-only on this computer\. The shared wiki has 418 pages/.test(S.mirror.sw), 'the read-only copy page: its sentence from the local page count');
ok(!/data-sb-action="push-open"/.test(S.mirror.simple) && /data-sb-action="pull"/.test(S.mirror.simple), 'the read-only copy page carries Get updates, not Send');
ok(Object.values(S).every((x) => x.simple !== x.pro || x === S.loading), '(control) Simple and Pro are different renders of the same states');

// ═════════════════════════════════════════════════════════════════════════
section('§B the never-hide list, in Simple');
{
  const s = S.admin.sw;
  ok(/Send summarises each page with Flash Lite 3\.5, which spends API credits: about \$0\.020–\$0\.12 for 33 pages\./.test(s),
    'the pages waiting and their price (D9), in Simple', s);
  const confirm = both('the push confirm', { connections: [base], cards: { c1: { pushConfirmOpen: true } } });
  ok(/Send 33 pages from Articles and Work\? Each is summarised with Flash Lite 3\.5 before it is sent — this spends API credits, about \$0\.020–\$0\.12 for 33 pages\. Nothing has been sent yet\./.test(confirm.sw),
    'the push confirm: question, model, price, "nothing has been sent yet"', confirm.sw);
  const okPush = both('a push outcome', { connections: [base], cards: { c1: { message: 'Pushed 33 pages.', error: false, lastAction: 'push' } } });
  ok(/Sent\. Pushed 33 pages\./.test(okPush.sw), 'a push outcome is a notice under Send');
  const msg = 'Error: GitHub didn’t accept the GitHub token for this Shared Brain (behaviour test).';
  rememberErrorDetail(msg, 'pushDomain: GitHub PUT → 401: Bad credentials', 'github-token-rejected');
  const badPull = both('a pull error', { connections: [base], cards: { c1: { message: msg, error: true, lastAction: 'pull' } } });
  ok(/Get updates did not finish\./.test(badPull.sw) && /Technical detail \(for support\): pushDomain: GitHub PUT → 401: Bad credentials \(code: github-token-rejected\)/.test(badPull.sw),
    'a pull error: the notice and its support line (detail + code)', badPull.sw);
  ok(/data-setup-door="[^"]*sb:c1[^>]*>.*?Fix in Setup/.test(badPull.simple) && !/type="password"/.test(badPull.simple), '…and a token rejection has Fix in Setup in Simple, at that Shared Brain\'s row, and no field');
  const synthOut = both('a synthesis outcome (both modes draw the synthesis row)', { connections: [base], cards: { c1: { message: 'Combined: 4 pages written.', error: false, lastAction: 'synthesize' } } });
  ok(/Combined\. Combined: 4 pages written\./.test(synthOut.sw), 'an admin outcome is shown in Simple too (pinned)');
  const skipped = both('skipped pages', { connections: [{ ...base, permanent_skip: ['concepts/retry-storm.md'] }] });
  ok(/Skipped pages 1 page skipped after repeated failures: concepts\/retry-storm\.md Needs you/.test(skipped.sw) && /data-sb-action="unskip"/.test(skipped.simple),
    'skipped pages: the row with Retry on next send', skipped.sw);
  const rejected = both('a rejected token', { connections: [base], cards: { c1: { tokenCheck: { kind: 'rejected', message: 'GitHub rejected the stored token. That is what an EXPIRED fine-grained token looks like.', detail: 'listMembers: … 401', code: 'github-token-rejected' } } } });
  ok(/GitHub rejected the stored token\./.test(rejected.sw) && /Technical detail \(for support\): listMembers: … 401 \(code: github-token-rejected\)/.test(rejected.sw),
    'a failing token check is a notice with its support line (detail + code)', rejected.sw);
  ok(/data-setup-door="[^"]*sb:c1[^>]*>.*?Fix in Setup/.test(rejected.simple), '…and Fix in Setup stands under it');
  const passed = both('a passing token check', { connections: [base], cards: { c1: { tokenCheck: { kind: 'ok', message: 'The stored token reached acme/silver just now.' } } } });
  ok(!/kit-notice-error|kit-notice-attention/.test(passed.simple) && /Checked just now: it works/.test(passed.sw), 'a passing check is no notice: the row says it works');
  ok(/When the GitHub token ends, Send and Get updates stop\. Setup › GitHub access shows how long it still works\./.test(S.admin.sw) && !/GitHub sends no warning/.test(S.admin.sw), 'what the token\'s end means is printed, unfolded, and where its date stands (GitHub does send an email, so the old claim is gone)');
  const held = both('another write running', { connections: [base], busy: ['shared-silver'] });
  ok(/Another write is already running\./.test(held.sw) && /aria-disabled="true" data-sb-action="pull"|data-sb-action="pull"[^>]*aria-disabled="true"/.test(held.simple),
    'another write running: said, and Get updates is aria-disabled (focus stays on it)', held.simple.match(/<button[^>]*data-sb-action="pull"[^>]*>/));
  const leave = both('the leave confirm', { connections: [base], cards: { c1: { leaveConfirmOpen: true } } });
  ok(/Leave Silver Harbor\?/.test(leave.sw) && /33 pages not yet sent stay unsent/.test(leave.sw) && /your admin code is removed from this computer/.test(leave.sw),
    'Leave\'s consequences are on the confirm, in Simple', leave.sw);
  const once = both('the shown-once admin code', { connections: [base], cards: { c1: { shownAdminToken: 'sbat_SHOWN_ONCE_value_123' } } });
  ok(/sbat_SHOWN_ONCE_value_123/.test(once.sw) && /shown once/.test(once.sw), 'the shown-once admin code, LOUD in Simple');
  const rot = both('the rotate confirm (opened in Pro)', { connections: [base], cards: { c1: { rotateConfirmOpen: true } } });
  ok(/Rotate the admin code\?/.test(rot.sw) && /id="sb-rotate-token-c1"/.test(rot.simple), 'the rotate confirm stays on screen in Simple (pinned)');
  const sb = sandbox();
  const acc = sb.box.absorbRevokeFrame(sb.box.freshRevokeAcc(), { type: 'done', result: { ok: true, summary: 'Revocation complete: river’s data was erased.', erasure_complete: true, marker_active: false, marker_cleared: true, audit_record: { at: 'x' } } });
  const outcome = sb.box.classifyRevokeOutcome(acc);
  const rv = both('a revoke outcome', { sb, connections: [base], cards: { c1: { revokeOutcome: outcome } } });
  ok(/Revocation complete: river’s data was erased\./.test(rv.sw), 'a revoke outcome, LOUD in Simple', rv.sw.slice(0, 500));
  const partialAcc = sb.box.absorbRevokeFrame(sb.box.freshRevokeAcc(), { type: 'error', message: 'x', result: { ok: false, partial: true, erasure_complete: false, summary: 'Erasure NOT confirmed: 2 pages failed.', pages_failed: ['a', 'b'] } });
  const rv2 = both('a partial revoke', { sb, connections: [base], cards: { c1: { revokeOutcome: sb.box.classifyRevokeOutcome(partialAcc) } } });
  ok(/Erasure NOT confirmed/.test(rv2.sw), '"Erasure NOT confirmed" is said in Simple', rv2.sw.slice(0, 400));
  const inv = both('the invite error', { connections: [base], cards: { c1: { inviteOpen: true, inviteError: 'The invite code could not be re-generated.' } } });
  ok(/The invite code could not be made\./.test(inv.sw), 'the invite error is said in Simple (no helper open, no Pro row)');
  const syn = both('a synthesis confirm opened in Pro', { connections: [base], cards: { c1: { synthesizeConfirmOpen: true } } });
  // Fix round, audit M5 (c7): the old pin read the price anywhere in Simple —
  // the Run synthesis ROW says it too, so a confirm that lost its price stayed
  // green. RETIRED by name: "a synthesis confirm opened in Pro stays in
  // Simple, with its price per pair". The cost (nothing since v4.22.0) is read INSIDE the confirm.
  const synConfirm = (syn.simple.match(/<div class="sbp-frame sbp-confirm"[\s\S]*?<\/div><\/div>/) || [''])[0];
  // Merge leftover b (2026-12-03): the confirm asks in Team's brain's words.
  ok(/Combine the new sends now\?/.test(words(synConfirm)) && /It is free: no AI is asked\. .*both, with who said each/.test(words(synConfirm)),
    'a synthesis confirm opened in Pro stays in Simple, and the CONFIRM itself says that it is free and what a disagreement becomes', words(synConfirm));
  ok(/Next steps/.test(S.admin.sw) && /Next steps/.test(S.admin.pw), 'the checklist is drawn in both modes');
  const left = both('a Leave that finished', { connections: [], domain: 'articles', state: { leftOutcome: { label: 'Silver Harbor' } } });
  ok(/You left Silver Harbor\./.test(left.sw), 'Leave\'s outcome is said on the tab after the connection is gone');
}

// ═════════════════════════════════════════════════════════════════════════
section('§C words: no internal id, no "cohort" in Simple; Pro\'s members by name');
{
  const all = Object.values(S).map((x) => x.sw).join(' ');
  ok(!/\bfellow\b/i.test(all) && !/bf356d1e/.test(all), 'no "fellow" and no fellow id anywhere in Simple');
  ok(!/\bcohort\b/i.test(all), 'no "cohort" anywhere in Simple');
  const cohortMsg = both('a server message that says group', { connections: [base], cards: { c1: { message: 'Pushed to the group.', error: false, lastAction: 'push' } } });
  ok(/Pushed to the group\./.test(cohortMsg.sw) && !/cohort/i.test(cohortMsg.sw), 'a message that says "cohort" is shown as "group"');
  const members = { members: [{ fellow_id: FELLOW, pages: 3, short_id: 'bf356d1e' }, { fellow_id: 'x', display_name: 'River', pages: 1, short_id: '3f9a2c11' }, { fellow_id: 'y', pages: 2, short_id: '9e8d7c66' }], selfFellowId: FELLOW };
  const p = render({ pro: true, connections: [base], cards: { c1: { cohort: members } } });
  const pw = words(p.html);
  ok(/Members/.test(pw) && /\byou\b/.test(pw) && /River/.test(pw) && /Unnamed member/.test(pw), 'Pro: members by name — "you", River, "Unnamed member"');
  ok(!/bf356d1e/.test(pw), '…and never your own id');
  ok((p.html.match(/data-sb-revoke-member=/g) || []).length === 2, 'the admin gets Revoke… per member, never for "you"');
  const pm = render({ pro: true, connections: [{ ...base, has_admin_token: false }], cards: { c1: { cohort: members } } });
  ok(!/data-sb-revoke-member/.test(pm.html), 'a member gets no Revoke…');
  ok(/To send/.test(pw) && /Members/.test(pw) && /Your share/.test(pw) && /50%/.test(pw), 'Pro\'s figure strip: To send · Skipped · Members · Your share (50%) · Your copy · Combine');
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
  // Owner decision 2026-11-30 (fix round): RETIRED by name — "owner decision:
  // Simple's admin rows carry Run synthesis right after Send" (its row list
  // had no Invite someone).
  ok(simpleRows.join() === 'leaves,send,synth,invite,pull,token,leave',
    'owner decisions: Simple\'s admin rows carry Combine and Invite someone right after Send', simpleRows.join());
  const synthRow = (S.admin.simple.match(/<div class="sbp-item" data-sb-item="synth">[\s\S]*?<\/div>\s*<div class="sbp-item"/) || [''])[0];
  ok(/data-sb-action="synthesize-open"/.test(synthRow) && /Combine…/.test(synthRow) && /It is free: no AI is asked/.test(words(synthRow)),
    '…with its button and what it costs (nothing), in Simple', words(synthRow));
  ok(/data-sb-step="synth"[\s\S]*?data-sb-action="synthesize-open"[\s\S]*?<\/li>/.test(S.admin.simple) && !/data-sb-act="pro-on"[^>]*>Turn on Pro ›<\/button><\/li>/.test(S.admin.simple),
    '…and the checklist\'s step 3 runs it in Simple (no Turn on Pro there)');
  // Fix round: RETIRED by name — "rotate, the invite token row and Revoke
  // stay in Pro" (owner, 2026-11-30: inviting is in both modes).
  ok(!/Rotate admin token…|data-sb-revoke-member/.test(S.admin.simple) && /Rotate admin code…/.test(S.admin.pro),
    'rotate and Revoke stay in Pro');
  const synSimple = render({ connections: [base], cards: { c1: { synthesizeConfirmOpen: true } }, pro: false });
  ok(/<div class="sbp-item" data-sb-item="synth">[\s\S]*?sbp-confirm[\s\S]*?Combine the new sends now\?/.test(synSimple.html)
    && (synSimple.html.match(/sbp-confirm/g) || []).length === 1,
    'Simple: the synthesis confirm opens under the Combine row, once');
  const synOutS = render({ connections: [base], cards: { c1: { message: 'Combined: 4 pages written.', error: false, lastAction: 'synthesize' } }, pro: false });
  ok(/data-sb-item="synth">[\s\S]*?Combined\./.test(synOutS.html), 'Simple: a synthesis outcome sits under its row');
  const synErrS = render({ connections: [base], cards: { c1: { message: 'Combine failed: the provider refused.', error: true, lastAction: 'synthesize' } }, pro: false });
  ok(/data-sb-item="synth">[\s\S]*?Combine did not finish\./.test(synErrS.html), 'Simple: a synthesis error sits under its row');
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
  // Fix round: RETIRED by name — "Simple: one sentence naming the admin tools
  // + Turn on Pro ›; Pro: the tools themselves" and "Pro's Admin card: Run
  // synthesis, Invite token, Admin token" (the owner's 2026-11-30 words).
  ok(/You are this brain’s admin\. Rotating the admin code and removing a member are in Pro\./.test(S.admin.sw) && /data-sb-act="pro-on"/.test(S.admin.simple) && !/You are this brain’s admin\./.test(S.admin.pw),
    'Simple: the owner\'s sentence (rotate and remove are Pro\'s) + Turn on Pro ›; Pro: the tools themselves');
  ok(/Rotate admin code…/.test(S.admin.pw) && /Invite someone/.test(S.admin.pw) && /Combine/.test(S.admin.pw) && !/Show invite code/.test(S.admin.pw),
    'Pro\'s Admin card: Combine, Invite someone, Admin code (one invite door, the same as Simple\'s)');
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
  // Integration (2026-12-02): the domain page no longer hosts the Shared
  // Brain; "···" › Join / Start open Team's brain's Start or join drawer on
  // that door (goToTeamBrain). Retired by name: "…opens the Shared Brain
  // panel, then the wizard IN PLACE" and "…the same, in create mode".
  const menu = new Function('openDomainDetail', 'focusId', 'focusOffBody', 'goToTeamBrain', 'openLifecycle', 'openProjectLifecycle', 'DOMAIN_TABS_ID', 'sharedBrainOfDomain',
    extract(DOM, 'onDomainMenu') + '\nreturn onDomainMenu;')(
    (id) => calls.push('detail:' + id), (id) => { calls.push('focus:' + id); return true; }, () => {}, (id, o) => calls.push('team:' + (id || '') + (o ? ':' + o.drawer + ':' + o.chosen + (o.domain ? ':' + o.domain : '') : '')), () => {}, () => {}, 'dmt', () => 'c9');
  menu('join-shared', { slug: 'notes' });
  ok(calls.join() === 'team::start-join:join:notes', '"···" › Join a Shared Brain…: Team\'s brain, its Start or join drawer on the Join door, carrying the domain (to pre-tick it)', calls.join());
  calls.length = 0;
  menu('start-shared', { slug: 'notes' });
  ok(calls.join() === 'team::start-join:start:notes', '"···" › Start a new Shared Brain…: the same drawer on the Start door, carrying the domain', calls.join());
  calls.length = 0;
  menu('shared', { slug: 'notes' });
  ok(calls.join() === 'team:c9', '"···" › Shared Brain…: the domain\'s Shared Brain page in Team\'s brain', calls.join());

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
  ok(busy.box.sbFocusAfter('c1', 'rotate-open') === 'c1:rotate-cancel' && busy.box.sbFocusAfter('c1', 'rotate-confirm') === 'c1:rotate-open'
    && busy.box.sbFocusAfter('c1', 'revoke-run') === 'c1:revoke-close',
    'fix round: Rotate admin code… → its Cancel; Rotate admin code → Rotate admin code…; a revoke run → the panel\'s Close (never body, never the first row)');
  ok(busy.box.sbLastActionOf('push-confirm') === 'push' && busy.box.sbLastActionOf('push-open') === null && busy.box.sbLastActionOf('token-copy') === 'rotate',
    'opening a confirm does not move the last outcome; running one does');
  const keys = [...render({ connections: [base] }).html.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
  // Turn on Pro › leaves with Pro on: its press moves focus to the tab itself.
  const keyless = keys.filter((b) => !/data-sb-key=|id="sbp-|id="btn-sb-|id="sb-token-door-|class="tx-vh-|data-kit-row-open|aria-expanded|kit-why|tx-info|data-sb-act="pro-on"/.test(b));
  ok(keyless.length === 0, 'every button on the tab carries a focus key (or an id)', keyless.join('\n'));
  const inv = sandbox();
  inv.box.state = Object.assign(inv.box.fresh(), { loading: false, enabled: true, connections: [base] });
  // Owner decision 2026-11-30: RETIRED by name — "opening the invite helper
  // marks step 2 (this computer) and derives the invite token" and "…and the
  // step ticks". Copy ticks it, not opening.
  inv.box.onTabAct(7, 'c1', 'invite-helper', null);
  ok(!inv.env.ls.has('curator-sb-invite-step:c1') && inv.env.invites.join() === 'c1', 'opening the invite helper derives the invite code and does NOT tick step 2');
  ok(!/data-sb-step="invite" data-never-pro><span class="sbp-step-num" aria-hidden="true">✓/.test(inv.box.renderSharedTab()), '…the step stays open');
  inv.box.ensureCard('c1').inviteToken = 'sbi_TOKEN';
  inv.box.onTabAct(7, 'c1', 'invite-copy', null);
  // N5 (final round): the press copies; the tick waits for the clipboard.
  ok(inv.env.copies.join() === 'c1' && !inv.env.ls.has('curator-sb-invite-step:c1'), 'Copy invite code copies — and does not tick step 2 before the clipboard took it (N5)');
  // The REAL copyInviteToken, over a stood-in clipboard.
  const copyBox = (clip) => {
    const toasts = [];
    const fn = new Function('ensureCard', 'navigator', 'writeClipboard', 'answerCopy', 'copiedToast', 'isCurrentMount', 'render', 'localStorage',
      extract(SRC, 'SB_INVITED_KEY') + '\n' + extract(SRC, 'markInvited') + '\n' + extract(SRC, 'copyInviteToken') + '\nreturn copyInviteToken;');
    const copy = fn(inv.box.ensureCard, { clipboard: clip }, async (t) => { try { await clip.writeText(t); return true; } catch { return false; } }, () => {}, (t, c, connId, action) => { c.message = null; c.error = false; toasts.push(action); }, () => true, () => {},
      { getItem: (k) => (inv.env.ls.has(k) ? inv.env.ls.get(k) : null), setItem: (k, v) => { inv.env.ls.set(k, String(v)); } });
    return { copy, toasts };
  };
  const refused = copyBox({ writeText: () => Promise.reject(new Error('NotAllowedError')) });
  refused.copy(7, 'c1');
  await new Promise((r) => setTimeout(r, 0));
  ok(!inv.env.ls.has('curator-sb-invite-step:c1') && inv.box.ensureCard('c1').error === true && /copy it by hand/.test(inv.box.ensureCard('c1').message || ''),
    'N5: a refused clipboard leaves step 2 OPEN and says to copy the invite code by hand', JSON.stringify(inv.box.ensureCard('c1').message));
  ok(!/data-sb-step="invite" data-never-pro><span class="sbp-step-num" aria-hidden="true">✓/.test(inv.box.renderSharedTab()) && /copy it by hand/.test(words(inv.box.renderSharedTab())),
    '…the step stays open and the copy-by-hand line is on the tab');
  const noClip = copyBox(undefined);
  noClip.copy(7, 'c1');
  ok(!inv.env.ls.has('curator-sb-invite-step:c1'), 'N5: no clipboard at all — step 2 stays open');
  const took = copyBox({ writeText: () => Promise.resolve() });
  took.copy(7, 'c1');
  await new Promise((r) => setTimeout(r, 0));
  ok(inv.env.ls.get('curator-sb-invite-step:c1') === '1' && took.toasts.join() === 'invite-copy', 'Copy invite code that the clipboard took marks step 2 (this computer)');
  ok(/data-sb-step="invite" data-never-pro><span class="sbp-step-num" aria-hidden="true">✓/.test(inv.box.renderSharedTab()), '…and the step ticks');
}

// ═════════════════════════════════════════════════════════════════════════
section('§G the guards, proven');
{
  const planted = S.admin.pro.replace('<div class="sbp" data-sb-mode="pro">', '<div class="sbp" data-sb-mode="pro">' + notice({ tone: 'attention', title: 'A planted Pro-only warning.' }));
  ok(pageParityFaults({ simpleTabs: { shared: S.admin.simple }, proTabs: { shared: planted } }).length === 1,
    'CONTROL: a warning drawn only in Pro IS a parity fault (the guard can fail)');
  const hiddenCost = S.admin.simple.replace(/<p class="sbp-line sbp-rowline" data-never-pro>Send summarises[^<]*<\/p>/, '');
  ok(hiddenCost !== S.admin.simple && pageParityFaults({ simpleTabs: { shared: hiddenCost }, proTabs: { shared: S.admin.pro } }).length > 0,
    'CONTROL: Simple without the Send cost line IS a fault (the cost is never-hide)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§H the fix round (AUDIT-v4.7.0-candidate M1–M5, minors)');
{
  // ── M1: "Sent." only for a push that sent something ──────────────────────
  const none = render({ connections: [base], cards: { c1: { message: 'Send complete: 0 pages pushed, 23 will retry next time.', error: false, lastAction: 'push', pushedCount: 0, pushSkipped: 23 } } });
  const nw = words(none.html);
  ok(/Nothing was sent\. Send complete: 0 pages pushed, 23 will retry next time\./.test(nw) && !/\bSent\./.test(nw),
    'M1: a push whose every page failed says "Nothing was sent." — never "Sent."', nw.slice(0, 400));
  ok(/data-sb-item="send">[\s\S]*?kit-notice-attention/.test(none.html), '…as an attention notice under Send');
  const unchanged = render({ connections: [{ ...base, pending_pages: null }], cards: { c1: { message: 'Send complete: 0 pages pushed.', error: false, lastAction: 'push', pushedCount: 0, pushSkipped: 0 } } });
  ok(/Nothing new to send\./.test(words(unchanged.html)) && !/\bSent\./.test(words(unchanged.html)), 'M1: a push that found nothing changed says "Nothing new to send."');
  const sent = render({ connections: [base], cards: { c1: { message: 'Send complete: 5 pages pushed.', error: false, lastAction: 'push', pushedCount: 5 } } });
  ok(/Sent\. Send complete: 5 pages pushed\./.test(words(sent.html)), 'CONTROL: a push that sent pages says "Sent."');
  const watermark = both('a push that advanced only the watermark', { connections: [{ ...base, last_push_at: ago(1), last_contribution_at: null }] });
  ok(!/data-sb-step="send" data-never-pro><span class="sbp-step-num" aria-hidden="true">✓/.test(watermark.simple) && !/Everything you wrote has been sent/.test(watermark.sw),
    'M1: last_push_at alone ticks nothing and says nothing was sent (the REAL render)');

  // ── M2 (owner, 2026-11-30): Invite someone, permanent, both modes ─────────
  const done = { ...base, last_contribution_at: ago(3), last_synthesis_at: ago(2), last_pull_at: ago(1), pending_pages: 0 };
  const sbI = sandbox();
  sbI.env.ls.set('curator-sb-invite-step:c1', '1');
  const fin = both('a finished admin brain', { sb: sbI, connections: [done] });
  ok(!/Next steps/.test(fin.sw), '(the checklist has left)');
  ok(/data-sb-item="invite"/.test(fin.simple) && /data-sb-item="invite"/.test(fin.pro) && /Invite someone/.test(fin.sw) && /Invite someone/.test(fin.pw),
    'M2: "Invite someone" is a row in BOTH modes after the checklist is gone');
  const openI = both('the invite helper open from the row', { sb: sbI, connections: [done], cards: { c1: { inviteHelperOpen: true, inviteToken: 'sbi_PUBLIC_METADATA' } } });
  for (const [mode, h] of [['Simple', openI.simple], ['Pro', openI.pro]]) {
    const row = (h.match(/<div class="sbp-item" data-sb-item="invite">[\s\S]*?<\/section>/) || [''])[0];
    ok(/sbi_PUBLIC_METADATA/.test(row) && /data-sb-act="invite-copy"/.test(row) && /Add collaborators on GitHub/.test(words(row)) && /classic token/.test(words(row)),
      'M2 (' + mode + '): the helper opens UNDER the row — the invite code, Copy invite code, the Collaborators link, both token cases');
    ok((h.match(/class="sbp-frame sbp-invite"/g) || []).length === 1, 'M2 (' + mode + '): one helper, drawn once');
  }
  const withSecret = render({ sb: sbI, connections: [done], cards: { c1: { inviteHelperOpen: true, inviteToken: 'sbi_PUBLIC', shownAdminToken: null } }, pro: false });
  ok(!/sbat_/.test(withSecret.html) && /not your admin code/.test(words(withSecret.html)), 'M2: the invite row never shows an admin code, and says the invite code is not one');
  const legacy = render({ sb: sbI, connections: [{ ...done, data_handling_terms: undefined }], cards: { c1: { inviteHelperOpen: true, inviteToken: 'sbi_x' } }, pro: false });
  ok(/This invite uses the default terms\./.test(words(legacy.html)), 'M2: the default-terms caution is in the helper, in Simple too');
  ok(!/data-sb-item="invite"/.test(render({ connections: [{ ...base, has_admin_token: false }] }).html)
    && !/data-sb-item="invite"/.test(render({ connections: [{ ...base, storage_type: 'local' }] }).html),
    'CONTROL: a member, and a local-folder brain, get no invite row');
  {
    const t = sandbox();
    t.box.state = Object.assign(t.box.fresh(), { loading: false, enabled: true, connections: [done] });
    const rowBtn = { getAttribute: (k) => (k === 'data-sb-key' ? 'c1:invite-row' : null) };
    t.box.onTabAct(7, 'c1', 'invite-helper', rowBtn);
    ok(t.box.ensureCard('c1').inviteHelperOpen && !t.env.ls.has('curator-sb-invite-step:c1'), 'M2: the row\'s Invite… opens the helper (and does not tick)');
    t.box.onTabAct(7, 'c1', 'invite-helper', rowBtn);
    ok(!t.box.ensureCard('c1').inviteHelperOpen, '…and the same press closes it (aria-expanded)');
    ok(/data-sb-key="c1:invite-row" aria-expanded="false"/.test(t.box.renderSharedTab()), '…the row\'s button says whether the helper is open');
  }
  {
    const pm = sandbox();
    pm.box.state = Object.assign(pm.box.fresh(), { loading: false, enabled: true, connections: [base] });
    Object.assign(pm.box.ensureCard('c1'), { cohort: { members: [{ fellow_id: FELLOW }, { fellow_id: 'x' }], selfFellowId: FELLOW } });
    pm.env.pro = true;
    pm.box.renderSharedTab();
    pm.env.pro = false;
    ok(pm.env.ls.get('curator-sb-invite-step:c1') === '1' && /data-sb-step="invite" data-never-pro><span class="sbp-step-num" aria-hidden="true">✓/.test(pm.box.renderSharedTab()),
      'minor 5: a group of more than one, read in Pro, is remembered — Simple ticks step 2 too');
  }

  // ── a3: the revoke panel is pinned into Simple; minor 3: no id in it ─────
  const rm = { members: [{ fellow_id: FELLOW, short_id: 'bf356d1e', display_name: 'Ada', pages: 3 }, { fellow_id: 'dd44ee55-1', short_id: 'dd44ee55', pages: 1 }, { fellow_id: '3f9a-2', short_id: '3f9a2c11', display_name: 'River', pages: 2 }], selfFellowId: FELLOW };
  const rv = both('the revoke panel opened in Pro', { connections: [base], cards: { c1: { revokeOpen: true, revokeMembers: rm } } });
  ok(/id="sb-revoke-token-c1"/.test(rv.simple) && /Remove a member — irreversible/.test(rv.sw), 'a3: the revoke panel (typed confirm) stays on screen in Simple');
  const who = (h) => [...h.matchAll(/<span class="sb-member-who">([\s\S]*?)<\/span>/g)].map((m) => words(m[1])).join(' | ');
  ok(!/dd44ee55|3f9a2c11|bf356d1e|\bfellow\b/i.test(who(rv.simple)) && /River/.test(who(rv.simple)) && /Unnamed member/.test(who(rv.simple)),
    'minor 3: Simple names members — no short id, never "fellow"', who(rv.simple));
  ok(/River \(3f9a2c11…\)/.test(who(rv.pro)), '…Pro adds the short id (the confirmation code is typed from it)', who(rv.pro));

  // ── c5: a read-only member on a contributing domain never gets Send ──────
  const roC = both('a read-only member on a domain it lists', { connections: [{ ...base, has_admin_token: false, read_only: true }] });
  ok(!/data-sb-action="push-open"/.test(roC.simple + roC.pro) && !/Next steps/.test(roC.sw), 'c5: no Send and no checklist for a read-only member, even on a domain it lists');

  const busyRow = render({ connections: [base], cards: { c1: { acting: 'pull', message: 'Pulling…' } } });
  ok(/<button[^>]*kit-row-act[^>]*data-sb-action="push-open"[^>]*aria-disabled="true"/.test(busyRow.html)
    && /<li[^>]*data-sb-step="send"[\s\S]*?data-sb-action="push-open"[^>]*aria-disabled="true"/.test(busyRow.html),
    'while the connection is busy, BOTH Send… buttons (the row\'s and the checklist\'s) are aria-disabled');
  const helperErr = both('an invite error with the helper open', { connections: [base], cards: { c1: { inviteHelperOpen: true, inviteOpen: true, inviteError: 'The invite code could not be re-generated.' } } });
  ok(/data-sb-item="invite">[\s\S]*?class="sbp-frame sbp-invite"[\s\S]*?The invite code could not be made\./.test(helperErr.simple)
    && /The invite code could not be re-generated\./.test(helperErr.sw), 'the invite error is said INSIDE the open helper, in Simple too');

  // ── minor 1: nothing waiting — Send cannot run ──────────────────────────
  const zero = render({ connections: [{ ...base, pending_pages: 0 }] });
  ok(/<button[^>]*kit-row-act[^>]*data-sb-action="push-open"[^>]*aria-disabled="true"/.test(zero.html), 'minor 1: with 0 pages waiting the row\'s Send… is aria-disabled');
  ok(!/aria-disabled/.test((render({ connections: [base] }).html.match(/<button[^>]*kit-row-act[^>]*data-sb-action="push-open"[^>]*>/) || [''])[0]), 'CONTROL: with pages waiting it runs');

  // ── minor 7: the rotate outcome says it once; the admin's Synthesis tile ─
  const rot = render({ connections: [base], cards: { c1: { message: 'Admin code rotated. The previous token no longer works.', error: false, lastAction: 'rotate' } } });
  ok((words(rot.html).match(/Admin code rotated\./g) || []).length === 1 && /The previous token no longer works\./.test(words(rot.html)), 'minor 7: "Admin code rotated." is said once');
  ok(/Combine never you run it/.test(words(render({ pro: true, connections: [base] }).html)), 'minor 7: Pro\'s Combine tile tells the admin "you run it"');

  // ── minor 9: a pull of an empty collective leaves step 4 open ───────────
  const emptyPull = render({ connections: [{ ...base, last_contribution_at: ago(3), last_synthesis_at: ago(2), last_pull_at: ago(1) }], mirrorPages: 0 });
  ok(/data-sb-step="pull" data-never-pro><span class="sbp-step-num" aria-hidden="true">4/.test(emptyPull.html), 'minor 9: the read-only copy holds 0 pages after the pull — step 4 stays open');

  // ── minor 6: Simple can join or start another brain ─────────────────────
  ok(/data-sb-act="join" data-sb-key=":join-another"/.test(S.admin.simple) && /data-sb-act="start"/.test(S.admin.simple), 'minor 6: Simple, a domain in a brain — Join / Start another');
}

// ── THE PAINT: render + wireListeners + hostSetMain, REAL, over a small DOM ─
const { parse: kitParse } = await import('./test-helpers/kit-dom.js');
function paintSandbox(opt = {}) {
  const STUB2 = new Set([...(opt.realCardButton ? [] : ['onCardButton']), 'loadCohortDetails', 'onShowInvite', 'loadRevokeMembers', 'refreshConnections', 'loadConnections',
    'loadAll', 'startShared', 'stopShared', 'notifyHost', 'copyInviteToken', 'runRevoke',
    'SHELL_HOST', 'onSharedRailClick', 'onSharedBeforeUnload', 'renderSidebar', 'onEnableFlag', 'refreshMirrorPages',
    'onUnskip', 'onLeave', 'onRotateAdminToken', 'copyShownAdminToken', 'startAction']);
  const order = []; const seen = new Set();
  const visit = (n) => {
    if (seen.has(n) || STUB2.has(n) || !TOP.has(n)) return;
    seen.add(n);
    const body = extract(SRC, n);
    for (const m of body.matchAll(/\b([A-Za-z_$][\w$]*)\b/g)) if (m[1] !== n) visit(m[1]);
    order.push([n, body]);
  };
  ['render', 'wireListeners', 'hostSetMain', 'renderSharedTab', 'onTabAct', 'runSseAction', 'freshState', 'ensureCard'].forEach(visit);
  const env = { pro: false, pressed: [], paints: 0, proCb: null, busy: new Set(), ls: new Map(), fetchImpl: null };
  const body = { tagName: 'BODY' };
  const doc = { body, documentElement: { tagName: 'HTML' }, activeElement: body };
  const host = { _root: null, closest: () => null };
  const camel = (k) => k.slice(5).replace(/-([a-z])/g, (m, c) => c.toUpperCase());
  const retarget = (n) => {
    n.doc = doc;
    if (n.attrs && !('dataset' in n)) {
      Object.defineProperty(n, 'dataset', { get() { const d = {}; for (const k of Object.keys(n.attrs)) if (k.startsWith('data-')) d[camel(k)] = n.attrs[k]; return d; } });
    }
    for (const c of n.children || []) retarget(c);
  };
  Object.defineProperty(host, 'innerHTML', {
    get() { return ''; },
    set(h) {
      const old = host._root;
      const r = kitParse(String(h)); retarget(r); host._root = r; env.paints++;
      let a = doc.activeElement; let inside = false;
      while (a && old) { if (a === old) { inside = true; break; } a = a.parent; }
      if (inside) doc.activeElement = body;
    },
  });
  host.querySelectorAll = (sel) => (host._root ? host._root.querySelectorAll(sel) : []);
  host.querySelector = (sel) => (host._root ? host._root.querySelector(sel) : null);
  host.contains = (n) => { let x = n; while (x) { if (x === host._root) return true; x = x.parent; } return false; };
  doc.getElementById = (id) => host.querySelector('[id="' + id + '"]');
  doc.querySelector = (sel) => host.querySelector(sel);
  doc.querySelectorAll = (sel) => host.querySelectorAll(sel);
  const deps = {
    SBM, SBP, notice, statusChip, explainerMark, identitySlotClass, formatAge, document: doc,
    isPro: () => env.pro, setPro: (v) => { env.pro = !!v; },
    onProChange: (cb) => { env.proCb = cb; return () => {}; },
    icon: () => '<svg></svg>', isCurrentMount: () => true, reportAsyncActionFailure: () => {}, reportAsyncMountFailure: () => {},
    isDomainWriteBusy: (d) => env.busy.has(d), getDomainWriteLabel: () => 'pull', beginDomainWrite: () => () => {},
    gatedLoader: () => '<p>Loading…</p>', navigate: () => {}, setMain: () => {}, preserveMainScroll: (fn) => fn(),
    renderViewHeader: () => '', explainerHtml: () => '', renderSidebar: () => {}, notifyHost: () => {},
    openSharedBrainWizard: () => {}, closeSharedBrainWizardIfOpen: () => {}, isSharedBrainWizardOpen: () => false,
    onCardButton: (t, id, action) => { env.pressed.push(action); },
    onUnskip: () => {}, onLeave: () => {}, onRotateAdminToken: () => Promise.resolve(), copyShownAdminToken: () => {}, startAction: () => {},
    loadCohortDetails: () => Promise.resolve(), onShowInvite: () => Promise.resolve(), loadRevokeMembers: () => Promise.resolve(),
    refreshConnections: () => Promise.resolve(), loadConnections: () => Promise.resolve(), loadAll: () => Promise.resolve(),
    startShared: () => {}, stopShared: () => {}, copyInviteToken: () => {}, runRevoke: () => Promise.resolve(),
    onEnableFlag: () => {}, refreshMirrorPages: () => {},
    fetch: (u, o) => (env.fetchImpl ? env.fetchImpl(u, o) : new Promise(() => {})),
    localStorage: { getItem: (k) => (env.ls.has(k) ? env.ls.get(k) : null), setItem: (k, v) => { env.ls.set(k, String(v)); } },
  };
  // The module's top-level Pro hook, cut out of the shipped file (audit a31).
  const proHook = (/\nif \(typeof onProChange === 'function'\) \{[\s\S]*?\n\}\n/.exec(SRC) || [''])[0];
  if (!proHook) throw new Error('paintSandbox: the onProChange hook was not found in views/shared.js');
  const names = Object.keys(deps);
  const src = appEscape + '\n' +
    'let state; let myMountToken = 7; let loadGate = null; let viewMounted = false; let lastReportedBusy = false; let lastReportedLens = "";\n' +
    'let hostCtx = { mode: "section", el: __host, domain: "articles", describeDomain: __env.describe };\n' +
    order.map(([, b]) => b).join('\n\n') + '\n' + proHook + '\n' +
    'state = freshState(); state.loading = false; state.enabled = true;\n' +
    'return { render, renderSharedTab, ensureCard, onTabAct, runSseAction, get state() { return state; }, set state(v) { state = v; } };';
  env.describe = (sl) => ({ slot: 3, pages: null, name: ({ articles: 'Articles', work: 'Work' })[sl] || null });
  const box = new Function('__env', '__host', ...names, src)(env, host, ...names.map((n) => deps[n]));
  const q = (sel) => host.querySelector(sel);
  const key = () => (doc.activeElement && doc.activeElement.getAttribute ? doc.activeElement.getAttribute('data-sb-key') : null);
  return { box, env, host, doc, q, key, body };
}
{
  const p = paintSandbox();
  p.box.state.connections = [base];
  p.box.state.estimates.c1 = { key: 33, value: ESTIMATE };
  p.box.render(7);
  ok(!!p.q('[data-sb-key="c1:push-open"]'), '(paint) the REAL render wrote the tab into the host');

  // a26 + c2: focus is read before a paint and given back after it.
  p.q('[data-sb-key="c1:leave-open"]').focus();
  p.box.render(7);
  ok(p.key() === 'c1:leave-open', 'a26/c2: a repaint gives focus back to the control that had it (never body)', p.key());

  // c9: an aria-disabled press does nothing; a live one runs.
  p.env.pressed.length = 0;
  p.q('.sb-card[data-conn-id="c1"] [data-sb-action="push-open"]').click();
  ok(p.env.pressed.join() === 'push-open', 'CONTROL: a live Send… runs its action');
  Object.assign(p.box.ensureCard('c1'), { acting: 'pull', message: 'Pulling…' });
  p.box.render(7);
  p.env.pressed.length = 0;
  const dis = p.q('.sb-card[data-conn-id="c1"] [data-sb-action="push-open"]');
  ok(dis.getAttribute('aria-disabled') === 'true', '(busy) Send… is aria-disabled');
  dis.click();
  ok(p.env.pressed.length === 0, 'c9: pressing an aria-disabled control does nothing');
  Object.assign(p.box.ensureCard('c1'), { acting: null, message: null });

  // a31: the Pro switch repaints the tab.
  const before = p.env.paints;
  p.env.pro = true;
  p.env.proCb();
  ok(p.env.paints === before + 1 && !!p.q('[data-sb-mode="pro"]'), 'a31: the Pro switch repaints the hosted tab (in its new layout)');

  // M3: a typed admin token survives a repaint (rotate confirm, revoke panel).
  Object.assign(p.box.ensureCard('c1'), { rotateConfirmOpen: true });
  p.box.render(7);
  const rf = p.q('[id="sb-rotate-token-c1"]');
  rf.value = 'sbat_TYPED_CURRENT_0123456789';
  p.env.pro = false; p.env.proCb();
  ok(p.q('[id="sb-rotate-token-c1"]') !== rf && p.q('[id="sb-rotate-token-c1"]').value === 'sbat_TYPED_CURRENT_0123456789',
    'M3: the rotate confirm\'s typed token survives the Pro switch (a NEW field, the same value)');
  p.box.render(7);
  ok(p.q('[id="sb-rotate-token-c1"]').value === 'sbat_TYPED_CURRENT_0123456789', 'M3: …and any other repaint');
  ok(!/sbat_TYPED/.test(JSON.stringify(p.box.ensureCard('c1'))) && !p.q('[id="sb-rotate-token-c1"]').getAttribute('value'),
    'M3: the token is never written into card state or a value attribute');
  Object.assign(p.box.ensureCard('c1'), { rotateConfirmOpen: false });
  p.box.render(7);
  Object.assign(p.box.ensureCard('c1'), { rotateConfirmOpen: true });
  p.box.render(7);
  ok(!p.q('[id="sb-rotate-token-c1"]').value, 'CONTROL: a confirm closed and opened again starts empty');
  Object.assign(p.box.ensureCard('c1'), { rotateConfirmOpen: false, revokeOpen: true, revokeMembers: { members: [{ fellow_id: 'x', short_id: 'abcd1234', display_name: 'River' }], selfFellowId: FELLOW } });
  p.env.pro = true;
  p.box.render(7);
  p.q('[id="sb-revoke-token-c1"]').value = 'sbat_REVOKE_TYPED_0123456789';
  p.env.pro = false; p.env.proCb();
  ok(p.q('[id="sb-revoke-token-c1"]') && p.q('[id="sb-revoke-token-c1"]').value === 'sbat_REVOKE_TYPED_0123456789', 'M3: the revoke panel\'s typed token survives the Pro switch');

  // M4: Revoke… puts focus IN the panel (its Close), never body.
  Object.assign(p.box.ensureCard('c1'), { revokeOpen: false, revokeMembers: null, cohort: { members: [{ fellow_id: FELLOW, pages: 2 }, { fellow_id: 'x', display_name: 'River', pages: 1, short_id: 'abcd1234' }], selfFellowId: FELLOW } });
  p.env.pro = true;
  p.box.render(7);
  const rb = p.q('[data-sb-revoke-member="x"]');
  ok(!!rb && rb.getAttribute('data-sb-key') === 'c1:revoke-x', '(Pro) a member\'s Revoke… with its focus key');
  rb.focus();
  rb.click();
  ok(p.key() === 'c1:revoke-close', 'M4: Revoke… → focus on the revoke panel\'s Close (never body)', p.key() || String(p.doc.activeElement && p.doc.activeElement.tagName));
}
{
  // The revoke panel's Close, through the REAL onCardButton: back to the
  // Revoke… that opened it (Pro), or to Turn on Pro › in Simple (M4).
  const p = paintSandbox({ realCardButton: true });
  p.box.state.connections = [base];
  p.box.state.estimates.c1 = { key: 33, value: ESTIMATE };
  Object.assign(p.box.ensureCard('c1'), { cohort: { members: [{ fellow_id: FELLOW, pages: 2 }, { fellow_id: 'x', display_name: 'River', pages: 1, short_id: 'abcd1234' }], selfFellowId: FELLOW } });
  p.env.pro = true;
  p.box.render(7);
  const rb = p.q('[data-sb-revoke-member="x"]');
  rb.focus(); rb.click();
  Object.assign(p.box.ensureCard('c1'), { revokeMembers: { members: [{ fellow_id: 'x', short_id: 'abcd1234', display_name: 'River' }], selfFellowId: FELLOW } });
  p.box.render(7);
  p.q('[data-sb-action="revoke-close"]').click();
  ok(p.key() === 'c1:revoke-x', 'M4: Close → focus back on the Revoke… that opened the panel (Pro)', p.key());
  p.env.pro = false;
  p.q('[data-sb-revoke-member="x"]').click();
  p.env.proCb();
  ok(!!p.q('[data-sb-action="revoke-close"]') && !p.q('[data-sb-revoke-member="x"]'), '(Simple) the panel is pinned, the members table is not drawn');
  p.q('[data-sb-action="revoke-close"]').focus();
  p.q('[data-sb-action="revoke-close"]').click();
  ok(p.key() === 'c1:pro-on', 'M4: in Simple, Close → focus on Turn on Pro › (the door to the admin tools), never the first row', p.key());
}

// ── Final round pins (o1, o2): two secret fields; the helper's Close ─────
{
  // o1: hostSetMain refills EACH kept admin-token field by its id — with the
  // rotate confirm and the revoke panel open at once, neither field may take
  // the other's value (nor both the first one's).
  const p = paintSandbox();
  p.box.state.connections = [base];
  p.box.state.estimates.c1 = { key: 33, value: ESTIMATE };
  p.env.pro = true;
  Object.assign(p.box.ensureCard('c1'), { rotateConfirmOpen: true, revokeOpen: true,
    revokeMembers: { members: [{ fellow_id: 'x', short_id: 'abcd1234', display_name: 'River' }], selfFellowId: FELLOW } });
  p.box.render(7);
  const rot = p.q('[id="sb-rotate-token-c1"]'); const rev = p.q('[id="sb-revoke-token-c1"]');
  ok(!!rot && !!rev, 'o1 (setup): the rotate confirm and the revoke panel are both drawn, each with its admin-token field');
  if (rot && rev) {
    // A different value typed into each field.
    rot.value = 'sbat_ROTATE_ONLY_0123456789';
    rev.value = 'sbat_REVOKE_ONLY_0123456789';
    p.box.render(7);
    const rot2 = p.q('[id="sb-rotate-token-c1"]'); const rev2 = p.q('[id="sb-revoke-token-c1"]');
    ok(rot2 !== rot && rev2 !== rev && rot2.value === 'sbat_ROTATE_ONLY_0123456789' && rev2.value === 'sbat_REVOKE_ONLY_0123456789',
      'o1: two secret fields — a repaint refills each by its id (never the first kept value into both)', JSON.stringify([rot2.value, rev2.value]));
  }
}
{
  // o2: the invite helper's Close gives focus back to the button that opened
  // it — and when that was the checklist's step 2, which Copy ticked (its
  // button gone), to the permanent row's Invite… (never body).
  const p = paintSandbox();
  p.box.state.connections = [base];
  p.box.state.estimates.c1 = { key: 33, value: ESTIMATE };
  Object.assign(p.box.ensureCard('c1'), { inviteToken: 'sbi_PUBLIC_METADATA' });
  p.box.render(7);
  const step = p.q('[data-sb-key="c1:step-invite"]');
  ok(!!step, 'o2 (setup): the checklist\'s step 2 has its Invite… button');
  step.focus(); step.click();
  ok(p.box.ensureCard('c1').inviteHelperOpen && p.key() === 'c1:helper-copy', 'o2 (setup): step 2 opens the helper, focus on Copy invite code', p.key());
  p.q('[data-sb-key="c1:helper-copy"]').click();
  p.env.ls.set('curator-sb-invite-step:c1', '1'); // the clipboard took it (copyInviteToken is stood in for here)
  p.box.render(7);
  ok(!p.q('[data-sb-key="c1:step-invite"]') && p.env.ls.get('curator-sb-invite-step:c1') === '1', 'o2 (setup): Copy ticked step 2 — its button is gone');
  const close = p.q('[data-sb-key="c1:helper-close"]');
  close.focus(); close.click();
  ok(!p.box.ensureCard('c1').inviteHelperOpen && p.key() === 'c1:invite-row', 'o2: Close with step 2 ticked → focus on the row\'s Invite… (the fallback), never body', p.key() || String(p.doc.activeElement && p.doc.activeElement.tagName));
  // CONTROL: opened from the row, Close returns to the row's Invite… too.
  const rowBtn = p.q('[data-sb-key="c1:invite-row"]');
  rowBtn.focus(); rowBtn.click();
  p.q('[data-sb-key="c1:helper-close"]').focus(); p.q('[data-sb-key="c1:helper-close"]').click();
  ok(p.key() === 'c1:invite-row', 'CONTROL (o2): opened from the row, Close returns to it', p.key());
}

// ── M1: the push's stream — a per-domain 'done' is progress, the route's is final ─
{
  const sse = (frames) => new Response(new ReadableStream({ start(c) { for (const f of frames) c.enqueue(new TextEncoder().encode('data: ' + JSON.stringify(f) + '\n\n')); c.close(); } }),
    { status: 200, headers: { 'content-type': 'text/event-stream' } });
  const run = async (frames) => {
    const p = paintSandbox();
    p.box.state.connections = [{ ...base, local_domains: ['articles', 'work'] }];
    p.box.state.estimates.c1 = { key: 33, value: ESTIMATE };
    p.env.fetchImpl = () => Promise.resolve(sse(frames));
    p.box.ensureCard('c1').lastAction = 'push';
    await p.box.runSseAction(7, 'c1', 'push');
    const html = p.box.renderSharedTab();
    return { card: p.box.ensureCard('c1'), w: words(html), html };
  };
  const failedAll = await run([{ type: 'info', message: 'Found 23 changed page(s).' }, { type: 'done', message: 'Send complete: 0 pushed, 23 skipped.', pushed: 0, skipped: 23 },
    { type: 'done', message: 'Send complete: 0 pages pushed, 23 will retry next time.', results: [{ ok: true, pushed: 0, skipped: 23 }] }]);
  ok(failedAll.card.pushedCount === 0 && /Nothing was sent\./.test(failedAll.w) && !/\bSent\./.test(failedAll.w), 'M1 (the REAL stream reader): every page failed → "Nothing was sent."', failedAll.w.slice(0, 300));
  const twoDomains = await run([{ type: 'done', message: 'Send complete: 0 pushed, 0 skipped.', pushed: 0, skipped: 0 },
    { type: 'done', message: 'Pushed 5 pages.', pushed: 5, skipped: 0 },
    { type: 'done', message: 'Send complete: 5 pages pushed across 2 domains.', results: [{ ok: true, pushed: 0, skipped: 0 }, { ok: true, pushed: 5, skipped: 0 }] }]);
  ok(twoDomains.card.pushedCount === 5 && /Sent\. Send complete: 5 pages pushed across 2 domains\./.test(twoDomains.w),
    'M1: a two-domain push reads to the route\'s final frame (the first domain\'s "done" no longer ends it)', twoDomains.w.slice(0, 300));
  // N4 (final round): one domain FAILED and the other had nothing new — the
  // route's results carry ok:false, which sbPushedCount leaves out (0).
  const oneFailed = await run([{ type: 'error', message: 'work: GitHub refused the write.' },
    { type: 'done', message: 'Send complete: 0 pages pushed across 1 domain, 1 domain failed.', results: [{ ok: true, pushed: 0, skipped: 0 }, { ok: false, error: 'GitHub refused the write.' }] }]);
  ok(oneFailed.card.pushedCount === 0 && oneFailed.card.pushDomainsFailed === 1, 'N4: the stream reader counts the failed domain', JSON.stringify({ n: oneFailed.card.pushedCount, f: oneFailed.card.pushDomainsFailed }));
  ok(/Nothing was sent: 1 domain failed\./.test(oneFailed.w) && !/Nothing new to send/.test(oneFailed.w), 'N4: a failed domain + nothing new is titled "Nothing was sent: 1 domain failed." (never "Nothing new to send.")', oneFailed.w.slice(0, 300));
  const toneOf = (html, title) => { const i = html.indexOf('<p class="kit-notice-title">' + title); const j = html.lastIndexOf('<div class="kit-notice kit-notice-', i); return i < 0 || j < 0 ? null : /kit-notice-([a-z]+)/.exec(html.slice(j + 12))[1]; };
  ok(toneOf(oneFailed.html, 'Nothing was sent: 1 domain failed.') === 'attention', 'N4: …and attention-toned, not info', toneOf(oneFailed.html, 'Nothing was sent: 1 domain failed.'));
  const sentButFailed = await run([{ type: 'error', message: 'work: GitHub refused the write.' },
    { type: 'done', message: 'Send complete: 4 pages pushed across 1 domain, 1 domain failed.', results: [{ ok: true, pushed: 4, skipped: 0 }, { ok: false, error: 'GitHub refused the write.' }] }]);
  ok(/Sent, but 1 domain failed\./.test(sentButFailed.w) && toneOf(sentButFailed.html, 'Sent, but 1 domain failed.') === 'attention' && !sentButFailed.html.includes('<p class="kit-notice-title">Sent.</p>'),
    'N4: pages sent + a failed domain is "Sent, but 1 domain failed.", attention (never a plain "Sent.")', sentButFailed.w.slice(0, 300));
  const nothingNew = await run([{ type: 'done', message: 'Send complete: 0 pages pushed.', results: [{ ok: true, pushed: 0, skipped: 0 }] }]);
  ok(/Nothing new to send\./.test(nothingNew.w) && toneOf(nothingNew.html, 'Nothing new to send.') === 'info', 'CONTROL (N4): nothing failed and nothing new still reads "Nothing new to send." (info)', nothingNew.w.slice(0, 300));
  const older = await run([{ type: 'done', message: 'Pushed 3 pages.', pushed: 3, skipped: 0 }]);
  ok(older.card.pushedCount === 3 && /Sent\. Pushed 3 pages\./.test(older.w), 'CONTROL: a stream that ends on a single per-domain frame still reports it');
}

// ── a32 RETIRED by name at the integration (2026-12-02): "the panel's
// synchronous lens report is filed under the NEW domain" — the domain page
// no longer mounts the Shared Brain section (Team's brain owns it). Pinned
// instead: mountHostedSections never mounts it, even with a host present.
{
  const seenSlug = [];
  let mounts = 0;
  const els = { 'dm-shared-fold': { hidden: true }, 'dm-shared-host': { id: 'h' } };
  const fn = new Function('document', 'state', 'shell', 'mountSharedSection', 'unmountSharedSection', 'sharedSectionBusy', 'sharedSectionShown',
    'mountIngestSection', 'unmountIngestSection', 'ingestSectionBusy', 'switchDomainTab', 'onHostedBusyChange', 'onSharedLensChange',
    'describeDomainForShared', 'onSharedActionDone',
    ['SOURCES_FOLD_ID', 'SOURCES_HOST_ID', 'SHARED_FOLD_ID', 'SHARED_HOST_ID'].map((n) => extract(DOM, n)).join('\n') + '\n' +
    'let mountedSourcesEl = null, mountedSourcesDomain = null, mountedSharedEl = null, mountedSharedDomain = null;\n' +
    extract(DOM, 'mountHostedSections') + '\nreturn { mountHostedSections, get slug() { return mountedSharedDomain; } };');
  let box;
  box = fn({ getElementById: (id) => els[id] || null }, { activeSlug: 'night-sky' }, {},
    (el, o) => { mounts++; o.onLensChange({}); }, () => {}, () => false, () => {}, () => {}, () => {}, () => false, () => {}, () => {},
    () => { seenSlug.push(box.slug); }, () => ({}), () => {});
  box.mountHostedSections(1);
  ok(mounts === 0 && seenSlug.length === 0, 'the domain page never mounts the Shared Brain section (retired from the domain page; Team\'s brain hosts it)', String(mounts));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
