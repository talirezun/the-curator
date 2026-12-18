#!/usr/bin/env node
/**
 * test-backup-page.js — the v4.12.0 Backup page (C-9 · C-10 · C-11 · C-12),
 * DOM-free: views/sync/model.js + views/sync/page.js + views/sync/garbled.js
 * rendered in plain Node over CONTRACT-shaped readings
 * (scripts/fixtures/backup-v412/readings.json).
 *
 *   §1 the headline rule — never "Everything is backed up" while originals
 *      are only here (and a DUMB cross-check: grep the rendered Simple AND Pro
 *      page for the sentence, with a control that shows the grep can see it)
 *   §2 ONE primary, by state (safe · pending · a Back up now need · a token need)
 *   §3 the needs band only from `needs`; NOT_NEEDS states draw no ◆
 *   §4 the rows: Changes only when there are changes; the originals row ○
 *   §5 Pro's tabs only when they hold something
 *   §6 never-hide: pageParityFaults Simple vs Pro
 *   §7 every figure says what it counts
 *   §8 the drawers: Time Machine only when known, Show in Finder only when
 *      revealable, Copy the list, the connection drawer's facts
 *   §9 the garbled-names flow: preview words, outcome, undo pointer, escaping
 *   §10 another computer's name is escaped everywhere it is drawn
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pageParityFaults } from './test-helpers/pro-guard.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/backup-v412/readings.json'), 'utf8'));
const SM = await import('../src/public/next/views/sync/model.js');
const SP = await import('../src/public/next/views/sync/page.js');
const GB = await import('../src/public/next/views/sync/garbled.js');
const { primaryCount } = await import('../src/public/next/shared/bands.js');
const { tabs } = await import('../src/public/next/shared/tabs.js');

let passed = 0;
const failures = [];
function ok(c, label, extra) {
  if (c) { passed++; console.log('  ✓ ' + label); } else { failures.push(label); console.log('  ✗ ' + label + (extra ? '\n      ' + String(extra).slice(0, 400) : '')); }
}
const section = (t) => console.log('\n' + t);
const NOW = Date.parse(FX.now);
const clone = (o) => JSON.parse(JSON.stringify(o));
const text = (html) => String(html).replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Render the connected page as views/sync.js renderConfigured composes it. */
function render({ status, overview, originals, computers, remote = null, pro = false, tab = 'now' }) {
  const f = SM.backupFacts({ status, remote, overview, originals, computers });
  const needs = SM.needItems(f);
  const place = SM.backUpNowPlace(f, needs);
  const items = SM.backupTabItems(f);
  const glance = SP.glanceHtml(SM.glanceModel(f, NOW));
  const needsHtml = SP.backupNeedsHtml(needs, false);
  const rowsHtml = SP.backupRowsHtml(SM.backupRows(f, NOW));
  const panels = pro
    ? SP.backupNowPanel({ active: tab === 'now', glanceHtml: glance, needsHtml, rowsHtml })
      + SP.connectionPanel({ active: tab === 'connection', repo: f.repo, folder: f.folder, busy: false })
    : '';
  const html = SP.backupPage({
    pro, headline: SM.backupHeadline(f), statusMark: '', thisLineHtml: '',
    backUpHtml: SP.backUpNowButton(place, null, false), alertsHtml: '',
    glanceHtml: glance, needsHtml, rowsHtml,
    tabsHtml: pro ? tabs({ id: SM.SYNC_TABS_ID, label: 'Backup', items, active: tab, pro: true }) : '',
    panelsHtml: panels,
  });
  return { html, f, needs, place, items, needsHtml, rowsHtml, glance };
}
const SAFE = () => ({ status: clone(FX.statusSafe), overview: clone(FX.overviewSafe), originals: clone(FX.originals), computers: clone(FX.computers) });
const NEEDY = () => ({ status: clone(FX.statusNeeds), overview: clone(FX.overviewNeeds), originals: clone(FX.originals), computers: clone(FX.computers) });

// ════════════════════════════════════════════════════════════════════════════
section('§1 the headline rule (C-11)');
{
  const s = render(SAFE());
  const h = SM.backupHeadline(s.f);
  ok(h.lead === 'Your knowledge is backed up.' && h.rest === '97 original files (412 MB) are only on this computer.',
    'b1: "Your knowledge is backed up. 97 original files (412 MB) are only on this computer."', JSON.stringify(h));
  const zero = SAFE(); zero.overview.headline.originals = { count: 0, bytes: 0 };
  ok(SM.backupHeadline(render(zero).f).lead === 'Everything is backed up.', 'a MEASURED zero of originals may say everything');
  const unknown = SAFE(); delete unknown.overview.headline.originals; unknown.originals = null;
  const hu = SM.backupHeadline(render(unknown).f);
  ok(hu.lead === 'Your knowledge is backed up.' && hu.rest === '', 'originals not counted: the wiki only, never "everything"', JSON.stringify(hu));
  const one = SAFE(); one.overview.headline.originals = { count: 1, bytes: 2048 };
  ok(SM.backupHeadline(render(one).f).rest === '1 original file (2 KB) is only on this computer.', 'one original: singular words');
  const n = render(NEEDY());
  ok(SM.backupHeadline(n.f).lead === '14 changes' && /not backed up\.$/.test(SM.backupHeadline(n.f).rest), 'b2: "14 changes on this computer are not backed up."');
  const unread = SAFE(); unread.overview = null; unread.status = { ...unread.status, changesCount: null };
  ok(SM.backupHeadline(render(unread).f).lead === 'The changes here could not be counted.', 'a count not taken is said, never 0');
  // Audit F2: with NOTHING pending, every need (and a held-back file) still
  // keeps "backed up" out of the headline — per need id.
  for (const id of ['stale-changes', 'never-backed-up', 'token-refused', 'last-run-failed', 'merge-stopped', 'secret-in-repo', 'nested-repo', 'some-future-need']) {
    const w = SAFE(); w.overview.thisComputer.pending = 0; w.overview.needs = [{ id, count: 1, days: 4 }]; w.overview.headline.wikiBackedUp = false;
    const h = SM.backupHeadline(render(w).f);
    ok(!/backed up\./i.test(h.lead) && !/Everything/.test(h.lead) && h.lead === 'Backup needs you.' && h.rest.length > 0, 'pending 0 + need ' + id + ': never "backed up" (' + h.lead + ' ' + h.rest + ')', JSON.stringify(h));
  }
  {
    const w = SAFE(); w.overview.thisComputer.pending = 0; w.overview.needs = []; w.status.heldBack = 3; w.overview.headline.wikiBackedUp = false;
    const h = SM.backupHeadline(render(w).f);
    ok(h.lead === '3 files are not backed up.' && /never sent/.test(h.rest), 'pending 0 + 3 held back: "3 files are not backed up."', JSON.stringify(h));
    const w2 = SAFE(); w2.overview.thisComputer.pending = 0; w2.overview.needs = []; w2.overview.headline.wikiBackedUp = false;
    ok(SM.backupHeadline(render(w2).f).lead === 'Not everything is backed up.', 'the server’s wikiBackedUp false wins over a pending of 0');
  }
  // DUMB CROSS-CHECK: the sentence itself, grepped from the rendered pages.
  for (const pro of [false, true]) {
    const page = render({ ...SAFE(), pro }).html;
    ok(!/Everything is backed up/.test(text(page)), (pro ? 'Pro' : 'Simple') + ': the rendered page never says "Everything is backed up" with 97 originals here');
  }
  ok(/Everything is backed up/.test(text(render(zero).html)), 'control: the grep sees the sentence when originals are a measured zero');
}

// ════════════════════════════════════════════════════════════════════════════
section('§2 ONE primary, chosen by state (C-11 · P7-10)');
{
  const s = render(SAFE());
  ok(s.place === 'secondary' && primaryCount(s.html) === 0 && /id="btn-sync-now"/.test(s.html), 'safe: Back up now is drawn SECONDARY, no primary on the page');
  const pend = SAFE(); pend.overview.thisComputer.pending = 2; pend.overview.thisComputer.pendingDomains = [{ domain: 'reading', count: 2 }]; pend.overview.primary = 'back-up-now';
  const p = render(pend);
  ok(p.place === 'primary' && primaryCount(p.html) === 1 && /class="btn btn-primary" id="btn-sync-now"/.test(p.html), 'something to send, no need: Back up now is the ONE primary, in the header');
  const n = render(NEEDY());
  ok(n.place === 'none' && primaryCount(n.html) === 1 && primaryCount(n.needsHtml) === 1 && (n.html.match(/id="btn-sync-now"/g) || []).length === 1,
    'a Back up now need: the need row holds the ONE primary (#btn-sync-now), the header none');
  const tok = NEEDY(); tok.overview.needs = [{ id: 'token-refused', fix: 'replace-token' }, { id: 'stale-changes', days: 4, count: 14, fix: 'back-up-now' }];
  const t = render(tok);
  ok(primaryCount(t.html) === 1 && /btn-primary[^>]*data-setup-door=/.test(t.needsHtml) && t.needsHtml.includes('&quot;row&quot;:&quot;backup&quot;') && /Fix in Setup/.test(t.needsHtml) && (t.html.match(/id="btn-sync-now"/g) || []).length === 1,
    'a GitHub token need first: Fix in Setup is the primary, at Backup\'s row of GitHub access (v4.20.0); the later Back up now need keeps #btn-sync-now, secondary');
  let threw = false;
  try { SP.backupPage({ pro: false, headline: { lead: 'x', rest: '' }, backUpHtml: SP.backUpNowButton('primary'), needsHtml: n.needsHtml, rowsHtml: '' }); } catch { threw = true; }
  ok(threw, 'a header primary beside a need THROWS (the needs-you fix wins the primary)');
  ok(/Backing up…/.test(SP.backUpNowButton('secondary', 'sync', true)) && /is-spinning/.test(SP.backUpNowButton('secondary', 'sync', true)), 'while it runs: "Backing up…", the icon spins (V-4)');
}

// ════════════════════════════════════════════════════════════════════════════
section('§3 needs only from `needs`; NOT_NEEDS states draw no ◆ (C-10)');
{
  // Every NOT_NEEDS state at once: changes waiting to come in, another
  // computer's old backup, originals only here — and pending but not stale.
  const calm = SAFE();
  calm.overview.remote.incoming = 3; calm.overview.remote.incomingFrom = ['install:a1b2c3'];
  calm.overview.others[0].lastBackupAt = '2026-11-18T09:00:00.000Z';
  calm.overview.thisComputer.pending = 2; calm.overview.thisComputer.oldestPendingAt = '2026-11-20T09:00:00.000Z';
  // v4.12.1 (F1): the count is the STATUS reading's (one source with the rail and Home).
  calm.status = { ...calm.status, changesCount: 2 };
  calm.overview.primary = 'back-up-now';
  const c = render(calm);
  ok(c.needsHtml === '' && !/kit-band-needs/.test(c.html), 'no `needs` → no needs band, however old the pending change looks here (never a guessed need)');
  ok(!/data-state="needs-you"/.test(c.html), 'NOT_NEEDS states (incoming, an old backup elsewhere, originals, fresh pending) draw no ◆ anywhere', (c.html.match(/data-state="needs-you"[^>]*>[^<]{0,60}/g) || []).join(' | '));
  const g = SM.glanceModel(c.f, NOW);
  ok(g.others[0].mark.kind === 'off' && /^Backed up 2 weeks ago$/.test(g.others[0].mark.word), 'another computer’s old backup: ○ on its node ("Backed up 2 weeks ago"), not ◆');
  // RETIRED BY NAME (fix round 2, H3): 'incoming changes: a neutral waiting
  // edge "↓ 3 not here yet" (D3: short, never cut), not ◆' — the count that
  // comes HERE is the Mac mini link's "↓ 3 to bring in", said once.
  ok(g.edge.tone !== 'need' && g.edge.down === '↓ 3 to bring in' && !/not here yet|↓/.test(g.others[0].edge.bottom), 'H3: incoming changes are said once, on this computer’s link ("↓ 3 to bring in"), never again on the other computer’s side', JSON.stringify([g.edge.down, g.others[0].edge]));
  ok(g.thisNode.mark.kind === 'waiting', 'pending, not stale: the neutral ● waiting mark on this computer');
  // H2 (fix round 2): after a send, the link to the other computer says what
  // IT has not received; its own state is neutral (● waiting), never green.
  const sent = SAFE(); sent.overview.others[0].waitingForIt = 16;
  const gs = SM.glanceModel(render(sent).f, NOW);
  // RETIRED BY NAME (fix round 3): 'H2: after a send the GitHub → MacBook Pro
  // link says "16 waiting for MacBook Pro’s next backup"' — a receive-only
  // backup makes no commit, so "waiting for" could stay after it had them.
  ok(gs.others[0].edge.bottom === '16 sent since MacBook Pro’s last backup' && gs.others[0].edge.tone === 'wait' && !/nothing waiting|up to date|waiting for/.test(gs.others[0].edge.top + gs.others[0].edge.bottom),
    'H2 (fix round 3): after a send the GitHub → MacBook Pro link says what is known, "16 sent since MacBook Pro’s last backup", never "waiting for … next backup" nor "nothing waiting"', JSON.stringify(gs.others[0].edge));
  ok(gs.others[0].mark.kind === 'waiting' && gs.others[0].sub === 'its own changes: not known here', 'H2: another computer’s state is neutral ● (its own changes are not known here), never a green ✓', gs.others[0].mark.kind);
  const none = SAFE(); none.overview.others[0].waitingForIt = 0;
  ok(SM.glanceModel(render(none).f, NOW).others[0].edge.bottom === 'nothing waiting', 'H2: "nothing waiting" only when GitHub holds nothing newer than its backup (0, counted)');
  const unk = SAFE(); delete unk.overview.others[0].waitingForIt;
  ok(SM.glanceModel(render(unk).f, NOW).others[0].edge.bottom === 'not known here', 'H2: not counted → "not known here", never "nothing waiting"');
  // Fix round 3: GitHub not checked (incoming null) → "not checked", even when
  // a count from a stale local ref says 0 — never "nothing waiting".
  const unf = SAFE(); unf.overview.others[0].waitingForIt = 0; unf.overview.remote.incoming = null;
  const gu = SM.glanceModel(render(unf).f, NOW);
  ok(gu.others[0].edge.bottom === 'not checked' && gu.others[0].edge.tone === 'unknown' && gu.edge.down === '↓ not checked',
    'fix round 3: GitHub not checked → the other computer’s link says "not checked" (tone unknown), never "nothing waiting" from an unfetched ref', JSON.stringify([gu.edge.down, gu.others[0].edge]));
  // H1: its newer saves on GitHub, not here yet, said on its node.
  const sv = SAFE(); sv.overview.others[0].savesWaiting = 1;
  const svh = SP.glanceHtml(SM.glanceModel(render(sv).f, NOW));
  ok(/data-gl-saves[^>]*>[^]*1 newer handoff waiting on GitHub · Back up now brings it in/.test(svh), 'H1: the other computer’s node says "1 newer handoff waiting on GitHub · Back up now brings it in"');
  const n = render(NEEDY());
  ok(/14 changes not backed up · the oldest is 4 days old/.test(text(n.needsHtml)) && /a lost or broken disk would lose them · Back up now also brings in 3 from MacBook Pro/.test(text(n.needsHtml)),
    'b2 (D5): "14 changes not backed up · the oldest is 4 days old" · "a lost or broken disk would lose them · Back up now also brings in 3 from MacBook Pro"', text(n.needsHtml));
  ok(SM.glanceModel(n.f, NOW).thisNode.mark.kind === 'needs-you' && SM.glanceModel(n.f, NOW).edge.tone === 'need', 'with the stale need: this computer’s mark and its edge are ◆ amber');
  const odd = NEEDY(); odd.overview.needs = [{ id: 'something-new' }];
  ok(/Backup needs you/.test(text(render(odd).needsHtml)), 'a need this page does not know is still SHOWN (never-hide)');
  for (const id of ['never-backed-up', 'last-run-failed', 'token-refused', 'merge-stopped', 'secret-in-repo', 'nested-repo']) {
    const x = NEEDY(); x.overview.needs = [{ id, code: 'sync-push-rejected' }];
    const it = SM.needItems(render(x).f)[0];
    ok(it && it.reason && it.fix && it.fix.label, 'rule "' + id + '" has its own reason and ONE fix: "' + (it && it.reason) + '" → ' + (it && it.fix.label));
  }
}

// ════════════════════════════════════════════════════════════════════════════
section('§4 the rows (b1 · b2)');
{
  const s = render(SAFE());
  const ids = (h) => [...h.matchAll(/data-kit-row="([a-z]+)"/g)].map((m) => m[1]);
  ok(JSON.stringify(ids(s.rowsHtml)) === '["originals","connection"]', 'safe: no Changes row at 0; originals, then Connection', ids(s.rowsHtml).join(','));
  ok(JSON.stringify(ids(render(NEEDY()).rowsHtml)) === '["changes","originals","connection"]', 'with changes: Changes first');
  const n = text(render(NEEDY()).rowsHtml);
  ok(/14 changes here · 3 from MacBook Pro to bring in/.test(n) && /in 3 domains · Early Computing 9 · Night Sky 3 · Reading 2/.test(n) && !/early-computing/.test(n), 'the Changes row says both directions and by domain, by display NAME (D4)', n);
  ok(/97 original files are only on this computer/.test(text(s.rowsHtml)) && /Not in the backup/.test(text(s.rowsHtml)) && /data-state="off"/.test(s.rowsHtml), 'the originals row: ○ Not in the backup (never ◆)');
  ok(/See which files ›/.test(s.rowsHtml), 'the originals row links "See which files ›"');
  // H9 (fix round 2): a plain verdict on the row, and ONE at the drawer's top.
  ok(new RegExp('only on ' + (s.f.thisName || 'this computer') + ' · a lost disk loses them').test(text(s.rowsHtml)), 'H9: the originals row says where they are and what a lost disk means ("only on ‹this computer› · a lost disk loses them")', text(s.rowsHtml));
  const od = SM.originalsDrawerModel(FX.originals, { thisName: 'Mac mini' });
  ok(od && od.verdict === 'Only on Mac mini — a lost disk loses them.', 'H9: the drawer opens on one verdict', od && od.verdict);
  ok(/syn-dr-counts/.test(SP.originalsDrawerBody(od, '')) && !/garbled/i.test(SP.originalsDrawerBody(od, '')), 'H9: the drawer body says the counts and offers no garbled-names fix (it is Health’s)');
  // H4 (fix round 2): Simple names no path — "your knowledge folder"; Pro says it.
  ok(/Connected to you\/my-brain/.test(text(s.rowsHtml)) && /GitHub token works/.test(text(s.rowsHtml)) && /your knowledge folder/.test(text(s.rowsHtml)) && !/~\/Curator|\/domains/.test(text(s.rowsHtml)) && !/branch/.test(text(s.rowsHtml)), 'the Connection row (Simple): repo, "your knowledge folder", GitHub token works — no path (H4), no branch (G4)', text(s.rowsHtml));
  ok(/this folder: ~\/Curator\/domains/.test(text(SP.backupRowsHtml(SM.backupRows(s.f, NOW, { pro: true })))), 'the Connection row (Pro) says the folder’s path (H4)');
  const cf = SM.connectionFacts(s.f, { pro: false }).find((x) => x.k === 'This folder');
  ok(cf && /^your knowledge folder/.test(cf.v) && !/not recorded|~\//.test(cf.v), 'the connection drawer (Simple): "This folder: your knowledge folder", never a path or "not recorded yet" (H4)', cf && cf.v);
  const cb = SP.connectionDrawerBody(SM.connectionFacts(s.f, { pro: false }), false, 'Show in Finder');
  ok(/data-syn-act="reveal-folder"/.test(cb) && /Show in Finder/.test(cb), 'the connection drawer opens the folder with Show in Finder (H4)');
  ok(!/Everything here is on GitHub|Up · this computer|Down · GitHub/.test(s.html), 'the retired Up/Down rows are gone (no prose blocks)');
}

// ════════════════════════════════════════════════════════════════════════════
section('§5 Pro tabs only when they hold something');
{
  const s = render({ ...SAFE(), pro: true });
  ok(JSON.stringify(s.items.map((i) => i.id)) === '["now","connection"]', 'safe: Now · Connection (no Changes tab with nothing to move)');
  const n = render({ ...NEEDY(), pro: true });
  ok(n.items.some((i) => i.id === 'changes' && i.label === 'Changes ↑14 ↓3'), 'with changes: "Changes ↑14 ↓3"');
  ok(!/role="tablist"/.test(render(SAFE()).html), 'Simple has NO tabs');
  ok(/role="tablist"/.test(n.html), 'Pro draws the tab strip');
}

// ════════════════════════════════════════════════════════════════════════════
section('§6 never-hide: Simple vs Pro (pageParityFaults)');
{
  for (const [name, mk] of [['safe', SAFE], ['needs', NEEDY]]) {
    const faults = pageParityFaults({ simpleTabs: { page: render({ ...mk(), pro: false }).html }, proTabs: { now: render({ ...mk(), pro: true }).html } });
    ok(faults.length === 0, name + ': every warning, outcome and cost in Pro is in Simple', faults.join(' | '));
  }
  const n = render({ ...NEEDY(), pro: true, tab: 'connection' });
  ok(/kit-band-needs/.test(n.html), 'Pro: the needs are drawn (in Now) even while another tab is shown — hidden by the tab, never removed');
}

// ════════════════════════════════════════════════════════════════════════════
section('§7 every figure says what it counts');
{
  for (const [name, mk] of [['safe', SAFE], ['needs', NEEDY]]) {
    const r = render(mk());
    const g = text(r.glance);
    const bare = g.match(/(^|\s)[↑↓]?\s?\d[\d,]*(?=\s*(?:$|·|\|))/g);
    ok(!bare, name + ': no bare number in the glance', (bare || []).join(','));
    ok(/to send/.test(g) && /to bring in/.test(g), name + ': the edge says "to send" / "to bring in"');
  }
  const g = text(render(SAFE()).glance);
  // H6 (fix round 2): GitHub's FILE count is Pro's (it jumped by more than the
  // changes sent). RETIRED BY NAME: 'GitHub: "8 domains · 6,214 files · private"'.
  ok(/8 domains · private/.test(g) && !/6,214 files/.test(g), 'H6: GitHub (Simple) says "8 domains · private" — no file count beside the changes', g.slice(0, 300));
  ok(/8 domains · 6,214 files · private/.test(text(SP.glanceHtml(SM.glanceModel(render(SAFE()).f, NOW, { pro: true })))), 'H6: Pro keeps GitHub\'s file count');
  ok(/Backed up 12 min ago/.test(g) && /Backed up 20 min ago/.test(g) && /its own changes: not known here/.test(g), 'b1: both computers "Backed up …", the other "its own changes: not known here"');
  const unk = SAFE(); unk.overview.others[0].lastBackupKnown = false;
  ok(/Last backup not known here/.test(text(render(unk).glance)), 'a computer with no trailer yet: "Last backup not known here", never "never"');
}

// ════════════════════════════════════════════════════════════════════════════
section('§8 the drawers (b4 · b5)');
{
  const d = SM.originalsDrawerModel(FX.originals);
  const body = SP.originalsDrawerBody(d, '');
  // G10: a domain's folder is a THING, not a state — an icon, never a hollow ○ that reads as a checkbox; names, not slugs.
  const grp = body.slice(body.indexOf('By domain'), body.indexOf('Ways to keep a copy'));
  ok(!/data-state="off"/.test(grp) && (grp.match(/data-icon="domain"/g) || []).length === 6 && /Early Computing/.test(grp) && !/>early-computing</.test(grp), 'G10: the By domain lines carry the domain icon, no ○, display names', grp.slice(0, 300));
  ok(!/data-state="off"/.test(GB.garbledSectionHtml({ phase: 'idle', count: 9 })) && /data-icon="source"/.test(GB.garbledSectionHtml({ phase: 'idle', count: 9 })), 'G10: the garbled-names line is a row with its own button and an icon, no ○');
  ok(d.line === '97 files · 412 MB · in 6 domains', 'b4 line: "97 files · 412 MB · in 6 domains"', d.line);
  ok((body.match(/<span>Show in Finder<\/span>/g) || []).length === 6, 'Show in Finder on every revealable domain');
  ok(/Time Machine: no backup disk is set up on this computer/.test(text(body)), 'the Time Machine line when the reading has one');
  const nul = clone(FX.originals); nul.timeMachine = null;
  ok(!/Time Machine:|Time Machine includes|Time Machine leaves/.test(text(SP.originalsDrawerBody(SM.originalsDrawerModel(nul), ''))), 'timeMachine null → no Time Machine line at all (C-9: say nothing)');
  const hid = clone(FX.originals); hid.domains = hid.domains.map((x) => ({ ...x, revealable: false }));
  ok(!/Show in Finder/.test(SP.originalsDrawerBody(SM.originalsDrawerModel(hid), '')), 'revealable:false → no Show in Finder');
  const win = clone(FX.originals); win.platform = 'win32'; win.timeMachine = null;
  ok(/Show in Explorer/.test(SP.originalsDrawerBody(SM.originalsDrawerModel(win), '')), 'Windows: "Show in Explorer"');
  ok(/GitHub refuses a file over 100 MB/.test(text(body)), 'why they are left out is said');
  const f = render(SAFE()).f;
  const facts = SM.connectionFacts(f);
  ok(facts.map((x) => x.k).join(',') === 'Repository,This folder,Your computers' && /Mac mini · MacBook Pro/.test(facts[2].v), 'b5 facts (Simple): Repository · This folder · Your computers — no branch (G4)');
  ok(SM.connectionFacts(f, { pro: true }).map((x) => x.k).join(',') === 'Repository,Branch,This folder,Your computers', 'b5 facts (Pro) add the Branch');
  const soon = new Date(Date.now() + 243 * 864e5).toISOString();
  const cb = SP.connectionDrawerBody(facts, false, '', null, SM.tokenFact({ token: 'works', tokenEndsAt: soon }));
  ok(/works · 8 months left · on this computer only/.test(text(cb)) && !/does not (tell|say)/.test(text(cb)), 'the token\'s one line: that it works and how long, never "GitHub does not tell"', text(cb));
  ok(/Open GitHub access/.test(cb) && !/Replace GitHub token/.test(cb) && /can’t undo a backup/.test(text(cb)) && !/git (client|commit)/.test(text(cb)) && /data-explainer|kit-info|syn-undo-info/.test(cb), 'b5: one door to the token and the no-undo note; the git route is the ⓘ’s (G4)', text(cb));
  // G4: no git words on the Simple page (rows, headline, needs) — the ⓘ
  // panels (<div class="xp" data-explainer>, opened on demand) are left out.
  const noXp = (html) => {
    let out = String(html);
    for (;;) {
      const i = out.indexOf('<div class="xp" data-explainer');
      if (i === -1) return out;
      let depth = 0, j = i;
      const re = /<div\b|<\/div>/g;
      re.lastIndex = i;
      for (let m; (m = re.exec(out));) { depth += m[0] === '</div>' ? -1 : 1; if (depth === 0) { j = re.lastIndex; break; } }
      out = out.slice(0, i) + out.slice(j);
    }
  };
  for (const w of [SAFE(), NEEDY()]) {
    const r = render(w);
    ok(!/\bbranch\b|\bgit\b|\bpush(ed)?\b|\bpull(ed)?\b|Sync complete/i.test(text(noXp(r.html))), 'Simple Backup page: no git words (branch, git, pushed, updated)', text(noXp(r.html)).match(/.{0,40}(\bbranch\b|\bgit\b|\bpush(ed)?\b|\bpull(ed)?\b).{0,40}/i));
  }
}

// D1/G1: a backup time ahead of now (another computer's clock) never reads "dated ahead".
{
  for (const ahead of [30e3, 4 * 60e3, 2 * 3600e3]) {
    const w = SAFE();
    w.overview.others[0].lastBackupAt = new Date(NOW + ahead).toISOString();
    w.overview.thisComputer.lastBackupAt = new Date(NOW + ahead).toISOString();
    const r = render(w);
    const all = text(r.html) + ' ' + JSON.stringify(SM.glanceModel(r.f, NOW));
    ok(!/dated ahead/.test(all) && /Backed up just now/.test(all), 'a backup ' + (ahead / 1000) + ' s ahead reads "Backed up just now", never "dated ahead"', all.slice(0, 300));
  }
  // Fix round 3 (R1 composition): more than a day ahead → "Backed up · time
  // not known" on the other computer's node — never run on.
  const far = SAFE();
  far.overview.others[0].lastBackupAt = new Date(NOW + 30 * 3600e3).toISOString();
  const gf = SM.glanceModel(render(far).f, NOW);
  ok(gf.others[0].mark.word === 'Backed up · time not known', 'R1 (fix round 3): a backup a day+ ahead reads "Backed up · time not known", never "Backed up time not known"', gf.others[0].mark.word);
}

// ════════════════════════════════════════════════════════════════════════════
section('§9 the garbled-names flow (C-12)');
{
  const idle = GB.garbledSectionHtml({ phase: 'idle', count: 9 });
  ok(/Fix 9 garbled file names…/.test(idle) && /9 original file names are garbled/.test(text(idle)), 'idle: "9 original file names are garbled" with "Fix 9 garbled file names…" (asks first)');
  ok(GB.garbledSectionHtml({ phase: 'idle', count: 0 }) === '', 'no garbled names → no section');
  const pm = SM.garbledPreviewModel(FX.rawNamesPreview);
  const pv = GB.garbledSectionHtml({ phase: 'preview', count: 9, preview: pm });
  ok(/Block Labs’ OCC\.pdf/.test(pv) && /was “Block Labs/.test(text(pv)) && /left as it is: a file with the right name is already there/.test(text(pv)), 'the preview names each new name, what it was, and a skip with its reason');
  ok(/Fix 1 garbled file name</.test(pv) && /btn-primary/.test(pv), 'the preview’s primary fixes the FIXABLE count ("Fix 1 garbled file name")');
  const out = SM.garbledOutcomeWords(FX.rawNamesFixed);
  ok(out.title === 'Fixed 1 file name.' && /Wiki health › Recent changes/.test(out.line) && /1 file was left as it was/.test(out.line), 'the outcome says what was fixed, what was left, and where to undo it', JSON.stringify(out));
  const done = GB.garbledSectionHtml({ phase: 'done', outcome: out });
  ok(/data-never-pro/.test(done) && /role="status"/.test(done), 'the outcome is a notice, never Pro-only');
  const stale = GB.garbledSectionHtml({ phase: 'error', stale: true });
  ok(/Something changed since the preview/.test(text(stale)) && /Check again/.test(stale), 'a stale basis is said, with Check again');
  const evil = clone(FX.rawNamesPreview); evil.items[0].to = '<img src=x onerror=alert(1)>.pdf';
  ok(!/<img src=x/.test(GB.garbledSectionHtml({ phase: 'preview', preview: SM.garbledPreviewModel(evil) })), 'a file name is escaped in the preview');
}

// ════════════════════════════════════════════════════════════════════════════
section('§9b R2: a failed domain that was not put back is never "nothing renamed"');
{
  const back = SM.garbledOutcomeWords({ ok: true, fixed: 1, skipped: [], failed: [{ domain: 'night-sky', name: 'Night Sky', putBack: true, error: 'x' }] });
  ok(/nothing there was renamed/.test(back.line), 'R2: put back → "nothing there was renamed"', back.line);
  const half = SM.garbledOutcomeWords({ ok: true, fixed: 1, skipped: [], failed: [{ domain: 'night-sky', name: 'Night Sky', putBack: false, error: 'x' }] });
  ok(!/nothing there was renamed/.test(half.line) && /may be half-renamed — check again/.test(half.line), 'R2: NOT put back → "some names there may be half-renamed — check again", never "nothing renamed"', half.line);
}

section('§9c R6: beside a need the node says "Last backup …" (Home’s wording)');
{
  const t = SAFE(); t.overview.needs = [{ id: 'token-refused' }];
  const g = SM.glanceModel(render(t).f, NOW);
  ok(g.thisNode.mark.kind === 'waiting' && /^Last backup /.test(g.thisNode.mark.word), 'R6: with a need and nothing to send, this computer’s node says "Last backup ‹age›", never a green "Backed up"', JSON.stringify(g.thisNode.mark));
  ok(SM.glanceModel(render(SAFE()).f, NOW).thisNode.mark.kind === 'ready', 'R6 control: with no need it is "Backed up ‹age›" ✓');
  // Fix round 3 (R6): the needs could not be read (the server failed closed,
  // needsUnknown) — like Home: "can’t check now", never a green "Backed up".
  const u = SAFE(); u.overview.needs = []; u.overview.needsUnknown = true;
  const ru = render(u);
  const gu = SM.glanceModel(ru.f, NOW);
  ok(gu.thisNode.mark.kind !== 'ready' && /^Last backup /.test(gu.thisNode.mark.word) && gu.thisNode.sub === 'can’t check now',
    'R6 (fix round 3): needsUnknown → this computer’s node says "Last backup ‹age›" · "can’t check now", never a green "Backed up"', JSON.stringify(gu.thisNode));
  const hu = SM.backupHeadline(ru.f);
  ok(hu.lead === 'Can’t check the backup now.' && !/ backed up\./.test(hu.lead + ' ' + hu.rest), 'R6 (fix round 3): needsUnknown → the headline says "Can’t check the backup now.", never "backed up"', JSON.stringify(hu));
  ok(!/data-state="ready"[^>]*>[^<]*Backed up/.test(ru.html) && /can’t check now/.test(text(ru.html)), 'R6 (fix round 3): the rendered page draws no green "Backed up" and says "can’t check now"');
  const us = SAFE(); us.status.needs = []; us.status.needsCount = null; us.status.needsUnknown = true;
  const rs = render({ ...us, overview: null });
  ok(rs.f.needsUnknown === true && SM.backupHeadline(rs.f).lead === 'Can’t check the backup now.', 'R6 (fix round 3): before /overview answers, the status read’s needsUnknown is honoured', JSON.stringify(SM.backupHeadline(rs.f)));
}

section('§10 another computer’s name is escaped');
{
  const evil = SAFE();
  const bad = '<img src=x onerror=alert(1)>';
  evil.overview.others[0].name = bad;
  evil.overview.remote.incomingFrom = ['install:a1b2c3']; evil.overview.remote.incoming = 2;
  evil.overview.thisComputer.pending = 1; evil.overview.thisComputer.pendingDomains = [{ domain: 'reading', count: 1 }];
  const r = render(evil);
  ok(!/<img src=x/.test(r.html) && /&lt;img src=x onerror=alert\(1\)&gt;/.test(r.html), 'the glance, the rows and the needs escape it');
  const f = SM.backupFacts({ status: FX.statusSafe, overview: evil.overview });
  ok(!/<img src=x/.test(SP.connectionDrawerBody(SM.connectionFacts(f), false)), 'the connection drawer escapes it');
}

// ════════════════════════════════════════════════════════════════════════════
section('§11 the Health row (OQ-5): one quiet row, never a page');
{
  const HP = await import('../src/public/next/views/domain/health-page.js');
  const r = HP.garbledRow(9);
  ok(/9 original file names are garbled/.test(text(r)) && /Repair… · free/.test(text(r)) && /data-yh-garbled="9"/.test(r) && /id="yh-open-garbled"/.test(r), 'garbledRow(9): "9 original file names are garbled · Repair… · free", its press hook and id');
  ok(HP.garbledRow(0) === '' && HP.garbledRow(null) === '' && HP.garbledRow(undefined) === '', '0, null or absent: no row');
  const base = HP.quietRows({ changes: 2, left: 0, after: {} });
  ok(!/garbled/.test(base) && /garbled/.test(HP.quietRows({ changes: 2, left: 0, after: {}, garbled: 3 })), 'quietRows draws it only when given a count (a caller without it is unchanged)');
  ok(!/yh-ring|data-viz/.test(r) && !/data-state="needs-you"/.test(r), 'not in the ring, not a need (no ◆)');
}

// ════════════════════════════════════════════════════════════════════════════
section('§12 a paused automatic backup says WHY on the page, in Simple (audit A5)');
{
  const WHY = 'Nothing was backed up: 1 file still holds the clash marks a merge done by hand leaves (lines starting <<<<<<<, ======= and >>>>>>>): d/wiki/l3.md. Open it, keep the right text, remove those marker lines, then press Back up now.';
  const m = SM.autoBackupModel({ enabled: true, paused: 'waiting-for-back-up-now', pausedWhy: WHY, last: { at: FX.now, outcome: 'waiting-for-back-up-now' } }, NOW);
  for (const pro of [false, true]) {
    const s = render(SAFE());
    const rows = SM.backupRows(s.f, NOW, { pro, auto: m });
    const html = SP.backupRowsHtml(rows);
    ok(text(html).includes('Automatic backup paused — ' + WHY) && /d\/wiki\/l3\.md/.test(text(html)), '★ ' + (pro ? 'Pro' : 'Simple') + ': the Automatic backup row says the refusal’s own sentence, with the file', text(html).slice(0, 300));
    ok(/kit-row-wrap-meta/.test(html), '★ ' + (pro ? 'Pro' : 'Simple') + ': …and its meta line wraps in full (never ellipsised)');
  }
  ok(text(SP.autoBackupGroupHtml({ ...m, title: SM.AUTO_BACKUP_WORDS.title }, false)).includes(WHY), '★ …and the switch’s drawer says it too');
  const plain = SM.autoBackupModel({ enabled: true, paused: 'needs-you-deletions', last: null }, NOW);
  ok(plain.sub === SM.AUTO_BACKUP_WORDS.paused, 'CONTROL: a pause with no sentence keeps the short line', plain.sub);
}

section('§13 a renamed branch is said in the Back up now outcome (re-audit F6)');
{
  const line = SM.HEALED_WORDS;
  ok(SM.withHealedLine('Backed up — sent 3 changes to GitHub.', { pullResult: { healedBranch: 'master' }, pushResult: {} }) === 'Backed up — sent 3 changes to GitHub. ' + line, '★ the sync outcome adds the one plain line');
  ok(SM.withHealedLine('Backed up — sent 1 change to GitHub.', { healedBranch: 'master' }).endsWith(line), '★ …and a push outcome too');
  ok(SM.withHealedLine('Backed up — sent 1 change to GitHub.', { pullResult: {}, pushResult: {} }) === 'Backed up — sent 1 change to GitHub.', 'CONTROL: no rename, no line');
}

console.log('\n' + '─'.repeat(60));
if (failures.length) { console.log('FAIL — ' + passed + ' passed, ' + failures.length + ' failed'); for (const x of failures) console.log('  ✗ ' + x); process.exit(1); }
console.log('PASS — ' + passed + ' assertions');
