#!/usr/bin/env node
/**
 * test-home.js — OFFLINE suite: HOME (B-18, owner-approved 2026-12-02; h1).
 *
 * Drives the REAL views/home/model.js and page.js in plain Node:
 *   §1 aggregation truth — Needs you is exactly the things that need you,
 *      counted from the data the app already has: a Shared Brain's pages
 *      waiting (a pull that is behind NEVER), a domain's last Health scan with
 *      issues (never a domain never scanned, never a read-only mirror), a
 *      project's kept reading with needs (never a project with no reading);
 *      each row tagged with its brain; nothing invented when a part could not
 *      be read.
 *   §2 one primary by state — the FIRST row's button, priced when it is a
 *      Send; none when nothing needs you.
 *   §3 never-hide and Pro parity over the real render — Pro adds only the
 *      flow; the price and the reason ride the Send row in Simple; Home never
 *      says "In sync".
 *   §4 the cards — three, one per brain, in order, ≤ 3 rows, the rest counted;
 *      "Not checked" for what was never read, never ✓.
 */
import { readFileSync } from 'node:fs';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

const HM = await import('../src/public/next/views/home/model.js');
const { homePageHtml } = await import('../src/public/next/views/home/page.js');
const { primaryCount } = await import('../src/public/next/shared/bands.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 1200) : '')); }
}
const eq = (a, b, name) => ok(a === b, name, 'got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b));
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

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
  { domain: 'projects', project: 'tidepool', lastWriteAt: ago(0.2), keptAt: ago(0.1), needs: ['Codex reads old instructions', 'Antigravity saves to the wrong place'], resumes: false },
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
  ok(/23 pages are ready to send to Lab Notes/.test(n[0].title), 'the send row says how many and where', n[0].title);
  ok(n[0].detail.includes('The group gets an AI summary of each page, never your original files'), 'it carries the reason line');
  ok(!n.some((x) => x.key === 'team:c2'), 'Star Club (pulled 6 days ago, nothing to send) is NOT a need (B-24)');
  ok(!n.some((x) => x.key === 'team:c3'), 'a pending count that could not be taken is not a need (and not "fine")');
  ok(!n.some((x) => x.key === 'team:c4'), 'a read-only membership sends nothing, so needs nothing');
  ok(!n.some((x) => x.key === 'you:fresh'), 'a domain never scanned is not a need (no invented count)');
  ok(!n.some((x) => /shared-/.test(x.key)), 'a read-only mirror is not one of Your brain’s domains');
  ok(n.some((x) => x.key === 'you:reading' && /before the wiki last changed/.test(x.detail)), 'a stale scan says it was checked before the last change');
  ok(!n.some((x) => /never-read|harbor/.test(x.key)), 'a project with no kept reading, or nothing to do, is not a need');
  ok(n[3].title === 'Codex reads old instructions' && n[4].title === 'Antigravity saves to the wrong place' && /^tidepool/.test(n[3].detail) && n[3].fix.label === 'Fix it in Next session ›',
    'each need is its own row, under its project, sent to Next session (C-14)', n.slice(3));
  eq(HM.homeNeeds({}).length, 0, 'nothing read: nothing listed (never a guess)');
  eq(HM.homeNeeds({ team: { enabled: false, connections: TEAM.connections } }).length, 0, 'Shared Brain off: its connections add nothing');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2 one primary by state');
{
  const n = HM.homeNeeds(DATA);
  eq(n.filter((x) => x.primary).length, 1, 'exactly one row is primary');
  ok(n[0].primary && n[0].fix.kind === 'send' && n[0].fix.paid && n[0].fix.paid.low === 0.02, 'the first row, and its Send carries the price');
  const html = homePageHtml({ pro: false, needs: n, cards: HM.homeCards(DATA), sentence: HM.homeSentence(DATA), flow: HM.homeFlow(DATA), folder: '~/Curator' });
  eq(primaryCount(html), 1, 'the page draws ONE primary');
  ok(/Send 23 ≈ \$0\.020?–\$0\.11/.test(words(html)), 'the primary is Send 23 with its price ON it', words(html).slice(0, 400));
  const quiet = homePageHtml({ pro: false, needs: [], cards: HM.homeCards({}), sentence: 'Plain markdown, yours', flow: null });
  eq(primaryCount(quiet), 0, 'nothing needs you: no primary');
  ok(/Nothing needs you right now/.test(words(quiet)), '…and it says so');
  const onlyHealth = HM.homeNeeds({ domains: DOMAINS });
  ok(onlyHealth[0].primary && onlyHealth[0].fix.label === 'Review…', 'with no send waiting, the first health row is the primary (Review…)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3 never-hide and Pro parity over the real render');
{
  // v4.12.0: with Who is working where (h1) and Pro's 24-hour strip (h2).
  const PRES = JSON.parse(readFileSync(new URL('./fixtures/presence-v412/presence.json', import.meta.url), 'utf8'));
  const model = (pro) => ({ pro, needs: HM.homeNeeds(DATA), cards: HM.homeCards(DATA), sentence: HM.homeSentence(DATA), flow: HM.homeFlow(DATA), folder: '~/Curator',
    presence: HM.presenceModel(PRES, { now: Date.parse(PRES.now) }), activity: HM.activityModel(PRES, { now: Date.parse(PRES.now) }), backupLine: 'this computer backed up 12 min ago' });
  const s = homePageHtml(model(false));
  const p = homePageHtml(model(true));
  const faults = pageParityFaults({ simpleTabs: { home: s }, proTabs: { home: p } });
  ok(faults.length === 0, 'never-hide parity, Simple vs Pro', faults.join('\n      '));
  ok(/How your knowledge moves/.test(words(p)) && !/How your knowledge moves/.test(words(s)), 'the flow is Pro only (B-18)');
  ok(/Who is working where/.test(words(s)) && /Who is working where/.test(words(p)) && words(s).indexOf('Who is working where') < words(s).indexOf('Needs you'), 'h1: Who is working where comes first, in both modes');
  ok(/Activity · last 24 hours/.test(words(p)) && !/Activity · last 24 hours/.test(words(s)), 'h2: the 24-hour strip is Pro density only');
  ok(/24 h ago 12 h ago now/.test(words(p)) && !/used here \(its own log\)/.test(words(p)), 'G11: the strip says its time (24 h ago · 12 h ago · now); the captions say the sources once, no second hint in the head');
  ok(!/\bin[\s-]+sync\b/i.test(words(s) + words(p)), 'Home never says "In sync"');
  ok(/Pulled 6 days ago/.test(words(s)), 'Star Club reads "Pulled 6 days ago" on its card (a state)');
  // h1 (v4.12.0): the header leads with the count — "5 things need you · backed up 2 hr ago".
  ok(/backed up 2 hr ago/.test(words(s)) && /Needs you 5/.test(words(s)), 'the header: backed up ‹age›; the band head counts the rows', words(s).slice(0, 300));
  ok(/Team’s brain · from Early Computing/.test(words(s)), 'each row is tagged with its brain');
  const loading = homePageHtml({ pro: false, loading: true, needs: [], cards: null });
  ok(/aria-busy="true"/.test(loading) && /Reading what needs you/.test(words(loading)), 'loading: skeletons with words for a screen reader');
  const missing = homePageHtml({ pro: false, needs: [], cards: HM.homeCards({}), missing: ['team'] });
  ok(/Team’s brain could not be read just now/.test(words(missing)) && /Check again/.test(words(missing)) && !/Read again/.test(words(missing)), 'a part that could not be read is said, never silently dropped; its re-read is "Check again" (V-8)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4 the cards');
{
  const c = HM.homeCards(DATA);
  eq(c.you.rows.length, 3, 'Your brain: three rows');
  eq(c.you.more, 1, '…and "1 more" (the four non-mirror domains)');
  ok(c.you.rows.every((r) => r.title !== 'Lab Notes'), 'no mirror on Your brain’s card');
  const fresh = HM.homeCards({ domains: [DOMAINS[3]] }).you.rows[0];
  ok(fresh.kind === 'unknown' && fresh.word === 'Not checked', 'a domain never scanned: "Not checked", never ✓');
  eq(HM.homeCards({ domains: [DOMAINS[1]] }).you.rows[0].kind, 'ready', 'a clean, current scan: ✓ Healthy');
  const t = c.team.rows;
  ok(t[0].kind === 'needs-you' && t[0].word === '23 to send', 'Lab Notes: ◆ 23 to send');
  ok(t[1].kind === 'off' && t[1].word === 'Pulled 6 days ago', 'Star Club: ○ Pulled 6 days ago');
  const a = c.agents.rows;
  ok(a[0].kind === 'needs-you' && a[1].kind === 'ready' && a[1].word === 'Resumes' && a[2].word === 'Not checked here', 'Agents’ brain: ◆ needs a step · ✓ Resumes · ○ Not checked here');
  const page = homePageHtml({ pro: false, needs: [], cards: c, sentence: 'x' });
  const order = [...page.matchAll(/class="hm-card" data-brain="([a-z]+)"/g)].map((m) => m[1]).join(',');
  eq(order, 'you,team,agents', 'three cards in brain order');
  ok(/Your brain/.test(words(page)) && /Team’s brain/.test(words(page)) && /Agents’ brain/.test(words(page)), 'one label per brain (B-26)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5 fix round A — one ◆ count per domain (M2), kept readings by age (M6), no path (gate #9)');
{
  const d = (health) => ({ slug: 'x', displayName: 'X', pageCount: 5, health });
  // ◆ counts CHOICES, never the raw issue total.
  const n = HM.homeNeeds({ domains: [d({ count: 9, choices: 3, free: 2, scannedAt: ago(1) })], now: NOW });
  ok(n.length === 1 && /^3 choices wait in X$/.test(n[0].title), 'nine issues, three of them choices: "3 choices wait" (the picture h1)', JSON.stringify(n.map((x) => x.title)));
  eq(HM.homeCards({ domains: [d({ count: 9, choices: 3, free: 2, scannedAt: ago(1) })], now: NOW }).you.rows[0].word, '3', 'the card counts the same three');
  // Free repairs alone are not a need, and not "Healthy" either.
  const free = d({ count: 7, choices: 0, free: 1, scannedAt: ago(1) });
  eq(HM.homeNeeds({ domains: [free], now: NOW }).length, 0, 'free repairs alone: no need');
  const fr = HM.homeCards({ domains: [free], now: NOW }).you.rows[0];
  ok(fr.kind === 'off' && fr.word === '1 free repair', 'free repairs alone: a neutral "1 free repair", never ◆ or Healthy', JSON.stringify(fr));
  // Audit survivor m14: a stale zero count is never Healthy.
  for (const h of [{ count: 0, choices: 0, free: 0, stale: true, scannedAt: ago(1) }, { count: 3, choices: 0, free: 3, stale: true, scannedAt: ago(1) }]) {
    const r = HM.homeCards({ domains: [d(h)], now: NOW }).you.rows[0];
    ok(r.kind !== 'ready' && !/Healthy/.test(r.word), 'a stale zero is never Healthy (' + JSON.stringify(h) + ' → ' + r.kind + ' ' + r.word + ')');
    eq(HM.domainHealth(d(h)).kind, 'unknown', '…domainHealth says unknown');
  }
  // A summary kept before choices were recorded is not a count.
  const legacy = HM.homeCards({ domains: [d({ count: 4, scannedAt: ago(1) })], now: NOW }).you.rows[0];
  ok(legacy.kind === 'unknown' && legacy.word === 'Not checked', 'a summary with no choices count: "Not checked", never a guess');
  eq(HM.homeNeeds({ domains: [d({ count: 4, scannedAt: ago(1) })], now: NOW }).length, 0, '…and no need');
  // M6: a kept Agents' brain reading older than a day is not drawn as a state.
  const oldP = [{ domain: 'p', project: 'old-one', lastWriteAt: ago(1), keptAt: ago(30), needs: ['No save yet'], resumes: false },
    { domain: 'p', project: 'old-ready', lastWriteAt: ago(1), keptAt: ago(48), needs: [], resumes: true },
    { domain: 'p', project: 'no-date', lastWriteAt: ago(1), needs: ['No save yet'], resumes: false }];
  eq(HM.homeNeeds({ projects: oldP, now: NOW }).length, 0, 'an old (or undated) kept reading raises no ◆');
  const rows = HM.homeCards({ projects: oldP, now: NOW }).agents.rows;
  ok(rows.every((r) => r.kind === 'unknown' && r.word === 'Open to check'), 'old readings read neutral "Open to check" — never ◆, never Resumes', JSON.stringify(rows));
  ok(/checked 1 day ago|checked 30 hr ago|checked 1 d/.test(rows[0].sub) || /checked /.test(rows[0].sub), 'the row says the reading’s age', rows[0].sub);
  const fresh = HM.homeNeeds({ projects: [{ domain: 'p', project: 'f', keptAt: ago(2), needs: ['No save yet'] }], now: NOW });
  ok(fresh.length === 1 && /checked 2 hr ago/.test(fresh[0].detail), 'a fresh reading is a need, with its age', JSON.stringify(fresh.map((x) => x.detail)));
  // Gate #9: no folder path in the sentence; the quiet line carries it once.
  const sent = HM.homeSentence({ folder: '/var/folders/r0/x/domains', sync: { configured: true, lastSync: ago(2), changesCount: 0, needsCount: 0 }, now: NOW });
  ok(!/\/var|folders|~/.test(sent) && /^Plain markdown, yours · backed up/.test(sent), 'the sentence names no folder path', sent);
  const page = homePageHtml({ pro: false, needs: HM.homeNeeds(DATA), cards: HM.homeCards(DATA), sentence: HM.homeSentence(DATA), flow: null, folder: '~/Curator' });
  eq((words(page).match(/~\/Curator/g) || []).length, 1, 'the folder appears once on the page (the quiet line)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5b G2 — the backup state in the header, one source with Backup');
{
  const base = { configured: true, lastSync: ago(3) };
  eq(HM.backupWords({ ...base, changesCount: 0, needsCount: 0 }, NOW), 'backed up 3 hr ago', 'nothing waiting, no need: "backed up 3 hr ago"');
  eq(HM.backupWords({ ...base, changesCount: 15, needsCount: 1 }, NOW), 'last backup 3 hr ago · 15 changes waiting', 'changes waiting: "last backup 3 hr ago · 15 changes waiting" (never "backed up")');
  eq(HM.backupWords({ ...base, changesCount: 0, needsCount: 1 }, NOW), 'last backup 3 hr ago', 'a need with nothing pending: "last backup", never "backed up"');
  eq(HM.backupWords({ ...base, changesCount: 0, needsCount: 0, heldBack: 2 }, NOW), 'last backup 3 hr ago', 'a held-back file: "last backup"');
  eq(HM.backupWords({ configured: false }, NOW), null, 'not connected: nothing');
  eq(HM.backupWords({ ...base }, NOW), 'last backup 3 hr ago', 'changes not counted: "last backup", never a claim');
  eq(HM.backupNeedTitle({ id: 'stale-changes', count: 15, days: 6 }), '15 changes not backed up · the oldest is 6 days old', 'D5: Home’s need says it counts the OLDEST change, the same words as Backup');
  const sent = HM.homeSentence({ sync: { ...base, changesCount: 15, needsCount: 1 }, needsCount: 1, now: NOW });
  // v4.12.1 (F1): RETIRED PIN (named) the header's "· 15 changes waiting" — the
  // count is the backup chip's beside the line now (said once).
  ok(!/backed up 3 hr ago/.test(sent) && /last backup 3 hr ago/.test(sent) && !/15 changes/.test(sent), 'the header never says "backed up" above a need; the count is the chip’s', sent);
  const chip = HM.backupChip({ ...base, changesCount: 15, needsCount: 1 });
  ok(chip && chip.count === 15 && chip.kind === 'needs-you' && chip.words === '15 changes not backed up', 'F1: with a need, the chip is ◆ "15 changes not backed up"', JSON.stringify(chip));
  const grey = HM.backupChip({ ...base, changesCount: 20, needsCount: 0, needs: [] });
  ok(grey && grey.kind === 'waiting' && grey.count === 20, 'F1: 20 pending and no need → the grey waiting chip', JSON.stringify(grey));
  eq(HM.backupChip({ ...base, changesCount: 0, needsCount: 0 }), null, 'F1: nothing waiting → no chip');
  eq(HM.backupChip({ configured: false, changesCount: 9 }), null, 'F1: not connected → no chip');
  const pg = (pro) => homePageHtml({ pro, needs: [], cards: HM.homeCards(DATA), sentence: HM.homeSentence({ sync: { ...base, changesCount: 20, needsCount: 0 }, now: NOW }), chip: grey, flow: null, folder: '~/Curator' });
  for (const pro of [false, true]) {
    const h = pg(pro);
    ok(/data-hm-backup-count="20"/.test(h) && /data-state="waiting"/.test(h) && /20 changes not backed up/.test(words(h)) && /data-hm-act="back-up-now"/.test(h), (pro ? 'Pro' : 'Simple') + ': the chip "● 20 changes not backed up · Back up now" beside the header', words(h).slice(0, 300));
    ok(!/kit-btn-primary[^>]*hm-back-up-now|id="hm-back-up-now"[^>]*kit-btn-primary/.test(h), (pro ? 'Pro' : 'Simple') + ': the chip’s Back up now is secondary');
  }
}

// ═════════════════════════════════════════════════════════════════════════
section('§6 reaudit N1 — never a ✓ over sources nobody checked');
{
  const now = Date.parse('2026-12-03T10:00:00Z');
  const unchecked = { now, domains: [
    { slug: 'a', displayName: 'Alpha', pageCount: 3, health: null },
    { slug: 'b', displayName: 'Beta', pageCount: 3, health: { count: 4, choices: null, free: null, scannedAt: '2026-12-03T09:00:00Z', stale: false } },
  ], projects: [{ domain: 'a', project: 'p1', needs: null, resumes: false, keptAt: null }] };
  const cards = HM.homeCards(unchecked);
  eq(HM.homeNeeds(unchecked).length, 0, 'nothing known needs you');
  const cl = HM.homeClearLine(cards);
  ok(cl.kind === 'unknown' && cl.unchecked === 3, 'three sources not checked → a neutral line', JSON.stringify(cl));
  const html = homePageHtml({ pro: false, needs: [], cards, sentence: 'Plain markdown, yours', flow: null });
  ok(!/Nothing needs you right now/.test(words(html)), 'the page never says "Nothing needs you" while sources are unchecked', words(html).slice(0, 300));
  // RETIRED BY NAME (v4.12.0 integration, screen note C4): '…it says "Nothing found · 3 not checked"'.
  ok(/Nothing needs you · 2 domains and 1 project not checked yet/.test(words(html)), '…it says "Nothing needs you · 2 domains and 1 project not checked yet"', words(html).slice(0, 400));
  ok(/<section class="hm-needs hm-needs-clear" aria-label="Needs you"><h2 class="hm-sec-head">Needs you<\/h2><p class="hm-clear"/.test(html), '…as the needs list\u2019s own line, in the needs place');
  ok(/data-hm-clear="unknown"/.test(html) && !/data-hm-clear="ready"/.test(html), '…in the neutral state, never the ready one');
  // Counted over ALL sources, not only the three drawn on a card.
  const many = { now, domains: Array.from({ length: 5 }, (_, i) => ({ slug: 'd' + i, displayName: 'D' + i, health: null })) };
  eq(HM.homeClearLine(HM.homeCards(many)).unchecked, 5, 'five unchecked domains (two beyond the card) count as five');
  // Every source read and clear: the ready line.
  const clear = { now, domains: [{ slug: 'a', displayName: 'Alpha', health: { count: 0, choices: 0, free: 0, scannedAt: '2026-12-03T09:00:00Z', stale: false } }],
    projects: [{ domain: 'a', project: 'p1', needs: [], resumes: true, keptAt: '2026-12-03T09:30:00Z' }] };
  const cl2 = HM.homeClearLine(HM.homeCards(clear));
  ok(cl2.kind === 'ready' && cl2.word === 'Nothing needs you right now', 'all read and clear → ✓ Nothing needs you right now', JSON.stringify(cl2));
  // A project reading older than a day is unchecked too.
  const old = { now, projects: [{ domain: 'a', project: 'p1', needs: [], resumes: true, keptAt: '2026-11-20T09:30:00Z' }] };
  eq(HM.homeClearLine(HM.homeCards(old)).unchecked, 1, 'an old project reading counts as not checked');
  // A send count that could not be taken is unchecked.
  const team = { now, team: { enabled: true, connections: [{ id: 'x', label: 'X', pending_count: null }] } };
  ok(HM.homeClearLine(HM.homeCards(team)).unchecked >= 0, 'a team connection is read without throwing');
  // v4.12.0 integration (screen note C5): Team's brain card's empty words are
  // the approved ones, whether Shared Brain is on or off on this computer.
  for (const t of [{ enabled: false, connections: [] }, { enabled: true, connections: [] }, undefined]) {
    eq(HM.homeCards({ now, team: t }).team.empty, 'You’re in no Shared Brain yet', 'Team card empty words (team ' + JSON.stringify(t) + ')');
  }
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
    const row = HM.homeCards({ now, projects: [proj] }).agents.rows[0];
    const listed = HM.homeNeeds({ now, projects: [proj] });
    if (simple > 0 && !(row.kind === 'needs-you' && listed.length === simple && row.word.startsWith(String(simple)))) bad.push(f + ' home row/list disagree');
    if (simple === 0 && (row.kind === 'needs-you' || listed.length)) bad.push(f + ' home raised a need from a clear reading');
    if (PM.keptReadingNeeds(reading, stale, now).state !== 'old') bad.push(f + ' a 3-day-old reading is not old');
    checked++;
  }
  ok(checked >= 15 && bad.length === 0, 'over every real setup payload: one count, the same on Home\'s row, its needs list and the sidebar\'s function (' + checked + ' payloads)', bad.join('; '));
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
  const page = homePageHtml({ pro: false, needs: [], cards: HM.homeCards({}), sentence: 'x', flow: null, folder: '' });
  ok(/your knowledge folder · plain markdown, yours/.test(words(page)) && !/\/var\/folders/.test(page), 'with no showable folder the quiet line says "your knowledge folder"');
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
  eq(HM.homeCards({ domains: [dom], now: NOW }).you.rows[0].word, String(header), 'the Your brain card counts the same number');
  // CONTROL: without the remembered pairs the summary would have said none (the bug).
  ok(HS.countChoicesAndFree(report).choices === 0 && HM.homeNeeds({ domains: [{ ...dom, health: { ...dom.health, choices: 0 } }], now: NOW }).length === 0, 'CONTROL: the report alone holds no choice, so the old count made Home say nothing');
  // V-8 (a), owner 2026-12-03: §3's re-read word is "Check again" (shared/verbs.js CHECK_AGAIN).
}

section('§10 fix round 2 — H8 / E1 / E2 / E3: the backup-driven needs are ONE row with Back up now');
{
  const proj = (rows) => ({ domain: 'd', project: 'exhibit-site', lastWriteAt: ago(0.1), keptAt: ago(0.01), needs: rows.map((r) => r.title), needRows: rows });
  const incoming = { title: 'MacBook Pro saved newer notes; they’re waiting in your backup on GitHub.', kind: 'sync-incoming', computerName: 'MacBook Pro', use: '' };
  const folder = { title: 'This project’s folder is not set on this computer.', kind: 'repo-unset', use: '' };
  const stale = { configured: true, lastSync: ago(96), changesCount: 15, needs: [{ id: 'stale-changes', count: 15, days: 4 }], needsCount: 1 };
  const n = HM.homeNeeds({ projects: [proj([incoming, folder])], sync: stale, now: NOW });
  ok(n.length === 2 && !n.some((x) => /saved newer notes/.test(x.title)), 'H8: "MacBook Pro saved newer notes" is not a row of its own beside the Backup need', JSON.stringify(n.map((x) => x.title)));
  const b = n.find((x) => x.brain === 'backup');
  ok(b && b.fix.kind === 'back-up-now' && b.fix.label === 'Back up now' && /Back up now also brings in MacBook Pro’s newer notes/.test(b.detail), 'H8/E1/OQ-6: ONE Backup row, its press Back up now, saying it also brings in MacBook Pro’s newer notes', b);
  const f = n.find((x) => x.brain === 'agents');
  ok(f && f.fix.kind === 'fix-next', 'H8: "Fix it in Next session" stays only on a project fix');
  const alone = HM.homeNeeds({ projects: [proj([incoming])], sync: { configured: true, lastSync: ago(1), changesCount: 0, needs: [], needsCount: 0 }, now: NOW });
  // v4.12.1 fix round 1 (audit F2): RETIRED BY NAME 'E1: with no Backup need,
  // the newer notes are ONE Backup row whose primary is Back up now' — incoming
  // changes are never a Backup need (C-10). The row is the PROJECT's, tagged
  // Agents' brain with its name, and keeps Back up now as its press.
  ok(alone.length === 1 && alone[0].brain === 'agents' && alone[0].fix.kind === 'back-up-now' && alone[0].primary === true && /^MacBook Pro saved newer notes$/.test(alone[0].title) && /^exhibit-site · waiting in your backup on GitHub/.test(alone[0].detail),
    'F2: with no Backup need, the newer notes are an Agents’ brain row naming the project, its press Back up now', alone);
  ok(!alone.some((x) => x.brain === 'backup') && !alone.some((x) => /^backup:/.test(x.key)), 'F2: no row tagged Backup when the backup has no need', alone);
  // A backup that ran AFTER the reading was kept brought the notes in: no row.
  const after = HM.homeNeeds({ projects: [{ ...proj([incoming]), keptAt: ago(2) }], sync: { configured: true, lastSync: ago(0.5), changesCount: 0, needs: [], needsCount: 0 }, now: NOW });
  ok(after.length === 0, 'F2: a backup later than the kept reading → no "saved newer notes" row (it would be false)', after);
  const before = HM.homeNeeds({ projects: [{ ...proj([incoming]), keptAt: ago(0.5) }], sync: { configured: true, lastSync: ago(2), changesCount: 0, needs: [], needsCount: 0 }, now: NOW });
  ok(before.length === 1, 'F2 control: a backup EARLIER than the reading keeps the row', before);
  // Fix round 2 (re-audit R1): ONE count — after a later backup, the Agents'
  // brain card counts the same list as Needs you (never "2 things need you"
  // above "3 need a step").
  {
    const P = { ...proj([incoming, folder, { title: 'Codex: Instructions old', kind: 'block-old', use: '' }]), keptAt: ago(2) };
    const S = { configured: true, lastSync: ago(0.5), changesCount: 0, needs: [], needsCount: 0 };
    const rows = HM.homeNeeds({ projects: [P], sync: S, now: NOW });
    const card = HM.homeCards({ projects: [P], sync: S, now: NOW }).agents.rows[0];
    ok(rows.length === 2 && card && card.word === '2 need a step', 'R1: after a later backup, Needs you has 2 rows and the card says "2 need a step"', JSON.stringify({ rows: rows.length, card: card && card.word }));
    const card0 = HM.homeCards({ projects: [{ ...P, keptAt: ago(0.1) }], sync: S, now: NOW }).agents.rows[0];
    ok(card0 && card0.word === '3 need a step', 'R1 control: a backup EARLIER than the reading — the card counts all 3', card0 && card0.word);
  }
  const tok = HM.homeNeeds({ sync: { configured: true, lastSync: ago(1), needs: [{ id: 'token-refused' }], needsCount: 1 }, now: NOW });
  ok(tok[0].fix.kind === 'backup' && tok[0].fix.label === 'Open Backup', 'a need Back up now cannot answer (a refused token) opens Backup');
  const html = homePageHtml({ pro: false, needs: n, cards: HM.homeCards({}), sentence: 'x', flow: null, folder: '' });
  ok(/data-hm-act="back-up-now"[^>]*>[^<]*Back up now/.test(html.replace(/<span[^>]*>|<\/span>/g, '')) || /data-hm-act="back-up-now"/.test(html), 'the row draws the Back up now press (data-hm-act="back-up-now")');
  // E2: the log's reach is the ⓘ's, never a footnote on the page.
  const PRES2 = JSON.parse(readFileSync(new URL('./fixtures/presence-v412/presence.json', import.meta.url), 'utf8'));
  PRES2.logCovers = { from: ago(30), full14d: false };
  const { presenceHtml } = await import('../src/public/next/views/home/page.js');
  const ph = presenceHtml(HM.presenceModel(PRES2, { now: Date.parse(PRES2.now) }), { pro: false, backup: 'x' });
  ok(!/covers less than 14 days/.test(words(ph)), 'E2: no "log covers less than 14 days" prose on Home (it is the presence ⓘ)');
  const EX = await import('../src/public/next/shared/explainers.js');
  const tip = JSON.stringify((EX.EXPLAINERS || EX.default || {})['home.presence'] || EX);
  ok(/in use now[^"]*called The Curator here within ten minutes/.test(tip) && /less than 14 days/.test(tip), 'H8/E2: the presence ⓘ defines "in use now" and says the log’s reach');
  // H8: in use with no project says "not on a project".
  const P3 = JSON.parse(JSON.stringify(PRES2));
  const codex = P3.here.find((h) => h.id === 'codex') || P3.here[0];
  codex.inUseNow = true; codex.project = null;
  ok(HM.presenceModel(P3, { now: Date.parse(P3.now) }).chips.find((c) => c.id === codex.id).line === 'not on a project', 'H8: a harness in use with no project says "not on a project"');
  // E3: the Claude app's code is "CA" everywhere.
  const PM = await import('../src/public/next/views/projects/model.js');
  ok(PM.monogram('claude-desktop', 'Claude app') === 'CA', 'E3: the Claude app chip reads "CA"');
}

section('§11 R6 — the backup needs could not be read: "can’t check now", never "backed up"');
{
  const w = HM.backupWords({ configured: true, lastSync: ago(3), changesCount: 0, needs: [], needsCount: null, needsUnknown: true }, NOW);
  ok(/can’t check now/.test(w) && !/backed up/.test(w), 'R6: needsUnknown → "last backup 3 hours ago · can’t check now"', w);
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
