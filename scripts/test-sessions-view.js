#!/usr/bin/env node
// scripts/test-sessions-view.js — v4.13.0 (P3, N-9 · N-10 · N-11): what took
// the place of v4.12.0's sessions (C-5 · C-6, pictures n1 n2 n3).
//
// RETIRED BY NAME (v4.13.0, owner decisions N-9/N-10: "session" leaves
// Agents' brain; "Recent sessions" and the sessions table go; the timeline is
// the picture): '§1 Recent is UNCAPPED … 8 on the card and the rest under "N
// more this week"', '§2 the buckets come from the route (GET …/sessions) else
// the index', '§3 a row's TITLE is the save's headline; the scope is Pro's
// sub-line', '§4 Move to trash appears ONLY inside a session's own drawer'
// and '§5 the Past sessions drawer groups by age and searches'. Re-pinned
// below on the Handoffs tab's own parts:
//   §1 every save of the window is reachable: each is behind exactly one dot
//      (no cap — a crowd of saves is one dot whose press lists them all);
//   §2 a dot's title is the save's HEADLINE; the name it was saved under is
//      never on a dot and is said only in Pro (Older handoffs, Every save);
//   §3 Delete (the v3.75.0 act, typed confirm) is offered ONLY for a kept
//      handoff, inside its own drawer — never on the tab, never on an older
//      save (its text is gone; only its headline is kept, N-11);
//   §4 Older handoffs groups by agent harness, the newest first.
//
// Offline, DOM-free.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');

let pass = 0;
let fail = 0;
function ok(c, label, detail) {
  if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}
const text = (h) => textOf(parseHtml(h)).replace(/\s+/g, ' ');
const NOW = Date.parse('2026-12-04T15:12:00.000Z');
const MIN = 60000;
const DAY = 86400000;
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();
const save = (i, msAgo, o = {}) => ({ at: iso(msAgo), stream: o.stream || 'claude-code', machine: o.machine || 'mac-a', computerKey: o.machine || 'mac-a',
  harnessId: o.harness || 'claude-code', rowId: null, label: o.label || 'Claude Code', headline: 'Headline ' + i, bytes: 100 + i, kept: o.kept || 'headline' });
// 40 saves in one afternoon (a crowd), 3 other days, a second computer.
const saves = [];
for (let i = 0; i < 40; i++) saves.push(save(i, 10 * MIN + i * 3 * MIN, { kept: i === 0 ? 'full' : 'headline' }));
saves.push(save(40, 2 * DAY, { stream: 'main', harness: 'antigravity', label: 'Antigravity', kept: 'full' }));
saves.push(save(41, 3 * DAY, { machine: 'studio' }));
saves.push(save(42, 5 * DAY, { stream: 'opencode', harness: 'opencode', label: 'OpenCode', kept: 'full' }));
const RESP = { ok: true, now: iso(0), window: { days: 7, from: iso(7 * DAY) }, totals: { saves: 43 }, saves, partial: false,
  streams: [
    { stream: 'session-2026-09-01-a', machine: 'mac-a', harnessId: 'claude-code', label: 'Claude Code', latestAt: iso(40 * DAY), headline: 'Old A', saves: 9, role: 'older' },
    { stream: 'claude-code-b', machine: 'mac-a', harnessId: 'claude-code', label: 'Claude Code', latestAt: iso(20 * DAY), headline: 'Old B', saves: 2, role: 'older' },
    { stream: 'topic', machine: 'studio', harnessId: 'antigravity', label: 'Antigravity', latestAt: iso(30 * DAY), headline: 'Old C', saves: 1, role: 'older' },
  ] };
const OPTS = (pro) => ({ pro, now: NOW, machineName: (x) => (x === 'studio' ? 'Studio' : x), isHere: (x) => x === 'mac-a', hereName: 'Mac mini' });

console.log('\n§1 every save of the window is behind exactly one dot (no cap)');
for (const pro of [false, true]) {
  const t = M.handoffsTimeline(RESP, OPTS(pro));
  const all = [...t.byKey.values()].flatMap((b) => b.saves);
  ok(all.length === saves.length && new Set(all).size === saves.length, (pro ? 'Pro' : 'Simple') + ': all 43 saves are in the dots\' bundles, each once', all.length);
  const crowd = [...t.byKey.values()].find((b) => b.saves.length === 40);
  ok(crowd && t.saves.find((s) => s.key === crowd.key).caption === '40 saves', 'the afternoon\'s 40 saves are ONE dot, "40 saves"');
  const fig = P.relayFigure(t, 820);
  const keys = [...fig.matchAll(/data-save-key="([^"]+)"/g)].flatMap((m) => m[1].split('+'));
  ok(t.saves.every((s) => keys.includes(s.key)), 'every dot is pressable');
}

console.log('\n§2 a dot says the headline; the saved-under name is Pro\'s');
{
  const t = M.handoffsTimeline(RESP, OPTS(false));
  ok(t.saves.every((s) => /^Headline \d+$/.test(s.title)), 'each dot\'s title is its newest save\'s headline');
  const fig = P.relayFigure(t, 820);
  ok(!/session-2026|claude-code-b/.test(fig), 'no saved-under name on the timeline');
  const os = P.olderDrawerBody(M.olderHandoffsModel(RESP, OPTS(false)));
  const op = P.olderDrawerBody(M.olderHandoffsModel(RESP, OPTS(true)));
  ok(!/session-2026-09-01-a/.test(os) && /saved under the name “session-2026-09-01-a”/.test(text(op)), 'Older handoffs: the name in Pro only');
}

console.log('\n§3 Delete only for a kept handoff, inside its own drawer');
{
  const mem = readFileSync(join(ROOT, 'src/public/next/views/memory.js'), 'utf8');
  const fn = mem.slice(mem.indexOf('function saveDrawer('), mem.indexOf('function olderDrawer('));
  ok(/start: m\.kept === 'full' && !readonly && s\.stream && !prjPanel\(\)\.at \? \[\{ kind: 'destructive', label: DELETE_HANDOFF, asks: true/.test(fn), 'the save drawer offers Delete (asks first) only when the save is kept in full');
  const tab = P.nowPanel({ pro: true, hasSave: true, needs: [], notices: [], primary: 'continue', picks: [],
    note: { by: 'Claude Code', mono: 'CC', title: 'Latest', line: '', counts: [] },
    timeline: { model: M.handoffsTimeline(RESP, OPTS(true)), days: 7 }, older: { total: 3, line: 'x' }, every: { line: '43 saves' } });
  ok(!/data-ws-delete/.test(tab), 'never on the Handoffs tab itself');
  const t = M.handoffsTimeline(RESP, OPTS(false));
  const crowd = [...t.byKey.values()].find((b) => b.saves.length === 40);
  const oldBody = P.saveDrawerBody(M.saveDrawerModel(crowd.saves[5], crowd.saves, { ok: true, kept: 'headline' }, OPTS(false)));
  ok(/Older handoff · only its headline is kept/.test(text(oldBody)) && !/data-ws-delete/.test(oldBody), 'an older save: its headline, no text, no Delete');
  ok(/Show 37 more/.test(text(oldBody)), 'a crowd lists 3 of its saves and folds the rest ("Show 37 more")');
}

console.log('\n§4 Older handoffs: by agent harness, newest first');
{
  const o = M.olderHandoffsModel(RESP, OPTS(false));
  ok(o.total === 3 && o.groups[0].who === 'Claude Code' && o.groups[0].rows.length === 2 && o.groups[0].rows[0].title === 'Old B', 'Claude Code (2, newest first), then Antigravity (1)', o.groups.map((g) => g.who + ':' + g.rows.map((r) => r.title)));
  ok(/^the latest handoff of earlier work · kept in full · Claude Code 2 · Antigravity 1$/.test(M.olderLine(o)), 'its row line', M.olderLine(o));
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-sessions-view: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
