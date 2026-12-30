/**
 * src/brain/cloud-backup.js: Back up now brings home what Claude and ChatGPT saved on the person's own server.
 *
 * The parts are made elsewhere (cloud-take.js fetches, cloud-unsent.js keeps and puts back, cloud-fold.js makes pages,
 * cloud-manifest.js reads what GitHub has). Here is only their ORDER around the merge of sync.js.
 *
 * TWO MISTAKES ARE EXPENSIVE:
 *   - A page that is on GitHub is put back: the next backup would delete it there. So GitHub is asked before anything is put back.
 *   - The person's own backup does not run because something about the saves is broken. So nothing here ever throws: it says
 *     `stopped`, and the merge and the push go on.
 *
 * WHY PUT BACK AT ALL, and why before the app's own commit: a save that GitHub has not got makes room, git merges, and it is
 * made again on top. Left in place, its text and another computer's would be merged line by line.
 * WHY ONLY AFTER THE QUESTION ABOUT DELETIONS: that question is about what HE deleted. Pages put back before it would be
 * counted as his, and when it stops the press, "nothing was changed" must be true: the pages of the phone are still here.
 *
 * ONE LOCK FOR THE PRESS (`press.free`), in the folder of the records: two windows would both find a save without a line and
 * make it twice. It is held from beforeMerge to the end of afterMerge; when something between them throws, the caller gives it
 * back (endPress, in a `finally`). It is not waited for: whoever has it does the same work, and his own backup must not wait.
 *
 * Nothing recorded: one look whether a folder is there. No git child, no request, no folder (the lock would make one).
 */

import path from 'node:path';
import { existsSync } from 'node:fs';
import { readFile, readdir, unlink } from 'node:fs/promises';
import { getDomainsDir } from './config.js';
import { cloudLedgerPath, cloudSavesDir, getCloudUnsentDir } from './paths.js';

const LIMIT_MS = 3 * 60 * 1000;
const halt = (code) => Object.assign(new Error(`cloud-backup: ${code}`), { code });
const codeOf = (err) => String(err?.code || err?.why || 'failed');

async function takeLock(press) {
  if (press.free) return;   // pullCore ran a second time in the same press (runHealed)
  const { acquireFileLock } = await import('./write-registry.js');
  press.free = await acquireFileLock(getCloudUnsentDir(), { op: 'cloud-press' });
  if (!press.free) throw halt('locked');
}
async function openRecords() {
  const by = (await import('./working-state.js')).installId();
  return { by, unsent: (await import('./cloud-unsent.js')).openUnsent({ dir: getCloudUnsentDir(), base: getDomainsDir(), installId: by, whereIs }) };
}
async function whereIs(id) { return (await import('./cloud-home-gate.js')).folderNow(id, (await import('./cloud-config.js')).readCloudSettings()?.former); }
/** A brain that went away with its save. Its tick left behind, a brain of his own with that name would go to the phone. */
async function untick(unsent, saves) {
  const gone = [];
  for (const e of await unsent.list()) {
    if (e.save.tool !== 'start_project' || !saves.some((s) => s.server === e.server && s.n === e.n)) continue;
    for (const f of e.files) { const [brain, ...rest] = f.path.split('/'); if (rest.join('/') === 'CLAUDE.md' && !existsSync(path.join(getDomainsDir(), f.path))) gone.push(brain); }
  }
  const { readCloudSettings, setCloudDomains } = await import('./cloud-config.js');
  const s = gone.length ? readCloudSettings() : null;
  if (s && s.on && s.domains.some((d) => gone.includes(d))) setCloudDomains(s.domains.filter((d) => !gone.includes(d)), { press: false });   // before the merge: another computer's settings are not here yet
}

/**
 * What GitHub has of the records here, said to every server, before anything is put back.
 *
 * BY ITS LINE ON `main`, not by `done` of provenIn: a save whose page was deleted on the other computer is not proven any
 * more. Its record would stay, its lines would be put back here, and the deleted brain would be made again.
 * What if such a page is deleted later, while an earlier save still holds the number back? Its line then names a file that
 * will never come. Nothing is lost by the record being gone: the server lets go only of what is proven, so it still has the
 * text, takeSaves() asks for it again from the first hole on, and cloud-fold.js keeps it and answers the line.
 *
 * Three records stay: one with a line `waits` (it is not made yet, and only its record can make it), one whose line on `main`
 * is about another text: what GitHub has there says nothing about this one, and one he took back, until `main` says `undone`
 * and has its whole text: the server let go of it when it was made, and its pages are gone. And for now those of `news`.
 */
async function tellSent(records, unsent, news = new Set()) {
  const all = await unsent.list();
  const { provenIn } = await import('./cloud-manifest.js');
  for (const server of new Set(all.map((e) => e.server))) {
    const { lines, done } = provenIn(records, server), made = new Set(lines.filter((l) => l.state !== 'waits').map((l) => `${l.n} ${l.sha}`));
    // Also with none: putBack() refuses while it was not told about a server.
    await unsent.sent(server, new Set(all.filter((e) => e.server === server && !news.has(`${server} ${e.n}`) && made.has(`${e.n} ${e.save.sha}`) && (!e.undone || done.get(e.n)?.why === 'undone')).map((e) => e.n)));
  }
}

/**
 * MADE HERE AND ON ANOTHER COMPUTER, and that one could send ("Make them here"): `server n` of every save whose line on `main` is
 * new to this computer. What was made of it here goes back before the merge, and only then its record: else our copy is merged
 * into his, and a page he deleted there, or the old name of a brain, comes back. A line that stands in our own last commit came
 * with an earlier merge, and its pages too: put back now, they would be deleted on GitHub.
 */
async function newsIn(records, git) {
  const here = await (await import('./cloud-manifest.js')).readRecords(git, 'HEAD'), { readLedger } = await import('./cloud-ledger.js');
  // Connected anew there is no commit here yet, so every line is news. A commit that is there and cannot be read: none.
  if (!here && await git(['rev-parse', '-q', '--verify', 'HEAD'], { okCodes: [1] }).then((r) => !!r.stdout.trim(), () => true)) return new Set();
  const linesIn = (r) => r.ledgers.flatMap((text) => readLedger(text).lines).filter((l) => l.state !== 'waits'), known = new Set((here ? linesIn(here) : []).map((l) => l.mark));
  const saves = (isNew) => linesIn(records).filter((l) => known.has(l.mark) !== isNew).map((l) => `${l.server} ${l.n}`), old = new Set(saves(false));
  return new Set(saves(true).filter((k) => !old.has(k)));
}

/** Is there a save that was stopped in the middle? Made on top of its half, a block without a heading would stand there twice. */
async function hasHalf(unsent, by) {
  const { readLedger } = await import('./cloud-ledger.js');
  const text = await readFile(cloudLedgerPath(getDomainsDir(), by), 'utf8').catch((err) => { if (err.code === 'ENOENT') return ''; throw err; });
  const own = new Set(readLedger(text).lines.filter((l) => l.state !== 'waits').map((l) => `${l.server} ${l.n}`));
  return (await unsent.list()).some((e) => e.begun && !e.undone && !own.has(`${e.server} ${e.n}`));
}

/**
 * After the question about deletions, before the app commits or merges anything. `target`: the commit just fetched, never a ref that another process can move.
 * null: GitHub has no `main`, so it has none of them.
 * `incoming`: something new comes in, or nobody could count it. `press`: {}, one object for the whole press.
 * → { failed: null | code, changed: true once files here may be others, so the app stages again }. After a failure nothing is taken or made in this press, also when git runs it a second time.
 */
export async function beforeMerge({ git, target, incoming, press }) {
  press.failed ??= null;
  if (!existsSync(getCloudUnsentDir())) { press.isNew = true; return press; }
  if (press.failed) return press;
  try {
    await takeLock(press);
    const { by, unsent } = await openRecords();
    const { readRecords } = await import('./cloud-manifest.js'), isAny = (await unsent.folders([])).length > 0, records = !isAny ? null : target ? await readRecords(git, target) : { commit: null, onGitHub: [], ledgers: [], kept: [], brains: [] };
    if (isAny && !records) throw halt('no-commit');
    const news = records && incoming ? await newsIn(records, git) : new Set(), isNews = (s) => news.has(`${s.server} ${s.n}`);
    // For a note that cannot be read: by the same line as tellSent().
    const isSent = async (e) => !!records && !isNews(e) && (await import('./cloud-manifest.js')).provenIn(records, e.server).lines.some((l) => l.n === e.n && l.state !== 'waits' && (!e.save.sha || l.sha === e.save.sha));
    // The tick of such a brain is the other computer's word: taken away here, the phone would lose a brain that is on GitHub.
    const putBack = async () => { press.changed = true; await unsent.putBack({ isSent, onLines: (saves) => untick(unsent, saves.filter((s) => !isNews(s))) }); };
    while (await unsent.unfinished()) await putBack();   // first: until then nothing here can be asked or told. Twice when also the group's file is damaged
    const onGitHub = new Map(), linesOf = async (server) => new Set((await import('./cloud-manifest.js')).provenIn(records, server).lines.map((l) => l.n));
    if (records) for (const { server } of await unsent.folders([])) if (!onGitHub.has(server)) onGitHub.set(server, await linesOf(server));
    await unsent.tidy(records ? { isProven: (server, n) => onGitHub.get(server)?.has(n) ?? true, isAll: true } : {});
    await (await import('./cloud-look.js')).markMissed();   // before a record can go; it throws when it could not look
    if (records) await tellSent(records, unsent, news);
    // Nothing comes in: what is whole stays where it is, and the push sends it.
    if (incoming || await unsent.isOpen() || await hasHalf(unsent, by)) await putBack();
    if ((await unsent.folders([])).some(isNews)) await tellSent(records, unsent);
  } catch (err) {
    press.failed = codeOf(err);
    // Half of a group, with its lines, must not be sent, nor a folder in which a putting back stopped. When not even this can be read, it is taken for one.
    press.isHalf = await openRecords().then(async ({ unsent }) => await unsent.unfinished() || unsent.isOpen()).catch(() => true);
  }
  return press;
}

/**
 * After the merge. `before`: the answer of beforeMerge. `take`: only his own press asks the server. `force`: "Make them here".
 * → null when there was nothing, else { took, unmade, more, held, made, left, waits, dropped, stopped }; with `where` beside it when
 * a file is what stopped it, for only a person can put that right.
 * `before.beside`: [{ path, copy }], his texts that were laid beside their file, for the result of the press; also with null.
 * `isMerged`: false when the merge failed. Then nobody would hear of such a text, and the next press lays it down.
 */
export async function afterMerge({ git, target, before, take = false, force = false, isMerged = true, now = Date.now, limitMs = LIMIT_MS }) {
  const out = { took: 0, unmade: 0, more: false, held: null, made: [], left: [], waits: [], dropped: 0, stopped: null };
  const press = before || { failed: 'failed' };   // without its first half nobody knows what GitHub has
  const fetched = new Set();
  try {
    if (press.failed) throw halt(press.failed);
    const { readCloudSettings, readAdminSecret } = await import('./cloud-config.js');
    const s = readCloudSettings();
    const { runningJob } = await import('./cloud-deploy.js');
    // Switched off, saves can still wait there: then the ledgers say that there once were some, or the settings that it was on.
    const asks = take && runningJob()?.kind !== 'remove' && !!s && s.on && (!!s.recording || existsSync(cloudSavesDir(getDomainsDir()))) && !!readAdminSecret(s.worker);
    if (!asks && !existsSync(getCloudUnsentDir())) return null;
    const until = now() + limitMs;   // one end for both: a press that never ends holds the backup up
    await takeLock(press);
    const { by, unsent } = await openRecords();
    // The folder came while we merged: another press made it, and what it left was not put back before this merge.
    if (press.isNew && (await unsent.folders()).length) throw halt('locked');
    if (asks) await takeAll({ git, target, unsent, by, server: s.worker, force, until, now, out, fetched });
    const servers = new Set((await unsent.folders()).map((e) => e.server));
    if (servers.size) await makeHere({ servers, by, unsent, until, now, out });
    // While a save is still to be made, its own text would be taken for his.
    if (isMerged && !out.stopped && !out.more) press.beside = await unsent.settleBeside();
  } catch (err) { out.stopped ??= codeOf(err); } finally { await endPress(press); }
  if (fetched.size) {
    const done = new Set([...out.made, ...out.left].map((x) => x.n));
    out.unmade = Math.max(0, [...fetched].filter((n) => !done.has(n)).length - out.dropped);
  }
  // takeSaves() counts saves that were here already (e.g. when a damaged ledger stops `proven`); with nothing new made, left, waiting or stopped, nothing came home.
  if (!out.more && !out.held && !out.stopped && !out.dropped && !out.made.length && !out.left.length && !out.waits.length) { out.took = 0; out.unmade = 0; }
  const isNothing = !out.took && !out.more && !out.held && !out.stopped && !out.dropped && !out.made.length && !out.left.length && !out.waits.length;
  return isNothing ? null : out;
}

async function takeAll({ git, target, unsent, by, server, force, until, now, out, fetched }) {
  const { readRecords, provenIn } = await import('./cloud-manifest.js');
  const { askSaves, hasNoKeyHere } = await import('./cloud-deploy.js');
  const { noteSettled } = await import('./cloud-publish.js');
  const records = await readRecords(git, target);
  if (!records) throw halt('no-commit');
  const proven = provenIn(records, server).through;
  // Force that is not his press reaches no further than what GitHub proves: past that, another computer is about to make them.
  const ask = async (action, json) => {
    const r = await askSaves(action, json?.force && !force ? { ...json, up_to: proven } : json);
    // For the list of this backup: a number at home that fell once would never rise again, and the server would fill up.
    // Not more than it ever gave: takeSaves() refuses such an answer.
    if (r.ok && r.body.ok === true && r.body.server === server && [r.body.settled, r.body.highest].every(Number.isSafeInteger) && r.body.settled <= r.body.highest) noteSettled(server, r.body.settled);
    return r;
  };
  const keep = async (srv, saves) => {
    const res = await unsent.keep(srv, saves);
    for (const s of saves) fetched.add(s.n);
    return res;
  };
  const r = await (await import('./cloud-take.js')).takeSaves({ ask, unsent: { ...unsent, keep }, server, by, proven, force, until, now });
  out.took = r.took;
  // Another computer has the codes now: what waits there is its to say, as on Home. A refusal is no failure of this backup.
  const isElsewhere = !r.ok && r.why === 'no-answer' && hasNoKeyHere((await import('./cloud-config.js')).readCloudSettings(), r.status, r.body);
  if (r.ok) { out.more = r.more; out.held = r.held; } else if (!isElsewhere) out.stopped = r.why;   // what is here already is made all the same
  if (isElsewhere || (r.ok && !r.more && !r.held)) (await import('./cloud-config.js')).keepSavesCount(null);
}

async function makeHere({ servers, by, unsent, until, now, out }) {
  const { makeAll } = await import('./cloud-fold.js');
  const { compileForApp, summaryFileOf } = await import('../../mcp/tools/compile.js');
  const { createStorageAdapter } = await import('../../mcp/storage/local.js');
  const storage = createStorageAdapter({ domainsPath: getDomainsDir() });
  for (const server of servers) {
    const r = await makeAll({ server, by, unsent, until, now, onBack: (saves) => untick(unsent, saves), writePages: (args, o) => compileForApp(args, storage, o), summaryFileOf });
    for (const k of ['made', 'left', 'waits']) out[k].push(...r[k]);
    out.dropped += r.dropped; out.more ||= r.more;
    if (r.stopped && !out.stopped) { out.stopped = r.stopped.why; if (r.stopped.where) out.where = r.stopped.where; }
  }
}

/**
 * Asked before anything of the folder is committed or sent (git() in sync.js, publishOnce() in cloud-publish.js): 'half' when a stop left saves half made or half put back, 'locked' while
 * another program makes them, else null. After a power cut a page of them can be torn while its line says `made`: sent, the server
 * lets go of the only text. Nothing is repaired here: the pages would be missing until a press makes them again. One look at one folder.
 */
export async function halfMade() {
  const names = await readdir(getCloudUnsentDir()).catch((err) => { if (err.code === 'ENOENT') return []; throw err; });
  if (!names.some((f) => /^(open-group|put-back)\./.test(f))) return null;
  const press = {};
  try {
    const { unsent } = await openRecords(), isHalf = async () => await unsent.unfinished() || await unsent.isOpen();
    // Before the lock: a file of another knowledge folder is none here, and the press that asks through git() may hold the lock itself.
    if (!await isHalf()) return null;
    await takeLock(press);
    return await isHalf() ? 'half' : null;   // whoever held it may have finished meanwhile
  } catch (err) { return err.code === 'locked' ? 'locked' : 'half'; } finally { await endPress(press); }
}

/** Gives the lock back. In a `finally`: a lock that stays would keep every later press of this computer out. */
export async function endPress(press) {
  const free = press.free; press.free = null;
  if (free) await free().catch(() => {});
}

/**
 * "Start from GitHub's copy" writes over files here: what only this folder knows of the saves is read before it, and → the
 * function that lays it beside GitHub's lines afterwards. `overwritten`: the files it writes over; `onGitHub`: what GitHub has there.
 * Every kept text stays, and every line about a save whose whole text was kept. NOT one that names pages: GitHub's copy may just
 * have taken that text out of them, and the server would let go of a save that stands nowhere. Without a line it is asked for again,
 * or made again of its record. A ledger that was never sent is not written over, so here its lines go before GitHub's copy comes.
 */
export async function keepSaves(overwritten, onGitHub) {
  const { recordKind, mergeLineRecords } = await import('./sync-records.js'), { readKept, readLedger } = await import('./cloud-ledger.js'), mine = new Map();
  const { writeFileAtomic } = await import('./atomic-write.js'), names = await readdir(cloudSavesDir(getDomainsDir())).catch((err) => { if (err.code === 'ENOENT') return []; throw err; });
  const unsent = names.map((name) => `.curator/cloud-saves/${name}`).filter((f) => recordKind(f) && !onGitHub.has(f));
  for (const file of [...unsent, ...overwritten.filter((f) => f.startsWith('.curator/cloud-saves/') && recordKind(f))]) {
    // Only what can be read: a damaged line taken along would stop the server's number.
    const stays = (raw) => (file.includes('/kept/') ? readKept(raw).lines.length > 0 : readLedger(raw).lines.some((l) => l.kept > 0 && !l.files.length));
    const at = path.join(getDomainsDir(), file), text = (await readFile(at, 'utf8')).split('\n').filter(stays).map((raw) => `${raw}\n`).join('');
    if (onGitHub.has(file)) mine.set(file, text); else if (text) await writeFileAtomic(at, text); else await unlink(at);
  }
  return async () => {
    for (const [file, text] of mine) {
      const at = path.join(getDomainsDir(), file), now = await readFile(at), want = mergeLineRecords(null, now, Buffer.from(text));
      if (!want.equals(now)) await writeFileAtomic(at, want);
    }
  };
}
