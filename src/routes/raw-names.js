/**
 * /api/raw-names — v4.12.0 (C-12): preview and fix garbled original-file names.
 * The fix is user-pressed, previewed (basis), all-or-nothing per domain, and
 * undoable from that domain's Wiki health › Recent changes for 30 days.
 * Nothing here takes a path from the body: the plan is recomputed on the
 * server and the body carries only the preview's basis.
 */
import { Router } from 'express';
import { planRawNames, publicPlan, applyDomainRenames } from '../brain/raw-names.js';
import { domainPath, domainDisplayName } from '../brain/files.js';
import { getSyncJob } from '../brain/sync-job.js';
import {
  registerWrite, acquireFileLock, hasActiveWrites, isUpdateInProgress, conflictResponse,
} from '../brain/write-registry.js';

const router = Router();
const BASIS_RE = /^rn-[0-9a-f]{40}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9\-_]*$/i;

function fail(res, status, code, error, extra = {}) {
  return res.status(status).json({ ok: false, error, code, ...extra });
}

router.get('/preview', async (req, res) => {
  const domain = typeof req.query.domain === 'string' && req.query.domain ? req.query.domain : null;
  if (domain !== null && !SLUG_RE.test(domain)) return fail(res, 400, 'invalid-domain', 'That is not a domain name.');
  try {
    const plan = await planRawNames({ domain });
    res.json({ ok: true, ...publicPlan(plan) });
  } catch (err) {
    if (err.status === 404) return fail(res, 404, 'unknown-domain', 'No domain by that name.');
    console.error('[raw-names preview]', err.message);
    fail(res, 500, 'raw-names-failed', 'The Curator could not read the original files.');
  }
});

router.post('/fix', async (req, res) => {
  const basis = req.body && req.body.basis;
  const domain = req.body && typeof req.body.domain === 'string' && req.body.domain ? req.body.domain : null;
  if (typeof basis !== 'string' || !BASIS_RE.test(basis)) return fail(res, 400, 'invalid-basis', 'The preview is missing; check again.');
  if (domain !== null && !SLUG_RE.test(domain)) return fail(res, 400, 'invalid-domain', 'That is not a domain name.');
  if (getSyncJob().running) return fail(res, 409, 'sync-busy', 'A backup is running; try again when it has finished.');
  if (hasActiveWrites() || isUpdateInProgress()) {
    const { status, body } = conflictResponse('fix garbled file names');
    return res.status(status).json({ ok: false, code: 'domain-busy', ...body });
  }
  let plan;
  try { plan = await planRawNames({ domain }); }
  catch (err) {
    if (err.status === 404) return fail(res, 404, 'unknown-domain', 'No domain by that name.');
    return fail(res, 500, 'raw-names-failed', 'The Curator could not read the original files.');
  }
  const domains = [...new Set(plan._fixable.map((i) => i.domain))].sort();
  // Every answer is composed first and sent only after the locks are released,
  // so the next request never meets this one's lock.
  const releases = [];
  let out;
  try {
    out = await fixUnderLocks(domain, domains, basis, releases);
  } catch (err) {
    console.error('[raw-names fix]', err.message);
    out = err.code === 'undo-copy-failed'
      ? [507, { ok: false, code: 'undo-copy-failed', error: err.message }]
      : [500, { ok: false, code: 'raw-names-failed', error: 'Nothing was renamed in the domain that failed: ' + String(err.message || '').slice(0, 300) }];
  } finally {
    for (const r of releases.reverse()) { try { await r(); } catch { /* best-effort */ } }
  }
  res.status(out[0]).json(out[1]);
});

async function fixUnderLocks(domain, domains, basis, releases) {
  for (const d of domains) {
    const rel = registerWrite(d, 'raw-rename');
    releases.push(rel);
    const lock = await acquireFileLock(domainPath(d), { op: 'raw-rename' });
    if (!lock) {
      const { status, body } = conflictResponse('fix garbled file names');
      return [status, { ok: false, code: 'domain-busy', ...body }];
    }
    releases.push(lock);
  }
  // Recompute under the locks (our own registration is not "busy"); the basis
  // must match what the user saw.
  const now = await planRawNames({ domain, ignoreBusy: true });
  if (now.basis !== basis) return [409, { ok: false, code: 'rename-basis-stale', error: 'Something changed since the preview; check again.' }];
  let fixed = 0;
  const skipped = [];
  const undo = [];
  const summaryNotes = [];
  // Each domain is all-or-nothing ON ITS OWN (audit F5): a domain that fails
  // is put back and named in `failed`; the domains already fixed stay fixed
  // and their undo records are answered, so the drawer can say both.
  const failed = [];
  for (const d of domains) {
    try {
      const r = await applyDomainRenames(d, now._fixable.filter((i) => i.domain === d));
      fixed += r.fixed;
      skipped.push(...r.skipped);
      summaryNotes.push(...r.summaryNotes);
      if (r.undo) undo.push(r.undo);
    } catch (err) {
      console.error('[raw-names fix]', d, err.message);
      failed.push({
        domain: d, name: await domainDisplayName(d), code: err.code || 'raw-names-failed',
        error: String(err.message || 'The names could not be fixed.').slice(0, 300),
        putBack: err.undoFailed !== true,
      });
    }
  }
  const extra = { ...(summaryNotes.length ? { summariesLeft: summaryNotes } : {}), ...(failed.length ? { failed } : {}) };
  if (failed.length && !undo.length && !fixed) {
    const copy = failed.some((f) => f.code === 'undo-copy-failed');
    // R2 (fix round 2): "Nothing was renamed" only when every failed domain
    // was put back; one that was not may hold half-renamed names.
    const allBack = failed.every((f) => f.putBack !== false);
    return [copy ? 507 : 500, { ok: false, code: copy ? 'undo-copy-failed' : 'raw-names-failed',
      error: (allBack ? 'Nothing was renamed: ' : 'Some names may be half-renamed — check again before you fix them: ') + failed[0].error, fixed: 0, skipped, undo, ...extra }];
  }
  return [200, { ok: true, fixed, skipped, undo, ...extra }];
}

export default router;
