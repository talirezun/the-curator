#!/usr/bin/env node
/**
 * test-project-proof.js — v4.19.0 (contract v4190 §10; findings F11, F14;
 * pictures 12, 12b, 12c). OFFLINE, the real view functions over real payloads.
 *
 * ONE function, projectProof (views/setup-step.js), answers "can this harness
 * continue this project here?" for every surface of the project page:
 *   can-continue  nothing missing, and it READ or SAVED the project here
 *   ready         nothing missing, neither yet: "Ready to start", never a need
 *   missing       a part is missing: that part's own word
 *
 *   §1 the state table · §2 one word on every surface · §3 a read never
 *   creates a need · §4 the drawers of 12b and 12c · §5 other computers
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let pass = 0; let fail = 0;
const ok = (c, label, detail) => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? '\n      ' + JSON.stringify(detail).slice(0, 700) : '')); } };
const HERE = path.dirname(fileURLToPath(import.meta.url));
const V = '../src/public/next/views/';
const M = await import(V + 'projects/model.js');
const P = await import(V + 'projects/page.js');
const SS = await import(V + 'setup-step.js');
const ST = await import('../src/public/next/shared/status.js');
ST.setVocabStrict?.(true);
const load = (n) => JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'agents-setup', n + '.json'), 'utf8'));
const ago = (min) => new Date(Date.now() - min * 60e3).toISOString();
const words = (h) => String(h).replace(/<svg[\s\S]*?<\/svg>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** The real ready payload with one harness that lacks nothing; `saved`/`read` as asked. */
function one({ saved = null, read = null, elsewhere = null, missing = null } = {}) {
  const d = load('ready');
  const t = JSON.parse(JSON.stringify(d.tools.find((x) => x.id === 'antigravity')));
  d.tools = [t]; d.toFix = []; d.physical = []; d.computers = []; delete d.assignedTools;
  t.use = { inUse: true, why: 'open', inUseNow: false, lastUsedAt: ago(1) };
  t.saved = saved !== null ? { state: 'ok', at: ago(saved), scope: t.id, machine: 'here', thisMachine: true, wrongScope: false }
    : elsewhere !== null ? { state: 'ok', at: ago(elsewhere), scope: t.id, machine: 'studio-mac', thisMachine: false, wrongScope: false } : { state: 'none', at: null };
  if (elsewhere !== null) d.physical = [{ thisComputer: false, name: 'Studio Mac', at: ago(elsewhere), installs: [{ primary: 'studio-mac', names: ['studio-mac'], thisComputer: false, saves: [{ at: ago(elsewhere), tool: t.id, scope: t.id, ownScope: true }] }] }];
  if (read !== null) t.readHereAt = ago(read);
  if (missing === 'mcp') t.parts.mcp = { state: 'none', word: 'not found' };
  if (missing === 'skills') t.parts.skills = { state: 'none', word: 'not installed' };
  if (missing === 'folder') { d.repo = null; t.parts.block = { state: 'not-checked', word: 'not checked' }; }
  return { d, t };
}
/** The word each surface of the project page says for that harness. */
function surfaces({ d, t }) {
  const row = M.harnessRow(t, d, {});
  const grid = M.harnessGrid(d, { machineWord: 'computer' });
  const table = M.stepsTableModel(d, { pro: true }).rows[0];
  const dm = M.harnessDrawerModel(t, d, { machineWord: 'computer' });
  return { state: M.harnessState(t, d), pick: M.harnessPicks(d, {})[0], cell: grid && grid.rows[0] ? grid.rows[0].cells.here : null, table: table.end, drawer: { kind: dm.kind, word: dm.word }, row, dm, needs: M.needsItems(d, { machineWord: 'computer' }) };
}

console.log('\n§1 the state table');
{
  const proof = (o) => { const x = one(o); const p = SS.projectProof(x.t, x.d); return p.state + '/' + p.by; };
  ok(proof({}) === 'ready/null', 'connected, skills, instructions, never read or saved: ready', proof({}));
  ok(proof({ read: 5 }) === 'can-continue/read', '★ a read is enough: can continue (F14)', proof({ read: 5 }));
  ok(proof({ saved: 20 }) === 'can-continue/save', 'a save is enough', proof({ saved: 20 }));
  ok(proof({ saved: 20, read: 5 }) === 'can-continue/read' && proof({ saved: 5, read: 20 }) === 'can-continue/save', 'both: the newer is said');
  ok(proof({ elsewhere: 60 }) === 'ready/null', 'saved on another computer only: ready here, nothing proven here');
  for (const m of ['mcp', 'skills', 'folder']) {
    ok(proof({ missing: m }) === 'missing/null' && proof({ missing: m, read: 5 }) === 'missing/read', m + ' missing: missing, with a read too', [proof({ missing: m }), proof({ missing: m, read: 5 })]);
  }
  const bad = one({}); bad.t.readHereAt = 'soon';
  ok(SS.projectProof(bad.t, bad.d).state === 'ready', 'a time that is none proves nothing');
}

console.log('\n§2 page, table, cell and drawer say the same word');
for (const [o, kind, word, sub] of [
  [{}, 'off', 'Ready to start', /^say “continue” in it$/],
  [{ elsewhere: 60 }, 'off', 'Ready to start', /^say “continue” in it$/],
  [{ read: 5 }, 'ready', 'Can continue', /^read the project 5 min ago$/],
  [{ saved: 20 }, 'ready', 'Can continue', /^saved 20 min ago$/],
]) {
  const s = surfaces(one(o)); const n = JSON.stringify(o);
  const all = [s.state, s.pick, { kind: s.cell.kind, word: s.cell.text }, s.table, s.drawer].map((x) => x.kind + ' ' + x.word);
  ok(all.every((x) => x === kind + ' ' + word), n + ': ' + word + ' on five surfaces', all);
  ok(sub.test(s.pick.sub) && sub.test(s.cell.quiet), n + ': the same line under it', [s.pick.sub, s.cell.quiet]);
  ok(s.needs.length === 0, n + ': never a need', s.needs.map((x) => x.reason));
}
{
  const seen = [];
  for (const f of ['ready', 'saved-only-elsewhere', 'skills-missing', 'folder-not-set', 'connection-missing-never-saved', 'block-file-absent', 'saved-both']) {
    const d = load(f);
    for (const t of d.tools) seen.push(M.harnessState(t, d).word);
    seen.push(words(P.harnessGridHtml(M.harnessGrid(d, { machineWord: 'computer' }))));
  }
  ok(!/Not here yet|No save yet|Has not saved|first save/i.test(seen.join(' ')), '★ over real payloads: “Not here yet”, “No save yet” and “first save” are gone', seen.filter((x) => /Not here yet|No save yet|Has not saved|first save/i.test(x)));
}

console.log('\n§3 a read never creates a need');
for (const m of ['mcp', 'skills', 'folder']) {
  const before = surfaces(one({ missing: m })); const after = surfaces(one({ missing: m, read: 5 }));
  ok(after.state.kind === before.state.kind && after.needs.length === before.needs.length && after.state.kind !== 'needs-you', m + ' missing, read once: as quiet as before (' + after.state.word + ')', [before.state, after.state]);
}

console.log('\n§4 the drawers of 12b and 12c');
{
  const a = surfaces(one({})).dm; const b = surfaces(one({ read: 5 })).dm; const c = surfaces(one({ saved: 20 })).dm;
  const body = (dm) => P.harnessDrawerBody({ ...dm });
  ok(a.line === 'Nothing to fix. Start it once on this computer.' && a.inPlace.start === true && /Already done/.test(words(body(a))) && /Connected on this computer/.test(words(body(a))) && /Up to date/.test(words(body(a))) && /Say “continue” in it\. Once it has read the project, it shows Can continue\./.test(words(body(a))), '12b: what is in place, and what starts it', words(body(a)));
  ok(b.line === 'It read the project 5 min ago.' && b.inPlace.start === false && /No save from here yet\. It saves when it has something to hand over\./.test(words(body(b))), '12c: it read the project; the missing save is one quiet sentence', [b.line, words(body(b))]);
  ok(!/No save from here yet/.test(words(body(c))), 'saved here: that sentence is gone');
  ok([a, b, c].every((m) => !/needs-you|◆/.test(body(m)) && !/data-viz="steps"/.test(body(m))), 'no amber mark and no to-do rail in any of them');
  const x = one({ missing: 'skills' }); const dm = M.harnessDrawerModel(x.t, x.d, { machineWord: 'computer' });
  ok(dm.inPlace === null && /data-viz="steps"/.test(P.harnessDrawerBody({ ...dm })), 'control: with a part missing the drawer keeps its steps');
  // A warning is never lost with the shorter drawer: what could not be read stands apart from what is done.
  const g = one({ read: 5 }); g.t.parts.skills = { state: 'cant-check', word: 'can’t check here' };
  const gb = words(P.harnessDrawerBody({ ...M.harnessDrawerModel(g.t, g.d, { machineWord: 'computer' }) }));
  ok(/Already done .*Not checked here .*Skills/.test(gb), 'a part that cannot be checked here is never under “Already done”', gb);
}

console.log('\n§5 other computers: only a save proves it there');
{
  const x = one({ elsewhere: 60 }); const g = M.harnessGrid(x.d, { machineWord: 'computer' });
  const c = g.rows[0].cells.c0;
  ok(c.kind === 'ready' && c.text === 'Can continue' && c.quiet === 'saved 1 hr ago', 'a save there: Can continue, and when', c);
  const y = one({ read: 5 }); y.d.physical = [{ thisComputer: false, name: 'Studio Mac', installs: [{ primary: 'studio-mac', names: ['studio-mac'], thisComputer: false, saves: [{ at: ago(9), tool: 'codex', scope: 'codex', ownScope: true }] }] }];
  const z = M.harnessGrid(y.d, { machineWord: 'computer' }).rows[0].cells.c0;
  ok(z.kind === 'off' && z.text === 'no save from there yet', 'none there: the plain fact, never amber', z);
}
console.log((fail ? '\n✗' : '\n✓') + ' test-project-proof: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
