#!/usr/bin/env node
/** test-orchestrate-start.js (v4.24.0): Orchestrate begins with the situation; a project's folder prepared in one press. */
import { readFileSync } from 'node:fs';
let failed = 0; let n = 0; const ok = (c, what) => { n++; if (!c) { failed++; console.log('  ✗ ' + what); } };
const O = await import('../src/public/next/views/setup/flows/orchestrate-start.js'); const { flow: prepare } = await import('../src/public/next/views/setup/flows/prepare.js');
const now = new Date().toISOString();
const agent = (scope, pc, here) => ({ agent: scope + '/' + pc, name: scope + ' · ' + pc, harnessLabel: scope, computer: pc, here, lastSaved: now });
const agents = [agent('Claude', 'MacBook', true), agent('Codex', 'MacBook', true), agent('Antigravity', 'Studio Mac', false)];
function world(data, lane = { ok: true, on: false }) {
  const calls = []; const api = { calls, render() {}, focus() { return true; }, changed() {}, copy: async () => true, open: (t) => calls.push(['OPEN', t]),
    get: async (u) => (calls.push(['GET', u]), /tasks$/.test(u) ? structuredClone(data) : lane), post: async (u, b) => (calls.push(['POST', u, b]), { ok: true }) };
  return api;
}
const start = async (data, lane) => { const api = world(data, lane); const st = O.flow.init({ args: { domain: 'work', project: 'site' } }); await O.flow.load(st, api); return { st, api, html: (c) => O.flow.html(st, c || {}), pick: (v) => O.flow.press('situation', { getAttribute: () => v }, st, api) }; };
const words = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const w = await start({ ok: true, on: false, version: 0, agents });
ok((w.html().match(/class="os-pic"/g) || []).length === 3 && !/Who plans/.test(w.html()), 'first the three pictures, no roles');
ok(/2 agents of yours worked on it here/.test(words(w.html())) && /Studio Mac/.test(words(w.html())), 'each with its fact');
await w.pick('one'); ok(/Who plans/.test(w.html()) && !/Studio Mac/.test(w.html()) && !/Keep them in step/.test(w.html()), 'one computer: only its own agents, nothing about computers');
ok(O.flow.back(w.st, {}) === 'situation', 'Back leads to the pictures');
await O.flow.press('go', null, w.st, w.api); const sent = w.api.calls.find((c) => c[0] === 'POST');
ok(sent && sent[2].excluded.includes('Antigravity/Studio Mac'), 'the other computer’s agent, not asked about, is not made a builder');
const c = await start({ ok: true, on: false, version: 0, agents }); await c.pick('computers');
ok(/Studio Mac/.test(c.html()) && /Keep them in step/.test(c.html()), 'several computers: all agents, and the step that is missing');
const c2 = await start({ ok: true, on: false, version: 0, agents }, { ok: true, on: true }); await c2.pick('computers'); ok(!/Keep them in step/.test(c2.html()), '…not when they are in step already');
await c.pick(null); ok((c.html().match(/class="os-pic"/g) || []).length === 3, 'back at the pictures');
await c.pick('team'); ok(c.api.calls.some((x) => x[0] === 'OPEN' && x[1].flow === 'team'), 'a team: Setup’s own way');
const one = await start({ ok: true, on: false, version: 0, agents: [agents[0]] }); await one.pick('one'); ok(/Connect another agent/.test(one.html()) && !/Who plans/.test(one.html()), 'one agent: the missing thing, with its door');
await one.pick('computers'); ok(/Add a computer/.test(one.html()), 'no second computer: the missing thing');
const on = await start({ ok: true, on: true, orchestration: { version: 3, orchestrator: agents[0], agents: agents.map((a, i) => ({ ...a, role: i ? 'worker' : 'orchestrator' })) } });
ok(/is orchestrated/.test(on.html()) && !/os-pic/.test(on.html()) && O.flow.back(on.st, {}) === null, 'an orchestrated project opens as before');
// 1 computer agent + cloud agents: cloud is no computer, and "Several agents on this computer" goes on
const cloudClaude = { agent: 'claude/cloud-abc123-web', name: 'Claude · Claude & ChatGPT', harnessLabel: 'Claude', computer: 'Claude & ChatGPT', here: false, lastSaved: now };
const cloudChatgpt = { agent: 'chatgpt/cloud-abc123-web', name: 'ChatGPT · Claude & ChatGPT', harnessLabel: 'ChatGPT', computer: 'Claude & ChatGPT', here: false, lastSaved: now };
const mix = await start({ ok: true, on: false, version: 0, agents: [agents[0], cloudClaude, cloudChatgpt] });
ok(/No other computer has worked on it yet/.test(words(mix.html())) && !/Claude & ChatGPT/.test(words(mix.html())), 'cloud agents are not counted as another computer');
await mix.pick('one');
ok(/Who plans/.test(mix.html()) && !/a second one is needed/.test(words(mix.html())), 'one agent on this computer + cloud agents: "Several agents on this computer" goes on');
await O.flow.press('go', null, mix.st, mix.api);
const mixSent = mix.api.calls.find((c) => c[0] === 'POST');
ok(mixSent && !mixSent[2].excluded.includes(cloudClaude.agent) && !mixSent[2].excluded.includes(cloudChatgpt.agent), 'cloud agents stay builders when orchestrating on this computer');
// the prepared folder
const plan = { ok: true, token: 't', items: [{ action: 'add', part: 'instructions', fileName: 'AGENTS.md', display: '~/site/AGENTS.md', words: { simple: 'Adds the section to AGENTS.md' } }], otherWays: {} };
const papi = (repo) => { const calls = []; let set = repo; return { calls, render() {}, focus() { return true; }, changed() {}, finish() { calls.push(['FINISH']); }, overview: () => null, value: () => '', copy: async () => true,
  get: async () => ({ ok: true, repo: set ? { path: set, display: '~/site' } : null, repoCandidates: [{ path: '/w/site', display: '~/site', why: 'marker' }] }),
  put: async (u, b) => { calls.push(['PUT', u, b]); set = b.path; return { ok: true, path: b.path, display: '~/site' }; },
  post: async (u, b) => { calls.push(['POST', u, b]); return /scan$/.test(u) ? { ok: true, files: [{ name: 'AGENTS.md', present: true, block: 'none' }], recommendation: { write: ['AGENTS.md'] } } : /plan$/.test(u) ? plan : { ok: true, runId: 'r', results: [{ outcome: 'written', name: 'AGENTS.md' }, { outcome: 'written', part: 'marker' }] }; } }; };
const a1 = papi('/w/site'); const p1 = prepare.init({ args: { domain: 'work', project: 'site' } }); await prepare.load(p1, a1);
ok(/Prepare the folder/.test(prepare.html(p1, {})) && /AGENTS\.md/.test(prepare.html(p1, {})) && !a1.calls.some((x) => /apply$/.test(x[1])), 'folder known: the preview at once, nothing written');
await prepare.press('apply', null, p1, a1); ok(a1.calls.filter((x) => /instructions\/apply$/.test(x[1])).length === 1 && /data-continue="work\/site"/.test(prepare.html(p1, {})), 'one press writes through the installer; then Continue…');
const a2 = papi(''); const p2 = prepare.init({ args: { domain: 'work', project: 'site' } }); await prepare.load(p2, a2); ok(/Use this folder/.test(prepare.html(p2, {})), 'no folder yet: choose it first');
await prepare.press('use-found', { getAttribute: () => '/w/site' }, p2, a2); await new Promise((r) => setTimeout(r, 50)); ok(/Prepare the folder/.test(prepare.html(p2, {})) && !a2.calls.some((x) => x[0] === 'FINISH'), '…and it goes on by itself');
ok(!/fetch\(|writeFile|api\.(post|put)\(/.test(readFileSync(new URL('../src/public/next/views/setup/flows/prepare.js', import.meta.url), 'utf8')), 'it has no way of its own to write');
console.log((failed ? '✗ ' : '✓ ') + 'test-orchestrate-start: ' + (n - failed) + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
