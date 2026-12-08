/**
 * /api/published-dates — F4 B (2026-12-07): Wiki health's "Add publication
 * dates". Preview, then a user-pressed fix of ONE domain; deterministic and
 * free (no model), undoable from that domain's Wiki health › Recent changes
 * for 30 days. Nothing here takes a page or a date from the body: the plan is
 * recomputed on the server and the body carries only the domain and the
 * preview's basis. A read-only mirror is refused.
 */
import { Router } from 'express';
import { planPublishedDates, publicPublishedPlan, applyPublishedDates, chooseItems } from '../brain/published-fill.js';
import { domainPath } from '../brain/files.js';
import { getSyncJob } from '../brain/sync-job.js';
import {
  registerWrite, acquireFileLock, hasActiveWrites, isUpdateInProgress, conflictResponse,
} from '../brain/write-registry.js';

const router = Router();
const BASIS_RE = /^pd-[0-9a-f]{40}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9\-_]*$/i;

function fail(res, status, code, error, extra = {}) {
  return res.status(status).json({ ok: false, error, code, ...extra });
}

function planError(res, err) {
  if (err.status === 404) return fail(res, 404, 'unknown-domain', 'No domain by that name.');
  if (err.code === 'read-only') return fail(res, 409, 'read-only', err.message);
  console.error('[published-dates]', err.message);
  return fail(res, 500, 'published-dates-failed', 'The Curator could not read the summaries.');
}

router.get('/preview', async (req, res) => {
  const domain = typeof req.query.domain === 'string' ? req.query.domain : '';
  if (!SLUG_RE.test(domain)) return fail(res, 400, 'invalid-domain', 'That is not a domain name.');
  try {
    res.json({ ok: true, ...publicPublishedPlan(await planPublishedDates(domain)) });
  } catch (err) { planError(res, err); }
});

router.post('/fix', async (req, res) => {
  const basis = req.body && req.body.basis;
  const domain = req.body && typeof req.body.domain === 'string' ? req.body.domain : '';
  if (!SLUG_RE.test(domain)) return fail(res, 400, 'invalid-domain', 'That is not a domain name.');
  if (typeof basis !== 'string' || !BASIS_RE.test(basis)) return fail(res, 400, 'invalid-basis', 'The preview is missing; check again.');
  // The pages the person un-ticked in the preview (optional): the write is the
  // previewed list minus these, nothing else.
  const skip = req.body && req.body.skip !== undefined ? req.body.skip : [];
  if (!Array.isArray(skip) || skip.length > 5000 || skip.some((p) => typeof p !== 'string' || p.length > 300)) {
    return fail(res, 400, 'invalid-skip', 'The list of left-out pages is not valid; check again.');
  }
  if (getSyncJob().running) return fail(res, 409, 'sync-busy', 'A backup is running; try again when it has finished.');
  if (hasActiveWrites() || isUpdateInProgress()) {
    const { status, body } = conflictResponse('add publication dates');
    return res.status(status).json({ ok: false, code: 'domain-busy', ...body });
  }
  // Validate the domain (404, read-only) before taking any lock.
  try { await planPublishedDates(domain, { ignoreBusy: true }); }
  catch (err) { return planError(res, err); }
  const releases = [];
  let out;
  try {
    releases.push(registerWrite(domain, 'published-dates'));
    const lock = await acquireFileLock(domainPath(domain), { op: 'published-dates' });
    if (!lock) {
      const { status, body } = conflictResponse('add publication dates');
      out = [status, { ok: false, code: 'domain-busy', ...body }];
    } else {
      releases.push(lock);
      const plan = await planPublishedDates(domain, { ignoreBusy: true });
      if (plan.basis !== basis) out = [409, { ok: false, code: 'basis-stale', error: 'Something changed since the preview; check again.' }];
      else {
        const chosen = chooseItems(plan, skip);
        if (!chosen) out = [409, { ok: false, code: 'basis-stale', error: 'Something changed since the preview; check again.' }];
        else if (!chosen.items.length) out = [200, { ok: true, added: 0, undo: null }];
        else {
          const r = await applyPublishedDates(domain, chosen);
          out = [200, { ok: true, added: r.added, undo: r.undo }];
        }
      }
    }
  } catch (err) {
    console.error('[published-dates fix]', err.message);
    out = err.code === 'undo-copy-failed'
      ? [507, { ok: false, code: 'undo-copy-failed', error: err.message }]
      : [500, { ok: false, code: err.code === 'changed' ? 'basis-stale' : 'published-dates-failed',
        error: (err.undoFailed ? 'Some dates may have been added — check again: ' : 'Nothing was changed: ') + String(err.message || '').slice(0, 300) }];
  } finally {
    for (const r of releases.reverse()) { try { await r(); } catch { /* best-effort */ } }
  }
  res.status(out[0]).json(out[1]);
});

export default router;
