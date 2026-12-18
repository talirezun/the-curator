/**
 * src/brain/github-write-check.js — v4.20.0 (L2): MAY THIS TOKEN WRITE TO
 * THIS REPOSITORY? The one answer for every place that needs a token that
 * writes (Setup's GitHub access step and Connect Backup, Backup's Replace
 * token, a Shared Brain's token check and Replace token, a Team connect).
 *
 * WHY NOT `permissions.push`. GET /repos/{owner}/{repo} answers with the
 * PERSON's role in the repository. A fine-grained token is "further limited by
 * any scopes or permissions granted to the token" (docs.github.com, Managing
 * your personal access tokens), and that limit is not in the answer: the owner
 * proved it live on 2026-12-18 (LIVE-TOKENS check 2), a token with Contents:
 * Read-only on his own backup repository read `permissions.push: true`.
 * `push: false` stays a true "cannot write" (a token never has more than its
 * person); only `true` needs this check.
 *
 * THE CHECK is the first request of every `git push` over HTTPS, and nothing
 * after it: GET https://github.com/{owner}/{repo}.git/info/refs?service=git-receive-pack
 * with the token as the password. GitHub decides there whether the credential
 * may push (git's smart HTTP protocol; a fine-grained token without Contents:
 * Read and write is refused with 403 "Write access to repository not
 * granted."). It sends no object and moves no branch, so it changes nothing in
 * the repository, works on an empty repository, and is the same for classic
 * and fine-grained tokens and for an organization's repositories. Measured
 * 2026-12-18 without a token: this address answers 401 even for a public
 * repository, while the same address for git-upload-pack answers 200, so it is
 * the write door and not the read one.
 *
 *   → 'yes'      200 with git's receive-pack advertisement
 *   → 'no'       403 or 404: GitHub refuses this token a push there
 *   → 'unknown'  anything else, no answer, a time-out: "could not check, try
 *                again", NEVER "can write"
 *
 * The token goes to github.com (or the suites' loopback stand-in, see
 * testGithubApiBase) and nowhere else; no redirect off that origin is followed.
 * It is in no return value, error or log. No process is started.
 */
import { testGithubApiBase } from './sharedbrain-storage-factory.js';
import { isValidOwner, isValidRepo } from './github-read-client.js';

export const GITHUB_WEB = 'https://github.com';
export const WRITE_CHECK_TIMEOUT_MS = 8000;
const MAX_HOPS = 3;
const ADVERT = 'application/x-git-receive-pack-advertisement';

/** The address of the check. Pure. */
export function writeCheckUrl(owner, repo, base = null) {
  base = base || testGithubApiBase() || GITHUB_WEB;
  return `${base}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}.git/info/refs?service=git-receive-pack`;
}

/**
 * { owner, repo, token, fetchImpl?, base?, timeoutMs? } → 'yes' | 'no' | 'unknown'. Never throws.
 * `fetchImpl` is the caller's own fetch, `base` its own test stand-in's origin
 * (a caller's test seam); defaults globalThis.fetch and github.com.
 */
export async function tokenWrites({ owner, repo, token, fetchImpl, base = null, timeoutMs = WRITE_CHECK_TIMEOUT_MS } = {}) {
  const name = String(repo || '').replace(/\.git$/i, '');
  if (!isValidOwner(owner) || !isValidRepo(name) || typeof token !== 'string' || !token.trim()) return 'unknown';
  const go = fetchImpl || globalThis.fetch;
  const headers = {
    Authorization: 'Basic ' + Buffer.from('x-access-token:' + token.trim()).toString('base64'),
    'User-Agent': 'git/2 (the-curator write check)',
    Accept: ADVERT,
  };
  let url = writeCheckUrl(owner, name, base);
  const origin = new URL(url).origin;
  try {
    const signal = AbortSignal.timeout(timeoutMs);
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      const r = await go(url, { method: 'GET', headers, redirect: 'manual', signal });
      const status = r && typeof r.status === 'number' ? r.status : 0;
      // The advertisement lists the repository's branches: not needed, not kept.
      try { if (r && r.body && typeof r.body.cancel === 'function') await r.body.cancel(); } catch { /* drained or none */ }
      if ([301, 302, 307, 308].includes(status)) {
        let next = null;
        try { next = new URL((r.headers && r.headers.get('location')) || '', url); } catch { next = null; }
        if (!next || next.origin !== origin) return 'unknown';   // a renamed repository stays on github.com; anything else is not followed
        url = next.href;
        continue;
      }
      if (status === 200) {
        const type = String((r.headers && r.headers.get('content-type')) || '').toLowerCase();
        return type.startsWith(ADVERT) ? 'yes' : 'unknown';
      }
      if (status === 403 || status === 404) return 'no';
      return 'unknown';
    }
  } catch { /* no answer */ }
  return 'unknown';
}
