#!/usr/bin/env node
// scripts/test-presence-view.js — C-4 · C-13 and the one-meaning-per-word
// rule (owner, 2026-12-03; pictures h1, h2, a1), over the CONTRACT's own
// response shapes (scripts/fixtures/presence-v412/).
//
//   §1 "in use now" only from `inUseNow` — never from `inUse`.
//   §2 another computer never shows a setup fact: only what its saves prove.
//   §3 a chat app (C-13) is on Home with its own word, never in the grid.
//   §4 "used" and "saved" are never swapped: every "used" maps to a call
//      here, every "saved" to a save (a dumb cross-check over the text).
//   §5 another computer's NAME is untrusted: escaped everywhere it is drawn.
//
// Offline, DOM-free.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HM = await import('../src/public/next/views/home/model.js');
const HP = await import('../src/public/next/views/home/page.js');
const M = await import('../src/public/next/views/projects/model.js');
const P = await import('../src/public/next/views/projects/page.js');

let pass = 0;
let fail = 0;
function ok(c, label, detail) {
  if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}
const FX = join(ROOT, 'scripts/fixtures/presence-v412');
const load = (f) => JSON.parse(readFileSync(join(FX, f), 'utf8'));
const PRES = load('presence.json');
const COMPUTERS = load('computers.json');
const NOW = Date.parse(PRES.now);
const text = (h) => textOf(parseHtml(h)).replace(/\s+/g, ' ');
const clone = (x) => JSON.parse(JSON.stringify(x));
const homeHtml = (p, pro) => HP.presenceHtml(HM.presenceModel(p, { now: NOW }), { pro, backup: 'this computer backed up 12 min ago' });
const nodes = (h) => h.split('<article').slice(1).map((x) => '<article' + x.split('</article>')[0] + '</article>');

// ── §1 "in use now" only from inUseNow ─────────────────────────────────────
console.log('\n§1 "in use now" — only from inUseNow');
{
  const m = HM.presenceModel(PRES, { now: NOW });
  ok(m.chips.filter((c) => c.live).map((c) => c.id).join() === 'codex', 'Codex (inUseNow) is the one live chip, and it is first', m.chips.map((c) => c.id + ':' + c.live));
  const h = homeHtml(PRES, false);
  ok((text(h).match(/in use now/g) || []).length === 1, 'the page says "in use now" once', text(h));
  const p2 = clone(PRES);
  p2.here.forEach((x) => { x.inUseNow = false; x.inUse = true; });
  ok(!/in use now/.test(text(homeHtml(p2, false))), 'in use (14 days) but no call within 10 min → never "in use now"');
  const p3 = clone(PRES);
  p3.here.find((x) => x.id === 'claude-desktop').inUseNow = true;
  ok(!HM.presenceModel(p3, { now: NOW }).chips.find((c) => c.id === 'claude-desktop').live, 'a chat app is never drawn "in use now" (C-13: its own word)');
  // the grid: live from use.inUseNow only
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/ready.json'), 'utf8'));
  for (const t of data.tools) t.use = { inUse: true, why: 'used', inUseNow: false, lastUsedAt: '2026-12-04T08:00:00.000Z', lastSavedAt: null };
  const g0 = M.harnessGrid(data, { machineWord: 'computer', now: NOW });
  ok(g0.rows.every((r) => !r.cells.here.live) && !/in use now/.test(text(P.harnessGridHtml(g0))), 'grid: in use but not now → "used …", never "in use now"');
  data.tools[0].use.inUseNow = true;
  const g1 = M.harnessGrid(data, { machineWord: 'computer', now: NOW });
  ok(g1.rows.filter((r) => r.cells.here.live).length === 1 && (text(P.harnessGridHtml(g1)).match(/in use now/g) || []).length === 1, 'grid: inUseNow → exactly one "in use now"');
  ok(/data-state="waiting"[^>]*data-live="1"/.test(P.harnessGridHtml(g1)), 'it is the kit\'s NEUTRAL mark (waiting kind), never a brain accent or amber');
}

// ── §2 another computer: saves only ────────────────────────────────────────
console.log('\n§2 another computer says only what its saves prove');
{
  const h = homeHtml(PRES, false);
  const other = nodes(h).find((n) => /MacBook Pro/.test(n));
  ok(!!other, 'the MacBook Pro has its node');
  const t = text(other);
  ok(/as of its last backup, 20 min ago/.test(t), '"as of its last backup, 20 min ago"', t);
  ok(/Claude Code saved exhibit-site 25 min ago/.test(t), 'its one save: "Claude Code · saved exhibit-site 25 min ago"', t);
  // RETIRED BY NAME (v4.12.0 integration, screen note C6): 'the honesty line is on the node' (prose).
  ok(/data-explainer="home\.other-computer"/.test(other) && /we only know what they saved — not their setup/.test(t) && !/hm-pc-honest/.test(other),
    'the honesty is the node\u2019s ⓘ (home.other-computer), not a prose line');
  ok(!/\b(used|in use|Resumes|connected|Connected|skills|Skills|Instructions|instructions|Ready|Set up later)\b/.test(t), 'no setup or use fact about another computer', t);
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/saved-both.json'), 'utf8'));
  const g = M.harnessGrid(data, { machineWord: 'computer', now: NOW });
  const otherCells = g.rows.map((r) => r.cells.c0).filter(Boolean);
  ok(otherCells.length && otherCells.every((c) => /^(Saved |No save there)/.test(c.text) && (c.quiet === '' || c.quiet === 'setup not known here')),
    'grid: another computer\'s cell is "Saved …" + "setup not known here", or "No save there"', otherCells);
  ok(/For other computers we only know what they saved — not their setup\./.test(text(P.harnessGridHtml(g))), 'grid: the honesty line under it');
}

// ── §3 the chat app ───────────────────────────────────────────────────────
console.log('\n§3 a chat app: on Home with its own word, never in the grid');
{
  const t = text(homeHtml(PRES, false));
  ok(/Claude app asked your notes 40 min ago · a chat app/.test(t), 'Home: "Claude app · asked your notes 40 min ago · a chat app"', t);
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/ready.json'), 'utf8'));
  data.tools.push({ id: 'claude-desktop', label: 'Claude app', kind: 'chat-app', use: { inUse: true, why: 'used', inUseNow: true } });
  const g = M.harnessGrid(data, { machineWord: 'computer', now: NOW });
  ok(!g.rows.some((r) => r.id === 'claude-desktop') && !/Claude app/.test(text(P.harnessGridHtml(g))), 'the grid never lists the Claude app (C-13)');
}

// ── §4 used / saved never swapped ─────────────────────────────────────────
console.log('\n§4 "used" means a call, "saved" a save — never swapped');
{
  const m = HM.presenceModel(PRES, { now: NOW });
  for (const c of m.chips) {
    const src = PRES.here.find((x) => x.id === c.id);
    if (/\bused\b/.test(c.line)) ok(src && src.kind === 'harness' && !!src.lastUsedAt, c.label + ': "used" stands on a call here (' + c.line + ')');
    ok(!/\bsaved\b/.test(c.line), c.label + ': a chip on this computer never says "saved" for a call');
  }
  for (const o of m.others) for (const s of o.saves) {
    const src = PRES.others.find((x) => x.name === o.name).saves.find((x) => x.label === s.label);
    ok(!!src && /^saved /.test(s.line) && !/\bused\b/.test(s.line), o.name + ' · ' + s.label + ': "saved" stands on a save');
  }
  ok(M.useWords({ lastUsedAt: null, lastSavedAt: '2026-12-04T08:00:00.000Z' }, NOW).startsWith('saved') && M.useWords({ lastUsedAt: '2026-12-04T08:00:00.000Z' }, NOW).startsWith('used'),
    'the grid\'s quiet word: a call says "used", only a save says "saved"');
}

// ── §5 untrusted names ────────────────────────────────────────────────────
console.log('\n§5 another computer\'s name is escaped everywhere');
{
  const evil = '<img src=x onerror=alert(1)>';
  const p = clone(PRES);
  p.others[0].name = evil;
  const h = homeHtml(p, true);
  ok(!/<img/.test(h) && h.includes('&lt;img src=x onerror=alert(1)&gt;'), 'Home presence escapes it');
  const c = clone(COMPUTERS);
  c.others[0].name = evil;
  const names = M.computerNameMap(c);
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/agents-setup/saved-both.json'), 'utf8'));
  const g = M.harnessGrid(data, { machineWord: 'computer', now: NOW, names });
  const gh = P.harnessGridHtml(g);
  ok(!/<img/.test(gh), 'the grid escapes a computer name');
  const r = M.sessionRow({ scope: 's', machine: 'talis-macbook-pro-acb035', headline: evil, savedAt: PRES.now }, { now: NOW, names });
  const sh = P.sessionsHtml({ recent: [r], total: 1, pro: false }) + P.sessionsHtml({ recent: [r], total: 1, pro: true });
  ok(!/<img/.test(sh), 'session rows escape a headline and a computer name (Simple and Pro)');
}

// ── §5b G13: Pro never shows a harness id under a session's title ──────────
console.log('\n§5b G13 — no harness id under a title');
{
  const rows = [{ id: 'a', title: 'Gallery map', scope: 'claude-code', harnessId: 'claude-code', harness: 'Claude Code', computer: 'Mac mini', savedAt: new Date().toISOString(), saves: 3 },
    { id: 'b', title: 'Labels', scope: 'main', harnessId: 'antigravity', harness: 'Antigravity', computer: 'Mac mini', savedAt: new Date().toISOString(), saves: 1 }];
  const pro = P.sessionsHtml({ recent: rows, total: 2, pro: true });
  const sc = [...pro.matchAll(/class="prj-sess-scope">([^<]*)</g)].map((m) => m[1]);
  ok(!/claude-code|antigravity/.test(pro.replace(/data-[a-z-]+="[^"]*"/g, '').replace(/id="[^"]*"/g, '')) && sc.length === 1 && /saved under the name “main”/.test(sc[0].replace(/&ldquo;|&#8220;/g, '“').replace(/&rdquo;|&#8221;/g, '”')),
    'a session named for its harness shows no id; another name is glossed', JSON.stringify(sc));
  // Gate: one visible definition of session / save / latest note, under the head, both modes.
  for (const pr of [false, true]) {
    const h = P.sessionsHtml({ recent: rows, total: 2, pro: pr });
    ok(/class="prj-sub prj-sess-def">A session is one agent harness’s work on this project\. Each save updates its note; the newest note is the latest note above\.</.test(h), 'the definition line is visible under Recent sessions (' + (pr ? 'Pro' : 'Simple') + ')');
  }
}

// ── §6 names (C-1): the contract's /api/computers ─────────────────────────
console.log('\n§6 friendly names from GET /api/computers');
{
  const names = M.computerNameMap(COMPUTERS);
  ok(names.here.name === 'Mac mini' && M.computerOfMachine('talis-macbook-pro-17d23c', names).name === 'MacBook Pro'
    && M.computerOfMachine('mac-17d23c', names).name === 'MacBook Pro', 'every machine id of a computer (both installs, the flapped host) → one name');
  ok(M.computerOfMachine('somehost-ffff00', names) === null && M.computerNameMap({ ok: false }) === null, 'unknown → null (the page keeps the host part)');
  ok(M.computerLabel('talis-mac-mini-f8d40a', names, 'x', { hereSuffix: true }) === 'Mac mini · this computer', 'the relay lane: "Mac mini · this computer"');
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + pass + '   Failed: ' + fail);
process.exit(fail ? 1 : 0);
