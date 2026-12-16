#!/usr/bin/env node
/**
 * v4.12.0 (C-5): GET /api/memory/:domain/:project/sessions — working-state.js
 * listSessions over the shared stat walk.
 *
 *   §1 Over 60 pairs (the scope index's cap): every session is counted, the
 *      buckets add up, recent is uncapped, past pages with offset/limit.
 *   §2 Rows: the newest machine pair names a session; headline and harness from
 *      its journal; savedAt on the agent clock; saves counted across machines;
 *      the computer key from the machine id.
 *   §3 listWorkingScopes is unchanged by the shared walk (still capped at 60,
 *      the same pairs), and the route refuses a bad project / unknown domain.
 *
 * Isolated: temp CURATOR_TEST_USER_DATA_DIR + a domains override.
 */
import { mkdtempSync, mkdirSync, writeFileSync, utimesSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'sessions-route-'));
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'ud');
process.env.CURATOR_NO_OPEN = '1';
process.env.HOME = path.join(TMP, 'home');
for (const d of [process.env.CURATOR_TEST_USER_DATA_DIR, process.env.HOME]) mkdirSync(d, { recursive: true });
const DOM = path.join(TMP, 'domains');
mkdirSync(DOM);
const { __setDomainsDirOverride } = await import('../src/brain/config.js');
__setDomainsDirOverride(DOM);
const ws = await import('../src/brain/working-state.js');
const express = (await import('express')).default;
const router = (await import('../src/routes/memory.js')).default;

let pass = 0, fail = 0;
function ok(c, name, detail) { if (c) { pass++; return; } fail++; console.log(`  ✗ ${name}${detail !== undefined ? '\n      ' + String(detail).slice(0, 400) : ''}`); }
const section = (s) => console.log(`\n${s}`);

const D = 24 * 60 * 60 * 1000;
const NOW = Date.now();
mkdirSync(path.join(DOM, 'projects', 'wiki'), { recursive: true });
writeFileSync(path.join(DOM, 'projects', 'CLAUDE.md'), '# projects\n');
const root = path.join(DOM, 'projects', 'state', 'curator');
mkdirSync(root, { recursive: true });
writeFileSync(path.join(root, 'project.md'), '# curator\n');
// 70 scopes: ages 0..69 days (one per day); scope 0 also has a second machine.
const AGE = (i) => i * D + 3600 * 1000;
function pair(scope, machine, ageMs, lines, harness) {
  const dir = path.join(root, scope, machine);
  mkdirSync(dir, { recursive: true });
  const cur = path.join(dir, 'current.md');
  writeFileSync(cur, `# Working state — ${scope}\n\n> headline of ${scope}\n`);
  const at = (k) => new Date(NOW - ageMs - k * 1000).toISOString();
  writeFileSync(path.join(dir, 'journal.jsonl'), Array.from({ length: lines }, (_, k) => JSON.stringify({ at: at(lines - 1 - k), headline: `headline of ${scope}`, harness, scope, machine })).join('\n') + '\n');
  const t = (NOW - ageMs) / 1000;
  utimesSync(cur, t, t);
}
for (let i = 0; i < 70; i++) pair(`session-${String(i).padStart(2, '0')}`, 'sams-mac-mini-7b2c90', AGE(i), 2, i % 2 ? 'codex' : 'Claude Code');
pair('session-00', 'sams-macbook-pro-a1b2c3', AGE(0) + 600000, 3, 'codex');

const app = express();
app.use(express.json());
app.use('/api/memory', router);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}/api/memory/projects/curator/sessions`;
const get = (q = '') => fetch(base + q).then(async (r) => ({ status: r.status, body: await r.json() }));

// ── §1 ───────────────────────────────────────────────────────────────────
section('§1 over 60 pairs: buckets, recent uncapped, past paged');
const rec = await get('?group=recent');
ok(rec.status === 200 && rec.body.ok, 'recent 200', JSON.stringify(rec.body).slice(0, 300));
ok(rec.body.totals.sessions === 70, 'all 70 sessions counted (past the 60-pair index cap)', rec.body.totals.sessions);
const b = rec.body.buckets;
ok(b.recent7 + b.d8to30 + b.d31to90 + b.older === 70, 'buckets add up', JSON.stringify(b));
ok(b.recent7 === 7 && b.d8to30 === 23 && b.d31to90 === 40 && b.older === 0, 'bucket edges (7 / 30 / 90 days)', JSON.stringify(b));
ok(rec.body.rows.length === 7 && rec.body.total === 7, 'recent returns every recent session (no cap)');
ok(rec.body.totals.saves === 70 * 2 + 3, 'saves counted across every journal', rec.body.totals.saves);
ok(rec.body.totals.computers === 2, 'two computers');
const p1 = await get('?group=past&offset=0&limit=50');
ok(p1.body.total === 63 && p1.body.rows.length === 50 && p1.body.limit === 50, 'past page 1: 50 of 63', JSON.stringify({ t: p1.body.total, n: p1.body.rows.length }));
const p2 = await get('?group=past&offset=50&limit=50');
ok(p2.body.rows.length === 13 && p2.body.offset === 50, 'past page 2: the remaining 13');
const allPast = [...p1.body.rows, ...p2.body.rows].map((r) => r.scope);
ok(new Set(allPast).size === 63 && !allPast.some((s) => rec.body.rows.some((r) => r.scope === s)), 'pages do not overlap and exclude recent');
ok((await get('?group=past&limit=9999')).body.limit === 200, 'limit capped at 200');
const big = await get('?group=past&offset=0&limit=200');
ok(big.body.rows.length === 63, 'one big page returns every past session (no 60 cap)', big.body.rows.length);

// ── §2 ───────────────────────────────────────────────────────────────────
section('§2 rows');
const r0 = rec.body.rows.find((r) => r.scope === 'session-00');
ok(r0 && r0.machine === 'sams-mac-mini-7b2c90', 'the newest machine pair names the session', JSON.stringify(r0));
ok(r0 && r0.computerKey === 'install:7b2c90', 'computer key from the machine id');
ok(r0 && r0.headline === 'headline of session-00', 'headline from its journal');
ok(r0 && r0.harnessId === 'claude-code' && r0.harnessLabel === 'Claude', 'harness normalised, and named without a claim (v4.19.1)', JSON.stringify(r0));
ok(r0 && r0.saves === 5, 'saves counted across both machines', r0 && r0.saves);
ok(r0 && Math.abs(Date.parse(r0.savedAt) - (NOW - AGE(0))) < 2000, 'savedAt on the agent clock');
ok(rec.body.rows[0].scope === 'session-00' && rec.body.rows[6].scope === 'session-06', 'newest first');
ok(p1.body.rows.every((r) => r.ageGroup !== 'recent7'), 'past rows carry their age group');

// ── §3 ───────────────────────────────────────────────────────────────────
section('§3 listWorkingScopes unchanged; refusals');
const idx = await ws.listWorkingScopes('projects', { project: 'curator' });
ok(idx.ok && idx.scopes.length === 60 && idx.total === 71 && idx.distinctScopeCount === 70 && idx.truncated === true, 'the scope index still caps at 60 of 71 pairs', JSON.stringify({ n: idx.scopes.length, t: idx.total, d: idx.distinctScopeCount, tr: idx.truncated }));
const emptyIdx = await ws.listWorkingScopes('projects', { project: 'nothing-here' });
ok(emptyIdx.ok && emptyIdx.total === 0 && emptyIdx.scopes.length === 0, 'a missing state root: the same empty answer');
const bad = await fetch(`http://127.0.0.1:${server.address().port}/api/memory/projects/..%2Fx/sessions`).then((r) => r.status);
ok(bad === 400 || bad === 404, 'a bad project name refused', bad);
const unk = await fetch(`http://127.0.0.1:${server.address().port}/api/memory/nope/curator/sessions`).then((r) => r.status);
ok(unk === 404, 'unknown domain 404');

server.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`\ntest-sessions-route: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
