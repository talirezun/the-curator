#!/usr/bin/env node
/**
 * v4.20.0 (F38, the owner's yes): WHICH CLAUDE MADE A SAVE, also on another computer.
 * The line's `place` comes from the bridge's parent process (mcp-usage.js sessionApp), and
 * only the two words are ever written or believed. Through the real MCP handlers and store.
 * MUTATION: placeOfSave answering null → "read on another computer" red.
 */
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter, STORAGE } from './test-helpers/orchestration-world.mjs';

const { ok, section, done } = counter();
const W = await makeWorld('save-place');
const { WS, DOMAINS } = W;
const MCP = await import(W.mod('mcp/tools/working-state.js'));
const U = await import(W.mod('src/brain/mcp-usage.js'));
const SP = await import(W.mod('src/brain/save-place.js'));
const { saveNamesFrom } = await import(W.mod('src/brain/save-names.js'));
const { rowOfSave } = await import(W.mod('src/brain/in-use.js'));
const D = 'work'; const P = 'app'; const M = WS.machineId();
W.makeDomain(D);
await WS.createProject(D, P, {});
const lineOf = (scope, m = M) => JSON.parse(readFileSync(path.join(DOMAINS, D, 'state', P, scope, m, 'journal.jsonl'), 'utf8').trim().split('\n').pop());
const save = async (app, harness, scope) => {
  U.__resetSessionIdentity(); if (app) U.setSessionApp(app);
  const r = await MCP.saveWorkingStateHandler({ domain: D, project: P, scope, headline: 'h', now_state: 'x', ...(harness ? { harness } : {}) }, STORAGE);
  if (!r.ok) throw new Error(JSON.stringify(r));
  return { r, line: lineOf(scope) };
};

section('what is written');
const a = await save('claude-desktop', 'Claude Code', 'claude-code');
ok(a.line.place === 'app' && a.line.harness === 'Claude Code', 'the Claude app started the bridge: "app"; the harness keeps the agent’s word', a.line);
ok((await save('claude-code', 'claude-code', 's2')).line.place === 'terminal', 'the claude command did: "terminal"');
for (const [app, h, why] of [[null, 'Claude Code', 'no parent found'], ['other', 'Claude Code', 'another parent'], ['cursor', 'Claude Code', 'an editor'], ['claude-desktop', 'Codex', 'not Claude Code'], ['claude-desktop', 'Claude app (chat)', 'the chat has its own name'], ['claude-desktop', null, 'a save that names nobody']]) {
  ok(!('place' in (await save(app, h, 's3')).line), `${why}: nothing is written`);
}
ok(!JSON.stringify(a.r).includes('place'), 'the agent’s reply says nothing of it', Object.keys(a.r));
await WS.saveWorkingState(D, { project: P, scope: 's4', headline: 'h', nowState: 'x', harness: 'claude-code', place: '/Users/x' });
ok(!('place' in lineOf('s4')), 'another word is never written');
U.__resetSessionIdentity(); U.setSessionApp('claude-desktop');
await WS.setOrchestration(D, P, { on: true, orchestrator: `claude-code/${M}`, excluded: [], expect: 0 });
const sp = await MCP.saveSpecHandler({ domain: D, project: P, scope: 'claude-code', base_version: 0, text: '## Tasks\n- [ ] T-001 a\n', harness: 'claude-code' }, STORAGE);
ok(sp.ok && lineOf('claude-code').place === 'app' && lineOf('claude-code').kind === 'spec', 'a plan save says it too', sp);

section('read on another computer');
{
  const other = 'beta-4d5e6f';
  const write = (scope, at, extra) => {
    const dir = path.join(DOMAINS, D, 'state', P, scope, other); mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'current.md'), `# h\n\n_Saved: ${at} · Harness: claude-code_\n\n## Now\nx\n`);
    writeFileSync(path.join(dir, 'journal.jsonl'), JSON.stringify({ at, scope, machine: other, harness: 'claude-code', headline: 'h', bytes: 5, rejections: [], ...extra }) + '\n');
  };
  write('claude-code', '2026-12-16T10:00:00.123Z', { place: 'app' });
  write('s2', '2026-12-16T10:00:01.123Z', { place: 'terminal' });
  write('s3', '2026-12-16T10:00:02.123Z', {});
  write('s4', '2026-12-16T10:00:03.123Z', { place: 'Codex <b>' });
  SP.__forgetPlaces();
  const rows = (await WS.listWorkingScopes(D, { project: P, withSaveTimes: true })).scopes.filter((x) => x.machine === other);
  const n = saveNamesFrom({ here: [M] });
  const name = (s) => { const r = rows.find((x) => x.scope === s); return n.nameOf({ harness: r.harness, at: r.writtenAt, machine: r.machine }); };
  ok(name('claude-code') === 'Claude app' && name('s2') === 'Claude Code (terminal)', 'each by its exact name', rows.map((r) => [r.scope, name(r.scope)]));
  ok(name('s3') === 'Claude' && name('s4') === 'Claude', 'an older save, or a word nobody knows: "Claude"');
  const at = rows.find((x) => x.scope === 'claude-code').saveTimes[0];
  ok(rowOfSave({ at, machine: other, harnessId: 'claude-code' }, { connected: ['claude-code'] }) === 'claude-desktop' && rowOfSave({ at, machine: M, harnessId: 'claude-code' }, { connected: ['claude-code'] }) === 'claude-code', 'and it counts on that row; the same time on another computer does not');
  ok(!JSON.stringify(await WS.readWorkingState(D, { project: P, scope: 'claude-code', machine: other })).includes('"place"'), 'what an agent reads does not grow');
}

section('never from the client’s own name');
{
  const files = ['src/brain/save-place.js', 'mcp/tools/working-state.js'].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''));
  ok(files.every((t) => !/clientInfo|readClientName|\.client\b/.test(t)), 'neither module reads clientInfo');
}
done('test-save-place');
