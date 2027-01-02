/**
 * pass-github.js — a small stand-in GitHub for "the check" (v4.27.0, step 4).
 * GET only (any other method throws), answering only the routes ORDER-CHECK.md
 * names: matching-refs, pulls (real paging by 100 with Link headers), contents,
 * activity (newest first with `after` cursor), and the repository.
 *
 * Also `listen()` → a local http server that answers 301 with a Location to
 * `/repositories/<id>/…` for a renamed repository. Never logs a token.
 */
import http from 'node:http';

const SHA_PAD = (n) => String(n).padStart(40, 'a').slice(0, 40);

function wrongShapeFor(routeKey) {
  switch (routeKey) {
    case 'task-refs':
      return [{ ref: 'refs/heads/other/T-001', object: { sha: 'not-a-sha' } }];
    case 'claim-refs':
      return [{ ref: 'refs/heads/task/T-001', object: { sha: '1234' } }];
    case 'pulls-open':
      return [{ number: 0, state: 'closed', labels: 'nope', created_at: 'bad', updated_at: 'bad', head: { sha: 'xyz' }, base: { repo: {} } }];
    case 'pulls-closed':
      return [{ number: -1, state: 'open', labels: null, created_at: '', updated_at: '', head: { sha: 'xyz' }, base: { repo: {} } }];
    case 'pull-one':
      return { number: 1, state: 'closed', merged: 'yes' };
    case 'comments':
      return [{ id: 'nope', created_at: 'bad', body: 42 }];
    case 'order':
      return [{ type: 'file', name: 'T-001.md' }];
    case 'creations':
      return [{ activity_type: 123, ref: null, timestamp: 'not-a-date' }];
    case 'main-activity':
      return [{ activity_type: null, ref: 42, timestamp: 'bad' }];
    case 'repo':
      return { default_branch: 'bad branch with spaces' };
    default:
      return 'not-an-object';
  }
}

function hangPromise(signal, ignoreSignal) {
  if (ignoreSignal) return new Promise(() => {});
  return new Promise((_, reject) => {
    const abort = () => reject((signal && signal.reason) || Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    if (signal && signal.aborted) return abort();
    if (signal) signal.addEventListener('abort', abort, { once: true });
  });
}

function waitDelay(ms, signal, ignoreSignal) {
  return new Promise((resolve, reject) => {
    if (!ignoreSignal && signal && signal.aborted) {
      return reject(signal.reason || Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    }
    const timer = setTimeout(() => {
      if (!ignoreSignal && signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    if (timer.unref) timer.unref();
    function onAbort() {
      clearTimeout(timer);
      reject(signal.reason || Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    }
    if (!ignoreSignal && signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function normaliseRef(ref) {
  if (ref.startsWith('refs/')) return ref;
  if (ref.startsWith('heads/')) return `refs/${ref}`;
  return `refs/heads/${ref}`;
}

export function makePassGithub({ now = () => Date.now() } = {}) {
  const reposByName = new Map(); // lower full_name → repo
  const reposById = new Map();   // id → repo
  const aliases = new Map();     // lower old full_name → repo id
  const log = [];                // { method, path } — never a token
  let seq = 1000;
  let actSeq = 1;
  let commentSeq = 1;

  const sw = {
    offline: false,
    rateLimited: false,
    noPullsRight: false,
    delayMs: 0,
    hang: null,                  // 'abortable' | 'ignore-signal' | null
    before: null,                // async (path, info) => void
    routes: {},                  // routeKey → { status, headers, body, rateLimit, noRight, throw, notJson, wrongShape, emptyObject, delayMs, ignoreSignal, hang }
    activityPageSize: 100,
    endlessActivity: false,
    activityBadCursor: false,
    matchingRefsIncomplete: '',  // e.g. 'heads/task/': that list says that it goes on
  };

  function repo(name, { id = ++seq, defaultBranch = 'main', organisation = false } = {}) {
    const r = {
      id,
      name,
      defaultBranch,
      organisation: Boolean(organisation),
      refs: new Map(),           // 'refs/heads/...' → 40-hex sha
      pulls: [],                 // array of raw pull objects
      comments: new Map(),       // pr number → array of raw comment objects
      contents: new Map(),       // `${ref}\0${path}` or `\0${path}` → text
      activity: [],              // { id, ref, timestamp, activity_type }
    };
    reposByName.set(name.toLowerCase(), r);
    reposById.set(id, r);
    return r;
  }

  function rename(oldName, newName) {
    const target = reposByName.get(newName.toLowerCase());
    if (!target) throw new Error(`pass-github: unknown target repo ${newName}`);
    aliases.set(oldName.toLowerCase(), target.id);
  }

  function setRef(r, ref, sha) {
    r.refs.set(normaliseRef(ref), sha || SHA_PAD(++seq));
  }

  function delRef(r, ref) {
    r.refs.delete(normaliseRef(ref));
  }

  function addPull(r, opts = {}) {
    const num = opts.number ?? ++seq;
    const created = opts.created_at || new Date(now()).toISOString();
    const updated = opts.updated_at || created;
    const sameRepo = opts.sameRepo !== false;
    const headRepo = opts.headRepoNull ? null : (sameRepo ? { id: r.id } : { id: opts.headRepoId ?? 999999 });
    const labels = (opts.labels || []).map((l) => (typeof l === 'string' ? { name: l } : l));
    const ownerLogin = String(r.name || '').split('/')[0] || '';
    const pull = {
      number: num,
      state: opts.state || 'open',
      draft: opts.draft === true,
      title: opts.title ?? `Pull ${num}`,
      merged_at: opts.merged_at ?? null,
      created_at: created,
      updated_at: updated,
      head: {
        sha: opts.headSha || SHA_PAD(num),
        ref: opts.branch ?? `task/T-${String(num).padStart(3, '0')}`,
        repo: headRepo,
      },
      base: {
        ref: opts.baseRef || r.defaultBranch,
        repo: {
          id: opts.baseRepoId ?? r.id,
          default_branch: opts.defaultBranch ?? r.defaultBranch,
          owner: { login: ownerLogin, type: r.organisation === true ? 'Organization' : 'User' },
        },
      },
      labels,
    };
    r.pulls.push(pull);
    return pull;
  }

  function addComment(r, number, { body = '', user = 'example', association, created_at, id } = {}) {
    const cid = id ?? commentSeq++;
    if (Number.isInteger(cid) && cid >= commentSeq) commentSeq = cid + 1;
    const created = created_at || new Date(now()).toISOString();
    const u = user === null ? null : (typeof user === 'string' ? { login: user } : user);
    const ownerLogin = String(r.name || '').split('/')[0].toLowerCase();
    const userLogin = u && typeof u.login === 'string' ? u.login.toLowerCase() : '';
    const assoc = association !== undefined ? association : (ownerLogin && userLogin === ownerLogin ? 'OWNER' : 'NONE');
    const comment = { id: cid, body, user: u, author_association: assoc, created_at: created };
    let list = r.comments.get(number);
    if (!list) { list = []; r.comments.set(number, list); }
    list.push(comment);
    const pr = r.pulls.find((p) => p.number === number);
    if (pr) {
      const cMs = Date.parse(created);
      const uMs = Date.parse(pr.updated_at || '');
      if (Number.isFinite(cMs) && (!Number.isFinite(uMs) || cMs > uMs)) pr.updated_at = created;
    }
    return comment;
  }

  function setContent(r, filePath, text, ref = null) {
    r.contents.set(`${ref || ''}\0${filePath}`, text);
  }

  function delContent(r, filePath, ref = null) {
    r.contents.delete(`${ref || ''}\0${filePath}`);
  }

  function addActivity(r, { ref, timestamp, activity_type = 'push' }) {
    const ts = typeof timestamp === 'number' ? new Date(timestamp).toISOString() : timestamp;
    const item = {
      id: actSeq++,
      ref: normaliseRef(ref),
      timestamp: ts,
      activity_type,
      before: SHA_PAD(actSeq),
      after: SHA_PAD(actSeq + 1),
    };
    r.activity.push(item);
    return item;
  }

  const J = (status, body, headers = {}) => ({
    status,
    body: body === null ? '' : JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
  });

  function classifyRoute(rest, searchParams) {
    if (!rest) return 'repo';
    if (rest.startsWith('/git/matching-refs/heads/task/')) return 'task-refs';
    if (rest.startsWith('/git/matching-refs/heads/claim/')) return 'claim-refs';
    if (rest.startsWith('/git/matching-refs/')) return 'matching-refs';
    if (/^\/pulls\/\d+$/.test(rest)) return 'pull-one';
    if (/^\/issues\/\d+\/comments$/.test(rest)) return 'comments';
    if (rest === '/pulls') return searchParams.get('state') === 'closed' ? 'pulls-closed' : 'pulls-open';
    if (rest.startsWith('/contents/')) return 'order';
    if (rest === '/activity') return searchParams.get('activity_type') === 'branch_creation' ? 'creations' : 'main-activity';
    return 'other';
  }

  async function applyFault(fault, routeKey, signal) {
    if (!fault) return null;
    if (fault.hang) await hangPromise(signal, fault.hang === 'ignore-signal');
    if (fault.delayMs > 0) await waitDelay(fault.delayMs, signal, fault.ignoreSignal === true);
    if (fault.throw) throw (fault.throw instanceof Error ? fault.throw : new TypeError('fetch failed'));
    if (fault.rateLimit) {
      return J(403, { message: 'API rate limit exceeded' }, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(Math.floor(now() / 1000) + 1800),
      });
    }
    if (fault.noRight) {
      return J(403, { message: 'Resource not accessible by personal access token' }, {
        'x-accepted-github-permissions': 'pull_requests=read',
      });
    }
    if (typeof fault.status === 'number') {
      return J(fault.status, fault.body !== undefined ? fault.body : { message: `HTTP ${fault.status}` }, fault.headers || {});
    }
    if (fault.notJson) {
      return { status: 200, body: '<html>not json</html>', headers: { 'content-type': 'text/html' } };
    }
    if (fault.emptyObject) return J(200, {});
    if (fault.wrongShape) return J(200, wrongShapeFor(routeKey));
    return null;
  }

  async function handle({ method, url, signal }) {
    const mUpper = (method || 'GET').toUpperCase();
    if (mUpper !== 'GET') {
      throw new Error(`pass-github: method ${mUpper} is forbidden (GET only)`);
    }
    const u = new URL(url);
    const p = decodeURIComponent(u.pathname);
    const fullPath = p + (u.search || '');
    log.push({ method: mUpper, path: fullPath });

    // Match either /repos/:owner/:repo<rest> or /repositories/:id<rest>
    let r = null;
    let rest = '';
    const mName = /^\/repos\/([^/]+\/[^/]+)(\/.*)?$/.exec(p);
    const mId = /^\/repositories\/(\d+)(\/.*)?$/.exec(p);
    let aliasTargetId = null;

    if (mName) {
      const key = mName[1].toLowerCase();
      rest = mName[2] || '';
      if (aliases.has(key)) aliasTargetId = aliases.get(key);
      else r = reposByName.get(key) || null;
    } else if (mId) {
      rest = mId[2] || '';
      r = reposById.get(Number(mId[1])) || null;
    }

    const routeKey = classifyRoute(rest, u.searchParams);
    if (sw.before) await sw.before(fullPath, { method: mUpper, path: p, search: u.search, routeKey });

    if (sw.hang) await hangPromise(signal, sw.hang === 'ignore-signal');
    if (sw.delayMs > 0) await waitDelay(sw.delayMs, signal, false);
    if (sw.offline) throw new TypeError('fetch failed');
    if (sw.rateLimited) {
      return J(403, { message: 'API rate limit exceeded' }, {
        'x-ratelimit-remaining': '0',
        'x-ratelimit-reset': String(Math.floor(now() / 1000) + 1800),
      });
    }
    if (sw.noPullsRight && (routeKey === 'pulls-open' || routeKey === 'pulls-closed')) {
      return J(403, { message: 'Resource not accessible by personal access token' }, {
        'x-accepted-github-permissions': 'pull_requests=read',
      });
    }
    const routeFault = sw.routes && sw.routes[routeKey];
    if (routeFault) {
      const res = await applyFault(routeFault, routeKey, signal);
      if (res) return res;
    }

    if (aliasTargetId !== null) {
      return J(301, { message: 'Moved Permanently' }, {
        location: `/repositories/${aliasTargetId}${rest}${u.search || ''}`,
      });
    }

    if (!r) return J(404, { message: 'Not Found' });

    // 1. Repository
    if (!rest) {
      return J(200, {
        id: r.id,
        full_name: r.name,
        private: true,
        default_branch: r.defaultBranch,
      });
    }

    // 2. Matching refs
    let x = /^\/git\/matching-refs\/(.*)$/.exec(rest);
    if (x) {
      const prefix = x[1];
      const refs = [...r.refs.entries()]
        .filter(([ref]) => ref.startsWith(`refs/${prefix}`))
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([ref, sha]) => ({ ref, object: { type: 'commit', sha } }));
      const headers = sw.matchingRefsIncomplete && prefix.startsWith(sw.matchingRefsIncomplete)
        ? { link: `<https://api.github.com/repositories/${r.id}/git/matching-refs/${prefix}?page=2>; rel="next"` }
        : {};
      return J(200, refs, headers);
    }

    // 3. Pulls list (real paging by 100 + Link headers)
    if (rest === '/pulls') {
      const state = u.searchParams.get('state') || 'open';
      const sort = u.searchParams.get('sort') || 'created';
      const perPage = Math.max(1, Math.min(100, Number(u.searchParams.get('per_page')) || 100));
      const page = Math.max(1, Number(u.searchParams.get('page')) || 1);
      const filtered = r.pulls
        .filter((pr) => pr.state === state)
        .sort((a, b) => {
          const ka = Date.parse(sort === 'updated' ? a.updated_at : a.created_at) || 0;
          const kb = Date.parse(sort === 'updated' ? b.updated_at : b.created_at) || 0;
          if (kb !== ka) return kb - ka;
          return b.number - a.number;
        });
      const start = (page - 1) * perPage;
      const slice = filtered.slice(start, start + perPage);
      const hasNext = start + perPage < filtered.length;
      const headers = hasNext
        ? { link: `<https://api.github.com/repositories/${r.id}/pulls?state=${state}&per_page=${perPage}&page=${page + 1}&sort=${sort}&direction=desc>; rel="next"` }
        : {};
      return J(200, slice, headers);
    }

    // 3b. One pull request by its number
    x = /^\/pulls\/(\d+)$/.exec(rest);
    if (x) {
      const pr = r.pulls.find((y) => y.number === Number(x[1]));
      return pr ? J(200, { ...pr, merged: pr.merged_at !== null, closed_at: pr.state === 'closed' ? pr.updated_at : null }) : J(404, { message: 'Not Found' });
    }

    // 3c. Issue / pull request comments (oldest first, real paging by 100 + Link headers)
    x = /^\/issues\/(\d+)\/comments$/.exec(rest);
    if (x) {
      const num = Number(x[1]);
      const pr = r.pulls.find((y) => y.number === num);
      if (!pr) return J(404, { message: 'Not Found' });
      const perPage = Math.max(1, Math.min(100, Number(u.searchParams.get('per_page')) || 100));
      const page = Math.max(1, Number(u.searchParams.get('page')) || 1);
      const list = (r.comments.get(num) || []).slice().sort((a, b) => a.id - b.id);
      const start = (page - 1) * perPage;
      const slice = list.slice(start, start + perPage);
      const hasNext = start + perPage < list.length;
      const headers = hasNext
        ? { link: `<https://api.github.com/repositories/${r.id}/issues/${num}/comments?per_page=${perPage}&page=${page + 1}>; rel="next"` }
        : {};
      return J(200, slice, headers);
    }

    // 4. Contents
    x = /^\/contents\/(.+)$/.exec(rest);
    if (x) {
      const filePath = x[1];
      const ref = u.searchParams.get('ref') || '';
      const text = r.contents.has(`${ref}\0${filePath}`)
        ? r.contents.get(`${ref}\0${filePath}`)
        : (r.contents.has(`\0${filePath}`) ? r.contents.get(`\0${filePath}`) : null);
      if (text === null) return J(404, { message: 'Not Found' });
      return J(200, {
        type: 'file',
        path: filePath,
        sha: SHA_PAD(filePath.length),
        encoding: 'base64',
        content: Buffer.from(text, 'utf8').toString('base64'),
      });
    }

    // 5. Activity (newest first, `after` cursor paging)
    if (rest === '/activity') {
      const wantRef = u.searchParams.get('ref');
      const wantType = u.searchParams.get('activity_type');
      const perPage = Math.max(1, Math.min(100, Number(u.searchParams.get('per_page')) || 100));
      const pageSize = Math.min(perPage, sw.activityPageSize || 100);
      const after = u.searchParams.get('after') || '';

      if (sw.endlessActivity && routeKey === 'main-activity') {
        const pageNum = /^endless_(\d+)$/.exec(after) ? Number(/^endless_(\d+)$/.exec(after)[1]) : 0;
        const item = {
          id: 900000 - pageNum,
          ref: wantRef || `refs/heads/${r.defaultBranch}`,
          timestamp: new Date(now()).toISOString(),
          activity_type: 'pr_merge',
          before: SHA_PAD(1),
          after: SHA_PAD(2),
        };
        const nextCursor = `endless_${pageNum + 1}`;
        const link = `<https://api.github.com/repositories/${r.id}/activity?per_page=${perPage}&after=${nextCursor}>; rel="next"`;
        return J(200, [item], { link });
      }

      const filtered = r.activity
        .filter((a) => (!wantRef || a.ref === wantRef || a.ref === `refs/heads/${wantRef}`) && (!wantType || a.activity_type === wantType))
        .sort((a, b) => {
          const ta = Date.parse(a.timestamp) || 0;
          const tb = Date.parse(b.timestamp) || 0;
          if (tb !== ta) return tb - ta;
          return b.id - a.id;
        });

      const offset = /^cur_(\d+)$/.exec(after) ? Number(/^cur_(\d+)$/.exec(after)[1]) : 0;
      const slice = filtered.slice(offset, offset + pageSize);
      const nextOffset = offset + pageSize;
      const hasNext = nextOffset < filtered.length;
      let headers = {};
      if (hasNext) {
        const cursor = sw.activityBadCursor ? 'bad cursor with spaces!' : `cur_${nextOffset}`;
        headers = { link: `<https://api.github.com/repositories/${r.id}/activity?per_page=${perPage}&after=${cursor}>; rel="next"` };
      }
      return J(200, slice, headers);
    }

    return J(404, { message: 'Not Found' });
  }

  async function fetchImpl(url, init = {}) {
    const r = await handle({ method: init.method || 'GET', url: String(url), signal: init.signal });
    return new Response(r.body, { status: r.status, headers: r.headers });
  }

  async function listen() {
    const server = http.createServer((req, res) => {
      const ac = new AbortController();
      req.on('close', () => ac.abort());
      handle({ method: req.method, url: `https://api.github.com${req.url}`, signal: ac.signal })
        .then((r) => {
          res.writeHead(r.status, r.headers);
          res.end(r.body);
        })
        .catch(() => {
          res.destroy();
        });
    });
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    server.unref();
    const port = server.address().port;
    return {
      url: `http://127.0.0.1:${port}`,
      close: () => { server.closeAllConnections(); server.close(); },
    };
  }

  return {
    repo,
    rename,
    setRef,
    delRef,
    addPull,
    addComment,
    setContent,
    delContent,
    addActivity,
    fetch: fetchImpl,
    listen,
    log,
    get count() { return log.length; },
    resetLog() { log.length = 0; },
    sw,
  };
}
