#!/usr/bin/env node
/**
 * test-opencode-write.js — OFFLINE. v4.17.1 (owner findings A1–A3, A15): OpenCode
 * is connected by writing its settings DIRECTLY (setup-install/opencode-write.js),
 * never through `opencode mcp add`, on the owner's REAL configuration shapes
 * (scripts/fixtures/opencode-real/, copied from his MacBook 2026-12-13, secrets
 * and names scrubbed) and the Windows shape of his PC (no config file at all).
 *
 *   §1 the MacBook pair (.json with the vendor command's stray `mcp.servers.my-curator`
 *      and a flat agentlink, .jsonc with flat servers holding a secret env value):
 *      ONE entry goes into .jsonc (the file OpenCode merges last), the stray comes out
 *      of .json, every other byte of both files is kept, the secret value is never
 *      in a preview, and OpenCode's merge resolves exactly the planned entry
 *   §2 Undo puts BOTH files back byte for byte (A3: every file a write can touch)
 *   §3 Windows shape (no file): created, checked like any other write (A2), Undo deletes it
 *   §4 comments and trailing commas survive; a file OpenCode could not read is never touched
 *   §5 idempotent: a second Connect changes nothing; the flat (older) shape is moved
 *   §6 A2: the harness's own answer decides — a fake `opencode debug config` that does
 *      not show the entry makes the row `not_seen` (never "done"), one that does → seen
 *      by the harness; the 2.x document list and the 1.x merged object are both read
 *   §7 the vendor command is never run for OpenCode (a planted `opencode` binary is untouched)
 *   and the real home is untouched.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, chmodSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { makeWorld, snapshotReal, realHomeProblems, counter, fakeBin } from './test-helpers/setup-install-world.js';

const REAL = snapshotReal();
const W = makeWorld('opencode');
const { ok, eq, section, done } = counter();

const MI = await import('../src/brain/mcp-install.js');
MI.__setLaunchExists(() => true);
const { planSetup } = await import('../src/brain/setup-install/plan.js');
const { applySetup, planUndo, executeUndo } = await import('../src/brain/setup-install/execute.js');
const OW = await import('../src/brain/setup-install/opencode-write.js');
const SEEN = await import('../src/brain/setup-install/seen.js');

const sha = (p) => (existsSync(p) ? createHash('sha256').update(readFileSync(p)).digest('hex') : 'absent');
const HOME = W.HOME;
const DIR = path.join(HOME, '.config', 'opencode');
const J = path.join(DIR, 'opencode.json');
const C = path.join(DIR, 'opencode.jsonc');
const LAUNCH = { command: path.join(HOME, 'Library', 'Application Support', 'The Curator', 'bin', 'my-curator-mcp'), args: [] };
const FIX = new URL('./fixtures/opencode-real/', import.meta.url);
const fixture = (n) => readFileSync(new URL(n, FIX), 'utf8').split('/Users/owner').join(HOME);
const input = (o = {}) => ({ harnesses: ['opencode'], role: 'knowledge', parts: ['mcp'], platform: 'darwin', home: HOME, env: {}, launch: LAUNCH, detected: { opencode: true }, ...o });
const parse = (p) => OW.parseJsonc(readFileSync(p, 'utf8'));
const resolved = () => OW.resolvedEntry([J, C].filter(existsSync).map((p) => ({ name: path.basename(p), doc: parse(p) })));
async function connect(o = {}, ctx = {}) {
  const preview = planSetup(input(o));
  const res = await applySetup(input(o), ctx, { expectBasis: preview.basis });
  return { preview, res };
}
function reset(json, jsonc) {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  if (json !== null) writeFileSync(J, json);
  if (jsonc !== null) writeFileSync(C, jsonc);
}

// ── §1 ────────────────────────────────────────────────────────────────────
section('§1 — the owner\'s MacBook pair: one entry, in the file OpenCode merges last; the stray goes');
reset(fixture('macbook-opencode.json'), fixture('macbook-opencode.jsonc'));
const before = { j: sha(J), c: sha(C), jText: readFileSync(J, 'utf8'), cText: readFileSync(C, 'utf8') };
{
  const { preview, res } = await connect();
  const mcp = preview.items.filter((i) => i.part === 'mcp');
  eq('two items: the .jsonc target and the .json stray', mcp.map((i) => [i.id, i.method, i.action, i.fileName]), [['mcp:opencode', 'opencode-merge', 'add', 'opencode.jsonc'], ['mcp:opencode:stray', 'opencode-merge', 'update', 'opencode.json']]);
  ok('the preview never carries the secret env value', !JSON.stringify(preview).includes('SCRUBBED-SECRET-VALUE'));
  ok('the stray row says it takes an old entry out (Simple words)', /take out an old My Curator entry/.test(mcp[1].words.simple));
  ok('applied', res.ok && res.runId);
  const rows = res.results.filter((r) => r.part === 'mcp');
  eq('outcomes: both files written', rows.map((r) => r.outcome), ['written', 'written']);
  const c = parse(C);
  eq('.jsonc: mcp.servers["my-curator"] is the planned entry (docs shape, no enabled)', c.mcp.servers['my-curator'], { type: 'local', command: [LAUNCH.command] });
  ok('.jsonc: the person\'s servers and the secret are byte-kept', readFileSync(C, 'utf8').includes('"HARBORTRAVELS_API_KEY": "SCRUBBED-SECRET-VALUE"') && c.mcp['bay-travel'] && c.mcp.openrouter && c.provider.lmstudio);
  const j = parse(J);
  ok('.json: no my-curator in either shape any more', !(j.mcp.servers && j.mcp.servers['my-curator']) && !j.mcp['my-curator']);
  ok('.json: agentlink untouched', JSON.stringify(j.mcp.agentlink) === JSON.stringify(OW.parseJsonc(before.jText).mcp.agentlink));
  ok('.jsonc: every line of the old file is still there, in order', (() => { const now = readFileSync(C, 'utf8'); let at = 0; for (const l of before.cText.split('\n')) { const k = now.indexOf(l, at); if (k < 0) return false; at = k; } return true; })());
  ok('OpenCode\'s merge resolves exactly the planned entry', OW.entryMatches(resolved(), LAUNCH));
  eq('the harness check ran and saw it (by the file: no CLI here)', [rows[0].seen, rows[0].seenBy], [true, 'file']);
  ok('the stray row carries no seen flag (not a connection of its own)', rows[1].seen === undefined);
  ok('restart is asked once, for OpenCode', Array.isArray(res.restart) && res.restart.length === 1 && res.restart[0].harness === 'opencode');

  // ── §2 ────────────────────────────────────────────────────────────────
  section('§2 — Undo puts back every file the write touched');
  const u = planUndo(res.runId, { platform: 'darwin', home: HOME });
  ok('Undo is offered, all-or-nothing, for both files', u.ok && u.items.length === 2 && u.items.every((x) => x.action === 'restore'));
  const back = await executeUndo(res.runId, { platform: 'darwin', home: HOME }, { expectBasis: u.basis });
  ok('Undo ran completely', back.ok && back.complete);
  eq('both files are byte-identical to before', [sha(J), sha(C)], [before.j, before.c]);
}

// ── §3 ────────────────────────────────────────────────────────────────────
section('§3 — the Windows shape (no settings file): created, checked, and Undo deletes it');
{
  reset(null, null);
  const { preview, res } = await connect();
  const it = preview.items.find((i) => i.id === 'mcp:opencode');
  eq('one item: create opencode.json', [it.action, it.fileName, preview.items.filter((i) => i.part === 'mcp').length], ['add', 'opencode.json', 1]);
  const row = res.results.find((r) => r.id === 'mcp:opencode');
  eq('outcome created, and checked like any other write (A2)', [row.outcome, row.seen, row.seenBy], ['created', true, 'file']);
  ok('the new file carries the schema and the entry', parse(J).$schema === OW.SCHEMA_URL && OW.entryMatches(parse(J).mcp.servers['my-curator'], LAUNCH));
  const u = planUndo(res.runId, { platform: 'darwin', home: HOME });
  ok('Undo of a created file is removing it', u.ok && u.items.length === 1 && u.items[0].action === 'remove');
  await executeUndo(res.runId, { platform: 'darwin', home: HOME }, { expectBasis: u.basis });
  ok('the file is gone again', !existsSync(J));
  reset(null, null);
  const nd = planSetup(input({ detected: {} }));
  eq('OpenCode not on this computer: no file is created', nd.items[0].reason, 'not_detected');
  // The Windows path itself (pure): %USERPROFILE%\.config\opencode\opencode.json
  const winIo = { lstat: () => { throw Object.assign(new Error('x'), { code: 'ENOENT' }); }, readFile: () => { throw new Error('x'); } };
  const wp = planSetup({ ...input(), platform: 'win32', home: 'C:\\Users\\talir', env: { APPDATA: 'C:\\Users\\talir\\AppData\\Roaming' }, io: winIo, launch: { command: 'C:\\Users\\talir\\AppData\\Local\\Programs\\The Curator\\The Curator.exe', args: ['C:\\Users\\talir\\AppData\\Local\\Programs\\The Curator\\resources\\app\\mcp\\server.js'], env: { ELECTRON_RUN_AS_NODE: '1' } } });
  const wi = wp.items.find((i) => i.id === 'mcp:opencode');
  eq('Windows: created at %USERPROFILE%\\.config\\opencode\\opencode.json', [wi.action, wi.display], ['add', '%USERPROFILE%\\.config\\opencode\\opencode.json']);
  const wdoc = JSON.parse(wi._next.toString('utf8'));
  eq('Windows: the entry carries ELECTRON_RUN_AS_NODE under `environment`', wdoc.mcp.servers['my-curator'].environment, { ELECTRON_RUN_AS_NODE: '1' });
}

// ── §4 ────────────────────────────────────────────────────────────────────
section('§4 — comments and trailing commas survive; an unreadable file is never touched');
{
  const commented = '// my OpenCode\n{\n  "mcp": {\n    // travel\n    "mv": { "type": "local", "command": ["/n"], "enabled": true, },\n  },\n  "theme": "dark", // keep\n}\n';
  reset(null, commented);
  const { res } = await connect();
  const now = readFileSync(C, 'utf8');
  ok('applied', res.ok);
  ok('every comment is still there', now.includes('// my OpenCode') && now.includes('// travel') && now.includes('// keep'));
  ok('the entry is in, under mcp.servers', OW.entryMatches(OW.parseJsonc(now).mcp.servers['my-curator'], LAUNCH));
  const broken = '{ "mcp": { "x": [1, 2 }';
  reset('{"a":1}\n', broken);
  const b0 = [sha(J), sha(C)];
  const p = planSetup(input());
  eq('a .jsonc OpenCode cannot read: refused invalid_json', [p.items[0].action, p.items[0].reason], ['refuse', 'invalid_json']);
  await applySetup(input(), {}, { expectBasis: p.basis });
  eq('…and neither file changed', [sha(J), sha(C)], b0);
}

// ── §5 ────────────────────────────────────────────────────────────────────
section('§5 — idempotent; the older flat shape is moved to the documented one');
{
  reset(fixture('macbook-opencode.json'), fixture('macbook-opencode.jsonc'));
  await connect();
  const s1 = [sha(J), sha(C)];
  const p = planSetup(input());
  eq('a second Connect: one item, nothing to do', p.items.filter((i) => i.part === 'mcp').map((i) => i.action), ['none']);
  const { res } = await connect();
  eq('…and no file changes', [sha(J), sha(C)], s1);
  eq('…and the unchanged entry is still checked (seen)', res.results[0].seen, true);
  reset(`{\n  "mcp": {\n    "my-curator": { "type": "local", "command": ["/old"], "enabled": true, "timeout": 9000 }\n  }\n}\n`, null);
  const { res: r2 } = await connect();
  const d = parse(J);
  ok('flat my-curator gone, servers entry in, the person\'s own timeout kept', !d.mcp['my-curator'] && d.mcp.servers['my-curator'].timeout === 9000 && OW.entryMatches(d.mcp.servers['my-curator'], LAUNCH));
  ok('applied as an update', r2.results[0].outcome === 'written');
}

// ── §6 ────────────────────────────────────────────────────────────────────
section('§6 — A2: the harness\'s own answer decides; never "done" unless it sees it');
{
  // 2.x prints documents in load order; 1.x the merged object.
  const doc2 = [{ type: 'document', path: J, info: { mcp: { servers: { 'my-curator': { type: 'local', command: ['/x'] } } } } }, { type: 'document', path: C, info: { mcp: { 'my-curator': { type: 'local', command: ['/y'] } } } }, { type: 'directory', path: DIR }];
  eq('2.x documents: the later file wins', SEEN.openCodeEntryFromDebug(doc2).command, ['/y']);
  eq('1.x merged object: read flat', SEEN.openCodeEntryFromDebug({ mcp: { 'my-curator': { command: ['/z'] } } }).command, ['/z']);
  eq('neither names it: absent', SEEN.openCodeEntryFromDebug([{ type: 'document', info: { mcp: {} } }]), undefined);
  eq('a log line before the JSON is skipped', SEEN.firstJson('timestamp=x level=INFO {weird}\n[{"type":"document","info":{}}]').ok, true);

  reset(null, null);
  // A fake OpenCode that does NOT see the entry (prints an empty document list).
  const blind = fakeBin(W.BIN, 'opencode-blind', `case "$1" in --version) echo "opencode v2.4.2";; debug) echo '[{"type":"directory","path":"x"}]';; *) exit 3;; esac`);
  const p = planSetup(input());
  const res = await applySetup(input(), { seenBins: { opencode: blind }, seenVersions: { opencode: '2.4.2' } }, { expectBasis: p.basis });
  const row = res.results.find((r) => r.id === 'mcp:opencode');
  eq('written, but OpenCode does not show it: not_seen, by the harness', [row.outcome, row.seen, row.seenBy, row.reason], ['created', false, 'harness', 'not_seen']);
  ok('its words say it is not connected (Simple)', /not connected/.test(row.words.simple));
  ok('argv was `debug config --standalone` (never mcp list)', readFileSync(`${blind}.argv`, 'utf8').trim().split('\n').join(' ') === 'debug config --standalone');
  ok('Undo still removes what was written', planUndo(res.runId, { platform: 'darwin', home: HOME }).ok);
  const { connectedOf, runDone } = await import('../src/routes/setup-connect.js');
  eq('the route: OpenCode is NOT connected, and the run is not done (A13)', [connectedOf(res.results).opencode, runDone(res.results)], [false, false]);

  reset(null, null);
  const sees = fakeBin(W.BIN, 'opencode-sees', `case "$1" in debug) cat "${J}" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const i=JSON.parse(s);process.stdout.write("log line\\n"+JSON.stringify([{type:"document",path:"x",info:i}]))})';; *) exit 3;; esac`);
  const p2 = planSetup(input());
  const r2 = await applySetup(input(), { seenBins: { opencode: sees }, seenVersions: { opencode: '2.4.2' } }, { expectBasis: p2.basis });
  const row2 = r2.results.find((r) => r.id === 'mcp:opencode');
  eq('OpenCode\'s own reading shows it: seen by the harness', [row2.seen, row2.seenBy, row2.reason], [true, 'harness', null]);
  eq('the route: connected, done', [connectedOf(r2.results).opencode, runDone(r2.results)], [true, true]);
}

// ── §7 ────────────────────────────────────────────────────────────────────
section('§7 — OpenCode\'s vendor command is never run');
{
  reset(fixture('macbook-opencode.json'), null);
  const vendor = fakeBin(W.BIN, 'opencode', 'exit 0');
  const p = planSetup(input({ clis: { byBin: { opencode: vendor } }, capability: { opencode: { chosen: vendor, version: '2.4.2', why: 'only-one' } } }));
  ok('no vendor-cli item for OpenCode', p.items.every((i) => i.method !== 'vendor-cli'));
  await applySetup(input({ clis: { byBin: { opencode: vendor } } }), { seenBins: {} }, { expectBasis: p.basis });
  ok('the planted opencode binary was never started', !existsSync(`${vendor}.argv`));
  ok('the target (.json, the only file) holds one entry under servers', OW.entryMatches(parse(J).mcp.servers['my-curator'], LAUNCH) && !parse(J).mcp['my-curator']);
}

section('the real home');
eq('the real home is untouched', realHomeProblems(REAL), []);
done('test-opencode-write');
