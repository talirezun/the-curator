#!/usr/bin/env node
/**
 * test-home.js — OFFLINE suite: HOME (v4.23.0, the owner's pictures 1 and 2; B-18's needs unchanged).
 *
 * Drives the REAL views/home/model.js, page.js and carry.js in plain Node:
 *   Needs you is exactly the things that need you, counted from what the app
 *   already has; nothing is invented when a part could not be read, and Home
 *   never says "fine" over something nobody checked; ONE press per row and one
 *   filled button of the page's size; an agent's question in its own words;
 *   the ask box, "Carry on", the first steps and the foot, each only when true;
 *   Pro's side column holds the same rows as Default.
 */
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const STUB = `export function icon(){return '<svg></svg>';} export function escapeHtml(s){return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));} export function openReader(){} export function currentMountToken(){return 1;}`;
register('data:text/javascript,' + encodeURIComponent('export async function resolve(s,c,n){ if (/(^|\\/)app\\.js$/.test(s) && c.parentURL && c.parentURL.includes("/src/public/next/")) return { url: "data:text/javascript," + encodeURIComponent(' + JSON.stringify(STUB) + '), shortCircuit: true }; return n(s,c); }'));

const HM = await import('../src/public/next/views/home/model.js');
const HP = await import('../src/public/next/views/home/page.js');
const NN = await import('../src/public/next/views/home/needs-near.js');
const CARRY = await import('../src/public/next/views/home/carry.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 1200) : '')); }
}
const eq = (a, b, name) => ok(a === b, name, 'got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b));
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

/** Home as views/home.js composes it, from homeNeeds()' rows. */
const model = (needs, { off = null, ...o } = {}) => { const lv = HM.homeLevels(needs, null, off); return { loading: false, levels: lv, put: lv.put, unchecked: HM.uncheckedSources(o.data || {}), missing: [], ask: null, carry: [], folder: '~/Curator', sentence: '', ...o }; };
const page = (needs, o) => HP.homePageHtml(model(needs, o), o && o.nearUi);
const proNeeds = (needs, o) => { const m = model(needs, o); return NN.needsNearHtml(m, (o && o.nearUi) || {}, { presence: m.presence, askerOf: HM.askerOf, fmtDay: HM.fmtBackDay }); };
/** The filled buttons of a page: [of the page's size, in a row]. */
const primaries = (h) => { const all = h.match(/class="btn btn-primary[^"]*"/g) || []; const sm = all.filter((x) => /btn-xs/.test(x)).length; return [all.length - sm, sm].join(); };
const ASK = { draft: '', slot: 1, name: 'Early Computing', button: { label: 'Ask', paid: { low: 0.001, high: 0.009, exact: true } } };

const NOW = Date.now();
const ago = (h) => new Date(NOW - h * 3600 * 1000).toISOString();
const DOMAINS = [
  { slug: 'early-computing', displayName: 'Early Computing', pageCount: 312, lastIngestDate: ago(48), health: { count: 9, choices: 3, free: 2, stale: false, scannedAt: ago(0.05) } },
  { slug: 'night-sky', displayName: 'Night Sky', pageCount: 48, lastIngestDate: ago(500), health: { count: 0, choices: 0, free: 0, stale: false, scannedAt: ago(70) } },
  { slug: 'reading', displayName: 'Reading', pageCount: 141, lastIngestDate: ago(20), health: { count: 4, choices: 1, free: 1, stale: true, scannedAt: ago(30) } },
  { slug: 'fresh', displayName: 'Fresh', pageCount: 2, lastIngestDate: ago(1), health: null },
  { slug: 'shared-lab-notes', displayName: 'Lab Notes', pageCount: 120, readonly: true, health: { count: 9, choices: 9, free: 0 } },
];
const EST = { modelLabel: 'Flash Lite 3.5', costNote: 'priced', push: { pages: 23, usdLow: 0.02, usdHigh: 0.11 }, resolve: { usd: 0.0005 } };
const TEAM = { enabled: true, connections: [
  { id: 'c1', label: 'Lab Notes', local_domains: ['early-computing'], pending_pages: 23, has_admin_token: true, last_pull_at: ago(24), estimate: EST },
  { id: 'c2', label: 'Star Club', local_domains: ['night-sky'], pending_pages: 0, last_pull_at: ago(24 * 6), last_contribution_at: ago(72), estimate: EST },
  { id: 'c3', label: 'Unknown Count', local_domains: ['reading'], pending_pages: null, last_pull_at: ago(1), estimate: EST },
  { id: 'c4', label: 'Book Circle', read_only: true, local_domains: [], pending_pages: 0, last_pull_at: ago(24) },
] };
const PROJECTS = [
  { domain: 'projects', project: 'tidepool', lastWriteAt: ago(0.2), keptAt: ago(0.1), needs: ['Codex reads old instructions', 'Antigravity saves to the wrong place'],
    needRows: [{ title: 'Codex reads old instructions', tool: 'codex', reason: 'Instructions old', use: '' }, { title: 'Antigravity saves to the wrong place', tool: 'antigravity', reason: 'Saves under another name', use: '' }], resumes: false },
  { domain: 'projects', project: 'harbor-api', lastWriteAt: ago(3), keptAt: ago(2), needs: [], resumes: true },
  { domain: 'projects', project: 'never-read', lastWriteAt: null, needs: null, resumes: false },
];
const DATA = { domains: DOMAINS, team: TEAM, projects: PROJECTS, now: NOW, sync: { configured: true, lastSync: ago(2), changesCount: 0, needsCount: 0 }, folder: '~/Curator' };

// ═════════════════════════════════════════════════════════════════════════
section('§1 aggregation truth');
{
  const n = HM.homeNeeds(DATA);
  // v4.12.0 (C-3, h1): ONE ROW PER NEED — tidepool's two needs are two rows.
  eq(n.length, 5, 'five things need you: Lab Notes send, Early Computing (3), Reading (1), tidepool’s two needs');
  eq(n.map((x) => x.brain).join(','), 'team,you,you,agents,agents', 'the order: Team’s sends, Your brain, Agents’ brain');
  ok(/23 pages are ready to send to the Shared Brain Lab Notes/.test(n[0].title), 'the send row says how many and where', n[0].title);
  ok(n[0].detail.includes('The group gets an AI summary of each page, never your original files'), 'it carries the reason line');
  ok(!n.some((x) => x.key === 'team:c2'), 'Star Club (updated 6 days ago, nothing to send) is NOT a need (B-24)');
  ok(!n.some((x) => x.key === 'team:c3'), 'a pending count that could not be taken is not a need (and not "fine")');
  ok(!n.some((x) => x.key === 'team:c4'), 'a read-only membership sends nothing, so needs nothing');
  ok(!n.some((x) => x.key === 'you:fresh'), 'a domain never scanned is not a need (no invented count)');
  ok(!n.some((x) => /shared-/.test(x.key)), 'a read-only copy is not one of Your brain’s domains');
  ok(n.some((x) => x.key === 'you:reading' && /before the wiki last changed/.test(x.detail)), 'a stale scan says it was checked before the last change');
  ok(!n.some((x) => /never-read|harbor/.test(x.key)), 'a project with no kept reading, or nothing to do, is not a need');
  ok(n[3].title === 'Codex reads old instructions' && n[4].title === 'Antigravity saves to the wrong place' && /^tidepool/.test(n[3].detail) && n[3].fix.label === 'Fix in Setup' && n[3].fix.kind === 'door' && n[3].fix.door.section === 'agents-brain' && /^project:/.test(n[3].fix.door.item),
    'each need is its own row, under its project, ONE "Fix in Setup" door at that project (v4.17.0 A8 RETIRES "Fix it in Handoffs ›" by name)', n.slice(3));
  ok(n[4].fix.kind === 'open' && n[4].fix.label === HM.OPEN_THE_PROJECT && n[4].fix.target.project === 'tidepool',
    '★ review M1: a save under another name (Setup has no step for it) opens the project, where its message is copied — never a dead-end door', n[4].fix);
  eq(HM.homeNeeds({}).length, 0, 'nothing read: nothing listed (never a guess)');
  eq(HM.homeNeeds({ team: { enabled: false, connections: TEAM.connections } }).length, 0, 'Shared Brain off: its connections add nothing');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 one press per row, one filled button of the page’s size');
{
  const n = HM.homeNeeds(DATA);
  ok(n[0].fix.kind === 'send' && n[0].fix.paid && n[0].fix.paid.low === 0.02, 'the first row, and its Send carries the price');
  const html = page(n, { ask: ASK });
  eq(primaries(html), '1,1', 'Ask is the page’s one primary; the first need’s press is filled in its row');
  ok(/Send 23 ≈ \$0\.020?–\$0\.11/.test(words(html)), 'Send 23 has its price ON it', words(html).slice(0, 400));
  ok(/Ask ≈ \$0\.001\d*–\$0\.009/.test(words(html)), 'and so has Ask', words(html));
  const lis = page(n, { nearUi: { more: true } }).split('<li class="hn-need').slice(1);
  ok(lis.length === n.length && lis.every((l) => ((l.split('</li>')[0].split('<span class="hn-acts">')[1] || '').match(/<button /g) || []).length === 1), 'one press per row', lis.length);
  const door = page(HM.homeNeeds({ projects: [PROJECTS[0]], now: NOW }));
  ok(/data-setup-door/.test(door) && primaries(door) === '0,0', 'a door into Setup is never filled, first or not (one face everywhere)', primaries(door));
  const quiet = page([]);
  ok(primaries(quiet) === '0,0' && /Nothing needs you right now/.test(words(quiet)), 'nothing needs you: it says so, with nothing filled');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 the page: what needs you, ask, carry on, what can wait, one quiet line');
{
  const carry = CARRY.carryCards({ now: NOW, domains: DOMAINS, projects: PROJECTS, conversations: [{ id: 'c-1', domain: 'night-sky', title: 'Which stars?', updatedAt: ago(1) }], added: { domain: 'fresh', row: { title: 'Notes', pagesWritten: 2, pages: ['entities/a.md', 'summaries/b.md'] } } });
  const o = { ask: ASK, carry, data: DATA, note: HM.footNote({ configured: false }, true) };
  const h = page(HM.homeNeeds(DATA), o);
  const at = ['class="hm-near"', 'id="hm-askbox"', 'class="hm-carry"', 'class="kit-band-quiet"'].map((t) => h.indexOf(t));
  ok(at.every((x, i) => x > 0 && (i === 0 || x > at[i - 1])), '★ in the picture’s order', at);
  ok(!/Who is working where|How your knowledge moves|Activity|This computer:|Rename|The Curator \/ Home|since your last backup|More detail in Pro|Turn on/.test(words(h)), 'what the owner took away is gone', words(h));
  ok(!/\bin[\s-]+sync\b|\bfine\b/i.test(words(h)), 'Home never says "In sync", nor "fine"');
  // v4.26.0: Simple uses needsNearHtml — counts in head, grey rows in the in-place fold, no See all.
  ok(/Needs you 3/.test(words(h)) && /2 when you have time/.test(words(h)) && !/See all /.test(words(h)), 'Needs you says its count once, and the fold says what has time', words(h).slice(0, 300));
  const openH = words(page(HM.homeNeeds(DATA), { ...o, nearUi: { more: true } }));
  ok(/Needs you 3 /.test(openH) && /When you have time/.test(openH), 'the open fold has When you have time', openH.slice(0, 400));
  // Pro shows the same needs beside its page: the same rows, words and presses, in the same order.
  const side = proNeeds(HM.homeNeeds(DATA), o);
  const needKeys = (x) => [...x.matchAll(/data-need="([^"]+)"/g)].map((m) => m[1]);
  ok(needKeys(side).length === 5 && JSON.stringify(needKeys(side)) === JSON.stringify(needKeys(h)), '★ Pro’s side column holds exactly Default’s rows', [needKeys(side), needKeys(h)]);
  const loading = HP.homePageHtml({ loading: true });
  ok(/aria-busy="true"/.test(loading) && /Reading what needs you/.test(words(loading)) && !/Nothing needs you/.test(words(loading)), 'loading: a place with words for a screen reader, never "Nothing needs you"');
  const missing = page([], { missing: ['team'] });
  ok(/Team’s brain could not be read just now/.test(words(missing)) && /Check again/.test(words(missing)), 'a part that could not be read is said, with its re-read');
  ok(/could not be read just now/.test(words(proNeeds([], { missing: ['team'] }))), '...in Pro too');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 what nobody checked is counted, over every source');
{
  const u = (o) => HM.uncheckedSources({ now: NOW, ...o });
  eq(JSON.stringify(u(DATA)), JSON.stringify({ you: 1, team: 1, agents: 1 }), 'the domain never scanned, the send count that could not be taken, the project never read here');
  eq(u({ domains: [DOMAINS[1]] }).you, 0, 'a clean, current scan is checked');
  eq(u({ domains: [DOMAINS[4]] }).you, 0, 'a read-only copy is not one of Your brain’s domains');
  const free = { slug: 'x', health: { count: 7, choices: 0, free: 1, scannedAt: ago(1) } };
  ok(u({ domains: [free] }).you === 0 && u({ domains: [free], background: { running: 'x' } }).you === 1, 'free repairs alone are a checked domain; while the background scan reads it, it is not (C-7)');
  const p = (x) => ({ domain: 'd', project: 'p', keptAt: ago(1), needs: [], ...x });
  eq(u({ projects: [p(), p({ savedAnywhere: false, needs: null }), p({ needs: null }), p({ keptAt: ago(30) })] }).agents, 2, 'never read here, or read more than a day ago; one waiting for its first handoff is not');
  const left = (markKind, need) => ({ known: true, items: [], projects: [{ key: 'project:d/p', markKind, word: 'x', ...need }] });
  ok(u({ projects: [p({ needs: null })], left: left('ready') }).agents === 0 && u({ projects: [p()], left: left('unknown') }).agents === 1, 'Setup’s answer for a project decides, where it has one');
  eq(u({ projects: [p({ needs: null })], taskNeeds: [{ kind: 'tasks', domain: 'd', project: 'p', tasks: [{ id: 'T-001', why: 'merge' }] }] }).agents, 0, 'a project that needs you is a row, never "not checked"');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 fix round A — one ◆ count per domain (M2), kept readings by age (M6), no path (gate #9)');
{
  const d = (health) => ({ slug: 'x', displayName: 'X', pageCount: 5, health });
  // ◆ counts CHOICES, never the raw issue total.
  const n = HM.homeNeeds({ domains: [d({ count: 9, choices: 3, free: 2, scannedAt: ago(1) })], now: NOW });
  ok(n.length === 1 && /^3 choices wait in X$/.test(n[0].title), 'nine issues, three of them choices: "3 choices wait" (the picture h1)', JSON.stringify(n.map((x) => x.title)));
  // Free repairs alone are not a need, and not "Healthy" either.
  const free = d({ count: 7, choices: 0, free: 1, scannedAt: ago(1) });
  eq(HM.homeNeeds({ domains: [free], now: NOW }).length, 0, 'free repairs alone: no need');
  // Audit survivor m14: a stale zero count is never Healthy.
  for (const h of [{ count: 0, choices: 0, free: 0, stale: true, scannedAt: ago(1) }, { count: 3, choices: 0, free: 3, stale: true, scannedAt: ago(1) }]) {
    eq(HM.domainHealth(d(h)).kind, 'unknown', 'a stale zero is never Healthy (' + JSON.stringify(h) + ')');
  }
  // A summary kept before choices were recorded is not a count.
  eq(HM.domainHealth(d({ count: 4, scannedAt: ago(1) })).kind, 'unknown', 'a summary with no choices count: not checked, never a guess');
  eq(HM.homeNeeds({ domains: [d({ count: 4, scannedAt: ago(1) })], now: NOW }).length, 0, '…and no need');
  // v4.22.0 (B2 F2): after a Backup every handoff it brought has just ARRIVED; what a person reads is when the agent SAVED.
  const saved = (p) => CARRY.carryCards({ now: NOW, projects: [{ domain: 'p', project: 'a', ...p }] })[0].foot;
  ok(saved({ writtenAt: ago(3), lastWriteAt: ago(0.001) }) === 'saved 3 hr ago' && saved({ writtenAt: null, lastWriteAt: ago(2) }) === 'saved 2 hr ago', '★ “saved 3 hr ago” when the file arrived just now; the file’s time only for a save without one', saved({ writtenAt: ago(3), lastWriteAt: ago(0.001) }));
  // M6: a kept Agents' brain reading older than a day is not drawn as a state.
  const oldP = [{ domain: 'p', project: 'old-one', lastWriteAt: ago(1), keptAt: ago(30), needs: ['No save yet'], resumes: false },
    { domain: 'p', project: 'old-ready', lastWriteAt: ago(1), keptAt: ago(48), needs: [], resumes: true },
    { domain: 'p', project: 'no-date', lastWriteAt: ago(1), needs: ['No save yet'], resumes: false }];
  eq(HM.homeNeeds({ projects: oldP, now: NOW }).length, 0, 'an old (or undated) kept reading raises no ◆');
  eq(HM.uncheckedSources({ projects: oldP, now: NOW }).agents, 3, 'old readings are not checked: never ◆, never a clearance');
  const fresh = HM.homeNeeds({ projects: [{ domain: 'p', project: 'f', keptAt: ago(2), needs: ['No save yet'] }], now: NOW });
  ok(fresh.length === 1 && /checked 2 hr ago/.test(fresh[0].detail), 'a fresh reading is a need, with its age', JSON.stringify(fresh.map((x) => x.detail)));
  const h9 = page(HM.homeNeeds(DATA), { ask: ASK });
  eq((words(h9).match(/~\/Curator/g) || []).length, 1, 'the folder appears once on the page (the quiet line)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5b the line under Home, and the foot’s word about the backup');
{
  eq(HM.backupNeedTitle({ id: 'stale-changes', count: 15, days: 6 }), '15 changes not backed up · the oldest is 6 days old', 'D5: Home’s need says it counts the OLDEST change, the same words as Backup');
  const lv = (red, amber) => ({ red: Array.from({ length: red }, () => ({})), amber: Array.from({ length: amber }, () => ({})), badge: red + amber });
  eq(HM.homeLine(lv(1, 7), null), 'An agent can’t work. Seven more things need you.', '★ the picture’s sentence on a bad day');
  eq(HM.homeLine(lv(1, 0), null), 'An agent can’t work.', 'one, alone');
  eq(HM.homeLine(lv(2, 1), null), 'Two agents can’t work. One more thing needs you.', 'two and one');
  eq(HM.homeLine(lv(1, 11), null), 'An agent can’t work. 11 more things need you.', 'above ten: figures');
  eq(HM.homeLine(lv(0, 4), null), '', 'needs without a stopped agent: the group’s own count says it');
  eq(HM.homeLine(null, null), '', 'nothing read: nothing said');
  const f = (sync, brain = true) => HM.footNote(sync, brain);
  ok(f({ configured: false }).words === 'only on this computer' && f({ configured: false }).press === 'Back up…', '★ a brain without a backup says where it is');
  ok(f({ configured: false }, false) === null && f(null) === null && f({ configured: true, changesCount: 20 }) === null, 'no brain yet, a status not read, or changes waiting (the rail’s number): nothing');
  for (const auto of [{ enabled: true, lastOutcome: 'needs-you-deletions' }, { enabled: true, lastOutcome: 'failed', paused: 'failed' }]) ok(f({ configured: true, auto }).words === 'automatic backup paused', '★ an automatic backup that stopped to ask is still said on Home, in both modes', auto);
  ok(f({ configured: true, auto: { enabled: true, lastOutcome: 'sent', paused: null } }) === null && f({ configured: true, auto: { enabled: false } }) === null, 'running, or off by choice: nothing');
  const h = page([], { note: f({ configured: false }) });
  ok(/only on this computer Back up…/.test(words(h)) && /id="hm-note" data-hm-act="backup"/.test(h), 'its press opens Backup');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 reaudit N1 — never a ✓ over sources nobody checked');
{
  const now = Date.parse('2026-12-03T10:00:00Z');
  const unchecked = { now, domains: [
    { slug: 'a', displayName: 'Alpha', pageCount: 3, health: null },
    { slug: 'b', displayName: 'Beta', pageCount: 3, health: { count: 4, choices: null, free: null, scannedAt: '2026-12-03T09:00:00Z', stale: false } },
  ], projects: [{ domain: 'a', project: 'p1', needs: null, resumes: false, keptAt: null }] };
  const counts = HM.uncheckedSources(unchecked);
  eq(HM.homeNeeds(unchecked).length, 0, 'nothing known needs you');
  const cl = HM.homeClearLine(counts);
  ok(cl.kind === 'unknown' && cl.unchecked === 3, 'three sources not checked → a neutral line', JSON.stringify(cl));
  const html = page([], { unchecked: counts });
  ok(!/Nothing needs you right now/.test(words(html)), 'the page never says "Nothing needs you" while sources are unchecked', words(html).slice(0, 300));
  // RETIRED BY NAME (v4.12.0 integration, screen note C4): '…it says "Nothing found · 3 not checked"'.
  ok(/Nothing needs you · 2 domains and 1 project not checked yet/.test(words(html)), '…it says "Nothing needs you · 2 domains and 1 project not checked yet"', words(html).slice(0, 400));
  ok(/<div class="hm-body"><div class="hm-near"><div class="hn-card" data-tone="none"><p class="hm-clear hn-clear"/.test(html) && /Nothing needs you · 2 domains/.test(words(proNeeds([], { unchecked: counts }))), '…first on the page, and in Pro’s side column');
  ok(/data-hm-clear="unknown"/.test(html) && !/data-hm-clear="ready"/.test(html), '…in the neutral state, never the ready one');
  // Counted over ALL sources, not only some of them.
  const many = { now, domains: Array.from({ length: 5 }, (_, i) => ({ slug: 'd' + i, displayName: 'D' + i, health: null })) };
  eq(HM.homeClearLine(HM.uncheckedSources(many)).unchecked, 5, 'five unchecked domains count as five');
  // Every source read and clear: the ready line.
  const clear = { now, domains: [{ slug: 'a', displayName: 'Alpha', health: { count: 0, choices: 0, free: 0, scannedAt: '2026-12-03T09:00:00Z', stale: false } }],
    projects: [{ domain: 'a', project: 'p1', needs: [], resumes: true, keptAt: '2026-12-03T09:30:00Z' }] };
  const cl2 = HM.homeClearLine(HM.uncheckedSources(clear));
  ok(cl2.kind === 'ready' && cl2.word === 'Nothing needs you right now', 'all read and clear → ✓ Nothing needs you right now', JSON.stringify(cl2));
  // A project reading older than a day is unchecked too.
  const old = { now, projects: [{ domain: 'a', project: 'p1', needs: [], resumes: true, keptAt: '2026-11-20T09:30:00Z' }] };
  eq(HM.homeClearLine(HM.uncheckedSources(old)).unchecked, 1, 'an old project reading counts as not checked');
  // A send count that could not be taken is unchecked.
  const team = { now, team: { enabled: true, connections: [{ id: 'x', label: 'X', pending_pages: null }] } };
  ok(HM.homeClearLine(HM.uncheckedSources(team)).unchecked === 1, 'a send count that could not be taken is not checked');
}

// ═════════════════════════════════════════════════════════════════════════
section('§7 gate final #1 — Home and the Projects sidebar count a kept reading with ONE function');
{
  const PM = await import('../src/public/next/views/projects/model.js');
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = new URL('./fixtures/agents-setup/', import.meta.url);
  const now = Date.parse('2026-12-03T10:00:00Z');
  const fresh = new Date(now - 60 * 60 * 1000).toISOString();
  const stale = new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString();
  let checked = 0; let bad = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const reading = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    const k = PM.keptReadingNeeds(reading, fresh, now);
    const simple = PM.needsItems(reading, { pro: false, machineWord: 'computer' }).length;
    if (k.state !== 'fresh' || k.count !== simple || k.reasons.length !== simple) bad.push(f + ' ' + JSON.stringify(k) + ' vs ' + simple);
    // Home's row and needs list from the same reading say the same count.
    const proj = { domain: 'd', project: 'p', needs: k.reasons, needRows: k.rows, resumes: false, keptAt: fresh };
    const listed = HM.homeNeeds({ now, projects: [proj] });
    if (simple > 0 && listed.length !== simple) bad.push(f + ' home’s list disagrees');
    if (simple === 0 && listed.length) bad.push(f + ' home raised a need from a clear reading');
    if (PM.keptReadingNeeds(reading, stale, now).state !== 'old') bad.push(f + ' a 3-day-old reading is not old');
    checked++;
  }
  ok(checked >= 15 && bad.length === 0, 'over every real setup payload: one count, the same in Home\'s needs list and the sidebar\'s function (' + checked + ' payloads)', bad.join('; '));
  ok(PM.keptReadingNeeds(null, fresh, now).state === 'none' && PM.keptReadingNeeds({}, null, now).state === 'old', 'no reading → none; a reading with no time → old (never fresh by default)');
  eq(HM.KEPT_READING_FRESH_MS, PM.KEPT_READING_FRESH_MS, 'one day rule, declared once');
}

// ═════════════════════════════════════════════════════════════════════════
section('§8 gate final #4 — the folder in the user\'s terms, never a temp path');
{
  const { displayFolderPath: d } = await import('../src/brain/display-path.js');
  const mac = { home: '/Users/ann', tmp: '/var/folders/r0/abc/T' };
  eq(d('/Users/ann/Curator', mac), '~/Curator', 'the home folder reads ~');
  eq(d('/Users/annabel/Curator', mac), '/Users/annabel/Curator', 'another user\'s folder that merely starts the same is not shortened');
  eq(d('/var/folders/r0/x/T/curator-demo/domains', mac), null, 'a macOS temp folder is never shown');
  eq(d('/private/tmp/e2e/domains', mac), null, '/private/tmp is never shown');
  eq(d('/Volumes/Ext/brain', mac), '/Volumes/Ext/brain', 'a folder outside home is shown as it is');
  const win = { home: 'C:\\Users\\ann', tmp: 'C:\\Users\\ann\\AppData\\Local\\Temp' };
  eq(d('C:\\Users\\ann\\Curator', win), '~/Curator', 'Windows: the home folder reads ~');
  eq(d('C:\\Users\\ann\\AppData\\Local\\Temp\\x', win), null, 'Windows: a temp folder is never shown');
  const h8 = page([], { folder: '' });
  ok(/your knowledge folder · plain markdown, yours/.test(words(h8)) && !/\/var\/folders/.test(h8), 'with no showable folder the quiet line says "your knowledge folder"');
}

section('§9 REAUDIT minor 4 (v4.11.1) — Home counts the remembered open duplicate pairs, as the domain header does');
{
  const HS = await import('../src/brain/health-summary.js');
  const HMOD = await import('../src/public/next/views/domain/health-model.js');
  // A clean report: every choice is a remembered pair the AI found (one of them a high spelling variant).
  const report = { scannedAt: ago(0.1), brokenLinks: [], orphans: [], crossFolderDupes: [], hyphenVariants: [], folderPrefixLinks: [], missingBacklinks: [], indexDrift: [], summaryLinkSections: [] };
  const remembered = [
    { keepSlug: 'neural-network', keepFolder: 'concepts', removeSlug: 'neural-networks', removeFolder: 'concepts', confidence: 'high', spellingVariant: true },
    { keepSlug: 'difference-engine', keepFolder: 'entities', removeSlug: 'babbage-engine', removeFolder: 'entities', confidence: 'medium', spellingVariant: false },
  ];
  // The header's count: the open page's own rows (domains.js healthChoiceInputs → choiceRows).
  const header = HMOD.choiceRows(report, { pairs: remembered, batch: remembered.filter((p) => p.confidence === 'high' && p.spellingVariant) }).length;
  const kept = HS.countChoicesAndFree(report, { remembered });
  const dom = { slug: 'x', displayName: 'X', pageCount: 5, health: { count: 0, choices: kept.choices, free: kept.free, stale: false, scannedAt: ago(0.1) } };
  const n = HM.homeNeeds({ domains: [dom], now: NOW });
  ok(header === 2 && kept.choices === header, 'the kept choices equal the header\'s (' + kept.choices + ' / ' + header + ')');
  ok(n.length === 1 && n[0].title === header + ' choices wait in X', 'Home says "' + header + ' choices wait" — never "Healthy" while the header says choices wait', JSON.stringify(n.map((x) => x.title)));
  // CONTROL: without the remembered pairs the summary would have said none (the bug).
  ok(HS.countChoicesAndFree(report).choices === 0 && HM.homeNeeds({ domains: [{ ...dom, health: { ...dom.health, choices: 0 } }], now: NOW }).length === 0, 'CONTROL: the report alone holds no choice, so the old count made Home say nothing');
  // V-8 (a), owner 2026-12-03: §3's re-read word is "Check again" (shared/verbs.js CHECK_AGAIN).
}

section('§10 fix round 2 — H8 / E1 / E2 / E3: the backup-driven needs are ONE row with Back up now');
{
  const proj = (rows) => ({ domain: 'd', project: 'exhibit-site', lastWriteAt: ago(0.1), keptAt: ago(0.01), needs: rows.map((r) => r.title), needRows: rows });
  const incoming = { title: 'MacBook Pro saved newer handoffs; they’re waiting in your backup on GitHub.', kind: 'sync-incoming', computerName: 'MacBook Pro', use: '' };
  const folder = { title: 'This project’s folder is not set on this computer.', kind: 'repo-unset', needId: 'folder', use: '' };
  const stale = { configured: true, lastSync: ago(96), changesCount: 15, needs: [{ id: 'stale-changes', count: 15, days: 4 }], needsCount: 1 };
  const n = HM.homeNeeds({ projects: [proj([incoming, folder])], sync: stale, now: NOW });
  ok(n.length === 2 && !n.some((x) => /saved newer (notes|handoffs)/.test(x.title)), 'H8: "MacBook Pro saved newer handoffs" is not a row of its own beside the Backup need', JSON.stringify(n.map((x) => x.title)));
  const b = n.find((x) => x.brain === 'backup');
  ok(b && b.fix.kind === 'back-up-now' && b.fix.label === 'Back up now' && /Back up now also brings in MacBook Pro’s newer handoffs/.test(b.detail), 'H8/E1/OQ-6: ONE Backup row, its press Back up now, saying it also brings in MacBook Pro’s newer handoffs', b);
  const f = n.find((x) => x.brain === 'agents');
  ok(f && f.fix.kind === 'door', 'H8: a project fix is its door into Setup (v4.17.0)');
  const alone = HM.homeNeeds({ projects: [proj([incoming])], sync: { configured: true, lastSync: ago(1), changesCount: 0, needs: [], needsCount: 0 }, now: NOW });
  // v4.12.1 fix round 1 (audit F2): RETIRED BY NAME 'E1: with no Backup need,
  // the newer notes are ONE Backup row whose primary is Back up now' — incoming
  // changes are never a Backup need (C-10). The row is the PROJECT's, tagged
  // Agents' brain with its name, and keeps Back up now as its press.
  ok(alone.length === 1 && alone[0].brain === 'agents' && alone[0].fix.kind === 'back-up-now' && alone[0].primary === true && /^MacBook Pro saved newer handoffs$/.test(alone[0].title) && alone[0].detail === 'Project exhibit-site · Back up now brings them here',
    'F2: with no Backup need, the newer notes are an Agents’ brain row naming the project, its press Back up now', alone);
  ok(!alone.some((x) => x.brain === 'backup') && !alone.some((x) => /^backup:/.test(x.key)), 'F2: no row tagged Backup when the backup has no need', alone);
  // A backup that ran AFTER the reading was kept brought the notes in: no row.
  const after = HM.homeNeeds({ projects: [{ ...proj([incoming]), keptAt: ago(2) }], sync: { configured: true, lastSync: ago(0.5), changesCount: 0, needs: [], needsCount: 0 }, now: NOW });
  ok(after.length === 0, 'F2: a backup later than the kept reading → no "saved newer notes" row (it would be false)', after);
  const before = HM.homeNeeds({ projects: [{ ...proj([incoming]), keptAt: ago(0.5) }], sync: { configured: true, lastSync: ago(2), changesCount: 0, needs: [], needsCount: 0 }, now: NOW });
  ok(before.length === 1, 'F2 control: a backup EARLIER than the reading keeps the row', before);
  const tok = HM.homeNeeds({ sync: { configured: true, lastSync: ago(1), needs: [{ id: 'token-refused' }], needsCount: 1 }, now: NOW });
  ok(tok[0].fix.kind === 'door' && tok[0].fix.door.flow === 'github-token' && tok[0].fix.door.args.row === 'backup', 'a refused token leads to its row in Setup › GitHub access (v4.20.0)', tok[0].fix);
  {
    const item = { key: 'github:backup', kind: 'github', level: 'amber', title: 'Backup · GitHub token', detail: 'x', target: { section: 'github', flow: 'github-token', args: { row: 'backup' } } };
    const lv = HM.homeLevels(tok, { known: true, items: [item], count: 1 });
    ok(lv.amber.length === 1 && lv.badge === 1 && lv.amber[0].fix.door.args.row === 'backup', 'Setup lists the same token: one row and one count, not two', lv.amber.map((r) => r.key));
    ok(HM.homeLevels(tok, { known: true, items: [], count: 0 }).amber.length === 1, 'and while Setup does not list it, Home still does');
  }
  ok(/data-hm-act="back-up-now"/.test(page(n)), 'the row draws the Back up now press (data-hm-act="back-up-now")');
  // E3: the Claude app's code is "CA" everywhere.
  const PM = await import('../src/public/next/views/projects/model.js');
  ok(PM.monogram('claude-desktop', 'Claude app') === 'CA', 'E3: the Claude app chip reads "CA"');
}

// The REAL rule, so Home's item shape (snoozeItemOf) and the server's fingerprint are one.
const RULES = [{ ...(await import('../src/public/next/shared/needs-snooze-rule.js')), name: 'real rule' }];

(await import('../src/public/next/shared/put-away.js')).__setPutAway({ items: [], oks: [] });   // read, nothing put away: the presses are offered
section('§12 Not now on every need: one day for what is serious, three for the rest (v4.26.0)');
for (const RULE of RULES) {
  console.log('  — with the ' + RULE.name);
  const proj = { domain: 'projects', project: 'exhibit-site', lastWriteAt: ago(0.2), keptAt: ago(0.1), needs: ['x', 'y'], resumes: false,
    needRows: [{ title: 'OpenCode · Instructions old', tool: 'opencode', use: 'used on this computer 4 days ago' },
      { title: 'Antigravity · Saves under another name', tool: 'antigravity', use: '' }] };
  const base = { domains: [DOMAINS[0]], projects: [proj], now: NOW,
    sync: { configured: true, lastSync: ago(2), changesCount: 20, needs: [{ id: 'stale-changes', count: 20, days: 4 }], needsCount: 1 },
    team: { enabled: true, connections: [TEAM.connections[0]] } };
  const all = HM.homeNeeds(base);
  const keyOf = (re) => (all.find((x) => re.test(x.title)) || {}).snoozeKey;
  eq(keyOf(/choices wait in Early Computing/), 'you:early-computing:health-choices', 'a Health choice carries the key you:<domain>:health-choices');
  eq(keyOf(/OpenCode · Instructions old/), 'agents:projects/exhibit-site:opencode:instructions-old', 'a harness need carries agents:<domain>/<project>:<harnessId>:<reasonId>');
  // Nothing read yet: nothing is snoozable, nothing is snoozed (fail-safe).
  const none = HM.applySnooze(all, { rule: RULE, items: null, now: NOW });
  ok(none.active.length === all.length && none.active.every((x) => !x.snoozable) && !none.snoozed.length, 'no snooze reading → nothing offered, nothing hidden');
  const noRule = HM.applySnooze(all, { rule: null, items: [], now: NOW });
  ok(noRule.active.every((x) => !x.snoozable), 'no rule → nothing offered');
  const s0 = HM.applySnooze(all, { rule: RULE, items: [], now: NOW });
  const by = (re) => s0.active.find((x) => re.test(x.title));
  // v4.26.0 (owner, 2026-12-28): every warning can be put away. What is serious only for one day, and it stays in the number.
  ok(s0.active.every((x) => x.snoozable), '★ every row of the list offers Not now', s0.active.filter((x) => !x.snoozable).map((x) => x.key));
  const page0 = page(all, { off: { rule: RULE, items: [], now: NOW } });
  const clockLabel = (re) => {
    const li = page0.split('<li class="hn-need').find((x) => re.test(x)) || '';
    return (/aria-label="(Not now · back [^"]+)"/.exec(li) || ['', ''])[1];
  };
  ok(/back tomorrow$/.test(clockLabel(/not backed up/)) && /back tomorrow$/.test(clockLabel(/Saves under another name/)), '★ a backup need and a save in the wrong place: back tomorrow', [clockLabel(/not backed up/), clockLabel(/Saves under/)]);
  ok(/back in 3 days/.test(clockLabel(/ready to send/)) && /back in 3 days/.test(clockLabel(/Instructions old/)), 'the rest: back in 3 days', [clockLabel(/ready to send/), clockLabel(/Instructions old/)]);
  const putRow = (x, h = 20) => ({ key: x.putItem.key, until: new Date(NOW + h * 3600 * 1000).toISOString(), fingerprint: RULE.fingerprintOf(x.putItem), snoozedAt: ago(1), ...(x.putItem.n ? { n: x.putItem.n } : {}) });
  const it1 = by(/choices wait/), it2 = by(/Instructions old/), it3 = by(/not backed up/);
  const items = [it1, it2, it3].map((x) => putRow(x));
  const lv = (needs, list = items, now = NOW) => HM.homeLevels(needs, null, { rule: RULE, items: list, now });
  const l0 = lv(all, []), l1 = lv(all);
  eq(l1.put.length, 3, 'three put off: all are kept, as put off');
  eq(l1.badge, l0.badge - 1, '★ the number loses "Instructions old" only: the backup need still counts, a Health choice never did');
  ok(!l1.amber.some((x) => /not backed up/.test(x.title)), 'and its row is off the list');
  // The matter changes, or gets worse: it is back at once. A little more of the same is the same matter.
  const more = HM.homeNeeds({ ...base, domains: [{ ...DOMAINS[0], health: { ...DOMAINS[0].health, choices: 5 } }] });
  ok(lv(more).grey.some((x) => /5 choices/.test(x.detail)) && lv(more).put.length === 2, 'the Health choices changed (3 → 5): back early, the others stay put off');
  const stale = (count, days = 4) => HM.homeNeeds({ ...base, sync: { ...base.sync, needs: [{ id: 'stale-changes', count, days }] } });
  const back = (needs) => lv(needs).amber.some((x) => /not backed up/.test(x.title));
  ok(!back(stale(23, 5)), '★ three changes more, a day older: the same matter, still put off');
  ok(back(stale(41)), '★ twice as many: worse, back at once');
  ok(!HM.homeLevels(HM.homeNeeds({ ...base, sync: { ...base.sync, lastSync: ago(0.1) } }), null, { rule: RULE, items, now: NOW }).amber.some((x) => /not backed up/.test(x.title)), 'a failed try moves the time of the last fetch: that alone brings nothing back');
  ok(back(HM.homeNeeds({ ...base, sync: { ...base.sync, needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }, { id: 'stale-changes', count: 41, days: 4 }] } })), 'and another need beside it hides nothing');
  // A re-read hours later (its "checked ‹age›" detail moved on) is the SAME need.
  const later = HM.homeNeeds({ ...base, now: NOW + 5 * 3600 * 1000 });
  ok(later.find((x) => /choices wait/.test(x.title)).detail !== it1.detail && lv(later, items, NOW + 5 * 3600 * 1000).put.length === 3, 'an age that moved on does not bring it back');
  eq(lv(all, items, NOW + 21 * 3600 * 1000).put.length, 0, 'past its time, it is back');
  // Over: its Not now goes with it, so the same thing next time is a new row. Never from half a reading.
  const calm = lv(HM.homeNeeds({ ...base, sync: { ...base.sync, needs: [] } }));
  const red = { key: 'cant:codex', until: items[0].until, fingerprint: 'f1-00000000' };
  eq(HM.overKeys(calm, [...items, red], true).join(), 'cant:codex', '★ the agent works again: its Not now is forgotten; Backup’s stays, the next backup that works ends it');
  ok(!HM.overKeys(calm, [...items, red], false).length && !HM.overKeys(l1, items, true).length, 'but not after half a reading, and not while it lasts');
  // The in-place fold holds put-off rows (no See all, no .kit-put line in Simple).
  const off = { rule: RULE, items, now: NOW };
  const simple = page(all, { off }), sw = words(simple);
  ok(!/kit-put|hm-see-all|See all /.test(simple) && /3 put off, back (today|tomorrow|[A-Z])/.test(sw), '★ the fold button says all three put-off rows, with no See all or .kit-put', sw.slice(0, 500));
  const openSimple = page(all, { off, nearUi: { more: true } });
  ok((openSimple.match(/id="hm-unsnooze-/g) || []).length === 3 && /Show again/.test(openSimple), 'the fold lists all three, each with Show again');
  // Only one serious amber row, put off (no grey row): never "Nothing needs you"; the head keeps its number; fold holds it with Show again.
  const onlyB = HM.homeNeeds({ domains: [], now: NOW, sync: base.sync });
  const bOff = { rule: RULE, items, now: NOW };
  const pb = page(onlyB, { off: bOff });
  ok(!/Nothing needs you/.test(words(pb)) && /Needs you\s*1\b/.test(words(pb)) && /1 put off, back/.test(words(pb)) && HM.homeLevels(onlyB, null, bOff).badge === 1, '★ the only need put off: the number stays 1, says put off in the fold, and nothing is called clear', words(pb).slice(0, 300));
  ok((pb.match(/id="hm-unsnooze-/g) || []).length === 1 && /Show again/.test(words(pb)) && /data-put-back=/.test(pb), '★ the fold lists that one row with Show again', words(pb));
  // Only what has time put off: nothing needs you, and the fold button still says it.
  const onlyOpt = HM.homeNeeds({ domains: [DOMAINS[0]], now: NOW });
  const po = page(onlyOpt, { off: bOff });
  ok(/Nothing needs you/.test(words(po)) && /1 put off, back/.test(words(po)), 'only a Health choice put off: clear, and the fold button says it', words(po).slice(0, 300));
  // The reading of 28 December, 2: a red one put off beside an amber one. Home's heads add up to the rail's number.
  const L = { known: true, needs: [], later: [], count: 1, red: 1, amber: 0, grey: 0, items: [{ key: 'harness:codex', kind: 'agent', level: 'red', title: 'Codex', detail: 'It can’t save.' }] };
  const redIt = RULE.cantItem('codex', 'It can’t save.');
  const lr = HM.homeLevels(onlyB, L, { rule: RULE, items: [{ key: redIt.key, until: items[0].until, fingerprint: RULE.fingerprintOf(redIt), snoozedAt: ago(1) }], now: NOW });
  const hr = NN.needsNearHtml({ levels: lr, unchecked: {}, missing: [] });
  const heads = [...hr.matchAll(/hm-lvl-count[^"]*"[^>]*>(?:<svg[\s\S]*?<\/svg>)?(\d+)/g)].reduce((n, x) => n + Number(x[1]), 0);
  ok(lr.badge === 2 && heads === 2 && /1 can’t work/.test(words(hr)), '★ one red put off, one amber there: Home says 2, as the rail does', [lr.badge, heads, words(hr)]);
}

section('§12b what is the same matter, and what is a new one (the reading of 28 December)');
{
  const R = RULES[0];
  const T = (tasks) => HM.taskNeedRows([{ kind: 'tasks', domain: 'd', project: 'p', tasks }])[0];
  const it = (x) => HM.snoozeItemOf(x), fp = (x) => R.fingerprintOf(it(x));
  const q1 = T([{ id: 'T-007', why: 'blocked', question: 'Which  colour?' }]);
  ok(it(q1).key === 'asks:d/p:T-007' && R.isSerious(it(q1).key) && R.snoozeMs(it(q1).key) === R.SERIOUS_MS, '★ an agent’s question: the agent stands still, so back tomorrow and still counted', it(q1));
  ok(JSON.stringify(it(q1)) === JSON.stringify(R.askItem('d', 'p', 'T-007', '“Which colour?”')), '★ the same key and words as on its project’s page');
  ok(!R.isSerious(it(T([{ id: 'T-007', why: 'merge' }])).key), 'a merge that waits is not: 3 days');
  const two = (q) => T([{ id: 'T-007', why: 'blocked', question: 'Which colour?' }, { id: 'T-009', why: 'blocked', question: q }]);
  ok(R.isSerious(it(two('a')).key) && fp(two('a')) !== fp(two('b')) && it(two('a')).key !== it(q1).key, 'two questions are one row here; either one changing brings it back');
  const NS = (tasks) => HM.teamNeedRows([{ kind: 'not-sent', key: 'not-sent:d/p', title: 'Project p', detail: 'The handoff for ' + tasks + ' was not sent', domain: 'd', project: 'p', fix: { kind: 'page', label: 'Open Tasks…', target: { view: 'projects' } } }])[0];
  ok(it(NS('T-1')).key === it(NS('T-2')).key && fp(NS('T-1')) !== fp(NS('T-2')), '★ a second handoff that stayed here is a new matter');
  const ST = (reason) => HM.teamNeedRows([{ kind: 'team-stopped', key: 'team-stopped:d/p', reason, title: 'Project p', detail: 'x', domain: 'd', project: 'p', fix: { kind: 'door', label: 'Fix in Setup', target: { section: 'agents-brain' } } }])[0];
  ok(fp(ST('team-no-access')) !== fp(ST('team-second-writer')) && !R.isSerious(it(ST('team-no-access')).key), '★ a team stopped for another reason is a new matter');
  ok(it(ST('team-token-refused')).key === 'refused:d/p' && R.isSerious(it(ST('team-token-refused')).key) && JSON.stringify(it(ST('team-token-refused'))) === JSON.stringify(R.teamStoppedItem('d', 'p', 'team-token-refused', 'other words')), '★ a refused Team token: serious, one key with its project’s page');
  const lane = (detail) => ({ key: 'backup:lane', brain: 'backup', title: 'The fast lane stopped', detail });
  ok(fp(lane('a')) !== fp(lane('b')), 'the fast lane stopped for another cause: a new matter');
  const clear = { red: [], amber: [], grey: [], put: [] };
  eq(HM.overKeys(clear, [{ key: 'backup:secret-in-repo' }, { key: 'backup:nested-repo' }, { key: 'backup:last-run-failed' }, { key: 'asks:d/p' }, { key: 'asks:d/p:T-007' }], true).join(), 'backup:secret-in-repo,backup:nested-repo,asks:d/p', '★ a secret that is gone takes its Not now along: the next one is another');
}

section('§13 v4.13.0 N-4 / N-6 — who is at work (the sentence, who asks, and the widget)');
{
  const P = {
    ok: true, now: new Date(NOW).toISOString(), thisComputer: { name: 'MacBook Pro' },
    here: [
      { id: 'claude-desktop', label: 'Claude app', kind: 'harness', state: 'in-use-now', inUseNow: true, openNow: true, lastUsedAt: ago(0.05), chat: { lastUsedAt: ago(24 * 35) } },
      { id: 'antigravity', label: 'Antigravity', kind: 'harness', state: 'open-now', openNow: true, openSince: ago(0.2), lastUsedAt: null },
      { id: 'opencode', label: 'OpenCode', kind: 'harness', state: 'used', lastUsedAt: ago(96) },
    ],
    hereIdle: [{ id: 'codex', label: 'Codex', lastUsedAt: ago(24 * 35) }, { id: 'cursor', label: 'Cursor', lastUsedAt: ago(24 * 60), openNow: true }],
    others: [{ key: 'install:0a0b0c', name: 'Mac mini', open: [{ harnessId: 'antigravity', label: 'Antigravity' }], saves: [{ harnessId: 'antigravity', label: 'Antigravity', at: ago(72), project: 'exhibit-site' }] }],
  };
  const m = HM.presenceModel(P, { now: NOW });
  eq(m.chips.map((c) => c.id + ':' + c.state).join(' '), 'claude-desktop:in-use-now antigravity:open-now cursor:open-now', 'in use now, then open now; one used 4 days ago, or set up later, is not at work');
  const P2 = JSON.parse(JSON.stringify(P));
  P2.here.push({ id: 'claude-desktop', label: 'Claude app', kind: 'chat-app', lastUsedAt: ago(1) });
  eq(HM.presenceModel(P2, { now: NOW }).chips.filter((c) => c.id === 'claude-desktop').length, 1, 'N-6: the Claude app is one row even when its chat comes as its own entry');
  const chatOnly = HM.presenceModel({ ...P, here: [], hereIdle: [{ id: 'claude-desktop', label: 'Claude app', state: 'set-up-later', chat: { lastUsedAt: ago(2) } }] }, { now: NOW });
  ok(chatOnly.chips.every((c) => c.state === 'chat' && !c.live && !c.open), 'gate 8: a chat alone is never an agent at work', chatOnly.chips);
  ok(m.others[0].saves.length === 1 && m.others[0].name === 'Mac mini', 'another computer: one row per agent, from what it saved');
  eq(HM.presenceStateOf({ inUseNow: true }) + ' ' + HM.presenceStateOf({ openNow: true }) + ' ' + HM.presenceStateOf({}), 'in-use-now open-now used', 'derived states for an older server');
  eq(HM.homeLine(null, m), '', 'nobody on a task: Home says nothing (what works stays quiet)');
}

section('§13b v4.19.0 — what a Team project adds to Needs you, as the server words it');
{
  const NSUM = await import('../src/brain/needs-summary.js');
  const from = { person: 100, name: 'Ana Kos', agent: 'Claude Code', computer: 'MacBook Pro', as_of: ago(0.25) };
  const view = { key: 'u100-7f3c9a21', owner: { id: 100, shown: 'Ana Kos' }, me: { id: 200 }, people: [{ id: 200, name: 'Ben Ito', shown: 'Ben Ito' }, { id: 300, name: 'Cara Lund', shown: 'Cara Lund' }],
    offers: [{ kind: 'build', task: 'T-009', title: '<b>Highlight</b>', from }], orchestratorOffer: { person: { id: 200 }, number: 3, toYou: true }, held: [] };
  const status = { state: 'stopped', held: [{ person: 200, computer: '1a2b3c4d', by: { id: 300 }, at: ago(0.1) }], notSent: [{ path: 'projects/u100-7f3c9a21/tasks/T-007.md' }] };
  const rows = NSUM.teamNeedsRows([{ domain: 'work', project: 'ticket-search', view, status }], NOW);
  eq(rows.map((x) => x.kind).join(), 'offer,offer,held-back,not-sent,team-stopped', 'control: the server’s own rows, every kind');
  const needs = HM.homeNeeds({ taskNeeds: rows, now: NOW });
  ok(needs.length === 5 && needs.every((n, i) => n.key === rows[i].key && n.title === rows[i].title && n.detail === rows[i].detail && n.fix.label === rows[i].fix.label), '★ title, detail, key and button exactly as the server sends them', needs.map((n) => n.title));
  const split = HM.applySnooze(needs, { rule: { isSnoozable: () => true, isSnoozed: () => false }, items: [], now: NOW });
  const lv = HM.homeLevels(split.active, { known: true, items: [], projects: [], count: 0 });
  ok(lv.amber.length === 5 && lv.badge === 5 && split.active.every((x) => x.snoozable && /^(offer|held-back|not-sent|team-stopped):/.test(x.putItem.key)), 'each is amber, counted once, and each can be put off under the server’s own key');
  const html = NN.needsNearHtml({ levels: lv, unchecked: {}, missing: [] }, { more: true });
  const lis = html.split('<li class="hn-need').slice(1);
  ok(lis.every((l) => ((l.split('<span class="hn-acts">')[1] || '').split('</span></div>')[0].match(/<button /g) || []).length === 2 && (l.match(/data-put-away=/g) || []).length === 1), '★ one fix for each, and Not now beside it');
  ok(!/<b>Highlight/.test(html) && /&lt;b&gt;Highlight/.test(html), 'a task’s title is another person’s text: drawn as text');
  ok(/data-hm-act="tasks"[^>]*data-hm-task="T-009"/.test(lis[0]) && /data-hm-plan="1"/.test(lis[1]) && /data-hm-held="200-1a2b3c4d"/.test(lis[2]) && /data-hm-task="T-007"/.test(lis[3]), 'the press says where: the task, the role offered, the change held back', lis.map((l) => (/<button [^>]*>/.exec(l) || [''])[0]));
  ok(/data-setup-door="[^"]*&quot;flow&quot;:&quot;team&quot;/.test(lis[4]) && /Fix in Setup/.test(lis[4]), 'a team that stopped: its door into Setup');
  ok(HM.teamNeedRows([{ ...rows[0], fix: null }, { ...rows[0], kind: 'else' }, rows[0], rows[0]]).length === 1, 'a row with no place to go, of a kind nobody knows, or twice: not drawn');
  // F7: one computer by its name, one nobody named or several by their number.
  const inc = (names) => HM.homeNeeds({ sync: { configured: true, needs: [] }, now: NOW, projects: names.map((n, i) => ({ domain: 'work', project: 'p' + i, keptAt: ago(0.1), inUse: true, savedAnywhere: true, needs: ['x'], needRows: [{ title: 'newer', kind: 'sync-incoming', computerName: n, use: '' }] })) })[0];
  eq(inc(['Mac mini']).title, 'Mac mini saved newer handoffs', 'one named computer: its name');
  eq(inc([null]).title + ' | ' + inc(['Unnamed computer']).title, '1 computer saved newer handoffs | 1 computer saved newer handoffs', 'F7: one nobody named is counted, never a name that says nothing');
  eq(inc(['Mac mini', 'Unnamed computer']).title + ' / ' + inc(['Mac mini', 'Unnamed computer']).detail, '2 computers saved newer handoffs / Projects p0 and p1 · Back up now brings them here', 'picture 01’s row');
  // F45: computers are counted, never projects: each row says WHICH computer (the setup check's key).
  const at = (list) => HM.homeNeeds({ sync: { configured: true, needs: [] }, now: NOW, projects: list.map(([computer, n], i) => ({ domain: 'work', project: 'p' + i, keptAt: ago(0.1), inUse: true, savedAnywhere: true, needs: ['x'], needRows: [{ title: 'newer', kind: 'sync-incoming', computer, computerName: n, use: '' }] })) })[0].title;
  eq(at([['install:a1', 'MacBook Pro'], ['install:a1', 'MacBook Pro · 2'], ['install:a1', 'Unnamed computer']]), 'MacBook Pro saved newer handoffs', 'F45: three projects of ONE computer, named differently in each: one computer, by its name');
  eq(at([['install:a1', 'Unnamed computer'], ['install:a1', 'Unnamed computer · 2']]), '1 computer saved newer handoffs', 'F45: one unnamed computer in two projects is one');
  eq(at([['install:a1', 'Unnamed computer'], ['install:b2', 'Unnamed computer']]), '2 computers saved newer handoffs', 'F45: two unnamed computers are two');
}

section('§13c v4.19.0 — one presence answer: Home asks nothing more for a Team project');
{
  const SRC13 = readFileSync(new URL('../src/public/next/views/home.js', import.meta.url), 'utf8');
  ok(!/\/api\/team/.test(SRC13), 'no request to /api/team from Home: the presence answer carries its `teams`');
}

section('§14 a paused automatic backup is a word at the foot, never a need of its own');
{
  ok(HM.homeNeeds({ sync: { configured: true, lastSync: ago(2), changesCount: 20, needs: [], auto: { enabled: true, lastOutcome: 'waiting-for-back-up-now' } }, now: NOW }).length === 0, '§6-8: it adds no Needs you row by itself');
}

section('§15 v4.13.0 the ONE automatic-backup switch (Backup › Connection, §6-4) and the domain’s grey snoozed line');
{
  const SM = await import('../src/public/next/views/sync/model.js');
  const SPg = await import('../src/public/next/views/sync/page.js');
  ok(SM.autoBackupModel(null) === null && SM.autoBackupModel({}) === null, 'an older server (no `auto`): no switch is drawn rather than a guessed one');
  const off = SM.autoBackupModel({ ok: true, enabled: false, intervalMin: 15, last: null, nextAt: null });
  ok(off && off.enabled === false && /every backup is a press/.test(off.sub), 'off by default says so');
  const paused = SM.autoBackupModel({ enabled: true, last: { at: ago(0.2), outcome: 'needs-you-deletions' } });
  ok(paused.paused && paused.sub === 'Automatic backup paused · Back up now to decide', '§6-8: a refused automatic backup is a quiet paused state');
  // Integration: the server's `paused` is the authority — a refused token
  // records 'failed' yet is a pause; status.auto carries `paused` too.
  const tokenPaused = SM.autoBackupModel({ enabled: true, last: { at: ago(0.2), outcome: 'failed' }, paused: 'failed' });
  ok(tokenPaused.paused && tokenPaused.sub === 'Automatic backup paused · Back up now to decide', 'a pause the server reports (a refused token, last outcome "failed") is said as paused on the drawer', tokenPaused.sub);
  const sent = SM.autoBackupModel({ enabled: true, lastAt: ago(0.2), lastOutcome: 'sent' });
  ok(!sent.paused && /^Last automatic backup sent changes · /.test(sent.sub), 'the status reading’s `auto` shape works too', sent.sub);
  // v4.24.0: the switch stands in its row on the Backup page.
  const rowsF = SM.backupFacts({ status: { configured: true, repoUrl: 'https://github.com/you/my-brain' }, remote: null, overview: null, originals: null, computers: null });
  const body = (a, busy) => SPg.backupRowsHtml(SM.backupRows(rowsF, Date.now(), { auto: a }), busy);
  ok(/role="switch"[^>]*aria-checked="false"/.test(body(off)) && /^Automatic backup .*Off: every backup is a press of Back up now/.test(words(body(off))), 'the row draws the switch and says what it does', words(body(off)));
  ok(!/role="switch"/.test(body(null)), 'no `auto` → no switch');
  ok(/role="switch"[^>]*aria-disabled="true"/.test(body(off, true)), 'while a backup runs the switch waits (aria-disabled)');
  const DM = await import('../src/public/next/views/domain/model.js');
  const g = DM.healthMark({ n: 3, free: 0, snoozedUntil: '2026-12-08T09:00:00.000Z', now: Date.parse('2026-12-06T09:00:00.000Z') });
  ok(g.kind === 'off' && /^3 choices wait · snoozed until (Mon|Tue|Wed) \d+ Dec$/.test(g.word), 'N-8: snoozed, the domain’s state line is grey with its day — never hidden', g);
  ok(DM.healthMark({ n: 3, free: 0, snoozedUntil: '2026-12-01T09:00:00.000Z', now: Date.parse('2026-12-06T09:00:00.000Z') }).kind === 'needs-you', 'past its day: ◆ again');
  ok(DM.healthMark({ n: 3, free: 0 }).kind === 'needs-you', 'not snoozed: ◆ as before');
}

section('§16 v4.13.0 fix round (audit F4/F5) — ONE snooze rule on Your brain and Agents’ brain');
{
  const { functionSource } = await import('./test-helpers/source-scan.js');
  const RULE16 = await import('../src/public/next/shared/needs-snooze-rule.js');
  const DOMAINS_SRC = readFileSync(new URL('../src/public/next/views/domains.js', import.meta.url), 'utf8');
  const MEMORY_SRC = readFileSync(new URL('../src/public/next/views/memory.js', import.meta.url), 'utf8');
  const T = Date.parse('2026-12-06T10:00:00Z');
  const until = new Date(T + 2 * 86400e3).toISOString();
  const entry = (key, item) => ({ key, until, fingerprint: RULE16.fingerprintOf(item), snoozedAt: new Date(T).toISOString() });
  // domains.js snoozedUntilFor, lifted with its module state.
  const forDomain = (items) => new Function('SNOOZE_RULE', 'domainSnoozes', 'Date',
    functionSource(DOMAINS_SRC, 'snoozedUntilFor') + '\nreturn snoozedUntilFor;')(RULE16, items, { now: () => T, parse: Date.parse });
  const key = RULE16.healthChoicesKey('night-sky');
  const f = forDomain([entry(key, { key, count: 3 })]);
  ok(f({ slug: 'night-sky' }, 3) === until, 'F5: the same count snoozed on Home → the domain says it is snoozed (its until)');
  ok(f({ slug: 'night-sky' }, 4) === undefined, 'F5: ★ a CHANGED count is not grey (it came back)');
  ok(f({ slug: 'early-computing' }, 3) === undefined && forDomain(null)({ slug: 'night-sky' }, 3) === undefined && f({ slug: 'night-sky' }, 0) === undefined,
    'F5: another domain, no reading, or nothing waiting → not snoozed');
  // The two Your brain marks: the sidebar row and the Health tab.
  const DM = await import('../src/public/next/views/domain/model.js');
  const tabs = (snoozed) => DM.domainTabItems({ counts: { pages: 6, choices: 3, choicesSnoozed: snoozed } }).find((t) => t.id === 'health');
  ok(tabs(false).need === 3 && tabs(true).need === undefined && tabs(true).count === 3, 'F4: the Health tab’s ◆ 3 becomes a plain 3 when snoozed (still said)', JSON.stringify([tabs(false), tabs(true)]));
  const badge = new Function('markerShape', 'formatAge', functionSource(DOMAINS_SRC, 'domainHealthBadgeHtml') + '\nreturn domainHealthBadgeHtml;')(
    (k) => '<i data-k="' + k + '"></i>', () => null);
  const b0 = badge({ choices: 3 }, T, false);
  const b1 = badge({ choices: 3 }, T, false, until);
  ok(/data-state="needs-you"/.test(b0) && /data-state="off"/.test(b1) && /3/.test(b1) && /snoozed/.test(b1), 'F4: Your brain’s sidebar row: ◆ 3 → a grey 3 “snoozed”', b1);
  // Agents' brain: prjHarnessItem, the same key and item as Home; the reading is shared/put-away.js's.
  const PA16 = await import('../src/public/next/shared/put-away.js');
  const item16 = (word) => new Function('SNOOZE_RULE', 'harnessState', 'snoozeReasonId', functionSource(MEMORY_SRC, 'prjHarnessItem') + '\nreturn prjHarnessItem;')(RULE16, () => ({ word }), HM.reasonId);
  const prj = (items) => (it, d, dom, p) => { PA16.__setPutAway({ items, oks: [] }); return PA16.putOffUntil(item16('Skills old')(it, d, dom, p), T); };
  const hk = RULE16.harnessNeedKey('projects', 'exhibit-site', 'opencode', 'skills-old');
  const data = { tools: [{ id: 'opencode' }] };
  const g = prj([entry(hk, { key: hk, word: 'Skills old' })]);
  ok(g({ tool: 'opencode' }, data, 'projects', 'exhibit-site') === until, 'F4: Agents’ brain finds the need Home snoozed (same key, same item)');
  ok(prj([entry(hk, { key: hk, word: 'Skills missing' })])({ tool: 'opencode' }, data, 'projects', 'exhibit-site') === null, 'F4: ★ a need that changed is not snoozed there either');
  ok(g({ tool: 'opencode' }, data, 'projects', 'lecture-series') === null, 'F4: another project’s need is not snoozed');
}

section('§16b fix round 2 (re-audit R2) — a project that is NOT open drops a snoozed need from its sidebar ◆ too');
{
  const { functionSource } = await import('./test-helpers/source-scan.js');
  const SRC = readFileSync(new URL('../src/public/next/views/memory.js', import.meta.url), 'utf8');
  const items = [{ id: 'a', tool: 'opencode' }, { id: 'b', tool: 'codex' }];
  // v4.17.0: the row's mark is shared/project-mark.js's answer (prjMarkOf); lifted with its helpers.
  const PM = await import('../src/public/next/shared/project-mark.js');
  const DRS = await import('../src/public/next/views/projects/doors.js');
  const src = 'const prjRowState = () => null;\n' + ['prjMarkOf', 'prjNeedRow', 'prjReasonWord'].map((n) => functionSource(SRC, n)).join('\n');
  const RULE16b = await import('../src/public/next/shared/needs-snooze-rule.js');
  const mark = (snoozedTool, reason = 'instructions-old') => new Function('keyOf', 'state', 'setupKept', 'setupKeptAt', 'needsItems', 'thisMachine', 'putOffUntil', 'prjNeeds', 'kitCount', 'kitMarker',
    'projectMark', 'classOfNeed', 'prjHereName', 'reasonWordOfItem', 'harnessState', 'prjNeedsSummary', 'putAwayItems', 'prjHarnessItem', 'SNOOZE_RULE', 'prjPutNow',
    src + '\nreturn prjMarkOf;')(
    (d, p) => d + '/' + p, { setup: null, activeDomain: 'projects', activeProject: 'other', projectRead: {} }, new Map([['projects/exhibit-site', { tools: [] }]]), new Map([['projects/exhibit-site', new Date().toISOString()]]),
    () => items, () => 'Mac', (x) => (x.key.includes(':' + snoozedTool + ':') ? '2026-12-09T00:00:00Z' : null), () => [],
    (n) => '<count ' + n + '>', () => '', PM.projectMark, DRS.classOfNeed, () => null, () => null, () => ({ word: 'Instructions old' }), null, () => null, (it, data, d, p) => ({ key: 'agents:' + d + '/' + p + ':' + it.tool + ':' + reason }), RULE16b, [])({ domain: 'projects', project: 'exhibit-site', scopeCount: 1 });
  ok(mark('opencode', 'not-connected').count === 2, '★ v4.26.0: a serious one that was put off stays in the number');
  ok(mark(null).count === 2 && mark('opencode').count === 1, '★ R2: the not-open project’s ◆ leaves out the need snoozed on Home (2 → 1)', mark(null).count + ' / ' + mark('opencode').count);
}

section('§17 v4.13.0 fix round 1 (cold gate 3) — automatic backup on the Backup page itself');
{
  const SM17 = await import('../src/public/next/views/sync/model.js');
  const SP17 = await import('../src/public/next/views/sync/page.js');
  const f = { pending: 0, pendingDomains: [], incoming: 0, originals: null, repo: 'github.com/example/my-brain', folder: null };
  const rowsOf = (a) => SM17.backupRows(f, Date.now(), { auto: a });
  const off = rowsOf(SM17.autoBackupModel({ enabled: false, last: null })).find((r) => r.id === 'auto');
  const on = rowsOf(SM17.autoBackupModel({ enabled: true, lastAt: new Date().toISOString(), lastOutcome: 'sent' })).find((r) => r.id === 'auto');
  const paused = rowsOf(SM17.autoBackupModel({ enabled: true, paused: 'waiting-for-back-up-now' })).find((r) => r.id === 'auto');
  ok(off && off.mark === null && off.switchOn === false && on && on.mark === null && on.switchOn === true && paused && paused.mark.word === 'Paused' && /paused/i.test(paused.meta),
    '★ the page has its own Automatic backup row: its switch says On or Off, a mark only when it paused, with the one line', JSON.stringify([off, on, paused]));
  ok(!rowsOf(null).some((r) => r.id === 'auto'), 'an older server (no reading) draws no guessed row');
  ok(/data-tx-info="syn-auto-info"/.test(SP17.backupRowsHtml([off])) && /role="switch"/.test(SP17.backupRowsHtml([off])), 'its switch and its ⓘ ("sends only") are in the row');
}

section('§18 v4.22.0 (C1 F8) — an agent\'s question to the person stands first on Home, with its text');
{
  const HM18 = await import('../src/public/next/views/home/model.js');
  const NS18 = await import('../src/brain/needs-summary.js');
  const task = (id, needsYou, more) => ({ id, needsYou, source: 'report', reportNote: '', note: '', ...more });
  const rows = NS18.taskNeedsRows([
    { domain: 'd', project: 'alpha', on: true, board: { tasks: [task('T-007', 'merge')] } },
    { domain: 'd', project: 'beta', on: true, board: { tasks: [task('T-002', 'merge'), task('T-001', 'blocked', { reportNote: 'Which floor plan do you want,\nA or B? ' + 'x'.repeat(300), note: 'the planner’s note' })] } },
  ]);
  const beta = HM18.taskNeedRows(rows).find((r) => r.short === 'beta');
  ok(/^T-001 asks: “Which floor plan do you want, A or B\? x+…” · T-002 waits for your merge$/.test(beta.detail), '★ the row says the question itself, first, on one line, quoted and bounded', beta.detail);
  ok(beta.detail.length < 240, '...a long question is cut where it shows it', String(beta.detail.length));
  const list = HM18.homeNeeds({ taskNeeds: rows, team: { enabled: true, connections: [] }, projects: [], sync: { configured: true, needs: [{ id: 'never-backed-up' }] } });
  const lv = HM18.homeLevels(list, { known: true, projects: [], items: [{ level: 'amber', key: 'x', title: 'Add an API key', section: 'get-started' }] });
  ok(lv.amber[0] && lv.amber[0].key === 'tasks:d/beta', '★ it is the first of Needs you, before Setup\'s own steps and everything else', lv.amber.map((r) => r.key).join());
  ok(list[0].key === 'tasks:d/beta' && list[0].primary === true, '...and first in the list the widget reads', list.map((r) => r.key).join());
  // v4.23.0 (picture 1): the row shows the question large, and who asks where the presence reading names the task.
  const pres = (more) => HM.presenceModel({ ok: true, here: [{ id: 'antigravity', label: 'Antigravity', kind: 'harness', inUseNow: true, lastUsedAt: ago(0.1), task: { id: 'T-001', title: 'Offline test <kiosk>', state: 'blocked', project: 'beta', ...more } }] }, { now: NOW });
  const li = (presence) => /<li class="hn-need is-question"[\s\S]*?<\/li>/.exec(HP.homePageHtml({ levels: lv, presence, unchecked: {}, missing: [], folder: '~/Curator' }))[0];
  const known = words(li(pres()));
  ok(/“Which floor plan do you want, A or B\? x+…”/.test(known) && /beta · Antigravity asks you · T-002 waits for your merge/.test(known) && /Project beta · Offline test <kiosk>/.test(known) && /Review…/.test(known), '★ its project and task, the question itself, who asks, and what else waits there', known);
  ok(!/<kiosk>/.test(li(pres())), 'an agent’s words are drawn as text');
  const nobody = words(li(pres({ project: 'alpha' })));
  ok(/beta · T-001 asks you · T-002 waits for your merge/.test(nobody) && !/Antigravity/.test(nobody), 'the same task number in another project names nobody', nobody);
  const plain = HM18.taskNeedRows([{ kind: 'tasks', domain: 'd', project: 'p', tasks: [{ id: 'T-001', why: 'blocked' }] }]);
  ok(plain[0].detail === 'T-001 asks you a question', 'a blocked task without words still says it asks', plain[0].detail);
}

section('§19 v4.23.0 — Carry on: the last conversation, the last project, the last source added');
{
  const talk = (id, h, more) => ({ id, domain: 'night-sky', title: 'Question ' + id, createdAt: ago(h + 9), updatedAt: ago(h), ...more });
  const added = { domain: 'early-computing', row: { title: 'Notes on the Analytical Engine', pagesWritten: 23, pages: [...Array(11).keys()].map((i) => 'entities/e' + i + '.md').concat([...Array(8).keys()].map((i) => 'concepts/c' + i + '.md'), ['summaries/s.md']) } };
  const base = { now: NOW, domains: DOMAINS.map((d, i) => ({ ...d, identitySlot: i + 1 })), conversations: [talk('a', 1), talk('b', 3)], cites: { a: 7, b: 2 }, added };
  const kinds = (o) => CARRY.carryCards(o).map((c) => c.kind).join();
  eq(kinds({ ...base, projects: PROJECTS }), 'conversation,project,added', 'with a project');
  eq(kinds({ ...base, projects: [] }), 'conversation,conversation,added', '★ a writer without agents: two conversations');
  eq(kinds({ ...base, projects: [{ domain: 'd', project: 'new', savedAnywhere: false, lastWriteAt: ago(1) }] }), 'conversation,conversation,added', 'a project never saved is nothing to carry on');
  eq(kinds({ now: NOW, domains: [] }), '', 'nothing yet: nothing drawn');
  const tasks = { ok: true, on: true, counts: { todo: 2, 'in-progress': 1, 'in-review': 0, merged: 1, blocked: 1, canceled: 4, done: 0 } };
  const pres = HM.presenceModel({ ok: true, here: ['codex', 'antigravity', 'opencode'].map((id, i) => ({ id, label: id, inUseNow: true, agent: id + '/mac', task: { id: 'T-00' + (i + 1), title: 't', state: 'in-progress', project: i < 2 ? 'tidepool' : 'other' } })) }, { now: NOW });
  const h = page([], { carry: CARRY.carryCards({ ...base, projects: PROJECTS, tasks, presence: pres }) });
  const w = words(h);
  ok(/Project tidepool 1 of 5 done · 2 agents at work/.test(w), '★ the picture’s words: canceled tasks are not counted, nor agents of another project', w);
  ok((h.match(/<rect data-part="off"/g) || []).length === 2 && (h.match(/<rect data-part=/g) || []).length === 5 + 3, 'one part per task; the source’s pages by kind');
  ok(/Conversation Question a 1 2 3 4 5 \+2 7 pages quoted, 1 hr ago/.test(w) && /cur-sb-dot-2/.test(h), 'five numbered pages in the domain’s colour, the rest counted', w);
  ok(/Added Notes on the Analytical Engine Early Computing · 23 pages/.test(w), 'the source, its domain and its pages');
  ok(/data-hm-act="conversation" data-hm-target="night-sky" data-hm-id="a"/.test(h) && /data-hm-act="open" data-hm-domain="projects" data-hm-project="tidepool"/.test(h) && /data-hm-act="added" data-hm-target="early-computing"/.test(h), '★ each opens the thing it names');
  const bare = page([], { carry: CARRY.carryCards({ ...base, cites: {}, projects: PROJECTS, tasks: { ok: true, on: false } }) });
  ok(!/pages quoted/.test(words(bare)) && /Project tidepool saved 12 min ago/.test(words(bare)), 'what could not be read is left out; without a plan the save’s age', words(bare));
  ok(!/<img/.test(page([], { carry: CARRY.carryCards({ ...base, conversations: [talk('x', 1, { title: '<img src=x>' })] }) })), 'a title is drawn as text');
  const newest = CARRY.newestAdded([{ domain: 'a', row: { title: 'A', date: '2026-12-20', finishedAt: '2026-12-20T09:00:00Z' } }, { domain: 'b', row: { title: 'B', date: '2026-12-20', finishedAt: '2026-12-20T11:00:00Z' } }, null, { domain: 'c' }]);
  eq(newest.domain, 'b', 'two domains fed the same day: the later one');
  const first = page([], { hello: true });
  ok(/Drop in what you read It becomes linked pages Ask, with the source beside it/.test(words(first)) && !/id="hm-askbox"|Carry on/.test(first), 'the first launch: three steps, no box to ask nothing');
}

section('§20 v4.22.0 — Home asks who is working once a minute, not twice (B3 no. 8)');
{
  const src = readFileSync(new URL('../src/public/next/views/home.js', import.meta.url), 'utf8');
  const every = Number(/export const PRESENCE_EVERY_MS = ([0-9_]+);/.exec(src)[1].replace(/_/g, ''));
  ok(every === 60000, 'every 60 s (the value scripts/resource-gate.mjs counts with)', String(every));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
