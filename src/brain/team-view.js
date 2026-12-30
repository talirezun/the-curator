/**
 * src/brain/team-view.js — v4.19.0: what a Team project IS, as pure rules.
 *
 * Formats, limits, validators, the hash a person's acceptance is bound to, and
 * the ONE rule that turns the owner's record, the Tasks and everybody's answers
 * into a view (CONTRACT-v4190 §0, §2, §3, §5, §7.5). No I/O, no clock, no
 * stdout: it is reachable from mcp/. It WRITES nothing and decides nothing for a
 * person; a person's presses live in team-record.js, which mcp/ cannot load.
 *
 * ── THE FOUR RULES EVERYTHING HERE SERVES ────────────────────────────────
 * 1. WHO WROTE IT IS WHERE IT WAS STORED. `copies[].person` and `.computer` are
 *    the branch's name, handed in by the transport. No field inside a file is
 *    ever read as the author.
 * 2. ANOTHER PERSON'S TEXT IS DATA. It passes `clean` (neutraliseProtocol), a
 *    size cap and a `from`; a task becomes work only by an answer found in this
 *    person's OWN state folder. A copy of their own branch does not count: if
 *    GitHub could not be asked, that copy may be somebody else's.
 * 3. WHAT IS SENT IS COMPOSED, never filtered: composeTeamProject() names every
 *    field that leaves. Nothing copies a local file into a branch.
 * 4. NOTHING REMOTE IS EVER A PATH. Another person's agent is written
 *    `u200:codex@1a2b3c4d`, which isAgent() refuses.
 */
import { createHash, randomBytes } from 'crypto';
import { cleanComputerName } from './computer-name-rule.js';
import { normaliseHarness } from './harness-names.js';
import {
  parseSpec, serialiseSpec, taskBoard, isAgent, TASK_ID_RE, REPORT_STATES, reportStateOf, reportWire, settleDone, REVIEW_RESULTS, MAX_TASK_NOTE_CHARS, prOf,
  SPEC_MAX_BYTES, PUBLISHED_AGENT_RE,
} from './spec.js';

export const TEAM_FORMAT = 1;
export const TEAM_LIMITS = Object.freeze({
  jsonBytes: 64 * 1024, specBytes: SPEC_MAX_BYTES, handoffBytes: 8 * 1024,
  files: 200, branchBytes: 2 * 1024 * 1024, branches: 64, nameChars: 40, projectNameChars: 64,
});
export const MAX_TEAM_HANDOFF_CHARS = 4000;
/** Stands in a published copy for an agent whose computer has no number here yet. */
export const UNKNOWN_COMPUTER = '00000000';

const sha256 = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40,64}$/;
const REVIEW_COMMIT_RE = /^[0-9a-f]{7,40}$/;
const COMPUTER_RE = /^[0-9a-f]{8}$/;
const KEY_RE = /^u([1-9][0-9]{0,11})-[0-9a-f]{8}$/;
const BRANCH_RE = /^u([1-9][0-9]{0,11})\/([0-9a-f]{8})$/;
const REPO_RE = /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9._-]{1,100}$/i;
const LOGIN_RE = /^[a-z0-9][a-z0-9_-]{0,38}$/i;
const AGENT_ID_RE = /^[a-z0-9][a-z0-9._-]{0,39}$/;

// ── identities ───────────────────────────────────────────────────────────

export const isPersonId = (n) => Number.isSafeInteger(n) && n > 0 && n < 1e12;
export const isComputerId = (s) => typeof s === 'string' && COMPUTER_RE.test(s) && s !== UNKNOWN_COMPUTER;
export const isProjectKey = (s) => typeof s === 'string' && KEY_RE.test(s);
export const isTeamRepo = (s) => typeof s === 'string' && REPO_RE.test(s) && !/\/\.{1,2}$/.test(s);
export const isLogin = (s) => typeof s === 'string' && LOGIN_RE.test(s);
export const ownerOfKey = (key) => (isProjectKey(key) ? Number(KEY_RE.exec(key)[1]) : null);
export const newProjectKey = (ownerId) => (isPersonId(ownerId) ? `u${ownerId}-${randomBytes(4).toString('hex')}` : null);
export function newComputerId() {
  let id = UNKNOWN_COMPUTER;
  while (id === UNKNOWN_COMPUTER) id = randomBytes(4).toString('hex');
  return id;
}
/** The folder and file name that stands for a repository (GitHub names ignore case). */
export const teamRepoKey = (repo) => (isTeamRepo(repo) ? sha256(`github:${repo.toLowerCase()}`).slice(0, 12) : null);
/** `u200/1a2b3c4d` → { person, computer }, or null. The ONLY place a person's identity comes from. */
export function parseTeamBranch(name) {
  const m = typeof name === 'string' ? BRANCH_RE.exec(name) : null;
  return m && isComputerId(m[2]) ? { person: Number(m[1]), computer: m[2] } : null;
}
/** A person's name, under the computer-name rule (≤ 40, no control or direction characters), or null. */
export function cleanPersonName(s) {
  const n = cleanComputerName(s);
  return n ? cleanComputerName(tidyTeamText(n).text) : null;
}

/** One path of a branch against the CLOSED list (§0). Null for anything else. */
export function matchTeamPath(rel) {
  if (rel === 'format.json') return { kind: 'format' };
  if (rel === 'member.json') return { kind: 'member' };
  const m = typeof rel === 'string' ? /^projects\/(u[0-9]+-[0-9a-f]{8})\/(.+)$/.exec(rel) : null;
  if (!m || !isProjectKey(m[1])) return null;
  const key = m[1];
  const named = { 'team.json': 'team', 'SPEC.md': 'spec', 'me.json': 'me', 'answers.jsonl': 'answers', 'reports.json': 'reports' };
  if (Object.prototype.hasOwnProperty.call(named, m[2])) return { kind: named[m[2]], key };
  const t = /^tasks\/(T-\d{3,9})\.md$/.exec(m[2]);
  return t ? { kind: 'handoff', key, task: t[1] } : null;
}
export function teamFileCap(kind) {
  return kind === 'handoff' ? TEAM_LIMITS.handoffBytes : kind === 'spec' ? TEAM_LIMITS.specBytes : TEAM_LIMITS.jsonBytes;
}
/** A branch's file list: every path known, every size and the whole within the caps. */
export function vetTeamTree(entries) {
  const list = Array.isArray(entries) ? entries : [];
  if (list.length > TEAM_LIMITS.files) return { ok: false, reason: 'team-over-cap', path: null };
  let total = 0;
  const seen = new Set();
  for (const e of list) {
    const p = e && e.path;
    const k = matchTeamPath(p);
    if (!k || seen.has(p)) return { ok: false, reason: 'team-bad-path', path: String(p).slice(0, 120) };
    seen.add(p);
    const size = Number(e.size);
    if (!Number.isInteger(size) || size < 0 || size > teamFileCap(k.kind)) return { ok: false, reason: 'team-over-cap', path: p };
    total += size;
  }
  return total > TEAM_LIMITS.branchBytes ? { ok: false, reason: 'team-over-cap', path: null } : { ok: true };
}

/** `codex/<machine>` → what the team sees of that agent: its harness, never its scope or machine. */
export function publicAgent(harness) {
  const h = normaliseHarness(harness);
  const id = h ? String(h.id).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 40) : '';
  const label = h ? cleanPersonName(h.label) : null;
  return id && AGENT_ID_RE.test(id) && label ? { id, label } : { id: 'agent', label: 'Agent' };
}
export const personRef = (id) => `u${id}`;
export const agentRef = (person, agentId, computer) => `u${person}:${agentId}@${computer}`;

// ── what another person's text may contain ───────────────────────────────

// A character nobody sees, by Unicode's own list, plus the C1 controls and the
// annotation marks. Three uses are ordinary writing and stay: a joiner after a
// letter or an emoji (Persian, the Indic scripts, emoji families), the emoji
// look marker after an emoji, and the three flags spelled with hidden letters
// (England, Scotland, Wales).
const FLAGS = ['gbeng', 'gbsct', 'gbwls'].map((w) => `\u{1F3F4}${[...w].map((c) => String.fromCodePoint(0xE0000 + c.codePointAt(0))).join('')}\u{E007F}`).join('|');
const UNSEEN_RE = new RegExp(`(${FLAGS})|[\\p{Default_Ignorable_Code_Point}\\u0080-\\u009f\\ufff9-\\ufffb]`, 'gu');
const LETTER_RE = /^[\p{L}\p{M}\p{Extended_Pictographic}\p{Emoji_Modifier}]$/u;
const EMOJI_RE = /^[\p{Extended_Pictographic}\p{Regional_Indicator}]$/u;
const before = (s, i) => { const lo = s.charCodeAt(i - 1); return i <= 0 ? '' : lo >= 0xdc00 && lo <= 0xdfff && i > 1 ? s.slice(i - 2, i) : s[i - 1]; };
function ordinary(s, i, ch) {
  const p = before(s, i);
  if (!p) return false;
  if (ch === '\ufe0f' || ch === '\ufe0e') return EMOJI_RE.test(p) || (/[0-9#*]/.test(p) && s[i + 1] === '\u20e3');
  if (ch !== '\u200c' && ch !== '\u200d') return false;
  if (p === '\ufe0f') return EMOJI_RE.test(before(s, i - 1));
  return p > '\u007f' && LETTER_RE.test(p);
}
/**
 * THE ONE CLEANING of text that travels between people: here, once, on the way
 * in (and, with the same result, on the way out). The person who decides and
 * the agent that works get the same string, and offerHash covers that string.
 * `removed` says what was taken out: `hidden-characters` (letters nobody can
 * see, direction controls) and `long-gaps` (more than two empty lines or forty
 * spaces in a row, which push a warning out of sight). Pure and idempotent.
 */
export function tidyTeamText(value) {
  if (typeof value !== 'string') return { text: '', removed: [] };
  let hidden = false;
  let text = value.replace(/\r\n/g, '\n').replace(/[\r\v\f\u2028\u2029]/g, ' ')
    .replace(UNSEEN_RE, (m, flag, i, all) => { if (flag || ordinary(all, i, m)) return m; hidden = true; return ''; });
  const seen = text;
  text = text.replace(/[^\S\n]{41,}|\u2800{41,}/g, ' '.repeat(40)).replace(/\n(?:[\t \u00a0\u2800\u3000]*\n){3,}/g, '\n\n\n');
  return { text, removed: [...(hidden ? ['hidden-characters'] : []), ...(text !== seen ? ['long-gaps'] : [])] };
}
const same = (x) => x;
/** A block (goal, decisions, short handoff): tidied, its markers neutralised LAST, no line a heading. */
const blockText = (v, clean = same) => clean(tidyTeamText(v).text).replace(/^([ \t]*)(#{1,6})(\s)/gm, '$1\\$2$3');
/** At most `max` units, never half a character. */
const cut = (s, max) => (s.length <= max ? s : s.slice(0, max).replace(/[\ud800-\udbff]$/, ''));
/** What was taken out of each part of a Spec, read from its lines: an invisible letter may sit anywhere in one. */
function removedFrom(raw) {
  const out = { goal: [], decisions: [], tasks: new Map() };
  const add = (list, more) => { for (const x of more) if (!list.includes(x)) list.push(x); };
  let section = null; let body = []; let task = null;
  const close = () => { if (section === 'goal' || section === 'decisions') add(out[section], tidyTeamText(body.join('\n')).removed); body = []; };
  for (const line of String(raw || '').split(/\r?\n/)) {
    const t = tidyTeamText(line);
    const h = /^##[ \t]+(.+?)[ \t]*$/.exec(t.text);
    if (h) { close(); section = h[1].trim().toLowerCase(); task = null; if (section === 'goal' || section === 'decisions') add(out[section], t.removed); continue; }
    if (section === 'goal' || section === 'decisions') { body.push(line); continue; }
    if (section !== 'tasks') continue;
    const m = /^- \[[ x]\] (T-\d{3,9})\b/.exec(t.text);
    if (m) { task = m[1]; if (!out.tasks.has(task)) out.tasks.set(task, []); } else if (!/^[ \t]{2,}\S/.test(t.text)) task = null;
    if (task) add(out.tasks.get(task), t.removed);
  }
  close();
  return out;
}

// ── text ─────────────────────────────────────────────────────────────────

function oneLine(v, max, clean) {
  if (typeof v !== 'string') return '';
  // Cleaned LAST: folding whitespace can complete a marker that the raw text hid.
  const t = clean(tidyTeamText(v.slice(0, 16 * 1024)).text.slice(0, max * 8).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim());
  const cp = [...t];
  return cp.length > max ? `${cp.slice(0, max - 1).join('')}…` : t;
}
const iso = (v) => (typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v)) ? new Date(Date.parse(v)).toISOString() : null);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const GENERIC_HOSTS = new Set(['mac', 'macbook', 'macbook-pro', 'macbook-air', 'mac-mini', 'mac-studio', 'imac', 'laptop', 'desktop', 'computer',
  'windows', 'linux', 'ubuntu', 'debian', 'fedora', 'server', 'localhost', 'home', 'work', 'agent']);
const PATH_HEAD = String.raw`(?:~[\\/]|/(?:Users|home|root|private|Volumes|mnt|media|tmp|var|opt|srv|usr|workspaces?)/|[A-Za-z]:[\\/](?!/)|\\\\)`;
const QUOTED_PATH_RE = new RegExp(String.raw`(['"${'`'}])${PATH_HEAD}[^'"${'`'}\n]*\1`, 'g');
const BARE_PATH_RE = new RegExp(String.raw`(?<![A-Za-z0-9._~-])${PATH_HEAD}[^\s'"${'`'}<>|,;()\[\]{}]*`, 'g');
/**
 * A SECOND net under rule 3, for the free text an agent wrote for the team:
 * machine names (`<hostname>-<install id>`), install ids, hostnames and folder
 * paths on a computer become a neutral word. Deterministic in (text, machines).
 */
export function scrubTeamText(text, machines = []) {
  let t = typeof text === 'string' ? text : '';
  if (!t) return '';
  t = t.replace(QUOTED_PATH_RE, '(a folder on my computer)').replace(BARE_PATH_RE, '(a folder on my computer)');
  const words = new Set();
  for (const m of machines) {
    if (typeof m !== 'string' || m.length < 4) continue;
    words.add(m);
    const tail = /^(.*)-([0-9a-f]{4,16})$/i.exec(m);
    const host = tail ? tail[1] : m;
    if (tail && tail[2].length >= 6) words.add(tail[2]);
    if (host.length >= 4 && !GENERIC_HOSTS.has(host.toLowerCase())) words.add(host);
  }
  for (const w of [...words].sort((a, b) => b.length - a.length || (a < b ? -1 : 1))) {
    if (GENERIC_HOSTS.has(w.toLowerCase())) continue;
    t = t.replace(new RegExp(`(?<![A-Za-z0-9])${esc(w)}(?![A-Za-z0-9])`, 'gi'), '(my computer)');
  }
  return t;
}

/** Is this pull request one of the project's OWN repository (`https://github.com/owner/name`)? `#12` always means that one. */
export function prIsOwn(pr, repoUrl) {
  if (/^#\d+$/.test(pr || '')) return true;
  const own = typeof repoUrl === 'string' && repoUrl ? `${repoUrl.replace(/\/+$/, '')}/pull/`.toLowerCase() : null;
  return !!own && typeof pr === 'string' && pr.toLowerCase().startsWith(own) && /^\d+$/.test(pr.slice(own.length));
}
/** A pull request somewhere else, in words: which repository and which number, and no address to open. */
export function prInWords(pr) {
  const m = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)$/.exec(pr || '');
  return m ? `number ${m[2]} in ${m[1]}` : null;
}

/** Only `#12` and a pull request address on github.com leave or enter. Everything else is dropped. */
export function safePr(v) {
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(/^https\[:\]\/\//i, 'https://');
  if (/^#?\d{1,9}$/.test(s)) return `#${s.replace('#', '')}`;
  return /^https:\/\/github\.com\/[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}\/pull\/\d{1,9}$/.test(s) ? s : null;
}

// ── the record in project.json (`team`) ──────────────────────────────────

function removedList(v) {
  const out = [];
  for (const r of Array.isArray(v) ? v.slice(0, 64) : []) {
    if (!r || typeof r !== 'object' || !isPersonId(r.person) || out.some((x) => x.person === r.person)) continue;
    const until = {};
    if (r.until && typeof r.until === 'object' && !Array.isArray(r.until)) {
      for (const [c, k] of Object.entries(r.until).slice(0, 64)) if (isComputerId(c) && typeof k === 'string' && COMMIT_RE.test(k)) until[c] = k;
    }
    out.push({ person: r.person, until, at: iso(r.at) });
  }
  return out;
}
const num = (v) => (Number.isInteger(v) && v >= 0 && v < 1e9 ? v : null);
const agentId = (v) => (typeof v === 'string' && AGENT_ID_RE.test(v) ? v : 'agent');
/** The part of a record only the owner decides, from project.json or from the owner's published team.json. */
function ownerPart(o, ownerId) {
  const oc = o.orchestrator && typeof o.orchestrator === 'object' ? o.orchestrator : {};
  const nx = o.next && typeof o.next === 'object' ? o.next : null;
  const prev = [];
  for (const p of Array.isArray(o.previous) ? o.previous.slice(0, 8) : []) {
    if (p && isPersonId(p.person) && num(p.since) !== null) prev.push({ person: p.person, since: p.since });
  }
  return {
    orchestrator: isPersonId(oc.person) ? { person: oc.person, agent: agentId(oc.agent), since: num(oc.since) ?? 0 } : { person: ownerId, agent: 'agent', since: 0 },
    previous: prev,
    next: nx && isPersonId(nx.person) && num(nx.offer) ? { person: nx.person, offer: nx.offer } : null,
    removed: removedList(o.removed).filter((r) => r.person !== ownerId),
    stopped: iso(o.stopped),
  };
}

/** What was settled when Backup joined two computers' presses (team-merge.js), while that is still the newest version. */
function combinedOf(c, version) {
  if (!c || typeof c !== 'object' || c.version !== version) return null;
  return { removed: (Array.isArray(c.removed) ? c.removed : []).filter(isPersonId).slice(0, 64), stopped: c.stopped === true, requestGone: c.requestGone === true, plannerBack: c.plannerBack === true, restarted: c.restarted === true };
}

/**
 * `project.json`'s `team` → { state, rec }. `none`: no such key. `newer`: a
 * later version wrote it (read as newer, never rewritten). `unreadable`: there
 * is something, and it is not a record — a role is never guessed from it.
 */
export function normaliseTeam(o) {
  if (o === undefined) return { state: 'none', rec: null };
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { state: 'unreadable', rec: null };
  if (Number.isInteger(o.v) && o.v > TEAM_FORMAT) return { state: 'newer', rec: null };
  const me = o.me && typeof o.me === 'object' ? o.me : {};
  const owner = ownerOfKey(o.key);
  const bad = o.v !== TEAM_FORMAT || !owner || !isTeamRepo(o.repo) || !isPersonId(me.id)
    || (o.role !== 'owner' && o.role !== 'member') || !num(o.version) || (o.role === 'owner') !== (owner === me.id);
  if (bad) return { state: 'unreadable', rec: null };
  const orch = o.orchestrates && typeof o.orchestrates === 'object' ? o.orchestrates : null;
  return {
    state: 'ok',
    rec: {
      v: TEAM_FORMAT, repo: o.repo, key: o.key, owner, role: o.role, version: o.version,
      name: typeof o.name === 'string' ? [...o.name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()].slice(0, TEAM_LIMITS.projectNameChars).join('') : '',
      ownerName: cleanPersonName(o.ownerName),
      me: { id: me.id, login: isLogin(me.login) ? me.login : null, name: cleanPersonName(me.name) },
      share: { handoffs: !(o.share && o.share.handoffs === false) },
      joinedAt: iso(o.joinedAt), leftAt: iso(o.leftAt), deleteSent: o.deleteSent === true,
      combined: combinedOf(o.combined, o.version),
      orchestrates: orch && num(orch.offer) ? { offer: orch.offer, answer: orch.answer === 'accepted' ? 'accepted' : 'declined' } : null,
      ...(o.role === 'owner' ? ownerPart(o, owner) : {}),
    },
  };
}

// ── reading a branch (every field re-validated; unknown fields ignored) ──

function json(text) {
  try { const o = JSON.parse(text); return o && typeof o === 'object' ? o : null; } catch { return null; }
}
export function parseMember(text) {
  const o = json(text) || {};
  return { name: cleanPersonName(o.name), computerName: cleanPersonName(o.computer && o.computer.name) };
}
export function parseMe(text) {
  const o = json(text);
  if (!o || Array.isArray(o)) return null;
  const agents = [];
  for (const a of Array.isArray(o.agents) ? o.agents.slice(0, 32) : []) {
    if (!a || typeof a !== 'object' || typeof a.id !== 'string' || !AGENT_ID_RE.test(a.id)) continue;
    agents.push({ id: a.id, label: cleanPersonName(a.label) || a.id, lastSaved: iso(a.lastSaved) });
  }
  return {
    joinedAt: iso(o.joinedAt), leftAt: iso(o.leftAt), share: { handoffs: !(o.share && o.share.handoffs === false) }, agents,
    orchestrates: num(o.orchestrates) || null, orchestratesAgent: agentId(o.orchestratesAgent), declined: num(o.declined) || null,
  };
}
/** The owner's published record. `key` must be the folder's, so a record cannot be moved to another project. */
export function parseTeamRecord(text, key) {
  const o = json(text);
  if (!o || Array.isArray(o) || o.v !== TEAM_FORMAT || o.key !== key || !num(o.version)) return null;
  return { version: o.version, name: typeof o.name === 'string' ? o.name : '', ...ownerPart(o, ownerOfKey(key)) };
}
export const ANSWERS = Object.freeze(['accepted', 'declined', 'given-back']);
export const ANSWER_KINDS = Object.freeze(['build', 'review']);
/** Answer lines, local or published. Anything that is not exactly an answer is skipped. */
export function parseAnswers(text, { local = false } = {}) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    if (!line.trim() || line.length > 2000) continue;
    const a = json(line);
    if (!a || Array.isArray(a) || !TASK_ID_RE.test(a.task || '') || !ANSWER_KINDS.includes(a.kind) || !ANSWERS.includes(a.answer)) continue;
    const at = iso(a.at);
    if (!at || !SHA256_RE.test(a.text || '')) continue;
    if (local ? !(isAgent(a.agent) || a.answer !== 'accepted') || !isProjectKey(a.key) : !(PUBLISHED_AGENT_RE.test(a.agent || '') || a.answer !== 'accepted')) continue;
    out.push({ task: a.task, kind: a.kind, answer: a.answer, text: a.text, agent: typeof a.agent === 'string' ? a.agent.slice(0, 140) : null, at, ...(local ? { key: a.key } : {}) });
  }
  return out;
}
/** `{kind:'computer'}` lines of one's own answers files: which number stands for which machine, per repository. */
export function parseComputerLines(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const a = line.includes('"computer"') ? json(line) : null;
    if (a && a.kind === 'computer' && isComputerId(a.id) && typeof a.repo === 'string') out.push({ repo: a.repo, id: a.id });
  }
  return out;
}
export function parseReports(text, clean) {
  const arr = json(text);
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(arr) ? arr.slice(0, 200) : []) {
    if (!r || typeof r !== 'object' || !TASK_ID_RE.test(r.task || '') || !REPORT_STATES.includes(r.state) || seen.has(r.task)) continue;
    const at = iso(r.at);
    if (!at) continue;
    seen.add(r.task);
    const note = oneLine(r.note, MAX_TASK_NOTE_CHARS, clean);
    const pr = safePr(r.pr);
    const { removed } = tidyTeamText(r.note);
    out.push({ id: r.task, agent: agentId(r.agent), state: reportStateOf(r), at, ...(pr ? { pr } : {}), ...(note ? { note, ...(removed.length ? { removed } : {}) } : {}) });
  }
  return out;
}

/**
 * v4.20.0: results of reviews in the same file, beside the reports. Such an entry has no `state`, so
 * parseReports() here and in v4.19.0 steps over it. No note and no pull request is in it.
 */
export function parseReviews(text) {
  const arr = json(text);
  const out = [];
  const seen = new Set();
  for (const r of Array.isArray(arr) ? arr.slice(0, 400) : []) {
    if (!r || typeof r !== 'object' || r.state !== undefined || !TASK_ID_RE.test(r.task || '') || !REVIEW_RESULTS.includes(r.review) || seen.has(r.task)) continue;
    const at = iso(r.at);
    if (!at) continue;
    seen.add(r.task);
    out.push({
      id: r.task, agent: agentId(r.agent), result: r.review, at, about: SHA256_RE.test(r.about || '') ? r.about : null,
      ...(typeof r.commit === 'string' && REVIEW_COMMIT_RE.test(r.commit) ? { commit: r.commit } : {}),
    });
  }
  return out;
}
/**
 * What a review was about, as one fingerprint every computer works out for itself: the builder's
 * newest report (its OWN time, so no two clocks are ever compared) and the pull request. `at`: ms, or
 * null when the builder had not reported; undefined (nobody can say) gives null, which matches nothing.
 */
export function reviewAbout({ key, task, at, pr }) {
  if (at !== null && !Number.isFinite(at)) return null;
  const p = prOf(safePr(pr) || '');
  return sha256(JSON.stringify(['curator-team-review', 1, key, task, at === null ? '' : new Date(at).toISOString(), p ? p.label : '']));
}

/** A short handoff's file, local (`task-T-009.md`) or published (`tasks/T-009.md`). */
export function renderTaskHandoff({ task, saved, agent, text }) {
  return `---\ncurator-task-handoff: 1\ntask: ${task}\nsaved: ${saved}\nagent: ${agent}\n---\n${text.trim()}\n`;
}
export function parseTaskHandoff(raw, task, clean) {
  const m = /^---\n([\s\S]{0,600}?)\n---\n([\s\S]*)$/.exec(String(raw || '').replace(/\r\n/g, '\n'));
  if (!m) return null;
  const f = {};
  for (const l of m[1].split('\n')) { const p = /^([a-z-]+): (.*)$/.exec(l); if (p) f[p[1]] = p[2].trim(); }
  const saved = iso(f.saved);
  if (f['curator-task-handoff'] !== '1' || f.task !== task || !saved) return null;
  const text = blockText(m[2], clean).trim();
  return text ? { task, saved, agent: agentId(f.agent), text: [...text].slice(0, MAX_TEAM_HANDOFF_CHARS + 60).join(''), removed: tidyTeamText(m[2]).removed } : null;
}

// ── the offer a person answers ───────────────────────────────────────────

/**
 * What an acceptance is bound to: this project, this task, this person, the
 * text they read (title, note, goal) and the NUMBER of the offer (the Tasks
 * version that gave it to them). One changed character, or the same task given
 * away and back, is another offer, and nothing accepted before covers it. Of a
 * REVIEW the pull request is part of it too: it is what the agent will open and
 * run. (A build's is set while the work is done, and reaches its agent only as
 * teamContext() allows.)
 */
export function offerHash({ key, task, kind, person, offer, title, note, goal, pr = null }) {
  if (kind === 'review') return sha256(JSON.stringify(['curator-team-offer', 2, key, task, kind, person, offer || 0, title || '', note || '', goal || '', pr || '']));
  return sha256(JSON.stringify(['curator-team-offer', 1, key, task, kind, person, offer || 0, title || '', note || '', goal || '']));
}

/** The newest answer per (task, kind), by its own time. */
function newestAnswers(list) {
  const m = new Map();
  for (const a of list) {
    const k = `${a.task}/${a.kind}`;
    const cur = m.get(k);
    // A tie is settled towards NOT working.
    if (!cur || a.at > cur.at || (a.at === cur.at && cur.answer === 'accepted')) m.set(k, a);
  }
  return m;
}

// ── the Tasks as they travel ─────────────────────────────────────────────

/** Every machine name a Spec's own text proves it knows: the same on every computer that holds the file. */
function machinesOf(parsed) {
  const f = (parsed && parsed.front) || {};
  const all = [f.orchestrator, ...(f.agents || [])];
  for (const t of parsed.tasks) all.push(t.by, t.review);
  return [...new Set(all.filter(isAgent).map((a) => a.split('/')[1]))].sort();
}
/** A spec's free text as the team reads it: one definition for the sender's file, the sender's own screens AND the receiver. */
function publicTexts(parsed, clean = same) {
  const mc = machinesOf(parsed);
  // A half character (a title cut inside an emoji) becomes U+FFFD on disk, so it
  // must be that here too, or the sender and the reader hash different text.
  const s = (v) => scrubTeamText(tidyTeamText(v || '').text, mc).replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd');
  const line = (v) => clean(s(v).replace(/\s+/g, ' '));
  return {
    title: line(parsed.title), goal: blockText(s(parsed.goal), clean).trim(), decisions: blockText(s(parsed.decisions), clean).trim(),
    tasks: new Map(parsed.tasks.map((t) => [t.id, {
      title: cut(line(t.title).replace(/\|/g, '/').trim(), 200).trim() || t.id,
      note: t.note ? cut(line(t.note).replace(/\|/g, '/').trim(), MAX_TASK_NOTE_CHARS).trim() : '',
    }])),
  };
}

/**
 * The orchestrator's SPEC.md, composed for the branch from what was READ out of
 * the local one: title, goal, decisions and the readable task lines. The
 * changelog, other sections and lines nobody could read stay here.
 */
export function publishSpec({ parsed, key, team, refOf, texts = null }) {
  const x = texts || publicTexts(parsed);
  const f = parsed.front || {};
  const who = (v) => (!v ? null : isAgent(v) ? refOf(v) : v);
  const lines = parsed.tasks.map((t) => {
    const p = x.tasks.get(t.id);
    const pr = safePr(t.pr);
    const parts = [
      `status: ${t.status}`, t.by ? `by: ${who(t.by)}` : null, pr ? `pr: ${pr}` : null, t.needs.length ? `needs: ${t.needs.join(', ')}` : null,
      t.review ? `review: ${who(t.review)}` : null, t.merge === 'you' ? 'merge: you' : null, p.note ? `note: ${p.note}` : null,
    ].filter(Boolean);
    return `- [${t.status === 'merged' ? 'x' : ' '}] ${t.id} ${p.title} | ${parts.join(' | ')}`;
  });
  const body = [`# ${x.title || 'Tasks'}`, '', '## Goal', x.goal, '', '## Decisions', x.decisions, '', '## Tasks', ...lines, ''].join('\n');
  return serialiseSpec({
    project: key, version: f.version || 0, orchestrator: f.orchestrator ? refOf(f.orchestrator) : '', agents: [], saved: f.saved,
    team, people: f.people, offers: f.offers, earlier: f.earlier,   // not `merged`: no new field leaves for the team that Setup does not name before the press (test-setup-team ★)
  }, body);
}

// ── THE VIEW ─────────────────────────────────────────────────────────────

/** Who plans now: the owner's choice, or the person it was offered to once THEY accepted that very offer. */
export function effectiveOrchestrator(R, acceptedOffer) {
  if (R.next && acceptedOffer(R.next.person) === R.next.offer) {
    return { person: R.next.person, since: R.next.offer, previous: [{ person: R.orchestrator.person, since: R.orchestrator.since }, ...R.previous], fromOffer: true };
  }
  return { person: R.orchestrator.person, since: R.orchestrator.since, previous: R.previous, fromOffer: false };
}

/**
 * @param {object} p
 *   rec         normaliseTeam().rec
 *   copies      [{ person, computer, commit, verified, everVerified, login, sentAt, newer, held, files: {path: text} }] — the transport's
 *   checkedAt   ISO | null
 *   clean       REQUIRED: neutraliseProtocol
 *   localSpecs  [{ agent, parsed, version, saved, … }]   this person's own genuine SPEC.md files
 *   localOrchestrator  '<scope>/<machine>' | null        which of my agents plans, when I do
 *   answers     parseAnswers(local) of EVERY own computer's file
 *   reports     collectTaskReports()                      own agents only
 * @returns the view of S-API.md §4, plus `plan` and `internal` for the store.
 */
export function buildTeamView({ rec, copies = [], checkedAt = null, clean, localSpecs = [], localOrchestrator = null, answers = [], reports = [] }) {
  if (typeof clean !== 'function') throw new TypeError('buildTeamView needs clean');
  const { key } = rec; const me = rec.me.id; const ownerId = rec.owner;
  const P = `projects/${key}/`;
  const notices = [];
  // Code, person and task; the sentence beside it is ours and holds no name
  // anybody typed. Who shows it with a name builds it from `person` there.
  const noticeItems = [];
  const say = (code, text, extra = {}) => {
    if (noticeItems.some((x) => x.code === code && x.task === extra.task && x.person === extra.person)) return;
    noticeItems.push({ code, ...extra, text }); notices.push(text);
  };
  // Identity is the branch's name; one entry per (person, computer).
  const all = copies.filter((c) => c && isPersonId(c.person) && isComputerId(c.computer) && c.files && typeof c.files === 'object');
  const held = all.filter((c) => c.held).map((c) => ({ person: c.person, computer: c.computer, at: iso(c.held.at), by: { id: isPersonId(c.held.by && c.held.by.id) ? c.held.by.id : null, login: isLogin(c.held.by && c.held.by.login) ? c.held.by.login : null } }));
  const formatOf = (c) => { const o = json(c.files['format.json']); return o && Number.isInteger(o.v) ? o.v : null; };
  // A branch GitHub never confirmed is not read at all: otherwise a new branch in somebody's name, made while
  // GitHub cannot be asked, could answer or plan for them.
  const proven = (c) => c.verified === true || c.everVerified === true;
  // Amendment O1: that holds for EVERY branch. A first copy nobody confirmed
  // says nothing here, also not for a person who has no other.
  const readable = all.filter((c) => formatOf(c) === TEAM_FORMAT && proven(c));

  // ── the owner's record: project.json here, or the owner's own branches ──
  let R = null; let conflict = false;
  if (rec.role === 'owner') {
    R = { version: rec.version, name: rec.name, orchestrator: rec.orchestrator, previous: rec.previous, next: rec.next, removed: rec.removed, stopped: rec.stopped };
  } else {
    let cand = readable.filter((c) => c.person === ownerId)
      .map((c) => ({ c, r: parseTeamRecord(c.files[`${P}team.json`], key) })).filter((x) => x.r);
    if (cand.some((x) => x.c.verified === true)) cand = cand.filter((x) => x.c.verified === true);
    cand.sort((a, b) => b.r.version - a.r.version || (a.c.computer < b.c.computer ? -1 : 1));
    if (cand.length) {
      R = cand[0].r;
      const tie = cand.filter((x) => x.r.version === R.version);
      if (tie.some((x) => JSON.stringify(x.r) !== JSON.stringify(R))) {
        // A tie is a notice, never a guess: everyone either copy removed stays
        // removed, and where the copies differ nobody newly plans.
        conflict = true;
        const removed = [];
        for (const x of tie) for (const r of x.r.removed) if (!removed.some((y) => y.person === r.person)) removed.push(r);
        const same = tie.every((x) => JSON.stringify(x.r.orchestrator) === JSON.stringify(R.orchestrator));
        R = { ...R, removed, next: null, stopped: tie.every((x) => x.r.stopped) ? R.stopped : null, ...(same ? {} : { orchestrator: null }) };
        say('owner-conflict', 'Two computers of the person who started this project say different things. Nothing new is taken from them until they agree.', { person: ownerId });
      }
    }
  }
  const removedOf = (id) => (R ? R.removed.find((r) => r.person === id) : null);
  // Nothing new from a removed person is read: only the exact commit in use when they were removed.
  const usable = readable.filter((c) => { const r = removedOf(c.person); return !r || r.until[c.computer] === c.commit; });

  // ── people ──
  const meOf = new Map();       // person → merged me.json
  const people = new Map();
  const ensure = (id) => {
    if (!people.has(id)) people.set(id, { id, name: null, login: null, here: id === me, asOf: null, checkedAt, verified: null, state: 'joined', share: { handoffs: true }, agents: [], computers: [] });
    return people.get(id);
  };
  ensure(ownerId); ensure(me);
  for (const c of all) {
    const mj = usable.includes(c) ? parseMe(c.files[`${P}me.json`]) : null;
    if (!mj) { if (c.newer && people.has(c.person)) people.get(c.person).state = 'newer'; continue; }
    const p = ensure(c.person);
    const mb = parseMember(c.files['member.json']);
    const sentAt = iso(c.sentAt);
    const newest = !p.asOf || (sentAt && sentAt > p.asOf);
    if (newest) { p.asOf = sentAt; if (mb.name) p.name = mb.name; }
    if (isLogin(c.login)) p.login = c.login;
    if (c.newer) p.state = 'newer';
    p.verified = p.verified === false ? false : c.verified === true;
    p.computers.push({ id: c.computer, name: mb.computerName, asOf: sentAt, verified: c.verified === true });
    for (const a of mj.agents) p.agents.push({ ...a, computer: mb.computerName, computerId: c.computer });
    const cur = meOf.get(c.person) || { joinedAt: null, leftAt: null, share: { handoffs: true }, orchestrates: null, orchestratesAgent: 'agent', declined: null };
    if (mj.joinedAt && (!cur.joinedAt || mj.joinedAt > cur.joinedAt)) cur.joinedAt = mj.joinedAt;
    if (mj.leftAt && (!cur.leftAt || mj.leftAt > cur.leftAt)) cur.leftAt = mj.leftAt;
    if (newest) cur.share = mj.share;
    if ((mj.orchestrates || 0) > (cur.orchestrates || 0)) { cur.orchestrates = mj.orchestrates; cur.orchestratesAgent = mj.orchestratesAgent; }
    if ((mj.declined || 0) > (cur.declined || 0)) cur.declined = mj.declined;
    meOf.set(c.person, cur);
  }
  // About MYSELF only this computer's own record counts, never a copy.
  const mine = people.get(me);
  mine.name = rec.me.name; mine.login = rec.me.login || mine.login; mine.share = rec.share; mine.state = rec.leftAt ? 'left' : 'joined';
  if (!people.get(ownerId).name) people.get(ownerId).name = rec.ownerName;
  for (const [id, m] of meOf) {
    if (id === me) continue;
    const p = people.get(id);
    p.share = m.share;
    if (m.leftAt && (!m.joinedAt || m.leftAt >= m.joinedAt)) p.state = 'left';
  }
  // A removed person stays known also where only a NEWER part of theirs is kept: read before the removal was heard of,
  // or their computer's last one, which holds this project no more. It is not read, so only GitHub's name is known here.
  if (R) for (const r of R.removed) {
    const p = ensure(r.person);
    p.state = 'removed';
    if (!p.login) p.login = (readable.find((c) => c.person === r.person && isLogin(c.login)) || {}).login || null;
  }
  const names = [...people.values()].map((p) => (p.name || '').toLowerCase());
  for (const p of people.values()) {
    const twice = p.name && names.filter((n) => n === p.name.toLowerCase()).length > 1;
    p.shown = p.name && !twice ? p.name : p.login || (p.name ? `${p.name} (${p.id})` : `GitHub account ${p.id}`);
  }
  const person = (id) => { const p = people.get(id); return p ? { id, name: p.name, login: p.login, shown: p.shown, here: p.here } : { id, name: null, login: null, shown: `GitHub account ${id}`, here: id === me }; };
  const present = (id) => { const p = people.get(id); return !!p && (p.state === 'joined' || p.state === 'newer') && (id === me || id === ownerId || meOf.has(id)); };
  if (rec.combined) {
    const c = rec.combined;
    const who = c.removed.map((id) => { const p = people.get(id); return p && p.login ? `@${p.login}` : `GitHub account ${id}`; });
    say('combined', ['You changed this Team project on two of your computers before Backup brought them together.',
      c.restarted ? 'The project you started again is the one in use.' : c.requestGone ? '' : 'Both changes count.',
      who.length ? `${who.join(', ')} ${who.length === 1 ? 'stays' : 'stay'} removed.` : '',
      c.stopped ? 'The project stays stopped.' : '',
      c.plannerBack ? 'Your own agent plans the tasks.' : '',
      c.requestGone ? 'Nobody is asked to plan the tasks any more. Ask again if you still want that.' : ''].filter(Boolean).join(' '));
  }
  const gone = (id) => { const p = people.get(id); return !!p && (p.state === 'left' || p.state === 'removed'); };
  const fromOf = (c, agent) => ({
    person: c.person, name: person(c.person).shown, agent: agentLabel(c.person, agent, c.computer), computer: parseMember(c.files['member.json']).computerName,
    as_of: iso(c.sentAt), verified: c.verified === true,
  });
  function agentLabel(id, agent, computer) {
    const p = people.get(id);
    const a = p && p.agents.find((x) => x.id === agent && (!computer || x.computerId === computer));
    return a ? a.label : publicAgent(agent === 'agent' ? null : agent).label;
  }

  // ── who plans, and the plan ──
  const acceptedOffer = (id) => {
    if (id === me) return rec.orchestrates && rec.orchestrates.answer === 'accepted' && !rec.leftAt ? rec.orchestrates.offer : null;
    const m = meOf.get(id);
    return m && present(id) ? m.orchestrates : null;
  };
  const eff = R && R.orchestrator ? effectiveOrchestrator(R, acceptedOffer) : null;
  let plan = null;
  if (eff) {
    for (const term of [{ person: eff.person, since: eff.since }, ...eff.previous]) {
      if (term.person === me) {
        const own = localSpecs.filter((s) => ((s.parsed.front && s.parsed.front.team) || 0) >= term.since)
          .sort((a, b) => b.version - a.version || String(b.saved).localeCompare(String(a.saved)))[0];
        if (own) plan = { source: 'own', person: me, local: own, parsed: own.parsed, version: own.version, saved: own.saved, copy: null };
      } else {
        let cs = usable.filter((c) => c.person === term.person && c.files[`${P}SPEC.md`])
          .map((c) => ({ c, s: parseSpec(clean(tidyTeamText(c.files[`${P}SPEC.md`]).text), { requireFront: true, team: true }) }))
          .filter((x) => x.s.ok && x.s.front.project === key && x.s.front.team !== null && x.s.front.team !== undefined && x.s.front.team >= term.since && x.s.front.version);
        if (cs.some((x) => x.c.verified === true)) cs = cs.filter((x) => x.c.verified === true);
        cs.sort((a, b) => b.s.front.version - a.s.front.version || String(b.s.front.saved).localeCompare(String(a.s.front.saved)));
        if (cs.length) plan = { source: 'team', person: term.person, local: null, parsed: cs[0].s, version: cs[0].s.front.version, saved: cs[0].s.front.saved, copy: cs[0].c };
      }
      if (plan) { plan.inherited = term.person !== eff.person; break; }
    }
  }

  // ── the tasks ──
  const front = (plan && plan.parsed.front) || {};
  const pmap = front.people || new Map();
  const loginNow = new Map([...people.values()].filter((p) => p.login).map((p) => [p.login.toLowerCase(), p.id]));
  /** An assignee as written → { person, agent? (own, local), ref? (another's) } or null. */
  const resolve = (v) => {
    if (!v || !plan) return null;
    if (v[0] === '@') {
      const id = v[1] === '#' ? Number(v.slice(2)) : (pmap.get(v.slice(1).toLowerCase()) ?? loginNow.get(v.slice(1).toLowerCase()));
      return isPersonId(id) ? { person: id } : null;
    }
    // A machine path counts only in a Spec of one's own; an `agent@computer` only as its author's.
    if (isAgent(v)) return plan.source === 'own' ? { person: me, agent: v } : null;
    if (PUBLISHED_AGENT_RE.test(v) && plan.source === 'team') {
      const [a, comp] = v.split('@');
      return { person: plan.person, ref: agentRef(plan.person, a, comp) };
    }
    return null;
  };
  const texts = plan ? publicTexts(plan.parsed, clean) : null;
  if (plan) plan.texts = texts;
  const gone0 = plan ? removedFrom(plan.copy ? plan.copy.files[`${P}SPEC.md`] : plan.local.text) : null;
  /** What was taken out of exactly the text a person is asked about: title, note and goal. */
  const removedIn = (id) => [...new Set([...gone0.goal, ...(gone0.tasks.get(id) || [])])];
  const myAnswers = newestAnswers(answers.filter((a) => a.key === key && (!rec.joinedAt || a.at >= rec.joinedAt)));
  const theirs = new Map();
  for (const c of usable) {
    if (c.person === me) continue;
    const m = meOf.get(c.person);
    const since = m && m.joinedAt;
    if (!theirs.has(c.person)) theirs.set(c.person, []);
    theirs.get(c.person).push(...parseAnswers(c.files[`${P}answers.jsonl`]).filter((a) => !since || a.at >= since));
  }
  for (const [k, v] of theirs) theirs.set(k, newestAnswers(v));

  // `asked`: every open assignment that names ME, whatever I answered.
  const asked = [];
  const offers = []; const mineNow = []; const moved = [];
  const orchFrom = () => (plan && plan.copy ? fromOf(plan.copy, String(front.orchestratorRef || '').split('@')[0] || (R && R.orchestrator ? R.orchestrator.agent : 'agent')) : null);
  if (plan && plan.source === 'team') {
    const raw = /^orchestrator: ([a-z0-9][a-z0-9._-]{0,39}@[0-9a-f]{8})$/m.exec(String(plan.copy.files[`${P}SPEC.md`]).slice(0, 4000));
    front.orchestratorRef = raw ? raw[1] : null;
  }
  const from = orchFrom();
  const answerFor = (t, kind, who, pr = null) => {
    // { answer, agent, at, text } of one person for one assignment.
    const tx = texts.tasks.get(t.id);
    const offer = (front.offers && front.offers.get(kind === 'review' ? `${t.id}r` : t.id)) || 0;
    const text = offerHash({ key, task: t.id, kind, person: who, offer, title: tx.title, note: tx.note, goal: texts.goal, pr });
    const book = who === me ? myAnswers : theirs.get(who) || new Map();
    const a = book.get(`${t.id}/${kind}`);
    const state = !a ? 'waiting' : a.text === text ? a.answer : 'waiting';
    return { state, given: a ? a.answer : null, again: !!a && a.text !== text && a.answer === 'accepted', agent: a ? a.agent : null, at: a ? a.at : null, text };
  };
  /** The one agent an accepted answer names: here as it is, another person's as this view writes it. */
  const doer = (who, a) => {
    const agent = who === me ? a.agent : PUBLISHED_AGENT_RE.test(a.agent || '') ? agentRef(who, ...a.agent.split('@')) : null;
    return agent ? { agent, since: Date.parse(a.at) || 0 } : null;
  };
  const extra = new Map();
  const specTasks = []; const bars = new Map();
  for (const t of plan ? plan.parsed.tasks : []) {
    const final = t.status === 'merged' || t.status === 'canceled';
    const by = resolve(t.by); const rv = resolve(t.review);
    const tx = texts.tasks.get(t.id);
    const e = { person: by ? by.person : null, answer: null, offeredTo: null, offeredReview: null, declinedBy: null, backFrom: null, reviewPerson: rv ? rv.person : null, work: null, reviewer: null };
    let rowBy = null; let status = t.status; let bar = Date.parse(plan.saved || '') || null;
    if (t.by && !by) say('unknown-assignee', `${t.id} names someone who is not in this project.`, { task: t.id });
    if (by && (by.agent || by.ref)) { rowBy = by.agent || by.ref; e.work = { agent: rowBy, since: 0 }; }
    else if (by) {
      rowBy = personRef(by.person);
      const a = answerFor(t, 'build', by.person);
      e.answer = a.state;
      // Of a finished task the plan's words may still change (a note, the goal): who did it stays known.
      if (a.given === 'accepted' && (final || (a.state === 'accepted' && !gone(by.person)))) e.work = doer(by.person, a);
      if (by.person === me && !final) asked.push({ task: t.id, kind: 'build', title: tx.title, note: tx.note || null, goal: texts.goal, text: a.text, state: a.state, again: a.again, agent: a.agent, at: a.at, from, removed: removedIn(t.id) });
      // Only someone who LEFT or was removed is gone; a copy that has not
      // arrived yet is not an answer.
      if (gone(by.person)) { e.answer = 'gone'; e.backFrom = by.person; }
      else if (a.state === 'accepted') {
        if (by.person === me) rowBy = a.agent;
        // While the orchestrator has not moved the task itself, what its person
        // reported since accepting stands, also when a newer Spec was saved
        // before that report had arrived.
        if (t.status === 'todo') bar = Date.parse(a.at) - 1;
        if (by.person === me && !final) mineNow.push({ task: t.id, kind: 'build', agent: a.agent, text: a.text });
      } else if (!final) {
        if (a.state === 'declined') e.declinedBy = by.person;
        else if (a.state === 'given-back') e.backFrom = by.person;
        else {
          e.offeredTo = by.person;
          if (by.person === me) offers.push({ task: t.id, kind: 'build', title: tx.title, note: tx.note || null, goal: texts.goal, text: a.text, again: a.again, from, removed: removedIn(t.id) });
        }
      }
      // Nobody works on it: To do, whatever the line says — except a pull
      // request that already waits for a review.
      if (e.answer !== 'accepted' && !final && status !== 'in-review') status = 'todo';
    }
    // Whose review counts: the agent the plan names, or the one a named person accepted the review for.
    // Never the builder's: where a person builds or reviews, not any agent of that same person either.
    const named = (x) => !!(x && (x.agent || x.ref));
    if (rv && !(by && by.person === rv.person && !(named(by) && named(rv)))) {
      const a = named(rv) ? null : (rv.person === me ? myAnswers : theirs.get(rv.person) || new Map()).get(`${t.id}/review`);
      e.reviewer = named(rv) ? { agent: rv.agent || rv.ref, since: 0 } : a && a.answer === 'accepted' ? doer(rv.person, a) : null;
      if (e.reviewer && e.work && e.reviewer.agent === e.work.agent) e.reviewer = null;
    }
    extra.set(t.id, e);
    bars.set(t.id, bar);
    specTasks.push({
      ...t, title: tx.title, note: tx.note || null, pr: plan.source === 'team' ? safePr(t.pr) : t.pr, by: rowBy, status, extra: {},
      review: rv ? rv.agent || rv.ref || personRef(rv.person) : null,
    });
  }
  // Reports. A person's own agents are read here; another's come from their branch.
  const rs = []; const said = new Map();
  // v4.20.0: what was reported, and the results of reviews, by the agent that said it (reviewed() below).
  const built = []; const claims = [];
  for (const r of reports) {
    for (const v of r.reviews || []) claims.push({ id: v.id, agent: r.agent, at: r.at, result: v.result, about: reviewAbout({ key, task: v.id, at: v.of, pr: v.pr }), commit: v.commit, note: v.note });
    for (const k of r.tasks) {
      built.push({ id: k.id, agent: r.agent, at: r.at, pr: safePr(k.pr) });
      const e = extra.get(k.id);
      // A report made before (or without) the acceptance never moves the task.
      const early = e && e.person === me && e.answer !== null && (e.answer !== 'accepted' || r.at < (Date.parse((myAnswers.get(`${k.id}/build`) || {}).at || '') || 0));
      rs.push({ agent: early ? `${personRef(me)}:${publicAgent(null).id}@${UNKNOWN_COMPUTER}` : r.agent, at: r.at, tasks: [k] });
    }
  }
  for (const c of usable) {
    if (c.person === me) continue;
    // A result is believed only from a copy GitHub confirmed (O1); whose it is, is the branch.
    if (c.verified === true) for (const v of parseReviews(c.files[`${P}reports.json`])) claims.push({ ...v, agent: agentRef(c.person, v.agent, c.computer), at: Date.parse(v.at), person: c.person, from: fromOf(c, v.agent) });
    for (const k of parseReports(c.files[`${P}reports.json`], clean)) {
      const ref = agentRef(c.person, k.agent, c.computer);
      const e = extra.get(k.id);
      // A person task: their report counts as theirs once they accepted. An
      // orchestrator's own agent: only that very agent.
      const asPerson = e && e.person === c.person && e.answer === 'accepted' && Date.parse(k.at) >= (Date.parse((theirs.get(c.person).get(`${k.id}/build`) || {}).at || '') || 0);
      built.push({ id: k.id, agent: ref, at: Date.parse(k.at), pr: k.pr || null });
      const did = e && e.person === c.person && e.answer !== null && e.work && e.work.agent === ref;   // a finished task, its words changed since
      rs.push({ agent: asPerson || did ? personRef(c.person) : ref, at: Date.parse(k.at), tasks: [k] });
      // What the person who HAS the task says about it, for the one who plans:
      // only from a copy GitHub confirmed (O1).
      const speaks = asPerson || (e && e.person === c.person && e.answer === null && specTasks.some((t) => t.id === k.id && t.by === ref));
      const cur = said.get(k.id);
      if (speaks && c.verified === true && (!cur || k.at > cur.saved)) said.set(k.id, { from: fromOf(c, k.agent), saved: k.at, state: k.state, pr: k.pr || null, note: k.note || null, removed: k.removed || [] });
    }
  }
  const board = plan ? taskBoard({
    spec: { front: plan.parsed.front, tasks: specTasks }, specSavedMs: Date.parse(plan.saved || '') || null, reports: rs, newerThan: (t) => bars.get(t.id),
  }) : { tasks: [], counts: taskBoard({}).counts, needsYou: [] };
  const needsYou = [];
  const handoffOf = (id, e) => {
    const t = plan.parsed.tasks.find((x) => x.id === id);
    // Only someone the Tasks gave this task to may hand it on: the person who
    // has it or reviews it, and those who had it before. Never just anybody.
    // Being asked is not having it: whoever never accepted has nothing to hand on.
    const took = (who, kind) => { const a = who && who !== me && (theirs.get(who) || new Map()).get(`${t.id}/${kind}`); return !!a && a.answer !== 'declined'; };
    const direct = e.answer === null && e.person;
    const allowed = new Set([direct || took(e.person, 'build') ? e.person : null, took(e.reviewPerson, 'review') || (t.review && t.review[0] !== '@') ? e.reviewPerson : null,
      ...((front.earlier && front.earlier.get(t.id)) || [])].filter((x) => x && x !== me));
    let best = null;
    for (const c of usable) {
      if (!allowed.has(c.person)) continue;
      const raw = c.files[`${P}tasks/${id}.md`];
      const h = raw ? parseTaskHandoff(raw, id, clean) : null;
      if (h && (!best || h.saved > best.saved)) best = { from: fromOf(c, h.agent), saved: h.saved, text: h.text, removed: h.removed };
    }
    return best;
  };
  /**
   * v4.20.0: the result of a task's review (`row.reviewed`), the same on every person's computer. It moves
   * nothing. `outdated` unless everything fits: the review was about the builder's newest report and
   * this pull request, the task is in review or merged, and a person's acceptance covers what is asked now.
   * `row.about` is what a review given HERE and now is about (the store stamps it), `row.claim` what is sent.
   */
  const newestOf = (list, id, who) => list.filter((x) => x.id === id && x.agent === who.agent && x.at >= who.since).sort((a, b) => b.at - a.at)[0] || null;
  function reviewed(row, e, t, pr) {
    const b = e.work && newestOf(built, row.id, e.work);
    row.work = e.work;
    row.about = e.work ? { at: b ? b.at : null, pr: pr || (b && b.pr) || null } : null;
    row.reviewBy = e.reviewer ? e.reviewer.agent : null;
    const c = e.reviewer && newestOf(claims, row.id, e.reviewer);
    if (!c) return;
    const asked = !(t.review && t.review[0] === '@') || row.state === 'merged' || row.reviewAnswer === 'accepted';
    const fits = !!row.about && !!c.about && c.about === reviewAbout({ key, task: row.id, ...row.about });
    row.claim = c;
    row.reviewed = {
      result: c.result, agent: c.person ? personRef(c.person) : c.agent, at: c.at, outdated: row.state === 'merged' || row.state === 'canceled' || !!row.givenBackBy ? false : !(fits && asked && ['in-review', 'merged'].includes(row.state)),
      ...(c.commit ? { commit: c.commit } : {}), ...(c.note ? { note: c.note } : {}), ...(c.from ? { from: c.from } : {}),
    };
  }
  for (const row of board.tasks) {
    const e = extra.get(row.id);
    row.person = e.person; row.answer = e.answer; row.offeredTo = e.offeredTo; row.declinedBy = e.declinedBy;
    if (e.backFrom && row.state === 'todo') row.givenBackBy = personRef(e.backFrom);
    row.reviewPerson = e.reviewPerson;
    const t = plan.parsed.tasks.find((x) => x.id === row.id);
    // Whose word the pull request is; null: one's own side's. A report names it only where the line does not.
    const prSaid = row.source === 'report' && row.pr !== t.pr && safePr(row.pr) !== safePr(t.pr);
    row.prFrom = !row.pr ? null : prSaid ? (isAgent(row.by) ? null : (said.get(row.id) || {}).from || { person: row.person, name: person(row.person).shown, agent: null, computer: null, as_of: null, verified: false }) : from;
    // A review is asked of a person once there is something to review. What
    // they accept is what every computer reads: what a report may not carry
    // (safePr) never leaves its own, so there the line's stands.
    const pr = safePr(row.pr) || safePr(t.pr);
    if (row.state === 'in-review' && t.review && t.review[0] === '@' && e.reviewPerson && !gone(e.reviewPerson)) {
      const a = answerFor(t, 'review', e.reviewPerson, pr);
      if (e.reviewPerson === me) asked.push({ task: t.id, kind: 'review', pr, title: row.title, note: row.note, goal: texts.goal, text: a.text, state: a.state, again: a.again, agent: a.agent, at: a.at, from, removed: removedIn(t.id) });
      row.reviewAnswer = a.state;
      if (a.state === 'waiting') {
        row.offeredReview = e.reviewPerson;
        if (e.reviewPerson === me) offers.push({ task: t.id, kind: 'review', pr, title: row.title, note: row.note, goal: texts.goal, text: a.text, again: a.again, from, removed: removedIn(t.id) });
      } else if (a.state === 'accepted' && e.reviewPerson === me) { row.review = a.agent; mineNow.push({ task: t.id, kind: 'review', agent: a.agent, text: a.text }); }
    } else row.offeredReview = null;
    reviewed(row, e, t, pr);
    // Merge and Blocked wait for ONE named person: the owner.
    row.waitsFor = row.needsYou ? ownerId : null;
    if (row.needsYou && me !== ownerId) row.needsYou = null;
    if (!row.needsYou && offers.some((o) => o.task === row.id)) row.needsYou = 'accept';
    if (row.needsYou) needsYou.push(row.id);
    row.teamHandoff = handoffOf(row.id, e);
    row.teamReport = said.get(row.id) || null;
    if (removedIn(row.id).length) row.removed = removedIn(row.id);
  }
  settleDone(board);
  for (const a of myAnswers.values()) {
    if (a.answer !== 'accepted' || a.kind !== 'build' || !plan) continue;
    const e = extra.get(a.task);
    const t = plan.parsed.tasks.find((x) => x.id === a.task);
    if (t && e.person !== me && t.status !== 'merged' && t.status !== 'canceled') moved.push({ task: a.task, to: e.person ? person(e.person) : null, since: plan.saved });
  }

  let orchestrator = null;
  if (eff) {
    const own = eff.person === me;
    const agent = own ? localOrchestrator : front.orchestratorRef && plan.person === eff.person ? agentRef(eff.person, ...front.orchestratorRef.split('@')) : personRef(eff.person);
    const id = own ? null : (front.orchestratorRef && plan.person === eff.person ? front.orchestratorRef.split('@')[0] : eff.fromOffer ? (meOf.get(eff.person) || {}).orchestratesAgent || 'agent' : R.orchestrator.agent);
    const comp = !own && front.orchestratorRef && plan.person === eff.person ? front.orchestratorRef.split('@')[1] : null;
    const pc = comp && people.has(eff.person) && people.get(eff.person).computers.find((c) => c.id === comp);
    orchestrator = {
      person: eff.person, agent, name: person(eff.person).shown, label: own ? null : agentLabel(eff.person, id, comp),
      computer: pc ? pc.name : null, here: own, gone: gone(eff.person), since: eff.since,
    };
    if (orchestrator.gone) say('orchestrator-gone', 'The person who planned the tasks is no longer in this project. The person who started the project chooses who plans next.', { person: eff.person });
  }
  const offerTo = R && R.next && !eff.fromOffer ? R.next : null;
  return {
    key, repo: rec.repo, name: oneLine((R && R.name) || rec.name, TEAM_LIMITS.projectNameChars, clean), owner: person(ownerId), me: person(me),
    record: R ? { version: R.version, conflict, stopped: R.stopped, removed: R.removed.map((r) => r.person) } : null,
    orchestrator,
    orchestratorOffer: offerTo ? {
      person: person(offerTo.person), number: offerTo.offer, toYou: offerTo.person === me && !(rec.orchestrates && rec.orchestrates.offer === offerTo.offer),
      declined: offerTo.person === me ? !!(rec.orchestrates && rec.orchestrates.offer === offerTo.offer && rec.orchestrates.answer === 'declined') : (meOf.get(offerTo.person) || {}).declined === offerTo.offer,
    } : null,
    people: [...people.values()].filter((p) => p.id === me || p.id === ownerId || meOf.has(p.id) || p.state === 'removed'),
    held,
    spec: plan ? {
      present: true, version: plan.version, saved: plan.saved, title: oneLine(texts.title, 200, clean), goal: texts.goal, decisions: texts.decisions,
      removed: [...new Set([...gone0.goal, ...gone0.decisions])],
      warnings: plan.parsed.warnings, from, inherited: plan.inherited,
    } : { present: false },
    tasks: board.tasks, counts: board.counts, needsYou, offers, asked, mine: mineNow, moved, notices: [...new Set(notices)].slice(0, 20), noticeItems,
    plan, effective: eff, removedMe: !!(R && removedOf(me)), hasRecord: !!R, present, acceptedOffer, resolve,
  };
}

/**
 * The plan another person wrote, for the agent that takes over planning: the
 * same tasks, named the way save_spec accepts them from HERE (the earlier
 * orchestrator's own agents become that person; tasks this person's agents have
 * name those agents).
 */
export function planTextFor(view) {
  if (!view || !view.plan) return '';
  const who = (id) => { const p = view.people.find((x) => x.id === id); return p && p.login ? `@${p.login}` : `@#${id}`; };
  const lines = view.tasks.map((t) => {
    const src = view.plan.parsed.tasks.find((x) => x.id === t.id);
    const rv = view.resolve(src.review);
    const parts = [`status: ${src.status}`, `by: ${isAgent(t.by) ? t.by : t.person ? who(t.person) : '-'}`, src.pr && safePr(src.pr) ? `pr: ${safePr(src.pr)}` : null,
      t.needs.length ? `needs: ${t.needs.join(', ')}` : null, rv ? `review: ${isAgent(t.review) ? t.review : who(rv.person)}` : null,
      t.merge === 'you' ? 'merge: you' : null, t.note ? `note: ${t.note}` : null].filter(Boolean);
    return `- [${src.status === 'merged' ? 'x' : ' '}] ${t.id} ${t.title} | ${parts.join(' | ')}`;
  });
  return [`# Spec: ${view.spec.title || 'Tasks'}`, '', '## Goal', view.spec.goal, '', '## Decisions', view.spec.decisions, '', '## Tasks', ...lines, ''].join('\n');
}

// ── WHAT LEAVES THIS COMPUTER ────────────────────────────────────────────

const pretty = (o) => `${JSON.stringify(o, null, 1)}\n`;
const toTenMinutes = (v) => { const t = Date.parse(v || ''); return Number.isFinite(t) ? new Date(Math.floor(t / 600000) * 600000).toISOString() : null; };

/** The files that are about the person and this computer, once per branch. */
export function composeMember({ name, computer, appVersion }) {
  return [
    { path: 'format.json', text: pretty({ v: TEAM_FORMAT, app: typeof appVersion === 'string' && /^\d+\.\d+\.\d+$/.test(appVersion) ? appVersion : null }) },
    { path: 'member.json', text: pretty({ name: cleanPersonName(name), computer: { id: computer.id, name: cleanPersonName(computer.name) } }) },
  ];
}

/**
 * One project's files in this computer's branch. THE ALLOW-LIST: every field
 * that leaves is written out below; the caller hands over no handoff, brief,
 * headline or path, because there is nowhere to put one.
 *
 *   view        buildTeamView() of the same project
 *   machine     this computer's `<machine>` segment; computerOf(machine) → its number, or null
 *   agents      [{ agent: '<scope>/<machine>', harness, lastSaved }]
 *   ownAnswers  parseAnswers(local) of THIS computer's file only
 *   handoffs    [{ task, agent, harness, saved, text }]  task handoffs of THIS computer's agents
 *   hostnames   this computer's names, scrubbed from notes and handoffs
 */
export function composeTeamProject({ rec, view, machine, computerOf, agents = [], ownAnswers = [], reports = [], handoffs = [], hostnames = [] }) {
  const P = `projects/${rec.key}/`;
  const files = [];
  const put = (rel, text) => files.push({ path: P + rel, text });
  const here = agents.filter((a) => isAgent(a.agent) && a.agent.split('/')[1] === machine);
  const harnessOf = new Map(agents.map((a) => [a.agent, a.harness]));
  const refOf = (a) => `${publicAgent(harnessOf.get(a)).id}@${computerOf(a.split('/')[1]) || UNKNOWN_COMPUTER}`;
  const scrub = (t) => scrubTeamText(t, [...new Set([...hostnames, machine, ...agents.map((a) => a.agent.split('/')[1])])].sort());
  const over = !!rec.leftAt || !!rec.stopped;

  if (rec.role === 'owner') {
    put('team.json', pretty({
      v: TEAM_FORMAT, key: rec.key, name: scrub(rec.name), version: rec.version,
      orchestrator: rec.orchestrator, previous: rec.previous, next: rec.next, removed: rec.removed, stopped: rec.stopped,
    }));
  }
  const shown = new Map();
  for (const a of here) {
    const p = publicAgent(a.harness); const at = toTenMinutes(a.lastSaved); const cur = shown.get(p.id);
    if (!cur || (at && at > (cur.lastSaved || ''))) shown.set(p.id, { id: p.id, label: p.label, lastSaved: at });
  }
  const o = rec.orchestrates;
  put('me.json', pretty({
    joinedAt: rec.joinedAt, leftAt: rec.leftAt, share: { handoffs: rec.share.handoffs },
    agents: rec.leftAt ? [] : [...shown.values()].sort((a, b) => (a.id < b.id ? -1 : 1)),
    ...(o && o.answer === 'accepted' ? { orchestrates: o.offer, orchestratesAgent: view.orchestrator && view.orchestrator.here && isAgent(view.orchestrator.agent) ? publicAgent(harnessOf.get(view.orchestrator.agent)).id : 'agent' } : {}),
    ...(o && o.answer === 'declined' ? { declined: o.offer } : {}),
  }));
  if (rec.stopped || (rec.leftAt && rec.deleteSent)) return files;

  // The Tasks: only from the orchestrator's own computer, only its own plan.
  const plan = view.plan;
  if (!over && plan && plan.source === 'own' && view.effective.person === rec.me.id && plan.local.agent.split('/')[1] === machine) {
    put('SPEC.md', publishSpec({ texts: plan.texts, parsed: plan.parsed, key: rec.key, team: Math.max(view.record.version, view.effective.since), refOf }));
  }
  // This person's answers on this computer, the newest per task.
  const kept = new Map();
  for (const a of ownAnswers) if (a.key === rec.key && (!rec.joinedAt || a.at >= rec.joinedAt)) { const k = `${a.task}/${a.kind}`; if (!kept.has(k) || a.at >= kept.get(k).at) kept.set(k, a); }
  const al = [...kept.values()].sort((a, b) => (a.task + a.kind < b.task + b.kind ? -1 : 1))
    .map((a) => JSON.stringify({ task: a.task, kind: a.kind, answer: a.answer, text: a.text, agent: isAgent(a.agent) ? refOf(a.agent) : null, at: a.at }));
  if (al.length) put('answers.jsonl', `${al.join('\n')}\n`);

  // Reports: the tasks this computer's agents really have, nothing else.
  const yours = new Map();   // task → agent
  for (const t of view.tasks) {
    const a = isAgent(t.by) ? t.by : t.work && t.work.agent;   // a finished task stays with who did it
    if (isAgent(a) && a.split('/')[1] === machine) yours.set(t.id, a);
  }
  const out = [];
  for (const [task, agent] of yours) {
    const t = view.tasks.find((x) => x.id === task);
    const acc = t.answer !== null ? Date.parse((kept.get(`${task}/build`) || {}).at || '') || 0 : 0;
    const r = reports.filter((x) => x.agent === agent && x.at >= acc && x.tasks.some((k) => k.id === task)).sort((a, b) => b.at - a.at)[0];
    if (!r) continue;
    const k = r.tasks.find((x) => x.id === task);
    const pr = safePr(k.pr);
    const note = k.note ? cut(scrub(tidyTeamText(k.note).text), MAX_TASK_NOTE_CHARS) : null;
    out.push(reportWire({ task, agent: publicAgent(harnessOf.get(agent)).id, state: k.state, pr, note, at: new Date(r.at).toISOString() }));
  }
  out.sort((a, b) => (a.task < b.task ? -1 : 1));
  // The results of this computer's agents' reviews: these six fields, never the note (it may hold anything).
  const results = view.tasks.filter((t) => t.claim && isAgent(t.claim.agent) && t.claim.agent.split('/')[1] === machine).map(({ id, claim: c }) => (
    { task: id, agent: publicAgent(harnessOf.get(c.agent)).id, review: c.result, commit: c.commit || null, about: c.about, at: new Date(c.at).toISOString() }));
  // After the reports, and never at their cost: over the file's cap the oldest results stay here.
  results.sort((a, b) => (a.at > b.at ? -1 : a.at < b.at ? 1 : a.task < b.task ? -1 : 1));
  while (results.length && Buffer.byteLength(pretty([...out, ...results]), 'utf8') > TEAM_LIMITS.jsonBytes) results.pop();
  if (out.length || results.length) put('reports.json', pretty([...out, ...results]));

  // The short handoffs: tasks this person has or had, when they share them.
  if (rec.share.handoffs) {
    const had = new Set([...yours.keys(), ...view.mine.map((m) => m.task)]);
    for (const a of ownAnswers) if (a.key === rec.key && a.answer === 'accepted' && (!rec.joinedAt || a.at >= rec.joinedAt)) had.add(a.task);
    const earlier = (plan && plan.parsed.front && plan.parsed.front.earlier) || new Map();
    for (const [task, ids] of earlier) if (ids.includes(rec.me.id)) had.add(task);
    const newest = new Map();
    for (const h of handoffs) if (had.has(h.task) && TASK_ID_RE.test(h.task) && (!newest.has(h.task) || h.saved > newest.get(h.task).saved)) newest.set(h.task, h);
    for (const h of [...newest.values()].sort((a, b) => (a.task < b.task ? -1 : 1))) {
      const text = renderTaskHandoff({ task: h.task, saved: h.saved, agent: publicAgent(h.harness).id, text: scrub(tidyTeamText(h.text).text) });
      if (Buffer.byteLength(text, 'utf8') <= TEAM_LIMITS.handoffBytes) put(`tasks/${h.task}.md`, text);
    }
  }
  return files;
}
