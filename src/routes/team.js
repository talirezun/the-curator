/**
 * /api/team — v4.19.0 (CONTRACT-v4190 §6): every press of a person in a TEAM
 * PROJECT, and what its screens read. The exact JSON is in build/R-API.md.
 *
 *   GET  /options?domain&project          before Start: the brains, who could plan (local only)
 *   POST /start                            this becomes a Team project
 *   POST /repository/check                 is the place on GitHub an organization or a person's account?
 *   POST /connect                          check a GitHub token, keep it as a Shared Brain with nothing in it yet
 *   POST /find                             the Team projects others work on in a Shared Brain
 *   POST /join/preview · POST /join        read an invitation · take part
 *   GET  /:domain/:project                 how it stands
 *   GET  /:domain/:project/invitation      the invitation again (only who started it)
 *   POST /:domain/:project/answer          accept, decline or hand back ONE task
 *   POST /:domain/:project/share · /leave · /remove · /stop · /orchestrator · /orchestrator/answer
 *   POST /:domain/:project/undo            put one press back, as a new version
 *   POST /:domain/:project/check · /restart · /apart
 *   GET  /:domain/:project/sent            what the team sees, word for word
 *   GET  · POST /:domain/:project/held/:id a change GitHub reports as somebody else's
 *
 * ── THE TRUST BOUNDARY ───────────────────────────────────────────────────
 *   · ONLY THIS FILE AND server.js MAY IMPORT team-record.js, and only
 *     server.js may import this file: what an agent's process loads must never
 *     hold a way to accept for its person (test-team-routes.js §1 walks it).
 *   · Every POST goes through Setup's `gate`: it needs the Origin of the app's
 *     own page. The global guard lets a request without one through (curl); a
 *     press that gives another person's text to an agent is not for a script.
 *     Every GET refuses a declared cross-site read.
 *   · A body holds exactly the named fields; anything else is refused before
 *     anything is read. `expect` is the version the person was looking at
 *     (compare-and-swap in the store); an answer to a task carries the hash of
 *     the very text that was on the screen.
 *   · No path, repository folder or file name is taken from a request. A domain
 *     must be one of this computer's, a project a plain name inside it.
 *   · A token comes in by /connect and never goes out: no reply, log line or
 *     error holds it.
 *
 * UNDO (30 days, this computer): the bytes of project.json before the press are
 * copied into a Setup run folder first (a failed copy stops the press), and the
 * run is listed with kind `team`. Setup's own Undo does not know that kind and
 * so cannot put old bytes back; ours calls restoreTeam, which writes a NEW
 * version, because the others follow the highest number.
 */
import express from 'express';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { listDomains, isDomainReadonly } from '../brain/files.js';
import * as ws from '../brain/working-state.js';
import * as TR from '../brain/team-record.js';
import { isPersonId, isProjectKey, teamRepoKey, cleanPersonName, matchTeamPath, TEAM_LIMITS } from '../brain/team-view.js';
import {
  teamNet, teamFacts, teamStatusOf, brainOfRepo, arrivalOf, heldOf, parseHeldId, namesFor, askedWire,
} from '../brain/orchestration-view.js';
import { getSharedBrains, getSharedBrainWithToken, getGithubConnectionForRepo, keepGithubUser, saveSharedBrain, newUuid, connectionClash } from '../brain/sharedbrain-config.js';
import { getSharedBrainEnabled, setSharedBrainEnabled } from '../brain/config.js';
import { GITHUB_API, githubReadHeaders, rateLimitReading, parseGitHubRemote, isValidOwner, isValidRepo } from '../brain/github-read-client.js';
import { tokenWrites } from '../brain/github-write-check.js';
import { sharedBrainGithubFetch } from '../brain/sharedbrain-storage-factory.js';
import { isDomainActive } from '../brain/write-registry.js';
import { newRunId, backupBytes, defaultIO, RUN_ID_RE, UNDO_DAYS } from '../brain/setup-install/common.js';
import { readRuns, runDirFor, writeRun } from '../brain/setup-install/runs.js';
import { refusalWords, invitationText } from '../public/next/shared/words.js';
import { gate, sameSiteOnly } from './setup-connect.js';
import { encodeInviteToken, decodeInviteToken } from './sharedbrain.js';
import { githubTokenKind } from '../brain/sharedbrain-token.js';
import { wakeTravel } from '../brain/lane.js';
import { readTeamApart, setTeamApart } from '../brain/team-choices.js';
import { computerFacts } from './setup-overview.js';
import { invalidatePresence } from './computers.js';

const router = express.Router();
export const DOWNLOAD_URL = 'https://github.com/talirezun/the-curator/releases';
/** A press waits this long for GitHub; after that the tick carries it and the answer says `queued`. */
export const SEND_WAIT_MS = 6000;
const GITHUB_MS = 8000;
const CONNECT_AGAIN_MS = 1500;
const SLUG_RE = /^[a-z0-9][a-z0-9._-]{0,99}$/i;
const TASK_RE = /^T-\d{3,6}$/;
const SHA_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40,64}$/;

let seams = {};
/** TEST-ONLY: { fetch, wake }. null restores. */
export function __setTeamRoutesForTest(o) { seams = o || {}; }

// ── refusals ─────────────────────────────────────────────────────────────

const STATUS = new Map([
  ...['moved', 'changed', 'config_unreadable', 'locked', 'team-exists', 'key-in-use', 'own-project', 'project-exists', 'team-newer', 'stopped', 'removed', 'team-off',
    'not-offered', 'already-answered', 'no-change', 'owner-cannot-leave', 'already-connected', 'wrong-repository', 'undone', 'undo-expired', 'invalid-backup'].map((r) => [r, 409]),
  ...['readonly', 'not-owner', 'team-no-access', 'no-access', 'no-write', 'team-needs-write'].map((r) => [r, 403]),
  ...['unknown-project', 'unknown-state-project', 'unknown-domain', 'run-not-found', 'unknown-person'].map((r) => [r, 404]),
  ...['io', 'backup_failed', 'failed'].map((r) => [r, 500]),
  ...['team-offline', 'team-github-trouble', 'team-not-yet', 'github-offline', 'github-trouble'].map((r) => [r, 502]),
  ['team-rate-limited', 429], ['github-busy', 429],
]);
/** Codes of this file that shared/words.js does not know (asked of W in R-API.md). */
const OWN_WORDS = Object.freeze({
  'unknown-domain': 'That domain is not on this computer.',
  'no-text': 'Read the task first, then accept it.',
  'project-exists': 'You already have a project with this name in that domain.',
  'already-connected': 'This computer is already connected to that place on GitHub.',
  'wrong-repository': 'That GitHub token is for another place than the invitation.',
  'not-joined-here': 'This computer is not connected to the team’s place on GitHub yet.',
  'token-refused': 'GitHub didn’t accept the token. Copy it again from GitHub and paste it here.',
  'invalid-token': 'That does not look like a GitHub token. Copy the whole token from GitHub.',
  'github-offline': 'GitHub could not be reached. Check your internet connection, then try again.',
  'github-trouble': 'GitHub did not answer as expected. Try again in a moment.',
  'github-busy': 'GitHub asks The Curator to wait. Try again in a few minutes.',
  'team-not-private': 'Everyone on the internet can open that repository. Make it private on GitHub, then try again.',
  'unknown-owner': 'GitHub does not know that organization or person.',
  'run-not-found': 'That change is not on this computer’s list.',
  undone: 'That change was already put back.',
  'undo-expired': 'That change is more than 30 days old, so it cannot be put back.',
  failed: 'That did not work, so nothing was changed.',
});
const SAME_WORDS = Object.freeze({ 'team-no-access': 'no-access', 'team-needs-write': 'no-write', 'invalid-state-project': 'invalid-project', 'invalid-share': 'unexpected_fields' });

/** One refusal: the code, its plain sentence in both layouts, and the facts the sentence names. Never a raw error. */
function refuse(res, reason, { ctx = {}, message = null, ...facts } = {}) {
  let words;
  if (OWN_WORDS[reason]) words = { simple: OWN_WORDS[reason], act: '', pro: `${OWN_WORDS[reason]} (${reason})` };
  else {
    words = refusalWords(SAME_WORDS[reason] || reason, ctx);
    // A transport reason is said in the transport's own plain sentence.
    if (/^team-/.test(reason) && !SAME_WORDS[reason] && typeof message === 'string' && message && words.simple === refusalWords('').simple) words = { simple: message, act: '', pro: `${message} (${reason})` };
  }
  return res.status(STATUS.get(reason) || 400).json({ ok: false, reason, words, error: words.simple, ...facts });
}
/** A store's or the transport's refusal, with only the facts a screen uses. */
function refuseOut(res, out, ctx = {}) {
  const o = out && typeof out === 'object' ? out : {};
  const facts = {};
  if (o.current && Number.isInteger(o.current.version)) facts.current = { version: o.current.version };
  if (o.reason === 'changed' && o.offer) facts.offer = askedWire(o.offer);
  if (o.reason === 'key-in-use') Object.assign(facts, { domain: o.domain, project: o.project });
  return refuse(res, typeof o.reason === 'string' ? o.reason : 'failed', { ctx, message: o.message, ...facts });
}

const isPlain = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;
/** The body with exactly these fields, or null after a 400. A `name?` may be missing. */
function bodyOf(req, res, fields) {
  const b = req.body;
  const allowed = fields.map((f) => f.replace('?', ''));
  const extra = isPlain(b) ? Object.keys(b).filter((k) => !allowed.includes(k)) : [];
  const missing = isPlain(b) ? fields.filter((f) => !f.endsWith('?') && !Object.hasOwn(b, f)) : allowed;
  if (!isPlain(b) || extra.length || missing.length) {
    refuse(res, 'unexpected_fields', { fields: extra.map((x) => x.slice(0, 40)).slice(0, 5), missing });
    return null;
  }
  return b;
}
const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch((err) => {
  // The message may hold a path or worse: the log gets a code, the person a sentence.
  console.error('[team]', err && (err.code || err.name));
  if (!res.headersSent) refuse(res, 'failed');
});

/** The project a request names, checked against what is on this computer. null after a refusal. */
async function projectOf(res, domain, project, { write = true, exists = true } = {}) {
  if (!SLUG_RE.test(String(domain || '')) || !SLUG_RE.test(String(project || '')) || !ws.isSafeSegment(project)) return refuse(res, 'invalid-project') && null;
  if (!(await listDomains()).includes(domain)) return refuse(res, 'unknown-domain') && null;
  if (write && await isDomainReadonly(domain)) return refuse(res, 'readonly') && null;
  if (write && isDomainActive(domain)) return refuse(res, 'locked') && null;
  if (exists && !(await ws.listProjects(domain)).projects.some((p) => p.project === project)) return refuse(res, 'unknown-state-project') && null;
  return { domain, project };
}
const ctxOf = (t) => (t && t.view ? { owner: t.view.owner.shown } : {});

// ── a press: copy first, write, keep the run, tell the team ──────────────

/** Send now, waiting a little; what is not out by then goes with the app's next tick. */
async function tell(repo, opts = {}) {
  invalidatePresence();
  try { await (seams.wake || wakeTravel)(); } catch { /* the next start of the app */ }
  let timer = null;
  const r = await Promise.race([teamNet.teamSend(repo, opts), new Promise((resolve) => { timer = setTimeout(() => resolve(null), SEND_WAIT_MS); if (timer.unref) timer.unref(); })]);
  clearTimeout(timer);
  const sent = !!(r && r.ok && r.sent === true);
  return { sent, queued: !sent && (!r || r.queued === true || r.ok === false), ...(r && r.ok === false && r.reason !== 'no-team-project' ? { waitsFor: r.reason } : {}) };
}

const OP_WORDS = Object.freeze({
  start: 'Started the Team project', join: 'Joined the Team project', share: 'Changed what the team gets', leave: 'Left the Team project', remove: 'Removed a person from the Team project',
  stop: 'Stopped the Team project', orchestrator: 'Changed who plans the tasks', 'orchestrator-answer': 'Answered who plans the tasks', undo: 'Put a Team project change back',
});
/** Run one store press with Setup's backup and run log. → the store's answer plus { runId, recorded }. */
async function press(op, { domain, project }, fn, input, { undoes = null } = {}) {
  const runId = newRunId(new Date());
  let backup = null;
  const out = await fn(domain, project, {
    ...input,
    beforeWrite: ({ file, before }) => { if (before) backup = backupBytes(runDirFor(runId), 1, file, before, defaultIO()); },
  });
  if (!out || out.ok !== true || out.changed === false) return out;
  let recorded = true;
  try {
    writeRun({
      v: 1, runId, at: new Date().toISOString(), kind: undoes ? 'undo' : 'team', state: 'done', platform: process.platform, harnesses: [], role: 'team', domain, project,
      ...(undoes ? { undoes, complete: true } : {}),
      team: { op, version: out.version },
      items: [{
        id: 'team', part: 'team', method: 'team-record', action: out.created ? 'create' : 'update', outcome: undoes ? 'restored' : out.created ? 'created' : 'written',
        file: out.file, display: `${project} · project.json`, shaBefore: out.shaBefore || 'absent', shaAfter: out.shaAfter, backup,
        words: { simple: OP_WORDS[op], pro: `${project}/project.json team v${out.version} (${op})` },
      }],
    });
  } catch { recorded = false; }
  return { ...out, runId, recorded };
}
const done = (out, told, extra = {}) => ({ ok: true, version: out.version, ...(out.recorded ? { runId: out.runId } : { recorded: false }), sent: told.sent, queued: told.queued, ...(told.waitsFor ? { waitsFor: told.waitsFor } : {}), ...extra });
const repoOfTeam = (t) => (t && t.view ? t.view.repo : null);

// ── before there is a team ───────────────────────────────────────────────

const githubBrains = () => getSharedBrains().filter((c) => c && c.storage_type === 'github' && c.enabled !== false);
const repoOfConn = (c) => `${c.github_repo_owner}/${c.github_repo_name}`;

router.get('/options', sameSiteOnly, wrap(async (req, res) => {
  const q = req.query;
  if (Object.keys(q).some((k) => k !== 'domain' && k !== 'project')) return refuse(res, 'unexpected_fields');
  const p = await projectOf(res, q.domain, q.project, { write: false });
  if (!p) return;
  const t = await ws.readTeam(p.domain, p.project);
  const orch = await ws.readOrchestration(p.domain, p.project);
  const here = ws.machineId();
  const own = (await ws.listProjectAgents(p.domain, p.project)).filter((a) => a.agent.split('/')[1] === here);
  const names = await namesFor(own);
  const agents = own.map((a) => ({ agent: a.agent, name: (names.get(a.agent) || {}).name || a.agent.split('/')[0], lastSaved: a.lastSaved || null }))
    .sort((a, b) => (Date.parse(b.lastSaved || 0) || 0) - (Date.parse(a.lastSaved || 0) || 0));
  const planner = agents.find((a) => a.agent === orch.orchestrator) || agents[0] || null;
  let brains = [];
  try { brains = githubBrains(); } catch { brains = []; }
  res.json({
    ok: true, state: t.on ? t.role : 'none',
    brains: brains.map((c) => ({ id: c.id, label: c.label, repo: repoOfConn(c), canWrite: c.read_only !== true })),
    planner: planner ? { agent: planner.agent, name: planner.name } : null,
    agents: agents.map(({ agent, name }) => ({ agent, name })),
    sees: { name: (brains.find((c) => cleanPersonName(c.fellow_display_name)) || {}).fellow_display_name || null, computer: (await computerFacts()).name, agents: agents.map((a) => a.name) },
    version: t.version,
  });
}));

/** The connection a press names, with its token (never returned), or null after a refusal. */
function connectionOf(res, id) {
  const c = typeof id === 'string' ? getSharedBrainWithToken(id) : null;
  if (!c || c.storage_type !== 'github') { refuse(res, 'not-joined-here'); return null; }
  if (c.read_only === true) { refuse(res, 'no-write'); return null; }
  return c;
}

/** The person's name, kept with the connection that has none yet: the next project need not ask again. Never replaces one. */
function keepName(conn, name) {
  const person = cleanPersonName(name);
  if (!person || cleanPersonName(conn.fellow_display_name)) return;
  try { const now = getSharedBrainWithToken(conn.id); if (now && !cleanPersonName(now.fellow_display_name)) saveSharedBrain({ ...now, fellow_display_name: person }); } catch { /* it is asked again */ }
}

/** The invitation to this Team project, or nulls when this build cannot make one. */
function invitationOf(conn, { key, name, owner }) {
  try {
    const invite = encodeInviteToken({
      repo: repoOfConn(conn), name: conn.label, shared_domain: conn.shared_domain, branch: conn.github_branch || 'main',
      data_handling_terms: conn.data_handling_terms || 'contributor_retains', team_project: key, team_project_name: name,
    });
    return { invite, message: invitationText({ owner, project: name, download: DOWNLOAD_URL, code: invite }) };
  } catch { return { invite: null, message: null }; }
}
/** The Team project an invite code names. */
function teamOfInvite(m) {
  const key = m && isProjectKey(m.team_project) ? m.team_project : null;
  return { key, name: key && typeof m.team_project_name === 'string' ? [...m.team_project_name.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').trim()].slice(0, TEAM_LIMITS.projectNameChars).join('') : null };
}

router.post('/start', gate, wrap(async (req, res) => {
  const b = bodyOf(req, res, ['domain', 'project', 'connection', 'name', 'planner', 'expect', 'shareHandoffs?']);
  if (!b) return;
  const p = await projectOf(res, b.domain, b.project);
  if (!p) return;
  if (b.shareHandoffs !== undefined && typeof b.shareHandoffs !== 'boolean') return refuse(res, 'unexpected_fields');
  const conn = connectionOf(res, b.connection);
  if (!conn) return;
  const who = await teamNet.teamAccount(conn.id);
  if (!who.ok) return refuseOut(res, who);
  const out = await press('start', p, TR.startTeam, { repo: repoOfConn(conn), me: { id: who.id, login: who.login, name: b.name }, name: p.project, planner: b.planner, handoffs: b.shareHandoffs !== false, expect: b.expect });
  if (!out.ok) return refuseOut(res, out);
  keepName(conn, b.name);
  const told = await tell(repoOfConn(conn));
  res.json(done(out, told, invitationOf(conn, { key: out.key, name: p.project, owner: cleanPersonName(b.name) })));
}));

async function github(pathname, token = null) {
  try {
    const r = await (seams.fetch || sharedBrainGithubFetch())(`${GITHUB_API}${pathname}`, { method: 'GET', headers: githubReadHeaders(token ? { token } : {}), signal: AbortSignal.timeout(GITHUB_MS) });
    let body = null;
    try { body = await r.json(); } catch { body = null; }
    const said = body && typeof body.message === 'string' ? body.message : '';
    const limited = r.status === 429 || rateLimitReading(r).exhausted || (r.status === 403 && /rate limit/i.test(said));
    return { status: limited ? 429 : r.status, body };
  } catch { return { status: 0, body: null }; }
}
function repoInput(v) {
  if (typeof v !== 'string' || v.length > 300) return null;
  const plain = /^([^/\s]+)\/([^/\s]+)$/.exec(v.trim());
  let r = plain ? { owner: plain[1], repo: plain[2].replace(/\.git$/, '') } : null;
  if (!r) { try { r = parseGitHubRemote(v.trim()); } catch { r = null; } }
  return r && isValidOwner(r.owner) && isValidRepo(r.repo) ? { owner: r.owner, name: r.repo } : null;
}

router.post('/repository/check', gate, wrap(async (req, res) => {
  const b = bodyOf(req, res, ['repo']);
  if (!b) return;
  const r = repoInput(b.repo);
  if (!r) return refuse(res, 'invalid-repo');
  // Public, and asked without a token: what kind of account the owner is decides which token works.
  const a = await github(`/users/${encodeURIComponent(r.owner)}`);
  if (a.status === 0) return refuse(res, 'github-offline');
  if (a.status === 404) return refuse(res, 'unknown-owner');
  const type = a.status === 200 && a.body ? a.body.type : null;
  if (type !== 'Organization' && type !== 'User') return refuse(res, 'github-trouble');
  const org = type === 'Organization';
  res.json({ ok: true, repo: `${r.owner}/${r.name}`, owner: r.owner, name: r.name, ownerKind: org ? 'organization' : 'person', tokenKind: org ? 'fine-grained' : 'classic' });
}));

router.post('/connect', gate, wrap(async (req, res) => {
  const b = bodyOf(req, res, ['repo', 'name', 'token', 'invite?', 'domain?', 'project?']);
  if (!b) return;
  // `domain` and `project`: this person takes part already, on another computer, and Backup brought the project here.
  // Then only the token is added: by the same GitHub account, for the same place. Nobody joins again.
  let seat = null;
  if (b.domain !== undefined || b.project !== undefined) {
    const p = b.invite === undefined ? await projectOf(res, b.domain, b.project) : refuse(res, 'unexpected_fields') && null;
    if (!p) return;
    const t = await ws.readTeam(p.domain, p.project);
    if (!t.on) return refuse(res, t.state === 'stopped' || t.state === 'removed' ? t.state : 'team-off', { ctx: ctxOf(t) });
    seat = { ...p, repo: repoOfTeam(t), me: t.view.me };
  }
  let repo = repoInput(b.repo);
  if (!repo) return refuse(res, 'invalid-repo');
  if (seat && teamRepoKey(seat.repo) !== teamRepoKey(`${repo.owner}/${repo.name}`)) return refuse(res, 'wrong-repository');
  const person = seat ? seat.me.name || '' : cleanPersonName(b.name);
  if (!seat && b.name !== '' && b.name !== null && !person) return refuse(res, 'invalid-name');
  const token = typeof b.token === 'string' ? b.token.trim() : '';
  if (!/^[A-Za-z0-9_]{20,400}$/.test(token)) return refuse(res, 'invalid-token');
  let meta = null;
  if (b.invite !== undefined) {
    try { meta = decodeInviteToken(b.invite); } catch { return refuse(res, 'invalid-key'); }
    if (teamRepoKey(meta.repo) !== teamRepoKey(`${repo.owner}/${repo.name}`)) return refuse(res, 'wrong-repository');
    repo = { owner: meta.repo.split('/')[0], name: meta.repo.split('/')[1] };
  }
  const label = meta ? meta.name : repo.name;
  const slug = (ws.slugSegment(label) || ws.slugSegment(repo.name) || 'team').replace(/\./g, '-');
  const conn = {
    id: newUuid(), label, enabled: true, storage_type: 'github', github_repo_owner: repo.owner, github_repo_name: repo.name, github_branch: (meta && meta.branch) || 'main', github_pat: token,
    fellow_id: newUuid(), fellow_display_name: person || '', shared_domain: meta ? meta.shared_domain : slug, shared_brain_slug: slug,
    local_domains: [], read_only: false, attribute_by_name: false, data_handling_terms: (meta && meta.data_handling_terms) || 'contributor_retains', pending_retry: {}, permanent_skip: [],
  };
  let clash = connectionClash(conn, getSharedBrains(), null);
  if (clash && clash.kind === 'mirror') {
    // Another place that happens to have the same name here: ours gets a name of its own.
    conn.shared_brain_slug = `${slug}-${conn.id.slice(0, 4)}`;
    clash = connectionClash(conn, getSharedBrains(), null);
  }
  if (clash) return refuse(res, 'already-connected', { connection: clash.clash && clash.clash.id ? clash.clash.id : null });
  const look = () => github(`/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`, token);
  let place = await look();
  // An invitation accepted a second ago may not be known everywhere at GitHub: asked once more, then said.
  if (place.status === 403 || place.status === 404) { await new Promise((ok) => setTimeout(ok, CONNECT_AGAIN_MS)); place = await look(); }
  if (place.status === 0) return refuse(res, 'github-offline');
  if (place.status === 429) return refuse(res, 'github-busy');
  if (place.status === 401) return refuse(res, 'token-refused');
  const user = await github('/user', token);
  const login = user.status === 200 && user.body && /^[A-Za-z0-9-]{1,39}$/.test(String(user.body.login)) ? user.body.login : null;
  if (seat) {
    // Whose token it is must be certain before it is kept.
    if (!login || !isPersonId(user.body.id)) return refuse(res, user.status === 0 ? 'github-offline' : 'github-trouble');
    if (user.body.id !== seat.me.id) return refuse(res, 'other-account', { ctx: { used: login, login: seat.me.login }, login });
  }
  // GitHub says the same for "not invited", "not accepted" and "the token waits for approval": so do we.
  if (place.status === 403 || place.status === 404) return refuse(res, 'no-access', { login });
  if (place.status !== 200 || !place.body || !place.body.permissions) return refuse(res, 'github-trouble');
  // Names, tasks and handoffs would be open to everyone on the internet.
  if (place.body.private !== true) return refuse(res, 'team-not-private');
  if (place.body.permissions.push !== true) return refuse(res, 'no-write', { login });
  // L2 (2026-12-18): `permissions.push` is the PERSON's role; a fine-grained
  // token with Contents: Read-only reads true there. git's own push door
  // decides for the token (github-write-check.js); no clear answer saves nothing.
  const writes = await tokenWrites({ owner: repo.owner, repo: repo.name, token, fetchImpl: seams.fetch || sharedBrainGithubFetch(), timeoutMs: GITHUB_MS });
  if (writes === 'no') return refuse(res, 'no-write', { login });
  if (writes !== 'yes') return refuse(res, 'github-trouble');
  if (seat) {
    // The folder of the team's pages: the one that is there, so the pages of a Shared Brain are found under their own name.
    const dirs = await github(`/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/contents/collective`, token);
    const names = dirs.status === 200 && Array.isArray(dirs.body) ? dirs.body.filter((x) => x && x.type === 'dir' && /^[a-z0-9][a-z0-9_-]{0,99}$/i.test(String(x.name))).map((x) => x.name) : [];
    if (names.length === 1) conn.shared_domain = names[0];
  }
  try { saveSharedBrain(conn); } catch (err) {
    return refuse(res, err && (err.code === 'config_unreadable' || /cannot be read|unreadable/i.test(String(err.message))) ? 'config_unreadable' : 'failed');
  }
  if (!getSharedBrainEnabled()) { try { setSharedBrainEnabled(true); } catch { /* the page Team's brain offers it */ } }
  if (seat) {
    try { keepGithubUser(conn.id, token, { id: user.body.id, login }); } catch { /* asked again next time */ }
    try { await setTeamApart(`${seat.domain}/${seat.project}`, false); } catch { /* a connection counts before that choice */ }
    await tell(seat.repo);
  }
  res.json({ ok: true, connection: conn.id, login, label, repo: repoOfConn(conn), tokenKind: githubTokenKind(token) });
}));

/** Who started which project there, for somebody who may not have joined. Asks GitHub. */
async function findIn(connection) {
  const r = await teamNet.findTeamProjects(connection);
  return r.ok ? { ok: true, projects: (r.projects || []).filter((x) => x && isProjectKey(x.key)).map((x) => ({ key: x.key, name: x.name, owner: (x.owner && (cleanPersonName(x.owner.name) || x.owner.login)) || null, joined: x.joined === true })) } : r;
}
router.post('/find', gate, wrap(async (req, res) => {
  const b = bodyOf(req, res, ['connection']);
  if (!b) return;
  if (typeof b.connection !== 'string' || !githubBrains().some((c) => c.id === b.connection)) return refuse(res, 'not-joined-here');
  const r = await findIn(b.connection);
  if (!r.ok) return refuseOut(res, r);
  res.json({ ok: true, projects: r.projects });
}));

async function ownDomains() {
  const out = [];
  for (const d of await listDomains()) if (!(await isDomainReadonly(d))) out.push(d);
  return out;
}
const existingIn = async (domain, slug) => !!slug && ((await ws.listProjects(domain)).projects || []).some((p) => p.project === slug);

/** { key, name, repo, meta, conn } from a body that has an invite code, or a key and a connection. null after a refusal. */
function wanted(res, b) {
  if ((b.invite === undefined) === (b.key === undefined)) { refuse(res, 'unexpected_fields', { missing: ['invite'] }); return null; }
  if (b.invite !== undefined) {
    let meta;
    try { meta = decodeInviteToken(b.invite); } catch { refuse(res, 'invalid-key'); return null; }
    const t = teamOfInvite(meta);
    if (!t.key) { refuse(res, 'invalid-key'); return null; }
    const conn = githubBrains().find((c) => teamRepoKey(repoOfConn(c)) === teamRepoKey(meta.repo)) || null;
    return { ...t, repo: meta.repo, label: meta.name, conn };
  }
  if (!isProjectKey(b.key)) { refuse(res, 'invalid-key'); return null; }
  const conn = githubBrains().find((c) => c.id === b.connection) || null;
  if (!conn) { refuse(res, 'not-joined-here'); return null; }
  return { key: b.key, name: null, repo: repoOfConn(conn), label: conn.label, conn };
}

router.post('/join/preview', gate, wrap(async (req, res) => {
  const b = bodyOf(req, res, ['invite?', 'key?', 'connection?']);
  if (!b) return;
  const w = wanted(res, b);
  if (!w) return;
  let owner = null;
  let name = w.name;
  let seen = null;
  let r = null;
  if (w.conn) {
    r = await findIn(w.conn.id);
    const hit = r.ok ? r.projects.find((x) => x.key === w.key) : null;
    seen = r.ok ? !!hit : null;
    if (hit) { owner = hit.owner; name = hit.name || name; }
  }
  // No name because GitHub did not answer is not a wrong code.
  if (!name) return r && !r.ok ? refuseOut(res, r) : refuse(res, 'invalid-key');
  const slug = ws.slugSegment(name);
  const domains = await ownDomains();
  let existing = null;
  for (const d of domains) if (!existing && await existingIn(d, slug)) existing = `${d}/${slug}`;
  const domain = existing ? existing.split('/')[0] : domains[0] || null;
  const joined = (await ws.listTeamProjects()).find((x) => x.key === w.key && x.state === 'active') || null;
  res.json({
    ok: true, project: { key: w.key, name, owner }, brain: { label: w.label, repo: w.repo }, connected: w.conn ? w.conn.id : null, canWrite: w.conn ? w.conn.read_only !== true : null,
    // `seen`: GitHub's copy confirms this project exists. null: not asked or no answer.
    seen, steps: w.conn ? 1 : 3, domain, domains, slug, existing, joined: joined ? `${joined.domain}/${joined.project}` : null,
  });
}));

router.post('/join', gate, wrap(async (req, res) => {
  const b = bodyOf(req, res, ['invite?', 'key?', 'connection', 'name', 'domain', 'shareHandoffs', 'useExisting?']);
  if (!b) return;
  if (typeof b.shareHandoffs !== 'boolean' || (b.useExisting !== undefined && typeof b.useExisting !== 'boolean')) return refuse(res, 'unexpected_fields');
  const conn = connectionOf(res, b.connection);
  if (!conn) return;
  const w = wanted(res, b);
  if (!w) return;
  if (teamRepoKey(w.repo) !== teamRepoKey(repoOfConn(conn))) return refuse(res, 'wrong-repository');
  const who = await teamNet.teamAccount(conn.id);
  if (!who.ok) return refuseOut(res, who);
  const r = await findIn(conn.id);
  const hit = r.ok ? r.projects.find((x) => x.key === w.key) : null;
  const name = (hit && hit.name) || w.name;
  const slug = ws.slugSegment(name || '');
  if (!slug) return r.ok ? refuse(res, 'invalid-key') : refuseOut(res, r);
  const p = await projectOf(res, b.domain, slug, { exists: false });
  if (!p) return;
  const had = await existingIn(p.domain, slug);
  // A project of one's own with that name is taken only when the person said so: its agents' names would reach the team.
  if (had && b.useExisting !== true) return refuse(res, 'project-exists', { existing: `${p.domain}/${slug}` });
  const before = await ws.readTeam(p.domain, slug);
  if (!had) {
    const c = await ws.createProject(p.domain, slug, {});
    if (!c.ok) return refuseOut(res, c);
  }
  const out = await press('join', p, TR.joinTeam, { repo: repoOfConn(conn), key: w.key, me: { id: who.id, login: who.login, name: b.name }, name, ownerName: hit ? hit.owner : null, handoffs: b.shareHandoffs, expect: had ? before.version : 0 });
  if (!out.ok) {
    // Nothing was joined, so nothing is left behind: the empty project goes to the trash.
    if (!had) { try { await ws.deleteProject(p.domain, slug, { confirm: slug }); } catch { /* it stays, empty */ } }
    return refuseOut(res, out);
  }
  keepName(conn, b.name);
  const told = await tell(repoOfConn(conn));
  res.json(done(out, told, { domain: p.domain, project: slug, existing: had }));
}));

// ── in a Team project ────────────────────────────────────────────────────

/** The project of the address, and how its team stands. null after a refusal. */
async function teamOf(req, res, { write = true } = {}) {
  const p = await projectOf(res, req.params.domain, req.params.project, { write });
  if (!p) return null;
  return { p, t: await ws.readTeam(p.domain, p.project) };
}

router.get('/:domain/:project', sameSiteOnly, wrap(async (req, res) => {
  const x = await teamOf(req, res, { write: false });
  if (!x) return;
  const { t } = x;
  const status = t.view && t.on ? await teamStatusOf(t.view.repo) : null;
  const names = t.view ? await namesFor(await ws.listProjectAgents(x.p.domain, x.p.project)) : new Map();
  res.json({
    ok: true, on: t.on, state: t.state, role: t.role, version: t.version, shareHandoffs: t.share ? t.share.handoffs !== false : null, notice: t.notice || null,
    noticeItem: t.noticeItem ? { code: t.noticeItem.code, person: t.view && isPersonId(t.noticeItem.person) ? (t.view.people.find((q) => q.id === t.noticeItem.person) || {}).shown || null : null } : null,
    // After the end, the names stay for the sentence that says it.
    team: t.view ? teamFacts(t.view, { state: t.state, status, apart: readTeamApart().includes(`${x.p.domain}/${x.p.project}`), names }) : null,
    taskCounts: t.view ? t.view.counts : null,
    repo: t.view ? t.view.repo : null,
  });
}));

router.get('/:domain/:project/invitation', sameSiteOnly, wrap(async (req, res) => {
  const x = await teamOf(req, res, { write: false });
  if (!x) return;
  if (!x.t.on) return refuse(res, 'team-off');
  if (x.t.role !== 'owner') return refuse(res, 'not-owner', { ctx: ctxOf(x.t) });
  const brain = brainOfRepo(x.t.view.repo);
  const conn = brain ? getSharedBrains().find((c) => c.id === brain.id) : null;
  if (!conn) return refuse(res, 'not-joined-here');
  res.json({ ok: true, ...invitationOf(conn, { key: x.t.view.key, name: x.t.view.name, owner: x.t.view.me.name || x.t.view.me.shown }), repo: x.t.view.repo, joined: x.t.view.people.filter((q) => !q.here && q.state === 'joined').length });
}));

router.post('/:domain/:project/answer', gate, wrap(async (req, res) => {
  const b = bodyOf(req, res, ['task', 'kind', 'answer', 'text', 'agent?']);
  if (!b) return;
  // The hash of what the person READ. Never worked out here: that would accept a text nobody saw.
  if (typeof b.text !== 'string' || !SHA_RE.test(b.text)) return refuse(res, 'no-text');
  if (!TASK_RE.test(String(b.task)) || !['build', 'review'].includes(b.kind) || !['accepted', 'declined', 'given-back'].includes(b.answer)) return refuse(res, 'invalid-answer');
  if (b.agent !== undefined && b.agent !== null && typeof b.agent !== 'string') return refuse(res, 'unexpected_fields');
  const x = await teamOf(req, res);
  if (!x) return;
  const out = await TR.answerTask(x.p.domain, x.p.project, { task: b.task, kind: b.kind, answer: b.answer, text: b.text, agent: b.agent || null });
  if (!out.ok) return refuseOut(res, out, ctxOf(x.t));
  const told = out.changed === false ? { sent: false, queued: false } : await tell(repoOfTeam(x.t));
  res.json({ ok: true, changed: out.changed !== false, task: b.task, kind: b.kind, answer: b.answer, ...told });
}));

/** A press on the team record: its fields, its check, its function. */
function teamPress(route, op, fields, read, fn, { after = null, send = () => ({}) } = {}) {
  router.post(`/:domain/:project/${route}`, gate, wrap(async (req, res) => {
    const b = bodyOf(req, res, [...fields, 'expect']);
    if (!b) return;
    const input = read(b);
    if (!input) return refuse(res, 'unexpected_fields');
    const x = await teamOf(req, res);
    if (!x) return;
    const out = await press(op, x.p, fn, { ...input, expect: b.expect });
    if (!out.ok) return refuseOut(res, out, ctxOf(x.t));
    res.json(done(out, await tell(repoOfTeam(x.t), send(b)), after ? after(out, x.t, b) : {}));
  }));
}
const isOffer = (v) => Number.isInteger(v) && v > 0;
teamPress('share', 'share', ['handoffs'], (b) => (typeof b.handoffs === 'boolean' ? { handoffs: b.handoffs } : null), TR.setTeamShare);
teamPress('leave', 'leave', ['deleteSent'], (b) => (typeof b.deleteSent === 'boolean' ? { deleteSent: b.deleteSent } : null), TR.leaveTeam, { send: (b) => (b.deleteSent ? { erase: true } : {}) });
// Ignored from now on, on everyone's computers. What stays: their part of the folder on GitHub (The Curator never
// deletes another person's), and their access, which only GitHub's own page can end.
teamPress('remove', 'remove', ['person'], (b) => (isPersonId(b.person) ? { person: b.person } : null), TR.removePerson,
  { after: (out, t) => ({ stays: { partOnGitHub: true, canStillRead: true, peopleUrl: `https://github.com/${t.view.repo}/settings/access` } }) });
teamPress('stop', 'stop', [], () => ({}), TR.stopTeam);
teamPress('orchestrator', 'orchestrator', ['person', 'agent?'],
  (b) => ((b.person === null || isPersonId(b.person)) && (b.agent === undefined || b.agent === null || typeof b.agent === 'string') ? { person: b.person, agent: b.agent || undefined } : null),
  TR.offerOrchestrator, { after: (out) => (isOffer(out.offer) ? { offer: out.offer } : {}) });
teamPress('orchestrator/answer', 'orchestrator-answer', ['offer', 'answer', 'agent?'],
  (b) => (isOffer(b.offer) && ['accepted', 'declined'].includes(b.answer) && (b.agent === undefined || b.agent === null || typeof b.agent === 'string') ? { offer: b.offer, answer: b.answer, agent: b.agent || undefined } : null),
  TR.answerOrchestrator);

router.post('/:domain/:project/undo', gate, wrap(async (req, res) => {
  const b = bodyOf(req, res, ['runId']);
  if (!b) return;
  if (typeof b.runId !== 'string' || !RUN_ID_RE.test(b.runId)) return refuse(res, 'run-not-found');
  const x = await teamOf(req, res);
  if (!x) return;
  const { rows } = readRuns();
  const run = rows.find((r) => r.kind === 'team' && r.runId === b.runId && r.domain === x.p.domain && r.project === x.p.project);
  if (!run || !run.team || !Array.isArray(run.items) || !run.items[0]) return refuse(res, 'run-not-found');
  if (rows.some((r) => r.kind === 'undo' && r.undoes === b.runId && r.complete === true)) return refuse(res, 'undone');
  if (!(Date.now() - Date.parse(run.at) <= UNDO_DAYS * 24 * 60 * 60 * 1000)) return refuse(res, 'undo-expired');
  const kept = run.items[0].backup;
  let before = null;
  if (kept) {
    // Only a copy inside this run's own folder is ever read back.
    if (path.dirname(path.resolve(String(kept))) !== path.resolve(runDirFor(b.runId))) return refuse(res, 'invalid-backup');
    try { before = readFileSync(kept); } catch { return refuse(res, 'invalid-backup'); }
  }
  // `expect` is the version that press made: anything decided after it stays, and the Undo is refused.
  const out = await press('undo', x.p, TR.restoreTeam, { before, expect: run.team.version }, { undoes: b.runId });
  if (!out.ok) return refuseOut(res, out, ctxOf(x.t));
  const erase = run.team.op === 'join' && repoOfTeam(x.t) ? { erase: true } : {};
  const now = await ws.readTeam(x.p.domain, x.p.project);
  res.json(done(out, await tell(repoOfTeam(x.t) || repoOfTeam(now), erase), { on: now.on, state: now.state }));
}));

/** After a check brought something: the owner's record takes what the others answered. The app does it, never an agent. */
export async function settleAfterCheck(changed) {
  for (const c of Array.isArray(changed) ? changed : []) {
    if (c && typeof c.domain === 'string' && typeof c.project === 'string') { try { await TR.settleTeam(c.domain, c.project); } catch { /* the next check */ } }
  }
  if (Array.isArray(changed) && changed.length) invalidatePresence();
}

router.post('/:domain/:project/check', gate, wrap(async (req, res) => {
  if (!bodyOf(req, res, [])) return;
  const x = await teamOf(req, res);
  if (!x) return;
  if (!x.t.on) return refuse(res, x.t.state === 'stopped' || x.t.state === 'removed' ? x.t.state : 'team-off', { ctx: ctxOf(x.t) });
  const r = await teamNet.teamCheck(repoOfTeam(x.t), { force: true });
  if (!r.ok) return refuseOut(res, r, ctxOf(x.t));
  await settleAfterCheck([x.p]);
  const t = await ws.readTeam(x.p.domain, x.p.project);
  const status = t.view ? await teamStatusOf(t.view.repo) : null;
  res.json({ ok: true, state: t.state, changed: Array.isArray(r.changed) ? r.changed.length : 0, waiting: r.waiting || 0, held: t.view ? heldOf(t.view, status).length : 0, people: t.view ? t.view.people.filter((q) => !q.here).map((q) => arrivalOf(q, status)) : [] });
}));

/** "Not on this computer": asked once, kept on this computer only. Nothing about the Team project changes. */
router.post('/:domain/:project/apart', gate, wrap(async (req, res) => {
  if (!bodyOf(req, res, [])) return;
  const x = await teamOf(req, res, { write: false });
  if (!x) return;
  if (!x.t.on) return refuse(res, 'team-off');
  if (getGithubConnectionForRepo(repoOfTeam(x.t))) return refuse(res, 'already-connected');
  if (!(await setTeamApart(`${x.p.domain}/${x.p.project}`, true))) return refuse(res, 'failed');
  invalidatePresence();
  res.json({ ok: true });
}));

router.post('/:domain/:project/restart', gate, wrap(async (req, res) => {
  if (!bodyOf(req, res, [])) return;
  const x = await teamOf(req, res);
  if (!x) return;
  if (!x.t.on) return refuse(res, 'team-off');
  const r = await teamNet.restartTeamComputer(repoOfTeam(x.t));
  if (!r.ok) return refuseOut(res, r);
  res.json({ ok: true, ...(await tell(repoOfTeam(x.t))) });
}));

/** A file of a branch as a person reads it: its kind and place, without the project's internal key. */
function fileWire(f) {
  const m = matchTeamPath(String(f && f.path));
  if (!m) return null;
  return { path: String(f.path).replace(/^projects\/[^/]+\//, ''), kind: m.kind, ...(m.task ? { task: m.task } : {}) };
}

router.get('/:domain/:project/sent', sameSiteOnly, wrap(async (req, res) => {
  const x = await teamOf(req, res, { write: false });
  if (!x) return;
  if (x.t.state === 'none') return refuse(res, 'team-off');
  let r = await teamNet.teamSent(x.p.domain, x.p.project);
  // Before the first send: what would go, so it can be read first.
  const preview = !r.ok || !r.sentAt;
  if (preview) r = await ws.teamPreview(x.p.domain, x.p.project);
  if (!r.ok) return refuseOut(res, r);
  res.json({ ok: true, preview, sentAt: preview ? null : r.sentAt, files: r.files.map((f) => ({ ...fileWire(f), text: f.text, at: preview ? null : r.sentAt })).filter((f) => f.path) });
}));

/** The held change an address names, on this project only. null after a refusal. */
async function heldFor(req, res, write) {
  const x = await teamOf(req, res, { write });
  if (!x) return null;
  const who = parseHeldId(req.params.id);
  const status = x.t.on ? await teamStatusOf(x.t.view.repo) : null;
  const row = who && x.t.on ? heldOf(x.t.view, status).find((h) => h.id === req.params.id) : null;
  if (!row) { refuse(res, 'no-change', { ctx: ctxOf(x.t) }); return null; }
  return { ...x, who, row };
}

router.get('/:domain/:project/held/:id', sameSiteOnly, wrap(async (req, res) => {
  const x = await heldFor(req, res, false);
  if (!x) return;
  const r = await teamNet.heldChange({ repo: x.t.view.repo, person: x.who.person, computer: x.who.computer });
  if (!r.ok) return refuseOut(res, r, ctxOf(x.t));
  // Other Team projects of that person in the same repository are not this screen's.
  const mine = (f) => { const m = matchTeamPath(String(f.path)); return !!m && (!m.key || m.key === x.t.view.key); };
  const files = (r.files || []).filter(mine);
  res.json({
    ok: true, id: x.row.id, commit: r.commit, at: r.at || x.row.at,
    person: x.row.name, pushedBy: { login: r.by && /^[A-Za-z0-9-]{1,39}$/.test(String(r.by.login)) ? r.by.login : null, name: x.row.by },
    // `before` is what the person themself sent; `after` is what the other account put there.
    files: files.map((f) => ({ ...fileWire(f), before: f.before ?? null, after: f.after ?? null })),
    otherProjects: files.length < (r.files || []).length,
  });
}));

router.post('/:domain/:project/held/:id', gate, wrap(async (req, res) => {
  const b = bodyOf(req, res, ['use', 'commit']);
  if (!b) return;
  if (typeof b.use !== 'boolean' || typeof b.commit !== 'string' || !COMMIT_RE.test(b.commit)) return refuse(res, 'unexpected_fields');
  const x = await heldFor(req, res, true);
  if (!x) return;
  const r = await teamNet.decideHeld({ repo: x.t.view.repo, person: x.who.person, computer: x.who.computer, commit: b.commit, use: b.use });
  if (!r.ok) return refuseOut(res, r, ctxOf(x.t));
  if (b.use) await settleAfterCheck([x.p]);
  invalidatePresence();
  res.json({ ok: true, used: b.use });
}));

export default router;
