#!/usr/bin/env node
// v4.24.0 GUARD: one row per real agent and computer, never one per old save name (shared/agent-rows.js).
import { agentRows, rowOfAgent, namesOf } from '../src/public/next/shared/agent-rows.js';

let pass = 0; let fail = 0;
const ok = (c, what, got) => { if (c) pass++; else { fail++; console.log('  FAIL ' + what + (got === undefined ? '' : '  got ' + JSON.stringify(got))); } };
const T0 = Date.parse('2026-06-20T10:00:00Z');
const ago = (d) => new Date(T0 - d * 86400e3).toISOString();
const STUDIO = 'studio-mac-aa11bb'; const TRAVEL = 'travel-book-cc22dd';
const a = (scope, machine, label, computer, days, more = {}) => ({ agent: scope + '/' + machine, name: label + ' · ' + computer, harness: /^Claude/.test(label) ? 'claude-code' : label.toLowerCase(), computer, here: machine === STUDIO, lastSaved: ago(days), ...more });
const old = Array.from({ length: 30 }, (_, i) => a('session-' + i + '-exhibit', STUDIO, 'Claude', 'Studio Mac', 14 + i));
const list = [a('claude-code', STUDIO, 'Claude app', 'Studio Mac', 0), a('antigravity', TRAVEL, 'Antigravity', 'Travel MacBook', 6), a('antigravity', STUDIO, 'Antigravity', 'Studio Mac', 12), ...old];

console.log('1. 33 save names are 3 agents');
let r = agentRows(list);
ok(r.length === 3, 'three rows', r.map((x) => x.name));
ok(r[0].name === 'Claude app · Studio Mac' && r[0].agent === 'claude-code/' + STUDIO && r[0].lastSaved === ago(0), 'the row is its newest save', r[0]);
ok(r[0].names.length === 31 && old.every((o) => rowOfAgent(r, o.agent) === r[0]), 'every old name still leads to its row');
ok(new Set(r.flatMap(namesOf)).size === list.length, 'no name is lost');
ok(r.every((x) => !('role' in x)), 'no role without orchestration');
ok(agentRows(r).length === 3 && agentRows(r)[0].names.length === 31, 'rows given again stay as they are');

console.log('2. "Claude" that does not say which');
r = agentRows(old);
ok(r.length === 1 && r[0].name === 'Claude · Studio Mac', 'alone it stays "Claude"', r.map((x) => x.name));
const term = a('cli', STUDIO, 'Claude Code (terminal)', 'Studio Mac', 3);
r = agentRows([...old, term, list[0]]);
ok(r.length === 2 && rowOfAgent(r, old[0].agent).name === 'Claude app · Studio Mac', 'two known: it joins the one that saved last', r.map((x) => x.name));
r = agentRows([a('x', STUDIO, 'Claude', 'Studio Mac', 0), term]);
ok(r.length === 1 && r[0].name === 'Claude Code (terminal) · Studio Mac' && r[0].lastSaved === ago(0), 'its newer time counts, the name is the one that says which', r);
r = agentRows([a('x', TRAVEL, 'Claude', 'Travel MacBook', 0), term]);
ok(r.length === 2, 'never across computers');

console.log('3. roles: what was planned or left out under an old name keeps working');
r = agentRows(list, { orchestrator: old[4].agent, excluded: [] });
ok(r.find((x) => x.role === 'orchestrator').agent === old[4].agent && r[0].lastSaved === ago(0), 'the one who plans keeps its stored name', r[0]);
r = agentRows(list, { orchestrator: 'antigravity/' + TRAVEL, excluded: [list[0].agent, old[0].agent] });
ok(rowOfAgent(r, list[0].agent).role === 'worker' && rowOfAgent(r, list[0].agent).agent === old[1].agent, 'partly left out: it builds, under a name that gets tasks', r[0]);
r = agentRows(list, { orchestrator: 'antigravity/' + TRAVEL, excluded: [list[0].agent, ...old.map((x) => x.agent)] });
ok(rowOfAgent(r, old[9].agent).role === 'excluded', 'every name left out: left out');
ok(agentRows(null).length === 0 && rowOfAgent(null, 'x') === null, 'nothing in, nothing out');

console.log(`\ntest-agent-rows: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
