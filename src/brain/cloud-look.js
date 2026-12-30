/**
 * src/brain/cloud-look.js: Look. What came from Claude and ChatGPT, what became of it, and what the person can do about it.
 *
 * "Back up now" makes pages, notes and plans of the saves (cloud-fold.js) and writes a line for each into the ledger. Look
 * reads those lines, of all computers. TWO MISTAKES ARE EXPENSIVE, and most lines below are there because of one of them:
 *   - A WORD OF THE PERSON WRITTEN OVER OR GONE. His brief has no history. So a plan goes over it only when both are what he
 *     saw, after his own text was copied beside it, and the plan's file goes only while it is still that text.
 *   - THE TEXT OF A SAVE THAT STANDS NOWHERE ANY MORE. So NOTHING HERE WRITES INTO A LEDGER OR A KEPT FILE. A line lets the
 *     server delete its copy, and only the fold looks at the pages before it writes one. A save that was brought back stays
 *     `left` with its text kept: a line too few costs nothing.
 * TEXTS OF AGENTS ARE DATA, also a name with a way in it: they go into the answer, never into a path. A path is made of the
 * folder that carries the brain's id today, and of files a whole line names.
 * WHAT CANNOT BE READ HIDES NOTHING: it is named in `damaged` or `trouble`, and all the rest is shown.
 * NOT KNOWN HERE: a copy for Undo lies on one computer, for 30 days. Had GitHub the save before he took it back, only that
 * copy says `undone`: another computer, and this one after 30 days, show it as made. Checked by scripts/test-cloud-look.js.
 */
import path from 'node:path';
import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, rename, rm, rmdir } from 'node:fs/promises';
import { getDomainsDir } from './config.js';
import { cloudSavesDir, getCloudUnsentDir } from './paths.js';
import { domainPath, isDomainReadonly, listDomains } from './files.js';
import { readKept, readLedger } from './cloud-ledger.js';
import { openUnsent } from './cloud-unsent.js';
import { appName, undoKind } from './cloud-fold.js';
import { makeSave } from './cloud-make.js';
import { allBrains, brainFolders } from './cloud-home-gate.js';
import { assertUndoReadable, listHealthChanges } from './health-undo.js';
import { localDateStamp } from './local-date.js';
import { writeFileAtomic } from './atomic-write.js';
import { getSyncJob } from './sync-job.js';
import { acquireFileLock } from './write-registry.js';
import { briefTemplate, installId, readProjectBrief, saveProjectBriefText, stateRoot, BRIEF_FILENAME, CURRENT_FILENAME, JOURNAL_FILENAME, MAX_BRIEF_BODY_BYTES, PLAN_FILE } from './working-state.js';
import { compileForApp } from '../../mcp/tools/compile.js';
import { createStorageAdapter } from '../../mcp/storage/local.js';

const no = (why) => ({ ok: false, why });
export const BACKUP_RUNS = Object.freeze({ ok: false, why: 'locked', error: 'Back up is running. Nothing was changed. Press again when it is done.' });
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const keyOf = (o) => `${o.n} ${o.server}`;
const isMissing = (err) => err.code === 'ENOENT' || err.code === 'ENOTDIR';
/** Only "not there" is null or empty. Taken for that, a text nobody can open now would be written over. */
const orNone = (none) => (err) => { if (isMissing(err)) return none; throw err; };
const bytesOf = (file) => readFile(file).catch(orNone(null));
const ledgersIn = async (dir) => (await readdir(dir).catch(orNone([]))).filter((f) => /\.jsonl$/i.test(f)).sort();
const isPage = (file) => /^[^/\\]+[/\\]wiki[/\\]/.test(file);
const unsentHere = () => openUnsent({ dir: getCloudUnsentDir(), base: getDomainsDir(), installId: installId() });

/** Each save with all its lines; `line` is the one that counts: made last, of two with the same time the later one. */
async function readLedgers() {
  const dir = cloudSavesDir(getDomainsDir()), saves = new Map(), damaged = [];
  for (const name of await ledgersIn(dir)) {
    const read = await readFile(path.join(dir, name), 'utf8').then(readLedger, () => ({ lines: [], bad: 1 }));
    if (read.bad) damaged.push(name);
    for (const line of read.lines) {
      const s = saves.get(keyOf(line)) || { line, lines: [] };
      s.lines.push(line);
      if (line.made >= s.line.made) s.line = line;
      saves.set(keyOf(line), s);
    }
  }
  return { saves: [...saves.values()], damaged };
}
/**
 * Puts `kept` on each: its left-out lines, of that very try (`made`), each once; `whole`: the save itself, when all of it was
 * kept; `unread`: some are missing, and a file could not be read, so nobody can say that they are gone. → those files
 */
async function readTexts(saves) {
  const found = new Map(saves.map((s) => [`${keyOf(s.line)} ${s.line.made}`, new Map()])), dir = path.join(cloudSavesDir(getDomainsDir()), 'kept'), damaged = [];
  if (saves.length) for (const name of await ledgersIn(dir)) {
    const read = await readFile(path.join(dir, name), 'utf8').then(readKept, () => ({ lines: [], bad: 1 }));
    if (read.bad) damaged.push(`kept/${name}`);
    for (const o of read.lines) { const { field, line, text } = o; found.get(`${keyOf(o)} ${o.made}`)?.set(JSON.stringify([field, line, text]), { field, line, text }); }
  }
  for (const s of saves) {
    s.kept = [...found.get(`${keyOf(s.line)} ${s.line.made}`).values()]; s.whole = null; s.unread = damaged.length > 0 && s.kept.length < s.line.kept;
    if (s.line.kept === 1 && s.kept.length === 1 && s.kept[0].field === 'body') try { const o = JSON.parse(s.kept[0].text); if (typeof o === 'object' && !Array.isArray(o)) s.whole = o; } catch { /* not whole */ }
  }
  return damaged;
}
/** `marked`: the saves he took back. `trouble`: a record that stops every press: { why, server, n }, or `name` for a folder that is none. */
async function readRecords(forList) {
  const unsent = unsentHere(), marked = new Set(), strays = []; let trouble = null;
  try {
    for (const { server, n } of await unsent.folders(strays)) try { if ((await unsent.check(server, n, { forList })).undone) marked.add(keyOf({ server, n })); } catch (err) {
      if (err.code !== 'unsent-damaged') throw err; trouble = { why: err.code, server, n };
    }
  } catch (err) { trouble ??= { why: err.code || 'failed', server: null, n: null }; }
  return { marked, trouble: trouble ?? (strays.length ? { why: 'unsent-damaged', n: null, ...strays[0] } : null) };
}
/** The copies for Undo of a brain by their kind. Of two for one save (stopped, and made again) the newer one counts: it is set last. */
const copiesOf = async (folder) => { await assertUndoReadable(folder); return new Map((await listHealthChanges(folder)).reverse().map((c) => [c.kind, c])); };
/** Every save as it stands today: `folder` of its brain, `files` under their paths of today, `made` the files it once became; `undone`: null when nobody can say.
 *  `forList`: only for looking. The brains are then read once for all saves, and each record once; a press reads everything afresh. */
async function everySave({ forList = false } = {}) {
  let all = null; const once = () => (all ??= allBrains());   // only when a save asks, and gone with this call
  const { saves, damaged } = await readLedgers(), { marked, trouble } = await readRecords(forList), folders = new Map(), twice = new Set(), copies = new Map();
  const dark = (what) => { if (!damaged.includes(what)) damaged.push(what); };   // → undefined: nobody can say it now
  for (const s of saves) {
    const { brain, files, why } = s.line;
    // Two folders with one id: nobody can say which one is meant, so it is none. One that cannot be read may be the second.
    if (!folders.has(brain)) folders.set(brain, await brainFolders(brain, forList ? once : undefined).then((all) => { if (all.length > 1) twice.add(brain); return all.length === 1 ? all[0] : null; }, (err) => dark(`${err.where}/CLAUDE.md`)));
    const folder = folders.get(brain); s.folder = folder ?? null; s.twice = twice.has(brain);
    if (folder && !copies.has(folder)) copies.set(folder, await copiesOf(folder).catch(() => dark(`${folder}: the copies for Undo`)));
    s.copy = copies.get(folder)?.get(undoKind(s.line));
    const today = (list) => (folder ? list.map((f) => f.replace(/^[^/\\]+/, () => folder)) : list);
    s.files = today(files); s.made = today(s.lines.filter((l) => l.state === 'made' && l.files.some(isPage)).at(-1)?.files || []);
    s.undone = marked.has(keyOf(s.line)) || why === 'undone' || s.copy?.status === 'undone' || (folder === undefined || (folder && !copies.get(folder)) ? null : false);
  }
  return { saves, damaged, trouble };
}

const isOfPages = (s) => s.line.state === 'made' && s.line.files.some(isPage);
/** By number: a clock can be put back. The numbers of two servers say nothing about each other: then by time. */
const isNewer = (a, b) => (a.server === b.server ? a.n > b.n : a.at > b.at);
const UNREAD = 'Something here cannot be read now, so nobody can say.';
/** Only the newest: Undo puts whole files back, and a later save has written into the same index and log. */
function undoOf(s, newest) {
  const undoNo = s.undone ? 'You took it back.' : !isOfPages(s) ? 'Only pages can be undone.' : s.undone === null ? UNREAD : newest.get(s.line.brain) !== s ? 'A newer save came into this brain.'
    : s.copy?.status !== 'ready' ? 'This computer has no copy of how it was before.' : null;
  return { undo: undoNo ? null : { domain: s.folder, id: s.copy.id }, undoNo };
}
/** `no`: why bringBack() refuses, else null; `backNo`: in words, where he deleted it or took it back. One answer for list and press. */
async function backOf(s) {
  const not = (code, backNo = null) => ({ no: code, backNo });
  if (s.undone) return not('not-possible', `You took it back yourself.${s.whole ? ' Its text can be copied.' : s.unread ? ' Its text cannot be read.' : ''}`);
  if (s.line.state !== 'left' || s.line.why !== 'page-gone') return not('not-possible');
  if (!s.whole) return not('not-possible', s.unread ? 'Its text cannot be read.' : 'Its text is not here any more.');
  if (!s.made.length) return not('not-possible', 'Only pages can be brought back. Its text can be copied.');
  if (s.undone === null) return not('brain-unreadable', UNREAD);
  if (!s.folder) return not('brain-gone', 'Its brain is gone, or it is here twice.');
  let unread = false;
  for (const f of s.made) {
    const r = await lstat(path.join(getDomainsDir(), ...f.split(/[\\/]/))).then(() => 'there', (err) => (isMissing(err) ? 'missing' : 'unread'));
    if (r === 'missing') return not(null);
    if (r === 'unread') unread = true;
  }
  return unread ? not('brain-unreadable', UNREAD) : not('there-already', 'Its pages are there.');
}

/** The unread plan of a brain, or null. A read-only copy of a Shared Brain has none: nothing is ever written there. */
const planOf = async (domain) => ((await isDomainReadonly(domain)) ? null : bytesOf(path.join(stateRoot(domain), PLAN_FILE)));
const unix = (bytes) => bytes.toString('utf8').replace(/\r\n/g, '\n');   // git on Windows writes CRLF for the LF that was laid
/** The empty form is no word of his. After a rename it counts as his: then a copy too many is made. */
const isForm = (bytes, domain) => unix(bytes).trim() === briefTemplate(domain).trim();
const appOfPlan = (plan, saves) => appName(saves.flatMap((s) => s.lines).filter((l) => [`plan ${sha256(plan)}`, `plan ${sha256(unix(plan))}`].includes(l.why)).at(-1)?.app);

/**
 * What a person calls a save: → (save) → its title, or null. Pages: as it was sent, and that stands only in the brain's log.md (a
 * summary has no heading, and its file name lost č, š and ž); after an Undo the log is as before, then it is the file's name. A
 * note: the headline of its own journal line. Each file is read once for all saves; one nobody can open takes away its titles only.
 */
function titleReader() {
  const seen = new Map(), once = (rel, read) => seen.get(rel) ?? seen.set(rel, readFile(path.join(getDomainsDir(), ...rel.split('/')), 'utf8').catch(() => '').then((text) => read(text.split(/\r?\n/)))).get(rel);
  const inLog = (lines) => { const out = new Map(); let title = null; for (const l of lines) { if (l.startsWith('## ')) title = / \| (.*)$/.exec(l)?.[1] ?? null; else if (title && l.startsWith('  - summaries/')) out.set(l.slice(4), title); } return out; };
  const inJournal = (lines) => { const out = new Map(); for (const l of lines) try { const { cloud, headline } = JSON.parse(l); if (cloud) out.set(keyOf(cloud), headline); } catch { /* cut or empty */ } return out; };
  return async (s) => {
    const unixed = (list) => list.map((f) => f.replace(/\\/g, '/')), summary = unixed(s.made).map((f) => /^([^/]+\/wiki\/)(summaries\/(.+)\.md)$/.exec(f)).find(Boolean);
    if (summary) return (await once(`${summary[1]}log.md`, inLog)).get(summary[2]) ?? summary[3].replace(/-\d{4}-\d\d-\d\d-[0-9a-f]+$/, '').replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
    // The journal lies beside the note, also where only the note itself is named (he keeps only the latest).
    const dir = unixed(s.files).map((f) => /^(.+\/)[^/]+\.(?:jsonl|md)$/.exec(f)).find((m) => m && [JOURNAL_FILENAME, CURRENT_FILENAME].some((n) => m[0] === m[1] + n))?.[1];
    const headline = dir && (await once(dir + JOURNAL_FILENAME, inJournal)).get(keyOf(s.line)); return typeof headline === 'string' && headline.trim() ? headline : null;
  };
}

export async function lookList() {
  const { saves, damaged, trouble } = await everySave({ forList: true }), newest = new Map(), plans = [], out = [], titleOf = titleReader(), laid = await unsentHere().laidBeside();
  for (const s of saves) if (isOfPages(s) && !s.undone && !(newest.has(s.line.brain) && isNewer(newest.get(s.line.brain).line, s.line))) newest.set(s.line.brain, s);
  const shown = saves.sort((a, b) => Date.parse(b.line.at) - Date.parse(a.line.at) || b.line.n - a.line.n).slice(0, 200);
  damaged.push(...await readTexts(shown.filter((s) => s.line.kept)));
  /** His texts beside a page of it, by the names of their files, while they are there. */
  const besideOf = async (s) => {
    const names = []; for (const x of s.folder ? laid.filter(isOf(s)) : []) if (await lstat(path.join(getDomainsDir(), s.folder, ...x.path.split('/').slice(1, -1), x.name)).then(() => true, () => false)) names.push(x.name); return names;
  };
  for (const s of shown) {
    const { server, n, at, made, app, brain, state, why, kept: leftOut } = s.line, { no: refused, backNo } = await backOf(s), beside = await besideOf(s);
    out.push({
      server, n, at, made, title: await titleOf(s), app: appName(app), brain, domain: brain.startsWith('home:') ? brain.slice(5) : s.folder, state, why: /^plan [0-9a-f]{64}$/.test(why) ? 'plan' : why ?? null,
      files: s.files, leftOut, undone: s.undone, ...undoOf(s, newest), back: refused === null, backNo, ...(s.twice ? { twice: true } : {}), ...(beside.length ? { beside } : {}),
    });
  }
  for (const domain of await listDomains()) try {
    const plan = await planOf(domain), mine = plan && await bytesOf(path.join(stateRoot(domain), BRIEF_FILENAME));
    if (plan) plans.push({ domain, sha: sha256(plan), text: plan.toString('utf8'), app: appOfPlan(plan, saves), briefSha: mine && sha256(mine), brief: mine && !isForm(mine, domain) ? (await readProjectBrief(domain, domain)).text ?? unix(mine) : null });
  } catch { damaged.push(`${domain}/${PLAN_FILE}`); }
  return { ok: true, saves: out, more: saves.length - shown.length, plans, damaged, trouble };
}
const isOf = (s) => (x) => x.server === s.line.server && x.n === s.line.n;
const isIt = (server, n) => (s) => s.line.server === server && s.line.n === n;

export async function lookOne(server, n) {
  const s = (await readLedgers()).saves.find(isIt(server, n));
  if (!s) return no('not-there');
  await readTexts([s]);
  return { ok: true, lines: s.kept, whole: s.whole, unread: s.unread };
}

const SAVE_KIND = /^cloud (\S+) (\d+)$/;
// The one lock of "Back up now" → how to give it back, or null while one runs (its push comes after the lock). In the middle of it
// pages make room and come again, and a page made now would count as his. A folder of records made for it does not stay.
async function takePress() {
  if (getSyncJob().running) return null;
  const dir = getCloudUnsentDir(), isNew = await lstat(dir).then(() => false, isMissing), release = await acquireFileLock(dir, { op: 'cloud-press' });
  return release && (async () => { await release(); if (isNew) await rmdir(dir).catch(() => {}); });
}
/** For the app's Undo: the same lock when it is the Undo of a save; any other change needs none. */
export async function pressForUndo(domain, id) {
  return (await listHealthChanges(domain).catch(() => [])).some((c) => c.id === id && SAVE_KIND.test(c.kind)) ? takePress() : async () => {};
}
const alone = (fn) => async (...args) => {
  const release = await takePress(); if (!release) return BACKUP_RUNS;
  try { return await fn(...args); } finally { await release(); }
};
/** "I have read it": the plan becomes the brief. */
export const readPlan = alone(async (domain, { sha, briefSha }) => {
  // First the list, before a path is made of the name: so never one that leads out of the folder.
  const plan = (await listDomains()).includes(domain) ? await planOf(domain) : null;
  if (!plan) return no('not-there');
  const file = path.join(stateRoot(domain), PLAN_FILE), briefFile = path.join(stateRoot(domain), BRIEF_FILENAME), text = plan.toString('utf8'), mine = await bytesOf(briefFile);
  if (sha256(plan) !== sha || (mine && sha256(mine)) !== briefSha) return no('moved');
  // He can have written in the plan's file. The store would cut a longer text, and what is no UTF-8 would be lost with the file.
  if (plan.length > MAX_BRIEF_BODY_BYTES || !Buffer.from(text).equals(plan)) return no('not-possible');
  // The copy first: a stop between the two leaves a copy too many; the other way round his brief would be gone.
  const beside = `.kept-${new Date().toISOString().replace(/[-:.]/g, '')}`, copy = mine && !isForm(mine, domain) ? briefFile + beside : null;
  if (copy) await writeFileAtomic(copy, mine);
  // `expect` is asked in the store's lock, right before the write: what he types in this moment is not written over. Without
  // `authoredBy` every agent would be told that he typed the plan himself. `replace`: a shorter plan is no slip, he saw both.
  const authoredBy = { kind: 'agent', harness: appOfPlan(plan, (await readLedgers()).saves), instructedBy: 'user' };
  const r = await saveProjectBriefText(domain, domain, text, { expect: briefSha, replace: true, authoredBy });
  if (!r.ok) { if (copy) await rm(copy, { force: true }); return no(r.reason === 'brief-moved' ? 'moved' : r.reason); }
  // Only what he saw goes, and only when the brief holds every line of it. The store changes signs (`<system>`): then his file lies
  // beside it, as it was. Somebody has the lock: it stays unread, he presses again.
  const release = await acquireFileLock(domainPath(domain), { op: 'cloud-plan' });
  if (release) try {
    const now = await bytesOf(file), isWhole = unix(await bytesOf(briefFile) ?? Buffer.alloc(0)).includes(unix(plan).trim());
    if (now && sha256(now) === sha) await (isWhole ? rm(file) : rename(file, file + beside));
  } finally { await release(); }
  return { ok: true, domain };
});
/** The pages of a save he deleted, made again from the kept text by the fold's own maker, in the one brain that carries the id. */
export const bringBack = alone(async (server, n) => {
  const s = (await everySave()).saves.find(isIt(server, n));
  if (!s) return no('not-there');
  await readTexts([s]);
  const { no: refused } = await backOf(s); if (refused) return no(refused);
  // The day is part of the summary's name, fixed where it was made: another one (time zone) would put a second summary beside it.
  const day = s.made.map((f) => /[/\\]summaries[/\\].*-(\d{4}-\d\d-\d\d)-[0-9a-f]+\.md$/.exec(f)?.[1]).find(Boolean) || localDateStamp(new Date(s.line.at));
  const writePages = (args, o) => compileForApp(args, createStorageAdapter({ domainsPath: getDomainsDir() }), o);
  const r = await makeSave({ ...s.line, tool: 'compile_to_wiki', body: s.kept[0].text }, { domain: s.folder, project: s.folder }, { server, day, writePages });
  return r.ok ? { ok: true, domain: s.folder } : no(r.why);
});
// A record nobody can read stops every press. Put aside, never deleted; the server still has the save and is asked for it again.
// `name`: a folder that is no record (a sync tool's copy). Only one that is found here: no path is made of what was sent.
export const setAside = alone(async (server, { n, name = null }) => {
  const unsent = unsentHere(), strays = [], its = name ?? String(n).padStart(10, '0'), box = path.join(getCloudUnsentDir(), server);
  if (name !== null ? !(await unsent.folders(strays), strays.some((s) => s.server === server && s.name === name)) : await lstat(path.join(box, its)).then(() => false, isMissing)) return no('not-there');
  // Only what check() calls damaged. A file that cannot be opened for a moment is thrown on: its text may be whole.
  if (name === null && await unsent.check(server, n).then(() => true, (err) => { if (err.code !== 'unsent-damaged') throw err; })) return no('not-damaged');
  await rename(path.join(box, its), path.join(box, `.damaged-${name ?? n}-${Date.now()}`));   // with a dot in front it is in no list
  return { ok: true };
});
/** After an Undo of the app: not made again. Never throws, for the undo is done; without the mark the fold finds the pages gone. */
export async function markUndone(change) {
  const of = SAVE_KIND.exec(change?.kind);
  if (of) try { await unsentHere().undone(of[1], Number(of[2])); } catch { /* see above */ }
}
/** An Undo that was stopped is finished at the next start, without a mark. "Back up now" asks here before a record goes; where this cannot look it throws, and none goes. */
export async function markMissed() {
  const unsent = unsentHere(), copies = new Map(); let all = null; const once = () => (all ??= allBrains());
  for (const { server, n, save, undone } of await unsent.list()) if (!undone) for (const folder of await brainFolders(save.brain, once)) {
    if (!copies.has(folder)) copies.set(folder, await copiesOf(folder));
    if (copies.get(folder).get(undoKind({ server, n }))?.status === 'undone') await unsent.undone(server, n);
  }
}
