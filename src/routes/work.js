/**
 * GET /api/work?range=day|week|month&agent=&computer=&day=YYYY-MM-DD&since=<ISO time> — v4.23.0: Pro's Home.
 * What was saved in every project, when, and where another agent or computer stepped in
 * (src/brain/work-history.js). It refuses a declared cross-site read, because the rows hold
 * project names and headlines. It writes nothing and starts no git.
 */
import { Router } from 'express';
import { sameSiteOnly } from './setup-connect.js';
import { workHistory, RANGES } from '../brain/work-history.js';

const router = Router();
const FIELDS = new Set(['range', 'agent', 'computer', 'day', 'since']);
const refuse = (res, reason, error) => res.status(400).json({ ok: false, reason, error });

router.get('/', sameSiteOnly, async (req, res) => {
  const q = req.query;
  if (Object.keys(q).some((k) => !FIELDS.has(k) || typeof q[k] !== 'string' || q[k].length > 120)) return refuse(res, 'unexpected_fields', 'This reading takes a range, an agent, a computer, a day and a time.');
  if (q.range !== undefined && !Object.prototype.hasOwnProperty.call(RANGES, q.range)) return refuse(res, 'invalid_range', 'The range is day, week or month.');
  if (q.day !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(q.day)) return refuse(res, 'invalid_day', 'The day is written like 2026-12-22.');
  const since = q.since === undefined ? undefined : /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(q.since) ? Date.parse(q.since) : NaN;
  if (Number.isNaN(since)) return refuse(res, 'invalid_since', 'The time is written like 2026-12-22T18:20:00.000Z.');
  try { res.json(await workHistory({ ...q, since })); } catch (err) {
    console.error('[work]', err && (err.code || err.name));
    res.status(500).json({ ok: false, reason: 'failed', error: 'The Curator could not read the save history just now.' });
  }
});
export default router;
