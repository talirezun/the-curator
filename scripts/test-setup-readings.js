#!/usr/bin/env node
/**
 * test-setup-readings.js — OFFLINE (v4.19.0). A project's kept setup result
 * (src/brain/setup-readings.js) is written when the RESULT changed, not every
 * time it is checked (about 26 KB a project, 315 KB a page load before).
 *
 * The risk of not writing is a wrong TIME, so that is what is proven: the app
 * that checked says the newest time; after a relaunch it is never newer than
 * the truth and at most 15 minutes older; a result checked for 40 days without
 * a change is still served and never pruned; one nobody checks still expires.
 * Every time is a number handed in; every "not written" is the file's own
 * inode, size and mtime.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const UD = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-readings-'));
process.on('exit', () => { try { fs.rmSync(UD, { recursive: true, force: true }); } catch { /* */ } });
process.env.CURATOR_TEST_USER_DATA_DIR = UD;
const R = await import('../src/brain/setup-readings.js');
const { getSetupReadingsDir } = await import('../src/brain/paths.js');

let pass = 0; let fail = 0;
const ok = (c, name, d) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : ' :: ' + JSON.stringify(d))); } };
const MIN = 60_000; const DAY = 86_400_000;
const T0 = Date.parse('2026-12-15T08:00:00.000Z');
const iso = (t) => new Date(t).toISOString();
const result = (t, word = 'ready') => ({ ok: true, checkedAt: iso(t), tools: [{ id: 'codex', state: word, diff: ['private words'] }] });
const files = () => { try { return fs.readdirSync(getSetupReadingsDir()).sort(); } catch { return []; } };
const json = () => path.join(getSetupReadingsDir(), files().find((n) => n.endsWith('.json')));
const at = () => files().filter((n) => n.endsWith('.at'));
const stamp = () => { const s = fs.statSync(json(), { bigint: true }); return `${s.ino}:${s.size}:${s.mtimeNs}`; };
const keep = (t, word) => R.keepSetupReading('work', 'app', result(t, word), t);
const last = (t) => R.lastSetupReading('work', 'app', t);

console.log('\n§1 the same result is not written again, and its time is still right');
ok(await keep(T0) === true && files().length === 1, 'the first check writes the reading');
const s0 = stamp();
for (let i = 1; i <= 10; i++) await keep(T0 + i * MIN);
ok(stamp() === s0 && files().length === 1, 'ten more checks in ten minutes with the same result: nothing written');
let l = await last(T0 + 10 * MIN);
ok(l && l.keptAt === iso(T0 + 10 * MIN) && l.reading.checkedAt === iso(T0 + 10 * MIN), 'the app says the newest check, not the first', l && [l.keptAt, l.reading.checkedAt]);
ok(l.reading.tools[0].state === 'ready' && !('diff' in l.reading.tools[0]), 'and the result, without the person\'s own text');
R.__forgetSetupTimesForTest();
l = await last(T0 + 11 * MIN);
ok(l && l.keptAt === iso(T0), 'after a relaunch: the time on disk — older than the truth, never newer', l && l.keptAt);

console.log('\n§2 the time on disk follows, in its own small file');
await keep(T0 + 16 * MIN);
ok(stamp() === s0 && at().length === 1, 'the time on disk is 16 minutes behind: only the small time file is written', files());
const atFile = path.join(getSetupReadingsDir(), at()[0]);
ok(fs.statSync(atFile).size < 250, `the time file is ${fs.statSync(atFile).size} bytes`);
R.__forgetSetupTimesForTest();
l = await last(T0 + 17 * MIN);
ok(l && l.keptAt === iso(T0 + 16 * MIN) && l.reading.checkedAt === iso(T0 + 16 * MIN), 'after a relaunch the newer time is read', l && l.keptAt);
await keep(T0 + 20 * MIN);
const timeBytes = fs.readFileSync(atFile, 'utf8');
await keep(T0 + 25 * MIN);
ok(fs.readFileSync(atFile, 'utf8') === timeBytes && timeBytes.includes(iso(T0 + 16 * MIN)), 'within the 15 minutes the time file is not written either');

console.log('\n§3 a changed result is written at once');
await keep(T0 + 30 * MIN, 'old');
ok(stamp() !== s0 && at().length === 0, 'a different result: the reading is written, the old time file is gone', files());
R.__forgetSetupTimesForTest();
l = await last(T0 + 31 * MIN);
ok(l.reading.tools[0].state === 'old' && l.keptAt === iso(T0 + 30 * MIN), 'and it is what a relaunch reads', l);
fs.writeFileSync(atFile, timeBytes.replace(iso(T0 + 16 * MIN), iso(T0 + 5 * DAY)));
ok((await last(T0 + 31 * MIN)).keptAt === iso(T0 + 30 * MIN), 'a time file that belongs to ANOTHER result is ignored');
fs.rmSync(atFile);

console.log('\n§4 what is on disk decides, not what this process remembers');
fs.rmSync(json());
await keep(T0 + 32 * MIN, 'old');
ok(files().length === 1 && (await last(T0 + 32 * MIN)).reading.tools[0].state === 'old', 'the file was removed: the same result is written again');
const b = JSON.parse(fs.readFileSync(json(), 'utf8')); b.reading.tools[0].state = 'by-another-copy';
fs.writeFileSync(json(), JSON.stringify(b));
await keep(T0 + 33 * MIN, 'old');
ok((await last(T0 + 33 * MIN)).reading.tools[0].state === 'old', 'another copy of the app wrote something else: this check is written');
await keep(T0 - 2 * DAY, 'old');
R.__forgetSetupTimesForTest();
ok((await last(T0)).keptAt === iso(T0 - 2 * DAY), 'the clock was set back: a time in the future never stands');

console.log('\n§5 age');
let t = T0;
for (let i = 0; i < 8; i++) { t += 5 * DAY; await keep(t, 'old'); R.__forgetSetupTimesForTest(); }
ok(JSON.parse(fs.readFileSync(json(), 'utf8')).keptAt === iso(T0 - 2 * DAY), 'CONTROL: 40 days of the same result, and the reading itself was never rewritten');
ok(await last(t) !== null && await R.pruneSetupReadings(t) === 0, 'it is still served, and pruning leaves it');
ok(await last(t + 31 * DAY) === null, 'nobody checked for 31 days: not served');
ok(await R.pruneSetupReadings(t + 31 * DAY) === 1 && files().length === 0, 'and pruned, with its time file', files());
await keep(T0); await keep(T0 + 16 * MIN);
ok(files().length === 2 && await R.forgetSetupReading('work', 'app') && files().length === 0, 'a deleted project\'s reading and time are both forgotten', files());

console.log('\n§6 asking GitHub again is not a new result');
// The same fact stands in every `sync` of a reading (the project's, each computer's).
const asked = (t, gh, files = []) => { const sync = { incoming: gh === null ? null : files, incomingCheckedAt: gh === null ? null : iso(gh) }; return { ...result(t), sync, computers: [{ sync }] }; };
const keepGh = (t, gh, f) => R.keepSetupReading('work', 'app', asked(t, gh, f), t);
await keepGh(T0, T0); const g0 = stamp();
for (let i = 1; i <= 12; i++) await keepGh(T0 + i * 10 * MIN, T0 + i * 10 * MIN);
ok(stamp() === g0, 'two hours of checks of GitHub with the same answer: the reading is not written');
l = await last(T0 + 121 * MIN);
ok(l.reading.sync.incomingCheckedAt === iso(T0 + 120 * MIN) && l.reading.computers[0].sync.incomingCheckedAt === iso(T0 + 120 * MIN), 'the app says the newest check of GitHub, everywhere in the reading', l.reading);
R.__forgetSetupTimesForTest();
l = await last(T0 + 121 * MIN);
ok(Date.parse(l.reading.sync.incomingCheckedAt) <= T0 + 120 * MIN && Date.parse(l.reading.sync.incomingCheckedAt) >= T0 + 105 * MIN, 'after a relaunch: at most 15 minutes older, never newer', l.reading.sync);
await keepGh(T0 + 130 * MIN, T0 + 130 * MIN, ['work/state/app/codex/x-111111/current.md']);
ok(stamp() !== g0, 'CONTROL: a handoff that waits on GitHub is a new result, written at once');
const g1 = stamp(); await keepGh(T0 + 140 * MIN, null);
ok(stamp() !== g1 && (await last(T0 + 140 * MIN)).reading.sync.incomingCheckedAt === null, 'CONTROL: "not asked" is not "asked"');

console.log('\nF60: a reading an older version kept is not drawn again');
const T9 = T0 + 200 * MIN;
await keep(T9);
const old = JSON.parse(fs.readFileSync(json(), 'utf8'));
fs.writeFileSync(json(), JSON.stringify({ ...old, format: 1 }));
ok(await last(T9 + MIN) === null, 'it could still say "another copy" of one folder: the page waits for the check');
await keep(T9 + 2 * MIN);
ok((await last(T9 + 2 * MIN)) !== null && JSON.parse(fs.readFileSync(json(), 'utf8')).format === old.format, 'and the first check, also one with the same result, replaces it');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
