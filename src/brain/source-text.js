/**
 * The kept text of a source (v4.22.0): everything the PDF, text or Markdown file said,
 * so that a detail no page carries can still be found. A page is a selection; this is not.
 *
 *   <domain>/sources/<summary slug>.<first 8 hex of the text's sha256>.txt
 *
 * WHY THERE, AND WHY SO NAMED.
 *   · Inside the domain, so Backup carries it, a renamed or deleted domain takes it along
 *     and Trash brings it back. The original in raw/ stays on its computer, as before.
 *   · Outside wiki/ and not .md: no page list, count, Health check, Shared Brain, phone
 *     index or Obsidian graph sees it. Each of those reads `.md` under wiki/ only.
 *   · The name says which summary it belongs to and what is in it, so the same text is the
 *     same file on every computer.
 *
 * ONE TEXT FOR EACH SUMMARY. A changed source replaces the text before it (Backup's
 * history has the old one): two would answer one question with two figures. Two computers
 * that each changed the source still meet with two files after a merge. Which came last is
 * then read from the line every change leaves in the synced `.raw-manifest.jsonl`, never
 * from a file's time, which a merge sets anew. Backup removes the other after the merge
 * (sync.js, settleMerge). Where no line decides, both stay and neither is read.
 *
 * A FILE IS A KEPT TEXT ONLY WHEN ITS NAME HOLDS THE HASH OF WHAT IS IN IT. A brain built
 * elsewhere may have a sources/ folder of its own, and a date is eight hex digits
 * (`meeting.20261217.txt`): such a file is the person's, never read, replaced or removed.
 *
 * A kept text whose summary is gone is not read any more. It is removed only by a
 * person's press (Wiki health), never by itself.
 *
 * Reachable from mcp/: never writes to stdout.
 */
import path from 'path';
import { createHash } from 'crypto';
import { lstat, mkdir, readdir, readFile } from 'fs/promises';
import { domainPath, wikiPath, listDomains, isDomainReadonly } from './files.js';
import { writeFileAtomic } from './atomic-write.js';
import { parseFrontmatter } from './wiki-read.js';
import { sourceTextStamp } from './sync-deletions.js';
import { registerIdleCache } from './idle-caches.js';
import { withHealthUndo, removeWikiFile, undoHealthChange, discardUndoneChange } from './health-undo.js';

export const SOURCES_DIR = 'sources';
/** GitHub refuses a file over 100 MB; no text a person reads comes near this. */
export const MAX_KEPT_BYTES = 20 * 1024 * 1024;
const NAME_RE = /^([^/\\\0]+)\.([0-9a-f]{8})\.txt$/;

export function sourcesPath(domain) { return path.join(domainPath(domain), SOURCES_DIR); }

const sha256 = (x) => createHash('sha256').update(x).digest('hex');
const nameFor = (summaryPath, text) => `${path.posix.basename(summaryPath, '.md')}.${sourceTextStamp(text)}.txt`;

/** The folder, when it is a real one: a link could lead a write or a read out of the domain. */
async function realDir(domain) {
  try { return (await lstat(sourcesPath(domain))).isDirectory(); } catch { return false; }
}

async function namesIn(dir, re) {
  try { return (await readdir(dir, { withFileTypes: true })).filter((d) => d.isFile() && re.test(d.name)).map((d) => d.name); } catch { return []; }
}

/**
 * Of several texts for one summary, the one kept last: the same answer on every computer.
 * null when the records do not say.
 */
function lastKept(texts, records) {
  if (texts.length < 2) return texts[0] || null;
  let best = null;
  for (const r of records) {
    if (r.summaryPath !== texts[0].summaryPath || typeof r.keptText !== 'string' || typeof r.keptAt !== 'string') continue;
    const text = texts.find((t) => t.stamp === r.keptText);
    const at = `${r.keptAt} ${r.keptText}`;
    if (text && (!best || at > best.at)) best = { at, text };
  }
  return best && best.text;
}

// Which files were read and found to be what their name says: path → { key, yes }.
const CHECKED = new Map();
const touch = registerIdleCache('kept-text-names', { size: () => CHECKED.size, clear: () => CHECKED.clear() });
/** Does the name hold the hash of the text? Each file is read once, and again when it changed. */
async function nameIsTrue(abs, stamp, st) {
  const key = `${st.size} ${st.mtimeMs} ${st.ctimeMs}`;
  const had = CHECKED.get(abs);
  if (had && had.key === key) return had.yes;
  let yes = false;
  if (st.size <= 2 * MAX_KEPT_BYTES) { try { yes = sourceTextStamp(await readFile(abs)) === stamp; } catch { return false; } }
  CHECKED.set(abs, { key, yes });
  touch();
  return yes;
}

/** Every kept text on disk, with the summary it names. `live`: that page exists. `current`: the one to read. */
async function keptOnDisk(domain) {
  if (!(await realDir(domain))) return [];
  const pages = new Set(await namesIn(path.join(wikiPath(domain), 'summaries'), /\.md$/));
  const out = [];
  for (const name of await namesIn(sourcesPath(domain), NAME_RE)) {
    const [, slug, stamp] = NAME_RE.exec(name);
    let st;
    const abs = path.join(sourcesPath(domain), name);
    try { st = await lstat(abs); } catch { continue; }
    if (!(await nameIsTrue(abs, stamp, st))) continue;
    out.push({ name, summaryPath: `summaries/${slug}.md`, bytes: st.size, truncated: false, stamp, live: pages.has(`${slug}.md`) });
  }
  const bySummary = new Map();
  for (const k of out) bySummary.set(k.summaryPath, [...(bySummary.get(k.summaryPath) || []), k]);
  let records = [];
  if ([...bySummary.values()].some((v) => v.length > 1)) records = await (await import('./raw-store.js')).readManifest(domain);
  for (const texts of bySummary.values()) {
    const last = lastKept(texts, records);
    for (const k of texts) { k.current = k === last; k.replaced = Boolean(last) && k !== last; }
  }
  return out;
}

/**
 * The texts that can be read, one for a summary.
 * `truncated` is always false: the whole text is kept. `stamp` changes when the text does.
 * @param {string} domain
 * @returns {Promise<Array<{ name: string, summaryPath: string, bytes: number, truncated: boolean, stamp: string }>>}
 */
export async function listKeptTexts(domain) {
  return (await keptOnDisk(domain)).filter((k) => k.live && k.current)
    .sort((a, b) => a.summaryPath.localeCompare(b.summaryPath))
    .map(({ live, current, replaced, ...k }) => k);
}

/**
 * @param {string} domain
 * @param {string} name  a `name` from listKeptTexts
 * @returns {Promise<string|null>}  null when there is no such kept text
 */
export async function readKeptText(domain, name) {
  if (typeof name !== 'string' || !NAME_RE.test(name) || !(await realDir(domain))) return null;
  const abs = path.join(sourcesPath(domain), name);
  try { return (await lstat(abs)).isFile() ? await readFile(abs, 'utf8') : null; } catch { return null; }
}

/**
 * Remove every text of a domain that a later one for the same summary replaced. Called
 * after a text is kept, and by Backup after a merge. Where the records do not say which
 * came last, nothing goes. Returns the names removed.
 */
export async function dropReplacedTexts(domain) {
  const gone = [];
  for (const k of (await keptOnDisk(domain)).filter((x) => x.replaced)) {
    await removeWikiFile(path.join(sourcesPath(domain), k.name), { force: true });
    gone.push(k.name);
  }
  return gone;
}

/**
 * Keep one source's whole text beside its summary, in place of the text kept before. The
 * new one is on disk before the old one goes. The caller has just written that page.
 * Throws a plain sentence when it cannot; the page stands either way.
 * @returns {Promise<{ name: string, bytes: number, created: boolean }|null>} null for no text
 */
export async function keepSourceText(domain, { summaryPath, text }) {
  if (typeof text !== 'string' || !text.trim() || !/^summaries\/[^/\\\0]+\.md$/.test(String(summaryPath))) return null;
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes > MAX_KEPT_BYTES) throw new Error(`its text is ${Math.round(bytes / 1024 / 1024)} MB, over the ${MAX_KEPT_BYTES / 1024 / 1024} MB that is kept`);
  const dir = sourcesPath(domain);
  await mkdir(dir, { recursive: true });
  if (!(await realDir(domain))) throw new Error(`"${SOURCES_DIR}" is not an ordinary folder`);
  const name = nameFor(summaryPath, text);
  const mine = (await keptOnDisk(domain)).filter((k) => k.summaryPath === summaryPath);
  const had = await readKeptText(domain, name) === text;
  if (had && mine.length === 1) return { name, bytes, created: false };
  if (!had) await writeFileAtomic(path.join(dir, name), text, 'utf8');
  const stamp = NAME_RE.exec(name)[2];
  const { appendKeptTextRecord } = await import('./raw-store.js');
  const recorded = await appendKeptTextRecord(domain, { summaryPath, keptText: stamp });
  // Without its line the order would not be known, so the old text goes here and now.
  if (recorded) await dropReplacedTexts(domain);
  else for (const k of mine) if (k.name !== name) await removeWikiFile(path.join(dir, k.name), { force: true });
  return { name, bytes, created: !had };
}

// ── Sources that were added before (Wiki health's one press) ─────────────────

// An original that holds no readable text (a scan): the row must not offer it for ever.
// This computer, this run; the preview names it each time it is opened.
const unreadable = new Set();

/**
 * Which summaries have no kept text, and where their original is:
 *   { here: [{ path, source, absPath, key }], elsewhere: [{ path, source }], gone: [{ name, path }] }
 * No original is opened. A summary that names no file (a saved chat, an agent's page, a
 * web address) has none and is in no list.
 */
async function survey(domain) {
  const { resolveRawSource, readManifest, looksLikeExternalSource } = await import('./raw-store.js');
  const kept = await keptOnDisk(domain);
  const has = new Set(kept.filter((k) => k.current).map((k) => k.summaryPath));
  const summaries = path.join(wikiPath(domain), 'summaries');
  let recorded = null;
  const out = { here: [], elsewhere: [], gone: kept.filter((k) => !k.live).map((k) => ({ name: k.name, path: k.summaryPath })) };
  for (const file of (await namesIn(summaries, /\.md$/)).sort()) {
    const rel = `summaries/${file}`;
    if (has.has(rel)) continue;
    let source = null;
    try { source = parseFrontmatter(await readFile(path.join(summaries, file), 'utf8')).frontmatter?.source; } catch { continue; }
    if (typeof source !== 'string' || !source.trim()) {
      if (!recorded) recorded = new Map((await readManifest(domain)).filter((r) => typeof r.filename === 'string').map((r) => [r.summaryPath, r.filename]));
      source = recorded.get(rel);
    }
    if (typeof source !== 'string' || !source.trim() || looksLikeExternalSource(source)) continue;
    const raw = await resolveRawSource(domain, source);
    if (!raw.ok) { if (raw.reason === 'missing') out.elsewhere.push({ path: rel, source }); continue; }
    out.here.push({ path: rel, source: raw.filename, absPath: raw.absPath, key: `${raw.absPath}\n${raw.bytes}\n${raw.mtime}` });
  }
  return out;
}

/** For the Health tab's row: how many a press would keep, and how many it would remove. */
export async function countKeepable(domain) {
  if (domain.startsWith('shared-') || await isDomainReadonly(domain)) return null;
  const s = await survey(domain);
  return { keep: s.here.filter((x) => !unreadable.has(x.key)).length, remove: s.gone.length };
}

/**
 * The plan for one press. Reads every original (no AI, no cost), so the number and the
 * size shown are the ones written.
 *   { domain, items: [{ path, source, bytes }], skipped: [{ path, source, reason }], gone, bytes, basis }
 */
export async function planKeptTexts(domain) {
  if (!(await listDomains()).includes(domain)) { const e = new Error('No domain by that name.'); e.status = 404; e.code = 'unknown-domain'; throw e; }
  if (domain.startsWith('shared-') || await isDomainReadonly(domain)) {
    const e = new Error('A shared brain\'s copy is read-only here; no text is kept in it.'); e.status = 409; e.code = 'read-only'; throw e;
  }
  const { extractText } = await import('./ingest.js');
  const { whyNotText } = await import('./text-decode.js');
  const s = await survey(domain);
  const items = [];
  const skipped = s.elsewhere.map((x) => ({ ...x, reason: 'not-on-this-computer' }));
  for (const x of s.here) {
    let text = null;
    try { text = await extractText(x.absPath); } catch { text = null; }
    const bytes = text ? Buffer.byteLength(text, 'utf8') : 0;
    if (!text || !text.trim() || bytes > MAX_KEPT_BYTES || (!/\.pdf$/i.test(x.source) && whyNotText(text))) {
      unreadable.add(x.key);
      skipped.push({ path: x.path, source: x.source, reason: bytes > MAX_KEPT_BYTES ? 'too-large' : 'no-text' });
    } else items.push({ path: x.path, source: x.source, bytes, name: nameFor(x.path, text), absPath: x.absPath });
  }
  const basis = 'kt-' + sha256([domain, ...items.map((i) => i.name), '', ...s.gone.map((g) => g.name)].join('\n')).slice(0, 40);
  return { domain, items, skipped, gone: s.gone, bytes: items.reduce((n, i) => n + i.bytes, 0), basis };
}

/** The plan without what the person left out; null when `skip` names something not in it. */
export function chooseKept(plan, skip) {
  const drop = new Set(skip);
  const known = new Set([...plan.items.map((i) => i.path), ...plan.gone.map((g) => g.name)]);
  if ([...drop].some((x) => !known.has(x))) return null;
  return { ...plan, items: plan.items.filter((i) => !drop.has(i.path)), gone: plan.gone.filter((g) => !drop.has(g.name)) };
}

/** Write the plan as one change of Wiki health, undone as a whole for 30 days. */
export async function applyKeptTexts(domain, plan) {
  const { extractText } = await import('./ingest.js');
  let kept = 0;
  let removed = 0;
  const words = () => [kept ? `Kept the full text of ${kept} source${kept === 1 ? '' : 's'}` : '',
    removed ? `${kept ? 'removed' : 'Removed'} ${removed} text${removed === 1 ? '' : 's'} whose summary is gone` : ''].filter(Boolean).join(', ');
  try {
    const result = await withHealthUndo(domain, { kind: 'kept-texts', title: words }, async () => {
      for (const it of plan.items) {
        const text = await extractText(it.absPath);
        if (nameFor(it.path, text) !== it.name) { const e = new Error(`"${it.source}" changed since the preview.`); e.code = 'changed'; throw e; }
        await keepSourceText(domain, { summaryPath: it.path, text });
        kept++;
      }
      for (const g of plan.gone) { await removeWikiFile(path.join(sourcesPath(domain), g.name), { force: true }); removed++; }
      return { kept, removed };
    });
    return { kept, removed, undo: result.undo ? { domain, id: result.undo.id } : null };
  } catch (err) {
    if (err && err.undo && err.undo.id) {
      try { await undoHealthChange(domain, err.undo.id); await discardUndoneChange(domain, err.undo.id).catch(() => false); }
      catch (e2) { console.error('[source-text] could not put a failed run back:', e2.message); err.undoFailed = true; }
    }
    throw err;
  }
}
