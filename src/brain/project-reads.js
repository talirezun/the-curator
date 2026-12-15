/**
 * src/brain/project-reads.js — v4.19.0 (contract v4190 §10, F14, owner 2026-12-15):
 * "AN AGENT HARNESS THAT READ THIS PROJECT HERE CAN CONTINUE IT."
 *
 * ONE answer for every surface (the project page, the sidebar, Home, Setup):
 * when did each agent harness on THIS computer last READ this project? The
 * proof is the usage log (a successful get_project_context or
 * get_working_state of this very domain and project); who is credited is
 * in-use.js readRowOf, which credits nobody when unclear. A SAVE proves the
 * same and is already known, for longer, from the project's own journal
 * (in-use.js attributeSaves): the two facts stay apart so a screen can say
 * which one it was, and whoever asks "can it continue?" takes either.
 *
 * ── WHY IT IS ALSO KEPT ──────────────────────────────────────────────────
 * The log keeps about 7,000 calls in each of two files. When it is trimmed the
 * proof would go with it, and a working harness would turn back to "Ready to
 * start". So the app keeps the newest time per harness and project:
 *
 *   <user data>/.project-reads.json   0600, atomic, names and times only, never
 *   { "v": 1, "reads": { "<domain>/<project>": { "<harness>": "<ISO time>" } } }   synced
 *
 * `keepProjectReads()` is its ONE writer, and only the app's own background
 * work calls it (server start, the travel tick, a needs run), never a request
 * for a page: a GET writes nothing, and the answer does not need it, because
 * `projectReadsHere()` always joins the kept times with the log as it is now.
 * A first read is written at once, a newer time of the same pair once a day.
 * A file that cannot be read counts as empty and is not replaced.
 *
 * "Remove from this computer" forgets: a read older than the newest removal of
 * that harness (Setup's run log) does not count and is dropped from the file.
 * Never writes to stdout.
 */
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { userDataPath } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';
import { readRowOf, sessionsFromUsage, CLAUDE_APP_ROW, CLAUDE_CODE_ROW } from './in-use.js';

export const READS_FILE = '.project-reads.json';
export const READS_MAX_BYTES = 512 * 1024;
export const READS_MAX_PROJECTS = 1000;
/** A newer time of a pair already kept is written at most once in this long. */
export const REWRITE_AFTER_MS = 24 * 60 * 60 * 1000;

const SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
const keyOf = (domain, project) => `${domain}/${project}`.toLowerCase();
const isKey = (k) => { const p = String(k).split('/'); return p.length === 2 && p.every((x) => SLUG_RE.test(x)); };
/** The file (a pure resolver). It belongs in paths.js: see R-API.md, requests. */
export const projectReadsFile = () => userDataPath(READS_FILE);

/** Sessions (sessionsFromUsage) → Map key → Map harness → ms. Pure. */
export function readsOfSessions(sessions, { connected = [] } = {}) {
  const out = new Map();
  for (const s of sessions || []) {
    if (!s || !Array.isArray(s.proofs) || !s.proofs.length) continue;
    const row = readRowOf(s, { connected });
    if (!row) continue;
    for (const p of s.proofs) put(out, keyOf(p.domain, p.project), row, p.at);
  }
  return out;
}
function put(map, key, harness, at) {
  if (!isKey(key) || !SLUG_RE.test(String(harness)) || !Number.isFinite(at)) return;
  if (!map.has(key)) map.set(key, new Map());
  const m = map.get(key);
  if (!(m.get(harness) >= at)) m.set(harness, at);
}

/** The newest removal of each harness from this computer that was not undone (Setup's runs). Pure. → Map id → ms */
export function removalsOf(rows) {
  const out = new Map();
  const undone = new Set((rows || []).filter((r) => r && r.kind === 'undo' && r.complete === true).map((r) => r.undoes));
  for (const r of rows || []) {
    const at = r && r.kind === 'remove' && !undone.has(r.runId) ? Date.parse(r.at) : NaN;
    if (!Number.isFinite(at)) continue;
    for (const it of r.items || []) if (it && it.part === 'mcp' && typeof it.harness === 'string' && !(out.get(it.harness) >= at)) out.set(it.harness, at);
  }
  return out;
}
async function removals() {
  try { return removalsOf((await import('./setup-install/runs.js')).readRuns().rows); } catch { return new Map(); }
}

/** The kept times: { state: 'ok'|'absent'|'unreadable', reads: Map }. Every key and time is checked again. Never throws. */
export async function readKept(file = projectReadsFile()) {
  let text;
  try { text = await readFile(file, 'utf8'); } catch (err) { return { state: err && err.code === 'ENOENT' ? 'absent' : 'unreadable', reads: new Map() }; }
  const reads = new Map();
  try {
    if (Buffer.byteLength(text) > READS_MAX_BYTES) return { state: 'unreadable', reads };
    const j = JSON.parse(text);
    if (!j || j.v !== 1 || !j.reads || typeof j.reads !== 'object' || Array.isArray(j.reads)) return { state: 'unreadable', reads };
    for (const [k, m] of Object.entries(j.reads)) {
      if (!m || typeof m !== 'object') continue;
      // A time ahead of this clock proves nothing about today: it is left out.
      for (const [h, at] of Object.entries(m)) { const t = Date.parse(at); if (t <= Date.now() + 60000) put(reads, k.toLowerCase(), h, t); }
    }
    return { state: 'ok', reads };
  } catch { return { state: 'unreadable', reads: new Map() }; }
}

async function usageSessions() {
  try { const { readUsageLinesUnion } = await import('./mcp-usage.js'); return sessionsFromUsage(await readUsageLinesUnion()); } catch { return []; }
}

/**
 * Which of the two Claude rows is connected on this computer, from their own
 * settings files. Only asked when a session needs it (Claude Code whose parent
 * app is not known). Never throws.
 */
async function connectedClaude() {
  try {
    const os = (await import('node:os')).default;
    const { collectMachineSetup } = await import('./setup-check.js');
    const home = process.env.CURATOR_TEST_SETUP_HOME || os.homedir();
    return collectMachineSetup({ home, repo: '', skillsDir: null, domainsDir: null, repoSkills: null })
      .filter((r) => (r.id === CLAUDE_APP_ROW || r.id === CLAUDE_CODE_ROW) && r.configured).map((r) => r.id);
  } catch { return []; }
}
const needsConnected = (sessions) => (sessions || []).some((s) => s && s.client === CLAUDE_CODE_ROW && !s.app && (s.proofs || []).length);

/**
 * THE ONE ANSWER. Reads the log and the kept file; writes nothing; never throws.
 *   sessions, connected   pass them when the caller has read them already
 * → { at(domain, project, harness) → ISO|null, newest(domain, project) → ISO|null, all: Map }
 */
export async function projectReadsHere({ sessions = null, connected = null } = {}) {
  const ss = sessions || await usageSessions();
  const rows = Array.isArray(connected) ? connected : needsConnected(ss) ? await connectedClaude() : [];
  const [kept, gone] = await Promise.all([readKept(), removals()]);
  return makeReads(joinReads(kept.reads, readsOfSessions(ss, { connected: rows }), gone));
}

/** Kept and live times, the newest of each pair, without what a removal has forgotten. Pure. */
export function joinReads(kept, live, gone = new Map()) {
  const all = new Map();
  for (const src of [kept, live]) for (const [k, m] of src || []) for (const [h, at] of m) if (!(gone.get(h) >= at)) put(all, k, h, at);
  return all;
}

/** The lookups over a joined map. Pure. */
export function makeReads(all = new Map()) {
  const iso = (v) => (Number.isFinite(v) ? new Date(v).toISOString() : null);
  const of = (d, p) => all.get(keyOf(d, p)) || new Map();
  return { at: (d, p, h) => iso(of(d, p).get(h)), newest: (d, p) => { const v = [...of(d, p).values()]; return v.length ? iso(Math.max(...v)) : null; }, all };
}

let _keeping = null;
/** Write what the log proves and the file does not have yet. Background only. Never throws. → { written, reason? } */
export function keepProjectReads(opts = {}) {
  if (_keeping) return _keeping;
  _keeping = keep(opts).catch(() => ({ written: false, reason: 'io' })).finally(() => { _keeping = null; });
  return _keeping;
}
async function keep({ sessions = null, connected = null } = {}) {
  const file = projectReadsFile();
  const kept = await readKept(file);
  if (kept.state === 'unreadable') return { written: false, reason: 'unreadable' };
  const ss = sessions || await usageSessions();
  const live = readsOfSessions(ss, { connected: Array.isArray(connected) ? connected : needsConnected(ss) ? await connectedClaude() : [] });
  const gone = await removals();
  const next = joinReads(kept.reads, new Map(), gone);
  let changed = [...kept.reads].some(([k, m]) => [...m.keys()].some((h) => !(next.get(k) && next.get(k).has(h))));
  for (const [k, m] of live) {
    for (const [h, at] of m) {
      if (gone.get(h) >= at) continue;
      const had = next.get(k) && next.get(k).get(h);
      if (had !== undefined && at - had < REWRITE_AFTER_MS) continue;
      put(next, k, h, at); changed = true;
    }
  }
  if (!changed) return { written: false };
  // Bounded: the projects read most recently are kept.
  const rows = [...next].map(([k, m]) => [k, m, Math.max(...m.values())]).sort((a, b) => b[2] - a[2]).slice(0, READS_MAX_PROJECTS).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const reads = Object.fromEntries(rows.map(([k, m]) => [k, Object.fromEntries([...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([h, at]) => [h, new Date(at).toISOString()]))]));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFileAtomic(file, `${JSON.stringify({ v: 1, reads })}\n`, { encoding: 'utf8', mode: 0o600 });
  return { written: true };
}
