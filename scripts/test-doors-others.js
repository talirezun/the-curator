#!/usr/bin/env node
/**
 * test-doors-others.js — OFFLINE. v4.17.0, package P2 (owner A8, "pages
 * show, Setup does"; contract §5 P1/P2): YOUR BRAIN, TEAM'S BRAIN, BACKUP AND
 * SETTINGS SHOW, AND SETUP DOES.
 *
 *   §1 Settings keeps preferences only: four tabs, no Agents tab, no Show
 *      Setup, no Pro switch and no theme control of its own (the rail holds
 *      each, once), no connect or install control anywhere; a door that still
 *      asks for the retired Agents tab lands on General and opens Setup ›
 *      Connect; the agents' default domain for writes stays (a preference);
 *      ONE name for the folder ("Knowledge folder", never "Vault folder").
 *      Rendered from the REAL views/settings.js (settings-screens.mjs, a child
 *      process), both modes.
 *   §2 Your brain: the sidebar foot's one control is a door into Setup ›
 *      Connect at the chat-app flow; New project (the Projects detail and the
 *      "···" menu) is a door into Setup's New project flow with the domain
 *      chosen — the page draws no project create form of its own; the kinds
 *      of page have ONE word each.
 *   §3 Backup: not connected, the page draws ONE door into Setup › Backup ›
 *      Connect, and no connect form until the person asks for the combine
 *      choice.
 *   §4 Every door on these pages carries a target Setup's own normaliser
 *      (views/setup/target.js setupTarget) accepts, at a flow it knows; one
 *      door per target per screen.
 *   §5 The checker, proven: a door with an invalid target, two doors to one
 *      place, and a connect control left on a page are each caught.
 */
import './test-helpers/format-globals.js';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { setupTarget, FLOW_IDS } = await import('../src/public/next/views/setup/target.js');
const SM = await import('../src/public/next/views/settings/model.js');
const DP = await import('../src/public/next/views/domain/page.js');
const DM = await import('../src/public/next/views/domain/model.js');
const FOOT = await import('../src/public/next/views/domain/sidebar-foot.js');
const BP = await import('../src/public/next/views/sync/page.js');

let pass = 0;
let fail = 0;
function ok(cond, name, detail) {
  if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (detail !== undefined ? '\n      ' + String(detail).slice(0, 1200) : '')); }
}
const section = (t) => console.log('\n' + t);
const words = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();
const unq = (s) => String(s).replace(/&quot;/g, '"').replace(/&amp;/g, '&');

/** Every Setup door on a screen: [{raw, target, t}] (t = setupTarget's answer). */
export function doorsOf(html) {
  const out = [];
  for (const m of String(html).matchAll(/data-setup-door="([^"]*)"/g)) {
    let target = null;
    try { target = JSON.parse(unq(m[1])); } catch { target = null; }
    out.push({ raw: unq(m[1]), target, t: setupTarget(target) });
  }
  return out;
}
/** The faults of a screen's doors: an invalid target, an unknown flow, or two doors to one place. */
export function doorFaults(html) {
  const faults = [];
  const seen = new Map();
  for (const d of doorsOf(html)) {
    if (!d.target || !d.t.valid) faults.push('invalid target ' + d.raw);
    else if (d.target.flow && !FLOW_IDS.includes(d.target.flow)) faults.push('unknown flow ' + d.raw);
    const key = JSON.stringify({ s: d.t.section, i: d.t.item, f: d.t.flow, a: d.t.args });
    if (seen.has(key)) faults.push('two doors to one place ' + d.raw);
    seen.set(key, true);
  }
  return faults;
}
/** A control on a page that connects or installs (the A8 list), by its words. */
const SETUP_CONTROL_WORDS = /\b(Connect an agent(?: harness)?|Install for me|Restore original|Show Setup|Connect a chat app)\b/;
function setupControlsOf(html) {
  const bad = [];
  for (const m of String(html).matchAll(/<(button|a)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const label = words(m[3]);
    if (SETUP_CONTROL_WORDS.test(label) && !/data-setup-door=/.test(m[2])) bad.push(label);
  }
  return bad;
}

// ═══════════════════════════════════════════════════════════════════════════
section('§1 Settings keeps preferences only (the REAL views/settings.js, both modes)');
// ═══════════════════════════════════════════════════════════════════════════
const shots = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, 'scripts/test-helpers/settings-screens.mjs')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
ok(shots.length >= 8, 'control: every Settings tab rendered in both modes (' + shots.length + ' screens)');
ok(SM.SETTINGS_TAB_IDS.join(',') === 'general,providers,storage,trash', 'four tabs — no Agents tab', SM.SETTINGS_TAB_IDS.join(','));
for (const sh of shots) {
  const h = sh.html;
  ok((h.match(/role="tab"/g) || []).length === 4, sh.name + ': four tabs on screen');
  ok(!/Show Setup|stg-guide-btn|btn-show-setup-guide/.test(h), sh.name + ': no Show Setup (the rail\'s Setup entry is one press away)');
  ok(!/settings-pro-switch|data-theme-choice/.test(h), sh.name + ': no Pro switch and no theme control of its own (the rail holds each, once)');
  ok(setupControlsOf(h).length === 0 && !/data-mcpi-act/.test(h), sh.name + ': no connect or install control (Setup › Connect your AI agent does that)', setupControlsOf(h).join(', '));
  // (The words inside the ⓘ explainer, shared/explainers.js settings.vault-folder, are D1's — reported.)
  ok(!/<h[1-6][^>]*>(?:<[^>]+>)*\s*Vault folder/.test(h) && !/settings-field-label">Vault folder/.test(h), sh.name + ': one name for the folder — no heading or label "Vault folder"');
}
{
  const gen = shots.filter((s) => / · general · /.test(s.name));
  ok(gen.length === 2 && gen.every((s) => /select-default-domain/.test(s.html) && /Default domain for agents/.test(words(s.html))),
    'the agents\' default domain for writes stays, on General, in both modes (a preference)');
  const st = shots.find((s) => s.name === 'Settings · storage · Simple');
  ok(st && /Knowledge folder/.test(words(st.html)), 'the folder block is headed "Knowledge folder" (the tab\'s name)');
  for (const door of ['mcp', 'agents']) {
    const r = SM.landingTab(door, 'trash');
    ok(r.tab === 'general' && r.setup === 'connect' && setupTarget({ section: r.setup }).valid,
      'a door asking for the retired "' + door + '" lands on General and opens Setup › Connect (a valid target)', JSON.stringify(r));
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 Your brain: the doors, and no create form of its own');
// ═══════════════════════════════════════════════════════════════════════════
{
  const foot = FOOT.yourBrainSidebarFootHtml({});
  const fd = doorsOf(foot);
  ok(fd.length === 1 && fd[0].t.valid && fd[0].t.section === 'connect' && fd[0].t.flow === 'chat-app' && /Connect a chat app/.test(words(foot)),
    'the sidebar foot: ONE door, "Connect a chat app", into Setup › Connect at the chat-app flow', foot);
  ok(/id="dm-chat-app-door"/.test(foot) && /data-kit-btn="secondary"/.test(foot), '…a kit secondary with the id focus returns to');
  const live = FOOT.sidebarFootRowHtml('None yet on this computer');
  ok(/None yet on this computer/.test(words(live)) && !/this Mac/.test(words(live)), 'the foot SHOWS the state, in A26\'s words ("this computer")');

  const proj = DP.projectsPanel({ slug: 'early-computing', state: 'ready', rows: [], canWrite: true, notes: [], active: true, backTo: 'Pages' });
  const pd = doorsOf(proj);
  ok(pd.length === 1 && pd[0].t.valid && pd[0].t.flow === 'new-project' && pd[0].t.args.domain === 'early-computing' && /id="dm-proj-new-btn"/.test(proj),
    'the Projects detail: New project is ONE door into Setup\'s New project flow, this domain chosen', proj);
  ok(!/id="dm-proj-name"|data-dm-lc/.test(proj), '…and the page draws no project create form of its own');
  ok(doorsOf(DP.projectsPanel({ slug: 'early-computing', state: 'ready', rows: [], canWrite: false, notes: [], active: true })).length === 0,
    'a domain that cannot be written offers no New project door');
  const t = DP.newProjectTarget('early-computing');
  ok(setupTarget(t).valid && setupTarget(t).flow === 'new-project' && setupTarget(t).args.domain === 'early-computing',
    'the "···" menu\'s New project… opens the same target (newProjectTarget), valid for Setup');
  ok(setupTarget(DP.newProjectTarget('../etc')).valid && !('domain' in setupTarget(DP.newProjectTarget('../etc')).args),
    'a malformed slug is dropped, never passed to Setup');
  ok(DP.domainMenuOptions({}).some((o) => o.value === 'project-new') && !DP.domainMenuOptions({ mirror: true }).some((o) => o.value === 'project-new'),
    'New project… stays in the "···" menu (a door), and a read-only copy never offers it');
  const kinds = ['entities', 'concepts', 'summaries'].map((f) => DM.pageRowModel({ path: f + '/x.md', folder: f, title: 'X' }).kind);
  ok(kinds.join(' · ') === 'Entity · Concept · Summary', 'one word per kind of page — the glossary\'s, the filters\' (never Person or thing · Idea · Source)', kinds.join(' · '));
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 Backup: one door into Setup, no connect form on the page');
// ═══════════════════════════════════════════════════════════════════════════
{
  const nc = BP.notConnectedHtml();
  const d = doorsOf(nc);
  ok(d.length === 1 && d[0].t.valid && d[0].t.section === 'backup' && d[0].t.flow === 'backup-connect' && new RegExp('id="' + BP.CONNECT_DOOR_ID + '"').test(nc),
    'not connected: ONE door, "' + BP.CONNECT_DOOR_LABEL + '", into Setup › Backup › Connect', nc);
  ok(!/<input\b|<form\b|data-syn-act="connect"|id="sync-repo/.test(nc), '…and no repository field or connect form on the page');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§4 every door here is valid for Setup, one per place per screen');
// ═══════════════════════════════════════════════════════════════════════════
{
  const screens = {
    'Your brain foot': FOOT.yourBrainSidebarFootHtml({}),
    'Projects detail': DP.projectsPanel({ slug: 'early-computing', state: 'ready', rows: [], canWrite: true, notes: [], active: true }),
    'Backup not connected': BP.notConnectedHtml(),
  };
  for (const sh of shots) screens[sh.name] = sh.html;
  let doors = 0;
  for (const [name, html] of Object.entries(screens)) {
    doors += doorsOf(html).length;
    const f = doorFaults(html);
    ok(f.length === 0, name + ': every door valid, one per place', f.join(' | '));
  }
  ok(doors >= 3, 'control: the screens really carry doors (' + doors + ')');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 the checker, proven on planted screens');
// ═══════════════════════════════════════════════════════════════════════════
{
  const good = BP.notConnectedHtml();
  // (a) a door with an invalid target (a flow Setup does not know, a project item without its slugs).
  const bad1 = good + '<button type="button" class="btn" data-setup-door="' + JSON.stringify({ section: 'backup', flow: 'backup-wizard' }).replace(/"/g, '&quot;') + '">x</button>';
  ok(doorFaults(bad1).some((x) => /invalid target/.test(x)), 'a door at a flow Setup does not know is caught');
  const bad1b = '<button data-setup-door="' + JSON.stringify({ section: 'agents-brain', flow: 'folder', args: { domain: 'a' } }).replace(/"/g, '&quot;') + '">x</button>';
  ok(doorFaults(bad1b).some((x) => /invalid target/.test(x)), 'a door missing a required arg (the folder flow without its project) is caught');
  // (b) two doors for one need on one screen.
  const bad2 = good + good;
  ok(doorFaults(bad2).some((x) => /two doors to one place/.test(x)), 'two doors to one place on one screen are caught');
  // (c) the old Connect button left on a page.
  ok(setupControlsOf('<button type="button" class="btn btn-secondary">Connect an agent harness</button>').length === 1
    && setupControlsOf('<button type="button" class="btn" data-mcpi-act="to-chat-app">Connect a chat app</button>').length === 1,
  'an old connect control left on a page (not a door) is caught');
  ok(setupControlsOf(FOOT.yourBrainSidebarFootHtml({})).length === 0, 'CONTROL: the same words on a DOOR are not a fault');
  ok(doorFaults(good).length === 0, 'CONTROL: the real page passes');
}

console.log(`\n${fail ? '✗' : '✓'} test-doors-others: ${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
