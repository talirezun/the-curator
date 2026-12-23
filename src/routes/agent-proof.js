/**
 * GET /api/agent-proof?harness=<id>&since=<ISO>: did this agent read the brain since then? (v4.24.0, src/brain/agent-proof.js)
 * Asked only while a person looks at the sentence they pasted. It writes nothing.
 */
import { Router } from 'express';
import { sameSiteOnly } from './setup-connect.js';
import { KNOWN_HARNESS_IDS } from '../brain/harness-names.js';
import { CLAUDE_APP_ROW } from '../brain/in-use.js';
import { agentProof } from '../brain/agent-proof.js';

const router = Router();
router.get('/', sameSiteOnly, async (req, res) => {
  const { harness, since, ...rest } = req.query;
  const t = typeof since === 'string' ? Date.parse(since) : NaN;
  if (Object.keys(rest).length || typeof harness !== 'string' || !(harness === CLAUDE_APP_ROW || KNOWN_HARNESS_IDS.includes(harness)) || !Number.isFinite(t)) {
    return res.status(400).json({ ok: false, reason: 'invalid', error: 'Name an agent and a time.' });
  }
  try { res.json({ ok: true, ...await agentProof(harness, t) }); } catch (err) {
    console.error('[agent-proof]', err && (err.code || err.name));
    res.status(500).json({ ok: false, reason: 'failed', error: 'The Curator could not read its log just now.' });
  }
});
export default router;
