/**
 * fake-github.js — one in-memory GitHub for the Team project suites (v4.19.0,
 * CONTRACT-v4190 §16). No network, no git. It answers the REST calls the
 * transport and scripts/live-team-check.mjs make, with the status codes
 * GitHub's own pages name (read 2026-12-15):
 *   docs.github.com/en/rest/git/refs · /git/trees · /git/commits · /git/blobs
 *   docs.github.com/en/rest/repos/repos (List repository activities)
 *   docs.github.com/en/rest/using-the-rest-api/best-practices… (304) · rate-limits…
 *
 * WHO DID IT comes only from the token of the request: `activity[].actor` is
 * that account, whatever the commit's author fields say. Whether the real
 * GitHub does the same is what scripts/live-team-check.mjs is for; a switch
 * here (`actorFrom: 'author'`) plays a GitHub that does not.
 *
 * MEASURED on the real GitHub, in an organization, 2026-12-15 (that script): the
 * account was right in five pushes out of five; a push is listed after 0.3 to
 * 1.2 s; an empty repository answers 409 to listing branches and to a direct
 * write, until about 0.5 s after its first file; 404 without access; 304 is not
 * counted; a push that would drop a newer one is refused with 422. The defaults
 * below are those. In a personal account, the same day: invited but not accepted
 * is 404; and once, right after accepting, a 404 for the PATCH of a branch one
 * second old by a token that had just written a commit there. `flaky` plays such
 * a moment. NOT measured yet: a member who may only read (403 here), a
 * fine-grained token of the second person.
 *
 * Use: const gh = makeFakeGithub(); const ana = gh.account(100, 'ana-demo');
 *      const t = gh.token(ana); gh.repo('acme-demo/brain', { ownerType: 'Organization', people: { 100: 'write' } });
 *      gh.fetch(url, init)            in this process
 *      await gh.listen()              → http://127.0.0.1:<port> for CURATOR_TEST_GITHUB_API
 */
import { createHash } from 'node:crypto';
import http from 'node:http';

const sha1 = (b) => createHash('sha1').update(b).digest('hex');
export const blobSha = (buf) => sha1(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf]));
const ZERO = '0'.repeat(40);
const RANK = { none: 0, read: 1, write: 2, admin: 3 };

export function makeFakeGithub({ now = () => Date.now() } = {}) {
  const accounts = new Map();   // id → { id, login }
  const tokens = new Map();     // token → { account, kind, revoked }
  const repos = new Map();      // lower name → repo
  const log = [];               // { method, path, status, account, conditional } — never a token
  const sw = {
    activityDelayMs: 1200,      // an entry is listed this long after it happened (measured: 300 to 1200)
    emptyLagMs: 500,            // a repository still counts as empty this long after its first file (measured)
    actorMissing: false,        // actor: null
    actorFrom: 'token',         // 'author' plays a GitHub that believes the commit
    activityStatus: 0,          // e.g. 403 or 500 for every activity request
    truncated: false,           // recursive trees say truncated: true
    rateLimited: false,         // 403, remaining 0
    offline: false,             // fetch throws
    dropNextPatchAnswer: false, // the ref moves, the answer is lost
    before: null,               // async (req) => void   runs before each request
    pageRefs: 0,                // n: the list of branches comes n at a time, with a Link header (not measured on the real one)
    flaky: null,                // ({ method, path, account }) => status or 0: that answer instead of the real one, and nothing is done
    treeEntries: null,          // (entries, commit) => entries   a hostile tree listing
    blob: null,                 // (sha, buf) => buf   hostile blob bytes
  };
  let seq = 0;
  let remaining = 5000;

  const account = (id, login) => { const a = { id, login }; accounts.set(id, a); return a; };
  /** `contents: 'read'` plays a fine-grained token with Contents: Read-only (L2): the repository's
   *  `permissions.push` still says the PERSON's role, as GitHub does; writes and git's push door refuse it. */
  function token(a, { kind = 'classic', contents = 'write' } = {}) {
    // Built here so that no credential-shaped literal sits in a source file.
    const t = (kind === 'classic' ? ['gh', 'p_'] : ['github', '_pat_']).join('') + sha1(`${a.id}-${kind}-${++seq}`).slice(0, 36);
    tokens.set(t, { account: a, kind, revoked: false, contents });
    return t;
  }
  const revoke = (t) => { tokens.get(t).revoked = true; };
  function repo(name, { ownerType = 'Organization', isPrivate = true, people = {}, empty = true } = {}) {
    const r = { name, id: ++seq, ownerType, private: isPrivate, people: { ...people }, invited: new Set(), blobs: new Map(), trees: new Map(), commits: new Map(), refs: new Map(), activity: [], defaultBranch: 'main' };
    repos.set(name.toLowerCase(), r);
    if (!empty) commitTo(r, 'refs/heads/main', { 'README.md': '# hello\n' }, { actor: accounts.get(Number(Object.keys(people)[0])) || null });
    return r;
  }

  function putTree(r, files) {         // Map path → { sha, mode }
    const rows = [...files.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
    const sha = sha1(`tree ${JSON.stringify(rows)}`);
    r.trees.set(sha, new Map(rows));
    return sha;
  }
  function putBlob(r, buf) { const s = blobSha(buf); r.blobs.set(s, buf); return s; }
  function putCommit(r, { tree, parents, message, author }, who) {
    const at = new Date(now()).toISOString();
    const c = { tree, parents, message, author: author || { name: who.login, email: `${who.login}@example.invalid`, date: at }, n: ++seq };
    const sha = sha1(`commit ${JSON.stringify(c)}`);
    r.commits.set(sha, c);
    return sha;
  }
  function move(r, ref, after, type, actor) {
    const before = r.refs.get(ref) || ZERO;
    if (after === null) r.refs.delete(ref); else r.refs.set(ref, after);
    r.activity.push({ id: ++seq, ref, before, after: after || ZERO, timestamp: now(), activity_type: type, actor });
  }
  /** TEST helper: put a commit on a ref as `actor`, past the API (a push with git). */
  function commitTo(r, ref, files, { actor, author = null, parents = null, force = false } = {}) {
    const m = new Map(Object.entries(files).map(([p, t]) => [p, { sha: putBlob(r, Buffer.isBuffer(t) ? t : Buffer.from(t)), mode: '100644' }]));
    const cur = r.refs.get(ref);
    const c = putCommit(r, { tree: putTree(r, m), parents: parents || (cur ? [cur] : []), message: 'x', author }, actor || { login: 'nobody' });
    move(r, ref, c, !cur ? 'branch_creation' : force ? 'force_push' : 'push', actor);
    return c;
  }
  const isAncestor = (r, a, b) => { const seen = new Set(); const q = [b]; while (q.length) { const x = q.pop(); if (x === a) return true; if (!x || seen.has(x)) continue; seen.add(x); const c = r.commits.get(x); if (c) q.push(...c.parents); } return false; };

  const J = (status, body, headers = {}) => ({ status, body: body === null ? '' : JSON.stringify(body), headers });
  const simple = (a) => (a ? { login: a.login, id: a.id, type: 'User' } : null);

  async function handle({ method, url, headers, body }) {
    const u = new URL(url);
    const p = decodeURIComponent(u.pathname);
    const entry = { method, path: p + (u.search || ''), status: 0, account: null, conditional: false };
    log.push(entry);
    const done = (r) => { entry.status = r.status; r.headers = { 'x-ratelimit-remaining': String(remaining), 'x-ratelimit-used': String(5000 - remaining), 'x-ratelimit-reset': String(Math.floor(now() / 1000) + 1800), ...r.headers }; return r; };
    if (sw.before) await sw.before({ method, path: p });
    if (sw.offline) { entry.status = -1; throw new TypeError('fetch failed'); }
    // git's push door (github-write-check.js): GET /<owner>/<repo>.git/info/refs?service=git-receive-pack,
    // the token as the password. 401 without one (measured on github.com, 2026-12-18), 403 when it may not push.
    const gp = /^\/([^/]+\/[^/]+)\.git\/info\/refs$/.exec(p);
    if (gp) {
      const basic = /^Basic (.+)$/.exec(headers.authorization || '');
      const pass = basic ? Buffer.from(basic[1], 'base64').toString('utf8').split(':').slice(1).join(':') : '';
      const gt = pass ? tokens.get(pass) : null;
      const gr = repos.get(gp[1].toLowerCase());
      if (!gt || gt.revoked) return done({ status: 401, body: 'Unauthorized', headers: { 'content-type': 'text/plain' } });
      const grole = gr ? RANK[gr.people[gt.account.id] || 'none'] : 0;
      if (!gr || (gr.private && grole < 1)) return done({ status: 404, body: 'Repository not found.', headers: { 'content-type': 'text/plain' } });
      if (grole < 2 || gt.contents === 'read') return done({ status: 403, body: 'Write access to repository not granted.', headers: { 'content-type': 'text/plain' } });
      return done({ status: 200, body: '001f# service=git-receive-pack\n0000', headers: { 'content-type': 'application/x-git-receive-pack-advertisement' } });
    }
    const auth = /^Bearer (.+)$/.exec(headers.authorization || '');
    const tk = auth ? tokens.get(auth[1]) : null;
    if (auth && (!tk || tk.revoked)) return done(J(401, { message: 'Bad credentials' }));
    const me = tk ? tk.account : null;
    entry.account = me ? me.id : null;
    if (sw.rateLimited) return done(J(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0' }));
    const counted = (r) => { if (r.status !== 304) remaining--; return done(r); };
    const odd = sw.flaky ? sw.flaky({ method, path: p, account: entry.account }) : 0;
    if (odd) return counted(J(odd, { message: odd === 404 ? 'Not Found' : 'no' }));
    /** 200 with an etag, or 304 when the caller has it. */
    const cached = (obj, more = {}) => {
      const etag = `W/"${sha1(JSON.stringify(obj))}"`;
      if (headers['if-none-match']) entry.conditional = true;
      return headers['if-none-match'] === etag ? counted({ status: 304, body: '', headers: { etag, ...more } }) : counted(J(200, obj, { etag, ...more }));
    };
    if (p === '/user') return me ? cached(simple(me)) : counted(J(401, { message: 'Requires authentication' }));
    const um = /^\/user\/(\d+)$/.exec(p) || /^\/users\/([^/]+)$/.exec(p);
    if (um) {
      const a = [...accounts.values()].find((x) => String(x.id) === um[1] || x.login.toLowerCase() === um[1].toLowerCase());
      if (a) return cached(simple(a));
      const r = [...repos.values()].find((x) => x.name.split('/')[0].toLowerCase() === um[1].toLowerCase());
      return r ? cached({ login: um[1], id: 1, type: r.ownerType }) : counted(J(404, { message: 'Not Found' }));
    }
    const m = /^\/repos\/([^/]+\/[^/]+)(\/.*)?$/.exec(p);
    const r = m ? repos.get(m[1].toLowerCase()) : null;
    const role = r && me ? RANK[r.people[me.id] || 'none'] : 0;
    if (!r || (r.private && role < 1)) return counted(J(404, { message: 'Not Found' }));
    const rest = m[2] || '';
    const write = method !== 'GET';
    if (write && tk && tk.contents === 'read') return counted(J(403, { message: 'Resource not accessible by personal access token' }));
    if (write && role < 2) return counted(tk.kind === 'classic' ? J(404, { message: 'Not Found' }) : J(403, { message: 'Resource not accessible by personal access token' }));
    const input = body ? JSON.parse(body) : {};
    const empty = r.refs.size === 0 || (r.firstAt && now() - r.firstAt < sw.emptyLagMs);
    const EMPTY = () => counted(J(409, { message: 'Git Repository is empty.' }));

    if (!rest && !write) return cached({ id: r.id, full_name: r.name, private: r.private, size: empty ? 0 : 1, archived: false, fork: false, default_branch: r.defaultBranch, owner: { login: r.name.split('/')[0], id: 1, type: r.ownerType }, permissions: { pull: role >= 1, push: role >= 2, admin: role >= 3 } });
    let x = /^\/git\/matching-refs\/(.*)$/.exec(rest);
    if (x && !write) {
      if (empty) return EMPTY();
      const refs = [...r.refs.entries()].filter(([ref]) => ref.startsWith(`refs/${x[1]}`)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([ref, sha]) => ({ ref, node_id: 'n', object: { type: 'commit', sha } }));
      if (!sw.pageRefs) return cached(refs);
      const at = Number(u.searchParams.get('page')) || 1; const end = at * sw.pageRefs;
      // As GitHub writes it: the address names the repository by its number.
      return cached(refs.slice(end - sw.pageRefs, end), end < refs.length ? { link: `<https://api.github.com/repositories/${r.id}/git/matching-refs/${x[1]}?page=${at + 1}>; rel="next"` } : {});
    }
    x = /^\/git\/ref\/(.*)$/.exec(rest);
    if (x && !write) { if (empty) return EMPTY(); const s = r.refs.get(`refs/${x[1]}`); return s ? cached({ ref: `refs/${x[1]}`, object: { type: 'commit', sha: s } }) : counted(J(404, { message: 'Not Found' })); }
    if (rest === '/git/trees' && method === 'POST') {
      if (empty) return EMPTY();
      const files = new Map(input.base_tree ? r.trees.get(input.base_tree) : []);
      for (const t of input.tree) files.set(t.path, { sha: t.sha || putBlob(r, Buffer.from(t.content, 'utf8')), mode: t.mode });
      return counted(J(201, { sha: putTree(r, files), truncated: false, tree: [] }));
    }
    if (rest === '/git/commits' && method === 'POST') {
      if (empty) return EMPTY();
      if (!r.trees.has(input.tree)) return counted(J(422, { message: 'Tree SHA does not exist' }));
      return counted(J(201, { sha: putCommit(r, { tree: input.tree, parents: input.parents || [], message: input.message, author: input.author }, me), tree: { sha: input.tree } }));
    }
    x = /^\/git\/commits\/([0-9a-f]{40})$/.exec(rest);
    if (x && !write) { const c = r.commits.get(x[1]); return c ? cached({ sha: x[1], author: c.author, tree: { sha: c.tree }, parents: c.parents.map((sha) => ({ sha })) }) : counted(J(404, { message: 'Not Found' })); }
    const actorOf = (sha) => (sw.actorFrom === 'author' ? [...accounts.values()].find((a) => a.login === ((r.commits.get(sha) || {}).author || {}).name) || me : me);
    if (rest === '/git/refs' && method === 'POST') {
      if (empty) return EMPTY();
      if (r.refs.has(input.ref)) return counted(J(422, { message: 'Reference already exists' }));
      if (!r.commits.has(input.sha)) return counted(J(422, { message: 'Object does not exist' }));
      move(r, input.ref, input.sha, 'branch_creation', actorOf(input.sha));
      return counted(J(201, { ref: input.ref, object: { type: 'commit', sha: input.sha } }));
    }
    x = /^\/git\/refs\/(.*)$/.exec(rest);
    if (x && (method === 'PATCH' || method === 'DELETE')) {
      const ref = `refs/${x[1]}`; const cur = r.refs.get(ref);
      if (!cur) return counted(J(422, { message: 'Reference does not exist' }));
      if (method === 'DELETE') { move(r, ref, null, 'branch_deletion', me); return counted({ status: 204, body: '', headers: {} }); }
      const ff = isAncestor(r, cur, input.sha);
      if (!ff && input.force !== true) return counted(J(422, { message: 'Update is not a fast forward' }));
      if (cur !== input.sha) move(r, ref, input.sha, ff ? 'push' : 'force_push', actorOf(input.sha));
      if (sw.dropNextPatchAnswer) { sw.dropNextPatchAnswer = false; entry.status = -1; throw new TypeError('fetch failed'); }
      return counted(J(200, { ref, object: { type: 'commit', sha: input.sha } }));
    }
    x = /^\/git\/trees\/([0-9a-f]{40})$/.exec(rest);
    if (x && !write) {
      const c = r.commits.get(x[1]); const t = r.trees.get(c ? c.tree : x[1]);
      if (!t) return counted(J(404, { message: 'Not Found' }));
      const dirs = new Set();
      let rows = [];
      for (const [pp, e] of t) { const s = pp.split('/'); for (let i = 1; i < s.length; i++) dirs.add(s.slice(0, i).join('/')); rows.push({ path: pp, mode: e.mode, type: 'blob', sha: e.sha, size: r.blobs.get(e.sha).length }); }
      rows = [...[...dirs].map((d) => ({ path: d, mode: '040000', type: 'tree', sha: sha1(d) })), ...rows].sort((a, b) => (a.path < b.path ? -1 : 1));
      if (sw.treeEntries) rows = sw.treeEntries(rows, x[1]);
      return cached({ sha: c ? c.tree : x[1], truncated: sw.truncated === true, tree: rows });
    }
    x = /^\/git\/blobs\/([0-9a-f]{40})$/.exec(rest);
    if (x && !write) {
      let b = r.blobs.get(x[1]);
      if (!b) return counted(J(404, { message: 'Not Found' }));
      if (sw.blob) b = sw.blob(x[1], b);
      return cached({ sha: x[1], size: b.length, encoding: 'base64', content: b.toString('base64').replace(/(.{60})/g, '$1\n') });
    }
    if (rest === '/activity' && !write) {
      if (sw.activityStatus) return counted(J(sw.activityStatus, { message: 'no' }));
      const want = u.searchParams.get('ref');
      const rows = r.activity.filter((a) => (!want || a.ref === want || a.ref === `refs/heads/${want}`) && now() - a.timestamp >= sw.activityDelayMs)
        .sort((a, b) => b.id - a.id).slice(0, Math.min(100, Number(u.searchParams.get('per_page')) || 30))
        .map((a) => ({ id: a.id, node_id: 'n', before: a.before, after: a.after, ref: a.ref, timestamp: new Date(a.timestamp).toISOString(), activity_type: a.activity_type, actor: sw.actorMissing ? null : simple(a.actor) }));
      return cached(rows);
    }
    x = /^\/contents\/(.+)$/.exec(rest);
    if (x) {
      const ref = `refs/heads/${input.branch || r.defaultBranch}`;
      const cur = r.refs.get(ref);
      const files = new Map(cur ? r.trees.get(r.commits.get(cur).tree) : []);
      if (method === 'GET') return files.has(x[1]) ? cached({ type: 'file', path: x[1], sha: files.get(x[1]).sha, content: r.blobs.get(files.get(x[1]).sha).toString('base64'), encoding: 'base64' }) : counted(J(404, { message: 'Not Found' }));
      if (files.has(x[1]) && input.sha !== files.get(x[1]).sha) return counted(J(input.sha ? 409 : 422, { message: '"sha" wasn\'t supplied.' }));
      if (method === 'DELETE') files.delete(x[1]); else files.set(x[1], { sha: putBlob(r, Buffer.from(input.content, 'base64')), mode: '100644' });
      const c = putCommit(r, { tree: putTree(r, files), parents: cur ? [cur] : [], message: input.message }, me);
      if (!r.refs.size) r.firstAt = now();
      move(r, ref, c, cur ? 'push' : 'branch_creation', me);
      return counted(J(method === 'DELETE' ? 200 : 201, { content: method === 'DELETE' ? null : { path: x[1], sha: files.get(x[1]).sha }, commit: { sha: c } }));
    }
    return counted(J(404, { message: 'Not Found' }));
  }

  async function fetchImpl(url, init = {}) {
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    const r = await handle({ method: (init.method || 'GET').toUpperCase(), url: String(url), headers, body: init.body || null });
    return new Response(r.status === 204 || r.status === 304 ? null : r.body, { status: r.status, headers: r.headers });
  }
  let server = null;
  async function listen() {
    server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', async () => {
        try {
          const r = await handle({ method: req.method, url: `https://api.github.com${req.url}`, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') || null });
          res.writeHead(r.status, { 'content-type': 'application/json', ...r.headers }); res.end(r.body);
        } catch { res.destroy(); }
      });
    });
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    server.unref();
    return `http://127.0.0.1:${server.address().port}`;
  }
  const close = () => { if (server) { server.closeAllConnections(); server.close(); } };
  /** Requests since the last call, as "METHOD /path-without-repo status". */
  let mark = 0;
  const since = () => { const out = log.slice(mark).map((e) => `${e.method} ${e.path.replace(/^\/repos\/[^/]+\/[^/]+/, '')} ${e.status}`); mark = log.length; return out; };
  return { account, token, revoke, repo, repos, fetch: fetchImpl, listen, close, log, since, sw, commitTo, move, filesAt: (r, ref) => { const c = r.commits.get(r.refs.get(ref)); return c ? Object.fromEntries([...r.trees.get(c.tree)].map(([p, e]) => [p, r.blobs.get(e.sha).toString('utf8')])) : null; } };
}
