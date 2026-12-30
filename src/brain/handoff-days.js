/**
 * src/brain/handoff-days.js — v4.24.1: THE OLDER HANDOFFS OF ONE PROJECT, for a person to read (the day view).
 *
 * The journals name every save (working-state.js listProjectSaves); this file finds the TEXT of as many as it can, in
 * this order, and says for each where it is from:
 *   latest · previous   the two copies the store keeps beside the journal
 *   kept                the project's `handoffs/` folder (handoff-files.js), where the headline says it was put
 *   deleted · coming    it says so and the text is not there: a person deleted it, or (the headline came by the fast
 *                       lane, which does not carry that folder) the other computer's next backup brings it. Such a save
 *                       is NEVER looked up in Backup's history: a deleted text would come back on the screen
 *   backup              an earlier version of those two files in Backup's own history on this computer, and in what the
 *                       fast lane sent and received (`refs/curator-lane-sent/*`, `refs/curator-lane/*`)
 *   headline            nothing but the headline was kept
 * A text belongs to a save when its own "Saved:" time and its computer are that save's, and it says the save's name or its
 * headline: two agents can save in the same moment, and a project that took over an older one may have renamed the name.
 *
 * WHAT IT COSTS. Nothing until a person opens the day view: two git processes that only read (sync.js laneGit: the one
 * limiter), one reading at a time, kept while git and the files are as they were and at most 15 minutes unused. It
 * writes nothing and asks GitHub nothing.
 *
 * FOR A PERSON'S SCREEN ONLY. Reachable from routes/, never from mcp/, the CLI, the phone's index or a team's branch
 * (scripts/test-handoff-days.js holds that): an agent is given the latest handoff and nothing of this.
 */
import path from 'node:path';
import { statSync, readdirSync, readFileSync } from 'node:fs';
import * as ws from './working-state.js';
import { laneGit, laneContext, savedTimeOf } from './sync.js';
import { lookAt, readNames } from './work-history.js';
import { loadLaneView } from './lane-read.js';
import { formerNamesOf } from './project-names.js';
import { getDomainsDir } from './config.js';
import { localDateStamp } from './local-date.js';
import { harnessId } from './harness-names.js';
import { keepingFacts } from './handoff-keeping.js';
import { HANDOFFS_DIRNAME, parseDayName, dayName, savesOfDay } from './handoff-format.js';
import { registerIdleCache } from './idle-caches.js';

/** A year of one busy agent is about 6 MB of journal. */
export const JOURNAL_BYTES = 16 * 1024 * 1024;
/** At most this many texts of Backup's history, and this much of them. */
export const MAX_BACKUP_TEXTS = 3000;
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
export const SEARCH_MAX = 60;
export const SEARCH_MIN_CHARS = 2;
export const SEARCH_MAX_CHARS = 100;

const cache = new Map();   // `<domain>/<project>` → { fp, value: Promise }
const touch = registerIdleCache('handoff-days', { size: () => cache.size, clear: () => cache.clear() });
/** TEST-ONLY */
export function __resetHandoffDays() { cache.clear(); }

const textKey = (machine, ms) => `${machine}\n${ms}`;
const plain = (text) => ws.neutraliseProtocol(String(text || '')).slice(0, ws.MAX_STATE_BYTES);
/** A handoff without its first lines (title, headline, who and when): the page says those itself. */
export function bodyOf(text) {
  return String(text || '').replace(/^\uFEFF?# Working state[^\n]*\r?\n+/, '').replace(/^>[^\n]*\r?\n+/, '').replace(/^_Machine:[^\n]*_\r?\n*/, '');
}

// ── Backup's history ─────────────────────────────────────────────────────

const statKey = (p) => { try { const s = statSync(p); return `${s.size}.${s.mtimeMs}`; } catch { return '-'; } };
/** What the history is made of: moves with every commit and every arrival of the fast lane. No process. */
function historyMark(gitDir) {
  const parts = ['HEAD', 'packed-refs', 'refs/heads/main'].map((f) => statKey(path.join(gitDir, f)));
  for (const d of ['refs/curator-lane', 'refs/curator-lane-sent']) {
    let names = [];
    try { names = readdirSync(path.join(gitDir, d)).sort(); } catch { names = []; }
    for (const n of names) parts.push(n + statKey(path.join(gitDir, d, n)));
  }
  return parts.join('|');
}

/** Has this history no commit yet (Backup is connected and has not run)? */
function noBackupYet(gitDir) {
  const read = (f) => { try { return readFileSync(path.join(gitDir, f), 'utf8'); } catch { return ''; } };
  const m = /^ref: (refs\/heads\/\S+)/.exec(read('HEAD'));
  return !!m && !read(m[1]) && !read('packed-refs').split('\n').some((l) => l.endsWith(' ' + m[1]));
}

/** The computer whose `current.md` or `previous.md` this is, when it lies in one of `folders`; else null. */
export function pairComputerOf(p, folders) {
  const s = String(p).split('/');
  if (!/^(?:current|previous)\.md$/.test(s[s.length - 1]) || s.some((x) => !x || x === '.' || x === '..')) return null;
  for (const f of folders) {
    const n = f.split('/').length;
    // Beside the domain's own work streams stand its projects: `<project>/<stream>/…` is one level deeper, never taken here.
    if (!p.startsWith(f + '/') || s.length !== n + 3) continue;
    return s[n + 1];
  }
  return null;
}

/** { state: 'off'|'ok'|'failed', texts: Map<computer + time, [text]> } */
async function readBackupTexts(folders, fromOldest) {
  const texts = new Map();
  let ctx = null;
  try { ctx = await laneContext(); } catch { ctx = null; }
  if (!ctx || !ctx.configured || !ctx.gitDir) return { state: 'off', texts };
  try {
    const { stdout } = await laneGit(['--literal-pathspecs', '--no-optional-locks', 'log', '--format=', '--raw', '-z', '--no-renames', '--no-abbrev',
      ...(noBackupYet(ctx.gitDir) ? [] : ['HEAD']), '--glob=refs/curator-lane/*', '--glob=refs/curator-lane-sent/*', '--', ...folders]);
    const want = new Map();   // blob → computer, the newest first
    const f = String(stdout).split('\0');
    for (let i = 0; i + 1 < f.length; i++) {
      const m = /^\s*:\d+ \d+ [0-9a-f]+ ([0-9a-f]+) \w/.exec(f[i]);
      if (!m) continue;
      const computer = /^0+$/.test(m[1]) ? null : pairComputerOf(f[++i], folders);
      if (computer && !want.has(m[1])) want.set(m[1], computer);
    }
    if (!want.size) return { state: 'ok', texts };
    // More than one reading holds: once handoffs are kept, the ones looked for here are the old ones.
    const ids = [...want.keys()]; const ask = fromOldest ? ids.slice(-MAX_BACKUP_TEXTS) : ids.slice(0, MAX_BACKUP_TEXTS);
    const { stdout: out } = await laneGit(['cat-file', '--batch'], { raw: true, input: ask.join('\n') + '\n' });
    let bytes = 0;
    for (let at = 0; at < out.length && bytes < MAX_BACKUP_BYTES;) {
      const nl = out.indexOf(10, at);
      if (nl < 0) break;
      const [id, type, size] = out.toString('utf8', at, nl).split(' ');
      if (type !== 'blob') { at = nl + 1; continue; }
      const n = Number(size); const blob = out.subarray(nl + 1, nl + 1 + n);
      at = nl + 1 + n + 1;
      const ms = savedTimeOf(blob);
      const k = ms === null ? '' : textKey(want.get(id), ms);
      if (!k) continue;
      const text = plain(blob.toString('utf8'));
      bytes += text.length;
      if (texts.has(k)) texts.get(k).push(text); else texts.set(k, [text]);
    }
    return { state: 'ok', texts };
  } catch (err) {
    console.error('[handoff-days] the backup’s history could not be read:', String((err && err.message) || err).slice(0, 200));
    return { state: 'failed', texts: new Map() };
  }
}

/** The text of this very save among those of its moment, or null: it names the save, or carries its headline. */
export function textOfSave(texts, r) {
  const line = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const l = texts || [];
  return l.find((t) => t.slice(0, 2000).includes(` · Scope: ${r.stream} · `)) || l.find((t) => { const m = /^> (.*)$/m.exec(t.slice(0, 2000)); return !!m && !!r.headline && line(m[1]) === line(r.headline); }) || null;
}

// ── The kept day files ───────────────────────────────────────────────────

const DAY = 24 * 60 * 60 * 1000;
/** The day files of a project that are there: Set of names. */
function dayFilesOf(domain, prefix) {
  try { return new Set(readdirSync(ws.resolveInsideState(domain, prefix + HANDOFFS_DIRNAME)).filter((n) => parseDayName(n))); } catch { return new Set(); }
}
/** Where a save's text would be: the saving computer's day, which may be the day before or after this one's. */
function namesFor(r) {
  const agent = ws.slugSegment(harnessId(r.harness || null) || '') || 'agent';
  return [0, -DAY, DAY].map((d) => dayName(r.at + d, agent, r.machine));
}
/** One save's text out of the files, or null. `open(name)` → its saves. */
function keptText(r, names, open) {
  for (const n of namesFor(r)) {
    if (!names.has(n)) continue;
    // Two saves of one moment are told apart; of a person's two versions the later. One whose first lines a person took out counts by its time.
    const l = open(n).filter((s) => s.at === r.at).map((s) => s.text).reverse();
    const hit = textOfSave(l, r) || (l.length === 1 && !/ · Scope: /.test(l[0].slice(0, 2000)) ? l[0] : null);
    if (hit) return hit;
  }
  return null;
}
const openerOf = (domain, prefix) => {
  const had = new Map();
  return (name) => {
    if (!had.has(name)) { let v = []; try { v = savesOfDay(readFileSync(ws.resolveInsideState(domain, `${prefix}${HANDOFFS_DIRNAME}/${name}`), 'utf8')); } catch { v = []; } had.set(name, v); }
    return had.get(name);
  };
};
let localJournal = (domain, rel) => { try { return readFileSync(ws.resolveInsideState(domain, rel), 'utf8'); } catch { return ''; } };
const realLocalJournal = localJournal;
/** TEST-ONLY */
export function __setLocalJournalForTest(fn) { localJournal = fn || realLocalJournal; }

// ── One project ──────────────────────────────────────────────────────────

async function layoutOf(domain, project) {
  const own = project === domain;
  let projects = [];
  if (own) { const l = await ws.scanStateLayout(domain); projects = l.projects.map((p) => p.project); }
  const former = own ? [] : await formerNamesOf(domain, project);
  const base = `${domain}/state`;
  return { own, folders: own ? [base] : [project, ...former].map((n) => `${base}/${n}`), notMine: new Set(projects) };
}

async function readProject(domain, project, layout) {
  const r = await ws.listProjectSaves(domain, { project, tailBytes: JOURNAL_BYTES, ideas: true });
  if (!r || !r.ok) return { ok: false, reason: (r && r.reason) || 'io' };
  // A handoff whose journal lost its line (a damaged or missing file) is there all the same. It says nothing about `kept`: that is no old version.
  const told = new Set(r.saves.filter((s) => s.kind !== 'spec').map((s) => `${s.scope}/${s.machine}/${s.at}`));
  for (const p of r.pairs) if (Number.isFinite(p.currentAt) && !told.has(`${p.scope}/${p.machine}/${p.currentAt}`)) r.saves.push({ at: p.currentAt, scope: p.scope, machine: p.machine, harness: p.currentHarness, headline: p.currentHeadline, bytes: p.currentBytes, model: null });
  r.saves.sort((a, b) => b.at - a.at);
  const prefix = layout.own ? '' : `${project}/`;
  const names = dayFilesOf(domain, prefix);
  const pairOf = new Map(r.pairs.map((p) => [`${p.scope}/${p.machine}`, p]));
  const hasCopy = (s) => { const p = pairOf.get(`${s.scope}/${s.machine}`); return !!p && (p.currentAt === s.at || p.previousAt === s.at); };
  // Backup's history is asked only for what was never kept.
  const older = r.saves.filter((s) => s.kind !== 'spec' && s.kept !== true && !hasCopy(s));
  const backup = older.length ? await readBackupTexts(layout.folders, r.saves.some((s) => s.kept === true)) : { state: 'none', texts: new Map() };
  const journals = new Map();
  // The day file travels with Backup, together with its headline: a headline in this computer's own journal file means it was here.
  const arrived = (s) => {
    const rel = `${prefix}${s.scope}/${s.machine}/journal.jsonl`;
    if (!journals.has(rel)) journals.set(rel, new Set([...localJournal(domain, rel).matchAll(/"at":"([^"]+)"/g)].map((m) => m[1])));   // read once: a tidied year asks thousands of times
    return journals.get(rel).has(new Date(s.at).toISOString());
  };
  const whereOf = (s) => (namesFor({ ...s, stream: s.scope }).some((n) => names.has(n)) ? 'kept' : arrived(s) ? 'deleted' : 'coming');
  const seen = new Set();
  const rows = [];
  const { agentOf, computerOf } = await readNames([{ saves: r.saves.map((s) => ({ ...s, on: s.savedOn || s.machine })) }], Date.now());
  for (const s of r.saves) {
    const key = `${s.scope}/${s.machine}/${s.at}/${s.kind || ''}`;
    if (seen.has(key)) continue;   // a line that stands twice is one save
    seen.add(key);
    const p = pairOf.get(`${s.scope}/${s.machine}`);
    const plan = s.kind === 'spec' ? s.version || 0 : null;
    const a = agentOf({ ...s, on: s.savedOn || s.machine }); const c = computerOf(s.savedOn || s.machine);
    rows.push({
      at: s.at, date: localDateStamp(new Date(s.at)), stream: s.scope, machine: s.machine,
      agentId: a.id, agent: a.name, computer: c.name, computerKey: c.key, here: c.here,
      model: s.model, bytes: s.bytes, harness: s.harness, kept: s.kept, curator: s.curator, headline: s.headline, plan, tasks: s.tasks || [],
      from: plan !== null ? 'plan' : p && p.currentAt === s.at ? 'latest' : p && p.previousAt === s.at ? 'previous' : s.kept === true ? whereOf(s) : textOfSave(backup.texts.get(textKey(s.machine, s.at)), { stream: s.scope, headline: s.headline }) ? 'backup' : 'headline',
    });
  }
  return { ok: true, rows, backup, names, prefix, arrived, partial: r.partial === true };
}

/** The saves of one project with where each text is, newest first. One reading at a time, kept while nothing changed. */
async function projectRows(domain, project) {
  touch();
  const layout = await layoutOf(domain, project);
  const root = layout.own ? ws.stateRoot(domain) : ws.resolveInsideState(domain, project);
  const scopes = root ? (() => { try { return readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory() && ws.isSafeSegment(e.name) && !layout.notMine.has(e.name)).map((e) => e.name); } catch { return []; } })() : [];
  const look = await lookAt(domain, layout.own ? '' : `${project}/`, scopes);
  let ctx = null;
  try { ctx = await laneContext(); } catch { ctx = null; }
  let lane = null;
  try { lane = await loadLaneView(); } catch { lane = null; }
  const fp = [look.fp, [...dayFilesOf(domain, layout.own ? '' : `${project}/`)].join(), ctx && ctx.configured ? historyMark(ctx.gitDir) : 'off', layout.folders.join(','), getDomainsDir()].join('\n');
  const key = `${domain}/${project}`;
  const had = cache.get(key);
  if (had && had.fp === fp && had.lane === lane) return had.value;
  const value = readProject(domain, project, layout);
  cache.set(key, { fp, lane, value });
  const v = await value.catch((err) => { if (cache.get(key) && cache.get(key).value === value) cache.delete(key); throw err; });
  // What could not be read is asked again next time.
  if ((!v.ok || v.backup.state === 'failed') && cache.get(key) && cache.get(key).value === value) cache.delete(key);
  return v;
}

const iso = (ms) => new Date(ms).toISOString();
/** A row as the page gets it. */
const rowOut = (r, latest) => ({
  at: iso(r.at), stream: r.stream, machine: r.machine, agentId: r.agentId, agent: r.agent, computer: r.computer, here: r.here,
  model: r.model, bytes: r.bytes, headline: r.headline, plan: r.plan, from: r.from, ...(r.tasks.length ? { tasks: r.tasks } : {}), ...(r === latest ? { latest: true } : {}),
});
const newestOf = (rows) => rows.find((r) => r.plan === null) || null;
const hasText = (r) => !['headline', 'plan', 'deleted', 'coming'].includes(r.from);
/** A file is there; is this save in it? One a person cut out of it was deleted; one whose headline came by the fast lane alone is not here yet. */
const seenIn = (v, open) => (r) => (r.from === 'kept' && keptText(r, v.names, open) === null ? { ...r, from: v.arrived({ at: r.at, scope: r.stream, machine: r.machine }) ? 'deleted' : 'coming' } : r);

/**
 * The days of a project and the saves of one of them. `o.day` 'YYYY-MM-DD' (none, or one without a save: the newest).
 *   { ok, domain, project, day, today, days: [{ date, n: handoffs, text: of them with a text, plans }] (oldest first),
 *     rows: [the day's saves, newest first], backup: 'off'|'ok'|'failed', partial }
 */
export async function handoffDays(domain, project, o = {}) {
  const v = await projectRows(domain, project);
  if (!v.ok) return v;
  const by = new Map();
  for (const r of v.rows) {
    const d = by.get(r.date) || { date: r.date, n: 0, text: 0, plans: 0 };
    if (r.plan !== null) d.plans++; else { d.n++; if (hasText(r)) d.text++; }
    by.set(r.date, d);
  }
  const days = [...by.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const latest = newestOf(v.rows);
  const day = by.has(o.day) ? o.day : days.length ? days[days.length - 1].date : null;
  return {
    ok: true, domain, project, day, today: localDateStamp(new Date()), days,
    rows: v.rows.filter((r) => r.date === day).map(seenIn(v, openerOf(domain, v.prefix))).map((r) => rowOut(r, latest)), total: v.rows.filter((r) => r.plan === null).length,
    backup: v.backup.state, partial: v.partial, folder: v.names.size > 0, ...keepingFacts(v.rows.filter((r) => r.plan === null)),
  };
}

const sameSave = (o) => (r) => r.stream === o.stream && r.machine === o.computer && r.at === Date.parse(o.at) && r.plan === null;

/** One save's text: { ok, row, text: string|null, next: the row that replaced it|null }. */
export async function handoffText(domain, project, o) {
  const v = await projectRows(domain, project);
  if (!v.ok) return v;
  const latest = newestOf(v.rows);
  const i = v.rows.findIndex(sameSave(o));
  if (i < 0) return { ok: false, reason: 'save-not-found' };
  const open = openerOf(domain, v.prefix);
  const r = seenIn(v, open)(v.rows[i]);
  let text = null;
  if (r.from === 'kept') text = plain(keptText(r, v.names, open));
  else if (r.from === 'backup') text = textOfSave(v.backup.texts.get(textKey(r.machine, r.at)), r);
  else if (hasText(r)) {
    const got = await ws.readHandoffAt(domain, { project, scope: r.stream, machine: r.machine, at: iso(r.at) });
    if (got && got.ok && typeof got.text === 'string') text = got.text;
  }
  let next = null;
  for (let k = i - 1; k >= 0 && !next; k--) { const x = v.rows[k]; if (x.stream === r.stream && x.machine === r.machine && x.plan === null) next = x; }
  return { ok: true, row: rowOut(r, latest), text: text === null ? null : bodyOf(text), next: next ? rowOut(next, latest) : null };
}

const flat = (t) => t.replace(/\s+/g, ' ');
/** The words around the first place `q` stands in a text: { before, hit, after } or null. */
export function snippetOf(text, q) {
  const t = flat(text); const m = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu').exec(t);   // never over a lower-cased copy: some letters grow in it
  if (!m) return null;
  const i = m.index; const end = i + m[0].length;
  const from = Math.max(0, i - 34); const to = end + 46;
  return { before: (from > 0 ? '…' : '') + t.slice(from, i), hit: m[0], after: t.slice(end, to) + (to < t.length ? '…' : '') };
}

/** Every handoff of the project whose headline or text (where there is one) holds `q`. The newest SEARCH_MAX, and how many there are. */
export async function searchHandoffs(domain, project, q) {
  const v = await projectRows(domain, project);
  if (!v.ok) return v;
  const latest = newestOf(v.rows);
  const want = flat(String(q)).trim().toLowerCase();
  const hits = [];
  let total = 0;
  const days = new Set();
  const open = openerOf(domain, v.prefix); const see = seenIn(v, open);
  for (const row of v.rows) {
    if (row.plan !== null) continue;
    const r = see(row);
    const inHead = flat(r.headline || '').toLowerCase().includes(want);
    let snippet = null;
    if (!inHead && hasText(r)) {
      const text = r.from === 'kept' ? plain(keptText(r, v.names, open)) : r.from === 'backup' ? textOfSave(v.backup.texts.get(textKey(r.machine, r.at)), r) : ((await ws.readHandoffAt(domain, { project, scope: r.stream, machine: r.machine, at: iso(r.at) })) || {}).text;
      snippet = text ? snippetOf(bodyOf(text), want) : null;
    }
    if (!inHead && !snippet) continue;
    total++; days.add(r.date);
    if (hits.length < SEARCH_MAX) hits.push({ ...rowOut(r, latest), ...(snippet ? { snippet } : {}) });
  }
  return { ok: true, q: String(q), total, days: days.size, rows: hits };
}
