/**
 * GET /api/glance — v4.19.0 (CONTRACT-v4190 §13): the widget's one reading, and
 * Home's three answers in one place (src/brain/glance.js). Loopback only like
 * the whole app; it refuses a declared cross-site read, because the rows hold
 * project names and other people's task titles. It writes nothing.
 */
import { Router } from 'express';
import { sameSiteOnly } from './setup-connect.js';
import { glance } from '../brain/glance.js';

const router = Router();
router.get('/', sameSiteOnly, async (req, res) => {
  if (Object.keys(req.query).length) return res.status(400).json({ ok: false, reason: 'unexpected_fields', error: 'This reading takes no options.' });
  try { res.json(await glance()); } catch (err) {
    console.error('[glance]', err && (err.code || err.name));
    res.status(500).json({ ok: false, reason: 'failed', error: 'The Curator could not read this just now.' });
  }
});
export default router;
