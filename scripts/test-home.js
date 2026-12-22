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
const MAPM = await import('../src/public/next/views/home/map-model.js');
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
section('§2 one primary by state');
{
  const n = HM.homeNeeds(DATA);
  eq(n.filter((x) => x.primary).length, 1, 'exactly one row is primary');
  ok(n[0].primary && n[0].fix.kind === 'send' && n[0].fix.paid && n[0].fix.paid.low === 0.02, 'the first row, and its Send carries the price');
  const html = homePageHtml({ pro: false, needs: n, cards: HM.homeCards(DATA), sentence: HM.homeSentence(DATA), map: MAPM.homeMap(DATA), folder: '~/Curator' });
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
  const model = (pro) => ({ pro, needs: HM.homeNeeds(DATA), cards: HM.homeCards(DATA), sentence: HM.homeSentence(DATA), map: MAPM.homeMap(DATA), folder: '~/Curator',
    presence: HM.presenceModel(PRES, { now: Date.parse(PRES.now) }), activity: HM.activityModel(PRES, { now: Date.parse(PRES.now) }) });
  const s = homePageHtml(model(false));
  const p = homePageHtml(model(true));
  const faults = pageParityFaults({ simpleTabs: { home: s }, proTabs: { home: p } });
  ok(faults.length === 0, 'never-hide parity, Simple vs Pro', faults.join('\n      '));
  // v4.21.0: How your knowledge moves is in Simple AND Pro (it carries states and doors; B-18's "Pro only" retired).
  ok(/How your knowledge moves/.test(words(p)) && /How your knowledge moves/.test(words(s)), 'v4.21.0: the map is in both modes');
  // v4.21.0 (owner-approved order): Needs you → Who is working where → How your knowledge moves → the three brains.
  const order = (h) => ['class="hm-needs', 'class="hm-presence"', 'class="hm-map-sec"', 'class="hm-cards"'].map((t) => h.indexOf(t));
  ok([s, p].every((h) => { const o = order(h); return o.every((x) => x >= 0) && o.every((x, i) => i === 0 || x > o[i - 1]); }), 'v4.21.0: Needs you, then Who is working where, then the map, then the brains — both modes', order(s));
  ok(/Activity · last 24 hours/.test(words(p)) && !/Activity · last 24 hours/.test(words(s)), 'h2: the 24-hour strip is Pro density only');
  ok(/24 h ago 12 h ago now/.test(words(p)) && !/used here \(its own log\)/.test(words(p)), 'G11: the strip says its time (24 h ago · 12 h ago · now); the captions say the sources once, no second hint in the head');
  // U2 (v4.15.1): the Agents' brain card's ⓘ names itself, never "About Home" (that is the page heading's).
  for (const [mode, h] of [['Simple', s], ['Pro', p]]) {
    const card = (/<article class="hm-card" data-brain="agents"[\s\S]*?<\/header>/.exec(h) || [''])[0];
    const label = (/id="hm-agents-info"[^>]*aria-label="([^"]*)"|aria-label="([^"]*)"[^>]*id="hm-agents-info"/.exec(card) || [])
    ;
    const name = label[1] || label[2] || '';
    ok(name === 'About Agents\u2019 brain' && /id="hm-info"[^>]*aria-label="About Home"|aria-label="About Home"[^>]*id="hm-info"/.test(h), mode + ': the Agents\u2019 brain card\u2019s ⓘ is "About Agents\u2019 brain"; the page heading\u2019s stays "About Home"', name + ' | ' + card.slice(0, 300));
  }
  ok(!/\bin[\s-]+sync\b/i.test(words(s) + words(p)), 'Home never says "In sync"');
  ok(/Updated 6 days ago/.test(words(s)), 'Star Club reads "Updated 6 days ago" on its card (a state)');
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
  eq(c.you.more, 1, '…and "1 more" (the four non-read-only copies)');
  ok(c.you.rows.every((r) => r.title !== 'Lab Notes'), 'no read-only copy on Your brain’s card');
  const fresh = HM.homeCards({ domains: [DOMAINS[3]] }).you.rows[0];
  ok(fresh.kind === 'unknown' && fresh.word === 'Not checked', 'a domain never scanned: "Not checked", never ✓');
  eq(HM.homeCards({ domains: [DOMAINS[1]] }).you.rows[0].kind, 'ready', 'a clean, current scan: ✓ Healthy');
  const t = c.team.rows;
  ok(t[0].kind === 'needs-you' && t[0].word === '23 to send', 'Lab Notes: ◆ 23 to send');
  ok(t[1].kind === 'off' && t[1].word === 'Updated 6 days ago', 'Star Club: ○ Updated 6 days ago');
  const a = c.agents.rows;
  ok(a[0].kind === 'needs-you' && a[1].kind === 'ready' && a[1].word === 'Can continue' && a[2].word === 'Not checked here', 'Agents’ brain: ◆ needs a step · ✓ Can continue · ○ Not checked here');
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
  // v4.22.0 (B2 F2): after a Backup every handoff it brought has just ARRIVED; what a person reads is when the agent SAVED.
  const arrived = HM.homeCards({ projects: [{ domain: 'p', project: 'a', writtenAt: ago(3), lastWriteAt: ago(0.001), needs: [], keptAt: ago(1) }, { domain: 'p', project: 'b', writtenAt: null, lastWriteAt: ago(2), needs: [], keptAt: ago(1) }], now: NOW }).agents.rows;
  ok(/^saved 3 hr ago/.test(arrived[0].sub) && /^saved 2 hr ago/.test(arrived[1].sub), '★ “saved 3 hr ago” when the file arrived just now; the file’s time only for a save without one', arrived.map((r) => r.sub).join(' | '));
  // M6: a kept Agents' brain reading older than a day is not drawn as a state.
  const oldP = [{ domain: 'p', project: 'old-one', lastWriteAt: ago(1), keptAt: ago(30), needs: ['No save yet'], resumes: false },
    { domain: 'p', project: 'old-ready', lastWriteAt: ago(1), keptAt: ago(48), needs: [], resumes: true },
    { domain: 'p', project: 'no-date', lastWriteAt: ago(1), needs: ['No save yet'], resumes: false }];
  eq(HM.homeNeeds({ projects: oldP, now: NOW }).length, 0, 'an old (or undated) kept reading raises no ◆');
  const rows = HM.homeCards({ projects: oldP, now: NOW }).agents.rows;
  ok(rows.every((r) => r.kind === 'unknown' && r.word === 'Open to check'), 'old readings read neutral "Open to check" — never ◆, never Can continue', JSON.stringify(rows));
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
  // Fix round 1 (cold gate 4, m1): with changes waiting the sentence says nothing of the backup;
  // the chip says "N changes since your last backup, ‹age›" — never "last backup just now" beside "N not backed up".
  ok(!/backed up|last backup/.test(sent) && !/15 changes/.test(sent), 'the header never says "backed up" or "last backup" beside the chip; the count and age are the chip’s', sent);
  const chip = HM.backupChip({ ...base, changesCount: 15, needsCount: 1 }, NOW);
  ok(chip && chip.count === 15 && chip.kind === 'needs-you' && chip.words === '15 changes since your last backup, 3 hr ago', 'F1 + gate 4: with a need, the chip is ◆ "15 changes since your last backup, 3 hr ago"', JSON.stringify(chip));
  ok(HM.homeSentence({ sync: { ...base, changesCount: 0, needsCount: 0 }, now: NOW }).includes('backed up 3 hr ago'), 'gate 4: nothing waiting → the sentence says the last backup (no chip)');
  const grey = HM.backupChip({ ...base, changesCount: 20, needsCount: 0, needs: [] });
  ok(grey && grey.kind === 'waiting' && grey.count === 20, 'F1: 20 pending and no need → the grey waiting chip', JSON.stringify(grey));
  eq(HM.backupChip({ ...base, changesCount: 0, needsCount: 0 }), null, 'F1: nothing waiting → no chip');
  eq(HM.backupChip({ configured: false, changesCount: 9 }), null, 'F1: not connected → no chip');
  const pg = (pro) => homePageHtml({ pro, needs: [], cards: HM.homeCards(DATA), sentence: HM.homeSentence({ sync: { ...base, changesCount: 20, needsCount: 0 }, now: NOW }), chip: grey, flow: null, folder: '~/Curator' });
  for (const pro of [false, true]) {
    const h = pg(pro);
    ok(/data-hm-backup-count="20"/.test(h) && /data-state="waiting"/.test(h) && /20 changes since your last backup/.test(words(h)) && /data-hm-act="back-up-now"/.test(h), (pro ? 'Pro' : 'Simple') + ': the chip "● 20 changes since your last backup, ‹age› · Back up now" beside the header', words(h).slice(0, 300));
    ok(!/kit-btn-primary[^>]*hm-back-up-now|id="hm-back-up-now"[^>]*kit-btn-primary/.test(h), (pro ? 'Pro' : 'Simple') + ': the chip’s Back up now is secondary');
  }
  // Release review of v4.22.0: the same changes stood in the chip and, 40 px below, in Needs you.
  {
    const row = (key, title, fix) => ({ key, brain: 'backup', level: 'amber', title, fix });
    const at = (needs) => homePageHtml({ pro: false, needs, cards: HM.homeCards(DATA), sentence: 'x', chip: { count: 16, kind: 'needs-you', words: '16 changes since your last backup, 4 days ago', auto: '' }, flow: null, folder: '~/Curator' });
    const back = { kind: 'back-up-now', label: 'Back up now' };
    for (const k of ['backup:stale-changes', 'backup:never-backed-up']) ok(!/hm-backup-chip/.test(at([row(k, '16 changes not backed up', back)])), 'no chip while Needs you holds it (' + k + ')');
    ok(/hm-backup-chip/.test(at([row('backup:token-refused', 'GitHub refused the token', { kind: 'backup', label: 'Open Backup' })])) && /hm-backup-chip/.test(at([])), 'CONTROL: another need, or none (snoozed): the count is still said');
  }
  // Third review 4: with "automatic backup is off…" as a LINK (not a .btn) and the Back up now press elsewhere, the chip has no .btn: its right edge gets room
  {
    const withAuto = { ...grey, auto: 'automatic backup is off · turn it on' };
    const h = homePageHtml({ pro: false, needs: [{ key: 'n', brain: 'you', level: 'amber', title: 'x', fix: { kind: 'back-up-now', label: 'Back up now' } }], cards: HM.homeCards(DATA), sentence: 'x', chip: withAuto, flow: null, folder: '~/Curator' });
    const chip = (/<span class="hm-backup-chip"[\s\S]*?<\/span><\/span>/.exec(h) || [''])[0];
    const css = readFileSync(new URL('../src/public/next/views/home/home.css', import.meta.url), 'utf8');
    ok(/hm-backup-auto/.test(chip) && !/class="btn /.test(chip) && /\.hm-backup-chip:not\(:has\(\.btn\)\)\s*\{[^}]*padding-right/.test(css), '★ third review 4: the words are a link, not a .btn, and the room at the chip\'s right end is asked of "no .btn", not "no button"', chip.slice(0, 300));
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
    if (simple > 0 && !(row.kind === 'needs-you' && listed.length === simple && row.word === 'Needs you' && row.count === simple)) bad.push(f + ' home row/list disagree');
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
  // Fix round 2 (re-audit R1): ONE count — after a later backup, the Agents'
  // brain card counts the same list as Needs you (never "2 things need you"
  // above "3 need a step").
  {
    const P = { ...proj([incoming, folder, { title: 'Codex: Instructions old', kind: 'block-old', use: '' }]), keptAt: ago(2) };
    const S = { configured: true, lastSync: ago(0.5), changesCount: 0, needs: [], needsCount: 0 };
    const rows = HM.homeNeeds({ projects: [P], sync: S, now: NOW });
    const card = HM.homeCards({ projects: [P], sync: S, now: NOW }).agents.rows[0];
    ok(rows.length === 2 && card && card.word === 'Needs you' && card.count === 2, 'R1: after a later backup, Needs you has 2 rows and the card counts 2 (its word: "Needs you", one word per state)', JSON.stringify({ rows: rows.length, card: card && card.word }));
    const card0 = HM.homeCards({ projects: [{ ...P, keptAt: ago(0.1) }], sync: S, now: NOW }).agents.rows[0];
    ok(card0 && card0.word === 'Needs you' && card0.count === 3, 'R1 control: a backup EARLIER than the reading — the card counts all 3', card0 && card0.word);
  }
  const tok = HM.homeNeeds({ sync: { configured: true, lastSync: ago(1), needs: [{ id: 'token-refused' }], needsCount: 1 }, now: NOW });
  ok(tok[0].fix.kind === 'door' && tok[0].fix.door.flow === 'github-token' && tok[0].fix.door.args.row === 'backup', 'a refused token leads to its row in Setup › GitHub access (v4.20.0)', tok[0].fix);
  {
    const item = { key: 'github:backup', kind: 'github', level: 'amber', title: 'Backup · GitHub token', detail: 'x', target: { section: 'github', flow: 'github-token', args: { row: 'backup' } } };
    const lv = HM.homeLevels(tok, { known: true, items: [item], count: 1 });
    ok(lv.amber.length === 1 && lv.badge === 1 && lv.amber[0].fix.door.args.row === 'backup', 'Setup lists the same token: one row and one count, not two', lv.amber.map((r) => r.key));
    ok(HM.homeLevels(tok, { known: true, items: [], count: 0 }).amber.length === 1, 'and while Setup does not list it, Home still does');
  }
  const html = homePageHtml({ pro: false, needs: n, cards: HM.homeCards({}), sentence: 'x', flow: null, folder: '' });
  ok(/data-hm-act="back-up-now"[^>]*>[^<]*Back up now/.test(html.replace(/<span[^>]*>|<\/span>/g, '')) || /data-hm-act="back-up-now"/.test(html), 'the row draws the Back up now press (data-hm-act="back-up-now")');
  // E2: the log's reach is the ⓘ's, never a footnote on the page.
  const PRES2 = JSON.parse(readFileSync(new URL('./fixtures/presence-v412/presence.json', import.meta.url), 'utf8'));
  PRES2.logCovers = { from: ago(30), full14d: false };
  const { presenceHtml } = await import('../src/public/next/views/home/page.js');
  const ph = presenceHtml(HM.presenceModel(PRES2, { now: Date.parse(PRES2.now) }), { pro: false });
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

// ═════════════════════════════════════════════════════════════════════════
// v4.13.0 package P2 (CONTRACT §1.3/§1.4/§1.7/§1.8, §6-3/§6-6; picture m1)
// ═════════════════════════════════════════════════════════════════════════
// THE RULE. CONTRACT §1.8: shared/needs-snooze-rule.js is P1's (pure). Until
// it lands this suite drives Home with a CONTRACT-FAITHFUL stand-in (key
// grammar, §6-3's list, 3 days, fingerprint, expiry); once the real file
// exists the same checks run against it too (RULES below).
// Integrated (v4.13.0): the contract stand-in is gone — the REAL rule only,
// so Home's item shape (snoozeItemOf) and P1's fingerprint are one rule.
const RULES = [{ ...(await import('../src/public/next/shared/needs-snooze-rule.js')), name: 'P1 rule' }];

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
  eq(HM.homeSentence({ ...base, needsCount: s1.active.length }).split(' · ')[0], fmtN(s1.active.length) + ' things need you', 'the header counts the counted rows only');
  // The cards: a snoozed need leaves their ◆ too, said in grey.
  const cs = HM.homeCards({ ...base, snoozed: s1.snoozed });
  const ec = cs.you.rows.find((r) => r.key === 'early-computing');
  const pc = cs.agents.rows.find((r) => r.key === 'projects/exhibit-site');
  ok(ec.kind === 'off' && ec.word === '3 choices · snoozed' && pc.kind === 'needs-you' && pc.word === 'Needs you' && pc.count === 1, 'the cards: Early Computing "3 choices · snoozed" (grey), exhibit-site counts only its unsnoozed step', { ec, pc });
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
  const cards = HM.homeCards(base);
  const page = (pro) => homePageHtml({ pro, needs: s1.active, snoozed: line, cards, sentence: 'x', map: MAPM.homeMap(base), folder: '~/Curator' });
  const simple = page(false);
  const sw = words(simple);
  const notNowIn = (re) => { const li = simple.split('<li class="hm-need"').find((x) => re.test(x)); return !!li && /Not now · back in 3 days/.test(li); };
  ok(!notNowIn(/not backed up/) && !notNowIn(/ready to send/) && !notNowIn(/Saves under another name/), 'the page draws no Not now on a Backup, send or "Saves under another name" row');
  ok(/2 snoozed · back/.test(sw) && /Early Computing · 3 choices/.test(sw) && /\bShow\b/.test(sw), 'never-hide: the snoozed needs stay visible on the page (the line and Show)');
  ok(/Needs you\s*◆?\s*\d/.test(sw) || /data-state="needs-you"/.test(simple), 'Needs you keeps its count');
  const faults = pageParityFaults({ simpleTabs: { home: simple }, proTabs: { home: page(true) } });
  ok(faults.length === 0, 'pageParityFaults both modes (the snoozed line, Not now and the chip are the same in Simple and Pro)', faults);
  ok(primaryCount(simple) === 1, 'one primary on Home with snoozed needs');
  // The drawer: each snoozed need with its day and Show again.
  const { snoozedDrawerBody } = await import('../src/public/next/views/home/page.js');
  const dr = snoozedDrawerBody(s1.snoozed, HM.fmtBackDay);
  ok((dr.match(/data-hm-unsnooze=/g) || []).length === 2 && /Show again/.test(dr) && words(dr).includes('back ' + HM.fmtBackDay(until)), 'Show: the drawer lists both, each with its day and Show again');
  // All snoozed: the clear line and the snoozed line, never a silent list.
  const onlyOpt = HM.homeNeeds({ domains: [DOMAINS[0]], now: NOW });
  const sAll = HM.applySnooze(onlyOpt, { rule: RULE, items: [{ key: onlyOpt[0].snoozeKey, until, fingerprint: RULE.fingerprintOf(HM.snoozeItemOf(onlyOpt[0])) }], now: NOW });
  const ph = homePageHtml({ pro: false, needs: sAll.active, snoozed: HM.snoozedLine(sAll), cards: HM.homeCards({ domains: [DOMAINS[0]], now: NOW }), sentence: 'x', flow: null, folder: '' });
  ok(sAll.active.length === 0 && /1 snoozed · back/.test(words(ph)), 'everything snoozed: the snoozed line still says it (never hidden)');
}
function fmtN(n) { return String(n); }

section('§13 v4.13.0 N-4 / N-6 / N-5 — who is working where (m1)');
{
  const P = {
    ok: true, now: new Date(NOW).toISOString(), thisComputer: { name: 'MacBook Pro' },
    here: [
      { id: 'claude-desktop', label: 'Claude app', kind: 'harness', state: 'in-use-now', inUseNow: true, openNow: true, place: 'Code tab', lastUsedAt: ago(0.05), project: { project: 'exhibit-site' }, chat: { lastUsedAt: ago(24 * 35) } },
      { id: 'antigravity', label: 'Antigravity', kind: 'harness', state: 'open-now', inUseNow: false, openNow: true, openSince: ago(0.2), lastUsedAt: null, lastSavedAt: null, project: { project: 'exhibit-site' } },
      { id: 'opencode', label: 'OpenCode', kind: 'harness', state: 'used', inUseNow: false, openNow: false, lastUsedAt: ago(96), lastSavedAt: ago(100), project: { project: 'exhibit-site' } },
    ],
    hereIdle: [{ id: 'codex', label: 'Codex', lastUsedAt: ago(24 * 35) }, { id: 'cursor', label: 'Cursor', lastUsedAt: ago(24 * 60), openNow: true }],
    others: [{ key: 'install:0a0b0c', name: 'Mac mini', asOf: ago(14 / 60), asOfKind: 'backup', autoBackup: true, backupAt: ago(14 / 60), open: [{ harnessId: 'antigravity', label: 'Antigravity' }],
      saves: [{ harnessId: 'antigravity', label: 'Antigravity', at: ago(72), project: 'exhibit-site' }] }],
  };
  const m = HM.presenceModel(P, { now: NOW });
  eq(m.chips.concat(m.folded).map((c) => c.id + ':' + c.state).join(' '), 'claude-desktop:in-use-now antigravity:open-now cursor:open-now opencode:used', 'three states, in order: in use now › open now › used');
  // v4.21.0 (scale): a row only while active (in use now, open now, a task, used in the last 24 h); OpenCode,
  // used 4 days ago, is in ONE line "+1 more, used earlier", never a row.
  eq(m.chips.map((c) => c.id).join(' ') + ' | ' + m.moreLine, 'claude-desktop antigravity cursor | +1 more, used earlier · OpenCode', 'v4.21.0: a harness not active now folds into one line');
  ok(!/Cursor/.test(m.idleLine) && /^Set up later here: Codex · used /.test(m.idleLine), 'N-4: a harness open now is never under "Set up later" (Cursor), the rest are (Codex)', m.idleLine);
  // Integration: the Claude app whose Code tab is not used here sits under Set up later
  // CARRYING its chat line (P1, routes/computers.js) — named once, never a row of its own.
  const idleChat = HM.presenceModel({ ...P, here: P.here.filter((h) => h.id !== 'claude-desktop'),
    hereIdle: [{ id: 'claude-desktop', label: 'Claude app', state: 'set-up-later', lastUsedAt: null, chat: { lastUsedAt: ago(24 * 35) } }] }, { now: NOW });
  // Fix round 1 (cold gate 8): a Claude app whose chat was used lately is never "Set up later" —
  // ONE quiet row "its chat only" with its chat line (never in use, never a need).
  const ca8 = idleChat.chips.concat(idleChat.folded).find((c) => c.id === 'claude-desktop');
  ok(!/Claude app/.test(idleChat.idleLine || '') && ca8 && ca8.state === 'chat' && ca8.line === 'its chat only' && /^its chat: last searched your brain /.test(ca8.sub) && !ca8.live && !ca8.open,
    'gate 8: a chat-only Claude app is ONE quiet row, "its chat only" + its chat line — never under Set up later', JSON.stringify({ idle: idleChat.idleLine, ca8 }));
  const ca = m.chips[0];
  ok(ca.line === 'Code tab · exhibit-site' && /^its chat: last searched your brain /.test(ca.sub), 'N-6: the Claude app is one row — "Code tab · exhibit-site", its chat a quiet sub-line', ca);
  const all = m.chips.concat(m.folded);
  ok(all[1].line === 'exhibit-site' && all[3].used === 'used 4 days ago' && /last save/.test(all[3].line), 'what saves prove: "last save …"; a missing save is never said (v4.19.0 §10, retired: "no save here yet"); "used ‹age›" on the right');
  // A v4.12-shaped chat-app entry beside the same app's harness row: still ONE row.
  const P2 = JSON.parse(JSON.stringify(P));
  delete P2.here[0].chat;
  P2.here.push({ id: 'claude-desktop', label: 'Claude app', kind: 'chat-app', inUseNow: false, lastUsedAt: ago(1) });
  const m2 = HM.presenceModel(P2, { now: NOW });
  ok(m2.chips.filter((c) => c.id === 'claude-desktop').length === 1 && /^its chat: last searched your brain \d+ (hr|hour)s? ago$/.test(m2.chips[0].sub), 'the Claude app is shown once even when the chat comes as its own entry', m2.chips.map((c) => c.id));
  // Another computer: as of its backup, never live; open at that backup; automatic backup there.
  const o = m.others[0];
  ok(o.asOf === 'as of its backup 14 minutes ago' || o.asOf === 'as of its backup 14 min ago', 'N-5: "as of its backup ‹age›"', o.asOf);
  ok(o.saves.length === 1 && /^open at that backup · exhibit-site · last save 3 days ago$/.test(o.saves[0].line), 'what was open at that backup and its last save — one row per harness', o.saves);
  ok(o.auto === 'Backs up automatically every 15 min while The Curator is open there', 'its automatic backup (from its file) is said');
  ok(HM.presenceModel({ ...P, others: [{ ...P.others[0], autoBackup: false }] }, { now: NOW }).others[0].auto === '', 'off or unknown there: nothing said');
  const { presenceHtml } = await import('../src/public/next/views/home/page.js');
  const h = presenceHtml(m, { link: HM.backupLinkModel({ configured: true, repoUrl: 'https://github.com/you/my-brain.git', changesCount: 20, lastSync: ago(2) }, NOW) });
  const t = words(h);
  ok(/Claude app Code tab · exhibit-site its chat: last searched your brain .* in use now/.test(t), 'the Claude app row reads as m1', t);
  ok(/Antigravity exhibit-site open now/.test(t) && !/OpenCode exhibit-site/.test(t) && /\+1 more, used earlier · OpenCode/.test(t), 'open now on its row; OpenCode, used 4 days ago, only in "+1 more, used earlier" (v4.21.0 scale)', t);
  // v4.19.0 (pictures 01, 09): RETIRED BY NAME 'the backup node: … what waits from this computer' — the header's chip says that count, once.
  ok(/Your backup GitHub · you\/my-brain handoffs travel only when you back up/.test(t) && !/20 changes/.test(t), 'the backup node: where, and how the connection stands', t);
  ok(/in use now asked The Curator in the last 10 min open now connected, not asking yet used 3 days ago when it last asked \(an example\)/.test(t), 'the legend (v4.15.1: a real example, never the template "‹age›")', t);
  const mac = (h.split('<article').find((x) => /Mac mini/.test(x)) || '').split('</article>')[0];
  ok(!/in use now|open now|\blive\b/.test(words('<article' + mac).replace(/open at that backup/, '')), 'another computer is never live, in use now or open now', words('<article' + mac));
  // A server without the v4.13 fields: in use now from inUseNow, else used.
  eq(HM.presenceStateOf({ inUseNow: true }) + ' ' + HM.presenceStateOf({ openNow: true }) + ' ' + HM.presenceStateOf({}), 'in-use-now open-now used', 'derived states for an older server');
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
  const { levelsHtml } = await import('../src/public/next/views/home/page.js');
  const html = levelsHtml(lv, null);
  const lis = html.split('<li class="hm-need"').slice(1);
  ok(lis.every((l) => (l.match(/<button /g) || []).length === 1), '★ one press for each');
  ok(!/<b>Highlight/.test(html) && /&lt;b&gt;Highlight/.test(html), 'a task’s title is another person’s text: drawn as text');
  ok(/data-hm-act="tasks"[^>]*data-hm-task="T-009"/.test(lis[0]) && /data-hm-plan="1"/.test(lis[1]) && /data-hm-held="200-1a2b3c4d"/.test(lis[2]) && /data-hm-task="T-007"/.test(lis[3]), 'the press says where: the task, the role offered, the change held back', lis.map((l) => (/<button [^>]*>/.exec(l) || [''])[0]));
  ok(/data-setup-door="[^"]*&quot;flow&quot;:&quot;team&quot;/.test(lis[4]) && /Fix in Setup/.test(lis[4]), 'a team that stopped: its door into Setup');
  ok(HM.teamNeedRows([{ ...rows[0], fix: null }, { ...rows[0], kind: 'else' }, rows[0], rows[0]]).length === 1, 'a row with no place to go, of a kind nobody knows, or twice: not drawn');
  const card = HM.homeCards({ projects: [{ domain: 'work', project: 'ticket-search', needs: [], needRows: [], keptAt: ago(0.1), resumes: true }], taskNeeds: [rows[0]], now: NOW }).agents.rows[0];
  ok(card.kind === 'needs-you', 'the Agents’ brain card says Needs you for that project too', card);
  const T = (teams) => HM.homeCards({ team: { enabled: true, connections: [{ id: 'c1', label: 'Platform team', local_domains: [], last_pull_at: ago(2) }] }, presence: { teams }, now: NOW }).team.rows[0].sub;
  ok(T([{ project: 'ticket-search', brain: { id: 'c1' } }]) === 'used by your project ticket-search' && T([]) === 'member' && T([{ project: 'x', brain: { id: 'c2' } }]) === 'member', 'the Team’s brain card names the Team project that lives there (picture 09); without one, as it was');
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

section('§14 v4.13.0 the chip from v4.12.1 kept, with this computer’s automatic backup (N-5, §6-4)');
{
  const s = { configured: true, lastSync: ago(2), changesCount: 20, needsCount: 0, needs: [] };
  ok(/^20 changes since your last backup, /.test(HM.backupChip(s).words), 'the chip’s words (gate 4, m1): "20 changes since your last backup, ‹age›"', HM.backupChip(s).words);
  eq(HM.backupChip(s).auto, '', 'an older server (no `auto`): nothing said about automatic backup');
  eq(HM.backupChip({ ...s, auto: { enabled: false } }).auto, 'automatic backup is off on this computer', 'off → said, as m1');
  eq(HM.backupChip({ ...s, auto: { enabled: true, lastOutcome: 'sent' } }).auto, 'backs up automatically every 15 min', 'on → said');
  eq(HM.backupChip({ ...s, auto: { enabled: true, lastOutcome: 'needs-you-deletions' } }).auto, 'automatic backup paused · Back up now to decide', '§6-8: refused → a quiet paused state, never a need');
  ok(HM.homeNeeds({ sync: { ...s, auto: { enabled: true, lastOutcome: 'waiting-for-back-up-now' } }, now: NOW }).length === 0, '§6-8: a paused automatic backup adds no Needs you row by itself');
  const html = homePageHtml({ pro: false, needs: [], chip: HM.backupChip({ ...s, auto: { enabled: false } }), cards: HM.homeCards({}), sentence: 'x', flow: null, folder: '' });
  ok(/data-hm-act="auto-backup"[^>]*>automatic backup is off on this computer</.test(html), 'the words are a link to the ONE switch (Backup › Connection)');
  // v4.17.0 (A8): RETIRED BY NAME '§6-6: "Fix it in Handoffs ›"' — a need's one press is "Fix in Setup".
  ok(HM.FIX_IN_NEXT === undefined, 'A8: no "Fix it in Handoffs ›" left in Home’s model');
  ok(!/Next session/.test(readFileSync(new URL('../src/public/next/views/home/model.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[^]*?\*\//g, '')),
    'stale-word scan: no "Next session" left in Home’s words (code, not comments)');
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
  ok(HM.autoBackupWords({ auto: { enabled: true, lastAt: ago(0.2), lastOutcome: 'failed', paused: 'failed' } }) === 'automatic backup paused · Back up now to decide'
    && HM.autoBackupWords({ auto: { enabled: true, lastAt: ago(0.2), lastOutcome: 'sent', paused: null } }) === 'backs up automatically every 15 min',
  'Home’s backup line says paused from the status reading’s `paused` (and not when it is null)');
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
  const plain = HM18.taskNeedRows([{ kind: 'tasks', domain: 'd', project: 'p', tasks: [{ id: 'T-001', why: 'blocked' }] }]);
  ok(plain[0].detail === 'T-001 asks you a question', 'a blocked task without words still says it asks', plain[0].detail);
}

section('§19 v4.22.0 (B2 F7) — Home\'s cards open the thing they name');
{
  const HM19 = await import('../src/public/next/views/home/model.js');
  const HP19 = await import('../src/public/next/views/home/page.js');
  const domains = ['a', 'b', 'c', 'd', 'e'].map((x) => ({ slug: 'dom-' + x, displayName: 'Domain ' + x, pageCount: 1 }));
  const cards = HM19.homeCards({ domains, projects: [{ domain: 'dom-a', project: 'star-atlas', needs: null }] });
  const html = HP19.homePageHtml({ pro: false, needs: [], cards, sentence: 'x', folder: '' });
  ok((html.match(/role="link" tabindex="0" id="hm-card-open-dom-[abc]" data-hm-act="review" data-hm-target="dom-[abc]"/g) || []).length === 3, '★ each domain\'s name opens that domain');
  ok(/data-hm-act="open" data-hm-domain="dom-a" data-hm-project="star-atlas"/.test(html), '★ a project\'s name opens that project');
  ok(/data-hm-act="more" data-hm-brain="you"/.test(html) && !/hm-card-open-dom-d/.test(html), '★ "and 2 more" is a press');
  const all = HP19.homePageHtml({ pro: false, needs: [], cards, sentence: 'x', folder: '', allRows: new Set(['you']) });
  ok(/hm-card-open-dom-d/.test(all) && /hm-card-open-dom-e/.test(all) && !/data-hm-act="more"/.test(all), '...which shows the rest');
}

section('§20 v4.22.0 — Home asks who is working once a minute, not twice (B3 no. 8)');
{
  const src = readFileSync(new URL('../src/public/next/views/home.js', import.meta.url), 'utf8');
  const every = Number(/export const PRESENCE_EVERY_MS = ([0-9_]+);/.exec(src)[1].replace(/_/g, ''));
  ok(every === 60000, 'every 60 s (the value scripts/resource-gate.mjs counts with)', String(every));
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
