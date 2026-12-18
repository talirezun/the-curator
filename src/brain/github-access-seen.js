/**
 * src/brain/github-access-seen.js — v4.20.0 (F66): what GitHub last said about
 * each saved token, as KEPT on this computer.
 *
 * NO NETWORK HERE. The one module that asks is github-access.js, and only for a
 * person who looks or saves.
 *
 *   · one file in the user-data folder (paths.js getGithubAccessSeenPath), 0600,
 *     OUTSIDE domains/ and never synced; lost, it costs one more question;
 *   · NO PART OF A TOKEN in it. An answer belongs to one exact token, so it is
 *     kept under a keyed digest (a random salt made for this file), which names
 *     nothing and cannot be turned back. A replaced token finds no old answer;
 *   · it holds account and repository names, yes or no, and times. Never a word
 *     of GitHub's.
 */
import { readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createHmac, randomBytes } from 'node:crypto';
import path from 'node:path';
import { getGithubAccessSeenPath } from './paths.js';
import { writeFileAtomic } from './atomic-write.js';

const REPO_RE = /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9._-]{1,100}$/;
const LOGIN_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/;
const ID_RE = /^[0-9a-f]{24}$/;
const MAX_TOKENS = 60;
const MAX_REPOS = 200;
const isoOr = (v) => (typeof v === 'string' && v.length < 40 && Number.isFinite(Date.parse(v)) ? v : null);

function entryOf(e) {
  if (!e || typeof e !== 'object' || !isoOr(e.checkedAt)) return null;
  const repos = {};
  for (const [r, f] of Object.entries(e.repos && typeof e.repos === 'object' ? e.repos : {}).slice(0, MAX_REPOS)) {
    if (REPO_RE.test(r) && f && typeof f.opens === 'boolean') repos[r] = { opens: f.opens, ...(typeof f.push === 'boolean' ? { push: f.push } : {}) };
  }
  return {
    checkedAt: e.checkedAt, refused: e.refused === true, account: typeof e.account === 'string' && LOGIN_RE.test(e.account) ? e.account : null,
    endsAt: isoOr(e.endsAt), ...(e.noEnd === true && !isoOr(e.endsAt) ? { noEnd: true } : {}), ...(e.allRepos === true ? { allRepos: true } : {}), repos,
  };
}

function readFile() {
  try {
    const j = JSON.parse(readFileSync(getGithubAccessSeenPath(), 'utf8'));
    if (j && j.v === 1 && /^[0-9a-f]{32}$/.test(j.salt) && j.tokens && typeof j.tokens === 'object') {
      const tokens = new Map();
      for (const [id, e] of Object.entries(j.tokens)) { const x = ID_RE.test(id) ? entryOf(e) : null; if (x) tokens.set(id, x); }
      const owners = new Map(Object.entries(j.owners && typeof j.owners === 'object' ? j.owners : {}).filter(([o, k]) => LOGIN_RE.test(o) && (k === 'person' || k === 'organization')));
      return { salt: j.salt, tokens, owners };
    }
  } catch { /* nothing kept */ }
  return { salt: null, tokens: new Map(), owners: new Map() };
}
const idOf = (salt, token) => createHmac('sha256', salt).update(token).digest('hex').slice(0, 24);

/** The kept answers of one moment: `seen(token)` → entry | null, `owner(login)` → 'person' | 'organization' | null. Never throws. */
export function readSeen() {
  const f = readFile();
  return {
    of: (token) => (f.salt && typeof token === 'string' && token ? f.tokens.get(idOf(f.salt, token.trim())) || null : null),
    owner: (login) => f.owners.get(String(login || '').toLowerCase()) || null,
  };
}

let _chain = Promise.resolve();
/**
 * Keep what GitHub said about `token` (github-access.js, and the two places that
 * hear a refusal while doing something else). Repositories not asked this time
 * keep their last answer. `owner`: { login, kind } of a public question.
 */
export function keepSeen(token, said, owner = null, now = Date.now()) {
  const run = async () => {
    const f = readFile();
    const salt = f.salt || randomBytes(16).toString('hex');
    if (typeof token === 'string' && token && said) {
      const id = idOf(salt, token.trim());
      const was = f.tokens.get(id);
      const e = entryOf({
        checkedAt: new Date(now).toISOString(), refused: said.refused === true,
        account: said.account || (was && was.account), endsAt: said.endsAt || (said.noEnd ? null : was && was.endsAt),
        // L4: GitHub named no end for this token (a fact of the token, kept like its end).
        noEnd: said.endsAt ? false : said.noEnd === true || !!(was && was.noEnd),
        allRepos: said.refused ? !!(was && was.allRepos) : said.allRepos === true || (said.allRepos === undefined && !!(was && was.allRepos)),
        repos: { ...(was ? was.repos : {}), ...(said.repos || {}) },
      });
      f.tokens.delete(id);   // the newest last: the oldest falls out at the cap
      if (e) f.tokens.set(id, e);
    }
    if (owner && LOGIN_RE.test(String(owner.login)) && (owner.kind === 'person' || owner.kind === 'organization')) f.owners.set(owner.login.toLowerCase(), owner.kind);
    const file = getGithubAccessSeenPath();
    await mkdir(path.dirname(file), { recursive: true });
    await writeFileAtomic(file, JSON.stringify({ v: 1, salt, tokens: Object.fromEntries([...f.tokens].slice(-MAX_TOKENS)), owners: Object.fromEntries([...f.owners].slice(-MAX_REPOS)) }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  };
  const p = _chain.then(run, run);
  _chain = p.catch(() => {});
  return p;
}
