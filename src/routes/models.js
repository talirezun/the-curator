import { Router } from 'express';
import { modelChoices, buildNotice, modelNeeds, dayWords } from '../brain/model-choice.js';
import { typicalArticleCosts } from '../brain/ingest-queue.js';
import { domainNeedsPlanning } from '../brain/chat-cards.js';
import { listDomains, wikiPath } from '../brain/files.js';
import { getOpenRouterCatalogueMeta, agreeToOpenRouterPrice } from '../brain/llm.js';
import { maybeAutoSyncOpenRouter } from './config.js';
import { scrubPaths } from '../brain/scrub-paths.js';
import { readdir } from 'fs/promises';
import path from 'path';

// The one list of models (v4.24.0). Reads only: choosing goes through the routes that
// already guard it (POST /api/config/api-keys/build-model; Ask's pick lives in the browser).
const router = Router();

/** The domain a price is worked out for: the one asked for, else the largest (the dearest: "up to"). */
async function priceDomain(asked) {
  const all = await listDomains();
  if (typeof asked === 'string' && all.includes(asked)) return asked;
  let best = null; let most = -1;
  for (const d of all) {
    if (d.startsWith('shared-')) continue;
    let n = 0;
    for (const f of ['entities', 'concepts']) n += await readdir(path.join(wikiPath(d), f)).then((l) => l.length, () => 0);
    if (n > most) { most = n; best = d; }
  }
  return best;
}

// Reading a large wiki's page names for every open of the list is waste: kept for half a minute.
let kept = null; // { key, at, value }
async function pricing(asked) {
  const domain = await priceDomain(asked);
  if (kept && kept.key === domain && Date.now() - kept.at < 30_000) return kept.value;
  const value = { domain, article: await typicalArticleCosts(domain), planned: domain ? await domainNeedsPlanning(domain) : false };
  kept = { key: domain, at: Date.now(), value };
  if (kept) setTimeout(() => { if (kept && Date.now() - kept.at >= 30_000) kept = null; }, 31_000).unref();
  return value;
}

// OpenRouter's list is read again when somebody looks and it is a day old: behind the answer when there is
// a list, before it (at most 8 seconds) when there is none yet, so a new key never shows an empty list.
let reading = null;
let failedAt = 0; // a list that could not be read is asked for again after five minutes, not at every look
async function freshList() {
  const meta = getOpenRouterCatalogueMeta();
  if (!meta.stale || Date.now() - failedAt < 300_000) return;
  if (!reading) reading = maybeAutoSyncOpenRouter({ timeoutMs: 20_000 }).then((r) => { if (r && r.reason === 'failed') failedAt = Date.now(); }).finally(() => { reading = null; });
  if (meta.reason === 'absent' || meta.reason === 'unchecked') await Promise.race([reading, new Promise((r) => setTimeout(r, 8_000).unref())]);
}

function askPick(q) {
  const raw = typeof q === 'string' ? q : '';
  const cut = raw.indexOf('|');
  if (cut <= 0) return null;
  const provider = raw.slice(0, cut); const id = raw.slice(cut + 1);
  return ['gemini', 'anthropic', 'openrouter'].includes(provider) && /^[\w.:~/-]{1,160}$/.test(id) ? { provider, id } : null;
}

router.get('/', async (req, res) => {
  try {
    const job = req.query.job === 'ask' || req.query.job === 'build' ? req.query.job : null;
    await freshList();
    const p = await pricing(req.query.domain);
    const out = modelChoices({ job, ask: askPick(req.query.ask), domain: p.domain, planned: p.planned, article: p.article, list: job !== null });
    const meta = getOpenRouterCatalogueMeta();
    if (job && out[job].round) out[job].round = { ...out[job].round, day: dayWords(out[job].round.date) };
    res.json({ ok: true, ...out, openrouterList: out.connected.includes('openrouter') ? { readAt: meta.syncedAt, stale: meta.stale } : null });
  } catch (err) {
    res.status(500).json({ error: `The models could not be read: ${scrubPaths(String((err && err.message) || err))}` });
  }
});

/** Home's rows about the models in use. Asks nobody: only what this computer already knows, and no price is worked out when there is nothing to say. */
export const modelsHomeRows = (ask = null) => modelNeeds({ ask, price: () => pricing(null) });
router.get('/needs', async (req, res) => {
  try { res.json({ ok: true, rows: await modelsHomeRows(askPick(req.query.ask)) }); }
  catch (err) { res.status(500).json({ error: `The models could not be read: ${scrubPaths(String((err && err.message) || err))}` }); }
});

/** Add's line says the same as Settings about the model that builds. Never throws: a price line is not lost for it. */
export async function addNotice(domain) {
  try { return buildNotice((await pricing(domain)).article); } catch (err) { console.error(`[models] the notice could not be read: ${scrubPaths(String((err && err.message) || err))}`); return null; }
}

/** The press that shows a raised OpenRouter price. It counts only for the price that was on it. */
router.post('/agree-price', (req, res) => {
  const { id, input, output } = req.body || {};
  if (typeof id !== 'string' || !/^[\w.:~/-]{1,160}$/.test(id) || !Number.isFinite(input) || !Number.isFinite(output)) return res.status(400).json({ error: 'A model and the price that was shown are needed.' });
  if (!agreeToOpenRouterPrice(id, { input, output })) return res.status(409).json({ error: 'The price has changed again. Nothing was agreed to: look at the new one.' });
  return res.json({ ok: true });
});

export default router;
