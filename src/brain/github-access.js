/**
 * src/brain/github-access.js — v4.20.0 (F66): EVERY GITHUB TOKEN OF THIS
 * COMPUTER, as the rows of Setup › GitHub access, and the one save behind its
 * step.
 *
 * One row per token a person really uses: Backup's, one per Shared Brain on
 * GitHub, and "Your code", read-only, one per GitHub owner.
 *
 *   · accessRows() reads files and the kept answers (github-access-seen.js). It
 *     never asks GitHub: Setup's overview, Home and the rail read it;
 *   · refreshAccess() asks, and only a person's open page calls it. No timer;
 *   · lookAt() is the one reading: whose token it is, until when it works, and
 *     for each repository whether it opens and may be written to. It sends the
 *     token to api.github.com and nowhere else, and follows no address that
 *     leaves it. What it could not learn stays null, and null is never "opens";
 *   · saving goes through the writers that exist, each with its own check:
 *     sync.js replaceToken(), sharedbrain-token.js replaceSharedBrainToken(),
 *     config.js setCodeToken(). On any doubt the old token stays.
 *
 * No token, and no part of one, is in a row, an answer, an error or a log.
 */
import { existsSync, readFileSync } from 'node:fs';
import * as ws from './working-state.js';
import { listDomains } from './files.js';
import { getDomainsDir, getProjectRepo, getCodeTokenOwners, codeOwnerKey, githubTokenKind, setCodeToken, clearCodeToken, clearGithubReadToken, setPhoneToken, clearPhoneToken } from './config.js';
// v4.21.0 (WP5): the row "Phone & web" (the read token of the person's own server on Cloudflare).
import { readPhoneToken, readCloudSettings } from './cloud-config.js';
import { getSyncConfigFile } from './paths.js';
import { GITHUB_API, githubReadHeaders, rateLimitReading, readGitHubReadToken, parseGitHubRemote, isValidOwner, isValidRepo } from './github-read-client.js';
import { projectGitHub } from './orchestration-view.js';
import { getSharedBrains, getSharedBrainWithToken, keepGithubUser } from './sharedbrain-config.js';
import { testGithubApiBase } from './sharedbrain-storage-factory.js';
import { readSeen, keepSeen } from './github-access-seen.js';
import { tokenWrites } from './github-write-check.js';

/** From this many days before its end a token needs its person (owner, 2026-12-16). */
export const WARN_DAYS = 14;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const TIMEOUT_MS = 8000;
const AT_ONCE = 4;
/** A row that says something is wrong is asked again when the page is opened, at most this often. */
export const AGAIN_MS = 60 * 1000;
const MAX_HOPS = 3;

let _deps = null;
/** TEST-ONLY: { fetchImpl, now }; null restores. */
export function __setGithubAccessForTest(d) { _deps = d || null; _flight = null; }
const now = () => (_deps && _deps.now ? _deps.now() : Date.now());

// ── One question ─────────────────────────────────────────────────────────

/** GET one path of GitHub's API. → { status, body, headers }; status 0 = no answer. Never throws, never says why in GitHub's words. */
async function ask(pathname, token) {
  const base = testGithubApiBase() || GITHUB_API;   // the loopback stand-in of the suites, else api.github.com
  const go = (_deps && _deps.fetchImpl) || globalThis.fetch;
  let url = base + pathname;
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const r = await go(url, { method: 'GET', headers: githubReadHeaders({ token }), redirect: 'manual', signal });
      if (![301, 302, 303, 307, 308].includes(r.status)) {
        let body = null;
        try { body = await r.json(); } catch { body = null; }
        return { status: r.status, body, headers: r.headers, limited: r.status === 429 || rateLimitReading(r).exhausted || (r.status === 403 && /rate limit/i.test(String((body && body.message) || ''))) };
      }
      const next = new URL(r.headers.get('location') || '', url);
      if (next.origin !== new URL(base).origin) break;   // a renamed repository stays on the API; anything else is not followed
      url = next.href;
    }
  } catch { /* no answer */ }
  return { status: 0, body: null, headers: null, limited: false };
}

/** GitHub's "2027-08-16 12:00:00 UTC" (or with "+0200") → ISO, or null. Pure. */
export function endOf(value) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}) ?(UTC|Z|[+-]\d{2}:?\d{2})$/.exec(String(value || '').trim());
  if (!m) return null;
  const t = Date.parse(`${m[1]}T${m[2]}${/^(UTC|Z)$/.test(m[3]) ? 'Z' : m[3].replace(/^([+-]\d{2}):?(\d{2})$/, '$1:$2')}`);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

/**
 * What GitHub says about a token. `repos` = ["owner/name", …].
 * → { reached, limited, known, account, endsAt, noEnd, repos: [{ repo, opens, push, blocked? }] }
 *   noEnd  (L4) GitHub accepted the token on /user and named no end: GitHub
 *          sends `GitHub-Authentication-Token-Expiration` with every answer to a
 *          token that has an end (changelog 2021-07-26), so its absence there
 *          is "No end date". Anything short of that answer stays "not known".
 *   known  true · false (GitHub refused it) · null (no usable answer)
 *   opens  true only for GitHub's own answer about a repository; false for 403
 *          and 404 asked twice; null for everything else. `push` likewise.
 *   write  (L2) the row writes: a `push: true` from the repository's answer is
 *          only the PERSON's role, so it stands only after git's own push door
 *          lets this token in (github-write-check.js); refused → false, no
 *          clear answer → null ("check again"), never true.
 */
export async function lookAt(token, repos, { write = false } = {}) {
  const list = [...new Set((repos || []).filter((r) => { const [o, n, x] = String(r).split('/'); return !x && isValidOwner(o) && isValidRepo(n); }))];
  const out = { reached: false, limited: false, known: null, account: null, endsAt: null, noEnd: false, repos: list.map((repo) => ({ repo, opens: null, push: null })) };
  const note = (r) => {
    if (r.status > 0) out.reached = true;
    if (r.limited) out.limited = true;
    if (r.headers && !out.endsAt) out.endsAt = endOf(r.headers.get('github-authentication-token-expiration'));
    return r.status === 0 || r.limited;
  };
  const me = await ask('/user', token);
  if (note(me)) return out;
  if (me.status === 401) { out.known = false; return out; }
  if (me.status === 200 && me.body && /^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/.test(String(me.body.login))) {
    out.known = true; out.account = me.body.login;
    if (Number.isSafeInteger(me.body.id)) out.accountId = me.body.id;
    out.noEnd = !out.endsAt && !!me.headers;
    // A classic token with the "repo" scope opens every repository its account can (GitHub names a classic token's scopes in X-OAuth-Scopes).
    const scopes = me.headers ? String(me.headers.get('x-oauth-scopes') || '') : '';
    out.allRepos = scopes.split(',').map((x) => x.trim()).includes('repo');
  }
  for (let i = 0; i < out.repos.length; i += AT_ONCE) {
    const some = out.repos.slice(i, i + AT_ONCE);
    const got = await Promise.all(some.map((row) => ask('/repos/' + row.repo.split('/').map(encodeURIComponent).join('/'), token)));
    let stop = false;
    const denied = [];
    const apply = (row, r, last) => {
      if (note(r)) { stop = true; return; }
      if (r.status === 401) { out.known = false; stop = true; return; }
      if (r.status === 403 || r.status === 404) {
        if (!last) { denied.push(row); return; }
        row.opens = false; row.push = false; if (r.status === 403) row.blocked = true; return;
      }
      const b = r.body;
      if (r.status === 200 && b && Number.isFinite(b.id) && typeof b.full_name === 'string' && b.full_name.includes('/')) {
        out.known = true; row.opens = true;
        row.push = b.permissions && typeof b.permissions.push === 'boolean' ? b.permissions.push : null;
      }
    };
    got.forEach((r, n) => apply(some[n], r, false));
    // A single 403/404 is asked once more before it reads "no access": GitHub
    // answers a repository a moment late after an invitation or a new token
    // (the same rule as sharedbrain-team.js; AUDIT420-2 part 3).
    for (const row of denied) { if (stop) break; apply(row, await ask('/repos/' + row.repo.split('/').map(encodeURIComponent).join('/'), token), true); }
    if (stop) break;
  }
  if (out.known === false) for (const row of out.repos) { row.opens = null; row.push = null; }
  if (out.endsAt) out.noEnd = false;
  if (write && out.known === true) {
    const go = (_deps && _deps.fetchImpl) || undefined;
    for (const row of out.repos.filter((x) => x.push === true)) {
      const [owner, name] = row.repo.split('/');
      const w = await tokenWrites({ owner, repo: name, token, fetchImpl: go, timeoutMs: TIMEOUT_MS });
      row.push = w === 'yes' ? true : w === 'no' ? false : null;
    }
  }
  return out;
}

/** A reading as the kept answer, or null when it says nothing. */
function keepable(l) {
  if (l.known === null) return null;
  return { refused: l.known === false, account: l.account, endsAt: l.endsAt, noEnd: l.known === true && l.noEnd === true, allRepos: l.known === true && l.allRepos === true,
    repos: Object.fromEntries(l.repos.filter((r) => typeof r.opens === 'boolean').map((r) => [r.repo.toLowerCase(), { opens: r.opens, ...(typeof r.push === 'boolean' ? { push: r.push } : {}) }])) };
}

// ── What this computer uses ──────────────────────────────────────────────

/**
 * The code repositories this computer reads or could read: those of the
 * orchestrated projects (was a change merged?) and those documents come from.
 * Files only. → { complete, repos: [{ repo, owner, name, sync }] }
 * `complete: false`: something could not be read, so nothing may be concluded
 * from what is missing. `sync`: only Backup's token was recorded for it.
 */
export async function codeInUse() {
  const by = new Map();
  let complete = existsSync(getDomainsDir());
  const add = (repo, sync) => {
    const p = parseGitHubRemote(repo);
    if (!p) return;
    const k = `${p.owner}/${p.repo}`.toLowerCase();
    const had = by.get(k);
    if (had) { had.sync = had.sync && sync; return; }
    by.set(k, { repo: k, owner: p.owner.toLowerCase(), name: p.repo, sync });
  };
  let domains = [];
  try { domains = await listDomains(); } catch { complete = false; }
  for (const d of domains) {
    let r = null;
    try { r = await ws.listProjects(d, { namesOnly: true }); } catch { r = null; }
    if (!r || r.ok !== true) { complete = false; continue; }
    if (r.truncated) complete = false;
    for (const { project } of r.projects) {
      try { for (const s of await ws.foundationGitHubSources(d, project, { strict: true })) add(s.repo, s.tokenSource === 'sync'); } catch { complete = false; }
      try {
        const orch = await ws.readOrchestration(d, project);
        if (orch.error) complete = false;
        const dir = getProjectRepo(d, project);
        if (dir && !existsSync(dir)) complete = false;   // a disk that is not connected: its owner is not known now
        if (orch.on) { const g = await projectGitHub(d, project); if (g.repo) add(g.repo, g.tokenSource === 'sync'); }
      } catch { complete = false; }
    }
  }
  return { complete, repos: [...by.values()].sort((a, b) => a.repo.localeCompare(b.repo)) };
}

function readJson(file) { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')); } catch { return null; } }
/** Backup's repository and token, or null. The token never leaves this module. */
function backupToken() {
  const c = readJson(getSyncConfigFile());
  if (!c || typeof c.repoUrl !== 'string' || !c.repoUrl.trim()) return null;
  const p = parseGitHubRemote(c.repoUrl);
  let shown = p ? `${p.owner}/${p.repo}` : '';
  if (!shown) { try { const u = new URL(c.repoUrl); shown = (u.host + u.pathname).replace(/\.git$/, ''); } catch { shown = ''; } }
  return { token: typeof c.token === 'string' ? c.token.trim() : '', repo: p ? `${p.owner}/${p.repo}`.toLowerCase() : null, owner: p ? p.owner : null, shown };
}

// ── The rows ─────────────────────────────────────────────────────────────

const ROW_RE = /^(?:backup|phone|code|code:([a-z0-9][a-z0-9-]{0,38})|sb:([a-z0-9][a-z0-9-]{0,99}))$/;
/** A row's id → { kind, owner?, connection? } or null. Pure. */
export function parseRowId(id) {
  const m = typeof id === 'string' ? ROW_RE.exec(id) : null;
  if (!m) return null;
  return id === 'backup' ? { kind: 'backup' } : id === 'phone' ? { kind: 'phone' } : m[2] ? { kind: 'sharedbrain', connection: m[2] } : { kind: 'code', owner: m[1] || null };
}

/**
 * How a token stands. Pure.
 *   x = { token: bool, writes: bool, code: bool, refused: bool, seen: entry|null, repos: ["owner/name"], now }
 * → { state, level }  state: none · refused · ended · unused · no-access · read-only · ends · missing · unchecked · ok
 *   level: null · 'grey' (when you have time) · 'amber' (needs you); `stopped`: nothing works with it
 */
export function tokenState(x) {
  const s = x.seen;
  const end = s && s.endsAt ? Date.parse(s.endsAt) : NaN;
  if (!x.token) return { state: 'none', level: null };
  if (x.refused || (s && s.refused)) return { state: Number.isFinite(end) && end <= x.now ? 'ended' : 'refused', level: 'amber', stopped: true };
  if (!x.repos.length) return { state: x.code ? 'unused' : 'ok', level: null };   // nothing here reads with it, or it is for a place that is not GitHub
  if (Number.isFinite(end) && end <= x.now) return { state: 'ended', level: 'amber', stopped: true };
  if (!s) return { state: 'unchecked', level: null };
  const of = x.repos.map((r) => s.repos[r] || null);
  const no = of.filter((f) => f && f.opens === false).length;
  if (no && no === of.length) return { state: 'no-access', level: 'amber', stopped: true };
  if (x.writes && of.some((f) => f && f.push === false)) return { state: 'read-only', level: 'amber', stopped: true };
  if (Number.isFinite(end) && end - x.now < WARN_DAYS * DAY_MS) return { state: 'ends', level: 'amber' };
  if (no) return { state: 'missing', level: 'grey' };
  return { state: 'ok', level: null };
}

/** When this Backup token stopped working, as far as the kept answer knows: an ISO time, or null. */
function stoppedAt(seen, r, t) {
  const st = tokenState({ token: true, writes: true, code: false, refused: false, seen, repos: r.repos.map((x) => x.repo), now: t });
  return !st.stopped ? null : st.state === 'ended' && seen.endsAt ? seen.endsAt : seen.checkedAt;
}

/** Every token of this computer with what is needed to ask about it. INTERNAL: the one place that holds values. */
async function sources({ backup = null, repo = null, row = null, listed = null } = {}) {
  const kept = readSeen();
  const t = now();
  const rows = [];
  const push = (r) => {
    let seen = r.token ? kept.of(r.token) : null;
    // Backup weighs this kept answer against its own last run (sync.js tokenStateOf, through backupTokenSeen). When it
    // says that the token works, an older kept refusal is out of date: both pages say one thing.
    if (seen && r.kind === 'backup' && backup && backup.tokenRefused === false && stoppedAt(seen, r, t)) seen = null;
    const st = tokenState({ token: !!r.token, writes: r.can === 'rw', code: r.kind === 'code', refused: r.refused === true, seen, repos: r.repos.map((x) => x.repo), now: t });
    rows.push({ ...r, seen, ...st });
  };
  const bt = !backup || backup.configured === true ? backupToken() : null;
  if (bt) push({ id: 'backup', kind: 'backup', name: 'Backup', owner: bt.owner, token: bt.token, can: 'rw', repos: bt.repo ? [{ repo: bt.repo, name: bt.shown }] : [], shown: bt.shown,
    refused: !!(backup && backup.tokenRefused), refusedAt: (backup && backup.tokenRefusedAt) || null });
  // v4.21.0 (WP5): Phone & web reads Backup's repository with a token of its own, read only. Its row stands once the
  // token is saved, Phone & web is on, or its step asks for it (Setup › Phone & web, step 2). Only for a Backup on github.com.
  if (bt && bt.repo) {
    const ph = readPhoneToken();
    let on = false;
    try { const cs = readCloudSettings(); on = !!(cs && cs.on); } catch { on = false; }
    if (ph.ok || on || row === 'phone') push({ id: 'phone', kind: 'phone', name: 'Claude & ChatGPT', owner: bt.owner, token: ph.ok ? ph.token : '', can: 'r', repos: [{ repo: bt.repo, name: bt.shown }], removable: ph.ok && !on, cloudOn: on });
  }
  let teams = [];
  try { teams = (await ws.listTeamProjects(listed)).filter((p) => p.state === 'active' && p.repo).map((p) => p.repo.toLowerCase()); } catch { teams = []; }
  let conns = [];
  try { conns = getSharedBrains().filter((c) => c && c.storage_type === 'github' && parseRowId('sb:' + c.id)); } catch { conns = []; }
  for (const c of conns) {
    const full = getSharedBrainWithToken(c.id);
    const repo = `${c.github_repo_owner}/${c.github_repo_name}`;
    if (!full || !parseGitHubRemote(repo)) continue;
    push({ id: 'sb:' + c.id, kind: 'sharedbrain', name: c.label || 'Shared Brain', owner: c.github_repo_owner, token: String(full.github_pat || '').trim(), can: c.read_only === true ? 'r' : 'rw',
      repos: [{ repo: repo.toLowerCase(), name: repo }], teams: teams.filter((r) => r === repo.toLowerCase()).length });
  }
  // Your code.
  const use = await codeInUse();
  // The repository a page came here for (documents that are only being chosen): its owner needs a row before anything uses it.
  const x = repo ? parseGitHubRemote(repo) : null;
  const want = x ? `${x.owner}/${x.repo}`.toLowerCase() : null;
  if (want) { const had = use.repos.find((r) => r.repo === want); if (had) had.sync = false; else use.repos.push({ repo: want, owner: x.owner.toLowerCase(), name: x.repo, sync: false }); }
  const own = new Map(getCodeTokenOwners().map((o) => [o.owner, o.kind]));
  const legacy = readGitHubReadToken('config');
  const said = legacy.ok ? kept.of(legacy.token) : null;
  // The step of ONE owner while the old token still reads for it: that owner's own row, with the old token as what it has now.
  const asked = row ? (parseRowId(row) || {}).owner : null;
  const owners = new Map();
  for (const r of use.repos) {
    // Read with Backup's token until its owner has one. That owner's step names it: from its save on, the new token reads it.
    if (r.sync && !own.has(r.owner) && r.owner !== asked) continue;
    owners.set(r.owner, (owners.get(r.owner) || []).concat({ repo: r.repo, name: r.name }));
  }
  // The one token of v4.19.0 keeps every owner without a token of its own, as long as GitHub has not said that it opens nothing there.
  const held = new Set(legacy.ok ? [...owners.keys()].filter((o) => !own.has(o) && !(said && !said.refused && owners.get(o).every((r) => said.repos[r.repo] && said.repos[r.repo].opens === false))) : []);
  if (asked && held.delete(asked)) push({ id: 'code:' + asked, kind: 'code', name: 'Your code', owner: asked, token: legacy.token, can: 'r', repos: owners.get(asked) });
  if (legacy.ok) {
    const repos = [...held].flatMap((o) => owners.get(o).map((r) => ({ repo: r.repo, name: held.size > 1 ? r.repo : r.name })));
    push({ id: 'code', kind: 'code', name: 'Your code', owner: [...held][0] || null, token: legacy.token, can: 'r', repos, removable: true, legacy: true });
  }
  for (const o of [...new Set([...owners.keys(), ...own.keys()])].filter((x) => !held.has(x) && !rows.some((r) => r.id === 'code:' + x)).sort((a, b) => (own.has(b) ? 1 : 0) - (own.has(a) ? 1 : 0) || a.localeCompare(b))) {
    const tok = own.has(o) ? readGitHubReadToken('config', o) : { ok: false };
    push({ id: 'code:' + o, kind: 'code', name: 'Your code', owner: o, token: tok.ok ? tok.token : '', can: 'r', repos: owners.get(o) || [], removable: own.has(o) });
  }
  const accounts = new Set(rows.map((r) => r.seen && r.seen.account).concat(conns.map((c) => c.github_user && c.github_user.login)).filter(Boolean).map((a) => a.toLowerCase()));
  for (const r of rows) if (r.kind === 'code' && want && r.repos.some((y) => y.repo === want)) r.want = want;
  return { rows, accounts, kept, complete: use.complete, ownersInUse: [...new Set(use.repos.filter((r) => !r.sync || own.has(r.owner)).map((r) => r.owner))] };
}

/** One row as it leaves this module: built field by field, never a token or a part of one. */
function wire(r, { accounts, kept }) {
  const s = r.seen;
  const owner = r.owner ? r.owner.toLowerCase() : null;
  return {
    id: r.id, kind: r.kind, name: r.name, owner: r.owner, can: r.can, state: r.state, level: r.level, stopped: r.stopped === true,
    repos: r.repos.map((x) => ({ repo: x.repo, name: x.name, opens: s && s.repos[x.repo] ? s.repos[x.repo].opens : null })),
    ...(r.kind === 'backup' && !r.repos.length ? { place: r.shown } : {}),
    ...(r.kind === 'sharedbrain' ? { teams: r.teams } : {}),
    saved: !!r.token, removable: r.removable === true, ...(r.legacy ? { legacy: true } : {}),
    // A code token that nothing on this computer reads with yet: the repositories the person gave it, as GitHub confirmed them.
    ...(r.kind === 'code' && !r.repos.length && s ? { named: Object.keys(s.repos).filter((k) => s.repos[k].opens === true && (!owner || k.startsWith(owner + '/'))).sort(), allRepos: s.allRepos === true } : {}),
    endsAt: s ? s.endsAt : null, noEnd: !!(s && s.noEnd && !s.endsAt), checkedAt: s ? s.checkedAt : null, refusedAt: r.state === 'refused' ? r.refusedAt || (s && s.checkedAt) || null : null,
    account: s ? s.account : null, tokenKind: r.token && (r.repos.length || r.kind === 'code') ? (githubTokenKind(r.token) || (r.token.startsWith('github_pat_') ? 'fine-grained' : 'classic')) : null,
    // Who the owner is, when known: the step asks a guest for GitHub's older kind, and never asks the owner himself.
    own: owner !== null && accounts.has(owner), ownerKind: owner ? kept.owner(owner) : null, knowsAccount: accounts.size > 0,
  };
}

/** GET: the rows. Local, no request. `backup` = setup-overview.js backupFacts(). */
export async function accessRows(o = {}) {
  const src = await sources(o);
  return src.rows.map((r) => wire(r, src));
}

/** What GitHub last said about Backup's own token, for Backup's page: { stoppedAt, checkedAt, endsAt } | null. Local. */
export function backupTokenSeen() {
  const b = backupToken();
  const s = b && b.token ? readSeen().of(b.token) : null;
  if (!s) return null;
  return { stoppedAt: stoppedAt(s, { repos: b.repo ? [{ repo: b.repo }] : [] }, now()), checkedAt: s.checkedAt, endsAt: s.endsAt };
}

// ── Asking ───────────────────────────────────────────────────────────────

const dueOf = (r, t) => {
  if (!r.token || !r.repos.length) return false;
  if (!r.seen) return true;
  const age = t - Date.parse(r.seen.checkedAt);
  if (!(age >= 0)) return true;
  if (!r.seen.account && !r.seen.refused && age > AGAIN_MS) return true;   // heard while doing something else: whose it is and until when is still to ask
  return age > DAY_MS || (r.level && r.state !== 'ends' && age > AGAIN_MS) || r.repos.some((x) => !r.seen.repos[x.repo]);
};
let _flight = null;
/**
 * A person opened GitHub access (or the step of one row): ask about what is not
 * known, a day old, or wrong. `row` alone, then also what kind of account its
 * owner is. One at a time. → { asked, reached } ; the caller reads the rows again.
 */
export function refreshAccess({ row = null, ...o } = {}) {
  const run = async () => {
    const src = await sources({ ...o, row });
    let asked = 0; let reached = true;
    for (const r of src.rows.filter((x) => (row ? x.id === row : true) && dueOf(x, now()))) {
      const l = await lookAt(r.token, r.repos.map((x) => x.repo), { write: r.can === 'rw' });
      asked++;
      const k = keepable(l);
      if (k) await keepSeen(r.token, k, null, now());
      if (!l.reached || l.limited) { reached = false; break; }   // offline or told to wait: the next one would end the same way
    }
    const one = row ? src.rows.find((x) => x.id === row) : null;
    if (one && one.owner && !src.kept.owner(one.owner) && reached) {
      asked++;
      const a = await ask(`/users/${encodeURIComponent(one.owner)}`, null);   // public, and asked without a token
      const type = a.status === 200 && a.body ? a.body.type : null;
      if (type === 'User' || type === 'Organization') await keepSeen(null, null, { login: one.owner, kind: type === 'User' ? 'person' : 'organization' }, now());
    }
    return { asked, reached };
  };
  const mine = (_flight || Promise.resolve()).then(run, run);
  _flight = mine.catch(() => {});
  return mine;
}

const isElsewhere = (r) => r.kind === 'backup' && !r.repos.length;
/** Something that looks like a whole token: anything else is never sent. Pure. */
export const tokenShape = (v) => (typeof v === 'string' ? githubTokenKind(v.trim()) : null);

/** The repositories a new token of this row is asked about. */
async function rowOf(id, o) { const src = await sources({ ...o, row: id }); return { src, r: src.rows.find((x) => x.id === id) || null }; }

/**
 * What a pasted token opens, for the step, BEFORE anything is saved. Writes
 * nothing. → null (no such row) | { ok, kind, known, account, reached, limited, endsAt, writes, enough, place?,
 *                             repos: [{repo, name, opens, push, blocked?}] }
 */
export async function checkToken(id, token, o = {}) {
  const { r } = await rowOf(id, o);
  if (!r) return null;
  // A backup that is not on github.com: its token is for that place, so GitHub is not asked; the save asks the place itself.
  if (isElsewhere(r)) return { ok: true, kind: null, known: null, account: null, reached: true, limited: false, endsAt: null, writes: true, repos: [], place: r.shown, enough: true };
  const l = await lookAt(token.trim(), r.repos.map((x) => x.repo), { write: r.can === 'rw' });
  return seeOf(r, l, githubTokenKind(token));
}
function seeOf(r, l, kind) {
  const repos = r.repos.map((x, i) => ({ repo: x.repo, name: x.name, ...pick(l.repos.find((y) => y.repo === x.repo) || l.repos[i] || {}) }));
  return {
    ok: true, kind, known: l.known, account: l.account, reached: l.reached, limited: l.limited, endsAt: l.endsAt, noEnd: l.known === true && l.noEnd === true, writes: r.can === 'rw', repos,
    enough: enough(r, l),
  };
}
/**
 * The same look for a FIRST connection, whose repository is no row yet (Connect
 * Backup, the Shared Brain wizard). Writes nothing. `can`: 'rw' · 'r'.
 */
export async function lookFor(repo, token, can = 'rw') {
  const p = parseGitHubRemote(repo);
  if (!p) return null;
  const full = `${p.owner}/${p.repo}`;
  const l = await lookAt(token.trim(), [full], { write: can === 'rw' });
  return { ...seeOf({ kind: 'first', can, repos: [{ repo: full, name: p.repo }] }, l, githubTokenKind(token)), ...(await ownerKindOf(p.owner, l)) };
}
/** A refused look says whose repository it is, so the words fit: an organization may have to approve a token. Public, asked without one. */
async function ownerKindOf(owner, l) {
  if (!l.reached || l.limited || !l.repos.some((x) => x.opens === false)) return {};
  const a = await ask(`/users/${encodeURIComponent(owner)}`, null);
  const t = a.status === 200 && a.body ? a.body.type : null;
  return t === 'User' || t === 'Organization' ? { ownerKind: t === 'User' ? 'person' : 'organization' } : {};
}
const pick = (x) => ({ opens: typeof x.opens === 'boolean' ? x.opens : null, push: typeof x.push === 'boolean' ? x.push : null, ...(x.blocked ? { blocked: true } : {}) });

/**
 * May this token take the old one's place? Pure over the reading.
 * Backup and a Shared Brain: their one repository opens, and can be written to
 * when this computer writes there. Your code: it opens at least one, and every
 * repository the old token is known to open, and the one a page came here for.
 * A repository without an answer is never counted as opened.
 */
function enough(r, l) {
  if (l.known !== true) return false;
  if (!r.repos.length || l.repos.some((x) => x.opens === null)) return false;
  if (r.kind !== 'code') return l.repos.every((x) => x.opens === true && (r.can === 'r' || x.push === true));
  return l.repos.some((x) => x.opens === true) && l.repos.every((x) => x.opens === true || !(x.repo === r.want || (r.seen && r.seen.repos[x.repo] && r.seen.repos[x.repo].opens === true)));
}

/**
 * Save a checked token. → { ok: true } | { ok: false, reason, see?, body?, status? }
 *   reason: gone · shape · not-enough · refused-by-writer (body/status: the writer's own words) · config_unreadable · write_failed
 */
export async function saveToken(id, token, { backup = null, repo = null, replaceBackup, replaceSharedBrain } = {}) {
  const v = typeof token === 'string' ? token.trim() : '';
  const kind = githubTokenKind(v);
  const { src, r } = await rowOf(id, { backup, repo });
  if (!r || (r.kind === 'code' && !r.owner)) return { ok: false, reason: 'gone' };
  const written = (out) => (out && out.ok === true ? { ok: true } : { ok: false, reason: 'refused-by-writer', status: (out && out.status) || 400, body: (out && out.body) || null });
  if (isElsewhere(r)) return written(await replaceBackup(v));
  if (!kind) return { ok: false, reason: 'shape' };
  const l = await lookAt(v, r.repos.map((x) => x.repo), { write: r.can === 'rw' });
  if (r.kind === 'code') {
    // What the old token opened is not known for a repository: ask with the old token before deciding. No answer, no change.
    const gap = l.known === true ? l.repos.filter((x) => x.opens === false && r.token && !(r.seen && r.seen.repos[x.repo])).map((x) => x.repo) : [];
    if (gap.length) {
      const was = await lookAt(r.token, gap);
      const k = keepable(was);
      if (k) await keepSeen(r.token, k, null, now());
      if (was.known === null || (was.known === true && was.repos.some((x) => x.opens !== false))) return { ok: false, reason: 'not-enough', see: { ...seeOf(r, l, kind), enough: false } };
    }
    if (!enough(r, l)) return { ok: false, reason: 'not-enough', see: seeOf(r, l, kind) };
    try { setCodeToken(r.owner, v, { ownersInUse: src.complete ? src.ownersInUse : null }); }
    catch (err) { return { ok: false, reason: err && err.code === 'config_unreadable' ? 'config_unreadable' : 'write_failed' }; }
  } else {
    if (!enough(r, l)) return { ok: false, reason: 'not-enough', see: seeOf(r, l, kind) };
    if (r.kind === 'phone') {
      try { setPhoneToken(v); } catch (err) { return { ok: false, reason: err && err.code === 'config_unreadable' ? 'config_unreadable' : 'write_failed' }; }
      const k = keepable(l);
      if (k) await keepSeen(v, k, null, now()).catch(() => {});
      // A server that is set up gets the new token at once, over its admin channel (no Cloudflare token needed).
      if (!r.cloudOn) return { ok: true };
      let sent = null;
      try { sent = await (await import('./cloud-deploy.js')).sendReadToken(); } catch { sent = null; }
      return { ok: true, server: sent && sent.ok ? { ok: true } : { ok: false, code: (sent && sent.code) || 'failed', words: (sent && sent.words) || '', fix: (sent && sent.fix) || '' } };
    }
    const out = written(r.kind === 'backup' ? await replaceBackup(v) : await replaceSharedBrain(parseRowId(id).connection, v));
    if (!out.ok) return out;
    if (r.kind === 'sharedbrain' && l.account && l.accountId) { try { keepGithubUser(parseRowId(id).connection, v, { id: l.accountId, login: l.account }); } catch { /* asked again next time */ } }
  }
  const k = keepable(l);
  if (k) await keepSeen(v, k, null, now()).catch(() => {});   // the token is saved; a lost answer costs one more question
  return { ok: true };
}

/** Remove a read-only token from this computer (Your code; Phone & web while it is not set up). → { ok, reason? } */
export function removeToken(id) {
  const p = parseRowId(id);
  if (p && p.kind === 'phone') {
    // While Phone & web is on, its server reads with this token: Remove Phone & web takes both away.
    let on = false;
    try { const cs = readCloudSettings(); on = !!(cs && cs.on); } catch { on = true; }
    if (on) return { ok: false, reason: 'not-removable' };
    try { clearPhoneToken(); return { ok: true }; } catch (err) { return { ok: false, reason: err && err.code === 'config_unreadable' ? 'config_unreadable' : 'write_failed' }; }
  }
  if (!p || p.kind !== 'code') return { ok: false, reason: 'not-removable' };
  try {
    if (p.owner) clearCodeToken(codeOwnerKey(p.owner)); else clearGithubReadToken();
    return { ok: true };
  } catch (err) { return { ok: false, reason: err && err.code === 'config_unreadable' ? 'config_unreadable' : 'write_failed' }; }
}
