#!/usr/bin/env node
/**
 * test-agent-place.js — OFFLINE (v4.24.0). Where an agent lives: one function, three signs.
 *   §1 which sign, in the owner's order   §2 what this Mac finds (folders only)   §3 the name beside it
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = await import(pathToFileURL(path.join(ROOT, 'src/public/next/shared/agent-place.js')).href);
const { placesHere } = await import(pathToFileURL(path.join(ROOT, 'src/brain/harness-detect.js')).href);
let pass = 0; let fail = 0;
const ok = (c, n, d) => { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n + (d === undefined ? '' : ' :: ' + JSON.stringify(d))); } };

console.log('\n§1 which sign');
ok(P.placeOf('phone') === 'phone' && P.placeOf('claude-code') === 'terminal' && P.placeOf('claude-desktop') === 'window', 'Claude & ChatGPT: the phone; Claude Code: always the terminal; the Claude app: a window');
ok(['antigravity', 'cursor', 'zed', 'windsurf'].every((x) => P.placeOf(x) === 'window') && ['codex', 'opencode', 'goose', 'aider', 'never-heard-of'].every((x) => P.placeOf(x) === 'terminal'), 'nothing found: the fixed list');
P.setPlaces({ codex: 'window', antigravity: 'terminal', 'claude-code': 'window' });
ok(P.placeOf('codex') === 'window' && P.placeOf('antigravity') === 'terminal' && P.placeOf('claude-code') === 'terminal', '★ what this computer found wins, except for Claude Code');
ok(P.placeOf('codex', false) === 'terminal', 'another computer: never what THIS one found');
P.setPlaces(null); ok(P.placeOf('codex') === 'terminal', 'no reading: the fixed list again');
const sign = P.placeSign('claude-desktop');
ok(/title="App on this computer"/.test(sign) && /role="img" aria-label="App on this computer"/.test(sign) && !/>[A-Za-z]/.test(sign) && /data-icon="window"/.test(sign) && !/data-icon="computer"/.test(sign), 'the word is for the pointer and the screen reader; the sign is no computer', sign);
ok(P.agentSign({ harness: 'claude-code', name: 'Claude · Studio Mac' }) === '' && /harness/.test(P.agentSign({ harness: 'claude-code', name: 'Claude Code (terminal) · Studio Mac' })) && /window/.test(P.agentSign({ harness: 'claude-code', name: 'Claude app · Studio Mac' })) && P.agentSign({}) === '', 'an agent of a project: a “Claude” nobody can tell apart gets no sign');

console.log('\n§2 what this Mac finds');
const at = (...apps) => placesHere({ home: '/h', deps: { platform: 'darwin', appsDirs: ['/A'], exists: (p) => apps.map((a) => path.join('/A', a)).includes(p) } });
ok(at('ChatGPT.app', 'Antigravity IDE.app').codex === 'window' && at('ChatGPT.app', 'Antigravity IDE.app').antigravity === 'window', 'an app found: its window (Codex: the ChatGPT app)');
ok(at().codex === 'terminal' && at().antigravity === 'terminal' && at().opencode === undefined, 'no app found, but it has a command: the terminal; one with no app at all is left to the fixed list', at());
ok(Object.keys(placesHere({ home: '/h', deps: { platform: 'win32', exists: () => true } })).length === 0, 'Windows: nothing is claimed, the fixed list answers');

console.log('\n§3 the name beside it');
ok(P.nameBeside('Claude Code (terminal)') === 'Claude Code' && P.nameBeside('Cursor (custom)') === 'Cursor' && P.nameBeside('Claude Code (terminal) · Studio Mac') === 'Claude Code · Studio Mac' && P.nameBeside('Devin Desktop (Windsurf)') === 'Devin Desktop (Windsurf)', '“(terminal)” leaves the name where the sign stands; “(Windsurf)” is part of a name');

console.log('\n' + (fail ? '✗' : '✓') + ' test-agent-place: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
