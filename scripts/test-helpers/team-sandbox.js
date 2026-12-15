// scripts/test-helpers/team-sandbox.js — Team's brain's REAL composition
// (views/shared.js teamMainHtml and everything it reaches, lifted by
// brace-match, over the real team/ and shared-brain/ modules and the kit),
// with the fixtures of scripts/test-team-brain.js. v4.17.0 (package P2): G1
// (scripts/test-one-control-per-action.js) renders Team's brain with it.
// Kept in step with test-team-brain.js's own sandbox (same lift, same stubs).
import './format-globals.js';
import './net-globals.js';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = readFileSync(join(ROOT, 'src/public/next/views/shared.js'), 'utf8');
const APP = readFileSync(join(ROOT, 'src/public/next/app.js'), 'utf8');
const TM = await import('../../src/public/next/views/team/model.js');
const TP = await import('../../src/public/next/views/team/page.js');
const SBM = await import('../../src/public/next/views/shared-brain/model.js');
const SBP = await import('../../src/public/next/views/shared-brain/page.js');
const { notice } = await import('../../src/public/next/shared/notice.js');
const { statusChip } = await import('../../src/public/next/shared/status.js');
const { button, infoTip } = await import('../../src/public/next/shared/button.js');
const { explainerMark } = await import('../../src/public/next/shared/explainer.js');
const { identitySlotClass } = await import('../../src/public/next/shared/sidebar.js');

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
  box.tb = Object.assign(box.freshTeam(), { stats: STATS, openId: o.open || null, people: o.people || {}, projects: o.projects || {} });
  for (const [id, over] of Object.entries(o.cards || {})) Object.assign(box.ensureCard(id), over);
  env.pro = !!o.pro;
  for (const b of o.busy || []) env.busy.add(b);
  return { html: box.teamMainHtml(), box, env };
}
export { view, LAB, STAR, BOOK, MEMBERS, NOW, ago, DAY };
export const PEOPLE_LAB = { 'c-lab': { members: MEMBERS, self: 'f-you', at: ago(0.1) } };
