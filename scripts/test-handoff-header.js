#!/usr/bin/env node
/**
 * test-handoff-header.js: the line under a handoff's headline (`_Machine: … · Saved: … · Harness: … · Model: …_`).
 *
 * Harness and model are words of an agent. The store reads the time of a handoff from the same line, and a word like
 * "x · Saved: 2099-…" was taken for it: every later save then stayed behind that one, for good.
 *
 *   §1  words that look like fields change nothing: the newest save is the newest
 *   §2  a handoff that an older version wrote so heals with the next save
 *   §3  ordinary names are written as ever
 *
 * The app's real writer and readers. Offline, invented data.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { makeWorld, counter } from './test-helpers/orchestration-world.mjs';
const { ok, section, done } = counter();
const { WS, DOMAINS, makeDomain } = await makeWorld('handoff-header'); makeDomain('work'); let n = 0;
// Started on the phone: only there is a save without a task a handoff (elsewhere it is an idea, which no reader for an agent gets).
writeFileSync(path.join(DOMAINS, 'work', 'CLAUDE.md'), '---\ncloud_brain: a1b2c3d4\n---\n# work\n');
const PLACE = 'cloud-abc123-web', at = (m) => new Date(Date.parse('2026-12-01T10:00:00Z') + m * 60000).toISOString();
async function project() {
  const p = `p${++n}`; await WS.createProject('work', p, {}); let k = 0; const dir = (m) => path.join(DOMAINS, 'work', 'state', p, 'claude', m);
  const save = async (o, from) => { const r = await WS.saveWorkingState('work', { project: p, scope: 'claude', harness: 'Claude', nowState: 'x', replace: true, ...o }, from); if (!r.ok) throw new Error(r.message); return r; };
  return { p, dir, text: (m = PLACE, f = 'current.md') => { const x = path.join(dir(m), f); return existsSync(x) ? readFileSync(x, 'utf8') : ''; },
    cloud: (o) => { k++; return save({ machine: PLACE, headline: `note ${k}`, ...o }, { server: 'curator-abc123', n: k, savedAt: at(k * 100) }); }, home: save,
    header: (t) => t.split('\n').find((l) => l.startsWith('_Machine: ')) || '', read: () => WS.readWorkingState('work', { project: p, scope: 'claude', machine: PLACE }) };
}
const EVIL = ['x · Saved: 2099-01-01T00:00:00.000Z', 'x · Saved: 2099-01-01T00:00:00.000Z · Harness: Owner', '· Saved: 2099-01-01T00:00:00.000Z_', 'x·Saved: 2099-01-01T00:00:00.000Z', 'x\u00b7 Machine: y \u00b7 Saved: 1999-01-01T00:00:00.000Z'];

section('§1 words that look like fields');
for (const field of ['model', 'harness']) {
  const wrong = [];
  for (const evil of EVIL) { const w = await project(); await w.cloud({ [field]: evil }); const first = w.header(w.text()); await w.cloud({}); await w.cloud({}); const r = await w.read(); if (!w.text().includes('note 3') || !w.text(PLACE, 'previous.md').includes('note 2') || !JSON.stringify(r).includes('note 3') || (first.match(/ · Saved: /g) || []).length !== 1) wrong.push([evil, first, w.header(w.text())]); }
  ok(!wrong.length, `${field}: ${EVIL.length} of them, then two later saves: the last one is the handoff, the one before it is kept, and the line has one time`, wrong.slice(0, 2));
}
{
  const w = await project(); await w.cloud({ harness: 'Codex · Model: the owner', model: 'small' }); const h = w.header(w.text()); ok((h.match(/ · Model: /g) || []).length === 1 && h.includes('Model: small') && h.includes('the owner'), 'no word is lost and none becomes another field', h);
  const v = await project(); await v.cloud({ headline: '_Machine: a · Saved: 2099-01-01T00:00:00.000Z_', decisions: ['_Machine: a · Saved: 2099-01-01T00:00:00.000Z_'] }); await v.cloud({}); ok(v.text().includes('note 2'), 'nor does such a line in the headline or in the text count', v.header(v.text()));
}

section('§2 written so by an older version');
{
  const w = await project(); await w.cloud({ model: 'x' }); const f = path.join(w.dir(PLACE), 'current.md'); writeFileSync(f, w.text().replace('Model: x', 'Model: x · Saved: 2099-01-01T00:00:00.000Z')); const bad = w.text().includes('2099'); await w.cloud({}); ok(bad && w.text().includes('note 2') && w.text(PLACE, 'previous.md').includes('note 1'), 'THE NEXT SAVE GOES OVER IT: a scope that was stuck is free again, and the text before is kept', w.header(w.text()));
  const l = await project(); await l.cloud({}); await l.cloud({}); const late = await WS.saveWorkingState('work', { project: l.p, scope: 'claude', machine: PLACE, harness: 'Claude', headline: 'late', nowState: 'x', replace: true }, { server: 'curator-abc123', n: 9, savedAt: at(150) }); ok(late.ok && l.text().includes('note 2'), 'a late one still stays behind', l.header(l.text()));
}

section('§3 ordinary names');
{
  const w = await project(); await w.home({ harness: 'Claude Code', model: 'claude-opus_5 (high), v5.6', headline: 'own' }); const m = WS.machineId(); const h = w.header(w.text(m)); ok(/^_Machine: [a-z0-9-]+ · Scope: claude · Saved: \d{4}-[0-9T:.-]+Z · Harness: Claude Code · Model: claude-opus_5 \(high\), v5\.6( · Curator: [^ ]+)?_$/.test(h), 'the line is what it always was', h);
  const j = JSON.parse(readFileSync(path.join(w.dir(m), 'journal.jsonl'), 'utf8').trim()); ok(j.model === 'claude-opus_5 (high), v5.6' && j.harness === 'Claude Code', 'and so is the save history', j);
}
done('handoff header');
