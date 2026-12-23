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
import { readFileSync } from 'node:fs';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const HM = await import('../src/public/next/views/home/model.js');
const HP = await import('../src/public/next/views/home/page.js');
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
const model = (needs, o = {}) => ({ loading: false, levels: HM.homeLevels(needs, null), unchecked: HM.uncheckedSources(o.data || {}), missing: [], ask: null, carry: [], folder: '~/Curator', sentence: '', ...o });
const page = (needs, o) => HP.homePageHtml(model(needs, o));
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
  const lis = html.split('<li class="hm-need').slice(1);
  ok(lis.length === n.length && lis.every((l) => (l.split('</li>')[0].match(/<button /g) || []).filter(Boolean).length === 1), 'one press per row', lis.length);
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
  const at = ['data-level="amber"', 'id="hm-askbox"', 'class="hm-carry"', 'data-level="grey"', 'class="kit-band-quiet"'].map((t) => h.indexOf(t));
  ok(at.every((x, i) => x > 0 && (i === 0 || x > at[i - 1])), '★ in the picture’s order', at);
  ok(!/Who is working where|How your knowledge moves|Activity|This computer:|Rename|The Curator \/ Home|since your last backup|More detail in Pro|Turn on/.test(words(h)), 'what the owner took away is gone', words(h));
  ok(!/\bin[\s-]+sync\b|\bfine\b/i.test(words(h)), 'Home never says "In sync", nor "fine"');
  ok(/Needs you 3/.test(words(h)) && /When you have time 2/.test(words(h)), 'each group says its count once', words(h).slice(0, 200));
  // Pro shows the same needs beside its page: the same rows, words and presses, in the same order.
  const side = HP.needsHtml(model(HM.homeNeeds(DATA), o));
  const rows = (x) => [...x.matchAll(/<li class="hm-need[\s\S]*?<\/li>/g)].map((m) => m[0]);
  ok(rows(side).length === 5 && JSON.stringify(rows(side)) === JSON.stringify(rows(h)), '★ Pro’s side column holds exactly Default’s rows', [rows(side).length, rows(h).length]);
  const loading = HP.homePageHtml({ loading: true });
  ok(/aria-busy="true"/.test(loading) && /Reading what needs you/.test(words(loading)) && !/Nothing needs you/.test(words(loading)), 'loading: a place with words for a screen reader, never "Nothing needs you"');
  const missing = page([], { missing: ['team'] });
  ok(/Team’s brain could not be read just now/.test(words(missing)) && /Check again/.test(words(missing)), 'a part that could not be read is said, with its re-read');
  ok(/could not be read just now/.test(words(HP.needsHtml(model([], { missing: ['team'] })))), '...in Pro too');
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
  ok(/<div class="hm-body"><p class="hm-clear"/.test(html) && /Nothing needs you · 2 domains/.test(words(HP.needsHtml(model([], { unchecked: counts })))), '…first on the page, and in Pro’s side column');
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

section('§12 v4.13.0 N-8 — snooze: "Not now · back in 3 days" on optional needs only');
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
  ok(by(/choices wait/).snoozable && by(/Instructions old/).snoozable, 'a Health choice and "Instructions old" offer Not now (v4.17.0 A9: "Skills old" is never a need at all)');
  ok(!by(/Saves under another name/).snoozable, '§6-3: "Saves under another name" (writes go to the wrong place) is never snoozable');
  ok(!by(/not backed up/).snoozable && !by(/ready to send/).snoozable, 'a Backup need and a Team’s send (a cost) never offer Not now');
  // Belt and braces: even a rule that said yes to everything never snoozes a Backup row.
  const yes = { ...RULE, isSnoozable: () => true, isSnoozed: () => true };
  const forced = HM.applySnooze(all.map((x) => ({ ...x, snoozeKey: x.snoozeKey || 'backup:' + x.key })), { rule: yes, items: all.map((x) => ({ key: x.snoozeKey || 'backup:' + x.key, until: ago(-48) })), now: NOW });
  ok(forced.active.some((x) => x.brain === 'backup' && !x.snoozable) && forced.active.some((x) => x.brain === 'team' && !x.snoozable) && !forced.snoozed.some((x) => x.brain === 'backup' || x.brain === 'team'),
    'a Backup need or a send is never snoozed, whatever a rule says (the view’s own guard)', forced.snoozed.map((x) => x.key));
  // Snooze two: they leave the ◆ count, they stay visible.
  const it1 = by(/choices wait/);
  const it2 = by(/Instructions old/);
  const until = new Date(NOW + 48 * 3600 * 1000).toISOString(); // derived from NOW, never a calendar date (a fixed date went stale on 2026-12-08)
  const items = [it1, it2].map((x) => ({ key: x.snoozeKey, until, fingerprint: RULE.fingerprintOf(HM.snoozeItemOf(x)), snoozedAt: ago(1) }));
  const s1 = HM.applySnooze(all, { rule: RULE, items, now: NOW });
  eq(s1.active.length, all.length - 2, 'two snoozed: the ◆ count drops by two');
  eq(s1.snoozed.length, 2, 'the two are kept, as snoozed');
  ok(s1.active[0].primary === true && s1.active.filter((x) => x.primary).length === 1, 'the first counted row keeps the one primary');
  const line = HM.snoozedLine(s1);
  ok(line && line.count === 2 && line.words === '2 snoozed · back ' + HM.fmtBackDay(until) && /Early Computing · 3 choices · OpenCode · Instructions old/.test(line.what), 'the line: "2 snoozed · back ‹day›" and what they are', line);
  // A change brings it back early (its fingerprint differs).
  const more = HM.homeNeeds({ ...base, domains: [{ ...DOMAINS[0], health: { ...DOMAINS[0].health, choices: 5 } }] });
  const s2 = HM.applySnooze(more, { rule: RULE, items, now: NOW });
  ok(s2.active.some((x) => /5 choices wait/.test(x.title)) && s2.snoozed.length === 1, 'the Health choices changed (3 → 5): it comes back early, the other stays snoozed');
  // A re-read hours later (its "checked ‹age›" detail moved on) is the SAME need: still snoozed.
  const later = HM.homeNeeds({ ...base, now: NOW + 5 * 3600 * 1000 });
  ok(later.find((x) => /choices wait/.test(x.title)).detail !== it1.detail
    && HM.applySnooze(later, { rule: RULE, items, now: NOW + 5 * 3600 * 1000 }).snoozed.length === 2, 'an age that moved on does not bring it back (the fingerprint is over key and title only)');
  // Expiry.
  const s3 = HM.applySnooze(all, { rule: RULE, items, now: Date.parse(until) + 1 });
  eq(s3.snoozed.length, 0, 'past its day, a snoozed need is back in the count');
  // Page: Not now only on snoozable rows; the snoozed line in BOTH modes.
  const m12 = model(s1.active, { snoozed: line });
  const simple = HP.homePageHtml(m12);
  const sw = words(simple);
  const notNowIn = (re) => { const li = simple.split('<li class="hm-need"').find((x) => re.test(x)); return !!li && /Not now · back in 3 days/.test(li); };
  ok(!notNowIn(/not backed up/) && !notNowIn(/ready to send/) && !notNowIn(/Saves under another name/), 'the page draws no Not now on a Backup, send or "Saves under another name" row');
  ok(/2 snoozed · back/.test(sw) && /Early Computing · 3 choices/.test(sw) && /\bShow\b/.test(sw), 'never-hide: the snoozed needs stay visible on the page (the line and Show)');
  ok(/Needs you\s*◆?\s*\d/.test(sw) || /data-state="needs-you"/.test(simple), 'Needs you keeps its count');
  ok((sw.match(/2 snoozed/g) || []).length === 1 && (words(HP.needsHtml(m12)).match(/2 snoozed · back/g) || []).length === 1, 'said once, in Default and in Pro’s side column');
  ok(/hm-snoozed/.test(page(s1.active.filter((x) => x.brain !== 'you'), { snoozed: line })), '...also when nothing stands under "When you have time"');
  // The drawer: each snoozed need with its day and Show again.
  const dr = HP.snoozedDrawerBody(s1.snoozed, HM.fmtBackDay);
  ok((dr.match(/data-hm-unsnooze=/g) || []).length === 2 && /Show again/.test(dr) && words(dr).includes('back ' + HM.fmtBackDay(until)), 'Show: the drawer lists both, each with its day and Show again');
  // All snoozed: the clear line and the snoozed line, never a silent list.
  const onlyOpt = HM.homeNeeds({ domains: [DOMAINS[0]], now: NOW });
  const sAll = HM.applySnooze(onlyOpt, { rule: RULE, items: [{ key: onlyOpt[0].snoozeKey, until, fingerprint: RULE.fingerprintOf(HM.snoozeItemOf(onlyOpt[0])) }], now: NOW });
  const ph = page(sAll.active, { snoozed: HM.snoozedLine(sAll) });
  ok(sAll.active.length === 0 && /1 snoozed · back/.test(words(ph)), 'everything snoozed: the snoozed line still says it (never hidden)');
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
  ok(lv.amber.length === 5 && lv.badge === 5 && split.active.every((x) => !x.snoozable), 'each is amber, counted once, and never offered "Not now"');
  const html = HP.levelsHtml(lv);
  const lis = html.split('<li class="hm-need"').slice(1);
  ok(lis.every((l) => (l.match(/<button /g) || []).length === 1), '★ one press for each');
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
  const body = (a) => SPg.connectionDrawerBody([{ k: 'Repository', v: 'github.com/you/my-brain' }], false, '', a);
  const b0 = body(off);
  ok(/role="switch"[^>]*aria-checked="false"/.test(b0) && /Back up automatically while The Curator is open · every 15 min · sends only/.test(words(b0)), 'the drawer draws the switch with the contract’s words (words.js AUTO_BACKUP)');
  ok(/data-never-pro/.test(b0), 'the switch is in both modes (never Pro-only)');
  ok(!/role="switch"/.test(body(null)), 'no `auto` → no switch');
  ok(/aria-disabled="true"/.test(SPg.connectionDrawerBody([], true, '', off)), 'while a backup runs the switch waits (aria-disabled)');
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
  // Agents' brain: prjSnoozedUntil, the same key and item as Home.
  const prj = (items) => new Function('SNOOZE_RULE', 'prjSnoozes', 'harnessState', 'snoozeReasonId', 'Date',
    functionSource(MEMORY_SRC, 'prjSnoozedUntil') + '\nreturn prjSnoozedUntil;')(RULE16, items, () => ({ word: 'Skills old' }), HM.reasonId, { now: () => T, parse: Date.parse });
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
  const mark = (snoozedTool) => new Function('keyOf', 'state', 'setupKept', 'setupKeptAt', 'needsItems', 'thisMachine', 'prjSnoozedUntil', 'prjNeeds', 'kitCount', 'kitMarker',
    'projectMark', 'classOfNeed', 'prjHereName', 'reasonWordOfItem', 'harnessState', 'prjNeedsSummary', 'prjSnoozes',
    src + '\nreturn prjMarkOf;')(
    (d, p) => d + '/' + p, { setup: null, activeDomain: 'projects', activeProject: 'other', projectRead: {} }, new Map([['projects/exhibit-site', { tools: [] }]]), new Map([['projects/exhibit-site', new Date().toISOString()]]),
    () => items, () => 'Mac', (it) => (it.tool === snoozedTool ? '2026-12-09T00:00:00Z' : null), () => [],
    (n) => '<count ' + n + '>', () => '', PM.projectMark, DRS.classOfNeed, () => null, () => null, () => ({ word: 'Instructions old' }), null, null)({ domain: 'projects', project: 'exhibit-site', scopeCount: 1 });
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
  ok(off && off.mark.word === 'Off' && on && on.mark.word === 'On' && paused && paused.mark.word === 'Paused' && /paused/i.test(paused.meta),
    '★ the page has its own Automatic backup row — Off / On / Paused, with the one line', JSON.stringify([off, on, paused]));
  ok(!rowsOf(null).some((r) => r.id === 'auto'), 'an older server (no reading) draws no guessed row');
  const body = SP17.connectionDrawerBody([{ k: 'Repository', v: 'github.com/example/my-brain' }], false, '', SM17.autoBackupModel({ enabled: false }));
  const tokenRow = (body.match(/<div class="kit-drawer-row[^"]*"[^>]*>(?:(?!<div class="kit-drawer-row).)*For this backup/s) || [''])[0];
  ok(/For this backup/.test(body) && !/data-state="ready"/.test(tokenRow), '★ no ✓ beside the GitHub token\'s door (an action, not a state)', tokenRow.slice(0, 200));
  ok(/data-tx-info="syn-auto-info"|id="syn-auto-info/.test(body), 'the switch’s ⓘ ("sends only") is beside its heading');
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
  const li = (presence) => /<li class="hm-need is-question"[\s\S]*?<\/li>/.exec(HP.levelsHtml(lv, ['amber'], { presence }))[0];
  const known = words(li(pres()));
  ok(/^AG Project beta · Offline test <kiosk> “Which floor plan do you want, A or B\? x+…” Antigravity asks you · T-002 waits for your merge Review…$/.test(known), '★ its project and task, the question itself, who asks, and what else waits there', known);
  ok(!/<kiosk>/.test(li(pres())), 'an agent’s words are drawn as text');
  const nobody = words(li(pres({ project: 'alpha' })));
  ok(/^Project beta “Which/.test(nobody) && /” T-001 asks you · T-002/.test(nobody) && !/Antigravity/.test(nobody), 'the same task number in another project names nobody', nobody);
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
