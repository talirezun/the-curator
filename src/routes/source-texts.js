/**
 * /api/source-texts — v4.22.0: Wiki health's "Keep the full text" for sources that were
 * added before it was kept. Preview, then a person's press for ONE domain; no model, no
 * cost, undoable from that domain's Wiki health › Recent changes for 30 days. The plan is
 * recomputed on the server; the body carries only the domain, the preview's basis and
 * what the person left out. A read-only mirror is refused.
 */
import { Router } from 'express';
import { planKeptTexts, applyKeptTexts, chooseKept } from '../brain/source-text.js';
import { domainPath } from '../brain/files.js';
import { getSyncJob } from '../brain/sync-job.js';
import {
  registerWrite, acquireFileLock, hasActiveWrites, isUpdateInProgress, conflictResponse,
} from '../brain/write-registry.js';

const router = Router();
const BASIS_RE = /^kt-[0-9a-f]{40}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9\-_]*$/i;

function fail(res, status, code, error, extra = {}) {
  return res.status(status).json({ ok: false, error, code, ...extra });
}

function planError(res, err) {
  if (err.status === 404) return fail(res, 404, 'unknown-domain', 'No domain by that name.');
  if (err.code === 'read-only') return fail(res, 409, 'read-only', err.message);
  console.error('[source-texts]', err.message);
  return fail(res, 500, 'source-texts-failed', 'The Curator could not read the sources.');
}

router.get('/preview', async (req, res) => {
  const domain = typeof req.query.domain === 'string' ? req.query.domain : '';
  if (!SLUG_RE.test(domain)) return fail(res, 400, 'invalid-domain', 'That is not a domain name.');
  try {
    const plan = await planKeptTexts(domain);
    // Never a path of this computer: the page and the file's name say enough.
    res.json({ ok: true, ...plan, items: plan.items.map(({ path, source, bytes }) => ({ path, source, bytes })) });
  } catch (err) { planError(res, err); }
});

router.post('/keep', async (req, res) => {
  const basis = req.body && req.body.basis;
  const domain = req.body && typeof req.body.domain === 'string' ? req.body.domain : '';
  if (!SLUG_RE.test(domain)) return fail(res, 400, 'invalid-domain', 'That is not a domain name.');
  if (typeof basis !== 'string' || !BASIS_RE.test(basis)) return fail(res, 400, 'invalid-basis', 'The preview is missing; check again.');
  // What the person left out in the preview (optional): the write is the
  // previewed list minus these, nothing else.
  const skip = req.body && req.body.skip !== undefined ? req.body.skip : [];
  if (!Array.isArray(skip) || skip.length > 5000 || skip.some((p) => typeof p !== 'string' || p.length > 300)) {
    return fail(res, 400, 'invalid-skip', 'The list of left-out sources is not valid; check again.');
  }
  if (getSyncJob().running) return fail(res, 409, 'sync-busy', 'A backup is running; try again when it has finished.');
  if (hasActiveWrites() || isUpdateInProgress()) {
    const { status, body } = conflictResponse('keep the full text of sources');
    return res.status(status).json({ ok: false, code: 'domain-busy', ...body });
  }
  // The domain (404, read-only) and the preview are checked before any lock: reading the
  // originals takes seconds, and nothing else may wait for that. The write checks each
  // text against the plan once more.
  let plan;
  try { plan = await planKeptTexts(domain); } catch (err) { return planError(res, err); }
  const chosen = plan.basis === basis ? chooseKept(plan, skip) : null;
  if (!chosen) return fail(res, 409, 'basis-stale', 'Something changed since the preview; check again.');
  if (!chosen.items.length && !chosen.gone.length) return res.json({ ok: true, kept: 0, removed: 0, undo: null });
  const releases = [];
  let out;
  try {
    releases.push(registerWrite(domain, 'source-texts'));
    const lock = await acquireFileLock(domainPath(domain), { op: 'source-texts' });
    if (!lock) {
      const { status, body } = conflictResponse('keep the full text of sources');
      out = [status, { ok: false, code: 'domain-busy', ...body }];
    } else {
      releases.push(lock);
      out = [200, { ok: true, ...await applyKeptTexts(domain, chosen) }];
    }
  } catch (err) {
    console.error('[source-texts keep]', err.message);
    out = err.code === 'undo-copy-failed'
      ? [507, { ok: false, code: 'undo-copy-failed', error: err.message }]
      : [500, { ok: false, code: err.code === 'changed' ? 'basis-stale' : 'source-texts-failed',
        error: (err.undoFailed ? 'Some texts may have been kept — check again: ' : 'Nothing was changed: ') + String(err.message || '').slice(0, 300) }];
  } finally {
    for (const r of releases.reverse()) { try { await r(); } catch { /* best-effort */ } }
  }
  res.status(out[0]).json(out[1]);
});

export default router;
