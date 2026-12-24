// model-results.js — what The Curator's own tests showed about a model (v4.24.0).
//
// ONE FILE, model-results.json, ships with the app; scripts/model-test-round.mjs
// writes a new round into it. A quality word on the screen ("Keeps the most
// facts", "Most complete") comes from here or it does not stand there.
//
// STAYING TRUE: a result belongs to the maker's exact version it was measured on.
//   · OpenRouter publishes that version (`canonical_slug`): another one = the
//     result no longer counts, the model is "Not tested" again.
//   · Google sends some old ids to a newer model (`nowServes`): the words of the
//     old test do not describe what answers now.
// Reads one file, once; no import of llm.js (which imports this module).

import { readFileSync } from 'node:fs';

let table = null;
function load() {
  if (table) return table;
  try {
    const t = JSON.parse(readFileSync(new URL('./model-results.json', import.meta.url), 'utf8'));
    table = t && t.models && typeof t.models === 'object' ? t : { rounds: {}, models: {} };
  } catch (err) {
    // No results = no words and no pass: the safe direction. stderr: reachable from mcp/.
    console.error(`[model-results] unreadable (${err && err.message}); no test result is shown`);
    table = { rounds: {}, models: {} };
  }
  return table;
}
/** Tests only: another table, or null for the shipped one. */
export function __setModelResults(t) { table = t || null; }

const own = (o, k) => (o && typeof o === 'object' && typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : null);

/** The raw record of an id, or null. */
export function resultRecord(modelId) { return own(load().models, modelId); }
/** Every result of one round, whoever may use the model: a word such as "the most" is said against all of them. */
export function resultsOfRound(id, job) {
  return Object.values(load().models).map((m) => m && m[job]).filter((x) => x && x.round === id);
}
export function roundOf(id) { return own(load().rounds, id); }

/**
 * The result that COUNTS for what answers under this id today.
 * @param {string} modelId
 * @param {string|null} [versionNow] OpenRouter's canonical_slug, when known
 * @returns {{build: object|null, ask: object|null, why: string|null}}
 *   `why` is the sentence when a test exists and no longer counts.
 */
export function currentResult(modelId, versionNow = null) {
  const r = resultRecord(modelId);
  if (!r) return { build: null, ask: null, why: null };
  if (typeof r.nowServes === 'string' && r.nowServes) {
    const next = resultRecord(r.nowServes);
    const label = r.nowServesLabel || r.nowServes;
    return { build: next ? next.build || null : null, ask: next ? next.ask || null : null,
      why: r.ask || r.build ? `the maker now answers with ${label}; our test was of the model before it` : `the maker now answers with ${label}` };
  }
  if (typeof r.version === 'string' && r.version.includes('/') && typeof versionNow === 'string' && versionNow && versionNow !== r.version) {
    return { build: null, ask: null, why: 'the maker changed this model after our test' };
  }
  return { build: r.build || null, ask: r.ask || null, why: null };
}

/** Why our test for building failed, or null. A failure counts until a newer version is tested. */
export function buildFailure(modelId, versionNow = null) {
  const b = currentResult(modelId, versionNow).build;
  return b && typeof b.failed === 'string' && b.failed ? b.failed : null;
}

/**
 * May this model build on the strength of a SHIPPED test? Only a full pass counts,
 * and an OpenRouter model only on the exact version that was tested: an unknown
 * version is not that version. A model measured through OpenRouter has its result under
 * OpenRouter's name for it: it says nothing about the maker's own service.
 */
export function shippedBuildPass(modelId, versionNow = null) {
  const r = resultRecord(modelId);
  if (!r || r.nowServes || !r.build || r.build.passed !== true || r.build.failed) return false;
  if (typeof modelId === 'string' && modelId.includes('/')) return typeof r.version === 'string' && r.version === versionNow;
  return true;
}
