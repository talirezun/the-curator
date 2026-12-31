/**
 * src/routes/setup-instructions-all.js — v4.17.1 (owner decision R4/A30, B5/B6).
 *
 * ONE PRESS FOR EVERY PROJECT ON THIS COMPUTER. The Curator's section in a
 * project's CLAUDE.md / AGENTS.md is now the short, stable section
 * (agent-instructions.js SECTION_TEMPLATE); every earlier text the app ever
 * wrote is recognised (setup-check.js classifySection) and replaced here, for
 * all projects with a folder on this computer at once:
 *
 *   POST /api/setup/instructions-all/plan   {choices?}  → the preview: per
 *        project, per file, what changes and why not; a token bound to it
 *   POST /api/setup/instructions-all/apply  {token}     → re-planned from disk
 *        under the installer's lock; anything that moved since the preview is
 *        refused; ONE run (one run id, one Undo through
 *        /api/setup/connect/undo-plan + /undo, 30 days); a copy of each file
 *        first. Then ONE summary: "N projects have changes to commit", with a
 *        prompt for an agent to commit them (B6). The app never commits.
 *
 * WHAT IS CHANGED, AND WHAT IS LEFT (by default):
 *   an earlier Curator section          → updated; words the person added
 *                                          inside it are KEPT, after the short
 *                                          section, and shown in the preview
 *                                          (v4.17.1, review M1)
 *   the person's own working-state text → left; "Replace" is a choice only for
 *                                          a section under its own heading
 *   a team's repository (its origin's
 *     owner is not the owner of your
 *     Backup repository), tracked file  → left: a tracked file reaches the
 *                                          whole team and cannot be kept on this
 *                                          computer only — said, and a choice
 *   no origin, or no Backup to compare
 *     with (owner unknown)              → yours: updated (review M2: only an
 *                                          origin owner that clearly differs
 *                                          from your Backup's owner is a team)
 *   a link to another instruction file  → said as that file (B2), written once
 *   no Curator section at all           → not part of this press (Setup's
 *                                          per-project flow adds one)
 *
 * Nothing here runs git with a write, fetches, or commits; the repository's
 * owner is read from the folder's own .git/config (no spawn).
 */
import express from 'express';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { getDomainsDir, getProjectRepos } from '../brain/config.js';
import * as workingState from '../brain/working-state.js';
import { gitFacts as defaultGitFacts } from '../brain/git-facts.js';
import { vetRepo, planSection, planMarker } from '../brain/setup-install/section-write.js';
import { decodeUtf8, defaultIO, hasBom, readExact } from '../brain/setup-install/common.js';
import { findImportedInstructions } from '../brain/setup-check.js';
import { applyItems } from '../brain/setup-install/execute.js';
import { installHome, installPlatform, newToken, TOKEN_RE, TOKEN_TTL_MS } from '../brain/mcp-install.js';
import { gate, fail, installerCtx, undoAnswer } from './setup-connect.js';
import { readTeamLeft, addTeamLeft } from '../brain/team-choices.js';
import { commitPrompt } from '../public/next/views/setup/left.js';

const router = express.Router();

export const FILES = Object.freeze(['CLAUDE.md', 'AGENTS.md']);
/** v4.21.0 (F6): the project file, written by this press only beside a section that named the project's old name. */
const MARKER = '.curator-project';
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

// ── Seams (tests) ───────────────────────────────────────────────────────────
let _deps = {};
/** TEST-ONLY: {repos, listed, gitFacts, backupOwner, io, platform, home, domainsDir, ctx, ambiguous, refresh}. */
export function __setDepsForTest(d) { _deps = d && typeof d === 'object' ? d : {}; }
const dep = (k) => _deps[k];

// ── Who owns a repository ───────────────────────────────────────────────────

/** `owner` of a GitHub-style URL (https or git@host:owner/repo), lowercased; null when unreadable. */
export function ownerOfUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return null;
  let u = url.trim().replace(/^git@([^:]+):/, 'https://$1/').replace(/^ssh:\/\//, 'https://').replace(/^[a-z+]+:\/\//i, '');
  u = u.replace(/^[^@/]*@/, '');
  const seg = u.split('/').filter(Boolean);
  return seg.length >= 3 ? seg[1].toLowerCase() : null;
}

/** The `origin` URL from the folder's own git config (no spawn; a worktree's `.git` file followed). */
export function originUrlOf(repo) {
  try {
    let gitDir = path.join(repo, '.git');
    const st = statSync(gitDir);
    if (st.isFile()) {
      const m = /^gitdir:\s*(.+)\s*$/m.exec(readFileSync(gitDir, 'utf8'));
      if (!m) return null;
      gitDir = path.resolve(repo, m[1].trim());
      // A worktree's config is the common dir's.
      try { const common = readFileSync(path.join(gitDir, 'commondir'), 'utf8').trim(); if (common) gitDir = path.resolve(gitDir, common); } catch { /* not a worktree */ }
    }
    const cfg = readFileSync(path.join(gitDir, 'config'), 'utf8').slice(0, 256 * 1024);
    let inOrigin = false;
    for (const line of cfg.split(/\r?\n/)) {
      const h = /^\s*\[\s*remote\s+"([^"]*)"\s*\]\s*$/.exec(line);
      if (h) { inOrigin = h[1] === 'origin'; continue; }
      if (/^\s*\[/.test(line)) { inOrigin = false; continue; }
      const kv = /^\s*url\s*=\s*(.+?)\s*$/.exec(line);
      if (inOrigin && kv) return kv[1];
    }
    return null;
  } catch { return null; }
}

/** Your GitHub owner: the owner of the Backup repository, or null (no Backup). */
async function backupOwner() {
  if (_deps.backupOwner !== undefined) return _deps.backupOwner;
  try {
    // The settings file only: never a status reading (git children), so a
    // plan or an apply right after a write never waits on one (review M4).
    const { backupRepoUrl } = await import('../brain/sync.js');
    const url = await backupRepoUrl();
    return url ? ownerOfUrl(url) : null;
  } catch { return null; }
}

/**
 * Whose repository: 'team' ONLY when its origin's owner clearly differs from
 * the owner of your Backup repository; 'yours' otherwise — the same owner, no
 * origin at all (it cannot reach a team), or no Backup to compare with
 * (v4.17.1, review M2: an owner the app cannot place is never said to be a
 * team's); 'none' (not a git repository). Pure.
 */
export function repoOwnership({ originOwner, yourOwner, isRepo }) {
  if (!isRepo) return 'none';
  return originOwner && yourOwner && originOwner !== yourOwner ? 'team' : 'yours';
}

// ── The plan ────────────────────────────────────────────────────────────────

const W = Object.freeze({
  update: { simple: 'An earlier Curator section. It becomes the short section.', pro: 'Earlier composition (‹id›) → the short section (SECTION_TEMPLATE).' },
  current: { simple: 'Up to date.', pro: 'The short section is current.' },
  leadCurrent: { simple: 'Points to ‹f› — up to date.', pro: 'Imports ‹f› (up to date).' },
  link: { simple: 'A link to ‹f›, so it gets the same section.', pro: 'Symbolic link to ‹f› in the same folder: written through its target once.' },
  linkOutside: { simple: 'A link to a file outside this project. The Curator does not write through it.', pro: 'Symbolic link whose target is outside the project folder (symlink_outside).' },
  custom: { simple: 'Your own working-state section, not written by The Curator. It stays as it is.', pro: 'Custom working-state text (block_custom): left unless replaced.' },
  customReplaceable: { simple: 'Your own working-state section, not written by The Curator. It stays as it is, unless you choose to replace it with The Curator’s short section.', pro: 'Custom section under its own heading (block_custom, replaceable).' },
  team: { simple: 'This file is in your team’s repository. Changing it changes it for everyone once it is committed, and a file already in the repository cannot be kept on this computer only. The Curator leaves it unless you choose Update.', pro: 'Tracked in a repository whose origin owner (‹o›) is not your Backup owner: left by default (team_tracked).' },
  noSection: { simple: 'No Curator section. Add one from this project in Setup.', pro: 'No section: not part of the update (add it in the per-project flow).' },
  refused: { simple: 'Can’t be changed here: ‹r›.', pro: 'Refused: ‹r›.' },
  marker: { simple: 'Its project file says the old name ‹a›. It becomes ‹b›, with the section.', pro: '.curator-project: ‹a› → ‹b› (former name).' },
});
const fillW = (w, map) => ({ simple: Object.entries(map).reduce((t, [k, v]) => t.split(k).join(v), w.simple), pro: Object.entries(map).reduce((t, [k, v]) => t.split(k).join(v), w.pro) });

const REFUSAL_WORDS = Object.freeze({
  block_twice: 'it has two Curator sections',
  block_wrong_project: 'its section names another project',
  outside_changed: 'the update would change text outside the section',
  block_cap: 'the section would be past what the agent harness reads',
  unreadable_text: 'it is not text The Curator can read',
  too_large: 'it is too large',
  unopenable: 'it could not be opened',
  read_only: 'it is read-only',
  not_regular: 'it is not a file',
});

/**
 * Words the person added inside the old section are KEPT by the update (after
 * the short section, section-write.js) and named here, in both layouts (never
 * Pro-only; review M1).
 */
function withAdditions(w, additions) {
  if (!Array.isArray(additions) || !additions.length) return w;
  const list = additions.slice(0, 3).map((a) => `“${a.text}”`).join(', ') + (additions.length > 3 ? ` and ${additions.length - 3} more` : '');
  const neg = additions.some((a) => a.negation) ? ' One of them says not or never: check it is still true.' : '';
  return { simple: `${w.simple} Words you added to the old section stay in the file, after the short section: ${list}.${neg}`, pro: `${w.pro} Added words kept after the section: ${list}.${neg}` };
}

function keyOf(domain, project, file) { return `${domain}/${project}/${file}`; }

/**
 * Plan every project with a folder on this computer. `choices` maps
 * "domain/project/FILE" → 'update' | 'keep' | 'replace'. Returns
 * {projects, items, fingerprint} — `items` are installer items ready for
 * applyItems (only the writes the choices leave in).
 */
export async function planAll(choices = {}) {
  const io = dep('io') || defaultIO();
  const platform = dep('platform') || installPlatform();
  const home = dep('home') || installHome();
  let domainsDir = dep('domainsDir') || null;
  if (!domainsDir) { try { domainsDir = getDomainsDir(); } catch { domainsDir = null; } }
  const repos = dep('repos') || getProjectRepos();
  const listed = dep('listed') || workingState.projectIsListed, layouts = new Map();   // one look per domain and plan
  const facts = dep('gitFacts') || defaultGitFacts;
  const yourOwner = await backupOwner();
  let ambiguous = dep('ambiguous') || null;
  if (!ambiguous) { try { ambiguous = await workingState.ambiguousProjectNames(); } catch { ambiguous = new Map(); } }
  const projects = [];
  const items = [];
  // One folder, one pass: two projects sharing a folder are planned once each, but a file is written once.
  const claimed = new Set();
  for (const key of Object.keys(repos).sort()) {
    const [domain, project] = key.split('/');
    if (!domain || !project) continue;
    // v4.21.0 (F2): a folder kept for a project that is not here (deleted, in the Trash) is never planned or written.
    if (!await listed(domain, project, layouts)) continue;
    const v = vetRepo(repos[key], { io, platform, home, domainsDir });
    const row = { domain, project, folder: path.basename(String(repos[key] || '')), files: [], ownership: 'none' };
    if (!v.ok) { row.skipped = v.reason; projects.push(row); continue; }
    const domainNeeded = ((ambiguous.get && ambiguous.get(project)) || []).length > 1;
    // v4.21.0 (resource gate): the plan reads only tracked/ignored/untracked, never a date, so it asks
    // no `git log` per file (the project file joined the names here and cost one per repository).
    const g = await facts(v.repo, [...FILES, MARKER], { dates: false }).catch(() => ({ ok: false }));
    const isRepo = !!(g && g.ok);
    const originOwner = isRepo ? ownerOfUrl(originUrlOf(v.real || v.repo) || '') : null;
    row.ownership = repoOwnership({ originOwner, yourOwner, isRepo });
    for (const name of FILES) {
      const file = path.join(v.repo, name);
      const k = keyOf(domain, project, name);
      const gf = isRepo && g.files ? g.files[name] || null : null;
      const git = gf ? { tracked: !!gf.tracked, ignored: !!gf.ignored, untracked: !!gf.untracked } : null;
      const cur = readExact(file, io, { platform });
      if (cur.state === 'missing') continue;
      if (cur.state === 'cant-read' && cur.reason === 'symlink') {
        // B2: the installer's own answer (planSection `via_link`), so this
        // one-press route and the per-project plan say the same of a link.
        const ls = planSection({ file, domain, project, domainNeeded, io, platform, repo: v.real || v.repo });
        row.files.push(ls.reason === 'via_link'
          ? { name, state: 'link', linkTo: ls.linkTo, choice: null, words: fillW(W.link, { '‹f›': ls.linkTo }) }
          : { name, state: 'refused', reason: 'symlink_outside', choice: null, words: W.linkOutside });
        continue;
      }
      const s = planSection({ file, domain, project, domainNeeded, io, platform, replaceCustom: choices[k] === 'replace' });
      const f = { name, git };
      if (s.reason === 'block_custom') {
        Object.assign(f, { state: 'custom', replaceable: s.replaceable === true, choices: s.replaceable ? ['keep', 'replace'] : [], choice: 'keep', words: s.replaceable ? W.customReplaceable : W.custom });
      } else if (s.action === 'none') Object.assign(f, { state: 'current', choice: null, words: W.current });
      else if (s.action === 'add') {
        const text = name === 'CLAUDE.md' && cur.state === 'ok' ? decodeUtf8(hasBom(cur.bytes) ? cur.bytes.subarray(3) : cur.bytes) : null;
        const imp = text !== null ? findImportedInstructions(v.repo, text, { domain, project, domainNeeded }) : null;
        // Only a led-to file that really holds the current section reads as up to date.
        if (imp && imp.current && !imp.wrongProject) {
          Object.assign(f, { state: 'current', importedFrom: imp.importedName, choice: null, words: fillW(W.leadCurrent, { '‹f›': imp.importedName }) });
        } else {
          Object.assign(f, { state: 'no-section', choice: null, words: W.noSection });
        }
      }
      else if (s.action === 'refuse') {
        Object.assign(f, { state: 'refused', reason: s.reason, choice: null, words: fillW(W.refused, { '‹r›': REFUSAL_WORDS[s.reason] || s.reason }) });
      } else {
        // An update (or a chosen replacement).
        const teamLeft = git && git.tracked && row.ownership === 'team';
        const replaced = s.replacesCustom === true;
        const def = replaced ? 'replace' : (teamLeft ? 'keep' : 'update');
        const choice = choices[k] && ['update', 'keep', 'replace'].includes(choices[k]) ? choices[k] : def;
        Object.assign(f, {
          state: replaced ? 'custom' : 'older',
          ...(replaced ? { replaceable: true } : {}),
          choices: replaced ? ['keep', 'replace'] : ['update', 'keep'],
          default: def, choice,
          ...(s.additions ? { additions: s.additions } : {}),
          ...(teamLeft ? { left: 'team_tracked' } : {}),
          ...(s.renamed ? { renamed: true } : {}),
          words: withAdditions(replaced ? W.customReplaceable : teamLeft ? fillW(W.team, { '‹o›': originOwner || '' }) : fillW(W.update, { '‹id›': s.replaces || '' }), s.additions),
          diff: s.diff ? { before: s.diff.before, after: s.diff.after } : null,
        });
        const real = (() => { try { return (io.realpathNative || io.realpath)(file); } catch { return file; } })();
        if ((choice === 'update' || choice === 'replace') && !claimed.has(real)) {
          claimed.add(real);
          items.push({
            id: `instructions:${domain}/${project}:${name}`, part: 'instructions', method: 'section-write', action: 'update',
            harness: 'custom', harnesses: [], file, fileName: name, display: `${row.folder}/${name}`, basis: s.basis,
            words: { simple: `Update The Curator’s section in ${name} (${project})`, pro: `${file}: ${s.replaces || 'section'} → the short section` },
            _range: s._range, _insert: s._insert, _next: s._next,
          });
          f.writes = true;
        }
      }
      row.files.push(f);
    }
    // v4.21.0 (F6): a section rewritten from the project's old name takes the project file with it in the SAME run,
    // so the folder never disagrees with itself and ONE commit request names all of it (the installer's own planMarker).
    if (row.files.some((f) => f.writes && f.renamed)) {
      const file = path.join(v.repo, MARKER);
      const mk = planMarker({ file, domain, project, io, platform });
      if (mk.action === 'update') {
        const gf = isRepo && g.files ? g.files[MARKER] || null : null;
        row.files.push({ name: MARKER, git: gf ? { tracked: !!gf.tracked, ignored: !!gf.ignored, untracked: !!gf.untracked } : null, state: 'older', choice: 'update', choices: [], default: 'update',
          words: fillW(W.marker, { '‹a›': mk.diff.before, '‹b›': mk.diff.after }), diff: { before: mk.diff.before, after: mk.diff.after }, writes: true });
        items.push({
          id: `instructions:${domain}/${project}:${MARKER}`, part: 'marker', method: 'section-write', action: 'update',
          harness: 'custom', harnesses: [], file, fileName: MARKER, display: `${row.folder}/${MARKER}`, basis: mk.basis,
          words: { simple: `Write the project’s new name in .curator-project (${project})`, pro: `${file}: ${mk.diff.before} → ${mk.diff.after}` },
          _next: mk._next,
        });
      }
    }
    projects.push(row);
  }
  const fingerprint = createHash('sha256').update(JSON.stringify(items.map((it) => [it.id, it.file, it.basis, it._next ? createHash('sha256').update(it._next).digest('hex') : null]))).digest('hex');
  return { projects, items, fingerprint };
}

/** The preview's words: how many files change in how many projects, and what is left. Pure. */
export function planSummary(projects) {
  const writing = projects.filter((p) => p.files.some((f) => f.writes));
  const nFiles = projects.reduce((n, p) => n + p.files.filter((f) => f.writes).length, 0);
  const left = projects.reduce((n, p) => n + p.files.filter((f) => f.choice === 'keep' && (f.state === 'older' || f.state === 'custom')).length, 0);
  const current = projects.reduce((n, p) => n + p.files.filter((f) => f.state === 'current').length, 0);
  const parts = [];
  parts.push(nFiles ? `The Curator updates ${nFiles} file${nFiles === 1 ? '' : 's'} in ${writing.length} project${writing.length === 1 ? '' : 's'} to the short section.` : 'Nothing to update.');
  if (left) parts.push(`${left} ${left === 1 ? 'is' : 'are'} left as ${left === 1 ? 'it is' : 'they are'} (each says why).`);
  if (current) parts.push(`${current} already up to date.`);
  return {
    simple: parts.join(' '),
    pro: `${nFiles} file(s) in ${writing.length} project(s) → SECTION_TEMPLATE; ${left} left; ${current} current.`,
    files: nFiles, projects: writing.length, left, current,
  };
}

/**
 * B6 — after an apply: ONE line for the whole computer, never one per file.
 * Only a changed file git already TRACKS is a change to commit (v4.17.1,
 * review M3): this route never creates a file, so an untracked one is a file
 * the person had and chose not to commit — never listed, in any repository;
 * a git-ignored one stays on this computer by the person's own choice. Pure.
 */
export function commitSummary(projects, results) {
  const changed = new Set((results || []).filter((r) => r && (r.outcome === 'written' || r.outcome === 'created')).map((r) => r.id));
  const toCommit = [];
  for (const p of projects) {
    const files = p.files.filter((f) => changed.has(`instructions:${p.domain}/${p.project}:${f.name}`) && f.git && f.git.tracked === true && !f.git.ignored);
    if (files.length) toCommit.push({ project: p.project, domain: p.domain, folder: p.folder, files: files.map((f) => f.name) });
  }
  const n = toCommit.length;
  if (!n) return null;
  return {
    count: n,
    projects: toCommit,
    words: { simple: `${n} project${n === 1 ? ' has' : 's have'} changes to commit`, pro: `${n} repositor${n === 1 ? 'y has' : 'ies have'} an updated CLAUDE.md / AGENTS.md not committed yet.` },
    action: 'Let my agent commit them',
    prompt: commitPrompt(toCommit),
  };
}

// ── Tokens (one preview, one apply) ─────────────────────────────────────────
const tokens = new Map();
function issue(rec) {
  const now = Date.now();
  for (const [t, v] of tokens) if (v.expiresAt <= now) tokens.delete(t);
  while (tokens.size >= 16) tokens.delete(tokens.keys().next().value);
  const token = newToken();
  tokens.set(token, { ...rec, expiresAt: now + TOKEN_TTL_MS });
  return token;
}
function take(token) {
  const rec = tokens.get(token);
  if (!rec) return { code: 'token_invalid' };
  tokens.delete(token);
  if (rec.expiresAt <= Date.now()) return { code: 'token_expired' };
  return { rec };
}

/** `{choices}` checked: keys "domain/project/FILE", values update|keep|replace. */
function validateChoices(body) {
  if (body === undefined || body === null) return { choices: {} };
  if (!isPlainObject(body)) return { error: 'The request must be an object.' };
  const extra = Object.keys(body).filter((k) => k !== 'choices');
  if (extra.length) return { error: `Unexpected field: ${extra[0]}.` };
  const c = body.choices === undefined ? {} : body.choices;
  if (!isPlainObject(c)) return { error: 'choices must be an object.' };
  const out = {};
  for (const [k, v] of Object.entries(c)) {
    const m = /^([a-z0-9][a-z0-9._-]{0,99})\/([a-z0-9][a-z0-9._-]{0,99})\/(CLAUDE\.md|AGENTS\.md)$/i.exec(k);
    if (!m || !['update', 'keep', 'replace'].includes(v)) return { error: `choices: ${String(k).slice(0, 80)} is not a usable choice.` };
    out[k] = v;
  }
  if (Object.keys(out).length > 400) return { error: 'choices: too many.' };
  return { choices: out };
}

const publicProjects = (projects) => projects.map((p) => ({ ...p, files: p.files.map((f) => { const { writes, ...rest } = f; return { ...rest, ...(writes ? { writes: true } : {}) }; }) }));

/**
 * (R2, v4.17.1) Is this request the PREVIEW (POST …/plan)? It reads the
 * folders and writes nothing (no file, no git write, no setting; only a token
 * in this process's memory), so server.js does not count it as a write that
 * drops the kept git readings. Exact path only. Pure.
 */
export function isReadOnlyPlanRequest(method, pathUnderApi) {
  return method === 'POST' && pathUnderApi === '/setup/instructions-all/plan';
}

router.post('/plan', gate, async (req, res) => {
  const v = validateChoices(req.body && Object.keys(req.body).length ? req.body : null);
  if (v.error) return res.status(400).json({ ok: false, reason: 'bad_request', error: v.error });
  let plan;
  try { plan = await planAll(v.choices); } catch (e) { return fail(res, 500, 'plan_failed', { error: e && e.message }); }
  const summary = planSummary(plan.projects);
  const token = plan.items.length ? issue({ choices: v.choices, fp: plan.fingerprint }) : null;
  res.json({
    ok: true, token, projects: publicProjects(plan.projects), summary,
    backupWords: plan.items.length ? 'A copy of each file is kept first. One Undo puts them all back, for 30 days.' : null,
    repoWords: plan.items.length ? 'The Curator changes the files; it never commits them.' : null,
  });
});

router.post('/apply', gate, async (req, res) => {
  const b = req.body;
  if (!isPlainObject(b) || Object.keys(b).length !== 1 || typeof b.token !== 'string' || !TOKEN_RE.test(b.token)) {
    return res.status(400).json({ ok: false, reason: 'bad_request', error: 'The request body must be {token}.' });
  }
  const t = take(b.token);
  if (t.code) return fail(res, 409, t.code);
  let projects = null;
  let changed = false;
  let out;
  try {
    out = await applyItems(async () => {
      // Re-planned from disk UNDER the lock: what the person was shown, or nothing.
      const fresh = await planAll(t.rec.choices);
      projects = fresh.projects;
      if (fresh.fingerprint !== t.rec.fp) { changed = true; return null; }
      return fresh.items;
    }, { ...installerCtx(), platform: dep('platform') || installPlatform(), home: dep('home') || installHome(), ...(dep('ctx') || {}) }, { kind: 'instructions', all: true });
  } catch (e) { return fail(res, 500, 'apply_failed', { error: e && e.message }); }
  if (changed) return fail(res, 409, 'plan_changed');
  if (!out.ok) return fail(res, 409, out.reason === 'busy' ? 'busy' : 'apply_failed');
  const results = out.results.map((r) => ({ id: r.id, outcome: r.outcome, reason: r.reason || null, display: r.display || null, backedUp: !!r.backup, words: r.words }));
  // Each touched project's needs are re-checked in the ONE needs summary.
  const refresh = dep('refresh') || (async (d, p) => { try { const { refreshNeedsOf } = await import('./setup.js'); await refreshNeedsOf(d, p); } catch { /* next run */ } });
  for (const p of projects || []) if (p.files.some((f) => f.writes)) await refresh(p.domain, p.project);
  const undo = out.runId ? await (dep('undoAnswer') || undoAnswer)(out.runId) : { ok: false, words: null };
  res.json({
    ok: true, runId: out.runId, results,
    commit: commitSummary(projects || [], out.results),
    undoWords: undo.ok ? { simple: 'One Undo puts every file back, for 30 days.', pro: `Run ${out.runId}: Undo restores the copies, for 30 days, on this computer.` } : null,
    noUndoWords: undo.words || null,
  });
});

// ── The team choice, kept on this computer (v4.17.1) ───────────────────────
//   GET  /api/setup/instructions-all/team-left          → {ok, left: ["domain/project", …]}
//   POST /api/setup/instructions-all/team-left {keys}   → {ok, left, refused}
// "Leave it as it is" settles a team project for good ON THIS COMPUTER: kept
// in the user-data folder (brain/team-choices.js, its one writer, atomic, only
// added to), never in domains/, never synced. The browser's older
// localStorage list is sent here once (views/setup/wire.js) — the migration.
router.get('/team-left', (_req, res) => {
  res.json({ ok: true, left: readTeamLeft() });
});
router.post('/team-left', gate, async (req, res) => {
  const b = req.body;
  if (!isPlainObject(b) || Object.keys(b).length !== 1 || !Array.isArray(b.keys) || b.keys.length > 500) {
    return res.status(400).json({ ok: false, reason: 'bad_request', error: 'The request body must be {keys: ["domain/project", …]}.' });
  }
  try {
    const r = await addTeamLeft(b.keys);
    res.json({ ok: true, left: r.left, refused: r.refused });
  } catch (e) { fail(res, 500, 'save_failed', { error: e && e.message }); }
});

export default router;
