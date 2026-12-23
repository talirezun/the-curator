/**
 * GET /api/all-projects?since=<ISO time> — v4.24.0: "All projects", the first page of Agents' brain in Pro
 * (src/brain/all-projects.js). It refuses a declared cross-site read: the answer holds names of projects and tasks.
 * It writes nothing and starts no git.
 */
import { Router } from 'express';
import { sameSiteOnly } from './setup-connect.js';
import { allProjects } from '../brain/all-projects.js';

const router = Router();

router.get('/', sameSiteOnly, async (req, res) => {
  const { since, ...rest } = req.query;
  const at = since === undefined ? NaN : typeof since === 'string' && since.length <= 40 ? Date.parse(since) : null;
  if (Object.keys(rest).length || at === null || (since !== undefined && !Number.isFinite(at))) return res.status(400).json({ ok: false, reason: 'unexpected_fields', error: 'This reading takes only the time you last looked.' });
  try { res.json(await allProjects({ since: at })); } catch (err) {
    console.error('[all-projects]', err && (err.code || err.name));
    res.status(500).json({ ok: false, reason: 'failed', error: 'The Curator could not read your projects just now.' });
  }
});
export default router;
