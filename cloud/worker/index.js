/**
 * My Curator, the phone and web server (v4.21.0, Claude & ChatGPT, WP3).
 *
 * A Cloudflare Worker on the person's OWN free account. It answers Claude and
 * ChatGPT (web and phone) with the 13 read tools of the local MCP plus
 * ChatGPT's `search` and `fetch`, read from the cloud index that The Curator
 * publishes on the hidden branch `curator-cloud` of the person's Backup
 * repository (src/brain/cloud-index.js builds it; src/brain/cloud-index-read.js
 * reads it, here and in the parity suite). It never writes to GitHub.
 *
 * ROUTES
 *   /mcp                         MCP, Streamable HTTP (mcp.js); OAuth 2.1 bearer
 *                                tokens only (workers-oauth-provider, vendored)
 *   /.well-known/oauth-*         discovery (the library): protected-resource
 *                                metadata names the server "My Curator Cloud MCP"
 *   /authorize                   the sign-in page: the pairing code (pages.js)
 *   /token, /register            the library (token, refresh, revoke; DCR); CIMD on
 *                                (behind frontDoor(): strangers cannot use up KV's writes)
 *   /admin/*                     the desktop's channel, Bearer ADMIN_KEY, or ADMIN_SECRET while no key was made after it:
 *                                GET status, POST pairing-code, sign-out-all, github-token,
 *                                saves/recording, saves/take, saves/count (records.js, v4.25.0)
 *
 * BINDINGS (cloud-deploy.js WORKER_CONTRACT holds the same names): KV OAUTH_KV;
 * Durable Object PAIRING (class PairingGate: the pairing code, one call at a time);
 * secrets GITHUB_TOKEN (read only, the Backup repository) and ADMIN_SECRET
 * (≥ 32 characters, held by the desktop that set it up; it also seals the GitHub token and is never replaced),
 * ADMIN_KEY (the key of a computer that took the codes over later, v4.25.0); plain BACKUP_REPO
 * ("owner/name") and INDEX_BRANCH ("curator-cloud"). No log line is written
 * (onError is silent; Workers logs are off at deploy).
 */

import { OAuthProvider, AuthorizationError, CimdFetchError } from './vendor/workers-oauth-provider.js';
import { DEFINITIONS, WRITER_DEFINITIONS, SERVER_VERSION } from 'curator:definitions';
import { handleMcp, SERVER_TITLE } from './mcp.js';
import { backupWords } from './tools.js';
import { CLOUD_INDEX_FORMAT } from '../../src/brain/cloud-index-read.js';
import { openBranch, BRANCH, BranchError, forgetBranch } from './github.js';
import { listFrom, serverOf, takesNotes } from './records.js';
import { toolResult } from './writers.js';
import { json, sameSecret, validTimeZone } from './util.js';
import {
  readConfig, writeConfig, githubToken, sealToken, issuePairingCode, pairingState, checkPairingCode, notePage,
  dropPairingCode, openSignIn, appOf, noteSignedIn, noteAsked, appsState, forgetApps, __resetAskedMemo, PairingGate,
  askSaves, savesOn, noteSavesOn,
} from './state.js';
import { signInPage, messagePage, homePage, PAGE_CSP, PROBLEM_WORDS } from './pages.js';

export { SERVER_VERSION };
/** The Durable Object that counts pairing-code tries (state.js); workerd needs it exported by the main module. */
export { PairingGate };
/** For the offline suites only: reach no network, change no answer. */
export const __test = { forgetBranch, resetAskedMemo: __resetAskedMemo };
const USER = 'owner';
const SCOPES = ['read', 'offline_access'];

const html = (body, status = 200, headers = new Headers()) => {
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('content-security-policy', PAGE_CSP);
  headers.set('x-frame-options', 'DENY');
  headers.set('cache-control', 'no-store');
  headers.set('referrer-policy', 'no-referrer');
  return new Response(body, { status, headers });
};

function repoOf(env) { return typeof env.BACKUP_REPO === 'string' ? env.BACKUP_REPO.trim() : ''; }
function branchOf(env) {
  const b = typeof env.INDEX_BRANCH === 'string' && env.INDEX_BRANCH ? env.INDEX_BRANCH : BRANCH;
  return b === BRANCH ? b : BRANCH; // only the index branch, whatever the setting says
}

// ── what Claude and ChatGPT saved here (records.js) ─────────────────────────

const MAX_WRITE_BYTES = 160 * 1024;     // a whole request: a save of 128 KB and what stands around it
const WRITER_NAMES = WRITER_DEFINITIONS.map((d) => d.name);

/** What the owner's computer published last, or null. Never a reason to stop: a save is then judged by the list before. */
async function readList(branch) {
  try { const box = await branch().read('manifest.json'); return listFrom(box ? box.json : null); } catch { return null; }
}

/** What the kept saves add to handleMcp's `deps`. `{}` as long as no app may record and nothing was ever kept: then all is as before. */
async function recordingDeps(request, env, app, branch) {
  const server = request.method === 'POST' ? serverOf(request.url) : null;
  if (!server) return {};
  let state = null;
  try { state = await askSaves(env, server, 'state'); } catch {
    if (!await savesOn(env).catch(() => false)) return {};
  }
  /** Fails when the store sleeps, or falls asleep now: mcp.js then says "not saved", tools.js that something is missing. */
  const ask = async (what, asked) => { if (!state) throw new Error('store-asleep'); return askSaves(env, server, what, asked); };
  const recording = Boolean(state) && state.recording[app] === true;   // of the app that signed in: whatever it calls itself is a claim
  return {
    ...(recording ? { recording, writers: WRITER_DEFINITIONS, maxRequestBytes: MAX_WRITE_BYTES } : {}),
    // Also for an app that may not write any more: a chat that still knows the tool hears why.
    ...(!state || recording || state.kept ? {
      write: async (tool, args) => (WRITER_NAMES.includes(tool) ? toolResult(await ask('write', { app, tool, args, list: await readList(branch) })) : null),
    } : {}),
    ...(!state || Object.values(state.recording).includes(true) ? {
      overlay: (tool, args, result, manifest, scopes) => ask('show', {
        tool, args, result, scopes, list: listFrom(manifest), projects: (manifest.projects || []).map(({ domain, project }) => ({ domain, project })),
      }),
      takesNotes: (manifest, row) => Boolean(state) && takesNotes(manifest, row, server),
    } : {}),
  };
}

// ── the MCP endpoint, behind the provider ───────────────────────────────────

const apiHandler = {
  async fetch(request, env, ctx) {
    const cfg = await readConfig(env);
    const props = ctx.props || {};
    if (props.epoch !== cfg.epoch) {
      // Signed out by "Sign out every app": the grant predates it.
      return new Response(JSON.stringify({ error: 'invalid_token', error_description: 'Signed out. Connect again with a new pairing code.' }), {
        status: 401,
        headers: { 'content-type': 'application/json', 'www-authenticate': `Bearer error="invalid_token", resource_metadata="${new URL(request.url).origin}/.well-known/oauth-protected-resource/mcp"` },
      });
    }
    const gh = await githubToken(env, cfg);
    const branch = () => openBranch({ token: gh.token, repo: repoOf(env) });
    return handleMcp(request, {
      definitions: DEFINITIONS,
      version: SERVER_VERSION,
      repo: repoOf(env),
      timeZone: cfg.timeZone,
      openBranch: async () => branch(),
      ...(await recordingDeps(request, env, props.app || '', branch)),
      onAsked: () => { ctx.waitUntil(noteAsked(env, props.app || '').catch(() => {})); },
    });
  },
};

// ── everything else: the sign-in page, the admin channel ───────────────────

async function authorize(request, env) {
  const oauth = env.OAUTH_PROVIDER;
  try {
    if (request.method === 'GET') {
      const authReq = await oauth.parseAuthRequest(request);
      const details = await oauth.describeConsent(authReq);
      const st = await pairingState(env);
      const problem = st.active ? '' : st.expired ? PROBLEM_WORDS.expired() : PROBLEM_WORDS['no-code']();
      const consent = await oauth.beginConsent(authReq);
      await notePage(env, consent.handle);
      return html(signInPage(details, consent.handle, problem), 200, consent.headers);
    }
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'GET, POST' } });
    const form = await request.formData();
    const handle = String(form.get('handle') || '');
    if (form.get('decision') !== 'approve') {
      const denied = await oauth.denyConsent(request, handle);
      return new Response(null, { status: 302, headers: denied.headers });
    }
    const shown = {
      clientName: String(form.get('client') || '').slice(0, 200),
      clientDomain: String(form.get('client_domain') || '').slice(0, 200),
      redirectHost: String(form.get('host') || '').slice(0, 200),
      redirectIsLoopback: form.get('loop') === '1',
    };
    const check = await checkPairingCode(env, String(form.get('code') || ''), handle);
    if (!check.ok) {
      const line = check.reason === 'wrong' ? PROBLEM_WORDS.wrong(check.triesLeft) : PROBLEM_WORDS[check.reason]();
      return html(signInPage(shown, handle, line), check.reason === 'wrong' ? 401 : 403);
    }
    const approved = await oauth.approveConsent(request, handle);
    const cfg = await readConfig(env);
    const app = appOf(approved.request.redirectUri);
    const { redirectTo } = await oauth.completeAuthorization({
      request: approved.request,
      userId: USER,
      metadata: {},
      scope: approved.request.scope.filter((s) => SCOPES.includes(s)),
      props: { epoch: cfg.epoch, app },
    });
    // The desktop's picture says which app signed in; a note that fails never stops a sign-in.
    if (app) await noteSignedIn(env, app).catch(() => {});
    approved.headers.set('Location', redirectTo);
    return new Response(null, { status: 302, headers: approved.headers });
  } catch (err) {
    if (err instanceof AuthorizationError && err.redirectTo) return Response.redirect(err.redirectTo, 302);
    if (err instanceof AuthorizationError) return html(messagePage('This sign-in cannot go on', `${err.description || 'The request is not valid.'} Start again from Claude or ChatGPT.`), 400);
    if (err instanceof CimdFetchError) return html(messagePage('This app could not be checked', 'Its description could not be read. Try again from Claude or ChatGPT.'), 400);
    throw err;
  }
}

/** The desktop's channel. Every route needs `Authorization: Bearer <ADMIN_KEY>`; ADMIN_SECRET opens it only while there is no ADMIN_KEY. */
async function adminRoute(request, env, path) {
  const sealing = typeof env.ADMIN_SECRET === 'string' ? env.ADMIN_SECRET : '';
  const secret = sealing && typeof env.ADMIN_KEY === 'string' ? env.ADMIN_KEY : sealing;   // never one without the key that seals
  const auth = request.headers.get('authorization') || '';
  const given = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  // Compared in constant time even when the secret is missing, then refused.
  const okSecret = await sameSecret(given, secret || '\u0000no-admin-secret');
  if (secret.length < 32 || !okSecret) return json({ ok: false, error: 'not-allowed' }, 401);
  let body = {};
  if (request.method === 'POST') {
    try { body = (await request.json()) || {}; } catch { body = {}; }
    if (typeof body !== 'object' || Array.isArray(body)) body = {};
  }
  const cfg = await readConfig(env);

  if (path === '/admin/status' && (request.method === 'GET' || request.method === 'POST')) {
    const gh = await githubToken(env, cfg);
    const out = {
      ok: true, version: SERVER_VERSION, repo: repoOf(env), branch: branchOf(env),
      githubToken: gh.source, asOf: null, asOfWords: null, indexCurator: null,
      pairing: await pairingState(env),
      ...(await appsState(env, () => env.OAUTH_PROVIDER.listUserGrants(USER, { limit: 100 }))), timeZone: cfg.timeZone,
    };
    try {
      const branch = openBranch({ token: gh.token, repo: repoOf(env) });
      const box = await branch.read('manifest.json');
      const m = box ? box.json : null;
      if (!m) throw new BranchError('not-published', 'no index');
      out.asOf = m.asOf || null; out.indexCurator = m.curator || null;
      out.indexFormat = m.format; out.formatOk = m.format === CLOUD_INDEX_FORMAT;
      out.asOfWords = backupWords(m, cfg.timeZone);
    } catch (err) {
      out.github = err instanceof BranchError ? { ok: false, reason: err.reason } : { ok: false, reason: 'index-unreadable' };
    }
    return json(out);
  }
  if (request.method !== 'POST') return json({ ok: false, error: 'not-found' }, 404);
  if (path === '/admin/pairing-code') {
    if (body.timeZone !== undefined) {
      const tz = validTimeZone(body.timeZone);
      if (tz && tz !== cfg.timeZone) await writeConfig(env, { ...cfg, timeZone: tz });
    }
    return json({ ok: true, ...(await issuePairingCode(env)) });
  }
  if (path === '/admin/sign-out-all') {
    await writeConfig(env, { ...cfg, epoch: (cfg.epoch || 1) + 1 });
    await dropPairingCode(env);
    await forgetApps(env);
    let signedOut = 0;
    let cursor;
    const oauth = env.OAUTH_PROVIDER;
    do {
      const page = await oauth.listUserGrants(USER, cursor ? { cursor } : {});
      for (const g of page.items) { await oauth.revokeGrant(g.id, USER); signedOut++; }
      cursor = page.cursor;
    } while (cursor);
    return json({ ok: true, signedOut });
  }
  if (path === '/admin/github-token') {
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!/^(github_pat_|ghp_|gho_|ghu_|ghs_)[A-Za-z0-9_]{20,255}$/.test(token)) return json({ ok: false, error: 'not-a-github-token' }, 422);
    try {
      await openBranch({ token, repo: repoOf(env) }).head();
    } catch (err) {
      // A token that cannot read is not kept. "not-published" still proves it reads the repository.
      if (!(err instanceof BranchError) || err.reason !== 'not-published') {
        return json({ ok: false, error: err instanceof BranchError ? err.reason : 'github-error' }, 422);
      }
    }
    await writeConfig(env, { ...cfg, token: await sealToken(env, token), tokenSetAt: new Date().toISOString() });
    return json({ ok: true });
  }
  const question = (/^\/admin\/saves\/(recording|take|count)$/.exec(path) || [])[1];
  const server = question ? serverOf(request.url) : null;
  if (server) {
    // Read anew: a computer that has just published asks at once, and the list this isolate remembers for 15 seconds
    // would tell it that nothing has left.
    forgetBranch();
    const { token } = await githubToken(env, cfg);
    const list = await readList(() => openBranch({ token, repo: repoOf(env) }));
    try {
      const answer = await askSaves(env, server, 'admin', { question, body, list });
      // It changes only a sentence while the store sleeps: that it could not be written is no reason to refuse the switch.
      if (answer.recording) await noteSavesOn(env, Object.values(answer.recording).includes(true)).catch(() => {});
      return json(answer);   // a wrong wish too is a 200, with `ok: false`: another status means another thing to the app
    } catch { return json({ ok: false, error: 'store-asleep' }, 503); }   // never "nothing waits"
  }
  return json({ ok: false, error: 'not-found' }, 404);
}

const defaultHandler = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/authorize') return authorize(request, env);
    if (url.pathname.startsWith('/admin/')) return adminRoute(request, env, url.pathname);
    if (url.pathname === '/' && request.method === 'GET') return html(homePage());
    return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  },
};

// One provider per address (the resource must be exactly the URL the person
// typed: https://<worker>.<subdomain>.workers.dev/mcp).
const providers = new Map();
export function providerFor(origin) {
  let p = providers.get(origin);
  if (!p) {
    p = new OAuthProvider({
      apiRoute: '/mcp',
      apiHandler,
      defaultHandler,
      authorizeEndpoint: '/authorize',
      tokenEndpoint: '/token',
      clientRegistrationEndpoint: '/register',
      scopesSupported: SCOPES,
      resourceMetadata: {
        resource: `${origin}/mcp`,
        authorization_servers: [origin],
        resource_name: SERVER_TITLE,
        bearer_methods_supported: ['header'],
      },
      clientIdMetadataDocumentEnabled: true,
      accessTokenTTL: 3600,
      refreshTokenTTL: 365 * 24 * 3600,
      refreshTokenIdleTTL: 60 * 24 * 3600,
      onError: () => {},
    });
    providers.set(origin, p);
  }
  return p;
}

/**
 * What a stranger who knows the address may cost (v4.22.0, audit B1): the free
 * plan has 1,000 KV writes a day, and when they are used up the hourly refresh of
 * every signed-in app fails. The library writes on three open paths, so each is
 * stopped here first. → a Response, or null (go on to the library).
 *   /register, GET /authorize   counted in the Durable Object (state.js openSignIn)
 *   POST /token                 must carry a code or token of a grant that exists. The
 *                               library stores the client's description and marks its
 *                               signed statement as used BEFORE it looks at the code.
 */
async function frontDoor(request, env) {
  const { pathname } = new URL(request.url);
  const registers = pathname === '/register' && request.method === 'POST';
  if (registers || (pathname === '/authorize' && request.method === 'GET')) {
    if (await openSignIn(env)) return null;
    const line = PROBLEM_WORDS.closed();
    const wait = String(Math.ceil((86400000 - (Date.now() % 86400000)) / 1000));
    return registers
      ? json({ error: 'temporarily_unavailable', error_description: line }, 429, { 'retry-after': wait })
      : html(messagePage('Sign-in is closed for today', line), 429, new Headers({ 'retry-after': wait }));
  }
  if (pathname === '/token' && request.method === 'POST') {
    let form;
    try { form = await request.clone().formData(); } catch { return null; } // the library refuses it, and writes nothing
    for (const name of ['code', 'refresh_token', 'token']) {
      const parts = String(form.get(name) || '').split(':');
      if (parts.length === 3 && parts[0] === USER && parts[1] && await env.OAUTH_KV.get(`grant:${USER}:${parts[1]}`) !== null) return null;
    }
    // Revoking a token nobody knows is a success (RFC 7009 §2.2).
    if (form.get('token') && !form.get('grant_type')) return new Response('', { status: 200 });
    return json({ error: 'invalid_grant', error_description: 'This sign-in is not known here. Connect again with a new pairing code.' }, 400);
  }
  return null;
}

export default {
  async fetch(request, env, ctx) {
    return await frontDoor(request, env) || providerFor(new URL(request.url).origin).fetch(request, env, ctx);
  },
};
