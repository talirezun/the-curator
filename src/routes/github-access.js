/**
 * src/routes/github-access.js — v4.20.0 (F66): Setup › GitHub access, at
 * /api/github-access.
 *
 *   GET    /            the rows: every GitHub token of this computer. Local, asks nobody
 *   POST   /refresh     { row?, repo? }        a person opened the page: ask GitHub what is not known
 *   POST   /check       { row, token }  what a pasted token opens; writes nothing
 *   POST   /look        { use, repo, token }  the same for a first connection, whose repository is no row yet
 *   PUT    /:row        { token }       check again, then save through the writer that exists
 *   `repo` ("owner/name", beside any row): the repository a page came here for, before anything uses it
 *   DELETE /:row                        remove a read-only token of "Your code"
 *
 * A TOKEN COMES IN BY A BODY AND NEVER GOES OUT: no answer, address, log line
 * or error holds it or a part of it. Every request that does something needs the
 * Origin of the app's own page (Setup's gate); a save and a removal wait for a
 * running write like every other credential write.
 */
import express from 'express';
import { gate, sameSiteOnly } from './setup-connect.js';
import { backupFacts } from './setup-overview.js';
import { replaceBackupToken } from './sync.js';
import { replaceConnectionToken } from './sharedbrain.js';
import { accessRows, refreshAccess, checkToken, lookFor, saveToken, removeToken, parseRowId, tokenShape } from '../brain/github-access.js';
import { parseGitHubRemote } from '../brain/github-read-client.js';
import { hasActiveWrites, isUpdateInProgress, conflictResponse } from '../brain/write-registry.js';

const router = express.Router();

export const ACCESS_WORDS = Object.freeze({
  bad_request: 'That request was not understood, so nothing was changed.',
  gone: 'That token is no longer listed here. Nothing was changed.',
  shape: 'That doesn’t look like a GitHub token. Copy the whole token from GitHub (it starts with github_pat_ or ghp_) and paste it again. Nothing was changed.',
  'not-enough': 'GitHub didn’t confirm what this token has to do. Nothing was changed.',
  'not-removable': 'This token is removed where its connection is. Nothing was changed.',
  config_unreadable: 'Your settings file could not be read, so nothing was saved: saving now would have erased everything in it.',
  write_failed: 'The token could not be saved on this computer. Nothing was changed.',
  failed: 'GitHub access could not be read just now.',
});
const STATUS = { bad_request: 400, gone: 404, shape: 400, 'not-enough': 409, 'not-removable': 409, config_unreadable: 409, write_failed: 500, failed: 500 };
const refuse = (res, reason, extra = {}) => res.status(STATUS[reason] || 400).json({ ok: false, reason, error: ACCESS_WORDS[reason] || ACCESS_WORDS.failed, ...extra });

/** Exactly the named fields, all strings; `?` marks an optional one. */
function bodyOf(req, names) {
  const b = req.body === undefined ? {} : req.body;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const all = names.map((n) => n.replace('?', ''));
  if (Object.keys(b).some((k) => !all.includes(k) || typeof b[k] !== 'string')) return null;
  return names.every((n) => n.endsWith('?') || Object.hasOwn(b, n)) ? b : null;
}
// An unexpected failure is never sent: its text could in principle carry the token.
const wrap = (fn) => (req, res) => Promise.resolve(fn(req, res)).catch(() => { if (!res.headersSent) refuse(res, 'failed'); });
const noWrites = (what) => (req, res, next) => {
  if (!isUpdateInProgress() && !hasActiveWrites()) return next();
  const { status, body } = conflictResponse(what);
  return res.status(status).json(body);
};
const repoOf = (b) => { if (b.repo === undefined) return null; const p = parseGitHubRemote(b.repo); return p ? `${p.owner}/${p.repo}` : undefined; };
const rowsNow = async (repo = null, row = null) => ({ ok: true, rows: await accessRows({ backup: await backupFacts(), repo, row }) });

router.get('/', sameSiteOnly, wrap(async (_req, res) => { res.json(await rowsNow()); }));

router.post('/refresh', gate, wrap(async (req, res) => {
  const b = bodyOf(req, ['row?', 'repo?']);
  const repo = b ? repoOf(b) : null;
  if (!b || repo === undefined || (b.row !== undefined && !parseRowId(b.row))) return refuse(res, 'bad_request');
  const r = await refreshAccess({ row: b.row || null, repo, backup: await backupFacts() });
  res.json({ ...(await rowsNow(repo, b.row || null)), reached: r.reached });
}));

router.post('/check', gate, wrap(async (req, res) => {
  const b = bodyOf(req, ['row', 'token', 'repo?']);
  const repo = b ? repoOf(b) : null;
  if (!b || repo === undefined || !parseRowId(b.row)) return refuse(res, 'bad_request');
  if (!tokenShape(b.token)) return refuse(res, 'shape');
  const see = await checkToken(b.row, b.token, { backup: await backupFacts(), repo });
  return see ? res.json(see) : refuse(res, 'gone');
}));

router.post('/look', gate, wrap(async (req, res) => {
  const b = bodyOf(req, ['use', 'repo', 'token']);
  const repo = b ? repoOf(b) : null;
  if (!b || !repo || !['backup', 'sharedbrain'].includes(b.use)) return refuse(res, 'bad_request');
  if (!tokenShape(b.token)) return refuse(res, 'shape');
  return res.json(await lookFor(repo, b.token, 'rw'));
}));

router.put('/:row', gate, noWrites('replace a GitHub token'), wrap(async (req, res) => {
  const b = bodyOf(req, ['token', 'repo?']);
  const repo = b ? repoOf(b) : null;
  if (!b || repo === undefined || !parseRowId(req.params.row)) return refuse(res, 'bad_request');
  const asOut = (r) => (r.status === 200 ? { ok: true } : r);
  const out = await saveToken(req.params.row, b.token, {
    backup: await backupFacts(), repo,
    replaceBackup: async (t) => asOut(await replaceBackupToken(t)),
    replaceSharedBrain: async (id, t) => asOut(await replaceConnectionToken(id, t)),
  });
  // v4.21.0 (WP5): Phone & web's save says whether its server took the new token (`server`), never the token.
  if (out.ok) return res.json({ ...(await rowsNow()), ...(out.server ? { server: out.server } : {}) });
  if (out.reason === 'refused-by-writer') return res.status(out.status).json({ ok: false, reason: out.reason, error: ACCESS_WORDS.failed, ...(out.body || {}) });
  return refuse(res, out.reason, out.see ? { see: out.see } : {});
}));

router.delete('/:row', gate, noWrites('remove a GitHub token'), wrap(async (req, res) => {
  if (req.body && typeof req.body === 'object' && Object.keys(req.body).length) return refuse(res, 'bad_request');
  const out = removeToken(req.params.row);
  return out.ok ? res.json(await rowsNow()) : refuse(res, out.reason);
}));

export default router;
