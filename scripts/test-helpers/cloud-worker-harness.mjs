/**
 * Runs the BUILT phone and web server (cloud/dist/worker.mjs) in Node for the
 * offline suites: an in-memory KV, a stand-in GitHub that serves a cloud index
 * from a Map, and a client that signs in through the real OAuth flow (register,
 * the pairing-code page, the token exchange with PKCE) and calls /mcp.
 * No network: every fetch the Worker makes goes to the stand-in.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash, randomBytes } from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const ORIGIN = 'https://curator-abc123.example.workers.dev';
export const REPO = 'someone/brain-backup';
export const ADMIN = 'a'.repeat(16) + randomBytes(24).toString('hex');
export const TOKEN = 'github_pat_' + 'T'.repeat(70);

/** Import the bundle with `cloudflare:workers` stood in (WorkerEntrypoint, DurableObject: the only imports it has). */
export async function loadWorker(tmpDir, text = null) {
  let src = text ?? await readFile(path.join(ROOT, 'cloud/dist/worker.mjs'), 'utf8');
  const stand = {
    WorkerEntrypoint: 'class __ext_WorkerEntrypoint { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }',
    DurableObject: 'class __ext_DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }',
  };
  // v4.25.0: a transaction takes no promise, so the kept saves are hashed with Node's own (nodejs_compat). Nothing else of Node.
  src = src.replace('import { createHash as __ext_createHash } from "node:crypto";', 'const __ext_createHash = globalThis.__harnessCreateHash;');
  globalThis.__harnessCreateHash = createHash;
  for (const [name, cls] of Object.entries(stand)) {
    const line = `import { ${name} as __ext_${name} } from "cloudflare:workers";`;
    if (!src.includes(line)) throw new Error(`harness: the bundle does not import ${name} from cloudflare:workers`);
    src = src.replace(line, cls);
  }
  if (/^import\b/m.test(src)) throw new Error('harness: the bundle imports something else');
  globalThis.Cloudflare = { compatibilityFlags: { global_fetch_strictly_public: true } };
  const file = path.join(tmpDir, `worker-${randomBytes(4).toString('hex')}.mjs`);
  const entry = (/^\/\/ entry module: (__m\d+)$/m.exec(src) || [])[1];
  if (!entry) throw new Error('harness: the bundle does not name its entry module');
  // Test-only: the entry's named exports (SERVER_VERSION, __test) are added here,
  // never in the bundle (workerd allows only handlers as a main module's exports).
  await writeFile(file, src + `export const SERVER_VERSION = ${entry}.SERVER_VERSION;\nexport const __test = ${entry}.__test;\n`);
  const mod = await import(pathToFileURL(file).href);
  lastWorker = mod;
  return mod;
}
let lastWorker = null;

/**
 * A Durable Object namespace in memory: one instance per name, its storage a Map
 * whose every call yields to the event loop first (as a real storage call does),
 * so calls that do not wait for each other interleave. Calls through the stub are
 * async, like RPC. `Cls`: the class the bundle exports (PairingGate).
 * v4.25.0: `storage.sql` and `storage.transactionSync` over Node's own SQLite, made when first asked for (`storage.db`);
 * `namespace.breaks = (query, values) => true` lets that statement fail, as a used-up daily limit does.
 */
let DatabaseSync = null;
try { ({ DatabaseSync } = await import('node:sqlite')); } catch { /* Node before 22.13: no kept saves in the suites */ }
export const hasSql = () => DatabaseSync !== null;
export function sqlStorage(storage, ns) {
  const db = () => { if (!storage.db) storage.db = new DatabaseSync(':memory:'); return storage.db; };
  storage.sql = {
    exec(query, ...values) {
      if (values.some((v) => v === undefined || typeof v === 'boolean' || (v && typeof v === 'object'))) throw new Error('SqlStorage takes null, numbers, text and bytes only');
      if (/\b(BEGIN|COMMIT|ROLLBACK|SAVEPOINT)\b/i.test(query)) throw new Error('no transaction statements');
      if (ns.breaks && ns.breaks(query, values)) throw new Error('SECRET-DETAIL: rows of the day used up');
      const list = db().prepare(query).all(...values).map((x) => ({ ...x }));
      return { toArray: () => list, one: () => { if (list.length !== 1) throw new Error(`one(): ${list.length} rows`); return list[0]; } };
    },
  };
  storage.transactionSync = (fn) => {
    db().exec('BEGIN');
    try { const v = fn(); if (v && typeof v.then === 'function') throw new Error('transactionSync takes no promise'); db().exec('COMMIT'); return v; } catch (e) { db().exec('ROLLBACK'); throw e; }
  };
}
export function memoryDurableObjects(getClass) {
  const instances = new Map();
  const tick = () => new Promise((r) => setImmediate(r));
  const ns = {
    instances, breaks: null,
    idFromName: (name) => ({ name: String(name), toString() { return this.name; } }),
    get(id) {
      const key = String(id.name);
      if (!instances.has(key)) {
        const data = new Map();
        const storage = {
          async get(k) { await tick(); return data.has(k) ? structuredClone(data.get(k)) : undefined; },
          async put(k, v) { await tick(); data.set(k, structuredClone(v)); },
          async delete(k) { await tick(); return data.delete(k); },
        };
        sqlStorage(storage, ns);
        instances.set(key, new (getClass())({ storage, id }, {}));
      }
      const inst = instances.get(key);
      return new Proxy({}, { get: (_, m) => async (...args) => { await tick(); return structuredClone(await inst[m](...structuredClone(args))); } });
    },
  };
  return ns;
}

/** Workers KV in memory: get (text / json), put (expirationTtl, metadata), delete, list. Counts operations. */
export function memoryKV(clock = () => Date.now()) {
  const m = new Map();
  const ops = { get: 0, put: 0, delete: 0, list: 0 };
  const live = (k) => { const v = m.get(k); if (!v) return null; if (v.exp && clock() >= v.exp) { m.delete(k); return null; } return v; };
  return {
    ops, map: m,
    async get(key, opt) {
      ops.get++;
      const v = live(key);
      if (!v) return null;
      const type = typeof opt === 'string' ? opt : opt && opt.type;
      return type === 'json' ? JSON.parse(v.value) : v.value;
    },
    async getWithMetadata(key, opt) { const value = await this.get(key, opt); const v = live(key); return { value, metadata: v ? v.metadata ?? null : null }; },
    async put(key, value, opt = {}) {
      ops.put++;
      const exp = opt.expirationTtl ? clock() + opt.expirationTtl * 1000 : opt.expiration ? opt.expiration * 1000 : 0;
      m.set(key, { value: String(value), exp, metadata: opt.metadata });
    },
    async delete(key) { ops.delete++; m.delete(key); },
    async list({ prefix = '', limit = 1000, cursor } = {}) {
      ops.list++;
      const keys = [...m.keys()].filter((k) => k.startsWith(prefix) && live(k)).sort();
      const start = cursor ? Number(cursor) : 0;
      const page = keys.slice(start, start + limit);
      const done = start + limit >= keys.length;
      return { keys: page.map((name) => ({ name, metadata: m.get(name).metadata, expiration: m.get(name).exp ? Math.floor(m.get(name).exp / 1000) : undefined })), list_complete: done, cursor: done ? undefined : String(start + limit) };
    },
  };
}

/**
 * GitHub, stood in: the GraphQL head and blob queries and the REST raw read, for
 * one repository whose `curator-cloud` branch holds `files` at commit `oid`.
 * `truncateOver` makes GraphQL report larger blobs as truncated (REST then reads them).
 */
export function fakeGitHub({ files = new Map(), oid = 'a'.repeat(40), token = TOKEN, truncateOver = Infinity } = {}) {
  const s = { files, oid, token, truncateOver, requests: 0, graphql: 0, rest: 0, status: null, branchMissing: false, log: [] };
  s.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    s.requests++;
    const auth = (init.headers && (init.headers.authorization || init.headers.Authorization)) || '';
    s.log.push(url.replace(/\?.*$/, ''));
    if (!url.startsWith('https://api.github.com/')) throw new Error(`harness: the Worker fetched ${url}`);
    if (s.status) return new Response('{}', { status: s.status, headers: s.status === 403 ? { 'x-ratelimit-remaining': '0' } : {} });
    if (auth !== `Bearer ${s.token}`) return new Response('{"message":"Bad credentials"}', { status: 401 });
    const [owner, name] = REPO.split('/');
    if (url === 'https://api.github.com/graphql') {
      s.graphql++;
      const { query, variables } = JSON.parse(init.body);
      if (variables.o !== owner || variables.n !== name) return Response.json({ data: { repository: null }, errors: [{ type: 'NOT_FOUND' }] });
      if (query.includes('ref(qualifiedName')) {
        return Response.json({ data: { repository: { ref: s.branchMissing ? null : { target: { oid: s.oid } } } } });
      }
      const repo = {};
      for (const [k, v] of Object.entries(variables)) {
        if (!/^e\d+$/.test(k)) continue;
        const [at, ...rest] = v.split(':');
        const p = rest.join(':');
        const text = at === s.oid && s.files.has(p) ? s.files.get(p) : null;
        repo[`f${k.slice(1)}`] = text === null ? null : (text.length > s.truncateOver ? { text: text.slice(0, s.truncateOver), isTruncated: true } : { text, isTruncated: false });
      }
      return Response.json({ data: { repository: repo } });
    }
    const m = /^https:\/\/api\.github\.com\/repos\/([^/]+)\/([^/]+)\/contents\/(.+)\?ref=([0-9a-f]{40})$/.exec(url);
    if (m) {
      s.rest++;
      const p = m[3].split('/').map(decodeURIComponent).join('/');
      if (m[4] !== s.oid || !s.files.has(p)) return new Response('{"message":"Not Found"}', { status: 404 });
      return new Response(s.files.get(p), { status: 200 });
    }
    return new Response('{"message":"Not Found"}', { status: 404 });
  };
  return s;
}

export function makeEnv(extra = {}) {
  const pairing = memoryDurableObjects(() => {
    if (!lastWorker || typeof lastWorker.PairingGate !== 'function') throw new Error('harness: load the worker before using its Durable Object');
    return lastWorker.PairingGate;
  });
  return { OAUTH_KV: memoryKV(), PAIRING: pairing, GITHUB_TOKEN: TOKEN, ADMIN_SECRET: ADMIN, BACKUP_REPO: REPO, INDEX_BRANCH: 'curator-cloud', ...extra };
}

/** One request to the Worker; resolves after its waitUntil work. */
export async function request(worker, env, pathOrUrl, init = {}) {
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(p), passThroughOnException() {} };
  const res = await worker.default.fetch(new Request(pathOrUrl.startsWith('http') ? pathOrUrl : ORIGIN + pathOrUrl, init), env, ctx);
  await Promise.allSettled(pending);
  return res;
}

export async function admin(worker, env, p, body = undefined, secret = ADMIN) {
  const res = await request(worker, env, p, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* not json */ }
  return { status: res.status, json };
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');

/** Register a client (DCR), as Claude does when it has no client of its own here. */
export async function registerClient(worker, env, redirect = 'https://claude.ai/api/mcp/auth_callback') {
  const res = await request(worker, env, '/register', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'Claude', redirect_uris: [redirect], token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] }),
  });
  const j = await res.json();
  if (res.status !== 201 && res.status !== 200) throw new Error(`register ${res.status} ${JSON.stringify(j)}`);
  return { clientId: j.client_id, redirect };
}

/** Open the sign-in page: returns its HTML, the form handle, the cookie and the PKCE verifier. */
export async function openSignIn(worker, env, client, { scope = 'read offline_access' } = {}) {
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  const q = new URLSearchParams({ response_type: 'code', client_id: client.clientId, redirect_uri: client.redirect, code_challenge: challenge, code_challenge_method: 'S256', state: 'st8', resource: `${ORIGIN}/mcp`, scope });
  const res = await request(worker, env, `/authorize?${q}`);
  const html = await res.text();
  const handle = (/name="handle" value="([^"]+)"/.exec(html) || [])[1] || null;
  const cookie = (res.headers.get('set-cookie') || '').split(';')[0];
  return { status: res.status, html, handle, cookie, verifier, headers: res.headers };
}

/** Post the sign-in form. */
export async function submitCode(worker, env, page, code, decision = 'approve') {
  const form = new URLSearchParams({ handle: page.handle || '', code, decision, client: 'Claude', client_domain: '', host: 'claude.ai', loop: '' });
  const res = await request(worker, env, '/authorize', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: page.cookie }, body: form.toString() });
  return { status: res.status, location: res.headers.get('location'), html: res.status === 302 ? '' : await res.text() };
}

/** Exchange the code for tokens. */
export async function exchange(worker, env, client, location, verifier) {
  const code = new URL(location).searchParams.get('code');
  const res = await request(worker, env, '/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: client.redirect, client_id: client.clientId, code_verifier: verifier, resource: `${ORIGIN}/mcp` }).toString(),
  });
  return { status: res.status, json: await res.json() };
}

/** The whole sign-in, with a fresh pairing code from the admin channel. Returns the token answer. */
export async function signIn(worker, env, redirect = undefined) {
  const client = await registerClient(worker, env, redirect);
  const { json: pc } = await admin(worker, env, '/admin/pairing-code', {});
  const page = await openSignIn(worker, env, client);
  const sent = await submitCode(worker, env, page, pc.code);
  if (sent.status !== 302) throw new Error(`sign-in ${sent.status} ${sent.html.slice(0, 300)}`);
  const t = await exchange(worker, env, client, sent.location, page.verifier);
  if (t.status !== 200) throw new Error(`token ${t.status} ${JSON.stringify(t.json)}`);
  return { ...t.json, client };
}

let rpcId = 0;
/** One MCP request. `era`: 'modern' (2026-07-28, headers + _meta) or 'legacy' (2025-06-18). */
export async function mcp(worker, env, accessToken, method, params = {}, { era = 'modern', headers = {} } = {}) {
  const id = ++rpcId;
  const body = { jsonrpc: '2.0', id, method, params: era === 'modern' ? { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } : params };
  const h = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  if (accessToken) h.authorization = `Bearer ${accessToken}`;
  if (era === 'modern') { h['mcp-protocol-version'] = '2026-07-28'; h['mcp-method'] = method; if (method === 'tools/call') h['mcp-name'] = params.name; }
  else h['mcp-protocol-version'] = '2025-06-18';
  const res = await request(worker, env, '/mcp', { method: 'POST', headers: { ...h, ...headers }, body: JSON.stringify(body) });
  let json = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, json, headers: res.headers };
}

/** A tool's answer text (the first content item) and the footer. */
export async function tool(worker, env, accessToken, name, args = {}, opt) {
  const r = await mcp(worker, env, accessToken, 'tools/call', { name, arguments: args }, opt);
  if (!r.json || !r.json.result) throw new Error(`tools/call ${name}: ${r.status} ${JSON.stringify(r.json)}`);
  const c = r.json.result.content;
  return { text: c[0].text, footer: c[1] ? c[1].text : null, isError: !!r.json.result.isError, result: r.json.result };
}
