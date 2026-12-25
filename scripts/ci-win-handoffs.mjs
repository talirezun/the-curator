#!/usr/bin/env node
/**
 * ci-win-handoffs.mjs — the kept handoffs where only a real Windows can answer (v4.24.1). Run by the `windows` job of
 * .github/workflows/test.yml; it refuses to start anywhere else, so it is no suite of `npm test`.
 *
 *   §1 a day file another program holds open, for a moment and for long: a save, a merge, the next Backup
 *   §2 a day file marked read-only
 *   §3 a junction in place of the folder, and of a day file
 *   §4 a path over 260 characters; a name Windows reserves; the folder in other letters
 *   §5 a Backup folder that checks out with CRLF
 *   §6 the knowledge folder on another drive than the app's data: a save while git writes the files of a merge
 *   §7 the same on an exFAT disk (no links): there a save in that moment is known to be missing from the file
 */
import { rm, readFile, writeFile, mkdir, cp, symlink } from 'node:fs/promises';
import { utimesSync, realpathSync, existsSync, readdirSync, statSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { openBackupWorld } from './test-helpers/backup-world.mjs';

if (process.platform !== 'win32') { console.error('ci-win-handoffs: only on Windows'); process.exit(2); }
const W = await openBackupWorld('win-handoffs-');
const { WS, sync, ok, eq, section, git, at, press, save, P, text, machineOf, world, sleep } = W;
const F = await import('../src/brain/handoff-format.js');
const K = await import('../src/brain/handoff-files.js');
const fact = (what, x) => console.log(`  · ${what}: ${typeof x === 'string' ? x : JSON.stringify(x)}`);
const heads = async (m, rel) => { const t = await text(m, rel); return t === null ? null : [...F.readDay(t).values()].map((x) => (/^> (.+)$/m.exec(x) || [])[1]); };
const fileOf = (m, p = 'lumina') => `state/${p}/handoffs/${F.dayName(new Date().toISOString(), 'agent', machineOf(m))}`;
const lastLine = async (m) => JSON.parse((await text(m, `state/lumina/one/${machineOf(m)}/journal.jsonl`)).trim().split('\n').pop());
const settled = async (...ms) => { for (let i = 0; i < 2; i++) for (const m of ms) { const r = await press(m); if (!r.ok) return r; } return { ok: true }; };
const said = (r) => (r.ok ? 'ok' : `${r.err.curatorSyncCode || r.err.code || ''} ${String(r.err.message).slice(0, 300)}`);
async function shared(move) {
  const w = await world(); if (move) await move(w.B);
  const { A, B } = w; at(B); await save('lumina', 'B1'); await save('lumina', 'B2');
  const r = await settled(B, A); if (!r.ok) throw r.err;
  return { A, B, rel: fileOf(B) };
}
/** Another program holds the file open, sharing `share` ('None': nothing; 'Read' and 'ReadWrite': no exchange, no deletion). → let go. */
async function hold(file, share) {
  const c = spawn('powershell', ['-NoProfile', '-Command', `$f=[IO.File]::Open($env:HOLD_FILE,'Open','Read','${share}'); [Console]::Out.WriteLine('held'); [Console]::In.ReadLine() | Out-Null; $f.Close()`], { env: { ...process.env, HOLD_FILE: file }, stdio: ['pipe', 'pipe', 'inherit'] });
  const gone = new Promise((r) => c.on('close', r));
  await new Promise((res, rej) => { let s = ''; c.stdout.on('data', (d) => { s += d; if (s.includes('held')) res(); }); gone.then(() => rej(new Error('the holder ended: ' + s))); });
  return async () => { c.stdin.write('\n'); c.stdin.end(); await gone; };
}
/** Git writes `dom/aaa-slow.md` first and waits there; the other files of the merge come after it. */
async function slowMerge(A, B, during) {
  const flag = path.join(W.ROOT, `flag-${Math.random().toString(16).slice(2)}`).replace(/\\/g, '/');
  await writeFile(P(A, 'aaa-slow.md'), 'slow ' + flag); const a = await press(A); if (!a.ok) throw a.err;
  await mkdir(path.join(B.gitDir, 'info'), { recursive: true }); await writeFile(path.join(B.gitDir, 'info/attributes'), 'dom/aaa-slow.md filter=slow\n');
  git(B, 'config', 'filter.slow.smudge', `touch '${flag}.here'; n=0; while [ ! -f '${flag}.go' ] && [ $n -lt 400 ]; do sleep 0.05; n=$((n+1)); done; cat`);
  const p = press(B); let there = false;
  for (let i = 0; i < 600 && !(there = existsSync(flag + '.here')); i++) await sleep(20);
  if (there) await during();
  await writeFile(flag + '.go', ''); const r = await p;
  return { there, r };
}
/** B's knowledge folder goes to `root`, on another disk; the git folder and the app's data stay. */
const moveTo = (root) => async (B) => {
  const to = path.join(root, `kn-${Math.random().toString(16).slice(2)}`);
  await cp(B.domains, to, { recursive: true }); await rm(B.domains, { recursive: true, force: true }); B.domains = to;
  for (const k of ['curator.workTree', 'curator.workTreeReal']) { try { git(B, 'config', '--unset-all', k); } catch { /* not there */ } }
};
async function duringMerge(root) {
  const { A, B, rel } = await shared(moveTo(root));
  let linked = 'a link works'; const probe = path.join(B.gitDir, 'probe'); try { const { link } = await import('node:fs/promises'); await link(P(B, rel), probe); await rm(probe); } catch (e) { linked = e.code; }
  fact('a link from the git folder to a day file', linked);
  await writeFile(P(A, rel), (await text(A, rel)).replace(/B1 was here/g, 'XX was here'));
  const { there, r } = await slowMerge(A, B, () => {
    // The day's last save was two hours ago, and with it the time of the name Backup holds it by.
    const t = new Date(Date.now() - 2 * 3600e3); utimesSync(P(B, rel), t, t);
    return save('lumina', 'B3 during the merge');
  });
  const kept = (await lastLine(B)).kept; const now = await heads(B, rel); const last = await settled(B, A);
  fact('the save says kept', kept); fact('the file after the merge', now); fact('the merge', said(r)); fact('after two rounds', said(last));
  ok('(the save fell into the merge)', there && r.ok, said(r));
  return { A, B, rel, kept };
}

try {
  section('§0 this computer');
  fact('Windows', os.release()); fact('git', execFileSync('git', ['--version']).toString().trim()); fact('scratch folder', W.ROOT);
  const drives = 'CDEFG'.split('').filter((d) => existsSync(d + ':\\')); fact('drives', drives);

  section('§1 held open by another program');
  for (const share of ['None', 'Read', 'ReadWrite']) {
    const { A, B, rel } = await shared(); const abs = P(B, rel);
    let go = await hold(abs, share); at(B); const s = await save('lumina', 'B3 while held'); await go();
    const l = await lastLine(B); fact(`(${share}) a save while it is held`, { ok: s.ok, kept: l.kept, notes: s.notes }); const has = (await heads(B, rel)).includes('B3 while held');
    ok(`★ (${share}) the save succeeds, and “kept” is the truth`, s.ok && l.kept === has && (l.kept || s.notes.some((n) => /held by another program/.test(n))), [l.kept, has, s.notes]);
    // Changed on the other computer only: git itself has to exchange it. Then on both: Backup's own step has to.
    for (const both of [false, true]) {
      await settled(B, A); await writeFile(P(A, rel), (await text(A, rel)).replace(both ? /B2 was here/g : /B1 was here/g, both ? 'YY was here' : 'XX was here')); await press(A);
      if (both) { at(B); await save('lumina', 'B4 before'); }
      go = await hold(abs, share); const t0 = Date.now(); const r = await press(B); fact(`(${share}) Backup while held, changed on ${both ? 'both' : 'A'} (${Date.now() - t0} ms)`, r.ok ? 'ok' : (String(r.err.message).match(/(error|fatal|warning|EPERM|EBUSY)[^\n]*/g) || [said(r)]).join(' | ').slice(0, 400)); await go();
      const r2 = await settled(B, A); const h = await heads(B, rel); const same = (await text(A, rel)) === (await text(B, rel));
      ok(`★ (${share}, changed on ${both ? 'both' : 'A only'}) let go: the next Backup has everything, on both`, r2.ok && same && ['B1', 'B2', ...(both ? ['B4 before'] : [])].every((x) => h.includes(x)) && !(both ? /B2 was here/ : /B1 was here/).test(await text(B, rel)), [said(r2), h, same]);
      const rest = readdirSync(path.dirname(abs)); ok(`(${share}) nothing is left beside it`, rest.every((n) => F.parseDayName(n)), rest);
    }
  }

  section('§2 marked read-only');
  {
    const { A, B, rel } = await shared(); const abs = P(B, rel); execFileSync('attrib', ['+R', abs]); at(B);
    const s = await save('lumina', 'B3 read-only'); const l = await lastLine(B); fact('a save', { kept: l.kept, notes: s.notes });
    ok('★ the save succeeds, and says that this text is not kept', s.ok && l.kept === false && !(await heads(B, rel)).includes('B3 read-only') && s.notes.some((n) => /kept handoffs/.test(n)), s.notes);
    await writeFile(P(A, rel), (await text(A, rel)).replace(/B1 was here/g, 'XX was here')); await press(A); const r = await press(B); fact('Backup, changed on A', said(r));
    try { execFileSync('attrib', ['-R', abs]); } catch { /* git made a new one */ }
    const r2 = await settled(B, A); ok('★ and Backup goes on', r2.ok && /XX was here/.test(await text(B, rel)), said(r2));
  }

  section('§3 junctions');
  {
    const { B, rel } = await shared(); const out = path.join(W.ROOT, 'outside'); mkdirSync(out, { recursive: true }); writeFileSync(path.join(out, 'mine.txt'), 'mine');
    const dir = path.dirname(P(B, rel)); at(B); await rm(dir, { recursive: true }); await symlink(out, dir, 'junction');
    const s = await save('lumina', 'B3 junction'); ok('★ a junction as the folder: the save succeeds, nothing goes through it', s.ok && (await lastLine(B)).kept === false && readdirSync(out).join() === 'mine.txt', [s.notes, readdirSync(out)]);
    rmSync(dir, { recursive: false, force: true }); mkdirSync(dir); await symlink(out, P(B, rel), 'junction');
    const s2 = await save('lumina', 'B4 junction'); ok('★ a junction as the day file: the same', s2.ok && (await lastLine(B)).kept === false && readdirSync(out).join() === 'mine.txt', [s2.notes, readdirSync(out)]);
    let e = null; try { await K.rewriteDay(P(B, rel), () => Buffer.from('x')); } catch (x) { e = x.code; } ok('★ and Backup’s own step writes nothing through it', readdirSync(out).join() === 'mine.txt', e); fact('rewriteDay on a junction', String(e));
    let f = null; try { rmSync(P(B, rel), { force: true }); await symlink(path.join(out, 'mine.txt'), P(B, rel), 'file'); } catch (x) { f = x.code; }
    if (f) fact('a link to a file cannot be made here', f); else {
      const s3 = await save('lumina', 'B5 link'); let r = null; try { r = await K.rewriteDay(P(B, rel), () => Buffer.from('x')); } catch (x) { r = x.code; } fact('rewriteDay on a link to a file', String(r));
      ok('★ a link to a file as the day file: what it leads to stays as it was', s3.ok && (await lastLine(B)).kept === false && (await readFile(path.join(out, 'mine.txt'), 'utf8')) === 'mine', s3.notes);
    }
  }

  section('§4 long paths, reserved names, letter case');
  {
    // The installed app gives its own git core.longpaths; a browser install's git has it only when the person set it.
    for (const own of [true, false]) {
      // The knowledge folder itself stays short enough (201) for git to stand in; its day files are over the limit.
      const deep = path.join(W.ROOT, own ? 'a' : 'b', 'x'.repeat(100), 'y'.repeat(181 - W.ROOT.length - 100)); await mkdir(deep, { recursive: true });
      const go = async (B) => { await moveTo(deep)(B); if (own) git(B, 'config', 'core.longpaths', 'true'); };
      let err = null; const w = await shared(go).catch((e) => { err = e; return null; });
      if (!own) { fact('without core.longpaths: Backup', err ? 'refused: ' + (String(err.message).match(/(error|fatal|warning)[^\n]*/g) || [err.message]).join(' | ').slice(0, 500) : 'ok'); continue; }
      ok('★ over 260 characters, git as the installed app runs it: saved, backed up, on the other computer', !!w && P(w.B, w.rel).length > 260 && (await heads(w.A, w.rel)).slice(-2).join() === 'B1,B2', err ? err.message : w && await heads(w.A, w.rel));
    }
  }
  {
    const { A, B } = await shared(); at(B); const bad = [];
    for (const n of ['con', 'aux', 'nul', 'com1', 'lpt1']) { const s = await WS.saveWorkingState('dom', { project: 'lumina', scope: 'one', harness: n, headline: 'by ' + n, nowState: 'words '.repeat(80) }); const l = await lastLine(B); if (!s.ok || l.kept !== true) bad.push([n, s.reason, l.kept]); }
    const r = await settled(B, A); const there = readdirSync(path.dirname(P(A, 'state/lumina/handoffs/x'))); ok('★ an agent named like a device: kept, and on the other computer', !bad.length && r.ok && ['con', 'aux', 'nul', 'com1', 'lpt1'].every((n) => there.some((f) => f.includes(`_${n}_`))), [bad, said(r), there]);
  }
  {
    const { A, B, rel } = await shared(); at(B); const dir = path.dirname(P(B, rel)); const { rename } = await import('node:fs/promises');
    await rename(dir, dir + 'x'); await rename(dir + 'x', path.join(path.dirname(dir), 'Handoffs')); const s = await save('lumina', 'B3 other letters');
    const r = await settled(B, A); fact('the folder as “Handoffs”: Backup', said(r)); fact('on A', await heads(A, rel));
    ok('★ the folder in other letters: the save is kept and arrives', s.ok && (await lastLine(B)).kept === true && r.ok && (await heads(A, rel)).includes('B3 other letters'), [s.notes, said(r)]);
  }

  section('§5 CRLF');
  {
    const { A, B, rel } = await shared(); git(B, 'config', 'core.autocrlf', 'true'); await writeFile(P(A, rel), (await text(A, rel)).replace(/B1 was here/g, 'XX was here')); await press(A); const r0 = await press(B);
    const crlf = /\r\n/.test(await text(B, rel)); at(B); await save('lumina', 'B3 after CRLF'); await writeFile(P(A, rel), (await text(A, rel)).replace(/B2 was here/g, 'YY was here')); await press(A);
    const r = await settled(B, A); const h = await heads(B, rel);
    ok('★ checked out with CRLF, saved into, changed on both: each save once, on both', r0.ok && crlf && r.ok && h.slice(-3).join() === 'B1,B2,B3 after CRLF' && (await heads(A, rel)).join() === h.join() && /YY was here/.test(await text(B, rel)), [crlf, said(r), h]);
    eq('and git sees nothing left to do', git(B, 'status', '--porcelain').trim(), '');
  }

  section('§6 the knowledge folder on another drive');
  {
    const mine = W.ROOT[0].toUpperCase(); const other = drives.find((d) => d !== mine && d !== 'E'); fact('the app’s data on', mine); fact('the knowledge folder on', String(other));
    ok('(there is a second drive)', !!other);
    if (other) {
      const root = `${other}:\\win-handoffs-${process.pid}`; mkdirSync(root);
      try { const { A, B, rel, kept } = await duringMerge(root); ok('★ two drives: a save that says it is kept is in the file, once, on both; the word blacked out stays out', kept === true && [await heads(A, rel), await heads(B, rel)].every((h) => h.slice(-3).join() === 'B1,B2,B3 during the merge') && !/B1 was here/.test(await text(B, rel)), [kept, await heads(B, rel)]); } finally { rmSync(root, { recursive: true, force: true }); }
    }
  }

  section('§7 an exFAT disk');
  {
    const disk = path.join(realpathSync.native(W.ROOT), 'stick.vhd'); const script = path.join(W.ROOT, 'dp.txt'); const part = (s) => { writeFileSync(script, s.join('\r\n') + '\r\n'); const r = spawnSync('diskpart', ['/s', script], { encoding: 'utf8' }); return { code: r.status, out: String(r.stdout).slice(-600) }; };
    const L = 'XYZWV'.split('').find((d) => !existsSync(d + ':\\'));
    const made = part([`create vdisk file="${disk}" maximum=200 type=expandable`, `select vdisk file="${disk}"`, 'attach vdisk', 'create partition primary', 'format fs=exfat quick label=STICK', `assign letter=${L}`]);
    if (made.code !== 0 || !existsSync(L + ':\\')) ok('(an exFAT disk could be made)', false, made);
    else try {
      const f = path.join(`${L}:\\`, 'x'); writeFileSync(f, 'x'); fact('identity of a file there', [String(statSync(f, { bigint: true }).ino), String(statSync(f, { bigint: true }).dev)]);
      const { A, B, rel, kept } = await duringMerge(`${L}:\\`); const h = await heads(B, rel); fact('exFAT, at the end', h);
      ok('★ exFAT: Backup is whole, both computers hold the same', (await text(A, rel)) === (await text(B, rel)) && h.includes('B2'), h); fact('exFAT: a save during the merge is in the file', String(kept === true && h.includes('B3 during the merge')));
      const again = await shared(moveTo(`${L}:\\`)); await writeFile(P(again.A, again.rel), (await text(again.A, again.rel)).replace(/B1 was here/g, 'XX was here')); await press(again.A); at(again.B); await save('lumina', 'B3 both'); const r = await settled(again.B, again.A);
      ok('★ exFAT: changed on both, Backup’s own exchange: everything there once', r.ok && (await heads(again.B, again.rel)).slice(-3).join() === 'B1,B2,B3 both' && (await text(again.A, again.rel)) === (await text(again.B, again.rel)), [said(r), await heads(again.B, again.rel)]);
    } finally { fact('the disk is put away', String(part([`select vdisk file="${disk}"`, 'detach vdisk']).code)); }
  }
} catch (e) { W.fail(e); } finally { await W.close().catch((e) => console.log('  (the scratch folder could not be removed: ' + e.code + ')')); }
const c = W.counts();
console.log(`\nci-win-handoffs: ${c.passed} passed, ${c.failed} failed`);
process.exit(c.failed ? 1 : 0);
