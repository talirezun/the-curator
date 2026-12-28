/**
 * src/routes/cloud-saves.js, at /api/cloud-saves: Look (src/brain/cloud-look.js). Undo is the app's own, in routes/health.js.
 *   GET / · GET /one?server=&n= · POST /plan-read { domain, sha, briefSha } · POST /bring-back, /set-aside { server, n } (or { server, name })
 * Exactly these keys, else 400; not there 404; any other no 409, with `why`. An error is never sent: its text can name a folder.
 */
import express from 'express';
import { gate, sameSiteOnly } from './setup-connect.js';
import { conflictResponse, hasActiveWrites, isUpdateInProgress, registerWrite } from '../brain/write-registry.js';
import { bringBack, lookList, lookOne, readPlan, setAside } from '../brain/cloud-look.js';

const router = express.Router();
const isSha = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const SAVE = { server: (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{2,62}$/.test(v), n: (v) => Number.isSafeInteger(v) && v >= 1 };   // the name becomes part of a path
const STRAY = { server: (v) => typeof v === 'string', name: (v) => typeof v === 'string' };   // these never do
const PLAN = { domain: (v) => typeof v === 'string', sha: isSha, briefSha: (v) => v === null || isSha(v) };
const fits = (o, tests) => !!o && typeof o === 'object' && Object.keys(o).length === Object.keys(tests).length && Object.keys(tests).every((k) => Object.hasOwn(o, k) && tests[k](o[k]));
const bad = (res) => res.status(400).json({ ok: false, why: 'bad-request' });
const send = (res, out) => res.status(out.ok ? 200 : out.why === 'not-there' ? 404 : 409).json(out);
const wrap = (fn) => (req, res) => fn(req, res).catch(() => { if (!res.headersSent) res.status(500).json({ ok: false, why: 'failed' }); });

/** While it runs it counts as a write itself: a backup or an update in the middle would send or replace half of it. */
const press = (tests, fn) => wrap(async (req, res) => {
  if (![tests].flat().some((t) => fits(req.body, t))) return bad(res);
  if (isUpdateInProgress() || hasActiveWrites()) { const { status, body } = conflictResponse('do this'); return res.status(status).json({ ok: false, why: 'busy', ...body }); }
  const release = registerWrite('Claude & ChatGPT', 'look');
  try { return send(res, await fn(req.body)); } finally { release(); }
});
router.get('/', sameSiteOnly, wrap(async (_req, res) => send(res, await lookList())));
router.get('/one', sameSiteOnly, wrap(async (req, res) => {
  const q = { ...req.query, n: /^\d+$/.test(req.query.n) ? Number(req.query.n) : null };
  return fits(q, SAVE) ? send(res, await lookOne(q.server, q.n)) : bad(res);
}));
router.post('/plan-read', gate, press(PLAN, (b) => readPlan(b.domain, b)));
router.post('/bring-back', gate, press(SAVE, (b) => bringBack(b.server, b.n)));
router.post('/set-aside', gate, press([SAVE, STRAY], (b) => setAside(b.server, b)));

export default router;
