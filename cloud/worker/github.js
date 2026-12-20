/**
 * The Worker's ONE way to read the person's brain: the cloud index on the
 * hidden branch `curator-cloud` of their Backup repository, read with a
 * read-only GitHub token (v4.21.0, Claude & ChatGPT, WP3).
 *
 * WHY GraphQL. A free Worker may make 50 subrequests per call and has 10 ms of
 * CPU. The index is many small files (cloud-index.js); one REST request per
 * file would put a search across six domains over 50. GitHub's GraphQL API
 * returns many blobs in ONE request (`object(expression: "<commit>:<path>")`,
 * one alias per file), so a call costs one request for the branch's commit,
 * plus one per wave of files the reader asks for (see `prefetch` in
 * src/brain/cloud-index-read.js). A blob GitHub truncates is read whole by REST.
 *
 * WHY THE COMMIT. Every file is read at the commit the branch pointed at when
 * the call began, never at the branch name, so one answer never mixes two
 * backups. Files are kept in this isolate's memory keyed by that commit; a new
 * commit empties the memory. Nothing is written anywhere.
 *
 * WHAT MAY BE READ. Only the index's own paths (`isIndexPath`): this is the
 * chokepoint every read passes, whatever a tool argument said.
 */

export const BRANCH = 'curator-cloud';
const API = 'https://api.github.com';
const HEAD_TTL_MS = 15_000;
const BATCH = 100;                       // aliases per GraphQL request
const MEMORY_BYTES = 16 * 1024 * 1024;   // text size kept per isolate; parsed, about 2-3x that (128 MB per isolate)
export const MAX_FILES_PER_CALL = 200;   // a walk that needs more is refused, not slowed (CPU: ~4 KB a file)
// Format 3 (CPUFIX): a search's hits read a slug file (s/, 64 slugs) and a card
// (b/, one page's search fields) each, ~1-3 KB, instead of a ~8 KB chunk. They
// have their own count, so a cross-domain search at 20 a domain (up to ~160
// of each) stays answered and a walk's chunk budget above is unchanged.
export const MAX_SMALL_FILES_PER_CALL = 400;
const SMALL_FILE = /\/[bs]\/\d+\.json$/;
export const MAX_GITHUB_REQUESTS_PER_CALL = 40; // under the free plan's 50, with room for KV

/** A failure the person can act on: `message` is shown to the model as is. */
export class BranchError extends Error {
  constructor(reason, message) { super(message); this.reason = reason; }
}

const SEG = '[a-z0-9][a-z0-9_-]*';
const PROJ = '[A-Za-z0-9][A-Za-z0-9._-]*';
const INDEX_PATH = new RegExp('^(?:'
  + 'manifest\\.json'
  + '|p/list-projects\\.json'
  + `|d/${SEG}/(?:pos|pages)\\.json`
  + `|d/${SEG}/[ts]/\\d{4}\\.json`
  + `|d/${SEG}/[bc]/\\d{5}\\.json`
  + `|d/${SEG}/i/(?:index|pages)-(?:all|entity|concept|summary)-\\d{1,6}\\.json`
  + `|d/${SEG}/a/(?:tags|overview)\\.json`
  + `|p/${SEG}/${PROJ}/(?:context|state)-(?:list|latest|s-${PROJ})\\.json`
  + ')$', 'i');

/** May the Worker read this path of the index? No other path is ever asked of GitHub. */
export function isIndexPath(p) {
  if (typeof p !== 'string' || p.length > 300) return false;
  if (p.split('/').some((s) => s === '' || s === '.' || s === '..')) return false;
  return INDEX_PATH.test(p);
}

// One isolate's memory: the commit, when it was checked, and the files read at it.
const memory = { key: '', oid: null, checkedAt: 0, files: new Map(), bytes: 0 };

/** Forget everything (tests, and a new token). */
export function forgetBranch() {
  memory.key = ''; memory.oid = null; memory.checkedAt = 0; memory.files = new Map(); memory.bytes = 0;
}

function remember(p, text) {
  const size = text === null ? 0 : text.length * 2;
  if (memory.bytes + size > MEMORY_BYTES) { memory.files = new Map(); memory.bytes = 0; }
  memory.files.set(p, text);
  memory.bytes += size;
}

/**
 * A reader of the branch for ONE call. `fetchImpl` is the global fetch (tests
 * stub it); every request it makes is counted in `requests`.
 */
export function openBranch({ token, repo, fetchImpl = fetch, now = Date.now }) {
  if (typeof token !== 'string' || token.length < 20) {
    throw new BranchError('github-token-missing', 'Your server has no GitHub token to read your brain with. In The Curator on your computer, open Setup › Connect your AI agent › Claude & ChatGPT and add the token again.');
  }
  if (typeof repo !== 'string' || !/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(repo)) {
    throw new BranchError('repo-missing', 'Your server does not know which Backup repository to read. Set up Claude & ChatGPT again in The Curator.');
  }
  const [owner, name] = repo.split('/');
  const call = { requests: 0, files: 0, smallFiles: 0 };
  const headers = {
    authorization: `Bearer ${token}`,
    'user-agent': 'my-curator-cloud',
    'x-github-api-version': '2022-11-28',
  };

  async function request(url, init) {
    if (call.requests >= MAX_GITHUB_REQUESTS_PER_CALL) {
      throw new BranchError('too-many-reads', 'This question needs more of your brain than the phone may read at once. Ask a narrower question (one domain, fewer results, depth 1).');
    }
    call.requests++;
    let res;
    try { res = await fetchImpl(url, init); } catch {
      throw new BranchError('github-unreachable', 'GitHub did not answer your server. Try again in a minute.');
    }
    if (res.status === 401) throw new BranchError('github-token-ended', 'GitHub refused the token your server reads with: it has ended or was removed. In The Curator, open GitHub access › Claude & ChatGPT and replace it.');
    if (res.status === 403 || res.status === 429) {
      const limited = res.headers.get('x-ratelimit-remaining') === '0' || res.status === 429 || res.headers.has('retry-after');
      throw new BranchError(limited ? 'github-rate-limit' : 'github-no-access', limited
        ? 'GitHub asked your server to slow down. Try again in a minute.'
        : 'The token your server reads with may not read your Backup repository. In The Curator, open GitHub access › Claude & ChatGPT and check it.');
    }
    return res;
  }

  async function graphql(query, variables) {
    const res = await request(`${API}/graphql`, {
      method: 'POST',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) throw new BranchError('github-error', `GitHub answered ${res.status}. Try again in a minute.`);
    const body = await res.json();
    if (body && Array.isArray(body.errors) && body.errors.length && !body.data) {
      const notFound = body.errors.some((e) => e && e.type === 'NOT_FOUND');
      throw new BranchError(notFound ? 'github-no-access' : 'github-error', notFound
        ? 'The token your server reads with cannot see your Backup repository. In The Curator, open GitHub access › Claude & ChatGPT and check it.'
        : 'GitHub could not answer your server. Try again in a minute.');
    }
    return body.data || {};
  }

  /** The commit `curator-cloud` points at (kept 15 s in this isolate). */
  async function head() {
    const key = `${repo}\u0000${token.slice(-8)}`;
    if (memory.key === key && memory.oid && now() - memory.checkedAt < HEAD_TTL_MS) return memory.oid;
    const data = await graphql(
      'query($o:String!,$n:String!,$r:String!){repository(owner:$o,name:$n){ref(qualifiedName:$r){target{oid}}}}',
      { o: owner, n: name, r: `refs/heads/${BRANCH}` },
    );
    if (!data.repository) throw new BranchError('github-no-access', 'The token your server reads with cannot see your Backup repository. In The Curator, open GitHub access › Claude & ChatGPT and check it.');
    const oid = data.repository.ref && data.repository.ref.target ? data.repository.ref.target.oid : null;
    if (!oid || !/^[0-9a-f]{40}$/.test(oid)) throw new BranchError('not-published', 'Your brain is not on your phone yet: The Curator publishes it after the next backup with Claude & ChatGPT on. Back up once on your computer, then ask again.');
    if (memory.key !== key || memory.oid !== oid) { memory.files = new Map(); memory.bytes = 0; }
    memory.key = key; memory.oid = oid; memory.checkedAt = now();
    return oid;
  }

  async function restRaw(oid, p) {
    const url = `${API}/repos/${owner}/${name}/contents/${p.split('/').map(encodeURIComponent).join('/')}?ref=${oid}`;
    const res = await request(url, { headers: { ...headers, accept: 'application/vnd.github.raw+json' } });
    if (res.status === 404) return null;
    if (!res.ok) throw new BranchError('github-error', `GitHub answered ${res.status}. Try again in a minute.`);
    return res.text();
  }

  function count(list) {
    let small = 0;
    for (const p of list) if (SMALL_FILE.test(p)) small++;
    call.files += list.length - small;
    call.smallFiles += small;
    if (call.files > MAX_FILES_PER_CALL || call.smallFiles > MAX_SMALL_FILES_PER_CALL) {
      throw new BranchError('too-many-reads', 'This question needs more of your brain than the phone may read at once. Ask a narrower question (one domain, fewer results, depth 1).');
    }
  }

  /** Fetch every path not yet in memory, in as few requests as possible. */
  async function prefetch(paths) {
    const oid = await head();
    const want = [...new Set(paths)].filter((p) => {
      if (!isIndexPath(p)) throw new BranchError('refused-path', 'That is not something the phone copy holds.');
      return !memory.files.has(p);
    });
    if (!want.length) return;
    count(want);
    for (let i = 0; i < want.length; i += BATCH) {
      const part = want.slice(i, i + BATCH);
      const vars = { o: owner, n: name };
      const decl = ['$o:String!', '$n:String!'];
      const fields = part.map((p, k) => {
        vars[`e${k}`] = `${oid}:${p}`;
        decl.push(`$e${k}:String!`);
        return `f${k}:object(expression:$e${k}){...on Blob{text isTruncated}}`;
      });
      const data = await graphql(`query(${decl.join(',')}){repository(owner:$o,name:$n){${fields.join(' ')}}}`, vars);
      const repoData = data.repository || {};
      for (let k = 0; k < part.length; k++) {
        const blob = repoData[`f${k}`];
        if (!blob) { remember(part[k], null); continue; }
        if (blob.isTruncated || typeof blob.text !== 'string') remember(part[k], await restRaw(oid, part[k]));
        else remember(part[k], blob.text);
      }
    }
  }

  /**
   * One file, PARSED (`{ json: value }`, the reader's form), or null when the index has no such file. The parsed value
   * replaces the text in this isolate's memory, so a file is parsed once per
   * backup, not once per call (a free Worker has 10 ms of CPU). Nothing that
   * reads it may change it: the reader and the tools only build new objects.
   */
  async function read(p) {
    if (!isIndexPath(p)) throw new BranchError('refused-path', 'That is not something the phone copy holds.');
    await head();
    if (!memory.files.has(p)) await prefetch([p]);
    const v = memory.files.get(p);
    if (v === null || typeof v !== 'string') return v;
    const box = { json: JSON.parse(v) };
    memory.files.set(p, box);
    return box;
  }

  return { read, prefetch, head, call };
}
