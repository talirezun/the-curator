#!/usr/bin/env node
/**
 * test-backup-page.js — the v4.12.0 Backup page (C-9 · C-10 · C-11 · C-12),
 * DOM-free: views/sync/model.js + views/sync/page.js + views/sync/garbled.js
 * rendered in plain Node over CONTRACT-shaped readings
 * (scripts/fixtures/backup-v412/readings.json).
 *
 *   §1 the headline rule — never "Everything is backed up" while originals
 *      are only here (and a DUMB cross-check: grep the rendered
 *      page for the sentence, with a control that shows the grep can see it)
 *   §2 ONE primary, by state (safe · pending · a Back up now need · a token need)
 *   §3 the needs band only from `needs`; NOT_NEEDS states draw no ◆
 *   §4 the rows: Changes only when there are changes; the originals row ○
 *   §5 the changes panel behind "N to send": Send only, Get only, domains, files
 *   §6 one version: no tabs, no "More in Pro"
 *   §7 every figure says what it counts
 *   §8 the drawers: Time Machine only when known, Show in Finder only when
 *      revealable, Copy the list, the connection drawer's facts
 *   §9 the garbled-names flow: preview words, outcome, undo pointer, escaping
 *   §10 another computer's name is escaped everywhere it is drawn
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FX = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/backup-v412/readings.json'), 'utf8'));
const SM = await import('../src/public/next/views/sync/model.js');
const SP = await import('../src/public/next/views/sync/page.js');
const { livePicture, viewSteps, phoneBox, whenWords, doneLine } = await import('../src/public/next/views/sync/live.js');
const GB = await import('../src/public/next/views/sync/garbled.js');
const { primaryCount } = await import('../src/public/next/shared/bands.js');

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
function render({ status, overview, originals, computers, remote = null, live = {} }) {
  const f = SM.backupFacts({ status, remote, overview, originals, computers });
  const p = livePicture({ f, now: NOW, ...live });
  const picture = SP.pictureHtml(p, { rename: true, askDetails: live.ask });
  const needsHtml = SP.backupNeedsHtml(p.band, false, p.header === 'primary' || primaryCount(picture) > 0);
  const rowsHtml = SP.backupRowsHtml(SM.backupRows(f, NOW, {}));
  const html = SP.backupPage({ backUpHtml: SP.backUpNowButton(p.header, null, false), alertsHtml: '', pictureHtml: picture, needsHtml, rowsHtml });
  return { html, f, p, needs: SM.needItems(f), place: p.header, needsHtml, rowsHtml, picture, line: p.lines[0], said: p.lines[0].words + (p.lines[0].more ? ' · ' + p.lines[0].more : '') };
}
const SAFE = () => ({ status: clone(FX.statusSafe), overview: clone(FX.overviewSafe), originals: clone(FX.originals), computers: clone(FX.computers) });
const NEEDY = () => ({ status: clone(FX.statusNeeds), overview: clone(FX.overviewNeeds), originals: clone(FX.originals), computers: clone(FX.computers) });

// ════════════════════════════════════════════════════════════════════════════
section('§1 the line at rest: where the knowledge stands (C-11)');
{
  const s = render(SAFE());
  ok(s.said === 'Your knowledge is backed up' && s.line.state === 'done' && /97 original files are only on this computer/.test(text(s.rowsHtml)), 'safe: "Your knowledge is backed up" ✓; the row says what is only here', s.said);
  const zero = SAFE(); zero.overview.headline.originals = { count: 0, bytes: 0 };
  ok(render(zero).line.words === 'Everything is backed up', 'a MEASURED zero of originals may say everything');
  const unknown = SAFE(); delete unknown.overview.headline.originals; unknown.originals = null;
  ok(render(unknown).said === 'Your knowledge is backed up', 'originals not counted: never "everything"');
  const n = render(NEEDY());
  ok(n.line.state === 'ask' && n.line.words === '14 changes not backed up · the oldest is 4 days old' && /^A lost or broken disk would lose them · Back up now also brings in 3 from MacBook Pro\./.test(n.line.more), 'a need is the line: ◆, its reason and its detail', n.said);
  const unread = SAFE(); unread.overview = null; unread.status = { ...unread.status, changesCount: null };
  ok(render(unread).line.words === 'The changes here could not be counted' && render(unread).line.state === 'unknown', 'a count not taken is said, never 0');
  for (const id of ['stale-changes', 'never-backed-up', 'token-refused', 'last-run-failed', 'merge-stopped', 'secret-in-repo', 'nested-repo', 'some-future-need']) {
    const w = SAFE(); w.overview.thisComputer.pending = 0; w.overview.needs = [{ id, count: 1, days: 4 }]; w.overview.headline.wikiBackedUp = false;
    const x = render(w);
    ok(x.line.state !== 'done' && !/knowledge is backed up|Everything/.test(x.said) && x.p.me.mark !== 'done', 'pending 0 + need ' + id + ': never "backed up" (' + x.said + ')');
  }
  {
    const w = SAFE(); w.overview.thisComputer.pending = 0; w.overview.needs = []; w.status.heldBack = 3; w.overview.headline.wikiBackedUp = false;
    ok(render(w).line.words === '3 files are not backed up' && /never sent/.test(render(w).line.more) && render(w).p.me.mark !== 'done', 'pending 0 + 3 held back: "3 files are not backed up"');
    const w3 = SAFE(); w3.overview.thisComputer.pending = 0; w3.overview.needs = []; w3.overview.headline.wikiBackedUp = false; w3.status.startsWaiting = [{ brain: 'yoga-studio', project: null }];
    ok(render(w3).line.words === 'Not everything is backed up' && /The start of yoga-studio stopped halfway, so it waits here\. Finish it or undo it\./.test(render(w3).line.more) && render(w3).line.start.brain === 'yoga-studio', 'a start that stopped halfway: said, with the way to it', render(w3).line);
    const w2 = SAFE(); w2.overview.thisComputer.pending = 0; w2.overview.needs = []; w2.overview.headline.wikiBackedUp = false;
    ok(render(w2).line.words === 'Not everything is backed up', 'the server’s wikiBackedUp false wins over a pending of 0');
  }
  ok(!/Everything is backed up/.test(text(render(SAFE()).html)), 'the rendered page never says "Everything is backed up" with 97 originals here');
  ok(/Everything is backed up/.test(text(render(zero).html)), 'control: the grep sees the sentence when originals are a measured zero');
}

// ════════════════════════════════════════════════════════════════════════════
section('§2 ONE primary and ONE place for Back up now (C-11 · P7-10)');
{
  const one = (r, label) => ok((r.html.match(/id="btn-sync-now"/g) || []).length === 1 && primaryCount(r.html) <= 1, label + ': #btn-sync-now once, at most one primary');
  const s = render(SAFE());
  ok(s.place === 'secondary' && primaryCount(s.html) === 0, 'safe: Back up now is drawn SECONDARY, no primary on the page'); one(s, 'safe');
  const pend = SAFE(); pend.status = { ...pend.status, changesCount: 2 }; pend.overview.thisComputer.pendingDomains = [{ domain: 'reading', count: 2 }]; pend.overview.primary = 'back-up-now';
  const p = render(pend);
  ok(p.place === 'primary' && primaryCount(p.html) === 1 && /class="btn btn-primary" id="btn-sync-now"/.test(p.html), 'something to send, no need: Back up now is the ONE primary, in the header'); one(p, 'to send');
  const n = render(NEEDY());
  ok(n.place === 'primary' && primaryCount(n.html) === 1 && primaryCount(n.picture) === 0 && n.line.state === 'ask' && n.needsHtml === '', '★ a Back up now need: the line says it, the button is the ONE primary at the top right, no band says it twice'); one(n, 'need');
  const { livePicture: pic } = await import('../src/public/next/views/sync/live.js');
  ok(['stale-changes', 'never-backed-up', 'merge-stopped', 'last-run-failed'].every((id) => { const x = NEEDY(); x.overview.needs = [{ id, days: 4, count: 14 }]; const r = render(x); return r.place === 'primary' && pic({ f: r.f, now: NOW, acting: 'sync' }).header !== 'none'; }), '★ …and it stands there before the press and while the backup runs, for every need it answers');
  const tok = NEEDY(); tok.overview.needs = [{ id: 'token-refused', fix: 'replace-token' }, { id: 'stale-changes', days: 4, count: 14, fix: 'back-up-now' }];
  const t = render(tok);
  ok(primaryCount(t.html) === 1 && /btn-primary[^>]*data-setup-door=/.test(t.picture) && t.picture.includes('&quot;row&quot;:&quot;backup&quot;') && /14 changes not backed up/.test(text(t.needsHtml)),
    'a GitHub token need first: Fix in Setup is the line’s primary; the later Back up now need keeps #btn-sync-now in the band, secondary'); one(t, 'token and stale');
  const two = NEEDY(); two.overview.needs = [{ id: 'last-run-failed' }, { id: 'stale-changes', days: 4, count: 14 }, { id: 'secret-in-repo' }];
  const w = render(two);
  ok(w.line.state === 'failed' && /The last backup failed/.test(w.line.words) && /14 changes not backed up · the oldest is 4 days old\./.test(w.line.more) && /A key or password is in the backup/.test(text(w.needsHtml)), 'two needs with one press: both in the line; a need with another fix stays in the band', w.said); one(w, 'two needs');
  let threw = false;
  try { SP.backupPage({ backUpHtml: SP.backUpNowButton('primary'), pictureHtml: t.picture, rowsHtml: '' }); } catch { threw = true; }
  ok(threw, 'a second primary beside the line’s THROWS');
  ok(/Backing up…/.test(SP.backUpNowButton('secondary', 'sync', true)) && /is-spinning/.test(SP.backUpNowButton('secondary', 'sync', true)) && /aria-disabled="true"/.test(SP.backUpNowButton('secondary', 'sync', true)), 'while it runs: "Backing up…", the icon spins, and it keeps the focus (aria-disabled)');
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
  ok(c.p.outs[0].when === 'Backed up 2 weeks ago' && !c.p.outs[0].mark, 'another computer’s old backup is said on its box, no ◆');
  ok(c.p.main.down === '3 to bring in' && c.p.main.state === 'wait' && !/3/.test(c.p.outs[0].state), 'H3: incoming changes are said once, on this computer’s line', JSON.stringify(c.p.main));
  ok(c.p.me.mark === 'still', 'pending, not stale: the neutral ● on this computer');
  // H2: what GitHub may hold for another computer. "up to": one that only fetched leaves no trace.
  const outOf = (n, more = {}) => { const w = SAFE(); if (n === undefined) delete w.overview.others[0].waitingForIt; else w.overview.others[0].waitingForIt = n; Object.assign(w.overview.remote, more); return render(w).p.outs[0]; };
  ok(outOf(16).state === 'up to 16 waiting' && outOf(16).tone === 'wait' && !outOf(16).mark, 'H2: "up to 16 waiting", dashed, never a ✓', JSON.stringify(outOf(16)));
  ok(outOf(0).state === 'nothing waiting', 'H2: "nothing waiting" only when counted 0');
  ok(outOf(undefined).state === 'not known here', 'H2: not counted → "not known here"');
  ok(outOf(0, { incoming: null }).state === 'not checked', 'GitHub not checked → "not checked", never "nothing waiting" from an unfetched ref');
  const sv = SAFE(); sv.overview.others[0].savesWaiting = 1;
  sv.overview.others[0].waitingForIt = 0;
  ok(/data-gl-saves[^>]*>1 newer handoff from it · Back up now brings it in/.test(render(sv).picture) && (text(render(sv).picture).match(/waiting/g) || []).length === 1, 'H1: the other computer’s box says "1 newer handoff from it", never "nothing waiting" beside something that waits', text(render(sv).picture));
  const n = render(NEEDY());
  ok(n.p.me.mark === 'ask' && n.p.main.state === 'need', 'with the stale need: this computer’s mark and its line are ◆ amber');
  const odd = NEEDY(); odd.overview.needs = [{ id: 'something-new' }];
  ok(/Backup needs you/.test(render(odd).said), 'a need this page does not know is still SHOWN (never-hide)');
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
  ok(JSON.stringify(ids(render(NEEDY()).rowsHtml)) === '["originals","connection"]' && /data-syn-act="open-changes"[^>]*>14 to send</.test(render(NEEDY()).picture), 'with changes: the picture’s "14 to send" opens them; no row says it again');
  ok(/97 original files are only on this computer/.test(text(s.rowsHtml)) && /Not in the backup/.test(text(s.rowsHtml)) && /data-state="off"/.test(s.rowsHtml), 'the originals row: ○ Not in the backup (never ◆)');
  ok(/data-kit-row-open="originals"/.test(s.rowsHtml) && !/See which files/.test(s.rowsHtml), 'the originals row opens its panel: one way in (v4.24.0)');
  // H9 (fix round 2): a plain verdict on the row, and ONE at the drawer's top.
  ok(/412 MB · a lost disk loses them/.test(text(s.rowsHtml)), 'H9: the originals row says how much and what a lost disk means', text(s.rowsHtml));
  const od = SM.originalsDrawerModel(FX.originals, { thisName: 'Mac mini' });
  ok(od && od.verdict === 'Only on Mac mini — a lost disk loses them.', 'H9: the drawer opens on one verdict', od && od.verdict);
  ok(/syn-dr-counts/.test(SP.originalsDrawerBody(od, '')) && !/garbled/i.test(SP.originalsDrawerBody(od, '')), 'H9: the drawer body says the counts and offers no garbled-names fix (it is Health’s)');
  // v4.23.0: the branch and the folder's path are the connection panel's, not the row's.
  ok(/Connection you\/my-brain/.test(text(s.rowsHtml)) && !/GitHub token/.test(text(s.rowsHtml)) && !/~\/Curator|\/domains/.test(text(s.rowsHtml)) && !/branch/.test(text(s.rowsHtml)), 'the Connection row: the repository; the token only when it fails (v4.24.0), no path, no branch', text(s.rowsHtml));
  const cf = SM.connectionFacts(s.f).find((x) => x.k === 'This folder');
  ok(cf && /~\/Curator\/domains/.test(cf.v) && /can’t change while connected/.test(cf.v), 'the connection drawer says the folder’s path', cf && cf.v);
  ok(!/Everything here is on GitHub|Up · this computer|Down · GitHub/.test(s.html), 'the retired Up/Down rows are gone (no prose blocks)');
}

// ════════════════════════════════════════════════════════════════════════════
section('§5 the changes panel: what only Pro had, for everyone');
{
  const n = render(NEEDY());
  const body = SP.changesDrawerBody({ runButtonsHtml: '<button id="btn-sync-push">Send only</button><button id="btn-sync-pull">Get only</button>',
    domainRows: SM.byDomainRows({ pending: { up: { byDomain: { 'early-computing': 9 } } }, remote: null }), dotOf: () => '', filesError: null, dir: 'up', filesHtml: '' });
  ok(/Send only/.test(text(body)) && /Get only/.test(text(body)) && /By domain/.test(text(body)) && /syn-files-filter/.test(body), 'Send only, Get only, By domain and the file filter', text(body));
  ok(/data-syn-act="open-changes"/.test(n.picture), 'and the picture’s "14 to send" is the press that opens it');
  const incoming = SAFE(); incoming.overview.remote.incoming = 3; incoming.status = { ...incoming.status, changesCount: 0 };
  ok(/data-syn-act="open-changes"[^>]*>3 to bring in</.test(render(incoming).picture), 'with nothing to send, "3 to bring in" opens it', render(incoming).picture.slice(0, 600));
}

// ════════════════════════════════════════════════════════════════════════════
section('§6 one version');
{
  for (const [name, mk] of [['safe', SAFE], ['needs', NEEDY]]) {
    const r = render(mk());
    ok(!/role="tablist"/.test(r.html) && !/More in Pro|Turn on Pro/.test(text(r.html)), name + ': no tabs and no "More in Pro"');
  }
}

// ════════════════════════════════════════════════════════════════════════════
section('§7 every figure says what it counts');
{
  for (const [name, mk] of [['safe', SAFE], ['needs', NEEDY]]) {
    const r = render(mk());
    const g = text(r.picture);
    const bare = g.match(/(^|\s)[↑↓]?\s?\d[\d,]*(?=\s*(?:$|·|\|))/g);
    ok(!bare, name + ': no bare number in the picture', (bare || []).join(','));
  }
  ok(/14 to send/.test(text(render(NEEDY()).picture)) && /3 to bring in/.test(text(render(NEEDY()).picture)) && !/to send|to bring in/.test(text(render(SAFE()).picture)), 'the line says "to send" / "to bring in", and nothing at 0');
  const g = text(render(SAFE()).picture);
  ok(/GitHub 8 domains/.test(g) && !/6,214 files/.test(g), 'H6: GitHub says "8 domains" — no file count beside the changes', g.slice(0, 300));
  ok(SM.connectionFacts(render(SAFE()).f).some((x) => x.k === 'On GitHub' && x.v === '6,214 files'), 'H6: the file count is the connection panel’s');
  ok(/Backed up 12 min ago/.test(g) && /Backed up 20 min ago/.test(g), 'both computers "Backed up …"');
  ok(/· private$/.test(SM.connectionFacts(render(SAFE()).f)[0].v), 'that the repository is private is said in the Connection drawer');
  const unk = SAFE(); unk.overview.others[0].lastBackupKnown = false;
  ok(/Last backup not known here/.test(text(render(unk).picture)), 'a computer with no trailer yet: "Last backup not known here", never "never"');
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
  ok(facts.map((x) => x.k).join(',') === 'Repository,Branch,This folder,On GitHub,Your computers' && /Mac mini · MacBook Pro/.test(facts[4].v), 'b5 facts: Repository · Branch · This folder · On GitHub · Your computers', facts.map((x) => x.k).join(','));
  const soon = new Date(Date.now() + 243 * 864e5).toISOString();
  const cb = SP.connectionDrawerBody(facts, SM.tokenFact({ token: 'works', tokenEndsAt: soon }));
  ok(/works · 8 months left · on this computer only/.test(text(cb)) && /can’t undo a backup/.test(text(cb)) && !/git (client|commit)/.test(text(cb)) && /syn-undo-info/.test(cb), 'b5: the facts, the token that works, the no-undo note; the git route is the ⓘ’s (G4)', text(cb));
  ok(/Open GitHub access/.test(SP.connectionDrawerBody(facts, SM.tokenFact({ token: 'refused' }))), 'a refused token: said, with its one door');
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
    const all = text(r.html) + ' ' + JSON.stringify(r.p);
    ok(!/dated ahead/.test(all) && /Backed up just now/.test(all), 'a backup ' + (ahead / 1000) + ' s ahead reads "Backed up just now", never "dated ahead"', all.slice(0, 300));
  }
  // Fix round 3 (R1 composition): more than a day ahead → "Backed up · time
  // not known" on the other computer's node — never run on.
  const far = SAFE();
  far.overview.others[0].lastBackupAt = new Date(NOW + 30 * 3600e3).toISOString();
  const gf = render(far).p.outs[0];
  ok(gf.when === 'Backed up · time not known', 'R1 (fix round 3): a backup a day+ ahead reads "Backed up · time not known", never "Backed up time not known"', gf.when);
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
  ok(render(t).p.me.mark === 'still' && /^Last backup /.test(render(t).p.me.sub), 'R6: with a need and nothing to send, this computer says "Last backup ‹age›", never a green "Backed up"');
  ok(render(SAFE()).p.me.mark === 'done' && /^Backed up /.test(render(SAFE()).p.me.sub), 'R6 control: with no need it is "Backed up ‹age›" ✓');
  const u = SAFE(); u.overview.needs = []; u.overview.needsUnknown = true;
  ok(render(u).p.me.mark === 'unknown' && /^Last backup /.test(render(u).p.me.sub) && render(u).line.words === 'Can’t check the backup now' && render(u).line.state === 'unknown', 'R6: needsUnknown → "Last backup ‹age›" and "Can’t check the backup now", never "backed up"', render(u).said);
  const us = SAFE(); us.status.needs = []; us.status.needsCount = null; us.status.needsUnknown = true;
  ok(render({ ...us, overview: null }).line.words === 'Can’t check the backup now', 'R6: before /overview answers, the status read’s needsUnknown is honoured');
}

section('§14 the run, from the server’s steps (v4.22.0)');
{
  const at = (sec) => new Date(NOW - sec * 1000).toISOString();
  const S = (id, state, sec, n) => ({ id, state, startedAt: at(sec), ...(n === undefined ? {} : { n }) });
  const st = (steps) => viewSteps(steps).map((x) => x.id + ':' + x.state).join(' ');
  ok(st([]) === 'look:waiting ask:waiting in:waiting join:waiting count:waiting send:waiting', 'nothing begun: nothing claimed');
  ok(st([S('look', 'doing', 1), S('ask', 'done', 5), S('in', 'done', 4, 21), S('join', 'done', 3)]) === 'look:done ask:done in:done join:done count:doing send:waiting', 'the server’s second look stands after the join');
  ok(st([S('look', 'doing', 1), S('ask', 'done', 5)]) === 'look:done ask:done in:waiting join:waiting count:doing send:waiting', '…and after the question when nothing came in');
  ok(st([S('look', 'done', 5), S('ask', 'doing', 1)]) === 'look:done ask:doing in:waiting join:waiting count:waiting send:waiting', 'control: one look is one look');
  ok(st([S('look', 'done', 5), S('ask', 'done', 1)]) === 'look:done ask:done in:waiting join:waiting count:waiting send:waiting', 'control: a look before the question is not the second one');
  const run = (steps, more = {}) => render({ ...NEEDY(), live: { frame: viewSteps(steps), acting: 'sync', ...more } });
  const inn = run([S('look', 'done', 3), S('ask', 'done', 2), S('in', 'doing', 1, 21)]);
  ok(inn.p.main.run.how === 'coming' && inn.p.main.run.label === '21' && inn.p.outs.every((o) => !o.on) && inn.line.words === 'Bringing in 21 changes…' && inn.place === 'secondary' && !/to send/.test(text(inn.picture)), 'in: a parcel 21 towards here; the lines to the others stand still');
  ok(run([], {}).p.main.run === undefined && run([], {}).p.me.state === undefined && run([]).line.words === 'Backing up…', 'no step known: no movement');
  const slow = run([S('look', 'done', 20), S('ask', 'doing', 14)]);
  ok(slow.line.words === 'GitHub is slow to answer' && slow.line.quiet === 'Asked 14 seconds ago.' && run([S('ask', 'doing', 7)]).line.words === 'Asking GitHub what is new…', 'after 8 seconds: what it waits for and since when; not before');
  const failed = (steps, o = {}) => render({ ...NEEDY(), live: { outcome: { kind: 'sync', ok: false, error: 'GitHub could not be reached. Try later.', steps, ...o } } });
  const f1 = failed([S('look', 'done', 9), S('ask', 'done', 8), S('in', 'done', 7, 21), S('join', 'done', 6), S('send', 'failed', 5, 14)]);
  ok(f1.line.state === 'failed' && /21 changes came in\. Your 14 changes are still only on this computer\. The oldest is 4 days old\./.test(f1.line.more) && f1.line.button.act === 'try-again' && f1.place === 'none' && f1.needsHtml === '' && primaryCount(f1.html) === 1, 'sending failed: what came in, what is only here, one button', f1.said);
  ok(!/came in/.test(failed([S('in', 'done', 7, 21), S('join', 'failed', 6)]).said), 'stopped before the join was done: nothing "came in"');
  const gap = render({ ...SAFE(), live: { outcome: { kind: 'sync', ok: true, at: at(0), result: { pullResult: { filesChanged: 21 }, pushResult: { pushed: true, filesChanged: 1 } } }, gap: 'A folder was not backed up: vault.', extras: 'Kept copies.' } });
  ok(gap.line.state === 'ask' && gap.said === 'Backed up, with a gap · Sent 1, brought in 21, just now. A folder was not backed up: vault. Kept copies.', 'a gap and kept copies are said with the outcome', gap.said);
  const later = SAFE(); later.status = { ...later.status, changesCount: 2 };
  ok(/2 changes here are not backed up/.test(render({ ...later, live: { outcome: { kind: 'sync', ok: true, at: at(600), result: {} }, extras: 'Kept copies.' } }).said) && /Kept copies\./.test(render({ ...later, live: { outcome: { kind: 'sync', ok: true, at: at(600), result: {} }, extras: 'Kept copies.' } }).said), 'something changed since: the old "backed up" goes, what was kept stays said');
}

section('§14b GitHub refused the push: the cause and the button that is there');
{
  const { describeSyncError } = await import('../src/brain/sync.js');
  const said = (t, o) => describeSyncError(new Error(t), o);
  const HOOK = 'remote: not found: rule 403 rejected\n ! [remote rejected] main -> main (pre-receive hook declined)\nerror: failed to push some refs';
  const d = said(HOOK);
  ok(d.code === 'sync-push-refused' && /GitHub refused to take this backup/.test(d.error) && !/changes you don.t have/.test(d.error) && /pre-receive hook declined/.test(d.detail), '★ a push GitHub itself refuses is not "GitHub has changes you don’t have"', d);
  const why = { 'remote: error: GH006: Protected branch update failed': /rule of this repository/, 'remote: error: GH013: Repository rule violations found': /rule of this repository/, 'remote: error: GH001: Large files detected': /larger than GitHub takes/, 'remote: - GITHUB PUSH PROTECTION': /key or password/ };
  for (const [t, re] of Object.entries(why)) ok(re.test(said(t + '\n ! [remote rejected] main -> main (declined)').error), 'its cause: ' + t.slice(0, 44), said(t + '\n ! [remote rejected] main -> main (declined)').error);
  const behind = said(' ! [rejected] main -> main (non-fast-forward)');
  ok(behind.code === 'sync-remote-ahead', 'CONTROL: a computer that is behind is still told so', behind);
  const at = (x) => render({ ...NEEDY(), live: { outcome: { kind: 'push', ok: false, error: x.error, detail: x.detail, code: x.code, at: new Date(NOW).toISOString() } } });
  for (const x of [d, behind]) {
    const r = at(x); const buttons = [...r.html.matchAll(/<button[^>]*id="btn-sync[^>]*>([\s\S]*?)<\/button>/g)].map((m) => text(m[1]).trim());
    const named = /[Pp]ress (Try again|Back up now)/.exec(x.error)[1];
    ok(buttons.length === 1 && buttons[0] === named, '★ the sentence names the button on the page: ' + named, { buttons, line: r.line });
  }
  ok(!/Try again/.test(said(HOOK, { context: 'connect' }).error), 'in Setup’s connect step, where there is no such button, it says "connect again"');
}

section('§15 the phone’s copy (v4.22.0)');
{
  const box = (p, job) => phoneBox(p, job, NOW);
  const day = new Date(NOW - 86400000).toISOString();
  ok(box(null, null) === null, 'not set up: no box');
  ok(box({ asOf: day, state: 'same' }).state === 'same as GitHub' && box({ asOf: day, state: 'older' }).state === 'older than GitHub', 'same, older: as the server proves it');
  const s = box({ asOf: day, state: 'sent-from-here' });
  ok(s.state === 'last sent from here' && !s.mark && s.tone === 'dim', 'not provable: only what is known here', JSON.stringify(s));
  const j = (steps, state = 'doing', more = {}) => ({ kind: 'phone', state, steps, ...more });
  ok(box({ asOf: null, state: 'none' }, j([{ id: 'phone', state: 'doing', n: 2, of: 8 }])).state === '3 of 8 domains', 'being made: "3 of 8 domains"');
  ok(box({ asOf: day, state: 'older' }, j([{ id: 'phone', state: 'doing', n: 8, of: 8 }])).state === '8 of 8 domains', 'never 9 of 8');
  const bad = SAFE(); bad.overview.phone = { asOf: day, state: 'older', domains: 8, line: null };
  const x = render({ ...bad, live: { phoneJob: j([{ id: 'phone-send', state: 'failed' }], 'failed', { line: 'GitHub could not be reached for the last step.' }) } });
  ok(x.p.lines[0].state === 'done' && x.p.lines[1].state === 'failed' && /GitHub could not be reached for the last step\./.test(x.p.lines[1].more) && x.p.main.state === 'lit' && x.p.outs[1].tone === 'bad' && x.place === 'none' && (x.html.match(/id="btn-sync-now"/g) || []).length === 1, 'only the copy failed: ✓ first, ✕ at the phone’s own line, one button');
  const st = SAFE(); st.overview.phone = { asOf: day, state: 'older', domains: 8, line: 'GitHub refused it.' };
  ok(render(st).p.lines.length === 2 && /GitHub refused it\./.test(render(st).p.lines[1].more), 'after a restart the failure is still said (/overview)');
  ok(/^yesterday \d/.test(whenWords(day, NOW)) && whenWords(new Date(NOW - 5000).toISOString(), NOW) === 'just now', 'when, exactly');
}

section('§10 another computer’s name is escaped');
{
  const evil = SAFE();
  const bad = '<img src=x onerror=alert(1)>';
  evil.overview.others[0].name = bad;
  evil.overview.remote.incomingFrom = ['install:a1b2c3']; evil.overview.remote.incoming = 2;
  evil.overview.thisComputer.pending = 1; evil.overview.thisComputer.pendingDomains = [{ domain: 'reading', count: 1 }];
  const r = render(evil);
  ok(!/<img src=x/.test(r.html) && /&lt;img src=x onerror=alert\(1\)&gt;/.test(r.html), 'the picture, the rows and the needs escape it');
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
  {
    const s = render(SAFE());
    const rows = SM.backupRows(s.f, NOW, { auto: m });
    const html = SP.backupRowsHtml(rows);
    ok(text(html).includes('Automatic backup paused — ' + WHY) && /d\/wiki\/l3\.md/.test(text(html)), '★ the Automatic backup row says the refusal’s own sentence, with the file', text(html).slice(0, 300));
    ok(/kit-row-wrap-meta/.test(html), '★ …and its meta line wraps in full (never ellipsised)');
  }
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

section('§16 cloud saves after a stopped backup');
{
  const at = new Date(NOW).toISOString();
  const run = (cloud) => doneLine({ kind: 'sync', ok: true, at, result: { pullResult: { filesChanged: 0, cloud }, pushResult: { pushed: false, filesChanged: 0 } } }, { now: NOW });
  for (const stopped of ['failed', 'handoff-unreadable']) {
    const d = run({ took: 3, unmade: 3, made: [], left: [], waits: [], more: false, held: null, stopped });
    ok(d.state === 'ask' && d.words === 'Backed up, but more saves are waiting' && /3 saves from Claude & ChatGPT wait\./.test(d.more) && !/came home|Whether more wait/.test(d.more),
      'fetched 3, made 0 (' + stopped + '): says they wait, never "came home" or "Whether more wait"', JSON.stringify(d));
  }
  const one = run({ took: 1, unmade: 1, made: [], left: [], waits: [], more: false, held: null, stopped: 'failed' });
  ok(one.state === 'ask' && /1 save from Claude & ChatGPT waits\./.test(one.more), 'singular: "1 save from Claude & ChatGPT waits."', JSON.stringify(one));
  const some = run({ took: 3, unmade: 0, made: [{ n: 1 }], left: [], waits: [], more: false, held: null, stopped: 'no-answer' });
  ok(some.state === 'done' && some.words === 'Your knowledge is backed up' && /3 saves from Claude & ChatGPT came home\./.test(some.more) && /Whether more wait there could not be read just now\./.test(some.more),
    'some were made and the server could not be asked: keeps its words', JSON.stringify(some));
}

console.log('\n' + '─'.repeat(60));
if (failures.length) { console.log('FAIL — ' + passed + ' passed, ' + failures.length + ' failed'); for (const x of failures) console.log('  ✗ ' + x); process.exit(1); }
console.log('PASS — ' + passed + ' assertions');
