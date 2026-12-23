#!/usr/bin/env node
/**
 * test-setup-target.js — OFFLINE. v4.17.0 (package F, contract §3.8): the
 * door's pure normaliser `setupTarget(raw)` (views/setup/target.js).
 *
 * Every flow id of the allow-list with its args; an unknown flow → the
 * section (fallback 'section'); a required arg missing or malformed → the
 * section; a path, a URL or markup in an arg is dropped; the step is 1..3;
 * an item id outside the grammar is dropped; the section is derived from the
 * item or the flow; `from` is an element id or nothing; `itemGone` against an
 * overview; never throws on any input. Every overview fixture's own targets
 * validate (the server's targets are the door's targets).
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setupTarget, FLOW_IDS, FLOW_ARGS, SECTION_IDS, sectionOfItem, itemGone, PAGE_FLOWS } from '../src/public/next/views/setup/target.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function ok(c, m, d) {
  if (c) { passed++; console.log('  ✓ ' + m); } else { failed++; console.log('  ✗ ' + m + (d !== undefined ? ' — ' + (typeof d === 'string' ? d : JSON.stringify(d)) : '')); }
}
const section = (t) => console.log('\n' + t);

section('§1 the allow-list (contract §3.8)');
{
  const want = ['connect', 'harness', 'custom', 'extension', 'skills', 'folder', 'instructions', 'add-computer', 'another-computer', 'backup-connect', 'first-source', 'chat-app',
    'api-key', 'knowledge-folder', 'new-domain', 'new-project', 'sb-join', 'sb-start', 'sb-invite', 'sb-rotate', 'sb-leave', 'backup-disconnect',
    'github-token',  // v4.20.0 (F66): one GitHub token {row, repo?}; backup-token, sb-token and read-token lead there (below)
    'undo',  // v4.17.0 review M4: the harness item's "Undo the last change…"
    'orchestrate',   // v4.18.0 (CONTRACT-v4180 §7): Orchestrate this project {domain, project}
    'remove',        // v4.18.0 (P8b): Remove from this computer {harness} — opened only by the agent's own Setup item
    'lane',          // v4.18.0: the fast lane turned on again (the consent card) — opened only by Backup's "Keep your computers in step · Off"
    'team', 'team-join', 'team-leave',
    'prepare',       // v4.24.0: a project's folder and the files its agents need, in one flow {domain, project}
    'phone'];   // v4.21.0 (WP5): Phone & web, the agents' row `phone`
  // (above) v4.19.0 (CONTRACT-v4190 §14): Work with other people {domain, project}; Join a Team project {connection?, key?}
  ok(want.every((f) => FLOW_IDS.includes(f)) && FLOW_IDS.length === want.length, 'exactly the contract\'s flow ids', FLOW_IDS.join());
  const sample = { harness: 'codex', domain: 'exhibit', project: 'exhibit-site', id: 'harbor-team', role: 'build', name: 'Cursor', runId: '20261213T101500Z-a1b2c3', connection: '5b1f8c1e-1111-4222-8333-944455556666', key: 'u100-7f3c9a21', row: 'code:acme-demo', repo: 'acme-demo/docs-site' };
  for (const f of FLOW_IDS) {
    const args = {};
    for (const k of Object.keys(FLOW_ARGS[f].args)) args[k] = sample[k];
    const t = setupTarget({ flow: f, args });
    ok(t.valid && t.flow === f && SECTION_IDS.includes(t.section) && t.step === 1, f + ': valid, in section ' + t.section, t);
    if (FLOW_ARGS[f].req.length) {
      const t2 = setupTarget({ flow: f, args: {} });
      ok(!t2.valid && t2.flow === null && t2.fallback === 'section' && t2.section === t.section, f + ': a required arg missing → the section, never a guessed target', t2);
    }
  }
  ok(PAGE_FLOWS.every((f) => FLOW_IDS.includes(f)), 'every page-door flow is on the list');
}

section('§2 unknown and malformed');
{
  // v4.19.0: the doors of Team's brain and of the question before deleting.
  const K = { key: 'u100-7f3c9a21', connection: '5b1f8c1e-1111-4222-8333-944455556666' };
  const found = setupTarget({ section: 'team', flow: 'team', args: K });
  ok(found.valid && found.flow === 'team-join' && found.section === 'team' && found.args.key === K.key && found.args.connection === K.connection, 'team {key, connection}: join that project', found);
  ok(setupTarget({ flow: 'team', args: { domain: 'code', project: 'x' } }).flow === 'team', 'team {domain, project}: that project’s own page');
  for (const bad of [{ ...K, key: '../x' }, { ...K, connection: '<b>' }, { key: K.key, connection: '' }]) { const t = setupTarget({ flow: 'team', args: bad }); ok(!t.valid && t.flow === null && t.fallback === 'section', 'malformed (' + JSON.stringify(bad).slice(0, 40) + '…): the section, never a guess', t); }
  ok(!setupTarget({ flow: 'team-join', args: { key: K.key } }).valid && setupTarget({ flow: 'team-join' }).valid, 'half a pair is refused; no args is the invite code');
  ok(setupTarget({ flow: 'team-leave', args: { domain: 'code', project: 'x' } }).section === 'agents-brain' && !setupTarget({ flow: 'team-leave', args: { domain: '../etc', project: 'x' } }).valid, 'team-leave: checked like every other target');
  const u = setupTarget({ section: 'connect', flow: 'install-everything' });
  ok(!u.valid && u.fallback === 'section' && u.section === 'connect' && u.flow === null, 'an unknown flow → its section (fallback "section")', u);
  ok(setupTarget({ flow: 'install-everything' }).section === null, 'an unknown flow with no section → nothing to open');
  const p = setupTarget({ flow: 'folder', args: { domain: '../etc', project: 'x' } });
  ok(!p.valid && p.fallback === 'section', 'a path in a slug → refused to the section', p);
  const q = setupTarget({ flow: 'folder', args: { domain: 'exhibit', project: 'exhibit-site', path: '/Users/x', extra: 1 } });
  ok(q.valid && !('path' in q.args) && !('extra' in q.args), 'args not of the flow are dropped (never a path)', q.args);
  ok(setupTarget({ flow: 'custom', args: { name: '<img src=x>' } }).args.name === undefined, 'markup in a name is dropped');
  ok(setupTarget({ flow: 'harness', args: { harness: 'custom:my agent' } }).valid, 'a custom harness id is of the grammar');
  ok(setupTarget({ section: 'connect', flow: 'connect', step: 3 }).step === 3 && setupTarget({ section: 'connect', flow: 'connect', step: 9 }).step === 1 && setupTarget({ section: 'connect', flow: 'connect', step: '2' }).step === 2, 'the step is 1..3, else 1');
  ok(setupTarget({ item: 'project:exhibit/exhibit-site' }).section === 'agents-brain' && setupTarget({ item: 'harness:codex' }).section === 'connect' && setupTarget({ item: 'domain:exhibit' }).section === 'your-brain'
    && setupTarget({ item: 'sharedbrain:harbor' }).section === 'team' && setupTarget({ item: 'backup' }).section === 'backup', 'the section is the item\'s');
  ok(setupTarget({ item: 'project:../x' }).item === null && setupTarget({ item: 'nope:1' }).item === null, 'an item id outside the grammar is dropped');
  ok(setupTarget({ section: 'agents-brain', from: 'prj-fix-1' }).from === 'prj-fix-1' && setupTarget({ section: 'agents-brain', from: 'a b"><x' }).from === null, '`from` is an element id or nothing');
  let threw = 0;
  for (const raw of [null, undefined, 1, 'x', [], { args: 5 }, { flow: 5 }, { section: {} }, { item: 3 }, { flow: 'folder', args: [] }]) { try { setupTarget(raw); } catch { threw++; } }
  ok(threw === 0, 'never throws on any input');
  ok(sectionOfItem('project:a/b') === 'agents-brain' && sectionOfItem('project:a') === null, 'a project id needs both parts');
}

section('§3 gone (against the overview)');
{
  const ov = JSON.parse(readFileSync(path.join(ROOT, 'scripts/fixtures/setup-api/v2/overview-macmini.json'), 'utf8'));
  ok(itemGone(setupTarget({ item: 'project:exhibit/exhibit-site' }), ov) === false, 'a listed project is not gone');
  ok(itemGone(setupTarget({ item: 'project:atlas/atlas' }), ov) === false, 'a project in the idle fold is not gone');
  ok(itemGone(setupTarget({ item: 'project:old/removed' }), ov) === 'check', 'an unlisted project → "check" (GET /item decides; a 9th in-use project is not in the overview)');
  ok(itemGone(setupTarget({ item: 'domain:removed' }), ov) === true, 'an unlisted domain → gone');
  ok(itemGone(setupTarget({ item: 'harness:opencode' }), ov) === false && itemGone(setupTarget({ item: 'backup' }), ov) === false, 'a harness (connect it) and a fixed id are never gone');
}

section('§4 every target the server serves is a valid door target');
{
  const dir = path.join(ROOT, 'scripts/fixtures/setup-api/v2');
  let n = 0; const bad = [];
  for (const f of readdirSync(dir).filter((x) => /^(overview|item)-/.test(x))) {
    const walk = (o) => {
      if (!o || typeof o !== 'object') return;
      if (o.target && typeof o.target === 'object' && 'section' in o.target) { n++; const t = setupTarget(o.target); if (!t.valid) bad.push(f + ' ' + JSON.stringify(o.target)); }
      for (const k of Object.keys(o)) walk(o[k]);
    };
    walk(JSON.parse(readFileSync(path.join(dir, f), 'utf8')));
  }
  ok(n > 20 && bad.length === 0, n + ' targets in the fixtures, every one valid', bad.slice(0, 3));
}

console.log('\n--- v4.19.0: the doors of Home, Team\'s brain, the project pages and the domain card name Setup\'s flows ---');
{
  const { SETUP_FLOWS, projectTarget } = await import('../src/public/next/views/projects/doors.js');
  const OLD = { 'backup-token': 'backup', 'sb-token': 'sb:harbor-team' };   // the doors of v4.19.0, each at its row
  const g = setupTarget({ section: 'get-started', flow: 'goals' });   // "What you came for" went in v4.22.0; an old door opens Start
  ok(g.valid && g.section === 'get-started' && g.flow === null, 'goals leads to Start', g);
  ok([...SETUP_FLOWS].every((f) => FLOW_IDS.includes(f) || OLD[f] || f === 'goals'), 'every flow a door may name is a flow Setup has', SETUP_FLOWS.filter((f) => !FLOW_IDS.includes(f)));
  for (const [f, row] of Object.entries(OLD)) { const t = setupTarget({ section: 'team', flow: f, args: { id: 'harbor-team' } }); ok(t.valid && t.section === 'github' && t.flow === 'github-token' && t.args.row === row, f + ' leads to the row ' + row, t); }
  ok(setupTarget({ flow: 'read-token', args: { domain: 'a', project: 'b' } }).section === 'github', 'read-token leads to the page GitHub access');
  for (const f of ['lane', 'team', 'team-join', 'team-leave']) ok(SETUP_FLOWS.includes(f) && FLOW_IDS.includes(f), f + ' is on both sides');
  const doors = {
    'team-join (Team\'s brain)': { section: 'team', flow: 'team-join', step: 1, args: { key: 'u100-7f3c9a21', connection: 'c-lab' } },
    'team-leave (project page, domain card)': { ...projectTarget('alpha', 'ticket-search'), flow: 'team-leave', step: 1, args: { domain: 'alpha', project: 'ticket-search' } },
    'team (project page: start)': { ...projectTarget('alpha', 'ticket-search'), flow: 'team', step: 1, args: { domain: 'alpha', project: 'ticket-search' } },
    'lane (Home)': { section: 'backup', item: 'backup', flow: 'lane' },
  };
  for (const [name, d] of Object.entries(doors)) { const r = setupTarget(d); ok(r.valid && r.flow === d.flow, name + ': Setup reads the target as that flow', r); }
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
