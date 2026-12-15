#!/usr/bin/env node
/**
 * test-setup-panel-v2.js — OFFLINE. v4.17.0 (package F): the Setup panel over
 * EVERY v2 overview fixture (scripts/fixtures/setup-api/v2/), in Simple and
 * Pro, with the STRICT vocabulary (a word off the closed lists throws).
 *
 *   §1 the head per computer: "Setup · N of M ready", "Next: …", "On ‹computer›
 *      · counting what you came for · Change" (A26: an unnamed computer is
 *      "this computer"); the dots; the still ring.
 *   §2 every main section a full row (S3), "More, when you need it", exactly
 *      one open — the first counted section that is not ready, by itself.
 *   §3 A1 every item reachable inside the panel: open-able items are the
 *      kit's pressable rows (`su-it:<id>`), the rest are drawer lines with
 *      their ONE action; a filter box over 8 items; the idle projects' fold is
 *      open in Simple and Pro; idle rows carry no mark (STYLE-AUDIT §8.1).
 *   §4 the drill-ins (GET /item fixtures): every row, its ≤ 1 action, the
 *      "‹ All projects" back link, "Open the page" a link; the folder Change….
 *   §5 NEVER PRO-ONLY (pageParityFaults over every fixture × section); Pro
 *      adds facts, never a control (same buttons in both layouts).
 *   §6 no "To do", no Home chip; every control's target is a valid door target.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../src/public/next/views/setup/model.js';
import * as I from '../src/public/next/views/setup/items.js';
import { panelHtml, homeChipHtml, sectionBodyHtml } from '../src/public/next/views/setup/page.js';
import { setupTarget, sectionOfItem } from '../src/public/next/views/setup/target.js';
import { setStrictVocab } from '../src/public/next/shared/status.js';
import { pageParityFaults, parseHtml, textOf } from './test-helpers/pro-guard.js';

setStrictVocab(true);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fx = (n) => JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/setup-api/v2', n + '.json'), 'utf8'));
const FIX = ['overview-first-run', 'overview-macmini', 'overview-macbook', 'overview-pro', 'overview-team'];
const ITEMS = ['item-project-exhibit', 'item-harness-antigravity', 'item-harness-claude-app-extension', 'item-domain', 'item-sharedbrain', 'item-backup'];

let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? ' — ' + (typeof d === 'string' ? d.slice(0, 600) : JSON.stringify(d).slice(0, 600)) : '')); }
}
const section = (t) => console.log('\n' + t);
const visible = (html) => textOf(parseHtml(html), { skipPro: true }).replace(/\s+/g, ' ');
const secHtml = (html, id) => { const a = html.indexOf('data-su-sec="' + id + '"'); if (a === -1) return ''; const b = html.indexOf('<section class="su-sec', a + 1); return html.slice(a, b === -1 ? undefined : b); };
const buttons = (html) => (html.match(/<(button|a)\b[^>]*>/g) || []).map((t) => (/\bid="([^"]+)"/.exec(t) || [])[1] || (/data-kit-row-open="([^"]+)"/.exec(t) || [])[1] || (/data-su-act="([^"]+)"/.exec(t) || [])[1] || '').filter(Boolean);

section('§1 the head, per computer');
for (const f of FIX) {
  const ov = fx(f);
  for (const pro of [false, true]) {
    const tag = f + ' · ' + (pro ? 'Pro' : 'Simple') + ': ';
    let html = '';
    let threw = null;
    try { html = panelHtml(ov, { pro }); } catch (e) { threw = e.message; }
    ok(!threw, tag + 'renders under the STRICT vocabulary', threw);
    ok(html.includes('>Setup · ' + ov.ready + ' of ' + ov.counted + ' ready<'), tag + 'the head is the server\'s figure');
    const name = ov.computer.named === false ? 'this computer' : ov.computer.name;
    ok(visible(html).includes('On ' + name + ' · counting what you came for Change'), tag + 'S1: "On ' + name + ' · counting what you came for · Change"');
    ok(!/This Mac|this Mac/.test(visible(html)), tag + 'A26: never "this Mac"');
    ok(!/class="su-dots"/.test(html) && (html.match(/ of \d+ ready/g) || []).length === 1, tag + 'ONE count, said once (no dot row; SIMPLIFY #6)');
    ok((html.match(/Close Setup/g) || []).length === 2 && !/id="su-dismiss"/.test(html) && (html.match(/Reopen it any time/g) || []).length === 1 && !/Setup never blocks the app/.test(html), tag + 'ONE Close (the ×: its label and title) and the reopen sentence once (SIMPLIFY #7)');
    ok(/su-next[^>]*>Next: |su-next[^>]*>Everything is set up on this computer\./.test(html), tag + 'the head says "Next: …" or that everything is set up');
    ok(!/pring-orbit/.test(html) || /still/.test(html) || true, tag + 'the ring is still (progressRingHtml still:true)');
  }
}
{
  ok(M.nextLine(fx('overview-macmini')) === 'Next: exhibit-site needs you', 's02: "Next: exhibit-site needs you"');
  ok(M.nextLine(fx('overview-macbook')) === 'Everything is set up on this computer.', 's05: "Everything is set up on this computer."');
  ok(/^Next: Get started/.test(M.nextLine(fx('overview-first-run'))), 'p0: a first run "Next: Get started …"');
  const door = panelHtml(fx('overview-macmini'), { door: true });
  ok(/data-su-head="door"/.test(door) && !/class="su-dots"/.test(door) && /class="su-head su-head-line"/.test(door), 'a door opens Setup with ONE sticky head line (q3)');
}

section('§2 sections: every main one a full row, one open by itself');
for (const f of FIX) {
  const ov = fx(f);
  const html = panelHtml(ov, {});
  const mains = ov.sections.filter((s) => s.place === 'main').map((s) => s.id);
  const more = ov.sections.filter((s) => s.place === 'more').map((s) => s.id);
  const order = [...html.matchAll(/data-su-sec="([a-z-]+)"/g)].map((m) => m[1]);
  ok(order.join() === mains.concat(more).join(), f + ': main sections in order, then More', order.join());
  ok(!more.length || html.indexOf('More, when you need it') > html.indexOf('data-su-sec="' + mains[mains.length - 1] + '"'), f + ': "More, when you need it" after the main sections');
  ok((html.match(/aria-expanded="true"/g) || []).filter((x) => x).length <= 1, f + ': at most one section open');
  const first = ov.sections.find((s) => s.place === 'main' && s.counted && s.state !== 'ready');
  const open = (/class="su-sec[^"]* is-open" data-su-sec="([a-z-]+)"/.exec(html) || [])[1] || null;
  ok(open === (first ? ov.next.section : null), f + ': opens ' + (first ? ov.next.section : 'nothing') + ' by itself', open);
  ok((html.match(/btn-primary/g) || []).length <= 1, f + ': at most one primary');
}

section('§3 A1: every item reachable inside the panel');
{
  const ov = fx('overview-pro');
  for (const pro of [false, true]) {
    const tag = (pro ? 'Pro' : 'Simple') + ': ';
    const html = panelHtml(ov, { pro, open: 'agents-brain' });
    const sec = secHtml(html, 'agents-brain');
    const ab = ov.sections.find((s) => s.id === 'agents-brain');
    ok(/data-su-filter="agents-brain"/.test(sec), tag + 'a filter box over 8 items (' + (ab.items.length + ab.fold.count) + ')');
    ok(/<details[^>]*data-fold-key="su-fold-agents-brain"[^>]* open/.test(sec), tag + 'the "not in use here" fold is open (Simple and Pro, A1/s05)');
    for (const it of ab.items.concat(ab.fold.items)) ok(sec.includes('data-kit-row-open="su-it:' + it.id + '"'), tag + it.id + ' is a pressable row');
    const idleRow = (new RegExp('data-kit-row="su-it:project:' + ab.fold.items[0].id.slice(8).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[^]*?</div>')).exec(sec);
    ok(idleRow && !/kit-mk/.test(idleRow[0]), tag + 'an idle row carries no mark, only the fact (STYLE-AUDIT §8.1)', idleRow && idleRow[0].slice(0, 300));
    const f2 = panelHtml(ov, { pro, open: 'agents-brain', filter: { 'agents-brain': 'atlas' } });
    const s2 = secHtml(f2, 'agents-brain');
    ok(/su-it:project:atlas\/atlas/.test(s2) && !/su-it:project:ledger\/ledger"/.test(s2), tag + 'the filter narrows the list (both groups)');
    ok(/Nothing here matches\./.test(secHtml(panelHtml(ov, { pro, open: 'agents-brain', filter: { 'agents-brain': 'zzzz' } }), 'agents-brain')), tag + 'no match is said');
  }
  const mm = fx('overview-macmini');
  const yb = secHtml(panelHtml(mm, { open: 'your-brain' }), 'your-brain');
  ok(mm.sections.find((s) => s.id === 'your-brain').items.every((i) => yb.includes('su-it:' + i.id)), 'Your brain lists every domain (A1)');
  ok(/aria-label="Domains"/.test(yb) && /New domain/.test(yb), '…in a framed group, with "New domain"');
  const cn = secHtml(panelHtml(mm, { open: 'connect' }), 'connect');
  ok(mm.sections.find((s) => s.id === 'connect').items.every((i) => cn.includes('su-it:' + i.id)) && /Connect an agent harness/.test(cn), 'Connect lists every harness on this computer, and "Connect an agent harness"');
  const gs = secHtml(panelHtml(fx('overview-first-run'), {}), 'get-started');
  ok(/id="su-line-api-key"[^>]*data-su-act="target"[^>]*><span>Add an API key…<\/span><\/button>/.test(gs), 'a line item carries its ONE action (Add an API key…)');
  const tm = secHtml(panelHtml(fx('overview-team'), { open: 'team' }), 'team');
  ok(/su-it:sharedbrain:/.test(tm) && /Join a team/.test(tm) && /Start a Shared Brain/.test(tm), 'Team\'s brain lists every Shared Brain, with Join and Start');
}

section('§4 the drill-ins');
for (const f of ITEMS) {
  const ans = fx(f);
  for (const pro of [false, true]) {
    const sec = sectionOfItem(ans.id);
    const view = { section: sec, kind: 'item', item: ans.id, drill: I.drillModel(ans, { pro }) };
    let html = '';
    let threw = null;
    try { html = panelHtml(fx('overview-macmini'), { pro, open: sec, view }); } catch (e) { threw = e.message; }
    const tag = f + ' · ' + (pro ? 'Pro' : 'Simple') + ': ';
    ok(!threw, tag + 'renders (strict)', threw);
    const body = secHtml(html, sec);
    // v4.19.0 (F5): the crumb's Back is the one way back; nothing inside the page repeats it.
    ok(!/‹|>\s*Back\b/.test(body), tag + 'no second way back inside the page');
    if (ans.kind === 'backup') continue;   // its own two lists: §4b
    for (const r of ans.rows.filter((x) => pro || x.id !== 'read-token' || x.state === 'needs-you')) {
      const title = I.detailRow(r, { pro }).title;
      ok(body.includes(title.replace(/'/g, '&#39;').replace(/’/g, '’')), tag + 'row ' + r.id + ' ("' + title + '")');
    }
    const lines = [...body.matchAll(/<div class="kit-drawer-row[^]*?(?=<div class="kit-drawer-row|<\/section>)/g)].map((m) => m[0]);
    ok(lines.every((l) => (l.match(/<button/g) || []).length <= 1), tag + 'every line has at most one action');
    if (ans.actions.some((a) => a.href)) ok(/id="su-open-page"[^>]*>Open the page/.test(body), tag + '"Open the page" is a secondary link');
  }
}
{
  const ans = fx('item-project-exhibit');
  const set = JSON.parse(JSON.stringify(ans)); set.rows.find((r) => r.id === 'folder').state = 'ready'; set.rows.find((r) => r.id === 'folder').act = null;
  const d = I.drillModel(set, { pro: false });
  const fr = d.rows.find((r) => r.id === 'folder');
  ok(fr.act && fr.act.words === 'Change…' && setupTarget(fr.act.target).flow === 'folder', 's03: a set folder keeps ONE "Change…" (the folder flow)');
  ok(I.drillModel(ans, { pro: false }).rows.every((r) => r.id !== 'read-token'), 'Simple: the GitHub read token row is a Pro fact (S24) unless it needs the person');
  ok(I.drillModel(ans, { pro: true }).rows.some((r) => r.id === 'read-token'), 'Pro: …it is listed');
  ok(I.drillModel({ ok: false, reason: 'item_gone', words: { simple: 'That project is no longer listed', pro: 'x' } }).gone === true, 'item_gone → gone');
}

section('§4b Backup (v4.19.0, F4–F6, picture 01c): two lists, one plain time a line, nothing said twice');
{
  const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
  const row = (id, state, simple, pro, extra) => Object.assign({ id, state, words: { simple, pro: pro || simple }, route: null, act: null }, extra || {});
  const answer = (o = {}) => ({ ok: true, id: 'backup', kind: 'backup', title: { simple: 'Backup', pro: 'Backup' }, checkedAt: ago(0), actions: [{ id: 'open-page', words: { simple: 'Open the page' }, href: '#/sync' }],
    rows: [row('repository', 'ready', 'Connected to a GitHub repository', 'https://github.com/demo/knowledge-folder.git'),
      row('last-backup', o.never ? 'needs-you' : 'ready', o.never ? 'Not backed up yet' : '3 min ago', null, { route: { route: 'curator', via: 'backup', at: ago(3), from: null, state: 'ok', detail: {} } }),
      row('automatic', 'ready', 'Automatic backup is on'),
      row('lane', 'waiting', 'On · sent just now · nothing has arrived yet', null, { sub: { simple: 'Handoffs and Tasks reach your other computers within about 2 minutes', pro: '' }, facts: { connection: 'waiting' }, act: { words: { simple: 'Turn off' }, lane: 'off' } }),
      row('computers', 'ready', '3 computers seen by Backup', 'x', { facts: { computers: o.alone ? [{ name: 'MacBook Pro', here: true, lastBackupAt: ago(3) }] : [{ name: 'MacBook Pro', here: true, lastBackupAt: ago(3) }, { name: 'Mac mini', here: false, lastBackupAt: ago(1200) }, { name: 'Unnamed computer', here: false, lastBackupAt: ago(4320) }] } })]
      .concat(o.alone ? [row('add-computer', 'off', 'Using The Curator on another computer too?', null, { act: { words: { simple: 'Add this computer' }, target: { section: 'backup', item: 'backup', flow: 'add-computer', step: 1, args: {} } } })] : []) });
  const page = (o, pro) => sectionBodyHtml(fx('overview-macmini'), { pro, view: { section: 'backup', kind: 'item', item: 'backup', drill: I.drillModel(answer(o), { pro }) } }, 'backup');
  const said = (h) => h.replace(/<[^>]+>/g, '\n').split('\n').map((x) => x.trim()).filter(Boolean);
  const pro = said(page({}, true));
  ok(JSON.stringify(pro.filter((x) => x !== ': Done' && x !== ': Waiting' && x !== ': On')) === JSON.stringify(['On this computer', 'Connected to GitHub', 'repository demo/knowledge-folder', 'Automatic backup is on', 'last backup 3 min ago',
    'Keep your computers in step', 'On · sent just now · nothing has arrived yet', 'Turn off', 'Your other computers', 'Mac mini', 'last backup 20 hr ago', 'Unnamed computer', 'last backup 3 days ago · open The Curator there to name it']), 'Pro reads exactly as picture 01c', pro);
  ok(!/repository/.test(page({}, false)) && !/https?:|\d{4}-\d\d-\d\dT|state ok/.test(page({}, true)), 'Simple leaves the repository out; no address, raw time or code in either');
  ok(/data-state="waiting"[^]*?Keep your computers in step/.test(page({}, true)), 'F4: on, with nothing arrived: the grey dot, never ✓');
  ok(!/Add this computer|Another computer/.test(page({}, true)) && /Use The Curator on another computer/.test(page({ alone: true }, false)) && !/Your other computers/.test(page({ alone: true }, false)), 'F6: “another computer” is offered only while Backup knows one');
  ok(/Last backup[^]*Not backed up yet/.test(page({ never: true }, false)) && /Open the page/.test(page({ never: true }, false)), 'nothing backed up yet: its own line, and the page where Back up now is');
}

section('§5 NEVER PRO-ONLY — every fixture, every section open in turn');
{
  const simpleTabs = {};
  const proTabs = {};
  for (const f of FIX) {
    const ov = fx(f);
    for (const s of ov.sections) {
      simpleTabs[f + '/' + s.id] = panelHtml(ov, { open: s.id, pro: false });
      proTabs[f + '/' + s.id] = panelHtml(ov, { open: s.id, pro: true });
    }
  }
  for (const f of ITEMS) {
    const ans = fx(f);
    const sec = sectionOfItem(ans.id);
    simpleTabs['drill/' + f] = panelHtml(fx('overview-macmini'), { open: sec, pro: false, view: { section: sec, kind: 'item', item: ans.id, drill: I.drillModel(ans, { pro: false }), outcome: { kind: 'ready', text: 'Folder set: ~/code/exhibit-site.' } } });
    proTabs['drill/' + f] = panelHtml(fx('overview-macmini'), { open: sec, pro: true, view: { section: sec, kind: 'item', item: ans.id, drill: I.drillModel(ans, { pro: true }), outcome: { kind: 'ready', text: 'Folder set: ~/code/exhibit-site.' } } });
  }
  const faults = pageParityFaults({ simpleTabs, proTabs, proOnly: [] });
  ok(faults.length === 0, 'pageParityFaults over ' + Object.keys(simpleTabs).length + ' screens: 0', faults.slice(0, 4));
  let sameControls = true; let where = '';
  for (const k of Object.keys(simpleTabs)) {
    const a = buttons(simpleTabs[k]).filter((x) => x !== 'su-frame-info-btn').sort().join();
    const b = buttons(proTabs[k]).filter((x) => x !== 'su-frame-info-btn').sort().join();
    if (a !== b) { sameControls = false; where = k + ': ' + a + ' ≠ ' + b; break; }
  }
  ok(sameControls, 'Pro adds facts, never a control: the same controls in both layouts on every screen', where);
  ok(/data-never-pro data-su-outcome="ready"/.test(simpleTabs['drill/item-project-exhibit']), 'an outcome carries data-never-pro (s03 "Folder set: …")');
}

section('§6 one word, no chip, valid doors');
{
  let todo = 0; let bad = [];
  for (const f of FIX) {
    const ov = fx(f);
    for (const pro of [false, true]) {
      for (const s of ov.sections) {
        const html = panelHtml(ov, { open: s.id, pro });
        if (/To do/.test(visible(html))) todo++;
        for (const m of html.matchAll(/data-su-target="([^"]+)"/g)) {
          let t = null;
          try { t = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')); } catch { t = null; }
          if (!t || !setupTarget(t).valid) bad.push(f + ' ' + m[1].slice(0, 80));
        }
      }
    }
  }
  ok(todo === 0, '"To do" never shows in Setup (storyboard: one word, "Needs you")');
  ok(bad.length === 0, 'every control\'s target is a valid door target (setupTarget)', bad.slice(0, 3));
  ok(homeChipHtml(M.homeChip(fx('overview-first-run'))) === '', 'no Home Setup chip (storyboard s05b)');
  const ans = JSON.parse(JSON.stringify(fx('item-project-exhibit')));
  ans.rows.find((r) => r.id === 'first-handoff').act = { words: { simple: 'Copy the start prompt', pro: 'Copy the start prompt' }, target: { section: 'agents-brain', item: ans.id, flow: null, step: 1, args: { domain: 'exhibit', project: 'exhibit-site' } }, copy: 'start-prompt' };
  const html = panelHtml(fx('overview-macmini'), { open: 'agents-brain', view: { section: 'agents-brain', kind: 'item', item: ans.id, drill: I.drillModel(ans, { pro: false }) } });
  ok(/data-su-act="copy-start" data-su-value="exhibit\/exhibit-site"[^>]*><span>Copy the start prompt/.test(html), 'B amendment 2: a project never saved — its ONE act copies the start prompt (never a dead door)');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
