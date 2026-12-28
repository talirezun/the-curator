#!/usr/bin/env node
/**
 * test-cloud-ledger.js: src/brain/cloud-ledger.js, what became of each save, and up to which number the server may let go.
 *
 *   §1  the file: pure, never throws while reading
 *   §2  a line: whole or refused
 *   §3  reading what other computers and a merge left
 *   §4  the kept lines, and the owner's press that deletes them
 *   §5  the number: every save up to it, or not
 *   §6  a dumb cross-check by chance, and speed
 *
 * Offline, invented data.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
const ok = (c, name, detail) => { if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); } };
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.message)); done(); });
const { deletedTexts } = await import('./test-helpers/gone-lines.mjs').catch(() => ({}));
let M = null;
try { M = await import('../src/brain/cloud-ledger.js'); } catch (err) { ok(false, 'src/brain/cloud-ledger.js can be loaded', err.message.split('\n')[0]); done(); }

const S = 'curator-abc123';
const sha = (n) => n.toString(16).padStart(64, '0');
const rec = (n, o = {}) => ({ server: S, n, sha: sha(n), at: '2026-12-20T10:00:00.000Z', made: '2026-12-22T08:00:00.000Z', app: 'claude', brain: 'deadbeef', state: 'made', files: [`acme/wiki/concepts/p${n}.md`], kept: 0, ...o });
const L = (...ns) => ns.map((n) => M.ledgerLine(typeof n === 'number' ? rec(n) : rec(n.n, n))).join('');
/** Kept lines of the try `rec` speaks of. `made` is needed since the fourth repair: a set without a name could stand in for a named one. */
const KL = (save, lines) => M.keptLines({ made: rec(1).made, ...save }, lines);
const left = (k, t = 'words') => Array.from({ length: k }, (_, i) => ({ field: 'summary_content', line: i + 1, text: `${t} ${i}` }));
/** What a caller hands in when all is well: every path the ledgers name is on GitHub, nothing was held back. */
const pathsOf = (ledgers) => (Array.isArray(ledgers) ? ledgers : []).flatMap((t) => [...String(t).matchAll(/"files":(\[[^\]]*\])/g)].flatMap((m) => { try { return JSON.parse(m[1]); } catch { return []; } }));
const all = (main) => ({ onGitHub: pathsOf(main && main.ledgers), notSent: [], ...main });
const T = (main) => M.throughOf(all(main), S);
const throws = (f) => { try { f(); return false; } catch { return true; } };

section('§1 the file');
{
  const code = readFileSync(path.join(ROOT, 'src/brain/cloud-ledger.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/\bimport\b|Date\.now|new\s+Date|\bconsole\b|\bprocess\b/.test(code), 'pure: no import, no clock, nothing printed');
  let calm = true;
  for (const v of [null, undefined, 5, '', '{', '[]', 'null', '{"v":1}', '\u0000']) { try { M.readLedger(v); M.readKept(v); deletedTexts(v, 'x'); if (T({ ledgers: [v], kept: [v] }) !== 0) calm = false; } catch { calm = false; } }
  ok(calm && M.throughOf({}, S) === 0 && M.throughOf(undefined, S) === 0, 'reading never throws; from nothing usable the number is 0');
}

section('§2 a line');
{
  const t = L(1);
  ok(t.endsWith('\n') && t.indexOf('\n') === t.length - 1 && M.readLedger(t).lines.length === 1 && Object.entries(rec(1)).every(([k, v]) => JSON.stringify(M.readLedger(t).lines[0][k]) === JSON.stringify(v)), 'one line, read back as it was');
  ok(M.readLedger(L({ n: 2, why: 'a\nb\u2028c' })).lines[0].why === 'a\nb\u2028c', 'a reason with line breaks stays one line');
  const wrong = [{ n: 0 }, { n: 1.5 }, { n: '1' }, { n: 2 ** 60 }, { sha: '' }, { sha: 'abc' }, { sha: undefined }, { server: '' }, { state: 'done' }, { state: undefined }, { kept: -1 }, { kept: '2' }, { files: 'x' }, { files: ['a', ''] }, { at: null }, { made: undefined }, { brain: '' }];
  ok(wrong.every((o) => throws(() => M.ledgerLine({ ...rec(1), ...o }))), 'a line that is not complete is never made', wrong.filter((o) => !throws(() => M.ledgerLine({ ...rec(1), ...o }))));
  // Until issue 22, point 5, a line without any place counted in every state. The server then let a text go that stood nowhere.
  const whole = [KL({ server: S, n: 1 }, left(2))];
  ok(['made', 'left', 'waits', 'by-setting'].every((state) => T({ ledgers: [L({ n: 1, state, files: [], kept: 2 })], kept: whole }) === 1) && T({ ledgers: [L({ n: 1, state: 'deleted', files: [] })] }) === 1, 'the five ways a save can end, each of them counts when its text stands somewhere or the owner deleted it');
}

section('§3 what others left');
{
  // The number −1 left save 1 proven until the fourth repair: a line that does not say which save it is about was passed over.
  const r = M.readLedger(`\ufeff${L(1).replace('\n', '\r\n')}\r\n<<<<<<< HEAD\n${L(2).slice(0, 40)}\n${L(3)}`);
  ok(r.lines.map((l) => l.n).join() === '1,3' && r.bad === 2, 'Windows line ends, a mark at the start, an empty line; what cannot be read is counted, not guessed', [r.lines.map((l) => l.n), r.bad]);
  ok(M.readLedger(L(1).trimEnd()).lines.length === 1, 'the last line without its end');
  const newer = JSON.stringify({ ...JSON.parse(L(2)), state: 'some-new-word' }) + '\n' + JSON.stringify({ ...JSON.parse(L(3)), v: 2 });
  ok(T({ ledgers: [L(1) + newer] }) === 1 && [-1, 0, 2.5].every((n) => T({ ledgers: [L(1) + JSON.stringify({ ...JSON.parse(L(2)), n })] }) === 0), 'a state or a form that is not known here proves nothing; a number no save can have could be about any');
  ok(T({ ledgers: [L(1) + JSON.stringify({ ...JSON.parse(L(2)), more: { x: 1 } })] }) === 2, 'one more field does no harm');
}

section('§4 the kept lines');
{
  const k = KL({ server: S, n: 4 }, [{ field: 'a', line: 3, text: 'x\ny \u2028' }, { field: 'b', line: 1, text: '' }]); const r = M.readKept(k);
  ok(k.split('\n').length === 3 && r.lines.length === 2 && r.lines[0].text === 'x\ny \u2028' && r.lines[0].field === 'a' && r.lines[0].line === 3 && r.lines[0].n === 4 && r.bad === 0, 'each with its place, read back sign by sign', r.lines);
  ok(KL({ server: S, n: 4 }, []) === '' && throws(() => KL({ server: S, n: 4 }, [...left(1), { field: 'a', line: 1 }])) && throws(() => KL({ server: S }, left(1))), 'nothing left out, nothing written; a line without its text is never made');
  const all = KL({ server: S, n: 1 }, left(3, 'secret')) + KL({ server: S, n: 2 }, left(1, 'secret')) + KL({ server: 'curator-ffffff', n: 1 }, left(2, 'secret'));
  const gone = deletedTexts(all, '2026-12-24T00:00:00.000Z');
  ok(!gone.includes('secret') && M.readKept(gone).bad === 0 && gone.length < all.length, 'the owner deletes the left-out texts: no word of them stays');
  const led = L({ n: 1, kept: 3 }, { n: 2, kept: 1 });
  ok(T({ ledgers: [led], kept: [all] }) === 2 && T({ ledgers: [led], kept: [gone] }) === 2 && T({ ledgers: [led], kept: [deletedTexts(gone, 'later')] }) === 2, 'the number is the same after it, also when he presses twice');
  // As the app wrote it before this version stopped writing such lines: another computer may have one in its kept file.
  const written = '{"v":1,"server":"curator-abc123","n":1,"gone":2,"at":"2026-12-24T00:00:00.000Z","sets":[{"made":"T2","set":"82a79185be7b9126","of":2,"there":2}],"mark":"9bb9adfccaa9d0e6"}\n', two = L({ n: 1, made: 'T2', kept: 2 });
  ok(M.readKept(written).lines[0]?.gone === 2 && M.readKept(written).bad === 0 && T({ ledgers: [two], kept: [written] }) === 1 && T({ ledgers: [two], kept: [written.replace('"there":2', '"there":1')] }) === 0, 'a line about deleted texts from another version is still read, and a damaged one proves nothing');
  const more = led + L({ n: 3, kept: 2 });
  ok(T({ ledgers: [more], kept: [gone + KL({ server: S, n: 3 }, left(2))] }) === 3 && T({ ledgers: [more], kept: [gone] }) === 2, 'saves after it need their own lines again');
}

section('§5 the number');
{
  ok(T({ ledgers: [L(1, 2, 3)] }) === 3 && T({ ledgers: [L(3, 1, 2)] }) === 3, 'three saves, in any order');
  ok(T({ ledgers: [L(1, 2, 4, 5)] }) === 2 && T({ ledgers: [L(2, 3)] }) === 0, 'never over a hole');
  ok(T({ ledgers: [L(1, 4), L(2, 3), L(5)] }) === 5, 'over the ledgers of several computers together');
  ok(T({ ledgers: [L(1) + L({ n: 2, server: 'curator-ffffff' }) + L(3)] }) === 1 && M.throughOf(all({ ledgers: [L({ n: 1, server: 'curator-ffffff' })] }), 'curator-ffffff') === 1, 'only this server’s saves');
  ok(T({ ledgers: [L(1, 1, 2), L(2)] }) === 2, 'the same save written down twice, here and elsewhere');
  ok(T({ ledgers: [L(1, 2), L({ n: 2, sha: sha(99) })] }) === 1 && T({ ledgers: [L(1, { n: 2, sha: sha(99) }, 2, 2)] }) === 1, 'one number, two different texts: nobody knows, so it stops before it');
  const two = (kept) => T({ ledgers: [L(1, { n: 2, kept: 2 }, 3)], kept });
  ok(two([]) === 1 && two([KL({ server: S, n: 2 }, left(1))]) === 1 && two(['', KL({ server: S, n: 2 }, left(2))]) === 3, 'lines were left out: they must stand in the kept files on GitHub, all of them');
  const one = KL({ server: S, n: 2 }, left(1));
  ok(two([one + one]) === 1 && two([one, one]) === 1, 'the same kept line twice is one line');
  ok(two([KL({ server: S, n: 1, made: 'an earlier try' }, left(2)) + KL({ server: 'curator-ffffff', n: 2 }, left(2))]) === 1, 'kept lines of another save or another server prove nothing');
  ok(T({ ledgers: [L(1, { n: 2, files: ['acme/wiki/a.md', 'acme/wiki/b.md'] }, 3)], notSent: ['acme/wiki/b.md'] }) === 1 && T({ ledgers: [L(1, 2, 3)], notSent: ['other/wiki/x.md'] }) === 3, 'a file of the save that Backup held back (the second one): not on GitHub, so it stops before that save');
  const d = M.savesDone(all({ ledgers: [L(1, 3, { n: 4, kept: 1 })] }), S);
  ok([...d.keys()].sort().join() === '1,3' && d.get(3).brain === 'deadbeef', 'which saves are done, with their line: these are not made again', [...d.keys()]);
}

section('§6 by chance');
{
  let seed = 11; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  let wrong = 0; const seen = new Set();
  for (let round = 0; round < 400; round++) {
    const have = Array.from({ length: 12 }, (_, i) => i + 1).filter(() => rnd(8) !== 0); const files = ['', '', ''];
    for (const n of have) { files[rnd(3)] += L(n); if (rnd(3) === 0) files[rnd(3)] += L(n); }
    let want = 0; for (let n = 1; n <= 12 && have.includes(n); n++) want = n;
    seen.add(want); if (T({ ledgers: files }) !== want) wrong++;
  }
  ok(wrong === 0 && seen.size > 8, '400 times three ledgers by chance: the number a child would count', [wrong, seen.size]);
  const big = Array.from({ length: 20000 }, (_, i) => L({ n: i + 1, kept: i < 2000 ? 5 : 0 })).join(''); const keep = Array.from({ length: 2000 }, (_, i) => KL({ server: S, n: i + 1 }, left(5))).join('');
  const t = performance.now(); const r = T({ ledgers: [big], kept: [keep] });
  ok(r === 20000 && performance.now() - t < 1500, '20,000 saves (a ledger is never shortened) in under a second and a half', Math.round(performance.now() - t));
}

section('§7 after the audits: what is not fully understood proves nothing');
{
  const J = (n, o) => `${JSON.stringify({ ...JSON.parse(L(n)), ...o })}\n`;
  const page = (n) => `acme/wiki/concepts/p${n}.md`;
  const same = [{ v: 2 }, { state: 'some-new-word' }, { files: ['a', ''] }, { kept: undefined }, { n: '1' }];
  ok(same.every((o) => T({ ledgers: [L(1), J(1, o)] }) === 0 && T({ ledgers: [J(1, o) + L(1)] }) === 0), 'a line of the same save and text in a newer form, with an unknown state or damaged stops it', same.filter((o) => T({ ledgers: [L(1), J(1, o)] }) !== 0));
  const spoiled = L(1).replace('"state":"made"', '"state":made"');
  ok(T({ ledgers: [spoiled + L(1)] }) === 0 && T({ ledgers: [L(1), spoiled] }) === 0, 'so does a damaged line that cannot be read but names the save');
  const cut = L(1).slice(0, 90);
  // Until the third repair the first two expected 1. That rule had to guess what a damaged line was about, and guessed wrong.
  ok(T({ ledgers: [`${cut}\n${L(1)}`] }) === 0 && T({ ledgers: [cut, L(1)] }) === 0 && T({ ledgers: [`${L(1)}${cut}`] }) === 0 && T({ ledgers: [L(1), `${cut}${L(1)}`] }) === 0 && T({ ledgers: [L(1), ''] }) === 1, 'a line cut off by a stop: nothing is proven while it stands there, and all is well once it was taken off');
  ok(['../acme/a.md', 'acme/wiki/../wiki/a.md', '/home/x/acme/a.md', 'C:\\brain\\acme\\a.md', 'file:///acme/a.md', '"acme/a.md"'].every((p) => throws(() => L({ n: 1, files: [p] })) && T({ ledgers: [L(1)], notSent: [p] }) === 0 && T({ ledgers: [J(1, { files: [p] })] }) === 0), 'a path with `..`, an absolute one, an address: never written, and in what was held back it stops everything');
  const hole = [L(1)]; hole[2] = L(2);
  ok(T({ ledgers: hole }) === 0 && T({ ledgers: [L(1), null, L(2)] }) === 0, 'a hole in the list of ledgers is a ledger that was not read');
  ok(M.throughOf({ ledgers: [L(1)] }, S) === 0 && M.throughOf({ ledgers: [L(1)], notSent: [] }, S) === 0 && M.throughOf({ ledgers: [L(1)], onGitHub: [page(1)] }, S) === 0 && M.throughOf({ ledgers: [L(1)], onGitHub: [page(1)], notSent: [] }, S) === 1, 'silence proves nothing: without the paths on GitHub, or without what was held back');
  ok(T({ ledgers: [L(1, { n: 2, files: [page(2), 'acme/wiki/b.md'] })], onGitHub: [page(1), page(2)] }) === 1 && T({ ledgers: [L(1), L({ n: 1, files: ['x/b.md'] })], onGitHub: [page(1)] }) === 0 && T({ ledgers: [L(1)], onGitHub: ['domains/' + page(1)] }) === 0, 'every file of every line has to be on GitHub, under the very same path');
  const late = (...t) => t.map((x) => M.keptLines({ server: S, n: 1, made: x.made }, x.left)).join('');
  const a = { made: 'first', left: left(3) }, b = { made: 'second', left: left(3, 'other') };
  const two = L({ n: 1, made: 'second', kept: 3 });
  const lost = late(a, b).split('\n').slice(0, 5).join('\n');
  ok(T({ ledgers: [two], kept: [late(a, b)] }) === 1 && T({ ledgers: [two], kept: [late(a)] }) === 0 && T({ ledgers: [two], kept: [lost] }) === 0, 'kept lines of an earlier try do not stand for one that got lost');
  const some = KL({ server: S, n: 1 }, left(1)) + KL({ server: S, n: 1 }, [{ field: 'b', line: 1, text: '' }, { field: 'b', line: 2, text: '' }]).split('\n')[0];
  ok(T({ ledgers: [L({ n: 1, kept: 2 })], kept: [some] }) === 0 && T({ ledgers: [L({ n: 1, kept: 2 })], kept: [deletedTexts(some, 'x')] }) === 0 && T({ ledgers: [two], kept: [deletedTexts(late(a), 'x')] }) === 0 && T({ ledgers: [two], kept: [deletedTexts(late(a, b), 'x')] }) === 1, 'nor two halves under one name, nor after the owner deleted the texts');
  ok(T({ ledgers: [L(1) + L({ n: 1, kept: 2 }) + L(1)] }) === 0, 'every line of a save has to stand, not only the first and the last');
  ok(T({ ledgers: [L(1, { n: 1, sha: sha(9) }, 1)] }) === 0, 'two texts for one number, when the first and the last line agree');
  const k = [KL({ server: S, n: 1 }, left(2))];
  ok(T({ ledgers: [L({ n: 1, kept: 2 })], kept: k, notSent: ['.curator/cloud-saves/kept/b-deadbeef.c1.jsonl'] }) === 0 && T({ ledgers: [L({ n: 1, kept: 2 })], kept: k, notSent: ['x.md'] }) === 1, 'a kept file that was held back: the one on GitHub is an older one');
  ok(T({ ledgers: [L(1)], notSent: ['x', 'acme/wiki'] }) === 0 && T({ ledgers: [L(1)], notSent: ['x', page(1).toUpperCase()] }) === 0 && T({ ledgers: [L(1)], notSent: page(1) }) === 0, 'held back: a whole folder, another spelling, a text that is no list');
  ok(T({ ledgers: [L(1, { n: 2, kept: 1 }) + L({ n: 2, state: 'deleted', files: [] })], onGitHub: [page(1)] }) === 2 && T({ ledgers: [L({ n: 1, state: 'deleted', files: [] }, 1)], onGitHub: [] }) === 0, 'the owner’s press ends a save whatever became of its page, unless it was made again after that');
  ok(T({ ledgers: [L(1, 2, 3)], onGitHub: [page(3)], settled: 2 }) === 3 && T({ ledgers: [L(1, 2, 3)], onGitHub: [page(3)] }) === 0 && T({ ledgers: [L(1)], settled: '5' }) === 1 && T({ ledgers: [L(1, 3)], settled: 1 }) === 1, 'the count goes on from what the server let go already: a page renamed later does not stop it');
}

section('§8 after the third audit: nothing is guessed');
{
  const page = (n) => `acme/wiki/concepts/p${n}.md`;
  const J = (n, o) => `${JSON.stringify({ ...JSON.parse(L(n)), ...o })}\n`;
  const K = (made, lines) => M.keptLines({ server: S, n: 1, made }, lines);
  const some = (text, k) => text.split('\n').slice(0, k).map((l) => `${l}\n`).join('');
  const b2 = [{ field: 'b', line: 1, text: 'x' }, { field: 'b', line: 2, text: 'y' }];
  const led = L({ n: 1, made: 'T2', kept: 2 });
  const mixed = K('T2', left(2)) + some(K('T2', b2), 1);
  ok(T({ ledgers: [led], kept: [mixed] }) === 0 && T({ ledgers: [led], kept: [mixed, some(K('T2', b2).split('\n').reverse().slice(1).join('\n'), 1)] }) === 1, 'a whole set does not stand for another of the same try that has a hole');
  ok(T({ ledgers: [led], kept: [some(K('T2', left(2)), 1) + some(K('T2', b2), 1)] }) === 0, 'half of one try and half of another are not one whole');
  ok(T({ ledgers: [led], kept: [K('T2', left(2)) + some(K('T2', left(2, 'other')), 1)] }) === 0, 'also when both are of the same places');
  ok(T({ ledgers: [led], kept: [deletedTexts(mixed, 'x')] }) === 0 && T({ ledgers: [led], kept: [deletedTexts(deletedTexts(mixed, 'x'), 'y')] }) === 0, 'the owner’s press does not make a proof of what was none, also when he presses twice');
  const torn = K('T2', left(2)) + K('T3', b2).slice(0, 60);
  ok(T({ ledgers: [led], kept: [torn] }) === 0 && T({ ledgers: [led], kept: [deletedTexts(torn, 'x')] }) === 0 && !deletedTexts(torn, 'x').includes('words') && T({ ledgers: [L(1)], kept: [torn] }) === 1, 'a damaged line in a kept file: no save with left-out lines is proven, before the press and after it');
  ok(T({ ledgers: [led], kept: [K('T2', left(2)), null] }) === 0, 'a kept file that could not be read');
  const good = L(1), here = { onGitHub: [page(1)] };
  const glued = `${L(2).slice(0, 90)}${L({ n: 1, files: ['acme/wiki/missing.md'], kept: 5 })}`;
  ok(T({ ledgers: [good, glued], ...here }) === 0, 'a whole line behind a cut one is not passed over');
  ok([20, 40, 44].every((k) => T({ ledgers: [good, L({ n: 1, files: ['acme/wiki/missing.md'] }).slice(0, k)], ...here }) === 0) && T({ ledgers: [L(1), J(1, { server: undefined })] }) === 0 && T({ ledgers: [L(1), J(1, { n: undefined })] }) === 0, 'a line that does not say which save or which server it is about can be about any');
  const press = (made) => L({ n: 1, made, state: 'deleted', files: [] });
  const again = L({ n: 1, made: '09:00', files: ['acme/wiki/missing.md'], kept: 2 });
  ok(T({ ledgers: [press('08:00'), again], onGitHub: [] }) === 0 && T({ ledgers: [again, press('10:00')], onGitHub: [] }) === 0 && T({ ledgers: [again, press('09:00')], onGitHub: [] }) === 1 && T({ ledgers: [again + press('10:00')], onGitHub: [] }) === 1, 'the owner’s press ends the lines it answers, on another computer only those with the same `made`');
  ok(M.throughOf({ ledgers: [L(1)], settled: 5 }, S) === 0 && T({ ledgers: [L(1)], settled: 5 }) === 1 && T({ ledgers: [L(1, 2, 3)], onGitHub: [], settled: 2 }) === 2, '`settled` counts only over saves the ledgers know, and not when a list is missing');
  const dir = '.curator/cloud-saves';
  ok(T({ ledgers: [L(1)], onGitHub: [page(1), `${dir}/c1.jsonl`, `${dir}/c2.jsonl`] }) === 0 && T({ ledgers: [L(1)], onGitHub: [page(1), `${dir}/kept/b-x.c1.jsonl`] }) === 0 && T({ ledgers: [L(1)], onGitHub: [page(1), `${dir}/c1.jsonl`] }) === 1, 'a ledger or a kept file that is on GitHub and was not handed in');
  ok([`${dir}/c1.jsonl`, dir, '.curator'].every((p) => T({ ledgers: [L(1)], notSent: [p] }) === 0), 'a ledger that was held back: the one on GitHub is an older one');
  ok(throws(() => K('T2', [...left(1), ...left(1)])), 'two kept lines with the same place are never written: the set could not become whole');
  const nowhere = (state) => (['left', 'waits'].includes(state) ? J(1, { state, files: [], kept: 0 }) : L({ n: 1, state, files: [], kept: 0 }));
  ok(['made', 'left', 'waits', 'by-setting'].every((x) => T({ ledgers: [nowhere(x)] }) === 0 && T({ ledgers: [L(1), nowhere(x)] }) === 0), 'a line that names no place for the text proves nothing, also beside one that does');
  ok(['left', 'waits'].every((state) => throws(() => L({ n: 1, state, files: [], kept: 0 }))) && !throws(() => L({ n: 1, state: 'by-setting', files: [], kept: 0 })), '`left` and `waits` without the whole text in the kept file are never written');
  const W = (main) => { const w = M.whatStops(all(main), S); return `${w.n}: ${w.against.map((x) => [x.why, x.list, x.file, x.line, x.path].filter((v) => v !== undefined).join(' ')).join(', ')}`; };
  const says = [
    [{ ledgers: [L(1), `${L(2)}\n${L(3).slice(0, 50)}`] }, '1: not-understood ledgers 1 3'],
    [{ ledgers: [L(1), J(2, { v: 2 })] }, '2: not-understood ledgers 1 1'],
    [{ ledgers: [L(1, 2)], onGitHub: [page(1)] }, `2: not-on-github ledgers 0 2 ${page(2)}`],
    [{ ledgers: [L(1, 2)], notSent: [page(2)] }, `2: held-back ledgers 0 2 ${page(2)}`],
    [{ ledgers: [led], kept: ['', torn] }, '1: not-understood kept 1 3'],
    [{ ledgers: [led] }, '1: kept-missing ledgers 0 1'],
    [{ ledgers: [led], kept: ['', some(K('T2', b2), 1)] }, '1: kept-missing ledgers 0 1, kept-missing kept 1'],
    [{ ledgers: [L(1), L({ n: 1, sha: sha(9) })] }, '1: two-texts ledgers 0 1, two-texts ledgers 1 1'],
    [{ ledgers: [nowhere('by-setting')] }, '1: no-place ledgers 0 1'],
    [{ ledgers: [L(1)], notSent: undefined }, '1: not-handed-in notSent'],
    [{ ledgers: [L(1, 3)] }, '2: no-line'],
  ];
  ok(says.every(([main, want]) => W(main) === want), 'what stops the number: which save, which file, which line', says.map(([main, want]) => [W(main), want]).filter(([a, b]) => a !== b));
}

section('§9 after the fourth audit: a damage that leaves a line readable');
{
  const page = 'acme/wiki/concepts/p1.md';
  const K = (made, lines) => M.keptLines({ server: S, n: 1, made }, lines);
  const led = L({ n: 1, made: 'T2', kept: 2 }); const two = K('T2', left(2, 'the words of a person'));
  const half = `${two.split('\n')[0]}\n`;
  const change = (text, o) => text.trim().split('\n').map((l) => `${JSON.stringify({ ...JSON.parse(l), ...o })}\n`).join('');
  const hurt = [two.replace('words of ', ''), change(two, { text: '' }), two.replace('"line":2', '"line":3'), change(two, { v: 2 })];
  ok(T({ ledgers: [led], kept: [two] }) === 1 && hurt.every((k) => k !== two && T({ ledgers: [led], kept: [k] }) === 0) && M.whatStops(all({ ledgers: [led], kept: [hurt[0]] }), S).against.some((x) => x.why === 'not-understood' && x.list === 'kept' && x.line === 1), 'a kept line whose text or place was damaged proves nothing, and is named', hurt.map((k) => T({ ledgers: [led], kept: [k] })));
  const gone = deletedTexts(half, 'x');
  ok(T({ ledgers: [led], kept: [gone.replace('"there":1', '"there":2')] }) === 0 && T({ ledgers: [led.replace('"kept":2', '"kept":0')] }) === 0 && T({ ledgers: [L({ n: 1, files: [page, 'acme/wiki/b.md'] }).replace(',"acme/wiki/b.md"', '')], onGitHub: [page] }) === 0, 'nor what is left of deleted ones, nor a line of the ledger: it would ask for less than was left out');
  ok([undefined, null, '', ' ', 7].every((made) => throws(() => K(made, left(2)))) && T({ ledgers: [led], kept: [change(two, { made: undefined })] }) === 0 && T({ ledgers: [led], kept: [K('B1', left(2))] }) === 0, 'kept lines without `made` are never written and prove nothing; those of another try do not stand in');
  ok(T({ ledgers: [led], kept: [half, gone] }) === 0 && T({ ledgers: [led], kept: [gone, gone] }) === 0 && T({ ledgers: [led], kept: [gone + half] }) === 0, 'half of a set, once as text and once as deleted, or deleted twice, is still half');
  ok(T({ ledgers: [L({ n: 1, made: 'T2', kept: 3 })], kept: [two] }) === 0 && T({ ledgers: [L({ n: 1, made: 'T2', kept: 1 })], kept: [two] }) === 0 && T({ ledgers: [L({ n: 1, made: 'T2' })], kept: [two] }) === 0, 'a whole set of another size than the line says');
  ok(T({ ledgers: [L(1, 2)], onGitHub: [], settled: '2' }) === 0 && T({ ledgers: [L(1, 2)], onGitHub: [], settled: 2 }) === 2, '`settled` that is no number is none');
  const dir = '.curator/cloud-saves';
  ok([`"${dir}/\\305\\241.jsonl"`, `.Curator/cloud-saves/c1.JSONL`, `${dir}/KEPT/B.JSONL`].every((p) => T({ ledgers: [L(1)], onGitHub: [page, `${dir}/c2.jsonl`, p] }) === 0) && ['*.md', 'acme/wiki/p1*'].every((p) => T({ ledgers: [L(1)], notSent: [p] }) === 0), 'a ledger on GitHub under a name in quotes or in capitals is seen; a pattern is no path');
}
done();
