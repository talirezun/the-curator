/**
 * LLM abstraction layer — supports Anthropic Claude and Google Gemini.
 *
 * Provider selection (automatic):
 *   1. .curator-config.json keys (set via Settings UI)
 *   2. .env file keys (developer fallback)
 *   Gemini takes priority if both providers have keys.
 *
 * Optional override:
 *   LLM_MODEL=<model-id>   override the default model for whichever provider is active
 */

// The two provider SDKs are loaded by the first call that needs one, never at
// start (v4.19.0): this module is on the import graph of the app AND of every
// connected agent's MCP process, which calls no model in most sessions, and
// they cost about 17 MB of memory in each. Node keeps a loaded module, so a
// second call pays nothing.
const loadAnthropic = async () => (await import('@anthropic-ai/sdk')).default;
const loadGemini = async () => (await import('@google/generative-ai')).GoogleGenerativeAI;
import { getEffectiveKey, getActiveProvider, getApiKeys, getSelectedModel, setSelectedModel, addModelMigrationNotes, getDefaultChangeAcks, setDefaultChangeAck, getPlanningModelPick, setPlanningModelPick } from './config.js';
// RETRY_CLASSIFIER_TOKENS / MODEL_NOT_FOUND_CLAUSES are the census of message
// substrings the recovery classifiers below key on. They are DECLARED in the
// adapter, beside the neutralisers that must strip them, and imported here so
// the load-time guard beside `is429`/`is503` can prove the two ends still agree.
// The import direction is the only one available — the adapter's sole import is
// the (itself import-free) eligibility module, so it cannot reach back into this
// file without forming a cycle.
import {
  OpenRouterAdapter,
  RETRY_CLASSIFIER_TOKENS,
  MODEL_NOT_FOUND_CLAUSES,
  fetchOpenRouterCatalogue,
  buildOpenRouterCatalogue,
  // IMPORTED, never re-written here. It is the one sentence that repeats a
  // provider-reported rate-limit figure, and it has a second consumer in the
  // adapter's own `_warn`. See its docblock for why a second copy of a claim
  // about a NUMBER is the worst case of the two-hand-maintained-copies shape.
  describeReportedLimit,
  // v3.72.1: the ONE exact per-token -> per-1M converter, so a live price read
  // for a hand-priced id is converted exactly as a fetched offer's price is.
  usdPerMtokFromPerTokenString,
} from './openrouter-adapter.js';
// User-data path + atomic write for the persisted OpenRouter catalogue. `fs` is
// already on the MCP child's import graph (config.js), so this adds no new
// capability to that process; `userDataPath` is resolved PER CALL, never
// snapshotted at module load (v3.1.0).
import { readFileSync } from 'fs';
import { thinkingAllowance } from '../public/next/shared/answer-price.js';
import { userDataPath } from './paths.js';
import { agreedPrice, keepAgreedPrice } from './agreed-prices.js';
import { writeFileAtomicSync } from './atomic-write.js';
// The absolute-path scrubber, from its own LEAF module. Deliberately not from
// ingest-queue.js, where it used to live: that module imports THIS one, so the
// import would be a cycle and would drag the ingest queue and health.js into
// the MCP child's import graph, where a stray stdout write corrupts JSON-RPC.
import { scrubPaths } from './scrub-paths.js';
// The model-gone sentence + tags, shared with openrouter-adapter.js. See that
// module's docblock for why it is a leaf rather than a function defined here.
import { modelGoneError, MODEL_GONE_CODE } from './model-gone.js';
import { shippedBuildPass, buildFailure, resultRecord } from './model-results.js';
import { fetchNoStorageHosts, noStorageHosts, ceilingPrice } from './openrouter-hosts.js';
// The eligibility rules, so the HAND-TYPED tables can be held to them too (see
// auditStaticOffers). NAMESPACE import for the same reason the adapter and
// routes/config.js use one: a not-yet-shipped export must resolve to
// `undefined` rather than failing this module's load and taking the app down
// with it. `openrouter-eligibility.js` is itself import-free, so llm.js ->
// eligibility adds no cycle and no new capability to the MCP child's graph.
import * as eligibilityModule from './openrouter-eligibility.js';

/**
 * The providers this module can dispatch to.
 *
 * ONE PREDICATE, NOT ELEVEN HAND-MAINTAINED COPIES. Before OpenRouter this file
 * carried the literal test `provider !== 'gemini' && provider !== 'anthropic'`
 * (and its ternary forms) in about a dozen places. Every one of them would have
 * needed the same edit to admit a third provider, and the ones that were MISSED
 * would not have failed loudly — they would have quietly resolved a third
 * provider to the Anthropic arm of a binary ternary. That is exactly the
 * `p.id === 'gemini' ? A : B` shape that produced the v3.10.1 credential bug,
 * where a third provider's key would have been POSTed into the Anthropic slot
 * and silently overwritten a real credential.
 *
 * Order is NOT precedence — precedence lives in resolveProviderDefault.
 */
const KNOWN_PROVIDERS = Object.freeze(['gemini', 'anthropic', 'openrouter']);

/**
 * Is this a provider this module can dispatch to?
 *
 * Membership is tested with `includes` over a frozen array of literals, so
 * `'__proto__'`, `'constructor'` and `'toString'` are structurally unable to
 * pass — there is no object indexed by the caller's string anywhere on this
 * path (the v3.0.9 normalizeResponseStyle bug shape, closed by construction
 * rather than by remembering to call Object.hasOwn).
 */
export function isKnownProvider(provider) {
  return typeof provider === 'string' && KNOWN_PROVIDERS.includes(provider);
}

/** Human-facing provider name for error messages. Never used for dispatch. */
export function providerDisplayName(provider) {
  switch (provider) {
    case 'gemini':     return 'Gemini';
    case 'anthropic':  return 'Claude';
    case 'openrouter': return 'OpenRouter';
    default:           return 'AI provider';
  }
}

/**
 * ── PER-PROVIDER REMEDY LINKS ────────────────────────────────────────────────
 *
 * A transient-failure message has to tell the user where to look NEXT, and that
 * destination is provider-specific. Before this table both the 429 and the 503
 * message interpolated the provider NAME correctly and then hardcoded GOOGLE's
 * remedy — so an OpenRouter user who hit a rate limit was told to "consider
 * upgrading at ai.google.dev/pricing", and an Anthropic outage sent them to
 * status.cloud.google.com.
 *
 * WHY IT READ AS FIXED FOR SO LONG: v3.0.4 made the provider NAME dynamic and
 * left the figures and the links Google's. The sentence therefore named the
 * right provider and the wrong vendor in one breath, which is far harder to
 * notice than a message that is wrong throughout — and it survived every later
 * pass because the obvious tell (a hardcoded "Gemini") was already gone.
 * Fixing the name is not fixing the message. This table exists so the two
 * halves cannot drift apart again.
 *
 * DELIBERATELY NO RATE-LIMIT FIGURES. The removed text asserted "~15
 * requests/min and ~20-50 requests/day" for EVERY provider. Those are Google
 * free-tier numbers, they move, and v3.15.0 records this project declining to
 * print free-tier limits precisely because they could not be verified. An
 * unverifiable number on an error screen is worse than none: it is the one
 * thing a frustrated user will act on. We link the provider's own limits page,
 * which is authoritative and stays current without us having to track it.
 *
 * UNKNOWN PROVIDER ⇒ NO LINK, never a default one. `null` here makes the
 * message degrade to generic advice that is still correct ("check your
 * provider's own status page"). Falling back to any one vendor is exactly the
 * defect being fixed, so a future provider added to KNOWN_PROVIDERS without an
 * entry here says less rather than something false.
 *
 * URLs verified 2026-08-29: each returned HTTP 200.
 */
const PROVIDER_REMEDIES = Object.freeze({
  gemini: Object.freeze({
    statusUrl: 'https://status.cloud.google.com',
    limitsUrl: 'https://ai.google.dev/gemini-api/docs/rate-limits',
  }),
  anthropic: Object.freeze({
    statusUrl: 'https://status.anthropic.com',
    limitsUrl: 'https://docs.anthropic.com/en/api/rate-limits',
  }),
  openrouter: Object.freeze({
    statusUrl: 'https://status.openrouter.ai',
    limitsUrl: 'https://openrouter.ai/docs/api-reference/limits',
  }),
});

/**
 * Remedy links for a provider id, or null when we have none.
 *
 * Own-property lookup rather than a bare `PROVIDER_REMEDIES[provider]`: a bare
 * index returns Object.prototype members for `__proto__` / `constructor` /
 * `toString`, and this repo has shipped that exact bug twice (v3.0.9's
 * prototype-key finding; v3.13.0, where a naive index returned a FUNCTION).
 * A function reaching the template literal below would render
 * "[object Function]" into the user's error message.
 */
function providerRemedies(provider) {
  if (typeof provider !== 'string') return null;
  if (!Object.hasOwn(PROVIDER_REMEDIES, provider)) return null;
  return PROVIDER_REMEDIES[provider];
}

/**
 * How many ATTEMPTS the transient ladder in `generateText` makes: 1 initial try
 * plus `MAX_RETRIES - 1` retries.
 *
 * MODULE-SCOPED SO THE LADDER AND THE MESSAGE ABOUT THE LADDER READ ONE NUMBER.
 * It lived inside `generateText` while `buildServiceUnavailableMessage` said
 * "already retried 4 times" as a hand-typed literal a thousand lines away —
 * two copies of one fact, which is this repo's most-repeated defect shape and
 * the reason the 503 sentence is arguably already off by one (4 attempts, 3
 * retries). The builders below now derive from this, so changing the ladder
 * changes what the user is told, in the same edit.
 */
const MAX_RETRIES = 4;

/**
 * ── THE TWO TRANSIENT-FAILURE MESSAGES ───────────────────────────────────────
 *
 * Pure builders, extracted from `generateText` so a suite can execute them for
 * every provider — including ones whose SDK has no injectable client — instead
 * of proving their content with a source regex. A test that asserts a line of
 * source exists proves nothing about what it renders (v3.0.17).
 *
 * LOAD-BEARING LITERALS, none of which may be reworded. Several classifiers
 * read these finished messages as text:
 *   - "(HTTP 429)" / "(HTTP 503)" — `ingest-queue.js` MESSAGE_PATTERNS, the
 *     fallback used when a wrapped error has lost the structured tag. Losing
 *     these stops a rate limit PAUSING the batch, so 30 files would fail one
 *     by one against a provider that has said stop.
 *   - "429" / "503" / "temporarily overloaded" — `is429`/`is503` here,
 *     `isTransientLlmError` in sharedbrain.js (which uses them to keep a
 *     provider blip off a page's permanent-skip strike counter), and
 *     `hasTransientMarker` in scripts/ci-flake.js (which keeps a provider
 *     outage from reddening the live CI gate).
 * The remedy CLAUSES are free to change; the diagnosis clauses are not.
 */
function buildRateLimitMessage(providerName, providerId, delaySec, limits) {
  const remedies = providerRemedies(providerId);
  const limitsAdvice = remedies
    ? `${providerName}'s current limits for your account tier are documented at ${remedies.limitsUrl}.`
    : `Check your provider's own rate-limit documentation for the limits that apply to your account.`;
  // "1 seconds" shipped for as long as this message has existed, on the one
  // figure a rate-limited user reads most closely.
  const wait = `${delaySec} second${delaySec === 1 ? '' : 's'}`;
  // ── THE MEASURED FIGURE, WHEN THE PROVIDER SENT ONE ────────────────────────
  // The sentence above it is the GENERIC claim ("limits differ by provider and
  // by tier"); this is the specific instance of it, for this exact call, in the
  // provider's own numbers. It renders ONLY when the header was present on this
  // response — `describeReportedLimit` returns '' otherwise, which is what keeps
  // this message BYTE-IDENTICAL for every provider and every call that reported
  // nothing. Reported or absent, never inferred; never remembered between calls.
  //
  // Placed BEFORE `limitsAdvice` deliberately: that clause points at
  // documentation about limits, and a figure the provider just stated outranks a
  // link to a page the user still has to go and read.
  const reported = describeReportedLimit(limits?.limit, limits?.remaining, providerName);
  return (
    `⚠ Rate limit hit on ${providerName} (HTTP 429). This is an upstream limit on your API account, ` +
    `not an issue with The Curator. The Curator already retried ${MAX_RETRIES - 1} times, pausing between ` +
    `attempts, before showing you this. Limits differ by provider and by the tier your account is on, and ` +
    `a paid account has them too. ${reported ? `${reported} ` : ''}Please wait ${wait} and try again. ${limitsAdvice} ` +
    `You can also switch to a different provider in Settings.`
  );
}

function buildServiceUnavailableMessage(providerName, providerId) {
  const remedies = providerRemedies(providerId);
  const statusAdvice = remedies
    ? `check ${remedies.statusUrl}`
    : `check your provider's own status page`;
  return (
    `⚠ ${providerName} infrastructure is temporarily overloaded (HTTP 503). This is a transient backend ` +
    `issue on the provider's side — it affects ALL accounts equally (free and paid), and is NOT a ` +
    `problem with The Curator or your API key. The Curator already retried ${MAX_RETRIES - 1} times with ` +
    `backoff over ~40 seconds. What to do: wait 2–3 minutes and try again; if the issue persists, ${statusAdvice} ` +
    `or temporarily switch to a different provider in Settings.`
  );
}

// DELIBERATELY UNCHANGED in the 2026-08-24 chain repair. Both ids were probed
// live that day and both remain the CHEAPEST working model on their provider
// (gemini-2.5-flash-lite $0.10/$0.40; claude-haiku-4-5 $1/$5 — every live
// alternative on each provider costs strictly more). ⚠ 2026-10-08: no longer
// true of Anthropic in general — claude-haiku-5-5 is $0.10/$0.50 — but it is
// TIERED and therefore chat-only, so haiku-4-5 is still the cheapest Anthropic
// model that may build a wiki, which is what a default is. Project policy is explicit
// that the fallback chain is INSURANCE, not a migration: repairing dead rungs
// must never quietly move users onto a newer or costlier default. Bump these
// only when the pinned model is actually retired, or on a deliberate, separately
// justified cost/quality decision.
const DEFAULTS = {
  // ── 2026-11-07: MOVED FORWARD FROM gemini-2.5-flash-lite (owner decision) ──
  // Measured that day on a new paid key: gemini-2.5-flash-lite AND
  // gemini-2.5-flash both return 404 "no longer available to new users", so a
  // new user on the 2.5 default was silently served by the first fallback rung
  // (gemini-3.1-flash-lite) at that rung's price while the app named 2.5. Of the
  // Lite models a new key can call, 3.5 Lite captured the most facts (39% vs
  // 3.1 Lite's 28%, Judge A, 12 runs each; 24% vs 16% on the strict judge) at
  // $0.033 against $0.026 a source, and ran 12 of 12 ingests with no JSON
  // failure (it was 2 of 9 unrepairable on 2026-08-26, which is why it was
  // chat-only; 12 clean runs narrow that, they do not disprove it).
  // 2.5 is in RETIRED_MODELS: a stored pick of it moves FORWARD with a notice.
  gemini:    'gemini-3.5-flash-lite',
  // Haiku is the low-cost tier. See docs/model-lifecycle.md for rationale.
  //
  // ⚠ JSON FENCING (measured 2026-08-26 with the real buildOutlinePrompt via
  // ingest.js's __testing export): claude-haiku-4-5 wraps its ingest-outline
  // response in ```json fences 3/3 live runs, so raw JSON.parse fails 3/3 and
  // every ingest on this default depends on parseJSON's jsonrepair fallback to
  // strip the fence. claude-sonnet-4-5 and claude-opus-4-5 showed the same 3/3
  // fenced behaviour; everything 4.6-and-later (claude-sonnet-4-6,
  // claude-sonnet-5) returned bare JSON and parsed raw 3/3. This is benign
  // today — parseJSON is deliberately lenient for exactly this reason — but it
  // means the fence-stripping path is not a rare edge case on Anthropic, it is
  // the normal case for the pinned default. Do not "simplify" parseJSON to a
  // bare JSON.parse without re-measuring this.
  anthropic: 'claude-haiku-4-5',
  /**
   * `DEFAULTS[provider]` is the model that ingest, Health and Compile run on,
   * so this id is chosen on MEASURED reliability first and price second.
   *
   * Pinned 2026-08-27 after a live pass against this repo's real ingest outline
   * prompt (see OFFERABLE_MODELS.openrouter for the method). solar-pro4 was
   * 9/9 raw-parseable JSON with zero hidden reasoning tokens and a median of 23
   * outline pages — the only candidate that was simultaneously clean, richly
   * covering and reliably reachable.
   *
   * The two it beat, and why neither is the default:
   *   • minimax/minimax-m3:free is FREE and covered slightly wider (median 21,
   *     range 15-40), but free ids draw on a SHARED upstream pool. In the same
   *     session four of its free siblings returned "temporarily rate-limited
   *     upstream" on 8 of 8 polls. A default is what runs when the user has
   *     chosen nothing, and it must not be a shared queue that can stall a
   *     40-call multi-phase ingest. It stays offerable as a deliberate pick.
   *   • ibm-granite/granite-4.0-h-micro is ~43% cheaper on input and equally
   *     clean, but plans a median of 9 pages against solar-pro4's 23 on the
   *     identical prompt. Halving outline coverage by default would degrade
   *     every wiki built on it to save a fraction of a cent per call.
   *
   * ⚠ THE AFFORDABILITY CLAIM WAS RE-MEASURED 2026-09-16 AND HAD TO BE CUT.
   * This line read "$0.03/$0.12 per 1M tokens is roughly a third of
   * gemini-2.5-flash-lite ($0.10/$0.40)". Both of this id's endpoints now
   * publish $0.09/$0.36 and a cold call billed exactly that (see
   * MODEL_PRICES_USD_PER_MTOK). So it is roughly NINE TENTHS of the cheapest
   * Gemini option, not a third. It remains the pinned default on COVERAGE and
   * JSON cleanliness, which is what the bullets above actually argue; the price
   * is no longer part of the argument, and pretending otherwise on the line
   * that pins a spend default is the failure this repo keeps naming.
   *
   * Chat is a separate lane and is unaffected: it passes an explicit per-call
   * model, so it never reads this value.
   */
  openrouter: 'upstage/solar-pro4',
};

/**
 * CONSERVATIVE default output cap for an Anthropic model we do not recognise.
 *
 * Our ingest/compile call sites request 65536 (correct for Gemini 2.5 Flash,
 * which allows it) and the Anthropic API rejects anything above the model's own
 * ceiling with "max_tokens: N > <cap>" — so the Anthropic branch clamps.
 * Anthropic is the ONLY provider clamped; Gemini keeps the full 65536.
 *
 * The value 64000 is the cap of the Curator's Anthropic default
 * (claude-haiku-4-5) and is deliberately the FALLBACK for any id absent from
 * the table below. The asymmetry is the whole point: guessing HIGH produces a
 * hard 400 that fails the call outright, while guessing LOW merely truncates —
 * and truncation already degrades gracefully (handleOutputTokenLimit returns a
 * partial answer in text mode, and ingest/compile have fallback ladders in JSON
 * mode). An unknown model must therefore resolve to this, never to 128000.
 *
 * The symbol keeps its original name, value and meaning so every existing
 * consumer is unaffected; per-model caps are read via anthropicMaxOutputTokens().
 */
export const ANTHROPIC_MAX_OUTPUT_TOKENS = 64000;

/**
 * Per-model output ceilings, keyed by EXACT model id.
 *
 * Scope mirrors MODEL_PRICES_USD_PER_MTOK: DEFAULTS.anthropic, every rung of
 * FALLBACK_CHAINS.anthropic, every entry of OFFERABLE_MODELS.anthropic, plus the
 * dated snapshot each alias resolves to (a user can pin one through the
 * LLM_MODEL dev override). `defineOfferableModel` REFUSES to build an entry for
 * an id absent from this map, so "offerable but uncapped" is unrepresentable.
 *
 * A flat 64000 constant was correct while Haiku was the only Anthropic model the
 * app could ever run. It is NOT correct now that the fallback chain lands on
 * Sonnet: claude-sonnet-5 and claude-sonnet-4-6 both allow 128,000, so a flat
 * clamp silently halved their real ceiling. Verified 2026-08-24 against the live
 * API — both `GET /v1/models/{id}`.max_tokens and the API's own validation error
 * ("max_tokens: 999999 > 128000") agree, and a 128000 request through the app's
 * exact messages.stream() shape was accepted.
 *
 * NOTE the ceiling is NOT monotonic with recency: claude-sonnet-4-5 is newer than
 * Haiku 3.5 yet caps at 64,000 like Haiku 4.5, while the older-numbered
 * claude-sonnet-4-6 allows 128,000. Do not infer a cap from a family or version
 * word — look it up, exactly as the price table exists for the same reason.
 */
const ANTHROPIC_MODEL_MAX_OUTPUT_TOKENS = {
  'claude-haiku-4-5':           64000,   // current default
  // Chat-only (tiered price — see TIERED_PRICE_MODELS). GET /v1/models/claude-haiku-5-5
  // read 2026-10-08: max_tokens 128000, max_input_tokens 1000000. Undated id;
  // the listing carries no dated snapshot for it.
  'claude-haiku-5-5':          128000,
  'claude-haiku-4-5-20251001':  64000,   // dated snapshot the alias resolves to
  'claude-sonnet-5':           128000,   // fallback rung 1
  // GET /v1/models/<id> read 2026-10-08: max_tokens 128000, max_input_tokens
  // 1000000 for both. Undated ids; no dated snapshot listed.
  'claude-sonnet-5-5':         128000,
  'claude-opus-5-5':           128000,
  // Offerable-only ids (never reached by the fallback chain, pickable by a user).
  // The pattern here is GENERATIONAL, not chronological: everything in the "4.5
  // generation" caps at 64,000 and everything 4.6-and-later at 128,000 — which is
  // why claude-opus-4-5 sits at 64,000 while the numerically-adjacent
  // claude-opus-4-8 doubles it. Verified against the provider's published caps
  // 2026-08-26. Still keyed EXACTLY, never derived from the version word: the
  // moment a cap is inferred from a family name it is a heuristic, and this repo
  // has already been bitten twice by exactly that (the price-tier heuristic below,
  // and the pre-2026-08-24 flat 64000 clamp that silently halved Sonnet's ceiling).
  'claude-opus-5':             128000,
  // RETIRED from the catalogue on 2026-10-08 (see RETIRED_MODELS) — no price,
  // not offerable, not a rung. Their CEILINGS stay, because a ceiling is a fact
  // about the API that is still true, and an `LLM_MODEL` developer override
  // naming one would otherwise be clamped to the conservative 64,000.
  'claude-sonnet-4-6':         128000,
  'claude-sonnet-4-5':          64000,   // NOT 128k, despite being Sonnet
  'claude-sonnet-4-5-20250929': 64000,   // dated snapshot the alias resolves to
  'claude-opus-4-8':           128000,
  'claude-opus-4-5':            64000,   // NOT 128k — the 4.5 generation caps low
};
Object.freeze(ANTHROPIC_MODEL_MAX_OUTPUT_TOKENS);

/**
 * Per-model output ceilings for Gemini.
 *
 * ⚠ READ THIS BEFORE WIRING IT INTO callProvider: it is DECLARATIVE DATA for the
 * offerable-model catalogue only, and is deliberately NOT used to clamp a Gemini
 * request. Gemini CLAMPS an over-large `maxOutputTokens` server-side rather than
 * rejecting it (the Anthropic API returns a hard 400 — "max_tokens: 65536 >
 * 64000" — which is the entire reason the Anthropic clamp exists). Adding a
 * client-side Gemini clamp would be a behaviour change with no failure to fix,
 * so this map exists so the UI can TELL a user what ceiling a model has, and for
 * nothing else.
 *
 * Every Flash-line model probed on 2026-08-26 reported the same 65,536 ceiling.
 * The map is still per-id rather than one shared constant for the same reason
 * the Anthropic map is: the day a Gemini model ships with a different ceiling,
 * a constant would be silently wrong for it while a missing key makes
 * `defineOfferableModel` refuse the model outright.
 */
const GEMINI_MODEL_MAX_OUTPUT_TOKENS = {
  'gemini-3.5-flash-lite': 65536,   // current default (2026-11-07)
  'gemini-3.1-flash-lite': 65536,
  'gemini-3.8-flash':      65536,
  'gemini-3.7-flash':      65536,
  'gemini-3.6-flash':      65536,
  'gemini-3.5-flash':      65536,
};
Object.freeze(GEMINI_MODEL_MAX_OUTPUT_TOKENS);

/**
 * Per-model output ceilings for OpenRouter — EMPTY, and empty on purpose.
 *
 * OpenRouter publishes `top_provider.max_completion_tokens` per model (411 of
 * 417 carry one; 6 are null), so a ceiling is READABLE for most ids. It is not
 * hardcoded here because an OpenRouter id routes over rotating upstream hosts:
 * the same id can be served by a different provider tomorrow, so a value frozen
 * into this file is a snapshot of a fact that can move WITHOUT the id changing.
 * Dynamically-admitted entries carry their own measured/read ceiling instead
 * (see defineOfferableModel's `spec.maxOutput`).
 */
const OPENROUTER_MODEL_MAX_OUTPUT_TOKENS = Object.freeze({});

/**
 * The provider's output-cap map, or null for a provider we do not dispatch to.
 *
 * Replaces `provider === 'gemini' ? GEMINI_CAPS : ANTHROPIC_CAPS` — a BINARY
 * ternary with no third arm and an unvalidated `provider`, which resolved every
 * unknown provider to the Anthropic map. Harmless while a third provider was
 * unreachable; a silent wrong answer the moment one existed.
 */
function capsFor(provider) {
  switch (provider) {
    case 'gemini':     return GEMINI_MODEL_MAX_OUTPUT_TOKENS;
    case 'anthropic':  return ANTHROPIC_MODEL_MAX_OUTPUT_TOKENS;
    case 'openrouter': return OPENROUTER_MODEL_MAX_OUTPUT_TOKENS;
    default:           return null;
  }
}

/**
 * ── PRICE POSTURE: a model must be PRICED or EXPLICITLY FREE ─────────────────
 *
 * `{input: 0, output: 0}` looks like the natural way to record a free model and
 * is the single most dangerous shape available here. It is TRUTHY, so:
 *   • `getModelPrice()` returns an object rather than null;
 *   • the ingest estimator's `usdHigh` becomes 0;
 *   • `createJob`'s budget guard ACCEPTS a `budgetUsd` it believes it can
 *     enforce, then tracks spend at zero forever while every flag reports
 *     success. That is v3.3.0's inert-cap defect re-armed — and worse, because
 *     there the number at least moved.
 *   • `compareModelCost` answers 'similar' instead of 'unknown', so the
 *     fallback banner asserts parity it has not established.
 *
 * So a free model is recorded by MEMBERSHIP here, never by a zero price, and
 * `getModelPrice()` keeps returning **null** for it. That part is right and is
 * the whole design.
 *
 * ⚠ THIS BLOCK ONCE CLAIMED "every downstream consequence of that null is
 * already implemented and already correct", and named three. ALL THREE WERE
 * WRONG. Nobody noticed until the first free model was actually admitted to the
 * catalogue and the paths were EXECUTED — which is the entire argument for
 * shipping a free model rather than reasoning about one:
 *
 *   1. `chargeForItem` did NOT merely flip `spendIsEstimated`. Falling past the
 *      priced branch, it returned `estimate.usdHigh / plannedCount` — an
 *      INVENTED figure, measured at $0.14 for a model that bills nothing, and
 *      identical for every token shape including the {0,0,0,0} sentinel,
 *      because it is decoupled from usage entirely. Now guarded by
 *      `isFreeModel` BEFORE the priced branch: a free model charges a true 0
 *      and the flag stays false, because zero-for-free is a MEASUREMENT, not an
 *      estimate.
 *   2. `createJob` refusing a dollar cap on a free model was not "meaningless",
 *      it was actively LESS SAFE. The refusal is a 400, so the user retries
 *      with NO cap — and if the run then walks onto a priced fallback rung they
 *      have no protection at all. A cap is now accepted for a free model: it
 *      sits trivially unreached while the model is free and engages for real
 *      the moment a priced model answers. An unpriced NON-free model is still
 *      refused.
 *   3. The cost readouts did NOT "render nothing". The chat composer rendered
 *      "price unavailable" and Settings rendered blank — both claiming we do
 *      not know a price we know exactly. `free: true` was on the wire and read
 *      by nobody: this repo's dead-data shape, sixth instance.
 *
 * The v3.14.0 rule still governs and is unchanged: a figure is reported or
 * absent, NEVER inferred. Free is *reported* zero, which is why it may render
 * as free and must never render as `$0.00`.
 *
 * DO NOT restore a summary sentence here asserting the downstream is "correct".
 * State what is enforced and where, so the next reader can check it.
 *
 * IDENTIFY FREE BY THE `:free` SUFFIX, NEVER BY PRICE === 0. Measured on
 * OpenRouter's live catalogue 2026-08-27: 17 ids carry `:free`, 20 are
 * zero-priced, and the 3 zero-priced ids that are NOT `:free` are two audio
 * models and `openrouter/free` — a ROUTER, whose real price is unknown until it
 * has routed. Treating "price is 0" as "free" would admit a router with an
 * unknowable bill.
 *
 * Membership is HAND-TYPED from the `:free` suffix on a model we measured, so
 * that admitting one can never be done by typing a zero into the price table.
 */
const FREE_MODELS = Object.freeze(new Set([
  // EMPTY SINCE v3.72.1 (2026-09-25). Its one member, `minimax/minimax-m3:free`
  // (measured 2026-08-27: 8/9 raw-clean JSON, 15-40 outline pages), was
  // WITHDRAWN by OpenRouter: absent from the live catalogue on 2026-09-16 and
  // again on 2026-09-25 (460 ids, 20 of them `:free`, none of them this one),
  // and a real call on 2026-09-25 answered HTTP 404 "This model is unavailable
  // for free. The paid version is available now - use this slug instead:
  // minimax/minimax-m3". A free id nobody can call is not an offer, so it left
  // this set and OFFERABLE_MODELS together. The paid slug is NOT a substitute:
  // it measured 0/9 parseable on the ingest prompt (see the 2026-08-28 session
  // under OFFERABLE_MODELS.openrouter) and a measurement never carries across
  // sibling ids. It stays reachable for CHAT through the runtime catalogue.
  //
  // The mechanism is kept, not deleted: free `:free` ids still arrive through
  // the runtime catalogue (`_dynamicFree`), and the next hand-measured free
  // model is admitted by adding its id here.
]));

/**
 * Free ids admitted through `defineOfferableModel`, split by LIFETIME.
 *
 * `_dynamicFree` holds ids from OpenRouter's runtime catalogue and is on
 * exactly the same lifecycle as `_dynamicPrices`: `setOpenRouterCatalogue`
 * CLEARS it and rebuilds it, so a free registration can never outlive the offer
 * it came with. That matters in the money-LOSING direction — an id that is free
 * today and PAID in tomorrow's catalogue would otherwise keep `isFreeModel`
 * true, and `chargeForItem` checks freeness first and returns a hard 0, so a
 * real bill would be recorded as $0.00.
 *
 * `_staticFree` holds ids from the hand-typed table, which is built once at
 * module load and never reloaded, so clearing it would silently un-free a
 * shipped entry the first time a catalogue arrived. Two sets rather than one
 * flag, because the two really do have different lifetimes.
 *
 * Neither replaces FREE_MODELS: that stays the hand-typed, MEASURED list, and
 * it is what `isFreeModel` answers from for every shipped id.
 */
const _staticFree = new Set();
const _dynamicFree = new Set();

/**
 * True for a model we know bills nothing. MEMBERSHIP, never a price test.
 *
 * ── ONE AUTHORITY, BECAUSE TWO DISAGREED ────────────────────────────────────
 * `entry.free` (the flag every UI reads) and this function (what `chargeForItem`
 * reads) were two independent derivations of one fact, bound by nothing.
 * MEASURED with the real `chargeForItem` on an entry carrying `free: true`
 * whose id was absent here: **$0.140000 charged, `spendIsEstimated: true`** —
 * an invented figure for a model every surface in the app labelled "free",
 * which is precisely the defect v3.15.0 shipped to close, arriving through a
 * different door. And it was not a hypothetical maintainer slip: the runtime
 * catalogue mints `free: true` for EVERY `:free` id OpenRouter publishes, and
 * none of those are in the hand-typed set.
 *
 * They cannot disagree now because `defineOfferableModel` REGISTERS a
 * dynamically-admitted free id here and then reads `entry.free` back OUT of
 * this function — the flag is no longer derived in parallel, it is a copy of
 * this answer. On the static path a mismatch is refused at module load instead.
 */
export function isFreeModel(modelId) {
  if (typeof modelId !== 'string') return false;
  return FREE_MODELS.has(modelId) || _staticFree.has(modelId) || _dynamicFree.has(modelId);
}

/**
 * Register an id admitted through the offer factory as free.
 *
 * Gated on the `:free` SUFFIX — the project's OWN structural identification
 * rule, stated in FREE_MODELS' docblock ("IDENTIFY FREE BY THE `:free` SUFFIX,
 * NEVER BY PRICE === 0") and the same test `openrouter-adapter.js` uses to
 * decide freeness in the first place. Measured there on the live catalogue:
 * 17 ids carry `:free` while 20 are zero-priced, and the three zero-priced ids
 * that are not `:free` include a ROUTER whose real bill is unknowable.
 *
 * The gate is load-bearing, not decorative, and it guards the one direction
 * that LOSES money: without it a spec claiming `free: true` on a PAID id would
 * make `isFreeModel` true and `chargeForItem` would return a hard 0 against a
 * real invoice. Refusing here makes `defineOfferableModel`'s agreement check
 * fail for such a spec, so the entry is dropped with a named reason instead of
 * being admitted as a $0.00 lie.
 */
function registerFreeModel(modelId, { dynamic }) {
  if (typeof modelId !== 'string' || !/:free$/.test(modelId)) return false;
  (dynamic ? _dynamicFree : _staticFree).add(modelId);
  return true;
}

/**
 * A model has a KNOWN PRICE POSTURE when it is either priced or explicitly free.
 * Anything else is a model whose bill we cannot describe, and
 * `defineOfferableModel` refuses to build an entry for it.
 */
function hasKnownPricePosture(modelId, spec) {
  if (spec && spec.free === true) return true;
  if (spec && spec.price) return true;
  return Object.hasOwn(MODEL_PRICES_USD_PER_MTOK, modelId) || isFreeModel(modelId);
}

/**
 * The output ceiling to clamp to for a given Anthropic model id.
 *
 * Unknown / non-string / prototype-key input returns ANTHROPIC_MAX_OUTPUT_TOKENS
 * — the CONSERVATIVE value. `Object.hasOwn` rather than a truthiness check so
 * `'__proto__'` and `'constructor'` cannot resolve through the plain object and
 * yield a bogus ceiling (the v3.0.9 normalizeResponseStyle bug shape).
 */
export function anthropicMaxOutputTokens(modelId) {
  if (typeof modelId !== 'string') return ANTHROPIC_MAX_OUTPUT_TOKENS;
  return Object.hasOwn(ANTHROPIC_MODEL_MAX_OUTPUT_TOKENS, modelId)
    ? ANTHROPIC_MODEL_MAX_OUTPUT_TOKENS[modelId]
    : ANTHROPIC_MAX_OUTPUT_TOKENS;
}

/**
 * Model-lifecycle safety net.
 *
 * When a provider retires the pinned default (e.g., Google removes
 * `gemini-2.5-flash-lite` in a future release), we don't want end-user
 * installations to break before the next Curator update lands. On a
 * model-not-found error, we try a small ordered chain of next-best models.
 * Successful fallback is logged and exposed via getFallbackStatus() so the
 * Settings UI can prompt the user to update.
 *
 * Order: FORWARD IN TIME, cheapest-first. A chain exists because the primary
 * was RETIRED, so escalating backwards to an older generation is the wrong
 * direction — an older model is more likely to be retired than the one that
 * just replaced it. Each rung is therefore the closest-priced live successor
 * first, then progressively pricier ones, so a user whose default disappears
 * lands on the cheapest still-working model rather than on one that is also
 * dead. Note "closest-priced" is not "same-priced": every Gemini rung costs
 * MORE than the default, which is why getFallbackStatus() reports a costTier.
 *
 * Rate-limit (429) and service-unavailable (503) errors DO NOT trigger
 * fallback — those are handled by the existing retry loop.
 */
const FALLBACK_CHAINS = {
  // Verified against the live Gemini API (2026-08-22) with the Curator's exact
  // call shape (JSON mode + maxOutputTokens: 65536). The previous chain's
  // `gemini-1.5-flash` and `gemini-1.5-flash-latest` rungs both 404 — two of
  // three rungs were already dead — and have been removed.
  //
  // ⚠ `gemini-3.5-flash-lite` was REMOVED here on 2026-08-26 — not a reorder,
  // a deletion, so the chain stays cheapest-first ($0.25 → $0.30). It is
  // STRICTLY DOMINATED by `gemini-2.5-flash`, the rung that now follows it
  // directly: identical price ($0.30/$2.50 on both), but measurably worse on
  // both axes that matter for a fallback rung. Measured live against this
  // repo's REAL buildOutlinePrompt (src/brain/ingest.js __testing export, not
  // a toy prompt) over 9 runs each:
  //   - JSON reliability: 2 of 9 runs produced JSON that neither JSON.parse
  //     NOR jsonrepair can fix (a dropped object key —
  //     `{ "concepts/knowledge-graph.md", "summary": "..." }` — unrecoverable
  //     because repair would have to invent the "path": key). finishReason
  //     was STOP both times, i.e. NOT truncation — a genuine generation
  //     defect, not a budget problem `isOutputTokenLimit` could route around.
  //     3.1-flash-lite and 2.5-flash were 3/3 and 3/3 clean on the same probe.
  //   - Outline coverage on an identical source: 3.1-flash-lite planned 5-12
  //     pages, 2.5-flash planned 17-19 pages, and 3.5-flash-lite sat in
  //     between at 12-16 — so it does not even fill a coverage gap between
  //     its neighbours.
  // In production this rung fired ingest's Phase-1 stricter-retry ladder on
  // ~22% of the runs that reached it — silent extra latency and cost on a
  // rung that was never the cheapest option available at its price point.
  // Do NOT re-add it without re-measuring live with the real ingest prompt —
  // a toy "return this JSON" probe will not reproduce the failure (see the
  // Anthropic thinking-block lesson in docs/model-lifecycle.md for why prompt
  // realism matters when probing a fallback rung).
  //
  // ── 2026-11-07: REBUILT FORWARD FROM gemini-3.5-flash-lite ────────────────
  // The default moved to 3.5 Lite, so every rung must be NEWER than it: 3.1
  // Lite (older, and the rung that silently served new 2.5 users) and
  // gemini-2.5-flash (404 for new keys, retired) left the chain. Cheapest-first
  // among the newer, priced, measured build-lane models, tie broken newest-first:
  // gemini-3.7-flash then gemini-3.6-flash, both $0.75/$3.75 promotional through
  // 2026-12-31 and $1.50/$7.50 after. Both cost MORE than the default, which is
  // what getFallbackStatus's costTier and the banner say.
  gemini: [
    'gemini-3.7-flash',             // newest Flash; dearer than the default, least hidden reasoning
    'gemini-3.6-flash',             // same price, older
  ],
  // (Kept for the record: the retired gemini-2.5-flash rung's measured trait.)
    // ⚠ THINKING TOKENS: gemini-2.5-flash spends hidden reasoning tokens out of
    // the SAME maxOutputTokens budget, and they are billed as output. Probed
    // 2026-08-24: at maxOutputTokens 30 it returned finishReason MAX_TOKENS with
    // ZERO visible tokens and 26 thoughtsTokenCount — the entire budget consumed
    // before a single character of answer; at 64 it produced 2 visible against 58
    // thoughts. The flash-lite rung and the default showed 0-2 thought tokens on
    // the same prompts, so this rung alone behaves differently. Nothing here
    // compensates for it (a budget nudge would be guesswork), but a caller
    // debugging "MAX_TOKENS with an empty response on the last fallback rung"
    // should know the budget is shared, not reserved for visible output.
  // Repaired 2026-08-24. FOUR of the five previous rungs were dead — probed with
  // the Curator's exact call shape (messages.stream().finalMessage()), all four
  // returned 404 not_found_error, and none appear in GET /v1/models:
  //   claude-3-5-haiku-latest · claude-3-5-haiku-20241022
  //   claude-3-7-sonnet-latest · claude-3-5-sonnet-latest
  // This is the v3.0.15 Gemini bug repeating on the Anthropic side. It failed
  // SAFE (404 → skip → land on Sonnet 4.5) but not CHEAP: the chain's documented
  // promise is the cheapest still-working model, and it was delivering the
  // priciest of the three live options at 3x the default.
  //
  // There is NO cheaper live Haiku — the entire 3.5 family is retired and 4.5 is
  // the default itself — so the chain must jump straight to Sonnet. Ordered
  // cheapest-first among models verified alive today; 4.6 and 4.5 tie on price,
  // and the forward-in-time rule breaks the tie toward 4.6 (which also carries
  // the larger 128k output ceiling).
  //
  // ── 2026-10-08: REBUILT ON THE 5.5 GENERATION ──────────────────────────
  // claude-sonnet-4-6 and claude-sonnet-4-5 were retired from the catalogue
  // (two generations behind Sonnet 5.5), so they left the chain with it.
  // The chain is still cheapest-first among MEASURED, PRICED, live models, every
  // rung newer than the default it backs up, ties broken newest-first:
  //   • claude-haiku-5-5 — $0.10/$0.50 up to 100k prompt tokens, $0.50/$2.50
  //     over; even its upper tier is half the default's rate. TIERED, and
  //     priced per call by the tier-aware path (priceUsageUsd). Measured for
  //     the build lane 2026-10-08. The natural successor of the default, and
  //     there is now a cheaper Haiku, so the chain no longer jumps to Sonnet.
  //   • claude-sonnet-5-5 — $2/$10, the newest model at that price.
  //   • claude-sonnet-5   — $2/$10, tie on price, older.
  anthropic: [
    'claude-haiku-5-5',             // $0.10/$0.50 (≤100k prompt), $0.50/$2.50 above — tiered, newest Haiku
    'claude-sonnet-5-5',            // $2/$10 — newest at this price
    'claude-sonnet-5',              // $2/$10 — tie on price, older
  ],
  /**
   * A fallback chain picks FOR the user, silently, on the day their model
   * disappears — so every rung must be a model we have measured and would be
   * willing to spend their money on without asking. This chain has exactly one
   * rung, and both the inclusion and the exclusions are deliberate.
   *
   * ibm-granite/granite-4.0-h-micro qualifies on all three counts: measured
   * 9/9 raw-parseable JSON on the real ingest prompt, PAID (so its availability
   * does not depend on a shared free queue), and CHEAPER than the default it
   * backs up ($0.017/$0.112 vs $0.09/$0.36 — the default's price was re-measured on
   * 2026-09-16 and had tripled, which widens this gap rather than closing it)
   * — a net that cannot cost more than
   * the thing it replaces. Its measured weakness is coverage, not correctness:
   * a median of 9 outline pages against solar-pro4's 23. Degrading to a thinner
   * plan is the right trade when the alternative is not ingesting at all, and
   * it mirrors what the Gemini chain already does.
   *
   * ⚠ minimax/minimax-m3:free was offerable (until OpenRouter withdrew it; removed
   * 2026-09-25) and was deliberately NOT a rung. The reason still governs any
   * future free id, and is stated at the strength it was actually established.
   *
   * WHAT WAS OBSERVED: a `:free` id is gated by an OpenRouter ACCOUNT SETTING
   * about free-model training — a request for one can be refused outright with
   * "No endpoints found matching your data policy (Free model training)". So a
   * free model's reachability, and the data-policy permission it is filed
   * under, are not the same as a paid model's.
   *
   * WHAT WAS NOT ESTABLISHED, and is therefore NOT asserted here: whether free
   * models REQUIRE that permission, and what OpenRouter's own retention policy
   * is. This comment previously stated as fact that "free OpenRouter variants
   * are free because their upstreams may train on the request" — the same claim
   * `docs/user-guide.md` explicitly declines to make, saying it could not be
   * verified. Two files in one repo disagreeing about a PRIVACY property is
   * worse than either answer, and the confident one had no evidence behind it.
   *
   * The decision does not depend on the unverified half. A fallback walks the
   * user onto a model they did not choose, silently, on the day their default
   * dies; walking them from a paid id onto one whose availability turns on a
   * data-policy toggle changes the terms their ingest runs under without them
   * agreeing to it. A chain may degrade capability; it may not quietly move the
   * request into a different data-handling regime.
   *
   * A chain is still narrower than it looks: every request carries
   * `allow_fallbacks: false`, so OpenRouter itself cannot re-route us to an
   * upstream we did not pick. This list is the ONLY substitution that can
   * happen, which is why it is short and hand-checked.
   */
  //
  // ── ⚠ GRANITE WITHDRAWN (measured 2026-11-07) ──────────────────────────────
  // The rung the comment above defends, `ibm-granite/granite-4.0-h-micro`, has 0
  // OpenRouter endpoints and left /api/v1/models: the safety net could no longer
  // catch anything, and `test-openrouter-live` went red on it. See RETIRED_MODELS.
  // GLM 5.3 Flash replaces it: measured on the real ingest prompt (8 of 9 returned a
  // body, all 8 raw JSON, 25-28 outline pages), priced, cheaper on both axes than the
  // default it backs up, and served by 42 endpoints, so it is the rung least likely to
  // vanish. Its measured cost is SPEED (median 188 s a call) and hidden reasoning,
  // which is an acceptable trade only for the day the default has gone. Solar Pro 4 is
  // the default, so it cannot also be the rung; Kimi K2 0905 is dearer and measured to
  // run away about once in nine, and a chain picks silently for the user.
  openrouter: ['z-ai/glm-5.3-flash'],
};

/**
 * Published API prices, USD per 1M tokens, keyed by EXACT model id.
 *
 * ⚠ THESE ARE STANDARD PRICES. Where a model is currently on a promotional rate
 * the STANDARD (post-promotional) number lives here and the discount lives in
 * PROMOTIONAL_PRICES below, resolved by date. Never write a promotional price
 * into this table — see the long note on PROMOTIONAL_PRICES for why.
 *
 * Scope is the ids this app can actually run — DEFAULTS, every rung of
 * FALLBACK_CHAINS, and every entry of OFFERABLE_MODELS (the models a user may
 * pick for themselves). Those are ids WE choose and change
 * deliberately, so staleness is bounded by our own release process (see the
 * release checklist in docs/model-lifecycle.md: adding a rung means adding its
 * price here). Symmetrically, REMOVING a rung means removing its price entry
 * too — the offline invariant in test-chat-model.js §5 asserts this table has
 * no entries beyond the ids currently shipped, precisely so a dead-weight
 * price for a model we no longer run can't linger unnoticed (see the
 * `gemini-3.5-flash-lite` removal below).
 *
 * This replaced a family-name heuristic (flash-lite/flash, haiku/sonnet) that
 * looked reasonable and was structurally wrong: the family word is stable
 * ACROSS generations while the price is not. It scored
 * gemini-2.5-flash-lite → gemini-3.1-flash-lite as "same tier" when that
 * successor is 2.5x the input and 3.75x the output price — i.e. it stayed
 * silent on the exact rung the chain reaches FIRST. Only an exact-id table can
 * see a within-family price change.
 *
 * ⚠ THESE NUMBERS ARE NOW USER-VISIBLE. Until the multi-model work they fed only
 * the fallback banner's costlier/similar/unknown ordering, so a stale absolute
 * value was harmless. They now surface through OFFERABLE_MODELS into a picker
 * whose entire purpose is showing a user what a model costs BEFORE they choose
 * it, so an absolute value being right matters as much as the ordering does.
 *
 * Verified 2026-08-26 against ai.google.dev/gemini-api/docs/pricing and
 * platform.claude.com/docs/en/about-claude/pricing (standard tier, text) — the
 * LIVE pages, never a cached table. That is a standing rule, not a formality:
 * a cached copy asserting a scheduled Sonnet 5 price RISE that had in fact been
 * cancelled would have inverted the Anthropic chain's cost ordering a week after
 * shipping, silently (see the claude-sonnet-5 note below).
 */
const MODEL_PRICES_USD_PER_MTOK = {
  // ── Gemini ──
  // gemini-2.5-flash-lite ($0.10/$0.40) and gemini-2.5-flash ($0.30/$2.50) were
  // RETIRED on 2026-11-07 (404 for new keys) — see RETIRED_MODELS — and their
  // prices removed, per this table's "only the ids we ship" contract.
  'gemini-3.5-flash-lite':     { input: 0.30, output: 2.50 },   // current default (2026-11-07)
  'gemini-3.1-flash-lite':     { input: 0.25, output: 1.50 },   // CHEAPER per token than the default, captures fewer facts
  // ⚠ PROMOTIONAL — the numbers here are the STANDARD prices that take effect
  // 2027-01-01. Both models bill at $0.75/$3.75 through 2026-12-31; that
  // discount lives in PROMOTIONAL_PRICES and getModelPrice() switches over on
  // the date by itself.
  'gemini-3.7-flash':          { input: 1.50, output: 7.50 },
  'gemini-3.6-flash':          { input: 1.50, output: 7.50 },
  'gemini-3.5-flash':          { input: 1.50, output: 9.00 },
  // ── Anthropic ── (re-verified 2026-08-24; the four retired 3.x rungs and their
  // prices were removed together with the dead chain entries)
  // Read on aistudio.google.com/docs/pricing, 2026-12-23: $0.75/$3.75 through 2026-12-31, then this.
  'gemini-3.8-flash':          { input: 1.50, output: 7.50 },
  'claude-haiku-4-5':          { input: 1.00, output: 5.00 },   // current default
  // ⚠ TIERED. Released 2026-10-07. The live pricing page (read 2026-10-08)
  // lists TWO rows: $0.10/$0.50 "for prompts up to 100,000 tokens" and
  // $0.50/$2.50 "for prompts over 100,000 tokens" — 5x above the threshold.
  // The figure here is the LOWER tier, which is the rate a chat prompt pays
  // (chat.js bounds its prompt at roughly 20k tokens), and the model is in
  // TIERED_PRICE_MODELS, so it can only ever be offered for chat: a real
  // ingest outline on a large wiki (~341k chars, ~110k tokens on this
  // tokenizer) crosses the threshold, and a flat price would quote a fifth
  // of the bill on exactly those calls.
  'claude-haiku-5-5':          { input: 0.10, output: 0.50 },
  // ⚠ Sonnet 5 is CHEAPER than both Sonnet 4.6 and Sonnet 4.5 despite being the
  // newest of the three — a within-family price DROP, the mirror image of the
  // Gemini flash-lite rise above, and the second independent proof that only an
  // exact-id table can be trusted here.
  //
  // Read the source carefully before touching this number: $2/$10 launched in
  // June 2026 labelled INTRODUCTORY through 2026-08-31, and a cached copy of the
  // pricing table still carries that wording. Anthropic announced on 2026-08-10
  // that it is now the standard price and the scheduled 2026-09-01 rise to
  // $3/$15 will NOT occur — confirmed against the live pricing page. Had the
  // introductory framing been current, hard-coding $2/$10 would have inverted
  // this chain's cost ordering one week later.
  'claude-sonnet-5':           { input: 2.00, output: 10.00 },
  // Read 2026-10-08 off the live pricing page: $2/$10, NOT tiered (the page's
  // long-context section names Haiku 5.5 as the only tiered model). Cache hits
  // bill at 0.05x base input on this model — see CACHE_READ_MULTIPLIER_BY_MODEL.
  'claude-sonnet-5-5':         { input: 2.00, output: 10.00 },
  // Read 2026-10-08: $4/$20 — CHEAPER than claude-opus-5's $5/$25, a second
  // within-family price drop. Not tiered; cache hits 0.05x.
  'claude-opus-5-5':           { input: 4.00, output: 20.00 },
  // Offerable-only (never a fallback rung). ⚠ The headline $5 UNDERSTATES what
  // these cost against a Haiku baseline for two of the three: claude-opus-5 and
  // claude-opus-4-8 use a newer tokenizer measured at 1.329x more input tokens
  // on real Curator prose, so $5/1M is really ~$6.65/1M of the same text. That
  // multiplier is carried per-model as `tokenizerFactor` on the OFFERABLE_MODELS
  // entry rather than folded into the price here, because it is a property of
  // the TEXT-to-token conversion, not of the published rate — folding it in
  // would make this table disagree with the provider's own invoice.
  'claude-opus-5':             { input: 5.00, output: 25.00 },
  // claude-sonnet-4-6/4-5 ($3/$15) and claude-opus-4-8/4-5 ($5/$25) were
  // RETIRED from the catalogue on 2026-10-08 — see RETIRED_MODELS — and their
  // prices removed, per this table's "only the ids we ship" contract.

  // ── OpenRouter (PAID entries only) ──
  // Read verbatim from OpenRouter's public catalogue on 2026-08-27 and
  // CROSS-CHECKED against the bill: `usage.cost` returned on every live call
  // matched the figure these numbers produce to six decimal places
  // (e.g. computed $0.001391 vs reported 0.001391284), which also settles the
  // previously-unverified question of whether an OpenRouter credit is a USD
  // cent. `pricing.prompt`/`.completion` are decimal STRINGS in USD PER TOKEN,
  // so these are x1e6; typing the per-token figure here would under-price by a
  // million.
  //
  // ⚠ Neither carries `pricing.overrides`, i.e. neither is tiered — verified on
  // the live payload the same day. That is a precondition of build-lane
  // admission, not a nicety: a tiered rate would under-state the bill on
  // exactly the large runs this lane produces.
  //
  // minimax/minimax-m3:free is DELIBERATELY ABSENT. It is free, it lives in
  // FREE_MODELS, and `getModelPrice()` must keep returning null for it — an
  // `{input: 0, output: 0}` entry here is truthy and would silently re-arm
  // v3.3.0's inert budget cap.
  //
  // ── ⚠ RE-MEASURED 2026-09-16: THIS ID GOT 3x MORE EXPENSIVE AND NOTHING
  //    IN THE APP NOTICED ────────────────────────────────────────────────────
  // It read $0.03/$0.12 from 2026-08-27 until today. Both of the id's two
  // endpoints now publish $0.00000009 / $0.00000036 per token, and the BILL
  // agrees to the cent: a cold call of 93 prompt + 3 completion tokens
  // reported `cost: 0.00000945`, with `cost_details.upstream_inference_prompt_cost`
  // 0.00000837 (= 93 x $0.09/1M) and `…_completions_cost` 0.00000108
  // (= 3 x $0.36/1M). The old figure computes $0.00000315 — exactly a third.
  //
  // THE LESSON IS THE ONE THIS TABLE'S DOCBLOCK ALREADY STATES AND COULD NOT
  // ENFORCE: "staleness is bounded by our own release process" is true of
  // which IDS we ship and false of what they COST, because an OpenRouter
  // endpoint can reprice without the id changing. That is why this entry moved
  // BELOW `z-ai/glm-5.3-flash` in OFFERABLE_MODELS (the cheapest-first order is
  // a shipped promise and the repricing inverted this pair), and why the
  // picker copy that called it "roughly a third of the cheapest Gemini option"
  // had to change: at $0.09/$0.36 against Gemini's $0.10/$0.40 it is roughly
  // NINE TENTHS, not a third.
  // ⚠ RE-MEASURED 2026-11-07: UP AGAIN. Both endpoints publish $0.15/$0.60, and a cold
  // call of 472 in + 6 out billed `usage.cost` 0.0000744, which is that rate to the last
  // digit. The table's $0.09/$0.36 understated every OpenRouter default run by 1.67x.
  'upstage/solar-pro4':              { input: 0.15,  output: 0.60  },
  //
  // ── ADDED 2026-08-28. THE PRICE OF AN OPENROUTER ID IS A PROPERTY OF THE
  //    ENDPOINT THAT SERVES IT, NOT OF THE ID ────────────────────────────────
  // The two figures below are the CHEAPEST JSON-capable endpoint's published
  // rate, and both were confirmed against the BILL on a cold (uncached) call:
  // computed cost equalled `usage.cost` to six decimal places on every
  // cold run in the probe (glm-5.3-flash 2 cold runs, kimi-k2-0905 3).
  //
  // That check is not a formality here, and two rejected candidates are why.
  // `qwen/qwen3-235b-a22b-2507` publishes $0.0875/$0.35 on its cheapest
  // endpoint and BILLED $0.011801 for 77,823 in / 1,132 out — which is
  // Parasail's $0.14/$0.80 to the last decimal, i.e. 1.64x what that table
  // entry would have quoted, on the very first call. `moonshotai/kimi-k2.6`
  // went the other way: the catalogue headline is $0.95/$4.00, it billed
  // Decart's $0.5372/$2.2618, and one of its 19 endpoints charges $1.09.
  // Neither has a number this table could state truthfully, so neither is here.
  //
  // What makes these two safe is STRUCTURAL, not luck:
  //   moonshotai/kimi-k2-0905 has exactly ONE endpoint, so its price cannot
  //     route anywhere else — the same property `ibm-granite/granite-4.0-h-micro`
  //     has, and `upstage/solar-pro4` has in effect (2 endpoints, both at the
  //     SAME rate — $0.03 when this was written, $0.09 on the 2026-09-16
  //     re-measure; the structural property is that the two agree, not the
  //     number they agree on).
  //   z-ai/glm-5.3-flash has three endpoints at $0.075 and twelve at $0.150,
  //     and billed the $0.075 tier on both cold runs. That is the observed
  //     figure and it is what is quoted — but it is the ONE entry here whose
  //     price could double without the id changing, so its note says so.
  //
  // ── ⚠ RE-MEASURED 2026-09-16: THE FIGURE HOLDS, THE MARGIN DOES NOT ───────
  // $0.075/$0.25 is still exactly right — a cold call of 42 prompt + 3
  // completion tokens billed `cost: 0.0000039` against a computed $0.0000039,
  // served by DeepInfra. What moved is the DISTRIBUTION behind it: the id now
  // has 26 endpoints, of which exactly ONE (DeepInfra) charges $0.075, one
  // charges $0.09, four sit at $0.10-$0.105, and TWENTY charge $0.15 or more,
  // up to Modal at $0.45/$1.50. The "three at $0.075 and twelve at $0.150"
  // above is the 2026-08-28 shape and is kept as the record of what was seen
  // then. The caveat this entry already carried — that its real rate could
  // double without the id changing — is now the likelier outcome rather than
  // the unlikely one, and the OFFERABLE entry's note says so in the user's
  // words. Nothing is re-priced on that basis: the quoted figure is the one
  // the bill produced, and quoting a rate we did not observe would be the
  // invented number this table forbids.
  //
  // ── ⚠ RE-MEASURED 2026-09-25: THE BILL MOVED, DOWN ─────────────────────────
  // Three cold calls (41-42 prompt + 64 completion tokens each) were served by
  // InferenceNet and billed `upstream_inference_prompt_cost` 1.845e-6 for 41
  // tokens (= $0.045/1M) and `…_completions_cost` 8.96e-6 for 64 (= $0.14/1M),
  // matching OpenRouter's headline for the id. The endpoint list that day had
  // 33 rows from $0.045 to $0.30 input; DeepInfra still charged $0.075/$0.25,
  // but it is no longer the endpoint that answers. The figure below is the one
  // the bill produced, as the table's rule requires. ⚠ One $0.045-input
  // endpoint (Sail Research) charges $0.60 OUTPUT, so the output rate is the
  // half of this pair that could jump without the input rate moving — the
  // live-price comparison (`liveCataloguePrice`) watches the headline, and the
  // note says the rate can move.
  // ⚠ RE-MEASURED 2026-11-07: five cold calls were served by OpenInference and billed
  // $0.03/$0.24 to the last digit (246 in + 199 out = 0.00005514). Cheaper input, 1.7x
  // the output, and output is what this model spends on hidden reasoning.
  'z-ai/glm-5.3-flash':              { input: 0.03,  output: 0.24  },
};

// Frozen at definition: this table is exported through `__testing` for the
// offline price-coverage invariant, and a test that mutated it would corrupt
// every later cost comparison in the same process. Entries are frozen too, so
// `MODEL_PRICES_USD_PER_MTOK['x'].input = 0` is a no-op rather than a silent
// cross-test leak.
for (const price of Object.values(MODEL_PRICES_USD_PER_MTOK)) Object.freeze(price);
Object.freeze(MODEL_PRICES_USD_PER_MTOK);

/**
 * ── WHEN EACH HAND-TYPED PRICE WAS LAST CHECKED AGAINST ITS SOURCE ─────────
 *
 * v3.72.1 (truth audit, Settings F4). Every figure in MODEL_PRICES_USD_PER_MTOK
 * is a code-time snapshot, changed only by a release, and until now it reached
 * the screen with no date at all — an OpenRouter row at least carried "synced
 * …", a Gemini or Anthropic row carried nothing. A price is a displayed FACT,
 * and a fact with no as-of date reads as current forever.
 *
 * ONE DATE PER ID, and the offline suite (test-model-price-truth.js) refuses a
 * priced id with no date here and a date for an id that is not priced, so the
 * two tables cannot drift apart.
 *
 * WHAT EACH DATE MEANS, by provider — a re-check, not a first entry:
 *   Gemini      the live ai.google.dev/gemini-api/docs/pricing page, paid
 *               tier, text. Re-read 2026-09-25: all seven figures (and both
 *               promotions, through 31 Dec 2026) matched this table.
 *   Anthropic   the live platform.claude.com pricing page. Re-read 2026-09-25:
 *               all seven figures matched. Re-read 2026-10-08 (the release that
 *               added claude-haiku-5-5): all seven still matched, and Haiku 5.5's
 *               two tiers were read off the same page.
 *   OpenRouter  THE BILL, not the catalogue: one cold call per id on
 *               2026-09-25, `usage.cost_details` divided by the token counts.
 *               granite 0.017/0.112 (Cloudflare), solar-pro4 0.09/0.36
 *               (Upstage), kimi-k2-0905 0.60/2.50 (Novita) matched; glm-5.3-flash
 *               billed 0.045/0.14 on three calls (InferenceNet) and was
 *               re-priced from 0.075/0.25 — see its entry.
 *
 * A LATER RELEASE THAT RE-CHECKS A PRICE UPDATES ITS DATE HERE, AND ONLY THEN.
 * A date that moves without a check is the invented fact this exists to stop.
 */
const PRICE_VERIFIED_ON = Object.freeze({
  'gemini-3.1-flash-lite':           '2026-09-25',
  'gemini-3.5-flash-lite':           '2026-09-25',
  'gemini-3.8-flash':                '2026-12-23',
  'gemini-3.7-flash':                '2026-12-23',
  'gemini-3.6-flash':                '2026-09-25',
  'gemini-3.5-flash':                '2026-09-25',
  'claude-haiku-4-5':                '2026-10-08',
  'claude-haiku-5-5':                '2026-10-08',
  'claude-sonnet-5-5':               '2026-10-08',
  'claude-opus-5-5':                 '2026-10-08',
  'claude-sonnet-5':                 '2026-10-08',
  'claude-opus-5':                   '2026-10-08',
  'upstage/solar-pro4':              '2026-11-07',
  'z-ai/glm-5.3-flash':              '2026-11-07',
});

/**
 * ── WHEN EACH HAND-MEASURED MODEL WAS MEASURED ─────────────────────────────
 *
 * The session date behind an OFFERABLE_MODELS entry's `note`, outline pages,
 * `jsonRaw`, `thinks` and (where present) its median latency. Same audit
 * finding as PRICE_VERIFIED_ON: "Measured 3/3 clean raw JSON" and "about 48s per
 * ingest call" rendered as timeless facts about a model whose hosts, prices and
 * behaviour move. A measurement is a statement about a moment; the date is
 * what makes it one.
 *
 * Read from the recorded sessions, never re-dated: Gemini and Anthropic were
 * probed on 2026-08-26 (the OFFERABLE_MODELS docblock), OpenRouter's Granite
 * and Solar Pro 4 on 2026-08-27 and GLM 5.3 Flash and Kimi K2 0905 on
 * 2026-08-28 (the two sessions recorded under OFFERABLE_MODELS.openrouter).
 * A fetched catalogue entry has no date here because nobody measured it.
 */
const MEASURED_ON = Object.freeze({
  'gemini-3.1-flash-lite':           '2026-11-07',
  'gemini-3.5-flash-lite':           '2026-11-07',
  'gemini-3.7-flash':                '2026-08-26',
  'gemini-3.6-flash':                '2026-08-26',
  'gemini-3.5-flash':                '2026-08-26',
  'claude-haiku-4-5':                '2026-08-26',
  'claude-haiku-5-5':                '2026-10-08',
  'claude-sonnet-5-5':               '2026-10-08',
  'claude-opus-5-5':                 '2026-10-08',
  'claude-sonnet-5':                 '2026-08-26',
  'claude-opus-5':                   '2026-08-26',
  'upstage/solar-pro4':              '2026-08-27',
  'z-ai/glm-5.3-flash':              '2026-08-28',
});

/**
 * ── WHAT OPENROUTER'S OWN LIST SAYS A HAND-PRICED ID COSTS, RIGHT NOW ──────
 *
 * v3.72.1 (truth audit, Settings F3). The catalogue sync fetched a live price
 * for every hand-listed OpenRouter id and THREW IT AWAY: the static id was
 * "superseded" before admission and `registerDynamicPrice` refuses a
 * statically-priced id. So a repricing on OpenRouter reached no screen and no
 * estimate — and that already happened once: `upstage/solar-pro4` tripled on
 * 2026-09-16 and "nothing in the app noticed", while a fresh "synced" stamp
 * beside the stale figure implied the price was fresh too.
 *
 * Now the sync records, for each hand-priced OpenRouter id, the headline price
 * the provider published (`pricing.prompt`/`.completion`, converted exactly by
 * the adapter's `usdPerMtokFromPerTokenString`), with the listing time. It is
 * REBUILT on every sync and restored from the same sidecar at boot, so it is a
 * function of the last listing, never of every listing ever seen.
 *
 * HOW IT IS USED — THE FAIL-SAFE DIRECTION ON MONEY (v3.9.0's rule):
 *   • SHOWN: every surface gets `livePrice` and `livePriceDiffers` on the
 *     entry, and Settings says "OpenRouter now lists …" beside the checked
 *     price when the two disagree.
 *   • PRICED: `resolveModelPrice` returns, per component, the HIGHER of the
 *     hand-checked figure and the live one. A live figure ABOVE ours means
 *     the provider repriced upward and our figure would under-quote, which is
 *     the harm the solar-pro4 incident was; a live figure BELOW ours is a
 *     headline that may not be the endpoint that answers (glm-5.3-flash has
 *     one $0.045 endpoint that charges $0.60 output), so it never lowers a
 *     quote on its own — a lower price enters this table only from the bill.
 *     A user quoted more than they are billed picks a cheaper model than they
 *     needed; a user quoted less was lied to.
 *
 * NEVER a free posture: a `0`, a negative (a ROUTER's "-1") or an unparseable
 * figure records nothing, and a missing id records nothing — absent means the
 * listing did not say, never "free".
 */
const _liveStaticPrices = new Map(); // id -> frozen { input, output, listedAt, source }

function liveStaticPriceFromRecord(record) {
  if (!record || typeof record !== 'object' || !record.pricing || typeof record.pricing !== 'object') return null;
  const input = usdPerMtokFromPerTokenString(record.pricing.prompt);
  const output = usdPerMtokFromPerTokenString(record.pricing.completion);
  if (!Number.isFinite(input) || !Number.isFinite(output) || input <= 0 || output <= 0) return null;
  return { input, output };
}

/**
 * Record the live headline prices for the hand-priced OpenRouter ids.
 * `prices` is `{ id: {input, output} }`; anything else is ignored. Replaces the
 * whole registry, so an id the provider stopped listing stops carrying a
 * live figure.
 */
function recordLiveStaticPrices(prices, meta = {}) {
  _liveStaticPrices.clear();
  if (!prices || typeof prices !== 'object') return 0;
  const staticOr = new Set(Object.keys(MODEL_PRICES_USD_PER_MTOK).filter(id => id.includes('/')));
  const listedAt = typeof meta.listedAt === 'string' && meta.listedAt ? meta.listedAt : null;
  const source = typeof meta.source === 'string' ? meta.source : null;
  for (const [id, p] of Object.entries(prices)) {
    if (!staticOr.has(id) || !p || typeof p !== 'object') continue;
    const { input, output } = p;
    if (!Number.isFinite(input) || !Number.isFinite(output) || input <= 0 || output <= 0) continue;
    _liveStaticPrices.set(id, Object.freeze({ input, output, listedAt, source }));
  }
  return _liveStaticPrices.size;
}

/**
 * OpenRouter's live headline price for a hand-priced id, or null when no
 * listing has been read (or the listing did not price it).
 * @returns {null | {input:number, output:number, listedAt:string|null, source:string|null}}
 */
export function liveCataloguePrice(modelId) {
  if (typeof modelId !== 'string') return null;
  return _liveStaticPrices.get(modelId) || null;
}

/** Test-only: forget every recorded live price. Never called in production. */
export function __clearLiveCataloguePrices() { _liveStaticPrices.clear(); }

/**
 * Time-limited promotional prices, keyed by EXACT model id.
 *
 * WHY THIS EXISTS AS A MECHANISM RATHER THAN A COMMENT. `gemini-3.6-flash` and
 * `gemini-3.7-flash` bill at $0.75/$3.75 through 2026-12-31 and DOUBLE to
 * $1.50/$7.50 on 2027-01-01. There were three ways to handle that and only one
 * of them is safe:
 *
 *   • Hard-code $0.75/$3.75 as if permanent. REJECTED. This is v3.6.0's recorded
 *     near-miss in the opposite direction — there, a cached table claimed a
 *     Sonnet 5 price RISE that had actually been cancelled, and trusting it would
 *     have inverted the fallback chain's cost ordering one week after shipping,
 *     silently. A promotional number frozen into the standard table is the same
 *     failure with the clock running the other way: on 2027-01-01 the picker
 *     would quote every user HALF of what they are actually billed, on the one
 *     surface whose entire job is cost honesty, and no ordering assertion would
 *     notice (the array order happens to survive the doubling, so a
 *     cheapest-first test stays green over a wrong number — this project's named
 *     "green over a wrong number" shape).
 *   • Don't offer the two models at all. REJECTED as over-correction: they are
 *     the modern non-lite Flash tier at a genuinely good rate today, and
 *     excluding them for four months only to add them back later trades a real
 *     capability for a problem that is nine lines of code to solve properly.
 *   • Resolve by DATE, and state the expiry in the record. CHOSEN, and both
 *     halves are load-bearing: the date resolution means nobody has to remember
 *     to ship a release on New Year's Day, and the stated expiry means a human
 *     reading the entry cannot mistake $0.75 for a stable price.
 *
 * FAIL-SAFE DIRECTION. The standard (HIGHER) price is the one in
 * MODEL_PRICES_USD_PER_MTOK, and a promotion is a narrowing exception applied on
 * top. So every way this can break — a wrong system clock, this table being
 * dropped, an id typo'd here — degrades to quoting the HIGHER price. That is
 * deliberate and matches the direction this repo already takes on money
 * (v3.9.0: an unrecognised cost tier resolves to 'unknown', never 'similar',
 * "because the fail-safe direction on money is to warn"). A user who is quoted
 * more than they are billed picks a cheaper model than they needed; a user
 * quoted less than they are billed was lied to.
 *
 * `untilMs` is INCLUSIVE and pinned to UTC. A promotion is a published calendar
 * fact, not a local-time one, so parsing it in the machine's timezone would make
 * two users disagree about the price for up to a day.
 */
const PROMOTIONAL_PRICES = {
  'gemini-3.7-flash': {
    price: Object.freeze({ input: 0.75, output: 3.75 }),
    untilIso: '2026-12-31',
    untilMs: Date.parse('2026-12-31T23:59:59.999Z'),
    standardFromIso: '2027-01-01',
  },
  'gemini-3.8-flash': {
    price: Object.freeze({ input: 0.75, output: 3.75 }),
    untilIso: '2026-12-31',
    untilMs: Date.parse('2026-12-31T23:59:59.999Z'),
    standardFromIso: '2027-01-01',
  },
  'gemini-3.6-flash': {
    price: Object.freeze({ input: 0.75, output: 3.75 }),
    untilIso: '2026-12-31',
    untilMs: Date.parse('2026-12-31T23:59:59.999Z'),
    standardFromIso: '2027-01-01',
  },
};
for (const promo of Object.values(PROMOTIONAL_PRICES)) Object.freeze(promo);
Object.freeze(PROMOTIONAL_PRICES);

/**
 * Price for an exact model id AT A GIVEN INSTANT, or null if we don't ship it.
 *
 * Exported (rather than kept private behind getModelPrice) so the offline suite
 * can assert BOTH sides of a promotional boundary today, instead of asserting
 * one side and hoping someone re-reads the comment in January. A guard that can
 * only be exercised on the day it matters is a comment, not a guard.
 *
 * @param {string} modelId
 * @param {number} [atMs]  epoch ms; defaults to now. Non-finite input falls back
 *   to now rather than throwing — a bad clock must not take down an LLM call.
 * @returns {null | {input: number, output: number}}
 */
export function resolveModelPrice(modelId, atMs = Date.now()) {
  if (typeof modelId !== 'string') return null;
  // Dynamically-admitted models (the OpenRouter catalogue) carry their price on
  // the registered entry rather than in the static table, because the static
  // table's stated contract — and the offline invariant that enforces it — is
  // "exactly the ids we ship in this release". Consulted BEFORE the static
  // table only to keep the lookup a single expression; the two sets are
  // disjoint by construction (registerDynamicPrice refuses a statically-priced
  // id, so a dynamic entry can never shadow a hand-verified number).
  if (_dynamicPrices.has(modelId)) return _dynamicPrices.get(modelId);
  if (!Object.hasOwn(MODEL_PRICES_USD_PER_MTOK, modelId)) return null;
  const checked = MODEL_PRICES_USD_PER_MTOK[modelId];
  // v3.72.1: never quote below what the provider now publishes. Per component,
  // the higher of the hand-checked figure and the live listing — see
  // `_liveStaticPrices` for why a LOWER live figure does not lower the quote.
  // Only OpenRouter ids ever carry a live figure; Gemini and Anthropic publish
  // no machine-readable price list, and their promotions below are unaffected.
  const live = _liveStaticPrices.get(modelId);
  const standard = (live && (live.input > checked.input || live.output > checked.output))
    ? Object.freeze({ input: Math.max(checked.input, live.input), output: Math.max(checked.output, live.output) })
    : checked;
  if (!Object.hasOwn(PROMOTIONAL_PRICES, modelId)) return standard;
  const promo = PROMOTIONAL_PRICES[modelId];
  const t = Number.isFinite(atMs) ? atMs : Date.now();
  return t <= promo.untilMs ? promo.price : standard;
}

/**
 * Published price for an exact model id RIGHT NOW, or null if we don't ship it.
 * Signature and return shape unchanged from before promotional pricing existed,
 * so all existing consumers (health-ai.js, ingest-queue.js, the fallback cost
 * banner) keep working untouched and simply become date-correct for free.
 * @returns {null | {input: number, output: number}}
 */
export function getModelPrice(modelId) {
  return resolveModelPrice(modelId, Date.now());
}

/**
 * ── Prices for dynamically-admitted models ───────────────────────────────────
 *
 * OpenRouter's catalogue is 417 models and moves without our release process,
 * so its chat-lane entries are admitted at RUNTIME from the provider's public
 * API rather than hand-typed here. Their prices therefore cannot live in
 * MODEL_PRICES_USD_PER_MTOK, whose contract (and whose offline invariant) is
 * "no entries beyond the ids we actually ship in this release".
 *
 * They still have to be readable through `getModelPrice()`, because that one
 * function is what every cost surface in the app calls — the ingest estimator,
 * `chargeForItem`, `compareModelCost`, the chat cost line. A separate price
 * lookup for one provider would be a second hand-maintained copy of the money
 * path, which is this repo's named cause of the v3.2.0 CRITICAL.
 *
 * Populated ONLY through `setOpenRouterCatalogue`, so a price and an offer are
 * admitted by the same call and cannot disagree. It is therefore empty until
 * the first catalogue arrives and is REBUILT on every one after that — never
 * "empty in this release", which is what this line used to say and which stops
 * being true the moment the runtime overlay is fetched.
 */
const _dynamicPrices = new Map();

/**
 * Register a dynamic price. Refuses to shadow a statically-priced id, refuses a
 * non-positive or non-finite figure, and freezes what it stores.
 *
 * A free model registers NOTHING: `getModelPrice()` must keep returning null for
 * it (see FREE_MODELS), and storing `{input: 0, output: 0}` here is precisely the
 * inert-budget-cap bug that posture exists to prevent.
 */
function registerDynamicPrice(modelId, price) {
  if (typeof modelId !== 'string' || modelId.length === 0) return false;
  if (Object.hasOwn(MODEL_PRICES_USD_PER_MTOK, modelId)) return false;
  if (!price || typeof price !== 'object') return false;
  const { input, output } = price;
  if (!Number.isFinite(input) || !Number.isFinite(output) || input <= 0 || output <= 0) return false;
  _dynamicPrices.set(modelId, Object.freeze({ input, output }));
  return true;
}

/**
 * ── TIERED (long-context) PRICING — a flat price is a LIE for these models ────
 *
 * 60 of OpenRouter's 417 models carry `pricing.overrides`: the rate CHANGES
 * above a prompt-token threshold. `anthropic/claude-sonnet-4.5` DOUBLES above
 * 200,000 prompt tokens — $3→$6 in, $15→$22.50 out.
 *
 * WHY THIS IS WORSE THAN THE PROMOTIONAL-PRICE TRAP IT RESEMBLES. A promotion
 * expires on a DATE, which is knowable in advance and resolvable by clock (see
 * PROMOTIONAL_PRICES). A tier fires on the SIZE OF THE REQUEST — and the
 * requests that cross it are exactly this app's large runs, the ones where a
 * user is spending most. A flat entry would quote half the real rate on the
 * calls that cost the most, on a spend surface, and no ordering assertion would
 * notice: the array order survives a doubling, this project's named "green over
 * a wrong number" shape.
 *
 * HOW IT IS HANDLED IN THIS PASS — stated plainly rather than half-solved.
 * The Curator's price model is a single `{input, output}` pair, and every
 * consumer (`chargeForItem`, the estimator, `compareModelCost`, and the
 * composer's MIRRORED copy of the charge formula that a 126-case suite pins to
 * exact-dollar equality) assumes one rate per model. Threading a threshold
 * through all of that is a money-path change that deserves its own release and
 * its own proof.
 *
 * So: a model with tiered pricing is admitted for CHAT ONLY, structurally.
 * `defineOfferableModel` REFUSES to build a 'general' or 'caution' entry for one.
 * That is safe for the specific reason that chat's prompt is bounded and small —
 * chat.js caps loaded content at 60 KB plus a 12 KB catalogue, on the order of
 * 20k tokens, an order of magnitude under the lowest threshold seen (200k) — so
 * the flat rate we quote for chat is the rate that is actually billed. The build
 * lane, which is the only lane that can cross a threshold, cannot reach these
 * models at all.
 *
 * Empty until 2026-10-08, when claude-haiku-5-5 became its first entry (below).
 * The mechanism exists so a tiered model cannot be admitted by omission.
 */
/**
 * The ABOVE-THRESHOLD rate of each tiered static model, as DATA — and, since
 * 2026-10-08 (the release that let claude-haiku-5-5 build a wiki), READ BY THE
 * MONEY PATH: `priceUsageUsd`, `rateForPromptTokens` and `estimateRates` below
 * are the one place a tiered rate is resolved, and every cost surface (the
 * batch estimate and budget cap, `chargeForItem`, ai-run's finished-run price,
 * chat's recorded answer price, Health/Compile estimates) goes through them.
 * The offer entry's `priceTierThresholdTokens` and `priceAbove` are DERIVED
 * from this table, and the price-truth suite checks a note's "rises 5x"
 * against it rather than against prose.
 *
 * A model listed here is FULLY SPECIFIED: a threshold and the upper-tier
 * {input, output}. That is what `defineOfferableModel` requires before a
 * tiered model may enter the build lane — a model that is tiered by any other
 * route (OpenRouter's `tiered: true`, which reports THAT a rate changes but
 * not where) has no schedule here, cannot be priced per call, and stays
 * chat-only.
 */
const TIERED_PRICES = Object.freeze({
  // The first entry (2026-10-08). platform.claude.com/docs/en/about-claude/pricing
  // lists Claude Haiku 5.5 at $0.10/$0.50 "for prompts up to 100,000 tokens" and
  // $0.50/$2.50 "for prompts over 100,000 tokens" (cache reads $0.01 / $0.05).
  // The threshold sits INSIDE the size of a real ingest outline on a large wiki.
  'claude-haiku-5-5': Object.freeze({
    thresholdTokens: 100000,
    above: Object.freeze({ input: 0.50, output: 2.50 }),
  }),
});
const TIERED_PRICE_MODELS = Object.freeze(new Set(Object.keys(TIERED_PRICES)));

/**
 * True when a model's published rate changes above some prompt size — either
 * because it is on the static list or because the entry being admitted declares
 * a threshold read from the provider.
 */
function hasTieredPricing(modelId, spec) {
  // `tiered: true` is the PRODUCER this predicate lacked. Until it existed, the
  // only two ways to be tiered were a `priceTierThresholdTokens` nobody set and
  // an empty static Set — so the refusal below was vacuous, and the real
  // `anthropic/claude-sonnet-4.5` (which DOUBLES above 200k prompt tokens) was
  // admitted to the BUILD lane at a flat rate. `openRouterRecordToSpec()` now
  // reads `pricing.overrides` off the provider's payload and sets this flag.
  //
  // PRESENCE, not a threshold: the exact JSON shape of `pricing.overrides` is
  // unverified, so the mapper reports THAT a rate changes without inventing
  // WHERE. Presence is everything the refusal needs; a guessed threshold would
  // be a made-up number on a spend surface.
  if (spec && spec.tiered === true) return true;
  if (spec && Number.isFinite(spec.priceTierThresholdTokens)) return true;
  return typeof modelId === 'string' && TIERED_PRICE_MODELS.has(modelId);
}

/**
 * ── THE TIER-AWARE MONEY PATH (2026-10-08) ───────────────────────────────────
 *
 * Every function that turns tokens into dollars, or quotes a rate for an
 * estimate, resolves a TIERED model here. Flat models fall straight through to
 * `resolveModelPrice`, so for them the answers are identical to before.
 *
 * WHAT COUNTS AS "THE PROMPT". The provider's page says a Haiku 5.5 "prompt of
 * over 100,000 tokens pays higher prices" without naming which usage fields
 * make up the prompt. We count EVERY input-side token the call reported —
 * `inputTokens + cachedReadTokens + cacheWriteTokens`, the total prompt size by
 * the provider-neutral convention on normalizeGeminiUsage — because that is
 * the reading that crosses the line EARLIEST: if the provider counts fewer
 * fields, we quote the upper tier on a few calls it bills at the lower one,
 * never the reverse. Strictly OVER the threshold pays the upper tier (the page
 * says "up to 100,000" and "over 100,000"), so exactly 100,000 is the lower.
 *
 * ALL OF A CALL'S TOKENS MOVE TOGETHER. Above the threshold the page lists a
 * different input, output, cache-write and cache-read figure for the whole
 * request; there is no split of one call across two tiers. So a call is
 * classified once, by its own prompt, and every one of its tokens is priced at
 * that tier.
 */

/** The full tier schedule of a tiered model, or null. */
export function priceTierFor(modelId) {
  if (typeof modelId !== 'string' || !Object.hasOwn(TIERED_PRICES, modelId)) return null;
  return TIERED_PRICES[modelId];
}

/** Total prompt size of ONE call's normalised usage (all input-side fields). */
export function callPromptTokens(u) {
  const n = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  if (!u || typeof u !== 'object') return 0;
  return n(u.inputTokens) + n(u.cachedReadTokens) + n(u.cacheWriteTokens);
}

/** Did this ONE call cross its model's price threshold? false for a flat model. */
export function isAboveTierCall(modelId, u) {
  const tier = priceTierFor(modelId);
  return !!tier && callPromptTokens(u) > tier.thresholdTokens;
}

/**
 * The {input, output} rate a call with this prompt size is billed at. For a
 * flat model, `resolveModelPrice`. For a tiered one: the lower tier at or under
 * the threshold, the upper tier over it, and — the conservative half — the
 * UPPER tier when the prompt size is unknown (`null`, `undefined`, NaN).
 */
export function rateForPromptTokens(modelId, promptTokens, atMs = Date.now()) {
  const base = resolveModelPrice(modelId, atMs);
  if (!base) return null;
  const tier = priceTierFor(modelId);
  if (!tier) return base;
  const known = typeof promptTokens === 'number' && Number.isFinite(promptTokens);
  return (known && promptTokens <= tier.thresholdTokens) ? base : tier.above;
}

/**
 * The rate to ESTIMATE with, before any call has run, given the largest prompt
 * a planned call could carry (or null when the planner cannot bound it).
 * Conservative by construction: any call that COULD cross the line is quoted
 * at the upper tier. Returns `{input, output, tiered, aboveTier}` or null.
 */
export function estimateRates(modelId, maxPromptTokens = null, atMs = Date.now()) {
  const r = rateForPromptTokens(modelId, maxPromptTokens, atMs);
  if (!r) return null;
  const tiered = !!priceTierFor(modelId);
  return { input: r.input, output: r.output, tiered, aboveTier: tiered && r !== resolveModelPrice(modelId, atMs) };
}

/**
 * How far BELOW the threshold an ESTIMATED call must sit before an estimate may
 * quote it at the lower tier. An estimate's prompt size comes from a character
 * count divided by a chars-per-token constant — a proxy measured within roughly
 * ±15% (compile-estimate.js records 0.855x-1.108x on seven runs) and sized on an
 * older tokenizer. A 1.5x margin means a planned call is quoted at the upper
 * tier whenever its estimated prompt exceeds two thirds of the threshold
 * (66,667 tokens for Haiku 5.5): the "could cross" reading, so an estimate,
 * and the budget cap built from it, never quotes the cheap tier for a call that
 * might bill the dear one. It is never used to CHARGE — a finished call is
 * priced by its own reported prompt.
 */
export const TIER_ESTIMATE_MARGIN = 1.5;

/** The measured input-side tokenizer premium of an offerable model, else 1. */
export function tokenizerFactorOf(modelId) {
  for (const provider of KNOWN_PROVIDERS) {
    const e = findOfferableModel(provider, modelId);
    if (e && typeof e.tokenizerFactor === 'number' && Number.isFinite(e.tokenizerFactor) && e.tokenizerFactor >= 1) {
      return e.tokenizerFactor;
    }
  }
  return 1;
}

/**
 * Hidden reasoning tokens to allow for one planned call, at the high end of an
 * estimate whose output figure counts VISIBLE text only: 0 for a model measured as
 * not thinking. Never added to an output figure measured on that model's own bill.
 * One table with the browser: shared/answer-price.js `thinkingAllowance`.
 */
export function thinkingTokensPerCall(modelId) {
  for (const provider of KNOWN_PROVIDERS) {
    const e = findOfferableModel(provider, modelId);
    if (e) return thinkingAllowance(e);
  }
  return 0;
}

/**
 * Rate for ONE PLANNED call whose prompt is `promptChars` characters, before it
 * runs: `{input, output, tiered, aboveTier}` or null. The prompt-token figure is
 * `promptChars / charsPerToken`, times the model's measured tokenizer premium,
 * times TIER_ESTIMATE_MARGIN — and an unknown size quotes the upper tier.
 */
export function estimateCallRates(modelId, promptChars, charsPerToken, atMs = Date.now()) {
  if (!priceTierFor(modelId)) return estimateRates(modelId, null, atMs);
  const ok = typeof promptChars === 'number' && Number.isFinite(promptChars) && promptChars >= 0
    && typeof charsPerToken === 'number' && Number.isFinite(charsPerToken) && charsPerToken > 0;
  const tokens = ok ? (promptChars / charsPerToken) * tokenizerFactorOf(modelId) * TIER_ESTIMATE_MARGIN : null;
  return estimateRates(modelId, tokens, atMs);
}

/**
 * Cache-read multiplier overrides, per MODEL, read off the live pricing page on
 * 2026-10-08: "Cache read (hit) 0.1x base input price (… 0.05x on Claude Opus
 * 5.5 and Claude Sonnet 5.5)". Every other Anthropic model reads at 0.1x.
 */
const CACHE_READ_MULTIPLIER_BY_MODEL = Object.freeze({
  'claude-sonnet-5-5': 0.05,
  'claude-opus-5-5':   0.05,
});

/**
 * The cached-read and cache-write multipliers on a model's BASE INPUT rate (of
 * the tier the call is billed at). Anthropic: 0.1x / 1.25x from the provider's
 * page (0.05x read on the two models above). Every other provider: full price
 * on reads — OpenRouter MEASURED at full price, Gemini unmeasured and therefore
 * charged high — and 1.25x on writes, which errs upward. This is the rule
 * `chargeForItem`'s and ai-run's private copies stated; they now call this.
 */
export function cacheRatesFor(modelId) {
  if (typeof modelId === 'string' && modelId && isOfferableModel('anthropic', modelId)) {
    const read = Object.hasOwn(CACHE_READ_MULTIPLIER_BY_MODEL, modelId)
      ? CACHE_READ_MULTIPLIER_BY_MODEL[modelId] : 0.1;
    return { read, write: 1.25 };
  }
  return { read: 1, write: 1.25 };
}

/**
 * USD for normalised usage on one model: ONE call, or a running total from
 * `makeUsageAccumulator` (ingest.js). THE one tier-aware formula.
 *
 *   • free model (membership)   → 0
 *   • no published price        → null
 *   • flat model                → each token class at its rate
 *   • tiered model, and usage carries `aboveTier` (the accumulator's per-call
 *     split: the tokens of the calls that crossed) → the rest at the lower
 *     tier, `aboveTier` at the upper one
 *   • tiered model, a single call (`calls === 1`) → the tier of its own prompt
 *   • tiered model, a total of unknown composition → ALL at the upper tier.
 *     Conservative on purpose: an aggregate that cannot say which calls crossed
 *     is never priced at the rate that would flatter it.
 */
export function priceUsageUsd(modelId, usage, atMs = Date.now()) {
  if (typeof modelId !== 'string' || !modelId || !usage || typeof usage !== 'object') return null;
  if (isFreeModel(modelId)) return 0;
  const base = resolveModelPrice(modelId, atMs);
  if (!base) return null;
  const n = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  // Resolved only when a cache term exists: `cacheRatesFor` reads the offer
  // catalogue, and `defineOfferableModel` calls this function WHILE that
  // catalogue is being built (its tier self-check, cache-free by design).
  let mult = null;
  const rates = () => (mult || (mult = cacheRatesFor(modelId)));
  const part = (u, r) => (n(u.inputTokens) / 1e6) * r.input
    + (n(u.outputTokens) / 1e6) * r.output
    + (n(u.cachedReadTokens) ? (n(u.cachedReadTokens) / 1e6) * r.input * rates().read : 0)
    + (n(u.cacheWriteTokens) ? (n(u.cacheWriteTokens) / 1e6) * r.input * rates().write : 0);
  const tier = priceTierFor(modelId);
  if (!tier) return part(usage, base);
  const split = usage.aboveTier;
  if (split && typeof split === 'object') {
    const below = {
      inputTokens: Math.max(0, n(usage.inputTokens) - n(split.inputTokens)),
      outputTokens: Math.max(0, n(usage.outputTokens) - n(split.outputTokens)),
      cachedReadTokens: Math.max(0, n(usage.cachedReadTokens) - n(split.cachedReadTokens)),
      cacheWriteTokens: Math.max(0, n(usage.cacheWriteTokens) - n(split.cacheWriteTokens)),
    };
    return part(below, base) + part(split, tier.above);
  }
  if (usage.calls === 1) return part(usage, isAboveTierCall(modelId, usage) ? tier.above : base);
  return part(usage, tier.above);
}

/**
 * USD for an ingest's usage TOTALS (`makeUsageAccumulator`), across every model that
 * answered. With per-model subtotals (`totals.byModel`) that account for every call,
 * each model's tokens are priced at its own rates and summed; a model with no
 * published price makes the whole figure null (never a partial sum shown as the
 * bill). Without them (an older or hand-built total), it is `priceUsageUsd` on
 * `totals.model`, exactly as before.
 */
export function priceUsageTotalsUsd(totals, atMs = Date.now()) {
  if (!totals || typeof totals !== 'object') return null;
  const by = totals.byModel && typeof totals.byModel === 'object' ? Object.entries(totals.byModel) : [];
  const callsIn = by.reduce((s, [, u]) => s + (u && Number.isFinite(u.calls) ? u.calls : 0), 0);
  if (by.length > 0 && callsIn === totals.calls) {
    let sum = 0;
    // A total that has lost its tier split is priced as blind (the upper tier), as
    // `priceUsageUsd` does: subtotals never make it cheaper than the total says.
    const blind = !(totals.aboveTier && typeof totals.aboveTier === 'object');
    for (const [model, u0] of by) {
      let u = u0;
      if (blind && u && typeof u === 'object') { const { aboveTier, ...rest } = u; u = rest; }
      const usd = priceUsageUsd(model, u, atMs);
      if (typeof usd !== 'number' || !Number.isFinite(usd)) return null;
      sum += usd;
    }
    return sum;
  }
  return priceUsageUsd(totals.model, totals, atMs);
}

/**
 * Does this id LOOK like a moving alias?
 *
 * The authoritative signal is OpenRouter's `alias_target`, read by
 * `openRouterRecordToSpec()`. This is the second, independent layer: it works on
 * an id ALONE, so it also covers a hand-written spec that never went through the
 * mapper, and it covers the other providers, whose `*-latest` ids are moving
 * aliases in exactly the same way (`claude-3-5-haiku-latest` was one, until a
 * live probe found the whole generation 404'd in v3.6.0).
 *
 * A moving id is refused because the user does not know what they picked and the
 * price we quote is the alias's, not the target's.
 *
 * VERIFIED SAFE AT MODULE LOAD: 0 of the 17 ids this app currently ships —
 * defaults, fallback rungs, priced entries and offerable entries — match. A
 * false positive here would be a throw at import time, i.e. the whole app.
 */
function looksLikeMovingAlias(modelId) {
  return typeof modelId === 'string' && /[-:]latest$/i.test(modelId);
}

/**
 * ── DOMINATED: alive, fairly priced, and measurably worse than a same-priced
 *    sibling ────────────────────────────────────────────────────────────────
 *
 * The companion to the RETIRED list in test-chat-model.js §9, and deliberately a
 * SEPARATE concept:
 *
 *   RETIRED   — the id 404s. Shipping it does nothing at all.
 *   DOMINATED — the id works and is honestly priced, but another model at the
 *               SAME price measured better on every axis we tested. Shipping it
 *               works; it just costs the user quality for no saving.
 *
 * THE TWO LISTS THIS CONSTRAINS ARE NOT THE SAME LIST, and the distinction is
 * the whole reason this exists rather than a single ban:
 *
 *   FALLBACK_CHAINS — the app picks FOR the user, silently, on the worst day
 *     (their pinned default has just been retired). A dominated rung there is
 *     indefensible: nobody chose it, nobody was told, and its documented promise
 *     is "the cheapest model that still WORKS". A DOMINATED id must therefore
 *     never appear in a chain — asserted in test-chat-model.js.
 *   OFFERABLE_MODELS — the USER picks, deliberately, with the measured reason on
 *     screen. Hiding a working model there would be deciding for someone what
 *     they may spend their own API key on. The honest answer is to show it and
 *     label it, which is what `suitability` + `note` + this list are for.
 *
 * So DOMINATED ∩ FALLBACK_CHAINS = ∅, while DOMINATED ⊆ OFFERABLE is fine.
 *
 * `gemini-3.5-flash-lite` is the founding entry: it was pulled from the Gemini
 * chain on 2026-08-26 by an ad-hoc pair of assertions naming it specifically.
 * Those assertions are folded into this list, so the next dominated model is
 * caught by the same invariant instead of needing its own bespoke pair.
 */
export const DOMINATED_MODELS = Object.freeze({
  // 'gemini-3.5-flash-lite' (dominated by gemini-2.5-flash) left this list on
  // 2026-11-07: gemini-2.5-flash is retired (404 for new keys), so nothing at
  // its price dominates it any more, and it is now the Gemini default.
  // 'claude-opus-4-5' (dominated by claude-opus-5) left this list when it was
  // retired from the catalogue on 2026-10-08 — see RETIRED_MODELS.
});

/**
 * ── AWAITING MEASUREMENT: real models we deliberately do NOT offer ───────────
 *
 * Price and output ceiling for both were read off the provider's documentation,
 * but neither has been probed live against this repo's real ingest outline
 * prompt. That is disqualifying, not a formality — a model may not be offered
 * for a feature it has never been measured against, and the sharpest evidence
 * for that rule is in the data this table was built from:
 *
 *   THINKING BEHAVIOUR IS PER-MODEL, NOT PER-GENERATION. `claude-opus-5` was
 *   released AFTER `claude-sonnet-5` and thinks 0/3, while sonnet-5 thinks 7/7.
 *   Two models one release apart, opposite behaviour. So for any unprobed id the
 *   `thinks` flag is genuinely UNKNOWN, and a guess there is a guess about
 *   billed output tokens drawn from the same budget as the answer.
 *
 * These ids must not be offerable, must not be a default, must not be a fallback
 * rung, and must carry no price entry — all four asserted in test-chat-model.js.
 * To promote one: probe it live with the REAL prompt (a toy "return this JSON"
 * probe will not reproduce the failures this table records), then add its price,
 * cap and measured fields together.
 */
// EMPTY since 2026-10-08: its two entries, claude-opus-4-7 and claude-opus-4-6,
// are two generations behind Opus 5.5 and were RETIRED rather than measured
// (see RETIRED_MODELS). The mechanism stays, for the next real-but-unprobed id.
export const AWAITING_MEASUREMENT = Object.freeze({});

/**
 * ── RETIRED_MODELS: taken out of the catalogue BY POLICY, not because they 404 ─
 *
 * The maintainer's rule (2026-10-08): The Curator offers the CURRENT Anthropic
 * generation and the one immediately before it, and nothing older — Haiku 5.5 /
 * 4.5 (there is no Haiku 5), Sonnet 5.5 / 5, Opus 5.5 / 5. Every Anthropic id
 * below still ANSWERS on the API (GET /v1/models listed all of them on 2026-10-08) — this is a
 * different idea from test-chat-model.js §9's RETIRED list, which is ids that
 * 404. Neither the Fable line (claude-fable-5, -5-1) nor any Mythos model was
 * ever in the catalogue, so nothing here concerns them.
 *
 * THE OTHER REASON AN ID IS HERE (2026-11-07): the provider stopped serving it.
 * Granite 4.0 H Micro has 0 OpenRouter endpoints and left /api/v1/models, so a
 * stored pick of it can only fail. Such an entry carries `why`, the note's own
 * sentence, because the generation rule above does not explain it. Its successor
 * is the OpenRouter default, which COSTS MORE than Granite did: the note says so.
 *
 * Removing a model from OFFERABLE_MODELS already made a stored pick of it fall
 * back to the provider DEFAULT on the read side — which would have quietly
 * moved a user who chose Opus 4.8 down to Haiku 4.5. The maintainer's choice
 * is the opposite direction: FORWARD, to the same family's newest model. So:
 *
 *   • READ side — `storedSelection` maps a retired pick to its successor before
 *     anything else sees it, so no call ever runs on the default by accident.
 *   • WRITE side — `migrateRetiredModelSelections()` (called at server start)
 *     rewrites the stored pick once and records a one-time note, which the app
 *     shows until the user dismisses it.
 *   • BROWSER — the chat composer's remembered pick (localStorage
 *     `curator-next-chat-model`) is migrated by the same map, served on
 *     GET /api/config/model-retirement.
 *
 * `choosesPages: false` = the successor was never measured choosing Ask's pages, so
 * a page-choosing pick does not move to it: it is cleared and the person's own Ask
 * model chooses (planningModelFor, migrateRetiredModelSelections).
 *
 * A successor must be offerable AND build-lane (asserted in test-chat-model):
 * a build pick moved forward must still be able to build.
 */
export const RETIRED_MODELS = Object.freeze({
  'claude-sonnet-4-6': Object.freeze({ provider: 'anthropic', label: 'Sonnet 4.6', lastPrice: { input: 3, output: 15 }, successor: 'claude-sonnet-5-5', retiredOn: '2026-10-08' }),
  'claude-sonnet-4-5': Object.freeze({ provider: 'anthropic', label: 'Sonnet 4.5', lastPrice: { input: 3, output: 15 }, successor: 'claude-sonnet-5-5', retiredOn: '2026-10-08' }),
  'claude-opus-4-8':   Object.freeze({ provider: 'anthropic', label: 'Opus 4.8', lastPrice: { input: 5, output: 25 }, successor: 'claude-opus-5-5',   retiredOn: '2026-10-08' }),
  'claude-opus-4-7':   Object.freeze({ provider: 'anthropic', label: 'Opus 4.7', lastPrice: { input: 5, output: 25 }, successor: 'claude-opus-5-5',   retiredOn: '2026-10-08' }),
  'claude-opus-4-6':   Object.freeze({ provider: 'anthropic', label: 'Opus 4.6', lastPrice: { input: 5, output: 25 }, successor: 'claude-opus-5-5',   retiredOn: '2026-10-08' }),
  'claude-opus-4-5':   Object.freeze({ provider: 'anthropic', label: 'Opus 4.5', lastPrice: { input: 5, output: 25 }, successor: 'claude-opus-5-5',   retiredOn: '2026-10-08' }),
  // 2026-11-07: Google answers 404 "no longer available to new users" for both
  // 2.5 ids on a new key. A model the provider stopped serving moves to the
  // provider DEFAULT (the Granite rule), and both notes name the price: Flash
  // Lite 2.5's successor costs more; Flash 2.5's costs exactly the same.
  'gemini-2.5-flash-lite': Object.freeze({
    provider: 'gemini', label: 'Flash Lite 2.5', lastPrice: { input: 0.10, output: 0.40 }, successor: 'gemini-3.5-flash-lite', retiredOn: '2026-11-07',
    why: 'Google no longer serves Flash Lite 2.5 to new API keys. Flash Lite 3.5, the Gemini default, costs more: $0.30 in and $2.50 out per million tokens, against $0.10 and $0.40.',
  }),
  'gemini-2.5-flash': Object.freeze({
    provider: 'gemini', label: 'Flash 2.5', lastPrice: { input: 0.30, output: 2.50 }, successor: 'gemini-3.5-flash-lite', retiredOn: '2026-11-07',
    why: 'Google no longer serves Flash 2.5 to new API keys. Flash Lite 3.5, the Gemini default, costs the same, $0.30 in and $2.50 out per million tokens. Flash 3.7 is the newer full Flash model, at $0.75 and $3.75 until 2026-12-31, then $1.50 and $7.50.',
  }),
  'ibm-granite/granite-4.0-h-micro': Object.freeze({
    provider: 'openrouter', label: 'Granite 4.0 H Micro', lastPrice: { input: 0.017, output: 0.112 }, successor: 'upstage/solar-pro4', retiredOn: '2026-11-07',
    why: 'OpenRouter no longer serves Granite 4.0 H Micro. Solar Pro 4 is the OpenRouter default, and it costs more: Granite was $0.017 in and $0.112 out per million tokens.',
  }),
  // 2026-12-23: gone from GET /api/v1/models, …/endpoints answers 404.
  'moonshotai/kimi-k2-0905': Object.freeze({
    provider: 'openrouter', label: 'Kimi K2 0905', lastPrice: { input: 0.60, output: 2.50 }, successor: 'upstage/solar-pro4', retiredOn: '2026-12-23', choosesPages: false,
    why: 'OpenRouter no longer serves Kimi K2 0905. Solar Pro 4, the OpenRouter default, costs less: $0.15 in and $0.60 out per million tokens, against $0.60 and $2.50.',
  }),
});

/**
 * ── DEFAULT CHANGES: a user with NO stored pick is moved too ─────────────────
 * RETIRED_MODELS moves a stored pick. A user who never picked runs DEFAULTS,
 * and moving a default moves their model and their price with nothing stored to
 * migrate — the silent price change this repo refuses. Each entry here is
 * announced ONCE (config `defaultChangeAcks`) to a user who has that provider's
 * key saved and no stored pick when the server starts.
 */
export const DEFAULT_CHANGES = Object.freeze({
  gemini: Object.freeze({
    from: 'gemini-2.5-flash-lite', to: 'gemini-3.5-flash-lite', on: '2026-11-07',
    text: 'The Gemini model that builds your knowledge is now Flash Lite 3.5. Google no longer serves Flash Lite 2.5 to new API keys ' +
      '(on those keys Flash Lite 3.1 was answering instead). Flash Lite 3.5 costs $0.30 in and $2.50 out per million tokens, ' +
      'against $0.10 and $0.40 for 2.5. You can pick another model in Settings.',
  }),
});

/** The id whose model really answers under this name today (Google sends some old names to a newer model). */
function servedAs(modelId) {
  const r = resultRecord(modelId);
  return r && typeof r.nowServes === 'string' && r.nowServes ? r.nowServes : modelId;
}

/** Did this model pass a build test at some time, ours or the person's, on whatever version? */
function oncePassed(provider, modelId) {
  const r = resultRecord(modelId);
  if (r && ((r.build && r.build.passed === true) || (Array.isArray(r.earlier) && r.earlier.some((e) => e && e.build && e.build.passed === true)))) return true;
  // Hand-measured, and its maker answers the name with another version now (servedAs).
  const entry = findOfferableModel(provider, modelId);
  if (entry && entry.suitability !== 'chat-only') return true;
  // The person's own test, also a later one that failed: a model could only be CHOSEN after a pass.
  return provider === 'openrouter' && !!getLocalQualification(modelId);
}

/** The successor a retired id migrates to, or null (not retired / successor not offered). */
export function retiredModelSuccessor(provider, modelId) {
  if (typeof modelId !== 'string' || !Object.hasOwn(RETIRED_MODELS, modelId)) return null;
  const r = RETIRED_MODELS[modelId];
  if (r.provider !== provider) return null;
  if (!isOfferableModel(provider, r.successor)) return null;
  // v4.24.0 (owner, decision 8): a DEARER successor is never moved to. The person is asked.
  return successorIsDearer(r) ? null : r.successor;
}

/** Would the successor of a retired model cost more? At its dearest: upper tier, and the price after a promotion. An unknown price counts as dearer. */
function successorIsDearer(r) {
  const old = r && r.lastPrice;
  const std = MODEL_PRICES_USD_PER_MTOK[r.successor] || getModelPrice(r.successor);
  const tier = priceTierFor(r.successor);
  if (!old || !std) return true;
  const now = tier ? tier.above : std;
  return now.input > old.input || now.output > old.output;
}

/**
 * ── GONE, AND THE PERSON MUST CHOOSE (v4.24.0, owner decision 8) ─────────────
 * True for a picked model that cannot answer any more and that the app does not
 * replace by itself: a retired one whose successor is dearer, or one its provider
 * no longer lists and this app no longer offers. Nothing is sent and nothing is
 * spent on it: callLLM refuses before the call, and the add-a-source gates read
 * the same through catalogueAbsence. `null` from the list ("nobody checked") is
 * never "gone".
 */
export function modelNeedsAnswer(provider, modelId) {
  if (!isKnownProvider(provider) || typeof modelId !== 'string' || !/^[\w.:~/-]{1,160}$/.test(modelId)) return false;
  if (isOfferableModel(provider, modelId)) return false;
  if (Object.hasOwn(RETIRED_MODELS, modelId) && RETIRED_MODELS[modelId].provider === provider) return retiredModelSuccessor(provider, modelId) === null;
  // Still on OpenRouter's list, but a check left it out (no structured answers any more, no price): the
  // app's default would be another model at another price, so the person is asked here too.
  if (provider === 'openrouter' && Object.hasOwn(_orDropped, modelId)) return true;
  return listedAbsence(provider, modelId) === 'missing';
}

/**
 * ── THE PLANNING MODEL (fix round R3, owner decision 2026-12-08) ──────────────
 * THE DEFAULTS ARE ONE TABLE (PLANNING_DEFAULTS) and a measured choice still to
 * be made: the live run compares gemini-3.5-flash, gemini-3.7-flash and
 * z-ai/glm-5.3-flash (OpenRouter) as planners. Every call is
 * priced from the registry per call (priceServedAnswer → priceUsageUsd).
 * Ask's step 1 chooses the pages an answer reads. Measured live (run 3, the
 * owner's 3,500-page domain): on the Lite default the choice was UNSTABLE
 * (must-have pages planned 64 → 55 of 110; "my latest five" never chose the
 * fifth in 3 runs), while gemini-3.7-flash as the planner chose the right
 * pages from the same cards. So the planner runs on a PLANNING model per
 * provider, with its thinking limited (thinkingParamsFor), and the ANSWER stays
 * on the person's chosen model. The provider is the answer's own (no question
 * is ever sent to a second vendor), so the key is the answer's key.
 *   gemini     gemini-3.7-flash   — measured: chose all five of "my latest five"
 *                                   and the October set; the least hidden
 *                                   reasoning of the Flash family.
 *   anthropic  claude-haiku-5-5   — the current Haiku-class model and the
 *                                   cheapest Anthropic model ($0.10/$0.50 under
 *                                   100,000 prompt tokens; a planner prompt is
 *                                   ≈ 12,000). TIERED: priced per call by
 *                                   priceUsageUsd, never a flat rate.
 *   openrouter none               — no model there was measured choosing pages
 *                                   (Kimi K2 0905 stood here unmeasured until
 *                                   OpenRouter withdrew it, 2026-12-23): the
 *                                   person's Ask model chooses. A pick gets no
 *                                   thinking parameter: the app sends
 *                                   `require_parameters: true`, so an unsupported
 *                                   one would turn the route into a 404.
 * No pick (v4.24.0): the table decides; a default not offerable on this install →
 * null: the answer model plans. An OpenRouter model missing from OpenRouter's own
 * list counts as not offerable here. Google's list decides nothing: Google routes a
 * delisted id to its successor (gemini-3.7-flash, read 2026-12-23).
 */
export const PLANNING_DEFAULTS = Object.freeze({
  gemini: 'gemini-3.8-flash', // v4.24.0: what Google answers gemini-3.7-flash with, under its own name (same price)
  anthropic: 'claude-haiku-5-5',
});
/**
 * THE APP CHOOSES IT ALONE (v4.24.0, owner decision 6): no pick, no setting. Its cost is inside the
 * one price shown for an answer. → { provider, model, source: 'default' } | null (the answer model plans).
 * `defaults`: the table (a suite passes another to prove a default that is not offerable here is never returned).
 */
export function planningModelFor(provider, defaults = PLANNING_DEFAULTS) {
  if (!isKnownProvider(provider)) return null;
  const d = defaults && Object.hasOwn(defaults, provider) ? defaults[provider] : null;
  const served = !!d && isOfferableModel(provider, d) && !(provider === 'openrouter' && catalogueAbsence(provider, d) === 'missing');
  return served ? { provider, model: d, source: 'default' } : null;
}

/**
 * ── THE LIGHT ANSWER TIER (fix round R3, owner input 2026-12-08) ──────────────
 * GRACEFUL DEGRADATION: a light answer model must still answer ACCURATELY, only
 * less fully. For an answer on one of these models the planned answer is told
 * to state only what its pages support and keep it concise, and the answer
 * shows one quiet line, "A stronger model answers more accurately — choose one for Ask"
 * (pre-release 2026-12-08: the words name Ask, where the model is chosen)
 * (Simple and Pro; never under a stronger model). ONE LIST, here beside the
 * registry: measured light — run 3 (31 questions, the Lite default): answers
 * one figure short on 11 questions where gemini-3.7-flash answered in full.
 * Adding a model is one line; the Settings payload and the answer read only this.
 */
export const LIGHT_ANSWER_MODELS = Object.freeze(['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']);
export function isLightAnswerModel(modelId) {
  return typeof modelId === 'string' && LIGHT_ANSWER_MODELS.includes(modelId);
}

/**
 * ── LIMITED THINKING, for one caller only (fix round R3) ──────────────────────
 * `generateText(…, { thinking: 'limited' })` limits a THINKING model's hidden
 * reasoning where the provider allows it; every other caller passes nothing and
 * its request is byte-identical (pinned in test-plan-r3.js). Applied per
 * dispatched model, so a fallback rung gets its own decision. Only a model the
 * catalogue MEASURED as thinking (`thinks: true`) gets a parameter — a
 * non-thinking model is sent exactly what it was always sent.
 *   gemini     generationConfig.thinkingConfig = { thinkingLevel: 'low' }
 *   anthropic  thinking = { type: 'disabled' } (no extended thinking)
 *   openrouter none (see PLANNING_DEFAULTS: require_parameters would 404 the route)
 * Returns the request fields to add, or null.
 */
export function thinkingParamsFor(provider, model, thinking) {
  if (thinking !== 'limited') return null;
  const entry = findOfferableModel(provider, model);
  if (!entry || entry.thinks !== true) return null;
  // final audit A2: a model whose API refuses turning thinking off gets no parameter (its request is unchanged)
  if (entry.thinkingOff === false) return null;
  // A table, not `if (provider === …)` chains: a suite locates callProvider's Gemini branch by that literal.
  const LIMITS = { gemini: () => ({ thinkingConfig: { thinkingLevel: 'low' } }), anthropic: () => ({ thinking: { type: 'disabled' } }) };
  return Object.hasOwn(LIMITS, provider) ? LIMITS[provider]() : null;
}

/** Display label of an offerable model, or the id. */
function labelOfOffer(provider, id) {
  const e = findOfferableModel(provider, id);
  return e && e.label ? e.label : id;
}

/**
 * The note shown once after a migration: what changed and why, in one line.
 * Built here so the server note and the browser note use the same words.
 */
export function retirementNoteText(from, to, lane) {
  const r = Object.hasOwn(RETIRED_MODELS, from) ? RETIRED_MODELS[from] : null;
  const fromLabel = r ? r.label : from;
  const toLabel = r ? labelOfOffer(r.provider, to) : to;
  const where = lane === 'chat' ? 'Your Ask model' : 'The model that builds your knowledge';
  if (r && r.why) return `${where} moved from ${fromLabel} to ${toLabel}. ${r.why}`;
  return `${where} moved from ${fromLabel} to ${toLabel}: The Curator now offers only the current Anthropic ` +
    `generation and the one before it, so ${fromLabel} was retired and you were moved to the same family's newest model.`;
}

/**
 * Rewrite every stored build pick that names a retired model to its successor,
 * ONCE, and record a one-time note per change. Idempotent: after it runs no
 * stored pick names a retired id, so a second call changes nothing. Never
 * throws — it runs at server start. Returns the notes it recorded.
 */
export function migrateRetiredModelSelections(now = new Date()) {
  const notes = [];
  try {
    for (const provider of KNOWN_PROVIDERS) {
      const from = getSelectedModel(provider);
      const to = retiredModelSuccessor(provider, from);
      if (!to) continue;
      setSelectedModel(provider, to);
      notes.push({ lane: 'build', provider, from, to, at: now.toISOString(), text: retirementNoteText(from, to, 'build') });
    }
    // v4.24.0: the app chooses the pages' model alone. An old pick is taken away once, and said.
    for (const provider of KNOWN_PROVIDERS) {
      const from = getPlanningModelPick(provider);
      if (!from) continue;
      setPlanningModelPick(provider, null);
      const by = planningModelFor(provider);
      if (by && by.model === from) continue;
      notes.push({ lane: 'planning', provider, from, to: by ? by.model : 'ask-model', at: now.toISOString(), text:
        `The Curator now chooses by itself which ${providerDisplayName(provider)} model picks the pages Ask reads: ` +
        `${by ? labelOfOffer(provider, by.model) : 'your Ask model'}. Its cost is inside the price on the Ask button.` });
    }
    // A user on the DEFAULT (no stored pick) whose default moved: one note, once.
    let acks = {};
    try { acks = getDefaultChangeAcks() || {}; } catch { acks = {}; }
    const keys = getApiKeys();
    const saved = { gemini: keys.geminiApiKey, anthropic: keys.anthropicApiKey, openrouter: keys.openrouterApiKey };
    for (const provider of KNOWN_PROVIDERS) {
      const change = Object.hasOwn(DEFAULT_CHANGES, provider) ? DEFAULT_CHANGES[provider] : null;
      if (!change || DEFAULTS[provider] !== change.to || acks[provider] === change.to) continue;
      if (!saved[provider]) continue;           // no key, nothing ran, nothing to announce
      if (getSelectedModel(provider)) continue;  // a stored pick is handled above, or stays
      notes.push({ lane: 'build', provider, from: change.from, to: change.to, at: now.toISOString(), text: change.text });
      setDefaultChangeAck(provider, change.to);
    }
    if (notes.length) addModelMigrationNotes(notes);
  } catch (err) {
    console.error(`[llm] retired-model migration failed (ignored): ${err && err.message}`);
  }
  return notes;
}

/**
 * The three suitability verdicts an offerable model can carry.
 *
 * These describe FITNESS FOR A FEATURE and nothing else. Cost lives in the price
 * fields, and hidden reasoning spend lives in `thinks` — deliberately kept as
 * separate axes, because folding "this is expensive" or "this thinks" into
 * `caution` would put five of seven Gemini models in the same bucket and the
 * label would stop meaning anything.
 *
 *   'general'   — measured clean for every feature, ingest included.
 *   'chat-only' — measured UNFIT for ingest specifically. Ingest is JSON mode;
 *                 chat is text mode and is unaffected by a JSON defect, so the
 *                 model stays genuinely useful for chat rather than being hidden.
 *   'caution'   — usable everywhere, but carries a measured downside (a scheduled
 *                 price rise, thinner outlines than a cheaper model, a
 *                 same-priced sibling that beat it) the user must see BEFORE
 *                 choosing it.
 */
const OFFERABLE_SUITABILITY = Object.freeze(['general', 'chat-only', 'caution']);

/**
 * ── MEASURED MEDIAN LATENCY, INCLUDING FOR MODELS WE DID NOT ADMIT ──────────
 *
 * Median wall-clock for ONE ingest outline call, in milliseconds, keyed by model
 * id. `defineOfferableModel` reads it for any entry that does not carry its own
 * `medianLatencyMs`, so it reaches the RUNTIME OpenRouter catalogue as well as
 * the hand-typed table.
 *
 * THAT REACH IS THE POINT, AND IT CAME FROM A LIVE REPORT. The maintainer picked
 * `deepseek/deepseek-v4-flash-0731` in the chat composer and got a bare spinner
 * for minutes; he reported the app as broken. It was not — the conversation
 * record shows the model answered and was billed and attributed correctly. It is
 * simply the slowest thing we have ever measured, and we had measured it: this
 * very file's refusal notes record it. The number existed and never reached the
 * one screen where it would have changed his mind. A model can be REFUSED for
 * the build lane and still be freely pickable for CHAT, so its measurement has
 * to survive the refusal — which is why this map is keyed by id and is separate
 * from the offer table.
 *
 * ONLY RUNS THAT PRODUCED A USABLE RESULT COUNT. `z-ai/glm-4.7` returned in a
 * median of 34s and `minimax/minimax-m3` in 6s — and both produced JSON that
 * nothing could repair in 9 of 9 runs. Publishing those as speed figures would
 * advertise a fast FAILURE as a fast model, so a model with no usable run gets
 * NO ENTRY HERE rather than a number. Absent means unmeasured, and every surface
 * omits the clause rather than rendering a zero.
 *
 * Figures are transcribed from the probe records of the 2026-08-27/28 sessions
 * (and, where an entry's own `note` states a median, from the note, so the field
 * and the paragraph beneath it on screen cannot disagree).
 */
const MEASURED_LATENCY_MS = Object.freeze({
  // ── Offered for the build lane ──
  'upstage/solar-pro4': 48000,          // 18 usable runs, 24-88s
  'z-ai/glm-5.3-flash': 188000,         // 8 usable of 9; the entry's own note states median 188s
  // ── MEASURED AND REFUSED for the build lane; still pickable for chat ──
  // Every one of these was probed with the identical prompt and turned down for
  // a reason recorded beside OFFERABLE_MODELS.openrouter. None of those reasons
  // makes the timing untrue, and the timing is what a user feels.
  'deepseek/deepseek-v4-flash-0731': 382000, // the single usable run of 2; the other never returned inside the adapter's 600s ceiling
  'qwen/qwen3-235b-a22b-2507': 40000,   // 9 usable runs, 31-50s
  'moonshotai/kimi-k2.6': 22000,        // 9 usable runs, 18-38s
  'qwen/qwen3-30b-a3b-instruct-2507': 16000, // 8 usable of 9, 13-22s
});

/**
 * Build one frozen OFFERABLE_MODELS entry, or REFUSE to build it.
 *
 * This is the structural half of "a model may not be offerable unless it is
 * fully specified". Every required field is checked here and a missing one
 * throws AT MODULE LOAD — so an under-specified model does not merely fail a
 * test, it fails to exist, and the app refuses to boot rather than shipping a
 * picker entry with a blank price or an unknown output ceiling. The table is
 * static, so this is unreachable in production by construction; it is a
 * developer-time tripwire that cannot be forgotten the way a convention can.
 *
 * PRICE AND CEILING ARE DERIVED, NEVER RE-TYPED. `input`/`output` come from
 * MODEL_PRICES_USD_PER_MTOK and `maxOutput` from the provider's cap map. Copying
 * either number into the entry would create two hand-maintained copies of the
 * same fact — this repo's named cause of the v3.2.0 CRITICAL — and the copies
 * would drift silently, in a picker, on the numbers a user makes a spending
 * decision from.
 *
 * `input`/`output` are GETTERS, not snapshots, so a promotional price that
 * expires while the process is running resolves correctly on the next read
 * rather than serving a stale number until the next restart. JSON.stringify
 * invokes them, so the route serialises plain numbers to the wire exactly as if
 * they were data properties.
 */
function defineOfferableModel(provider, spec, opts = {}) {
  const id = spec && typeof spec.id === 'string' ? spec.id : '(no id)';
  const where = `OFFERABLE_MODELS.${provider} entry "${id}"`;
  const need = (cond, what) => {
    if (!cond) throw new Error(`[llm] ${where} is not offerable: ${what}`);
  };

  need(spec && typeof spec === 'object', 'spec must be an object');
  need(typeof spec.id === 'string' && spec.id.length > 0, 'missing `id`');
  need(typeof spec.label === 'string' && spec.label.length > 0, 'missing `label`');
  need(typeof spec.thinks === 'boolean',
    'missing measured `thinks` — it is PER-MODEL and cannot be inferred from a family or a release date (claude-opus-5 is newer than claude-sonnet-5 and thinks 0/3 where sonnet-5 thinks 7/7)');
  need(typeof spec.tokenizerFactor === 'number' && Number.isFinite(spec.tokenizerFactor) && spec.tokenizerFactor >= 1,
    'missing/invalid `tokenizerFactor` (>= 1; 1.0 means no measured premium over its provider baseline)');
  need(OFFERABLE_SUITABILITY.includes(spec.suitability),
    `\`suitability\` must be one of ${OFFERABLE_SUITABILITY.join(' | ')}`);
  need(typeof spec.note === 'string' && spec.note.trim().length > 0,
    'missing `note` — the measured reason shown to the user. A model nobody has measured must not be offered at all');

  // ── MEASUREMENTS PROMOTED OUT OF PROSE ────────────────────────────────────
  // Outline coverage and latency were measured for these models and then
  // recorded ONLY inside `note`, as English. Both surfaces need them to build a
  // one-line summary, and the alternative — regexing a number back out of a
  // paragraph — is parsing prose as an API: it fails silently the day someone
  // rewords a sentence, and it fails by producing a NUMBER rather than an error.
  // So they are fields.
  //
  // EVERY ONE IS OPTIONAL AND ABSENT MEANS UNMEASURED. Never 0, never a
  // midpoint invented from a range, never a value carried across from a sibling
  // id (the v3.16.0 minimax-m3 finding: the free and paid routes of one base
  // model measured 8/9 and 0/9). A summary clause whose field is absent is
  // OMITTED — it does not render "0 pages", which would state a measurement
  // nobody took. Gemini and Anthropic carry no latency figure at all for exactly
  // this reason: those sessions did not record one.
  //
  // TRANSCRIBED FROM EACH ENTRY'S OWN `note`, never from a fresher session, so
  // the derived line and the paragraph it summarises cannot disagree on screen.
  const pageField = (v, name) => {
    if (v === undefined || v === null) return null;
    need(Number.isInteger(v) && v > 0,
      `\`${name}\` must be a positive integer or absent — absent means UNMEASURED, and 0 would assert a measurement of zero pages`);
    return v;
  };
  const outlinePagesLow = pageField(spec.outlinePagesLow, 'outlinePagesLow');
  const outlinePagesHigh = pageField(spec.outlinePagesHigh, 'outlinePagesHigh');
  const outlinePagesMedian = pageField(spec.outlinePagesMedian, 'outlinePagesMedian');
  need((outlinePagesLow === null) === (outlinePagesHigh === null),
    'outline coverage must carry BOTH `outlinePagesLow` and `outlinePagesHigh` or neither — half a range cannot be rendered honestly');
  need(outlinePagesLow === null || outlinePagesLow <= outlinePagesHigh,
    '`outlinePagesLow` exceeds `outlinePagesHigh`');
  need(spec.medianLatencyMs === undefined || spec.medianLatencyMs === null ||
    (Number.isFinite(spec.medianLatencyMs) && spec.medianLatencyMs > 0),
    '`medianLatencyMs` must be a positive number or absent — absent means UNMEASURED, and 0 would claim an instant response');

  // ── TWO PROVIDER-PUBLISHED FACTS: OPTIONAL, ADDITIVE, ABSENT MEANS ABSENT ─
  // Carried so a picker can offer a "Newest" and a "Largest context" sort.
  //
  // OPTIONAL IS STRUCTURAL, NOT LAZINESS. `OFFERABLE_MODELS`'s shape is a
  // declared public contract (see the table's docblock) and this factory THROWS
  // AT MODULE LOAD on a malformed entry — so requiring either field would make
  // all fourteen hand-typed Gemini and Anthropic entries, and all five
  // hand-measured OpenRouter ones, fail to build. The module would refuse to
  // load and the app would not boot. A hand-measured table records what we
  // measured; it is not a release calendar and never was.
  //
  // NEITHER MAY EVER BE DERIVED, AND `maxOutput` IS NOT A CONTEXT WINDOW. It is
  // the OUTPUT ceiling — a different fact. Across the 374 live models publishing
  // both, `max_completion_tokens < context_length` in 374 of 374 cases, so
  // substituting one for the other would rank every model by the wrong number
  // while looking entirely plausible on screen.
  //
  // `createdUnixSec` IS RANGE-CHECKED AS SECONDS BECAUSE THE UNIT IS THE BUG.
  // A milliseconds value (1.7e12) is roughly the year 55000 and would sit at the
  // top of "Newest" forever; a 0 is 1970-01-01 and would sit at the bottom.
  // Neither is missing data — both are FABRICATED DATES that render as real
  // ones, which is the failure mode a nullable numeric field invites. So they
  // fail to build rather than reaching a screen. The window is deliberately wide:
  // this is a units tripwire, not an opinion about when models are released.
  const CREATED_MIN_UNIX_SEC = 946684800;   // 2000-01-01T00:00:00Z
  const CREATED_MAX_UNIX_SEC = 4102444800;  // 2100-01-01T00:00:00Z
  need(spec.createdUnixSec === undefined || spec.createdUnixSec === null
    || (Number.isFinite(spec.createdUnixSec)
      && spec.createdUnixSec >= CREATED_MIN_UNIX_SEC
      && spec.createdUnixSec <= CREATED_MAX_UNIX_SEC),
    '`createdUnixSec` must be a plausible epoch-SECONDS value or absent — absent means the provider publishes no release date. 0 is 1970 and a milliseconds value is the year 55000; both are fabricated dates that would rank as though real');
  need(spec.contextLength === undefined || spec.contextLength === null
    || (Number.isInteger(spec.contextLength) && spec.contextLength > 0),
    '`contextLength` must be a positive integer of INPUT tokens or absent — absent means unpublished, and 0 is what OpenRouter publishes for "unknown", which is not a size. It is never `maxOutput`, which is the OUTPUT ceiling');

  // ── A FLAG THE USER CANNOT SEE THE REASON FOR IS NOT A WARNING ────────────
  // `suitability: 'caution'` and `dominated` put a badge on a row, and the badge
  // word ('caution', 'out-performed') says a verdict without saying why. Until
  // now the WHY lived only in the multi-paragraph `note`, which both surfaces
  // are about to fold behind a disclosure — and a warning you have to open
  // something to discover is not a warning.
  //
  // So a flagged model must carry a SHORT reason that renders unfolded.
  // Required HERE, at module load, rather than asserted in a suite: flagging a
  // model without saying why becomes impossible rather than merely discouraged,
  // which is the same standard `note` itself is held to.
  //
  // IT IS THE HEADLINE OF `note`, NOT A SECOND DESCRIPTION OF THE MODEL. That
  // distinction is what keeps this from being the two-hand-maintained-copies
  // shape this repo keeps hitting, and the length cap is what enforces it
  // structurally — a field that cannot exceed one line cannot grow into a rival
  // account of the model. It is deliberately NOT derived from the other fields:
  // `moonshotai/kimi-k2-0905` is flagged for a runaway generation that happens
  // about once in nine documents and `minimax/minimax-m3:free` for a shared
  // upstream pool, and NEITHER is visible in any number here. A derived reason
  // would have rendered a confident, complete-looking line for both while
  // omitting the actual warning.
  //
  // DYNAMIC ENTRIES ARE EXEMPT. A fetched catalogue entry is `chat-only` by
  // construction and nobody measured it, so there is no reason to state; the
  // 'chat only — not for ingest' badge is its own reason. Requiring one would
  // force the catalogue builder to invent a caveat, which is the failure this
  // whole factory exists to prevent.
  const CAUTION_REASON_MAX = 120;
  const flagged = spec.suitability === 'caution' || Object.hasOwn(DOMINATED_MODELS, spec.id);
  if (spec.cautionReason !== undefined && spec.cautionReason !== null) {
    need(typeof spec.cautionReason === 'string' && spec.cautionReason.trim().length > 0,
      '`cautionReason` must be a non-empty string when present');
    need(spec.cautionReason.length <= CAUTION_REASON_MAX,
      `\`cautionReason\` is ${spec.cautionReason.length} chars, over the ${CAUTION_REASON_MAX}-char cap. It is the one-line HEADLINE of \`note\`, shown unfolded beside the price; if it needs more room it belongs in \`note\``);
    need(!/[\r\n]/.test(spec.cautionReason),
      '`cautionReason` must be a single line — it renders inline beside the price');
  }
  need(!flagged || opts.dynamic || (typeof spec.cautionReason === 'string' && spec.cautionReason.trim().length > 0),
    'is FLAGGED (`suitability: "caution"` or listed in DOMINATED_MODELS) but carries no `cautionReason`. The badge states a verdict; without this the reason for it is only inside `note`, which both pickers fold behind a disclosure — and a warning the user must open something to discover is not a warning');

  // A MOVING ALIAS IS NEVER OFFERABLE. Applies to every provider and every
  // admission path, because it is decidable from the id alone. See
  // looksLikeMovingAlias for why an id that resolves elsewhere cannot be priced
  // or measured, and for the check that no shipped id matches.
  need(!looksLikeMovingAlias(spec.id),
    'is a MOVING ALIAS (`*-latest`) — the id resolves to a different model that can change under the user, so neither the price we quote nor any measurement we record stays true for it');

  // ── THE OVERLAY IS THE CHAT LANE, STRUCTURALLY ────────────────────────────
  // `opts.dynamic` marks an entry admitted at RUNTIME from a provider's public
  // catalogue rather than hand-typed into the static table.
  //
  // THE BUG THIS CLOSES. The overlay's docblock claimed it "can only ever ADD
  // chat-lane offers" and NOTHING enforced it: `setOpenRouterCatalogue` passed
  // its spec straight through here with no constraint on `suitability`, so a
  // fabricated `{suitability:'general', jsonRaw:true, price, maxOutput}` was
  // admitted with `isBuildLaneModel` TRUE — verified by execution. The release's
  // central claim, "BUILD: hand-measured only", was resting on the discipline of
  // whoever wrote the catalogue-builder next.
  //
  // REFUSE rather than silently coerce to 'chat-only', and the reason is which
  // failure a caller can SEE. A refusal is counted in the returned `refused`
  // tally and named on stderr, so a builder that mis-declares 300 entries finds
  // out immediately. Coercion would admit all 300 quietly demoted, leaving the
  // builder believing the build lane had been populated over the network —
  // precisely the false belief this guard exists to destroy. Refusal is already
  // per-entry, so this drops one record, never the catalogue.
  //
  // This SUBSUMES the tiered-price refusal below for every dynamic entry (a
  // tiered model can only ever be chat-only anyway). That one's remaining job is
  // the hand-typed static table, where TIERED_PRICE_MODELS is the producer —
  // the same kind of hand-curated list as DOMINATED_MODELS.
  need(!opts.dynamic || spec.suitability === 'chat-only',
    'was admitted at RUNTIME from a provider catalogue and declared a BUILD-lane suitability. Only a HAND-MEASURED entry in the static table may serve adding sources, Wiki health or Save to wiki; a fetched entry may only be `suitability: "chat-only"`');

  // ── LANE-SCOPED REQUIREMENTS ──────────────────────────────────────────────
  // `jsonRaw` records whether a raw JSON.parse of the INGEST OUTLINE succeeds
  // without the jsonrepair fallback. It is a measurement of JSON-mode ingest
  // behaviour and it is MEANINGLESS FOR CHAT, which is text mode. Requiring it
  // of a chat-only entry would force whoever admits one to invent a boolean
  // about a thing they never measured — the precise failure this factory exists
  // to prevent — so a 'chat-only' entry may omit it and carries `null`,
  // meaning "not measured", never `false`, which would read as "measured bad".
  //
  // Everything a BUILD-lane entry ('general' | 'caution') had to carry before
  // OpenRouter existed, it still has to carry. That half is unchanged.
  const buildLane = spec.suitability !== 'chat-only';
  if (buildLane) {
    need(typeof spec.jsonRaw === 'boolean',
      'missing measured `jsonRaw` — whether a raw JSON.parse of the outline succeeds without the jsonrepair fallback. Required for any model offered for adding sources, Health or Save to wiki');
  } else {
    need(spec.jsonRaw === undefined || spec.jsonRaw === null || typeof spec.jsonRaw === 'boolean',
      '`jsonRaw` must be a boolean or omitted');
  }

  // ── TIERED PRICE: ADMITTED TO BUILD ONLY THROUGH THE TIER-AWARE PATH ─────
  // Until 2026-10-08 this REFUSED every tiered model outside chat, because
  // every cost surface assumed one flat {input, output}. The money path is now
  // tier-aware (`priceUsageUsd`, `estimateCallRates` — see TIERED_PRICES), so
  // the refusal became a GUARANTEE, still structural and still at module load:
  //
  //   1. a build-lane tiered model must be HAND-TYPED (never fetched) and carry
  //      a FULL schedule in TIERED_PRICES — threshold and upper-tier rates, the
  //      upper at least the lower. OpenRouter's `tiered: true` says THAT a rate
  //      changes but not where, so such a model can never be priced per call
  //      and stays chat-only;
  //   2. a declared `priceTierThresholdTokens` must equal that schedule's;
  //   3. the tier-aware function must actually APPLY the schedule: one
  //      synthetic call just under the threshold and one just over are priced
  //      through `priceUsageUsd` here, and must come out at exactly the lower
  //      and the upper tier. A future edit that flattens the formula, or a
  //      tiered model whose price the function does not see, fails to load
  //      rather than quoting a fifth of the bill on a large ingest.
  const tiered = hasTieredPricing(spec.id, spec);
  if (tiered) {
    const schedule = priceTierFor(spec.id);
    const base = Object.hasOwn(MODEL_PRICES_USD_PER_MTOK, spec.id) ? MODEL_PRICES_USD_PER_MTOK[spec.id] : null;
    const fullSchedule = !!schedule && !!base && !opts.dynamic
      && Number.isInteger(schedule.thresholdTokens) && schedule.thresholdTokens > 0
      && schedule.above && Number.isFinite(schedule.above.input) && Number.isFinite(schedule.above.output)
      && schedule.above.input >= base.input && schedule.above.output >= base.output;
    need(!buildLane || fullSchedule,
      'has tiered (long-context) pricing but no FULL tier schedule in TIERED_PRICES (threshold + upper-tier rates, hand-typed). Without one the tier-aware money path cannot price it per call, so a flat price would UNDER-STATE the bill on exactly the large runs the build lane produces. Such a model may only be admitted as `suitability: "chat-only"`');
    need(!Number.isFinite(spec.priceTierThresholdTokens) || !schedule
      || spec.priceTierThresholdTokens === schedule.thresholdTokens,
      '`priceTierThresholdTokens` disagrees with its TIERED_PRICES schedule — derive it from the table, never re-type it');
    if (fullSchedule) {
      const under = priceUsageUsd(spec.id, { calls: 1, inputTokens: schedule.thresholdTokens, outputTokens: 1e6 });
      const over = priceUsageUsd(spec.id, { calls: 1, inputTokens: schedule.thresholdTokens + 1, outputTokens: 1e6 });
      const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
      const wantUnder = (schedule.thresholdTokens / 1e6) * base.input + base.output;
      const wantOver = ((schedule.thresholdTokens + 1) / 1e6) * schedule.above.input + schedule.above.output;
      need(typeof under === 'number' && near(under, wantUnder) && typeof over === 'number' && near(over, wantOver),
        `is tiered, and the tier-aware money path (priceUsageUsd) does not apply its schedule: a call at the threshold priced ${under} (want ${wantUnder}), one token over priced ${over} (want ${wantOver})`);
    }
  }

  need(hasKnownPricePosture(spec.id, spec),
    'no known price posture — a model may not be offerable unless it is either priced or explicitly free (see FREE_MODELS; a free model must NEVER be recorded as {input: 0, output: 0})');

  // A dynamically-admitted entry (the OpenRouter catalogue) brings its own price
  // and ceiling; a statically-admitted one DERIVES both, never re-types them,
  // because two hand-maintained copies of one fact is this repo's named cause of
  // the v3.2.0 CRITICAL — and here the copies would be money in a picker.
  // ── "THIS MODEL BILLS NOTHING" HAS EXACTLY ONE AUTHORITY ──────────────────
  // Register FIRST, then read the flag back out of `isFreeModel`, so `entry.free`
  // is a COPY of that answer rather than a second derivation of it. Written as
  // `spec.free === true || isFreeModel(spec.id)`, the two could — and did —
  // disagree: the runtime catalogue mints `free: true` for every `:free` id, none
  // of which are in the hand-typed FREE_MODELS, so `entry.free` said free while
  // `chargeForItem`'s `isFreeModel` said not-free and billed an invented $0.14.
  //
  // The `need()` below is what covers the STATIC path, where there is nothing to
  // register: a hand-typed spec claiming `free: true` for an id missing from
  // FREE_MODELS refuses to build at module load, in the house style — the same
  // answer `defineOfferableModel` already gives to a model with no price posture,
  // and strictly better than a test, because it cannot be skipped.
  // Registers only what the spec DECLARES, and only when `registerFreeModel`'s
  // `:free` test structurally confirms the declaration — so a spec claiming
  // `free: true` on a paid id registers nothing and is refused below, rather
  // than being billed at $0.00 against a real invoice.
  if (spec.free === true) registerFreeModel(spec.id, { dynamic: !!opts.dynamic });
  const free = isFreeModel(spec.id);
  need(spec.free !== true || free,
    'declares `free: true` but its id does not carry the `:free` suffix and is not in FREE_MODELS, so nothing here can confirm the claim. Admitting it would let `entry.free` (what every price surface reads) disagree with `isFreeModel()` (what the spend arithmetic reads) — which charges an invented figure for a model shown as free, or a hard $0.00 against a real bill');
  if (spec.price && !free) registerDynamicPrice(spec.id, spec.price);
  // `Object.hasOwn`, NOT a bare index. `MODEL_PRICES_USD_PER_MTOK['__proto__']`
  // returns the prototype OBJECT — truthy — so a bare `A[id] || B.get(id)`
  // short-circuited on it and resolved `standard.input` to `undefined`, which
  // `JSON.stringify` then dropped from the wire entirely: an entry served to the
  // picker with NO price field at all while `getModelPrice()` answered normally
  // from the Map. Measured on `__proto__`, `constructor` and `toString`, all
  // three of which were admitted. This is the v3.0.9 normalizeResponseStyle bug
  // shape; `resolveModelPrice` and `hasKnownPricePosture` already guard it and
  // this site did not. The id is caller-controlled on the dynamic path in
  // exactly the way `findOfferableModel`'s scan is not.
  const staticPrice = Object.hasOwn(MODEL_PRICES_USD_PER_MTOK, spec.id)
    ? MODEL_PRICES_USD_PER_MTOK[spec.id] : null;
  const standard = free ? null : (staticPrice || _dynamicPrices.get(spec.id) || null);
  need(free || standard, 'priced model resolved to no price — refusing to build an entry with a blank price');

  let maxOutput;
  if (Number.isFinite(spec.maxOutput) && spec.maxOutput > 0) {
    maxOutput = spec.maxOutput;
  } else {
    const caps = capsFor(provider);
    need(caps !== null, 'unknown provider — there is no output-cap map to read a ceiling from');
    need(Object.hasOwn(caps, spec.id),
      'no entry in the provider output-cap map — a model may not be offerable unless its output ceiling is known');
    maxOutput = caps[spec.id];
  }

  const promo = Object.hasOwn(PROMOTIONAL_PRICES, spec.id) ? PROMOTIONAL_PRICES[spec.id] : null;

  const entry = {
    id: spec.id,
    provider,
    label: spec.label,
    /** Hard output ceiling for this model, in tokens. */
    maxOutput,
    /** Measured: does it spend hidden reasoning tokens (billed as OUTPUT, drawn from the same budget as the answer)? */
    thinks: spec.thinks,
    /**
     * Measured: does a raw JSON.parse of the ingest outline succeed, or is the
     * jsonrepair fallback load-bearing? `null` means NOT MEASURED — only legal
     * on a 'chat-only' entry, where the question does not arise. Never coerce a
     * null here to `false`: "we never measured it" and "it measured badly" are
     * different facts and only one of them is a reason to warn a user.
     */
    jsonRaw: typeof spec.jsonRaw === 'boolean' ? spec.jsonRaw : null,
    /**
     * Can a request turn this model's thinking OFF (the planner's "limited
     * thinking", thinkingParamsFor)? `false` = the provider's API lists it as
     * unsupported (Anthropic `thinking: {type:'disabled'}` on Sonnet 5.5 and
     * Opus 5.5: docs/model-lifecycle.md) — never sent; `true` / null = sent
     * where the provider has a parameter (final audit A2, 2026-12-08).
     */
    thinkingOff: typeof spec.thinkingOff === 'boolean' ? spec.thinkingOff : null,
    /**
     * Measured INPUT-side token multiplier against this provider's older
     * tokenizer, on real Curator prose. 1.0 = no premium. It is deliberately NOT
     * applied to `output` anywhere: the 1.329x figure was measured on prompt
     * text, and silently extending an input measurement to output would be
     * over-claiming. It is also PROVIDER-RELATIVE — it compares models within one
     * provider and says nothing about Gemini-vs-Anthropic token counts.
     */
    tokenizerFactor: spec.tokenizerFactor,
    /** 'general' | 'chat-only' | 'caution' — see OFFERABLE_SUITABILITY. */
    suitability: spec.suitability,
    /** The measured reason behind `suitability`, written to be shown verbatim to a user. */
    note: spec.note,
    /**
     * Price after any promotion ends. Equal to input/output when there is no
     * promotion, and `null` for an explicitly-free model — never 0, which is a
     * truthy figure a budget guard would happily "enforce" (see FREE_MODELS).
     */
    standardInput: standard ? standard.input : null,
    standardOutput: standard ? standard.output : null,
    /** True when this model bills nothing. getModelPrice() returns null for it. */
    free,
    /**
     * Prompt-token threshold above which the published rate changes, or null.
     * Present so a UI can say so; a model carrying one can only ever be
     * 'chat-only' (see TIERED_PRICE_MODELS).
     */
    priceTierThresholdTokens: priceTierFor(spec.id)
      ? priceTierFor(spec.id).thresholdTokens
      : (Number.isFinite(spec.priceTierThresholdTokens) ? spec.priceTierThresholdTokens : null),
    /**
     * The UPPER-tier {input, output} of a tiered model (USD per 1M), billed on
     * every token of a call whose prompt is over `priceTierThresholdTokens`, or
     * null for a flat model. Read from TIERED_PRICES, never re-typed. The
     * composer's mirrored cost formula reads it (views/chat.js).
     */
    priceAbove: priceTierFor(spec.id)
      ? { input: priceTierFor(spec.id).above.input, output: priceTierFor(spec.id).above.output }
      : null,
    /**
     * Cache-read multiplier on the base input rate when it differs from the
     * provider's usual one (0.05x on claude-sonnet-5-5 / claude-opus-5-5), else
     * null. Mirrors CACHE_READ_MULTIPLIER_BY_MODEL for the composer's copy.
     */
    cacheReadMultiplier: Object.hasOwn(CACHE_READ_MULTIPLIER_BY_MODEL, spec.id)
      ? CACHE_READ_MULTIPLIER_BY_MODEL[spec.id] : null,
    /** Last day of the current promotional price (ISO date), or null. */
    promotionUntilIso: promo ? promo.untilIso : null,
    /** First day the standard price applies (ISO date), or null. */
    standardPriceFromIso: promo ? promo.standardFromIso : null,
    /** True when a same-priced sibling measured better — see DOMINATED_MODELS. */
    dominated: Object.hasOwn(DOMINATED_MODELS, spec.id),
    /**
     * ── MEASURED OUTLINE COVERAGE: how detailed a wiki this plans ───────────
     * Pages this model planned from ONE source against the real ingest outline
     * prompt. `Low`/`High` are the observed range and travel together; `Median`
     * is present only where a median was actually computed (the OpenRouter
     * sessions recorded per-run page counts; the Gemini and Anthropic sessions
     * recorded a range only).
     *
     * `null` means UNMEASURED and MUST render as an omitted clause, never as 0
     * and never as an invented midpoint of the range.
     */
    outlinePagesLow,
    outlinePagesHigh,
    outlinePagesMedian,
    /**
     * Median wall-clock for one outline call, in milliseconds, or `null` when
     * that session did not record timings. It is a Curator-shaped fact rather
     * than a provider benchmark: ingest makes one such call to plan a document
     * and one per content batch after it, so this multiplies.
     */
    medianLatencyMs: (Number.isFinite(spec.medianLatencyMs) && spec.medianLatencyMs > 0)
      ? spec.medianLatencyMs
      // `Object.hasOwn`, never a bare index: `MEASURED_LATENCY_MS['__proto__']`
      // returns the prototype OBJECT, which is truthy, and the id is
      // caller-controlled on the dynamic path. Same guard, same reason, as the
      // price lookup below.
      : (Object.hasOwn(MEASURED_LATENCY_MS, spec.id) ? MEASURED_LATENCY_MS[spec.id] : null),
    /**
     * Provider-published release date, epoch SECONDS, or `null` when none is
     * published — which is every hand-typed entry in this table.
     *
     * `null` means UNKNOWN and must never be rendered or ranked as 1970. A
     * surface that sorts on this GROUPS the unknowns and states how many, rather
     * than handing them a date nobody published. See `orderModels` in
     * views/settings.js, which is the only consumer today.
     */
    createdUnixSec: Number.isFinite(spec.createdUnixSec) ? spec.createdUnixSec : null,
    /**
     * Published context window, in INPUT tokens, or `null` when unpublished.
     *
     * Read from the CONSERVATIVE `top_provider.context_length`, never the
     * optimistic headline `context_length` — see openRouterRecordToSpec for the
     * 39-of-387 disagreement that makes the choice matter.
     *
     * A DIFFERENT FACT FROM `maxOutput`, which is the OUTPUT ceiling. The two
     * must never substitute for one another: across the 374 live models
     * publishing both, output < context in 374 of 374 cases.
     */
    contextLength: Number.isInteger(spec.contextLength) ? spec.contextLength : null,
    /**
     * One-line headline of `note`, required for any flagged model, shown
     * UNFOLDED beside the price on both pickers. See the requirement in
     * defineOfferableModel for why this is a field and not a derivation.
     */
    cautionReason: (typeof spec.cautionReason === 'string' && spec.cautionReason.trim())
      ? spec.cautionReason.trim() : null,
    /**
     * v3.72.1 — the ISO day the hand-typed price was last checked against its
     * source (the provider's pricing page, or for OpenRouter the bill), or
     * null. Null for every fetched entry: its price is as old as the catalogue
     * sync, which the surfaces already date.
     */
    priceAsOf: (!opts.dynamic && Object.hasOwn(PRICE_VERIFIED_ON, spec.id)) ? PRICE_VERIFIED_ON[spec.id] : null,
    /**
     * v3.72.1 — the ISO day of the session behind `note` and the measured
     * fields, or null for an entry nobody measured.
     */
    measuredOn: (!opts.dynamic && Object.hasOwn(MEASURED_ON, spec.id)) ? MEASURED_ON[spec.id] : null,
  };

  // Resolved at READ time, so a promotion expiring mid-process cannot serve a
  // stale price. Enumerable + JSON-visible; see the docblock above.
  // `?? null` rather than a bare dereference: a free model resolves to no price
  // at all, and reading `.input` off null would throw at JSON.stringify time —
  // i.e. inside the route that serialises this table, taking the whole
  // /api/config/api-keys response down.
  Object.defineProperty(entry, 'input', {
    enumerable: true, configurable: false,
    get: () => resolveModelPrice(spec.id)?.input ?? null,
  });
  Object.defineProperty(entry, 'output', {
    enumerable: true, configurable: false,
    get: () => resolveModelPrice(spec.id)?.output ?? null,
  });
  // v3.72.1 (truth audit F3) — what OpenRouter's own list says this
  // hand-priced id costs, as of the last sync, or null (never synced, not an
  // OpenRouter id, or a fetched entry whose price IS the listing). Getters
  // for the same reason `input`/`output` are: a sync mid-process must show on
  // the next read without rebuilding the frozen table.
  Object.defineProperty(entry, 'livePrice', {
    enumerable: true, configurable: false,
    get: () => {
      if (opts.dynamic || !staticPrice) return null;
      const live = _liveStaticPrices.get(spec.id);
      return live ? { input: live.input, output: live.output, listedAt: live.listedAt } : null;
    },
  });
  // true | false | null — null means NOT COMPARED, never "matches".
  Object.defineProperty(entry, 'livePriceDiffers', {
    enumerable: true, configurable: false,
    get: () => {
      if (opts.dynamic || !staticPrice) return null;
      const live = _liveStaticPrices.get(spec.id);
      if (!live) return null;
      return live.input !== staticPrice.input || live.output !== staticPrice.output;
    },
  });

  return Object.freeze(entry);
}

/**
 * ── OFFERABLE_MODELS: the models a user may pick with their own key ─────────
 *
 * Until this table existed The Curator could run exactly two models, one per
 * provider, both the cheapest tier. That kept ingestion of large libraries
 * affordable and it stays the DEFAULT — but it also meant a user who wanted more
 * capability out of a big wiki, and was willing to pay for it on their own key,
 * had no way to ask. This table is that ask: every model here was probed live on
 * 2026-08-26 (claude-haiku-5-5: 2026-10-08, through the real ingestFile and the
 * real chat path — see its entry) with this repo's REAL buildOutlinePrompt on real prose, and every
 * entry carries what that probe measured so the cost and the trade-off are both
 * visible at the moment of choosing.
 *
 * SHAPE IS A PUBLIC CONTRACT. `src/routes/config.js` serialises these entries
 * VERBATIM onto `GET /api/config/api-keys` → `offerable`, so every field here is
 * user-facing wire format. Add fields freely (additive); never rename or remove
 * one without checking that route and its consumers.
 *
 * ORDER IS CHEAPEST-FIRST within each provider and is asserted, because a picker
 * that leads with the priciest model is a cost trap. Ordering is on the STANDARD
 * price so the array cannot silently re-order itself when a promotion expires;
 * the suite additionally checks the order holds at the promotional price too.
 * Ties are broken by suitability (general before caution before chat-only) and
 * then newest-first — the same forward-in-time tie-break FALLBACK_CHAINS uses.
 *
 * WHAT IS DELIBERATELY ABSENT:
 *   • Gemini Pro — the maintainer's call, and the measured picture agrees: it is
 *     a different price class again and nothing in this list is coverage-starved.
 *   • claude-opus-4-7 / claude-opus-4-6 — real, documented, never probed. See
 *     AWAITING_MEASUREMENT.
 *   • Every RETIRED id (test-chat-model.js §9) — those 404.
 *
 * ── `contextLength` PROVENANCE — EVERY VALUE READ FROM A PROVIDER ───────────
 *
 * Each entry's `contextLength` is the provider's OWN published input-window
 * figure, fetched from that provider's list endpoint on 2026-09-02, never
 * inferred from a family name, a sibling id or `maxOutput` (which is the OUTPUT
 * ceiling — a different fact; `defineOfferableModel` says why at length).
 *
 *   Gemini      GET https://generativelanguage.googleapis.com/v1beta/models
 *               field `inputTokenLimit`. All seven read 1,048,576.
 *   Anthropic   GET https://api.anthropic.com/v1/models
 *               field `max_input_tokens`. 200,000 for claude-haiku-4-5 and
 *               claude-opus-4-5; 1,000,000 for the five newer entries, and
 *               for claude-haiku-5-5 (read 2026-10-08, when it was added). (The
 *               dated ids the endpoint returns — e.g. claude-haiku-4-5-20251001
 *               — are what our undated aliases resolve to.)
 *   OpenRouter  GET https://openrouter.ai/api/v1/models
 *               field `top_provider.context_length`, the CONSERVATIVE field,
 *               never the headline `context_length`. The two disagree on
 *               z-ai/glm-5.3-flash (headline 1,310,720 against 1,048,576) and
 *               the headline is the maximum ACROSS providers, which is not what
 *               a request gets. `openrouter-adapter.js` reads the same field
 *               for fetched entries, so hand-typed and fetched entries carry
 *               one meaning between them.
 *
 * WHY IT IS HERE AT ALL. These entries were the only offers in the app with no
 * context figure — i.e. exactly the models that can BE the build model — so a
 * context facet or chip on the picker would have been blank or invented on the
 * rows that matter most. It is also what lets `checkStaticEntry` classify a
 * hand-typed entry into the same lanes as a fetched one.
 */
export const OFFERABLE_MODELS = Object.freeze({
  gemini: Object.freeze([
    defineOfferableModel('gemini', {
      id: 'gemini-3.1-flash-lite',
      label: 'Flash Lite 3.1',
      contextLength: 1048576,
      thinks: false, jsonRaw: true, tokenizerFactor: 1.0,
      suitability: 'caution',
      outlinePagesLow: 5, outlinePagesHigh: 12,
      cautionReason:
        'Cheaper per token than the default, but captured fewer facts.',
      note:
        'Cheaper per token than the default ($0.25/$1.50 against $0.30/$2.50), but on six real sources ' +
        '(12 runs, 2026-11-07) it put 28% of the facts into the wiki where Flash Lite 3.5 put 39%, at ' +
        'about $0.026 a source against $0.033, and it invented concept names the source did not use. ' +
        'It planned 5-12 outline pages on the 2026-08-26 reference source. Clean JSON and no hidden reasoning tokens.',
    }),
    defineOfferableModel('gemini', {
      id: 'gemini-3.5-flash-lite',
      label: 'Flash Lite 3.5',
      contextLength: 1048576,
      // jsonRaw stays false: 2 of 9 outline runs on 2026-08-26 returned JSON
      // nothing could repair. 12 of 12 ingests on 2026-11-07 ran clean, which
      // narrows that finding without disproving it.
      thinks: false, jsonRaw: false, tokenizerFactor: 1.0,
      // BUILD LANE since 2026-11-07 (owner decision): the 2.5 models it was
      // measured against are retired, and of the Lite models a new key can call
      // it captured the most facts.
      suitability: 'general',
      outlinePagesLow: 12, outlinePagesHigh: 16,
      note:
        'The Gemini default since 2026-11-07. On six real sources into a 3,400-page wiki (12 runs) it put ' +
        '39% of the sources\' facts into the wiki (24% on a stricter judge), at about $0.033 a source; ' +
        'Flash Lite 3.1 put 28% (16%) at $0.026, and Haiku 5.5 88% (78%) at $0.020. 12 of 12 of those ' +
        'sources completed with no JSON failure, but on 2026-08-26 2 of 9 outline runs returned JSON ' +
        'that nothing could repair, so a rare failed run is possible. It planned 12-16 outline pages on ' +
        'the 2026-08-26 reference source. No hidden reasoning tokens.',
    }),
    // v4.24.0: Google sends gemini-3.7-flash to this model (its deprecations page, 2026-12-23), so this
    // is the honest name. It builds because the round of 2026-12-23 passed it (model-results.json, shippedBuildPass);
    // 'chat-only' stays the hand-written verdict, so without that result it falls back to Ask only.
    defineOfferableModel('gemini', {
      id: 'gemini-3.8-flash',
      label: 'Flash 3.8',
      contextLength: 1048576,
      thinks: true, tokenizerFactor: 1.0, // thinks: its price list says "output including thinking"; the dear reading
      suitability: 'chat-only',
      note:
        'Google\'s newest Flash. Google answers calls for Flash 3.7 with it. PROMOTIONAL PRICE: $0.75/$3.75 per 1M ' +
        'tokens through 2026-12-31, then $1.50/$7.50 from 2027-01-01. In a short test of 23 December 2026 all 9 plans could be used and 47 of 49 facts arrived.',
    }),
    defineOfferableModel('gemini', {
      id: 'gemini-3.7-flash',
      label: 'Flash 3.7',
      contextLength: 1048576,
      thinks: true, jsonRaw: true, tokenizerFactor: 1.0,
      suitability: 'caution',
      outlinePagesLow: 12, outlinePagesHigh: 16,
      cautionReason:
        'Dearer than the default, and the promotional price doubles when it ends.',
      note:
        'PROMOTIONAL PRICE: $0.75/$3.75 per 1M tokens through 2026-12-31, then $1.50/$7.50 from ' +
        '2027-01-01 — the standard price is what standardInput/standardOutput carry, and it applies ' +
        'itself on the date. Measured 3/3 clean raw JSON and 12-16 outline pages, the same coverage as ' +
        'the cheaper default. The first fallback rung. Spends 915-1,066 hidden reasoning tokens per call, billed as output ' +
        '— the least of any thinking model here.',
    }),
    defineOfferableModel('gemini', {
      id: 'gemini-3.6-flash',
      label: 'Flash 3.6',
      contextLength: 1048576,
      thinks: true, jsonRaw: true, tokenizerFactor: 1.0,
      suitability: 'caution',
      outlinePagesLow: 12, outlinePagesHigh: 16,
      cautionReason:
        'Same price and coverage as Flash 3.7, but spends more hidden reasoning.',
      note:
        'PROMOTIONAL PRICE: $0.75/$3.75 per 1M tokens through 2026-12-31, then $1.50/$7.50 from ' +
        '2027-01-01. Measured 3/3 clean raw JSON and 12-16 outline pages. Spends 1,293-1,573 hidden ' +
        'reasoning tokens per call, billed as output — more than gemini-3.7-flash for the same ' +
        'measured coverage and the same price.',
    }),
    defineOfferableModel('gemini', {
      id: 'gemini-3.5-flash',
      label: 'Flash 3.5',
      contextLength: 1048576,
      thinks: true, jsonRaw: true, tokenizerFactor: 1.0,
      suitability: 'caution',
      outlinePagesLow: 8, outlinePagesHigh: 14,
      cautionReason:
        'The dearest Gemini here, and it plans thinner outlines than the default.',
      note:
        'The most expensive Gemini model here and not the strongest: 5x the input and 3.6x the ' +
        'output price of the default, yet measured THINNER than it at 8-14 outline pages against ' +
        '12-16. Clean JSON 3/3, but it also spends 1,614-2,067 hidden reasoning tokens per call, ' +
        'billed as output. Pick it only for a specific reason.',
    }),
  ]),
  anthropic: Object.freeze([
    defineOfferableModel('anthropic', {
      id: 'claude-haiku-5-5',
      label: 'Haiku 5.5',
      contextLength: 1000000,
      // Measured 2026-10-08: a thinking block on 4/4 single-pass ingests, 12/15
      // multi-phase calls and 3/3 chat answers — the app sends no `thinking`
      // parameter, and on this model omitting it runs adaptive thinking.
      thinks: true,
      // 4/4 bare JSON single-pass, but 5 of 15 multi-phase responses fenced.
      jsonRaw: false,
      tokenizerFactor: 1.329,
      // BUILD LANE since 2026-10-08 — admitted only because the money path is
      // now tier-aware (see TIERED_PRICES / priceUsageUsd): each call is
      // priced at the tier of its own prompt, and estimates quote the upper
      // tier for any call that could cross.
      suitability: 'general',
      // The 34,000-character source of the 2026-10-08 sessions (NOT the
      // 2026-08-26 source the older entries were measured on): 21-25 pages.
      outlinePagesLow: 21, outlinePagesHigh: 25,
      // Not a flag — a COST fact that must render unfolded beside the price.
      cautionReason:
        'Price rises 5x on prompts over 100,000 tokens, which large-wiki runs cross.',
      note:
        'The cheapest Anthropic model: $0.10/$0.50 per 1M tokens on prompts up to 100,000 tokens and ' +
        '$0.50/$2.50 on prompts over that — the outline step of a large wiki crosses the line, and ' +
        'those calls are billed (and estimated) at the higher rate; even then it is half the price of ' +
        'Haiku 4.5. Measured on the real add-a-source pipeline: an article announcing a product got its own ' +
        'entity page 4/4 (Haiku 4.5: 4/4), a 34,000-character source 2/2 with 21-25 pages written ' +
        '(Haiku 4.5: 20-21), and into a 3,300-page wiki, where its first call (120,820 prompt tokens) ' +
        'crossed the threshold, 2/2 sources completed with 32-39 pages and that one call charged at the ' +
        'higher tier: $0.09-0.10 a source against $0.22 on Haiku 4.5 (22 pages). Bare JSON 4/4 ' +
        'single-pass, 24 of 35 multi-phase responses (the rest fenced, all repaired). It runs adaptive thinking on almost every call, ' +
        'billed as output — about twice Haiku 4.5\'s output tokens — and its newer tokenizer produced ' +
        '1.329x more input tokens than Haiku 4.5 on the same prose; even so, each source cost a fifth ' +
        'to a sixth of what Haiku 4.5 billed on the same sources.',
    }),
    defineOfferableModel('anthropic', {
      id: 'claude-haiku-4-5',
      label: 'Haiku 4.5',
      contextLength: 200000,
      thinks: false, jsonRaw: false, tokenizerFactor: 1.0,
      suitability: 'general',
      outlinePagesLow: 5, outlinePagesHigh: 13,
      note:
        'The Anthropic default, though no longer the cheapest: Haiku 5.5 costs a tenth as much on ' +
        'prompts up to 100,000 tokens. It runs no hidden reasoning, but it wraps its ' +
        'outline JSON in ```json fences 3/3, so every run on it depends on the jsonrepair ' +
        'fence-stripping fallback (benign — that is what the fallback is for). Its outline coverage ' +
        'is the MOST VARIABLE measured, 5 to 13 pages on the same source, so a long document may be ' +
        'planned much more thinly on one run than the next. That variability is the single best ' +
        'reason to reach for a stronger model on a big wiki.',
    }),
    defineOfferableModel('anthropic', {
      id: 'claude-sonnet-5-5',
      label: 'Sonnet 5.5',
      // GET /v1/models/claude-sonnet-5-5 (2026-10-08): max_input_tokens 1,000,000.
      contextLength: 1000000,
      // Adaptive thinking (the API lists `disabled` as unsupported): measured on
      // 7 of 15 multi-phase calls, 0 of 4 single-pass ingests, 0 of 3 chat answers.
      thinks: true,
      // …so the planner's limited thinking sends no `thinking` field to it (final audit A2)
      thinkingOff: false,
      // 19/19 ingest responses parsed as bare JSON (4 single-pass, 15 multi-phase).
      jsonRaw: true,
      // Same newer tokenizer as Sonnet 5 (the page: "Claude 4.7 and later").
      tokenizerFactor: 1.329,
      suitability: 'general',
      // The 34,000-character source of the 2026-10-08 sessions.
      outlinePagesLow: 22, outlinePagesHigh: 25,
      note:
        'The newest Sonnet, at the same $2/$10 as Sonnet 5, with cached reads at a twentieth of the ' +
        'input price (0.05x, against 0.1x on older models). Measured on the real add-a-source pipeline ' +
        '(2026-10-08): an article announcing a product got its own entity page 4/4, 19 of 19 responses ' +
        'were bare JSON, and a 34,000-character source was planned at 22-25 pages (Haiku 4.5: 20-21) ' +
        'for about $0.29-0.32 a source. It thinks when it judges a call needs it — 7 of 15 multi-phase ' +
        'calls, none of the short ones — billed as output, and its newer tokenizer produced 1.329x more ' +
        'input tokens than Haiku 4.5 on the same prose.',
    }),
    defineOfferableModel('anthropic', {
      id: 'claude-sonnet-5',
      label: 'Sonnet 5',
      contextLength: 1000000,
      thinks: true, jsonRaw: true, tokenizerFactor: 1.329,
      suitability: 'general',
      outlinePagesLow: 16, outlinePagesHigh: 18,
      note:
        'The same $2/$10 as Sonnet 5.5, which planned wider on the same 34,000-character source ' +
        '(22-25 pages against 19, 2026-10-08) and reads its cache at half the rate. Measured ' +
        '2026-08-26: 7/7 clean raw JSON, a steady 16-18 outline pages on that session\'s source, and ' +
        'a 128,000 output ceiling. Two costs the headline price hides: it ran adaptive thinking on ' +
        'every call measured that day (7/7, billed as output), and its newer tokenizer produced 1.329x more ' +
        'input tokens than Haiku 4.5 on the same prose — so $2 per 1M input is really ~$2.66 of the ' +
        'same text.',
    }),
    defineOfferableModel('anthropic', {
      id: 'claude-opus-5-5',
      label: 'Opus 5.5',
      // GET /v1/models/claude-opus-5-5 (2026-10-08): max_input_tokens 1,000,000.
      contextLength: 1000000,
      // Adaptive thinking (`disabled` unsupported): 2 of 2 single-pass ingests,
      // 0 of 8 multi-phase calls.
      thinks: true,
      // …so the planner's limited thinking sends no `thinking` field to it (final audit A2)
      thinkingOff: false,
      // 10/10 bare JSON.
      jsonRaw: true,
      tokenizerFactor: 1.329,
      suitability: 'general',
      // The 34,000-character source of the 2026-10-08 sessions (one run).
      outlinePagesLow: 27, outlinePagesHigh: 27,
      note:
        'The newest and richest Opus, and CHEAPER than Opus 5: $4/$20 against $5/$25, with cached reads ' +
        'at 0.05x the input price. Measured on the real add-a-source pipeline (2026-10-08, few runs): the ' +
        'product entity page 2/2, 10 of 10 responses bare JSON, and ' +
        '27 pages planned from the 34,000-character source (Opus 5: 30; Sonnet 5.5: 22-25; Haiku ' +
        '4.5: 20-21) for about $0.56 a source, against $0.80 on Opus 5. It thought on both short sources and on none of the ' +
        'long one\'s calls; thinking is billed as output. Its newer tokenizer produced 1.329x more input ' +
        'tokens than Haiku 4.5 on the same prose.',
    }),
    defineOfferableModel('anthropic', {
      id: 'claude-opus-5',
      label: 'Opus 5',
      contextLength: 1000000,
      thinks: false, jsonRaw: true, tokenizerFactor: 1.329,
      suitability: 'general',
      outlinePagesLow: 25, outlinePagesHigh: 27,
      note:
        'The richest planner measured — 25-27 outline pages where the default plans 5-13 on the same ' +
        'source, and 30 on the 34,000-character source of 2026-10-08 where Opus 5.5 planned 27 — with ' +
        'clean raw JSON (3/3, and 9/9 that day), no hidden reasoning tokens and a 128,000 output ceiling. ' +
        'Also the most expensive: $5/$25 headline (Opus 5.5 is $4/$20), and its newer tokenizer produced 1.329x more input ' +
        'tokens than Haiku 4.5 on the same prose, so the real input cost is ~$6.65 per 1M ' +
        'Haiku-equivalent tokens — 6.6x the default, not the 5x the headline implies.',
    }),
  ]),
  /**
   * OpenRouter's catalogue is 417 models and moves independently of our release
   * process, so it splits into two lanes with two admission standards:
   *
   *   BUILD (ingest / Health / Compile) — must be HAND-MEASURED against this
   *     repo's real ingest outline prompt, exactly as every entry above was.
   *     The THREE entries below are that measurement; the session is recorded
   *     immediately underneath. Nothing here may be filled in from the
   *     provider's metadata: `thinks`, `jsonRaw`, `suitability` and `note` are
   *     MEASUREMENTS, and OpenRouter's API reports capability flags
   *     (`supported_parameters`, `reasoning.mandatory`) which are a UNION ACROSS
   *     UPSTREAM PROVIDERS — candidacy, never a guarantee.
   *
   *   CHAT — admitted at RUNTIME from the provider's public catalogue via
   *     setOpenRouterCatalogue(), because a static list of 417 entries would be
   *     stale the week it shipped. Those entries are additive to this table and
   *     are read through listOfferableModels(), not from here.
   *
   * ⚠ THIS BLOCK OPENED "EMPTY IN THIS RELEASE … that measurement session has
   * not happened yet, so nothing is listed" — directly above three populated,
   * measured entries, and directly above its OWN "WHAT WAS MEASURED, 2026-08-27"
   * section describing how they were probed. It contradicted the code and
   * itself. It is corrected rather than deleted because the lane split it
   * explains is still exactly right and is the reason the table has the shape
   * it has; only the count was stale. The FAIL-SAFE argument it used to make —
   * that an empty array refuses everything, so a half-wired provider costs
   * nobody money — was true of the empty state and no longer describes this one,
   * so it is gone rather than left to reassure a reader about a property the
   * table no longer has.
   *
   * ── WHAT WAS MEASURED, 2026-08-27 ────────────────────────────────────────
   * Every entry below was probed with this repo's REAL `buildOutlinePrompt`
   * (via ingest.js's `__testing` export), built READ-ONLY from the real
   * `articles` domain: a 127,666-char index, 607 entity and 2,685 concept
   * filenames, plus a real 158,992-char source document truncated to ingest's
   * own TEXT_CAP of 80,000. The assembled prompt was 341,005 chars (~77-80k
   * provider-counted tokens) and was BYTE-IDENTICAL across every model, which
   * is what makes the page counts and `tokenizerFactor` below comparable to
   * each other. Requests went through OpenRouterAdapter, so they carried the
   * production `provider: {allow_fallbacks:false, require_parameters:true}`
   * and `response_format: {type:'json_object'}` at maxTokens 24,576.
   *
   * `tokenizerFactor` is PROVIDER-RELATIVE and baselined on the pinned default
   * (upstage/solar-pro4, 77,080 prompt tokens = 1.0) — it says nothing about
   * Gemini or Anthropic token counts.
   *
   * ── WHAT WAS REFUSED, and why it is not a short list by accident ─────────
   *   nex-agi/nex-n2-mini      3 of 3 runs UNREPAIRABLE. It spent its ENTIRE
   *                            24,576-token output budget on hidden reasoning
   *                            (reasoning_tokens 24,576, finishReason "length")
   *                            and returned no parseable outline at all, at
   *                            ~$0.0045 and ~160s per attempt. NOTHING in its
   *                            catalogue metadata could have predicted that in
   *                            either direction: it reads {"mandatory": false},
   *                            byte-identical to upstage/solar-pro4, which
   *                            measured 9/9 CLEAN — and `default_enabled`, the
   *                            field that would signal reasoning-on-by-default,
   *                            is ABSENT on both rather than false (74 of the
   *                            380 catalogued models carry that exact shape).
   *                            An absent field is not a "no": only a real
   *                            probe could have found this.
   *   openai/gpt-oss-20b       18 of 18 runs HTTP 429, across 1.5s and 45s
   *                            spacings, while a trivial prompt to the same id
   *                            succeeded — a throughput limit that makes it
   *                            unmeasurable on a real ingest prompt. A model we
   *                            could not measure may not be offered.
   *   ibm-granite/granite-4.1-8b  Measured CLEAN (9/9 raw JSON, 10-28 pages)
   *                            and still not admitted: upstage/solar-pro4 is
   *                            cheaper on input ($0.03 vs $0.05 — and input is
   *                            ~98% of an outline call's tokens), plans wider
   *                            outlines (median 23 vs 13) and is equally clean.
   *   liquid/lfm-2.5-2.6b:free 8,192 output ceiling, below the 24,576 the
   *                            outline requests — structurally unable to serve.
   *   dots-studio/dots-3-note-preview:free  carries `expiration_date`
   *                            2026-09-30, i.e. it retires inside this release's
   *                            own lifetime.
   *
   * ── SECOND SESSION, 2026-08-28 — 9 more candidates, 2 admitted ───────────
   * Same harness, same method, one difference worth knowing: the assembled
   * prompt was 343,716 chars this time (341,005 in the first session, the
   * `articles` domain having grown), so the prompt-token BASELINE moved and
   * `tokenizerFactor` is a RATIO against that session's own solar-pro4 figure
   * (74,521 prompt tokens = 1.0) rather than against the first session's.
   * upstage/solar-pro4 was re-run as a positive control and reproduced its
   * recorded behaviour — 9/9 raw JSON — at a median of 25 pages against the 23
   * recorded in v3.15.0, which is the run-to-run spread of the same model, not
   * a change in it.
   *
   * SEVEN REFUSED. The first four are generation or availability defects; the
   * last three passed on JSON and were refused on facts about the ID ITSELF,
   * which is the lesson of this session:
   *
   *   z-ai/glm-4.7             0 of 9 runs parseable — all 9 UNREPAIRABLE by
   *                            both JSON.parse and jsonrepair. It passes every
   *                            structural filter, is fast (34-64s), and is
   *                            priced like a serious model ($0.40/$1.75). Only
   *                            the real prompt caught it.
   *   minimax/minimax-m3       0 of 9 runs parseable, all 9 UNREPAIRABLE — and
   *                            its FREE sibling `minimax/minimax-m3:free` is
   *                            SHIPPED above on 8/9 raw + 1 repaired. Same base
   *                            model, opposite result. RECORD THIS: reliability
   *                            here is a property of the ROUTE, not of the
   *                            model's identity, so no measurement of one id
   *                            may ever be carried across to a sibling id.
   *   deepseek/deepseek-v4-flash-0731  Abandoned after 2 runs. The first took
   *                            382 SECONDS for a single outline call (~8x the
   *                            control's median 48s) and the second never
   *                            returned a body inside the adapter's 600-second
   *                            ceiling. Not a JSON defect — a latency one.
   *                            ⚠ THIS ROW READ "491 SECONDS" AND THAT NUMBER
   *                            WAS IN NO RUN. The probe records hold 381,987 ms
   *                            and 600,008 ms; 491s is their mean, written up as
   *                            if it were the first call's time. Corrected while
   *                            transcribing it into MEASURED_LATENCY_MS, where
   *                            the figure is now 382,000 — the ONE run that
   *                            produced a usable result, which is the only run a
   *                            latency may be quoted from. The verdict is
   *                            unchanged; only the number was wrong.
   *   z-ai/glm-5.2:free        3 of 3 attempts HTTP 429 before any work began.
   *                            NOT_MEASURED — which is neither a defect nor a
   *                            pass. A model we could not measure may not be
   *                            offered, the same verdict openai/gpt-oss-20b got
   *                            above.
   *   qwen/qwen3-235b-a22b-2507  MEASURED CLEAN — 9/9 raw JSON, 20-29 pages,
   *                            median 23, no reasoning tokens, ~40s. Refused on
   *                            PRICE HONESTY. Its cheapest JSON-capable
   *                            endpoint (GMICloud) publishes $0.0875/$0.35, but
   *                            the one cold call billed $0.011801 for 77,823 in
   *                            / 1,132 out, which is Parasail's $0.14/$0.80
   *                            exactly — 1.64x what a table entry would have
   *                            quoted, on the first request. An id that can
   *                            silently route off its cheapest endpoint has no
   *                            single number this app can put in front of a
   *                            user before they spend, which is the same harm
   *                            TIERED_PRICE_MODELS exists to refuse, arriving
   *                            through a different door.
   *   moonshotai/kimi-k2.6     MEASURED CLEAN — 9/9 raw JSON, 20-43 pages,
   *                            median 25, no reasoning tokens, and the fastest
   *                            wide planner tested (22-38s). Refused for the
   *                            same reason in the opposite direction: 19
   *                            JSON-capable endpoints spanning $0.5372 to
   *                            $1.0900 on input (2.03x), and the cold run
   *                            billed Decart's $0.5372/$2.2618 while the
   *                            catalogue headline reads $0.95/$4.00. Quoting
   *                            the headline over-states by 77% today and
   *                            under-states on the $1.09 endpoint tomorrow.
   *                            Over-quoting is the safe direction and it is
   *                            still a number we would be making up.
   *   qwen/qwen3-30b-a3b-instruct-2507  MEASURED CLEAN and CHEAP — 8/8 of the
   *                            runs that started returned raw JSON (a 9th was
   *                            429'd before it began), 17-25 pages, no
   *                            reasoning tokens, and the fastest of everything
   *                            tested at 13-22s. Its price was exact on all 8
   *                            runs. Refused on CONTEXT: the endpoint that
   *                            serves and bills it at $0.04815 (StreamLake)
   *                            carries a 128,000-token context window and a
   *                            32,000-token completion ceiling. The four
   *                            endpoints that do offer 262,144 cost $0.09-$0.13,
   *                            so the cheap price and the large window are not
   *                            available at the same time. 128,000 is below the
   *                            200,000 floor every other build-lane model
   *                            clears, and a wiki whose index outgrows it
   *                            starts failing on the largest domains — the ones
   *                            most likely to be reaching for a second opinion.
   *
   * WHAT THIS SESSION ACTUALLY ADDED TO THE METHOD. The first session verified
   * that a computed price matched `usage.cost`. That check was treated as a
   * confirmation; it turns out to be a FILTER, and the sharpest one available.
   * Three of the five candidates that passed every JSON, ceiling and reasoning
   * test failed it or the context floor. Cost the check nothing — the probe
   * already records `reported_cost_usd` — and only a COLD run can perform it,
   * because a cached run bills a fraction and matches nothing.
   */
  openrouter: Object.freeze([
    // ── REMOVED 2026-09-25: `minimax/minimax-m3:free` ───────────────────────
    // OpenRouter withdrew the free route (absent from the live catalogue on
    // 2026-09-16 and 2026-09-25; a real call answered HTTP 404 "This model is
    // unavailable for free … use this slug instead: minimax/minimax-m3"). It was
    // the head of this list and its only free entry. NOT replaced: the paid slug
    // measured 0/9 parseable on the ingest prompt (2026-08-28, above), and no
    // measurement carries across sibling ids. A user whose stored pick was this
    // id falls back to the provider default and the Providers page says so
    // (`buildModel.selectedHonoured: false`); the paid slug stays reachable for
    // chat through the runtime catalogue at its own live price.
    // ── ⚠ ORDER CHANGED 2026-09-16, AND IT IS NOT A PREFERENCE ───────────────
    // `z-ai/glm-5.3-flash` now precedes `upstage/solar-pro4` because this list
    // is CHEAPEST-FIRST — a shipped promise the picker renders in order and an
    // offline assertion pins — and solar-pro4's re-measured price ($0.09/$0.36,
    // up from $0.03/$0.12) inverted the pair against glm's then-unchanged
    // $0.075/$0.25 (glm re-billed at $0.045/$0.14 on 2026-09-25; same order).
    // The PINNED DEFAULT is still solar-pro4: the head of this list has never
    // been the default here (GLM leads it since Granite was withdrawn, 2026-11-07),
    // and the default is chosen on measured coverage and
    // JSON cleanliness, not on position. See MODEL_PRICES_USD_PER_MTOK for the bill that settled it.
    defineOfferableModel('openrouter', {
      id: 'z-ai/glm-5.3-flash',
      label: 'GLM 5.3 Flash',
      contextLength: 1048576,
      maxOutput: 131072,
      thinks: true, jsonRaw: true, tokenizerFactor: 1.041,
      suitability: 'caution',
      outlinePagesLow: 25, outlinePagesHigh: 28, outlinePagesMedian: 27,
      cautionReason:
        'Far slower than the default, and most of its output is hidden reasoning you never see.',
      note:
        'Clean but SLOW, and it thinks. 8 of 9 runs returned a body and all 8 parsed as raw JSON with ' +
        'no jsonrepair and nothing unrepairable, planning 25-28 outline pages (median 27) — wider ' +
        'than the pinned default. Two measured costs to weigh first. (1) SPEED: those 8 runs took ' +
        '120-231 seconds each (median 188s) against 23-88s (median 48s) for upstage/solar-pro4 on the ' +
        'byte-identical prompt, and the 9th never came back at all — the adapter\'s 600-second body ' +
        'ceiling elapsed. Adding a source makes one such call to plan a document and one per content batch ' +
        'after it, so a document that takes a minute on the default can take five here, and roughly ' +
        '1 call in 9 will time out and be retried. (2) HIDDEN REASONING: every run spent 4,976-9,781 ' +
        'tokens on reasoning the user never sees — 79-86% of its entire output — billed as output ' +
        'and drawn from the same 24,576-token budget as the answer. Its price is the rate its ' +
        'cheapest JSON-capable endpoint billed on the day shown beside it. This id is served by ' +
        'many endpoints at different rates, so of everything here it is the one whose ' +
        'real cost is likeliest to change without the model id changing.',
    }),
    defineOfferableModel('openrouter', {
      id: 'upstage/solar-pro4',
      label: 'Solar Pro 4',
      contextLength: 524288,
      maxOutput: 131072,
      thinks: false, jsonRaw: true, tokenizerFactor: 1.0,
      suitability: 'general',
      outlinePagesLow: 14, outlinePagesHigh: 36, outlinePagesMedian: 23,
      note:
        'The pinned OpenRouter default, chosen on reliability rather than on price. 9 of 9 runs ' +
        'returned raw JSON that parsed WITHOUT jsonrepair — stricter than our own Anthropic default, ' +
        'which fences its JSON 3/3 and depends entirely on the repair path — and 14-36 outline pages ' +
        '(median 23). No hidden reasoning tokens in any run, so the whole output budget goes to ' +
        'the answer. ⚠ Its price tripled on 2026-09-16 without the id changing, so it is no ' +
        'longer the affordability pick: GLM 5.3 Flash costs less.',
    }),
    // ── REMOVED 2026-12-23: `moonshotai/kimi-k2-0905` ─────────────────────────
    // Left OpenRouter's public list; its endpoints page answers 404. See RETIRED_MODELS.
  ]),
});

/**
 * ── The LIVE OpenRouter chat catalogue ───────────────────────────────────────
 *
 * Additive overlay on OFFERABLE_MODELS.openrouter, populated at runtime from
 * `fetchOpenRouterCatalogue()`. Empty until something populates it, so the
 * default state of this module is "OpenRouter offers nothing", which is what
 * makes a partially-wired provider harmless.
 *
 * WHY AN OVERLAY RATHER THAN A MUTABLE TABLE. OFFERABLE_MODELS is frozen and is
 * serialised verbatim onto the wire; keeping it frozen means the hand-measured
 * build-lane entries can never be replaced by something fetched over the
 * network. The overlay can only ever ADD chat-lane offers.
 *
 * THAT LAST SENTENCE WAS FALSE WHEN IT WAS WRITTEN, and is now enforced. Nothing
 * constrained `suitability` on the way in, so a fetched entry declaring
 * `'general'` was admitted with `isBuildLaneModel` true — the overlay could
 * reach the lane that WRITES the user's wiki. `setOpenRouterCatalogue` now
 * refuses any dynamic entry that is not `'chat-only'`, at the admission function
 * and again on the built entry. See both for the reasoning.
 */
let _openrouterCatalogue = Object.freeze([]);

// Provenance of whatever is in `_openrouterCatalogue` right now. Declared HERE,
// beside the thing they describe, so there is no order in which one can be read
// without the other having been initialised.
let _openrouterCatalogueSyncedAt = null;
let _openrouterCatalogueSource = null; // 'network' | 'disk' | null

/**
 * The eligibility funnel from the sync that produced whatever is loaded, or
 * null when nobody has synced in this process and nothing was restored.
 *
 * ── WHY IT IS KEPT AND PERSISTED ────────────────────────────────────────────
 * A user looking at "211 models" reasonably asks what the other 210 were. Every
 * loss is already attributed rule-by-rule at sync time and then thrown away, so
 * the answer existed for one HTTP response and no longer exists on the screen
 * that needs it. `batch-only` in particular is a number the picker should say
 * out loud: 64 dead ids were being OFFERED before v3.42.0, and "we now hide
 * them" is only credible with the count beside it.
 *
 * NULL MEANS UNKNOWN AND MUST RENDER AS UNKNOWN. A catalogue persisted by an
 * older build carries no funnel; reporting 0 there would state that no model
 * was rejected for any reason, which is false in a way nobody could see. Every
 * consumer therefore reads `null` from `getOpenRouterCatalogueMeta`, never 0.
 */
let _openrouterCatalogueFunnel = null;

/** The `lost` count for one funnel rule, or null when the funnel is unknown. */
function funnelLost(rule) {
  if (!Array.isArray(_openrouterCatalogueFunnel)) return null;
  const stage = _openrouterCatalogueFunnel.find(f => f && f.rule === rule);
  if (!stage) return null;
  // The adapter re-labels the eligibility module's `in`/`out` as
  // `before`/`after` for the wire; accept either rather than pinning one
  // spelling, and never invent a difference when both are absent.
  const before = Number.isFinite(stage.before) ? stage.before : stage.in;
  const after = Number.isFinite(stage.after) ? stage.after : stage.out;
  if (Number.isFinite(stage.lost)) return stage.lost;
  if (Number.isFinite(before) && Number.isFinite(after)) return before - after;
  return null;
}

/**
 * Replace the live OpenRouter chat catalogue.
 *
 * Every entry goes through `defineOfferableModel`, the SAME admission function
 * the hand-measured entries use, so a fetched model is held to the same
 * structural standard: it must carry a label, a `thinks` verdict, a price
 * posture, an output ceiling and a `note`, or it does not become an offer.
 *
 * REFUSAL IS PER-ENTRY, NOT ALL-OR-NOTHING: one malformed record in a
 * 417-element response must not take the whole catalogue down, so a rejected
 * entry is dropped with a stderr line and the rest are admitted. Refusing the
 * lot would hand a third party a switch that disables the feature.
 *
 * @param {Array<object>} specs
 * @returns {{admitted: number, refused: number}}
 */
export function setOpenRouterCatalogue(specs) {
  // ── THE PRICE REGISTRY IS REBUILT, NOT APPENDED TO ────────────────────────
  // `_dynamicPrices` used to be write-only: `registerDynamicPrice` added and
  // nothing ever removed, while THIS function replaced `_openrouterCatalogue`
  // wholesale. So a price outlived the offer it belonged to. Measured:
  //
  //   load 1: 'z/model' priced $1/$5      -> getModelPrice = {input:1,output:5}
  //   load 2: same id, now free:true      -> entry.free true, standardInput null,
  //                                          getModelPrice STILL {input:1,output:5}
  //   load 3: setOpenRouterCatalogue([])  -> getModelPrice STILL {input:1,output:5}
  //
  // That breaks the invariant the whole price posture rests on — `getModelPrice()`
  // MUST return null for a free model — and it breaks it in the exact direction
  // the posture exists to prevent: a non-null price on a model that bills nothing
  // re-arms `createJob`'s budget cap and renders a dollar figure on a free row.
  //
  // Clearing FIRST and pruning to the admitted set afterwards makes the registry
  // a function of the current catalogue rather than of every catalogue ever
  // loaded. The prune matters on its own: `registerDynamicPrice` runs before the
  // last few `need()` checks, so a REFUSED entry can still have written a price,
  // and a price for a model nobody can select is the same stale-money surface in
  // a smaller font. Synchronous throughout, so no caller can observe the gap.
  _dynamicPrices.clear();
  // Same lifecycle, same reason, and the direction of harm is the sharper one.
  // A stale PRICE renders a dollar figure on a model that bills nothing; a stale
  // FREE registration does the opposite — it makes `isFreeModel` true for an id
  // that has since become PAID, and `chargeForItem` checks freeness FIRST and
  // returns a hard 0, so a real bill would be recorded as $0.00 with
  // `spendIsEstimated` left false. Under-reporting money while asserting the
  // figure is measured is the worst available combination (v3.9.0).
  _dynamicFree.clear();

  // ── A HAND-MEASURED ID IS NEVER SUPERSEDED BY A FETCHED ONE ───────────────
  // FOUND BY THE FIRST LIVE SYNC, not by reading: OpenRouter's public catalogue
  // of course lists the very models we hand-measured, so 2 of the 3 static
  // entries came back as dynamic specs too. `listOfferableModels` concatenates
  // `[...static, ...dynamic]`, so the picker rendered `upstage/solar-pro4`
  // TWICE — once as the pinned build-lane default ("9 of 9 runs returned raw
  // JSON… 14-36 outline pages") and once, immediately below, as "Chat only —
  // never measured against The Curator's ingest prompt". Two rows, one id,
  // contradicting each other about whether the model has been measured, on the
  // screen where a user picks what to spend money through.
  //
  // Routing was never at risk — `findOfferableModel` uses `.find()` and static
  // comes first, and `registerDynamicPrice` already refuses a statically-priced
  // id — so this was a pure reporting defect, which is exactly the kind this
  // repo keeps finding late. The static entry wins because it carries a real
  // measurement and the fetched one explicitly carries none.
  //
  // Counted SEPARATELY from `refused`: nothing failed here. Folding it into the
  // refusal tally would report our own shipping defaults as rejected models
  // every time a user syncs.
  const staticIds = new Set((OFFERABLE_MODELS.openrouter || []).map(e => e.id));

  // ── AN ID IS A KEY, AND SEVERAL OF THE LOOKUPS IT KEYS ARE NOT PROVIDER-
  //    SCOPED ────────────────────────────────────────────────────────────────
  // `getModelPrice(id)`, `isFreeModel(id)` and `anthropicMaxOutputTokens(id)`
  // take an id and nothing else, and `chargeForItem` keys on `tokenUsage.model`
  // — the model that actually RAN. So a fetched entry claiming a BUILT-IN id
  // from ANOTHER provider would be offered under `openrouter` while every
  // id-keyed money lookup answered with the built-in's figures.
  //
  // NOT A LIVE EXPLOIT, and the comment says so rather than dressing it up:
  // measured against the real provider list, all 198 live specs carry a
  // `vendor/` prefix and no built-in id does, so nothing OpenRouter publishes
  // today can collide. This is a structural floor under an id namespace we do
  // not control, not a fix for an observed failure.
  //
  // OpenRouter's OWN static ids are excluded — they collide by design (the
  // provider of course lists the models we hand-measured) and are already
  // handled as `superseded` above, which is not a failure.
  const builtInIds = new Set();
  for (const list of Object.values(OFFERABLE_MODELS)) {
    for (const e of list || []) if (e && typeof e.id === 'string') builtInIds.add(e.id);
  }
  for (const id of Object.keys(MODEL_PRICES_USD_PER_MTOK)) builtInIds.add(id);
  for (const id of staticIds) builtInIds.delete(id);

  const out = [];
  const seenIds = new Set();
  let refused = 0;
  let superseded = 0;
  for (const spec of Array.isArray(specs) ? specs : []) {
    const specId = spec && typeof spec.id === 'string' ? spec.id : null;
    if (specId !== null && staticIds.has(specId)) { superseded++; continue; }
    // ── UNIQUENESS, BEFORE ADMISSION ─────────────────────────────────────────
    // Nothing deduped: two specs sharing an id were BOTH admitted, so the
    // picker rendered the same model twice while `registerDynamicPrice` and the
    // free registry kept only the LAST — an offer and its price describing
    // different records. Refused BEFORE `defineOfferableModel` so the duplicate
    // never registers a price or a freeness at all.
    //
    // The FIRST occurrence wins because `findOfferableModel` uses `.find()`:
    // that entry is already the one routing and pricing resolve, so keeping it
    // makes the registries agree with what was always being used, rather than
    // changing which model a user gets.
    //
    // Counted as `refused` rather than as a new field: the route's contract for
    // that number is "passed eligibility, failed to become an offer", which a
    // duplicate and a collision both did. A separate counter would reach no
    // rendered surface — dead data — and the stderr line below carries the
    // reason for anyone reading a log.
    if (specId !== null && (seenIds.has(specId) || builtInIds.has(specId))) {
      refused++;
      console.error(
        seenIds.has(specId)
          ? `[llm] OpenRouter catalogue entry refused: duplicate id "${specId}" — the first occurrence is kept`
          : `[llm] OpenRouter catalogue entry refused: id "${specId}" collides with a built-in model id`,
      );
      continue;
    }
    try {
      // `{dynamic: true}` is what makes the overlay's chat-lane claim structural
      // rather than a comment — see defineOfferableModel.
      const entry = defineOfferableModel('openrouter', spec, { dynamic: true });
      // Second layer, and deliberately NOT independently mutation-provable: the
      // check above is the one that fails loudly with a named reason. This one
      // holds even if a future refactor changes HOW the factory decides a lane,
      // because it inspects the BUILT entry rather than the declared spec. The
      // property it guarantees is flat: nothing in `_openrouterCatalogue` can
      // ever make `isBuildLaneModel` true.
      if (entry.suitability !== 'chat-only') {
        throw new Error(`[llm] built entry "${entry.id}" is not chat-only — the runtime overlay may not reach the build lane`);
      }
      out.push(entry);
      seenIds.add(entry.id);
    } catch (err) {
      refused++;
      // stderr, never stdout — this module is imported by the MCP child
      // process, which reserves stdout for JSON-RPC frames (v2.5.2/v3.9.1).
      console.error(`[llm] OpenRouter catalogue entry refused: ${err && err.message}`);
    }
  }

  const admittedIds = new Set(out.map(e => e.id));
  for (const id of [..._dynamicPrices.keys()]) {
    if (!admittedIds.has(id)) _dynamicPrices.delete(id);
  }
  // The free registry needs the same prune for the same reason the price one
  // does: registration happens BEFORE the last few `need()` checks, so a REFUSED
  // entry can still have written itself in. A free id nobody can select is not
  // inert — `chargeForItem` keys on `tokenUsage.model`, which is the model that
  // actually RAN, so a lingering registration would zero a real charge.
  for (const id of [..._dynamicFree]) {
    if (!admittedIds.has(id)) _dynamicFree.delete(id);
  }

  _openrouterCatalogue = Object.freeze(out);
  // SAME LIFECYCLE ARGUMENT AS THE PRICE AND FREE REGISTRIES ABOVE. This is the
  // only writer of `_openrouterCatalogue`, so provenance is cleared here and
  // re-stated by whichever caller actually knows it (`syncOpenRouterCatalogue`
  // -> 'network', `restoreOpenRouterCatalogue` -> 'disk'). Left un-cleared, a
  // direct call — a test tearing down, or any future caller — would leave a
  // `syncedAt` describing a catalogue that is no longer loaded, i.e. a UI
  // reading "synced 2 minutes ago" over a list that had just been emptied.
  _openrouterCatalogueSyncedAt = null;
  _openrouterCatalogueSource = null;
  return { admitted: out.length, refused, superseded };
}

// ── FACTS BESIDE THE OFFER (v4.24.0) ─────────────────────────────────────────
// What OpenRouter says about a model that is not part of an offer: the maker's dated version,
// whether a host that keeps no text can serve it, when it ends, and what it cost before a rise.
// For fetched AND hand-measured ids. Rebuilt by every sync, restored from the same file.
const PRICE_RISE_SHOWN_DAYS = 14;
let _orFacts = Object.freeze({});    // id -> { version, textOnly, noStorage: true|false|null, context, tiered, endsOn, createdUnixSec }
let _orDropped = Object.freeze({});  // id -> { label, rule }: on OpenRouter's list, left out by a check
let _orRaises = Object.freeze({});   // id -> { input, output, onIso }: the price before the last rise
const plainObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
function setOpenRouterFacts(facts, dropped, raises) {
  _orFacts = Object.freeze({ ...plainObject(facts) });
  _orDropped = Object.freeze({ ...plainObject(dropped) });
  _orRaises = Object.freeze({ ...plainObject(raises) });
}
/** The facts of one OpenRouter id, or null when its list was never read with them. */
export function openRouterFacts(modelId) {
  return typeof modelId === 'string' && Object.hasOwn(_orFacts, modelId) ? _orFacts[modelId] : null;
}
/** true / false / null (nobody could check). */
function noStorageOf(modelId) { const f = openRouterFacts(modelId); return f && typeof f.noStorage === 'boolean' ? f.noStorage : null; }
/** The models on OpenRouter's list that a check left out: { id: { label, rule } }. */
export function openRouterDropped() { return _orDropped; }

/**
 * A price that changes: known ahead (a promotion's end), or seen (OpenRouter raised it).
 * → { onIso, before: {input, output}, after: {input, output}, done } | null. One reading for
 * the chooser, the two lines in Settings and Home; how near the day must be is the reader's.
 */
export function priceChangeOf(modelId, nowMs = Date.now()) {
  if (typeof modelId !== 'string') return null;
  const day = 86_400_000;
  if (Object.hasOwn(PROMOTIONAL_PRICES, modelId)) {
    const promo = PROMOTIONAL_PRICES[modelId];
    const done = nowMs > promo.untilMs;
    if (done && nowMs - promo.untilMs > PRICE_RISE_SHOWN_DAYS * day) return null;
    return { onIso: promo.standardFromIso, before: { ...promo.price }, after: { ...resolveModelPrice(modelId, promo.untilMs + day) }, done };
  }
  const r = Object.hasOwn(_orRaises, modelId) ? _orRaises[modelId] : null;
  const now = r ? resolveModelPrice(modelId, nowMs) : null;
  if (!r || !now || nowMs - Date.parse(r.onIso) > PRICE_RISE_SHOWN_DAYS * day) return null;
  return { onIso: r.onIso, before: { input: r.input, output: r.output }, after: { ...now }, done: true };
}

/** The raises to keep after a sync: a price more than a twentieth higher than the one held before. */
function raisesAfter(before, ids, nowIso) {
  const out = {};
  for (const id of ids) {
    const old = before.get(id); const now = getModelPrice(id);
    const kept = Object.hasOwn(_orRaises, id) ? _orRaises[id] : null;
    const base = kept && Date.parse(nowIso) - Date.parse(kept.onIso) <= PRICE_RISE_SHOWN_DAYS * 86_400_000 ? kept : old;
    if (!base || !now) continue;
    if (now.input > base.input * 1.05 || now.output > base.output * 1.05) out[id] = { input: base.input, output: base.output, onIso: base === kept ? kept.onIso : nowIso.slice(0, 10) };
  }
  return out;
}

// ── PERSISTENCE: the synced catalogue survives a restart ─────────────────────
//
// WHY A SIDECAR FILE AND NOT `.curator-config.json`. Three reasons, and the
// first is the decisive one:
//   1. That file is the CREDENTIAL store — API keys, chmod 0600, rewritten
//      atomically on every Settings save and every onboarding step. Appending a
//      ~200 KB fetched catalogue to it puts hundreds of kilobytes of third-party
//      data in the blast radius of every key write. A truncated write there
//      costs the user their API keys.
//   2. It is 538 bytes today and is `sha256`-verified byte-for-byte across live
//      test runs precisely BECAUSE it should not move for reasons unrelated to
//      credentials.
//   3. The catalogue is public, non-secret, and fully re-derivable from one
//      unauthenticated GET. Losing it costs one button press; losing a key does
//      not.
// So: `<user-data>/.openrouter-catalogue.json`, resolved through `paths.js` like
// every other user-data path (v3.1.0's rule), never inside `domains/` (which is
// Personal Sync's git work-tree — the v3.3.0 rule that kept the ingest queue
// out of the user's public GitHub repo).
const OPENROUTER_CATALOGUE_FILENAME = '.openrouter-catalogue.json';

function openRouterCataloguePath() {
  // Resolved PER CALL, never snapshotted at module load — v3.1.0's source-guard
  // rule, because a snapshot makes every test override import-order dependent.
  return userDataPath(OPENROUTER_CATALOGUE_FILENAME);
}

/**
 * ── HOW OLD A CATALOGUE MAY BE BEFORE WE REFRESH IT ─────────────────────────
 *
 * 24 hours, and the number is bounded from BOTH sides rather than picked for
 * roundness:
 *
 *   • It must be much LONGER than an app restart cadence. The Curator is
 *     relaunched from the Dock several times a day, and the auto-sync below
 *     fires on module load; a threshold of minutes would turn every launch into
 *     a network fetch of ~400 records for no new information.
 *   • It must be much SHORTER than the interval over which the offer actually
 *     changes. OpenRouter adds and retires routes most weeks, so a threshold of
 *     weeks would leave a user picking from a list that no longer matches what
 *     their key can reach — which is the "sometimes they show, other times they
 *     do not" complaint in a slower form.
 *
 * A day sits roughly an order of magnitude clear of both. It is deliberately
 * NOT tuned to price freshness: prices are re-derived at admission on every
 * sync AND on every boot restore, and a stale price is a displayed FACT the
 * `syncedAt` stamp already dates — this constant governs MEMBERSHIP, which is
 * the thing a user notices missing.
 */
export const OPENROUTER_CATALOGUE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Should the OpenRouter catalogue be refreshed right now?
 *
 * PURE — takes the clock as an argument and reads only module state, so the
 * policy is decidable offline in every branch. The caller owns the side effects
 * (the key check, the write-registry check, the actual fetch); this owns only
 * the question "is what we hold good enough".
 *
 * `reason` is returned even when `needed` is false so a caller can log or
 * surface WHY without re-deriving it — the field is the answer, not a flag the
 * consumer has to reconstruct.
 *
 *   'absent'     nothing is loaded at all — the state in which chat offers the
 *                5 hand-measured routes and nothing says so.
 *   'undated'    entries are loaded but carry no `syncedAt`. Treated as STALE,
 *                not as fresh: an unknown age cannot be asserted to be young,
 *                and the fail-safe direction here is one extra free public GET.
 *   'stale'      older than OPENROUTER_CATALOGUE_MAX_AGE_MS.
 *   'fresh'      within the window; `needed` is false.
 */
export function openRouterCatalogueNeedsSync(nowMs = Date.now()) {
  if (_openrouterCatalogue.length === 0) {
    return { needed: true, reason: 'absent', ageMs: null };
  }
  const ageMs = openRouterCatalogueAgeMs(nowMs);
  if (ageMs === null) return { needed: true, reason: 'undated', ageMs: null };
  if (Object.keys(_orFacts).length === 0) return { needed: true, reason: 'unchecked', ageMs }; // written before v4.24.0: no checks in it
  if (ageMs > OPENROUTER_CATALOGUE_MAX_AGE_MS) {
    return { needed: true, reason: 'stale', ageMs };
  }
  return { needed: false, reason: 'fresh', ageMs };
}

/**
 * Age of the loaded catalogue in ms, or null when it carries no usable stamp.
 *
 * A stamp we cannot parse, and a stamp in the FUTURE, both resolve to null
 * rather than to a number. A future stamp arises from a clock change or a
 * hand-edited sidecar and would otherwise compute a NEGATIVE age, which passes
 * every "younger than a day" test forever — a stale catalogue that can never be
 * refreshed. Unknown is the honest answer and, via 'undated' above, the one
 * that costs a free refresh instead of silence.
 */
function openRouterCatalogueAgeMs(nowMs = Date.now()) {
  if (typeof _openrouterCatalogueSyncedAt !== 'string' || !_openrouterCatalogueSyncedAt) return null;
  const t = Date.parse(_openrouterCatalogueSyncedAt);
  if (!Number.isFinite(t)) return null;
  const age = nowMs - t;
  return age < 0 ? null : age;
}

/**
 * Provenance of the OpenRouter half of the offerable list.
 *
 * `syncedAt` / `source` / `count` are unchanged. `ageMs` / `stale` / `reason`
 * are ADDITIVE and exist so a view can say the list is partial or stale WITHOUT
 * re-implementing the threshold client-side — a second copy of a freshness rule
 * is this repo's v3.2.0 drift shape, and the client half would be the one that
 * rots.
 *
 * `loaded` is stated explicitly rather than left as `count > 0` for the caller
 * to infer: "the catalogue is absent" and "the catalogue is present and holds
 * nothing" are different facts and only the first is reachable today, but a
 * consumer that infers absence from a zero will read the second as the first
 * the day it becomes possible.
 */
export function getOpenRouterCatalogueMeta(nowMs = Date.now()) {
  const verdict = openRouterCatalogueNeedsSync(nowMs);
  return {
    syncedAt: _openrouterCatalogueSyncedAt,
    source: _openrouterCatalogueSource,
    count: _openrouterCatalogue.length,
    loaded: _openrouterCatalogue.length > 0,
    ageMs: verdict.ageMs,
    stale: verdict.needed,
    reason: verdict.reason,
    maxAgeMs: OPENROUTER_CATALOGUE_MAX_AGE_MS,
    // How many ids the last sync rejected as batch-only — the `:batch` twins
    // that answer 404 on every synchronous call. NULL when the funnel is
    // unknown (a catalogue persisted before this field existed); never 0, which
    // would assert that none were found. See `_openrouterCatalogueFunnel`.
    batchHidden: funnelLost('not_batch_only'),
    funnel: Array.isArray(_openrouterCatalogueFunnel) ? _openrouterCatalogueFunnel : null,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
//  MODEL AVAILABILITY — "does the provider still list the model we are pinned
//  to?", answered as a THREE-VALUED fact and never acted on automatically.
// ═══════════════════════════════════════════════════════════════════════════
//
// ── THE GAP THIS CLOSES ─────────────────────────────────────────────────────
//
// `OFFERABLE_MODELS` is a frozen hand-measured table and `listOfferableModels`
// merges it with the synced catalogue, so a sync can only ever ADD. An id we
// ship that the provider has REMOVED therefore stays offerable forever:
// `applyModelOverride`'s stale-pin fallback (which resolves a non-offerable
// stored pin down to the provider default) is unreachable for it, and the user
// discovers the removal by paying for a failed call.
//
// MEASURED 2026-09-16 against the live OpenRouter catalogue: `minimax/minimax-m3:free`
// — a shipped, offerable, build-lane entry — is ABSENT from the provider's own
// list of 443 ids (the PAID `minimax/minimax-m3` is present). Asking for it
// returns HTTP 404 with "This model is unavailable for free. The paid version is
// available now - use this slug instead: minimax/minimax-m3".
//
// ── WHAT THIS IS NOT ───────────────────────────────────────────────────────
//
// IT NEVER RE-PINS. A `missing` verdict changes nothing about what
// `getProviderInfo()` resolves. That is v3.45.0's Option B applied to a new
// signal: choosing the build model is the user's act, and silently moving the
// lane — and the bill — on the strength of a cached list is precisely the
// behaviour that release removed. The verdict drives a MESSAGE and a PRE-SPEND
// REFUSAL; it never drives a substitution.
//
// ── THREE-VALUED, AND THE THIRD VALUE IS THE POINT ─────────────────────────
//
//   'present'  the provider's own list contains it (or, for Anthropic, a dated
//              release of it — see below).
//   'missing'  we have a listing for that provider and this id is not in it.
//   null       we have no listing: nobody has checked in this process, the
//              check failed, or the provider was never connected.
//
// `null` must never render or behave as `false`. "We could not check" is not
// "it is present" — the rule `syncOpenRouterCatalogue` already states about
// expiry evaluation, applied to membership.
//
// ── ⚠ ANTHROPIC LISTS DATED IDS AND WE PIN UNDATED ALIASES ─────────────────
//
// THIS IS THE TRAP THAT WOULD HAVE BROKEN EVERY ANTHROPIC USER'S INGEST.
// Measured 2026-09-16 against the real `/v1/models`: it returns 11 ids, and
// `claude-haiku-4-5` — THE APP'S OWN ANTHROPIC DEFAULT — is not one of them.
// What is listed is `claude-haiku-4-5-20251001`. The undated alias resolves
// perfectly at call time; it simply is not a catalogue entry. Same for
// `claude-sonnet-4-5` (listed as `…-20250929`) and `claude-opus-4-5`
// (`…-20251101`). A naive exact-id membership test would report three shipped,
// working models as `missing`, and — with the pre-spend gate this release adds
// — would REFUSE TO INGEST at all.
//
// So Anthropic gets an explicit alias rule: an undated id is PRESENT when the
// listing carries `<id>-YYYYMMDD`. It is deliberately narrow (exactly eight
// digits, exactly one hyphen separator) rather than a loose prefix match, which
// would make `claude-opus-4` present because `claude-opus-4-8` is listed.
// v3.45.0 already recorded this dated-vs-undated mismatch as a deliberate false
// POSITIVE in the discovery feed, where the cost is one noisy row; here the
// cost is a blocked ingest, so it is resolved rather than tolerated.
//
// Gemini needs no such rule — all five shipped ids were listed verbatim on the
// same day — and OpenRouter ids are exact by construction.

/** provider -> { ids: Set<string>, checkedAt: string|null, source: string|null } */
const _liveModelIds = new Map();

/** Anthropic publishes `<alias>-YYYYMMDD`; we pin `<alias>`. Exactly 8 digits. */
const DATED_RELEASE_SUFFIX = /-\d{8}$/;

/**
 * Record what a provider's own list endpoint said, for `catalogueAbsence`.
 *
 * WRITE-ONLY INPUT, NO SIDE EFFECTS ON THE OFFER TABLES. This function admits
 * nothing, prices nothing and offers nothing — it stores a set of strings. That
 * separation is the whole reason it is not folded into
 * `setOpenRouterCatalogue`: the catalogue is the ELIGIBILITY-FILTERED,
 * static-superseded list (a hand-measured id is dropped from it by design, and
 * ~200 more are refused by the eligibility rules), so its membership answers a
 * completely different question from "did the provider list this id". Deriving
 * absence from it would report every hand-measured model as removed.
 *
 * An empty or non-array `ids` is REFUSED rather than stored. A provider
 * publishing genuinely zero models is not a state that exists; a response we
 * misread is — and storing it would turn one bad parse into "every model you
 * own has been removed", on the surface that gates spending.
 *
 * @param {string} provider
 * @param {string[]} ids
 * @param {{checkedAt?: string, source?: string}} [meta]
 * @returns {{recorded: boolean, count: number}}
 */
export function recordLiveModelListing(provider, ids, meta = {}) {
  if (!isKnownProvider(provider)) return { recorded: false, count: 0 };
  const clean = Array.isArray(ids)
    ? ids.filter(id => typeof id === 'string' && id.length > 0 && id.length <= 256)
    : [];
  if (clean.length === 0) return { recorded: false, count: 0 };
  _liveModelIds.set(provider, {
    ids: new Set(clean),
    checkedAt: typeof meta.checkedAt === 'string' && meta.checkedAt ? meta.checkedAt : new Date().toISOString(),
    source: typeof meta.source === 'string' ? meta.source : null,
  });
  return { recorded: true, count: clean.length };
}

/**
 * Provenance of the listing `catalogueAbsence` would consult, or null.
 * `count` exists so a route can say how many ids the verdict was taken against
 * — a verdict with no denominator is not reviewable.
 */
export function getLiveModelListing(provider) {
  const rec = _liveModelIds.get(provider);
  if (!rec) return null;
  return { checkedAt: rec.checkedAt, source: rec.source, count: rec.ids.size };
}

/** Test-only: forget every recorded listing. Never called in production. */
export function __clearLiveModelListings() { _liveModelIds.clear(); }

/**
 * Does the provider still list this model?
 *
 * @param {string} provider
 * @param {string} modelId
 * @returns {'missing'|'present'|null}
 */
export function catalogueAbsence(provider, modelId) {
  return modelNeedsAnswer(provider, modelId) ? 'missing' : listedAbsence(provider, modelId);
}
function listedAbsence(provider, modelId) {
  if (!isKnownProvider(provider)) return null;
  if (typeof modelId !== 'string' || modelId.length === 0) return null;
  const rec = _liveModelIds.get(provider);
  if (!rec || rec.ids.size === 0) return null;      // never checked — NOT "false"
  if (rec.ids.has(modelId)) return 'present';
  // Anthropic only: an undated alias is present when a dated release of it is.
  // See the ⚠ block above for the measurement that makes this load-bearing.
  if (provider === 'anthropic' && !DATED_RELEASE_SUFFIX.test(modelId)) {
    for (const listed of rec.ids) {
      // EQUALITY AFTER STRIPPING, NOT A PREFIX TEST. A prefix test was written
      // first and was wrong in the one way that matters: `claude-haiku-4`
      // prefixes `claude-haiku-4-5-20251001`, so a model id that genuinely is
      // not offered would have reported `present` and the gate would have let
      // a doomed ingest spend. Stripping exactly one dated suffix and comparing
      // the whole remainder cannot over-reach.
      if (DATED_RELEASE_SUFFIX.test(listed) && listed.replace(DATED_RELEASE_SUFFIX, '') === modelId) {
        return 'present';
      }
    }
  }
  return 'missing';
}

/**
 * The error every layer raises when a pinned model is gone.
 *
 * A thin, PROVIDER-AWARE wrapper: the sentence and the tags live in
 * `model-gone.js`, a leaf module the OpenRouter adapter also imports, so the
 * adapter's HTTP 400 branch and this app's pre-spend gates cannot drift apart.
 * See that file for why the builder is not defined here (importing it back from
 * `llm.js` closes a module cycle that fails to load) and for the substring rules
 * the wording has to satisfy.
 *
 * All this adds is the display name, resolved through `providerDisplayName` so
 * there is no second provider-label table anywhere.
 */
export function makeModelGoneError(provider, modelId) {
  return modelGoneError(providerDisplayName(provider), modelId);
}

/**
 * ── WHO MEASURED THIS MODEL AGAINST THE REAL INGEST PROMPT ──────────────────
 *
 * Three states, one field, computed in ONE place:
 *
 *   'curator'  hand-measured by us against this repo's real `buildOutlinePrompt`
 *              on real prose, and typed into the static `OFFERABLE_MODELS`
 *              table. `defineOfferableModel` REFUSES to build a static entry
 *              without a non-empty `note` ("a model nobody has measured must
 *              not be offered at all"), so membership of that table IS the
 *              measurement claim — there is nothing to keep in step.
 *   'user'     this installation measured it, on its own pages, via "Test on my
 *              wiki", and the record still passes (`isLocallyQualified`
 *              re-checks liveness on every read).
 *   null       nobody has. A fetched catalogue entry with no local run: it
 *              exists and we can quote its price, and that is all we claim.
 *
 * WHY THIS IS NOT A FROZEN FIELD ON THE ENTRY. The third state depends on live
 * per-user state that a frozen table cannot know, so an entry-level field could
 * only ever carry two of the three — and a consumer joining the missing half
 * back on would be re-deriving a rule that already exists here. Worse, a field
 * whose value on the entry differs from its value on the wire is the "one field
 * name, two quantities" defect v3.17.1 records. One producer, one meaning.
 *
 * WHY MEMBERSHIP RATHER THAN A MARKER. "Was this admitted from a fetched
 * catalogue" is answered by IDENTITY against `_openrouterCatalogue` — the array
 * `listOfferableModels` splices in — so there is no second flag to set, and no
 * way for a marker and the list it describes to disagree.
 *
 * NOT A QUALITY SCORE, and deliberately says nothing about price. `null` means
 * UNMEASURED, never BAD: `z-ai/glm-5.3-flash` is hand-measured AND flagged
 * `caution`, while a fetched entry may well be excellent and simply unprobed.
 * The measured/unmeasured axis and the good/bad axis are different questions
 * and collapsing them is what this whole catalogue exists to avoid.
 *
 * Fails closed: an unknown provider or an id we do not offer returns null.
 */
export function measurementProvenance(provider, modelId) {
  const served = servedAs(modelId); // whose test counts: that of the model that answers
  if (served !== modelId) return resultRecord(served)?.nowServes ? null : measurementProvenance(provider, served);
  const entry = findOfferableModel(provider, modelId);
  if (entry === null) return null;
  // Identity, not `id` equality: two entries can never share an id (the static
  // table is hand-ordered and the dynamic half is built from a Map), but
  // identity cannot be fooled by one anyway. A `Set` of the SAME objects the
  // `includes` scanned, invalidated with the memo above — identity semantics
  // are unchanged (`Set` membership is SameValueZero, and no entry is `NaN`),
  // only the ~193-element linear scan is gone.
  if (!dynamicEntrySet().has(entry)) return entry.jsonRaw === null && !shippedBuildPass(modelId) ? null : 'curator';
  if (shippedBuildPass(modelId, openRouterFacts(modelId)?.version || null)) return 'curator';
  return isLocallyQualified(provider, modelId) ? 'user' : null;
}

/**
 * Persist the admitted catalogue. Best-effort by design: a disk failure must
 * never fail a sync that already succeeded over the network and is already live
 * in memory. The user's models work this session either way; the only cost of a
 * failed write is that they work again after a restart.
 */
function persistOpenRouterCatalogue(specs, syncedAt, funnel, listedIds, staticLivePrices, more = {}) {
  try {
    writeFileAtomicSync(
      openRouterCataloguePath(),
      // `funnel` is ADDITIVE and optional — `version` stays 1 because an older
      // build reading this file ignores unknown keys, and a newer build reading
      // an older file finds the key absent and reports UNKNOWN rather than
      // zero. Bumping the version would make an older build discard a catalogue
      // it can still use perfectly.
      //
      // `listedIds` is additive on exactly the same terms, and is EVERY id the
      // provider published — not the admitted ones. It has to be the raw list
      // because that is the only set that answers "has the provider removed the
      // model we are pinned to": `specs` has already lost the eligibility
      // rejects AND every hand-measured id (dropped as `superseded`), so a
      // shipped default is absent from it by design. Persisting it is what lets
      // `catalogueAbsence` answer at BOOT, with no network and no key — the
      // moment `GET /api-keys` needs it. An older file has no such key, which
      // reads back as `null` (never checked), never as "everything is missing".
      JSON.stringify({
        version: 1,
        syncedAt,
        specs,
        ...(Array.isArray(funnel) ? { funnel } : {}),
        ...(Array.isArray(listedIds) && listedIds.length ? { listedIds } : {}),
        // v3.72.1, additive on the same terms: the live headline price of each
        // hand-priced id, so the "OpenRouter now lists …" comparison and the
        // never-quote-below rule survive a restart. Absent in an older file,
        // which reads back as "no live figure" — never as a price.
        ...(staticLivePrices && typeof staticLivePrices === 'object' && Object.keys(staticLivePrices).length
          ? { staticLivePrices } : {}),
        ...more, // facts, dropped, raises (v4.24.0): additive, an older build ignores them
      }, null, 0),
      'utf8',
    );
    return true;
  } catch (err) {
    // stderr, never stdout — this module is imported by the MCP child process,
    // which reserves stdout for JSON-RPC frames (v2.5.3).
    // SCRUBBED: a failed write throws a raw `fs` error carrying the sidecar's
    // ABSOLUTE path, i.e. the user's home directory. This line is now reached
    // from the BOOT-TIME auto-sync as well as from the Settings button, so it
    // fires with nobody watching, into the log users paste into bug reports.
    console.error(`[llm] could not persist the OpenRouter catalogue: ${scrubPaths(String((err && err.message) || err))}`);
    return false;
  }
}

/**
 * ── Re-admit a persisted catalogue at boot ───────────────────────────────────
 *
 * A PERSISTED ENTRY GETS NO MORE TRUST THAN A FRESHLY FETCHED ONE. The stored
 * specs are fed back through `setOpenRouterCatalogue`, i.e. through
 * `defineOfferableModel({dynamic: true})` — the SAME admission function, with
 * the SAME chat-only constraint and the SAME price-posture requirements. Three
 * consequences, all deliberate:
 *   • A model that has since become inadmissible is DROPPED on reload rather
 *     than grandfathered in by having once been on disk.
 *   • A hand-edited file claiming `suitability: 'general'` cannot promote itself
 *     into the lane that WRITES the user's wiki — the file is not a trusted
 *     input just because it is local. Every entry is refused per-entry and
 *     counted, exactly as a network response would be.
 *   • The price and free registries are rebuilt from the reload, so they cannot
 *     drift from what is offered.
 *
 * Returns `{restored:false}` and touches NOTHING when the file is absent,
 * unreadable or malformed. Never throws: it is called at boot, and a corrupt
 * cache file must not be able to stop the app from starting.
 */
export function restoreOpenRouterCatalogue() {
  let raw;
  try {
    raw = readFileSync(openRouterCataloguePath(), 'utf8');
  } catch {
    return { restored: false, reason: 'no persisted catalogue' };
  }
  let parsed = null;
  try { parsed = JSON.parse(raw); } catch {
    return { restored: false, reason: 'persisted catalogue is not valid JSON' };
  }
  if (!parsed || !Array.isArray(parsed.specs) || parsed.specs.length === 0) {
    return { restored: false, reason: 'persisted catalogue has no entries' };
  }
  const { admitted, refused } = setOpenRouterCatalogue(parsed.specs);
  _openrouterCatalogueSyncedAt = typeof parsed.syncedAt === 'string' ? parsed.syncedAt : null;
  _openrouterCatalogueSource = 'disk';
  // Absent (an older file) leaves it null — UNKNOWN, not "nothing was rejected".
  _openrouterCatalogueFunnel = Array.isArray(parsed.funnel) ? parsed.funnel : null;
  // Re-arm the availability answer for THIS PROCESS from the same file, so a
  // restart does not silently downgrade every `liveMissing` to null until
  // somebody presses Sync. `source: 'disk'` is carried through so a consumer
  // can say how old the answer is; `recordLiveModelListing` refuses an absent
  // or empty array, which is exactly the older-file case.
  const listedRecorded = recordLiveModelListing('openrouter', parsed.listedIds, {
    checkedAt: _openrouterCatalogueSyncedAt || undefined,
    source: 'disk',
  });
  // v3.72.1: the live prices of the hand-priced ids, from the same file and
  // the same listing time. An older file carries none, which clears nothing
  // it did not set: the registry is rebuilt from what this file says.
  recordLiveStaticPrices(parsed.staticLivePrices, { listedAt: _openrouterCatalogueSyncedAt, source: 'disk' });
  setOpenRouterFacts(parsed.facts, parsed.dropped, parsed.raises);
  return {
    restored: true, admitted, refused,
    syncedAt: _openrouterCatalogueSyncedAt,
    listedIds: listedRecorded.count,
  };
}

/**
 * ── THE LIVE SYNC: the one thing that joins the fetcher to the picker ────────
 *
 * fetch -> eligibility filter -> record-to-spec mapper -> admission -> persist.
 *
 * A FAILED SYNC LEAVES THE PREVIOUS CATALOGUE INTACT. `setOpenRouterCatalogue`
 * is reached only after a fetch AND a build have both succeeded, so a network
 * error, a timeout, a cancel or an unreadable eligibility report all throw with
 * the user's existing models still selectable. The alternative — clearing on
 * failure — would let one transient 503 read to the user as "OpenRouter no
 * longer offers anything", on the screen where they choose what to spend money
 * through.
 *
 * AN EMPTY FETCH IS A FAILURE, NOT AN ANSWER, and this is the sharp edge.
 * `fetchOpenRouterCatalogue` returns `[]` — it does NOT throw — when the response
 * body is not the shape it expects (`Array.isArray(body?.data)` false). That is
 * the right call there: reporting what the provider said is its whole job. But
 * an empty array flowing on into admission would wipe a working catalogue to
 * nothing on an HTTP 200 with a changed body shape, and every layer would report
 * success. OpenRouter publishing genuinely zero models is not a state that
 * exists; a body we cannot read is. So zero records REFUSES, before anything is
 * replaced.
 *
 * @param {object} [opts]
 * @param {Function} [opts.fetchImpl]  injected for offline tests
 * @param {string}   [opts.baseUrl]
 * @param {AbortSignal} [opts.signal]
 * @param {number}   [opts.timeoutMs]
 * @param {object}   [opts.eligibility]  passed through to the eligibility filter
 * @returns {Promise<{syncedAt:string,total:number,eligible:number,admitted:number,refused:number,persisted:boolean,funnel:Array}>}
 */
export async function syncOpenRouterCatalogue(opts = {}) {
  // The no-storage list is read beside the model list. Not read = the last answer stands, and a
  // model without one is "could not be checked": never offered as checked, never called unsafe.
  const hostsRead = fetchNoStorageHosts({
    fetchImpl: opts.fetchImpl || null, ...(opts.baseUrl ? { baseUrl: opts.baseUrl } : {}), signal: opts.signal || null,
    ...(Number.isFinite(opts.timeoutMs) ? { timeoutMs: opts.timeoutMs } : {}),
  }).then(noStorageHosts, (err) => { console.error(`[llm] OpenRouter's no-storage list could not be read: ${scrubPaths(String((err && err.message) || err))}`); return null; });
  const records = await fetchOpenRouterCatalogue({
    fetchImpl: opts.fetchImpl || null,
    ...(opts.baseUrl ? { baseUrl: opts.baseUrl } : {}),
    signal: opts.signal || null,
    ...(Number.isFinite(opts.timeoutMs) ? { timeoutMs: opts.timeoutMs } : {}),
  });

  if (!Array.isArray(records) || records.length === 0) {
    const e = new Error(
      'OpenRouter returned no models. Nothing was changed — your existing model list is untouched. ' +
      'This usually means a temporary problem at OpenRouter; try again in a moment.',
    );
    e.code = 'OPENROUTER_EMPTY_CATALOGUE';
    throw e;
  }

  // ── THE CLOCK IS INJECTED HERE, AT THE IMPURE BOUNDARY ────────────────────
  // `openrouter-eligibility.js` is deliberately pure: it may not call
  // `Date.now()`, so with no `opts.now` it cannot evaluate `expiration_date` and
  // ABSTAINS rather than rejecting. Measured on the live catalogue: 194 eligible
  // with no clock, 193 with one — and the single differing model expires three
  // days after this was written. Shipping a model that dies inside this
  // release's own lifetime is precisely what v3.15.0 rejected another model for.
  //
  // This function already touches the network, so it is the right place for the
  // wall clock; `opts.now` stays overridable so a suite can pin a date without
  // the module ever reading a clock itself.
  const eligibilityOpts = { ...(opts.eligibility || {}) };
  if (eligibilityOpts.now === undefined) eligibilityOpts.now = new Date();

  // Throws OPENROUTER_NO_ELIGIBILITY rather than admitting an unfiltered list.
  const built = buildOpenRouterCatalogue(records, { eligibility: eligibilityOpts });

  // ── A TYPO IN AN OPTION NAME MUST FAIL LOUDLY, NOT DEGRADE ────────────────
  // Options are passed by STRING NAME, and the module's author has already been
  // bitten twice by that: a misspelt `contextField` silently selected the
  // OPTIMISTIC field instead of erroring, and a malformed `expiration_date`
  // raised zero risk flags — indistinguishable from the field being absent. So
  // the one option this path depends on is verified to have LANDED, by reading
  // the module's own report rather than by trusting that we spelt it right.
  // Refusing is the fail-safe direction: an unevaluated expiry ships models
  // that are about to die, and "we could not check" must never be served as
  // "we checked".
  if (built.clockSupplied !== true) {
    const e = new Error(
      'The model catalogue could not be checked for expiring models, so nothing was changed. ' +
      'Your existing model list is untouched. This is a bug in The Curator, not a problem with OpenRouter — ' +
      'please report it.',
    );
    e.code = 'OPENROUTER_EXPIRY_UNEVALUATED';
    throw e;
  }

  const hosts = await hostsRead;
  if (opts.signal && opts.signal.aborted) throw makeAbortError();
  const recordById = new Map(records.filter((r) => r && typeof r.id === 'string').map((r) => [r.id, r]));
  const priceBefore = new Map([..._openrouterCatalogue, ...OFFERABLE_MODELS.openrouter].map((e) => [e.id, getModelPrice(e.id)]));
  const specById = new Map(built.specs.map((x) => [x.id, x]));
  const facts = {};
  for (const id of new Set([...specById.keys(), ...OFFERABLE_MODELS.openrouter.map((e) => e.id)])) {
    const rec = recordById.get(id); const spec = specById.get(id) || {};
    if (!rec) continue;
    const host = hosts ? hosts.get(id) || null : null;
    const last = openRouterFacts(id) || {};
    const mods = rec.architecture && rec.architecture.output_modalities;
    facts[id] = {
      version: typeof rec.canonical_slug === 'string' ? rec.canonical_slug : null,
      textOnly: Array.isArray(mods) ? mods.length === 1 && mods[0] === 'text' : null,
      noStorage: hosts ? !!host : (typeof last.noStorage === 'boolean' ? last.noStorage : null),
      context: host ? host.context : (hosts ? null : last.context || null),
      hostPrice: host ? host.price : (hosts ? null : last.hostPrice || null),
      tiered: spec.tiered === true || (host ? host.tiered : last.tiered === true),
      endsOn: (built.endsOn && built.endsOn[id]) || null,
      createdUnixSec: Number.isFinite(rec.created) ? rec.created : null,
    };
    // The price a no-storage host really asks, when it is higher than the listed one: that is the
    // price shown and the ceiling sent (openrouter-hosts.js).
    if (facts[id].hostPrice && spec.price) spec.price = ceilingPrice(spec.price, { price: facts[id].hostPrice });
  }
  const { admitted, refused: admissionRefused, superseded } = setOpenRouterCatalogue(built.specs);
  const syncedAt = new Date().toISOString();
  _openrouterCatalogueSyncedAt = syncedAt;
  _openrouterCatalogueSource = 'network';
  _openrouterCatalogueFunnel = Array.isArray(built.funnel) ? built.funnel : null;

  // ── THE RAW LISTING, RECORDED ONLY ONCE THE SYNC HAS SUCCEEDED ────────────
  // Every id the provider published, before eligibility and before the
  // static-supersede pass — the only set from which "the provider has removed
  // our pinned model" can be read (see recordLiveModelListing). Taken HERE,
  // after the two refusal gates above, so the promise that a failed sync
  // changes nothing observable stays exactly true.
  const listedIds = records
    .filter(r => r && typeof r.id === 'string' && r.id.length > 0)
    .map(r => r.id);
  recordLiveModelListing('openrouter', listedIds, { checkedAt: syncedAt, source: 'network' });

  // ── THE LIVE PRICE OF EVERY HAND-PRICED ID, FROM THE SAME RECORDS ─────────
  // v3.72.1 (truth audit F3): read from the RAW records, not from `built.specs`
  // — a hand-listed id is dropped from the specs as `superseded` (and may be
  // cut by eligibility), which is exactly how this figure used to be lost.
  const staticLivePrices = {};
  for (const r of records) {
    if (!r || typeof r.id !== 'string' || !Object.hasOwn(MODEL_PRICES_USD_PER_MTOK, r.id)) continue;
    const price = liveStaticPriceFromRecord(r);
    if (price) staticLivePrices[r.id] = ceilingPrice(price, facts[r.id] && facts[r.id].hostPrice ? { price: facts[r.id].hostPrice } : null);
  }
  recordLiveStaticPrices(staticLivePrices, { listedAt: syncedAt, source: 'network' });

  // Persist the SPECS, not the built entries: entries carry price GETTERS that
  // JSON.stringify would flatten into today's number, freezing a promotional
  // price past its expiry. Specs are plain data and are re-admitted through the
  // same factory on the way back in.
  // Nothing to compare with on the first list that carries the checks: no rise is claimed.
  const raises = Object.keys(_orFacts).length ? raisesAfter(priceBefore, Object.keys(facts), syncedAt) : {};
  setOpenRouterFacts(facts, built.dropped, raises);
  const persisted = persistOpenRouterCatalogue(built.specs, syncedAt, built.funnel, listedIds, staticLivePrices, { facts, dropped: built.dropped || {}, raises });

  return {
    syncedAt,
    total: built.total,
    eligible: built.eligible,
    admitted,
    // ONE NUMBER, ONE MEANING: of the models that PASSED eligibility, how many
    // failed to become an offer — whether at the mapper or at admission. It is
    // deliberately not "everything the funnel dropped": those losses are already
    // attributed, rule by rule, in `funnel`, and adding them here would double-
    // count them on screen.
    refused: built.mapperRefused + admissionRefused,
    // Models the provider lists that we have ALREADY hand-measured. Not a
    // refusal and not a loss — the better entry is already on offer.
    superseded,
    persisted,
    funnel: built.funnel,
  };
}

// ── THE THIRD LANE: LOCALLY-QUALIFIED MODELS ─────────────────────────────────
//
// There are now three answers to "may this model build the user's wiki", not
// two, and keeping them three is the whole design:
//
//   HAND-MEASURED  `suitability !== 'chat-only'` on a static-table entry. We
//                  measured it, across documents and against siblings, and a
//                  human wrote the verdict. Unchanged by this release.
//
//   CHAT-ONLY      Everything admitted at runtime from the provider catalogue,
//                  plus hand-measured entries we found unfit. Unchanged.
//
//   LOCALLY        A catalogue entry the USER measured against THEIR OWN wiki,
//   QUALIFIED      nine times, with no defect observed. New here.
//
// ── WHY A SEPARATE DISJUNCT AND NOT A WIDER `suitability` TEST ──────────────
// Widening `suitability !== 'chat-only'` — or letting a qualification rewrite
// `suitability` on the entry — would defeat the two layers that exist to stop a
// FETCHED entry reaching the build lane (`defineOfferableModel`'s `opts.dynamic`
// refusal, and `setOpenRouterCatalogue`'s post-build re-check). Those layers are
// the release-defining guarantee of v3.15.0 and they are untouched here: nothing
// in `_openrouterCatalogue` can still make `entry.suitability !== 'chat-only'`
// true. This adds a SECOND, independent reason, sourced from evidence the user
// paid for, and leaves the first exactly as strict as it was.
//
// It also keeps the two claims DISTINGUISHABLE ON SCREEN, which is the deeper
// reason. `suitability` is serialised onto the wire and rendered as a badge. If
// a user-probed model carried `'general'` it would badge IDENTICALLY to a
// hand-measured one, collapsing "we measured this across many documents and
// models" into "you ran nine of these last Tuesday". Those are different
// epistemic claims and the UI must never state them the same way.
//
// ── WHAT MAY BE LOCALLY QUALIFIED, AND WHAT MAY NOT ────────────────────────
// Only an OpenRouter entry that WE HAVE NEVER MEASURED (`jsonRaw === null`,
// llm.js's own documented marker for "not measured here"). A local run must not
// be able to override our own NEGATIVE finding: `gemini-3.5-flash-lite` is
// chat-only with `jsonRaw: false` because nine live runs against the real
// outline prompt produced JSON neither the parser nor the repair pass could fix
// in 2 of them. A user who happens to get nine clean runs on their own wiki has
// not refuted that; they have sampled the other 78%. So a measured-bad model
// stays chat-only whatever any local record says.
const OPENROUTER_QUALIFICATIONS_FILENAME = '.openrouter-qualifications.json';

/**
 * modelId -> record. Populated by `recordLocalQualification` (a completed run)
 * and by `restoreLocalQualifications` (boot). Empty by default, so the default
 * state of this module is "no model is locally qualified", which is what makes a
 * partially-wired feature harmless.
 */
let _localQualifications = new Map();

function localQualificationsPath() {
  // Resolved PER CALL, never snapshotted at module load — v3.1.0's source-guard
  // rule, because a snapshot makes every test override import-order dependent.
  return userDataPath(OPENROUTER_QUALIFICATIONS_FILENAME);
}

/**
 * Structural validation of a record read from disk or handed in.
 *
 * `isPassingRecord` (openrouter-qualify.js) owns whether the EVIDENCE is good
 * enough. This owns whether the OBJECT is a record at all, so a truncated write
 * or a hand-edited file degrades to "not qualified" rather than to a throw at
 * boot or a TypeError inside a predicate. Deliberately two functions: the
 * evidence rule is a measurement question and belongs with the measurer; the
 * shape rule is a persistence question and belongs here.
 */
function isRecordShaped(r) {
  return !!r && typeof r === 'object'
    && typeof r.modelId === 'string' && r.modelId.length > 0
    && typeof r.domain === 'string' && r.domain.length > 0
    && typeof r.measuredAt === 'string' && r.measuredAt.length > 0
    && !!r.counts && typeof r.counts === 'object';
}

function persistLocalQualifications() {
  try {
    const records = [..._localQualifications.values()];
    writeFileAtomicSync(
      localQualificationsPath(),
      JSON.stringify({ version: 1, records }, null, 0),
      'utf8',
    );
    return true;
  } catch (err) {
    // stderr, never stdout — this module is imported by the MCP child process,
    // which reserves stdout for JSON-RPC frames (v2.5.3).
    // Same shape, same reason as the catalogue sidecar above: a raw `fs` error
    // carries the absolute path of a file under the user's home directory.
    console.error(`[llm] could not persist local model qualifications: ${scrubPaths(String((err && err.message) || err))}`);
    return false;
  }
}

/**
 * Store the outcome of one completed qualification run.
 *
 * ONE RECORD PER MODEL — a re-run REPLACES its predecessor rather than
 * accumulating, because the newer measurement is the one that describes the
 * current routing. Keeping both and taking the best would let a user re-roll a
 * failing model until it passed, which is the opposite of a measurement.
 *
 * A DEFECT RECORD IS STORED TOO, and that is deliberate: `z-ai/glm-4.7` failing
 * 9 of 9 is the most valuable thing this feature can tell a user, and throwing
 * it away would invite them to pay for the same 6 minutes again next week.
 */
export function recordLocalQualification(record) {
  if (!isRecordShaped(record)) {
    return { stored: false, reason: 'not a qualification record' };
  }
  _localQualifications.set(record.modelId, record);
  const persisted = persistLocalQualifications();
  return { stored: true, persisted, modelId: record.modelId };
}

/**
 * Re-admit persisted qualifications at boot.
 *
 * Never throws: it is called at startup and a corrupt cache must not be able to
 * stop the app from starting. A malformed record is DROPPED, not repaired —
 * the file is local and hand-editable, and "we could not read it" must resolve
 * to "not qualified", which is the direction that costs the user a re-run rather
 * than a wiki built by a model nothing measured.
 */
export function restoreLocalQualifications() {
  let raw;
  try {
    raw = readFileSync(localQualificationsPath(), 'utf8');
  } catch {
    return { restored: false, reason: 'no persisted qualifications' };
  }
  let parsed = null;
  try { parsed = JSON.parse(raw); } catch {
    return { restored: false, reason: 'persisted qualifications are not valid JSON' };
  }
  if (!parsed || !Array.isArray(parsed.records)) {
    return { restored: false, reason: 'persisted qualifications have no records' };
  }
  const next = new Map();
  let dropped = 0;
  for (const r of parsed.records) {
    if (isRecordShaped(r)) next.set(r.modelId, r); else dropped++;
  }
  _localQualifications = next;
  return { restored: true, count: next.size, dropped };
}

/** The record for one model, or null. Never throws. */
export function getLocalQualification(modelId) {
  if (typeof modelId !== 'string') return null;
  // `Object.hasOwn`-equivalent by construction: a Map cannot resolve
  // `__proto__` / `constructor` through a prototype, which is the v3.0.9
  // prototype-key shape this repo has hit before.
  return _localQualifications.get(modelId) || null;
}

/** Every stored record, newest measurement irrelevant — the UI sorts. */
export function listLocalQualifications() {
  return [..._localQualifications.values()];
}

/** Test seam and Disconnect path: forget everything measured. */
export function clearLocalQualifications() {
  _localQualifications = new Map();
  return persistLocalQualifications();
}

/**
 * ── HOW MANY RUNS A LOCAL QUALIFICATION NEEDS ───────────────────────────────
 *
 * Nine. One run cannot distinguish a model that emits clean JSON from one that
 * got lucky, and the defect class this exists to catch showed up in this
 * project's own Gemini catalogue at 2-in-9 — so a single probe passes such a
 * model about 78% of the time, laundering a coin-flip into a badge.
 *
 * FEWER RUNS ARE RECORDED BUT QUALIFY NOTHING: a short record is real evidence
 * of something and is shown with its run count; it simply does not satisfy
 * `isPassingRecord`.
 */
export const QUALIFY_MIN_RUNS = 9;

/**
 * Does this record's EVIDENCE justify the build lane?
 *
 * ── WHY THIS LIVES IN llm.js AND NOT BESIDE THE MEASURER ────────────────────
 * It is part of the definition of the lane, and the lane has exactly one home.
 * The mechanical reason is also decisive: `openrouter-qualify.js` imports
 * `ingest.js` (for the real `buildOutlinePrompt` and `usablePageArray`) and
 * `ingest.js` imports THIS file, so importing the predicate the other way would
 * close a module cycle — the same architecture constraint that already forces
 * `providerCanBuild` to live in `routes/config.js` rather than in
 * `brain/config.js`. `openrouter-qualify.js` re-exports this so callers have one
 * name for it, and there is exactly one definition.
 *
 * THE DECISION RULE: any unrepairable output, any parsed-but-unusable output,
 * any outright call failure, any abort, or fewer than `QUALIFY_MIN_RUNS`
 * completed runs — refused. The asymmetry is deliberate: a false rejection costs
 * a candidate; a false acceptance ships a model that silently writes broken
 * wikis and bills the user for it.
 *
 * `repaired` IS NOT A DEFECT and is deliberately absent from the checks below.
 * `claude-haiku-4-5`, the shipping Anthropic default, fences its outline JSON
 * 3 times out of 3 — a raw parse fails on 100% of its responses and every
 * Anthropic ingest already depends on the repair path. Rejecting on `repaired`
 * would reject the model this app ships.
 *
 * EVERY FAILURE DIRECTION IS CLOSED — a malformed record, a missing count, a
 * NaN, a count hand-edited to a string, a non-object — all false. That matters
 * because the record file is local and hand-editable: structural validity is the
 * part that CAN be checked, so it is checked.
 */
export function isPassingRecord(record) {
  if (!record || typeof record !== 'object') return false;
  if (record.outcome !== 'NO_DEFECT_FOUND') return false;
  if (!Number.isFinite(record.runsCompleted) || record.runsCompleted < QUALIFY_MIN_RUNS) return false;
  const c = record.counts;
  if (!c || typeof c !== 'object') return false;
  for (const k of ['unrepairable', 'unusable', 'failed']) {
    if (!Object.hasOwn(c, k)) return false;
    if (!Number.isFinite(c[k]) || c[k] !== 0) return false;
  }
  if (record.aborted) return false;
  if (record.cancelled) return false;
  if (typeof record.modelId !== 'string' || !record.modelId) return false;
  if (typeof record.domain !== 'string' || !record.domain) return false;
  if (typeof record.measuredAt !== 'string' || !record.measuredAt) return false;
  return true;
}

/**
 * ── THE THIRD LANE PREDICATE ────────────────────────────────────────────────
 *
 * Every clause is a REFUSAL, and each closes a different hole:
 *
 *  1. OpenRouter only. The other providers' catalogues are hand-typed and
 *     complete; there is no "never measured here" entry to qualify.
 *  2. The id must be OFFERABLE RIGHT NOW. This is the invalidation rule, and it
 *     is a LIVE CHECK rather than a prune: a model that has left the eligible
 *     catalogue stops granting the lane the instant it leaves, with no cleanup
 *     step that could be skipped. Deliberately NOT implemented by deleting the
 *     record — a qualification cost the user real money and up to an hour, and
 *     destroying that evidence because a catalogue fetch came back short would
 *     be unrecoverable. The record survives and is shown as void.
 *  3. The entry must still be `chat-only`. If a model is ever hand-measured into
 *     the build lane, that verdict governs and this predicate is not consulted.
 *  4. `jsonRaw === null` — WE have never measured it. A local run may fill a
 *     gap in our knowledge; it may not overturn a negative finding of ours.
 *  5. The record must be structurally sound AND show no defect over at least
 *     `QUALIFY_MIN_RUNS` runs (`isPassingRecord`).
 *
 * FAILS CLOSED at every step, so the cost of any doubt is that the user spends
 * less than they asked for — the same direction as `applyModelOverride`.
 */
export function isLocallyQualified(provider, modelId) {
  if (provider !== 'openrouter') return false;
  if (typeof modelId !== 'string' || !modelId) return false;
  const record = _localQualifications.get(modelId);
  if (!record) return false;
  const entry = findOfferableModel(provider, modelId);
  if (entry === null) return false;                       // no longer eligible
  if (entry.suitability !== 'chat-only') return false;    // hand-measured wins
  if (entry.jsonRaw !== null) return false;               // we measured it ourselves
  // v4.24.0: the maker changed the model since that test (both versions known): not tested any more.
  const versionNow = openRouterFacts(modelId)?.version || null;
  if (record.version && versionNow && record.version !== versionNow) return false;
  if (buildFailure(modelId, versionNow)) return false;    // our own test failed on it
  return isPassingRecord(record);
}

/**
 * ── THE DERIVED OFFER LIST, MEMOISED ON ITS INPUTS' IDENTITY ────────────────
 *
 * WHY. `listOfferableModels` is the documented accessor, and three predicates
 * (`isOfferableModel`, `isBuildLaneModel`, `measurementProvenance`, plus
 * `isLocallyQualified` through the first) resolve through it, so a screen that
 * asks a question PER ROW asks this PER ROW. Measured on an isolated install
 * with the real persisted catalogue (198 offers): ONE
 * `GET /api/config/api-keys` drove **660** calls at **0.389 ms** each — the
 * merge re-spreads, re-sorts and re-freezes ~198 entries every time — and the
 * handler body took **242 ms** for a 180 KB response. With no key configured
 * the same endpoint answers in 0.6 ms, which is why this was invisible until a
 * three-provider install was measured.
 *
 * ── THE KEY IS CORRECT BY CONSTRUCTION, NOT BY REMEMBERING TO INVALIDATE ────
 * This function reads EXACTLY TWO inputs, and the memo is keyed on the
 * identity of both:
 *
 *   1. `OFFERABLE_MODELS` — a module `const`, `Object.freeze`d at its single
 *      declaration. There is no writer; `grep 'OFFERABLE_MODELS\s*='` returns
 *      that one line. Its identity cannot change within a process.
 *   2. `_openrouterCatalogue` — ONE writer, `setOpenRouterCatalogue`, which
 *      assigns a FRESH `Object.freeze([...])` on every call (the comment at
 *      that assignment already states it is the only writer, and the entry
 *      points that reach it — `syncOpenRouterCatalogue` after a network fetch,
 *      `restoreOpenRouterCatalogue` at boot, and a direct test teardown —
 *      all funnel through it). So a catalogue change is ALWAYS an identity
 *      change, and `_memoCatalogue !== _openrouterCatalogue` cannot miss one.
 *
 * WHAT IS DELIBERATELY *NOT* MEMOISED, and why that is the whole safety
 * argument: `_localQualifications` (written by `recordLocalQualification`,
 * `restoreLocalQualifications` and `clearLocalQualifications`) feeds
 * `isLocallyQualified` and therefore `isBuildLaneModel` and
 * `measurementProvenance` — but it does NOT feed this list. Those two functions
 * still recompute their verdict on every call; only the MEMBERSHIP lookup under
 * them is cached. A qualify run that persists a verdict is visible on the very
 * next read with no invalidation step, because there is nothing to invalidate.
 * Config (the build-model pin, the active provider) does not reach this
 * function at all — the ROUTE key-gates the list it serialises, downstream.
 *
 * Gemini and Anthropic do not read the catalogue, so keying their index on it
 * is over-conservative: a sync rebuilds two ~3-entry Maps for nothing. That is
 * one rule instead of two, and it errs toward extra work rather than toward a
 * stale answer.
 *
 * The cached array is the SAME FROZEN OBJECT on every hit — callers must not be
 * able to mutate what the next caller sees. `Object.freeze` is shallow, but the
 * entries were already shared and frozen before this memo existed
 * (`defineOfferableModel` freezes each one), so nothing new is exposed.
 */
let _offerMemoCatalogue = null;          // the `_openrouterCatalogue` the per-provider memo describes
const _offerMemo = new Map();            // provider -> { list, index }
let _offerMemoDynamicSet = null;         // Set of the entries that came from the catalogue
let _offerMemoDynamicCatalogue = null;   // …and the catalogue THAT Set describes (see dynamicEntrySet)

const EMPTY_OFFERS = Object.freeze([]);

function offerMemoFor(provider) {
  if (_offerMemoCatalogue !== _openrouterCatalogue) {
    _offerMemo.clear();
    _offerMemoCatalogue = _openrouterCatalogue;
  }
  const hit = _offerMemo.get(provider);
  if (hit) return hit;
  const built = { list: buildOfferableList(provider), index: new Map() };
  // FIRST OCCURRENCE WINS, byte-for-byte what the `.find(e => e.id === id)`
  // this replaced returned. Duplicate ids are refused at admission, so the
  // distinction is unobservable today — which is exactly why it is preserved
  // deliberately rather than left to chance.
  for (const e of built.list) {
    if (e && typeof e.id === 'string' && !built.index.has(e.id)) built.index.set(e.id, e);
  }
  _offerMemo.set(provider, built);
  return built;
}

/**
 * Entries that came from the fetched catalogue, as a Set — see
 * `measurementProvenance`, which used to `includes()` its way down ~193
 * entries to answer "did we measure this, or did a fetch hand it to us".
 *
 * ── IT CARRIES ITS OWN KEY, AND THAT WAS FOUND BY A MUTATION ────────────────
 * The first version reused `_offerMemoCatalogue` and called `offerMemoFor`
 * first, on the reasoning that there should be ONE invalidation rule. Deleting
 * its identity check left the suite GREEN: every caller reaches
 * `findOfferableModel` before it, which turns the memo over and nulls the set,
 * so the clause could not fail and was not a guard at all — it only looked like
 * one. Keying it independently makes the staleness this Set could have real,
 * and therefore provable (M7 in the mutation set).
 */
function dynamicEntrySet() {
  if (_offerMemoDynamicCatalogue !== _openrouterCatalogue) {
    _offerMemoDynamicSet = new Set(_openrouterCatalogue);
    _offerMemoDynamicCatalogue = _openrouterCatalogue;
  }
  return _offerMemoDynamicSet;
}

/** The uncached derivation. Called once per (provider, catalogue) by the memo. */
function buildOfferableList(provider) {
  const stat = OFFERABLE_MODELS[provider] || EMPTY_OFFERS;
  if (provider !== 'openrouter') return stat;
  if (_openrouterCatalogue.length === 0) return stat;
  // ── THE MERGE IS THE ONLY PLACE THE ORDER CAN BE ESTABLISHED ─────────────
  // This used to be a bare `[...stat, ...dynamic]`. Both halves are internally
  // cheapest-first — the static table is hand-ordered and asserted so; the
  // dynamic half arrives in OpenRouter's own arbitrary API order — but a
  // concatenation of two ordered lists is NOT ordered. After a sync, ~190
  // entries sat after the static three in provider order, so `renderModelPicker`'s
  // "cheapest-first, asserted upstream" became false and its `cheapest` badge,
  // computed as INDEX 0, was correct only by the accident that index 0 happened
  // to be a free entry. A `cheapest` badge on a model that is not cheapest is a
  // false statement on a SPENDING surface.
  //
  // SORTED HERE, NOT AT ADMISSION, and that is forced rather than preferred:
  // `setOpenRouterCatalogue` only ever sees the DYNAMIC half, so sorting there
  // cannot order the merged list — it would leave the same defect and add a
  // second sort to keep in step with this one, which is the v3.2.0
  // two-hand-maintained-copies shape. This function is the documented accessor
  // every consumer reads, so ordering here makes an unsorted list unobservable.
  return Object.freeze([...stat, ..._openrouterCatalogue].sort(compareOfferablePrice));
}

/**
 * The models a user may currently pick on a provider — the static table plus,
 * for OpenRouter, whatever the live catalogue admitted.
 *
 * This is the accessor every consumer should read (including the route that
 * serialises the picker), because OFFERABLE_MODELS alone is a partial view for
 * OpenRouter. Returns a frozen array, never null, so a caller can iterate
 * without a guard.
 *
 * Memoised per (provider, catalogue identity) — see `offerMemoFor` above for
 * the key and for what is deliberately left uncached. Two calls with unchanged
 * inputs return the IDENTICAL frozen array.
 */
export function listOfferableModels(provider) {
  if (!isKnownProvider(provider)) return EMPTY_OFFERS;
  return offerMemoFor(provider).list;
}

/**
 * Order two offerable entries cheapest-first for display.
 *
 * ── FREE IS A CLASS, NOT A NUMBER ────────────────────────────────────────────
 * A free entry's price is `null` BY DESIGN (membership, never `{0,0}` — a
 * truthy zero makes a budget cap inert). `null` in arithmetic coerces to 0, so
 * `a.input - b.input` on a free entry silently compares 0 and "works" — the
 * exact coercion §11 of test-chat-model.js found already sitting in a green
 * assertion, passing only because free genuinely happened to be cheapest.
 * Correct by accident is how these survive, so no `null` ever reaches a
 * subtraction here: freeness is decided by MEMBERSHIP first and the arithmetic
 * runs only between two entries that both carry numbers.
 *
 * FREE SORTS FIRST — the same answer §11 already pinned for the static table
 * ("a free model must not be listed after a paid one"), so the runtime merge and
 * the hand-typed table state one rule, not two.
 *
 * AN ENTRY THAT IS NEITHER FREE NOR PRICED SORTS LAST. `defineOfferableModel`
 * refuses to build one, so this is unreachable today; it is written down anyway
 * because the fail-safe direction on a spend surface is that an entry we cannot
 * price must never be badged the cheapest thing on offer.
 *
 * Compared on the price billed TODAY (`input`/`output` are getters that resolve
 * a live promotion), because that is the number rendered beside the badge.
 */
// EXPORTED since v3.45.0 so `GET /api/config/api-keys` can compute its
// "cheapest measured" line with THIS comparator rather than a second one. The
// route needs a cross-provider minimum, and the alternative — a `<` on
// `.input` at the route — is precisely the coercion this function's docblock
// was written about (a free entry's `null` compares as 0 and "works"). One
// comparator, one answer, wherever the question is asked.
export function compareOfferablePrice(a, b) {
  const rank = (e) => (e.free === true ? 0 : (typeof e.input === 'number' ? 1 : 2));
  const ra = rank(a), rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (ra !== 1) return 0;                  // free-vs-free / unpriced-vs-unpriced: stable
  if (a.input !== b.input) return a.input - b.input;
  const ao = typeof a.output === 'number' ? a.output : 0;
  const bo = typeof b.output === 'number' ? b.output : 0;
  return ao - bo;
}

/**
 * Is this exact model id one the user is allowed to select on this provider?
 *
 * THE ALLOW-LIST LIVES HERE AND IS APPLIED IN getProviderInfo(), the single
 * producer of the model string both SDKs receive — NOT at a route. There are
 * seven other entry points into generateText (ingest, compile, chat, query,
 * health-ai, shared-brain, diagnostics), so validating at one route would leave
 * the rest open and create a second hand-maintained copy of the guard, which is
 * exactly what produced the v3.2.0 CRITICAL.
 *
 * ── THE PROTOTYPE-POLLUTION PROPERTY SURVIVED THE INDEX, AND THAT IS WHY IT ──
 *    IS A `Map`.
 * This used to be an array scan comparing with `===`, whose docblock argued
 * that `'__proto__'`, `'constructor'` and `'toString'` were structurally unable
 * to resolve because "there is no object indexed by the caller's string at any
 * point" (the v3.0.9 normalizeResponseStyle bug shape). The scan is now an
 * index, because 660 of these ran per Providers-page load — but a `Map` has NO
 * prototype chain to walk: `map.get('__proto__')` is `undefined` unless an
 * entry whose `id` is literally the string `'__proto__'` was admitted, which
 * `defineOfferableModel` would have had to build. A PLAIN OBJECT here WOULD
 * reopen v3.0.9 and must never be substituted. Asserted in
 * `test-offer-list-memo.js`.
 */
function findOfferableModel(provider, modelId) {
  if (!isKnownProvider(provider)) return null;
  if (typeof modelId !== 'string' || modelId.length === 0) return null;
  return offerMemoFor(provider).index.get(modelId) || null;
}

export function isOfferableModel(provider, modelId) {
  return findOfferableModel(provider, modelId) !== null;
}

/**
 * ── THE BUILD LANE ───────────────────────────────────────────────────────────
 *
 * May this model serve ingest, Wiki Health and Compile — the features that
 * WRITE the wiki?
 *
 * THE BUG THIS CLOSES. `suitability: 'chat-only'` has existed since the
 * multi-model work and was read in exactly three places, all of them BADGE
 * RENDERING. Nothing enforced it. `POST /api/config/api-keys/model` gated on
 * `isOfferableModel` plus a saved key and nothing else — so a user could pin
 * `gemini-3.5-flash-lite` as their BUILD model and the app would let them,
 * while the picker sat there displaying "not recommended for ingest" beside the
 * choice it had just accepted. That model emits JSON that neither JSON.parse
 * nor jsonrepair can fix in 2 of 9 live runs against the real ingest outline
 * prompt. A label the code does not honour is worse than no label: it tells the
 * user a decision was checked when it was not.
 *
 * The verdict derives from `suitability` and nothing else, so there is exactly
 * one place a model's lane is decided. `defineOfferableModel` refuses to admit
 * a tiered-price model as anything but 'chat-only', which is how the pricing
 * hazard reaches this predicate without giving it a second meaning.
 *
 * FAILS CLOSED: an unknown provider, an unknown id, or an id we do not offer
 * all return false. The caller's response to false is to fall back to the
 * provider default (see applyModelOverride) — never to throw — so the cost of a
 * false negative is spending LESS than the user asked for.
 */
export function isBuildLaneModel(provider, modelId) {
  // Shares findOfferableModel with isOfferableModel deliberately: the allow-list
  // must have exactly ONE scan. A second `listOfferableModels(...).find(...)`
  // here would be a hand-maintained copy of the membership test — the v3.2.0
  // CRITICAL's shape, and there is a standing offline guard against it.
  const entry = findOfferableModel(provider, modelId);
  if (entry === null) return false;
  // v4.24.0 (money audit F5): a name its maker answers with another model may build only when THAT model may.
  const served = servedAs(modelId);
  if (served !== modelId) return resultRecord(served)?.nowServes ? false : isBuildLaneModel(provider, served);
  // CLAUSE 1 — the hand-measured lane, BYTE-UNCHANGED. This test is deliberately
  // NOT widened: `suitability !== 'chat-only'` still means exactly what it meant
  // before, and the two layers that stop a FETCHED entry ever satisfying it
  // (defineOfferableModel's `opts.dynamic` refusal and setOpenRouterCatalogue's
  // post-build re-check) are untouched and still independently provable.
  if (entry.suitability !== 'chat-only') return true;
  // v4.24.0: our own full test, shipped with the app, on exactly this version.
  if (shippedBuildPass(modelId, openRouterFacts(modelId)?.version || null)) return true;
  // CLAUSE 2 — the third lane, a SEPARATE reason sourced from evidence the user
  // paid for on their own wiki. Kept as its own disjunct precisely so that
  // widening one can never silently widen the other, and so the two claims stay
  // distinguishable on screen: a locally-qualified model still reports
  // `suitability: 'chat-only'` on the wire, and the UI badges it as measured by
  // the user rather than by us. See isLocallyQualified for what it refuses.
  return isLocallyQualified(provider, modelId);
}

// ─────────────────────────────────────────────────────────────────────────────
// THE HAND-TYPED TABLES ARE HELD TO THE SAME RULES AS THE FETCHED ONES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Models that are OFFERED or used as a fallback rung despite not satisfying an
 * eligibility rule — every one named, reasoned, and asserted by the suite.
 *
 * ── WHY A REGISTRY RATHER THAN A GAP ────────────────────────────────────────
 *
 * Until now the hand-typed tables were exempt from the filter STRUCTURALLY:
 * nothing ran them through it. That is how `ibm-granite/granite-4.0-h-micro`
 * came to be the app's sole OpenRouter fallback rung while failing the app's own
 * context floor — a rung picks FOR the user, silently, on the day their model
 * dies. The gap was invisible precisely because it was structural.
 *
 * An exemption is now a DECISION someone wrote down, with the rule it waives and
 * the evidence that justifies waiving it. `auditStaticOffers` fails on any
 * shortfall that is not listed here, so adding a model that falls short of a
 * rule means either fixing the model or defending it in this object.
 *
 * ── EMPTY SINCE 2026-11-07: Granite, the one entry, was withdrawn by OpenRouter ──
 * The defence of that entry is kept below as the record of how a waiver is argued.
 *
 * ── THE ONE ENTRY, AND WHY IT WAS DEFENSIBLE ────────────────────────────────
 *
 * The build floor (131,072) is DERIVED as the measured requirement (~109,576
 * tokens: an 85,000-token outline prompt plus the 24,576-token output budget)
 * plus ~19.6% headroom, rounded up to the catalogue's own tier boundary. It is a
 * PROXY, and its job is to keep out models nobody has run the real prompt
 * through.
 *
 * granite-4.0-h-micro is not one of those. It was measured against this repo's
 * real `buildOutlinePrompt`, nine times, and returned raw-parseable JSON in 9 of
 * 9 with no hidden reasoning tokens. Its published 131,000 clears the MEASURED
 * requirement by 21,424 tokens — 19.6% headroom, the same headroom the floor
 * itself encodes — and falls 72 tokens short of the rounded boundary. Direct
 * evidence from the actual workload outranks a proxy for the absence of it.
 *
 * The alternative was to lower the floor to 131,000 so this model passes, and
 * that is exactly what must not happen: a threshold reverse-engineered to admit
 * one favourite is no longer a derivation of anything, and the next reader
 * cannot tell which. The floor keeps its derivation; the model keeps its
 * measurement; the disagreement between them is written here.
 *
 * SCOPE IS ONE RULE AND ONE LANE. This waives `context_window` for the BUILD
 * lane on this id and nothing else — it does not make the model exempt from
 * JSON, price or alias rules, and it does not exempt any other model.
 */
export const STATIC_ELIGIBILITY_EXEMPTIONS = Object.freeze({
});

/**
 * Run every HAND-TYPED offer and every fallback rung through the eligibility
 * rules, and report anything that falls short without a named exemption.
 *
 * ── WHAT "FALLS SHORT" MEANS HERE, PRECISELY ────────────────────────────────
 *
 *   `pass`            the entry clears every rule `checkStaticEntry` can apply
 *                     (see that function for which four, and why the other four
 *                     cannot be applied to a hand-typed entry honestly).
 *   `buildClaimed`    the entry's `suitability` admits it to the build lane —
 *                     i.e. the app will let a user pin it to run ingest, Health
 *                     and Compile. Read from the STATIC table only: a local
 *                     qualification is per-installation and cannot be audited
 *                     from here.
 *   `buildSupported`  its published context clears the BUILD floor.
 *
 * A claim without support is the defect this exists to find: a model the app
 * will happily run the 109,576-token ingest prompt through, on a window we have
 * published as too small for it. Everything else is reported as data.
 *
 * FALLBACK RUNGS ARE AUDITED AS BUILD-LANE MODELS whatever their suitability,
 * because a rung substitutes for the model that was ALREADY RUNNING — which may
 * be an ingest — and the user is never asked. Every rung must also be an
 * offerable static entry; a rung nobody could have picked is a model we have
 * never held to any of this.
 *
 * PURE AND SIDE-EFFECT FREE: reads the frozen tables, calls a pure module, and
 * returns a report. It is called by the suite and may be called by diagnostics;
 * nothing in the request path depends on it.
 *
 * THROWS if the eligibility module is unavailable. Every other consumer of that
 * module degrades gracefully because the app must keep working; this one is an
 * AUDIT, and an audit that quietly reports "nothing wrong" because it could not
 * run is worse than no audit at all.
 *
 * @param {object} [opts] passed through to `checkStaticEntry` (lets a suite
 *   drive a different floor to prove the audit can actually fail).
 */
export function auditStaticOffers(opts) {
  const check = eligibilityModule && eligibilityModule.checkStaticEntry;
  if (typeof check !== 'function') {
    throw new Error(
      '[llm] auditStaticOffers cannot run: openrouter-eligibility.js does not export checkStaticEntry. ' +
      'This is an audit — reporting "no findings" without having checked would be a false clean bill.',
    );
  }

  // TEST-ONLY SEAM, defaulted to the real registry and null in production — the
  // same shape and rationale as `compile.js`'s `opts.generateText`. It exists
  // because `exemptionsUnused` is UNFALSIFIABLE against the shipped registry:
  // there is currently exactly one exemption and it is used, so a mutation
  // deleting the whole detector still reports the same empty array. A guard that
  // no reachable input can exercise is a guard nobody can prove.
  const exemptions = (opts && opts.exemptions && typeof opts.exemptions === 'object')
    ? opts.exemptions : STATIC_ELIGIBILITY_EXEMPTIONS;

  const rows = [];
  const seen = new Map();
  for (const provider of KNOWN_PROVIDERS) {
    // The STATIC table, deliberately, not listOfferableModels(): fetched entries
    // have already been through the full filter on the way in, and re-auditing
    // them here would report the live catalogue's shape as a defect in a
    // hand-typed table.
    for (const entry of (OFFERABLE_MODELS[provider] || [])) {
      const verdict = check(entry, opts);
      const exemption = Object.hasOwn(exemptions, entry.id) ? exemptions[entry.id] : null;
      const buildClaimed = entry.suitability !== 'chat-only';
      const row = {
        provider,
        id: entry.id,
        kind: 'offer',
        pass: verdict.pass,
        lanes: verdict.lanes,
        buildClaimed,
        buildSupported: verdict.lanes.build === true,
        contextLength: entry.contextLength ?? null,
        exemption,
        reasons: verdict.reasons,
      };
      row.ok = verdict.pass && (!buildClaimed || row.buildSupported || exemption !== null);
      rows.push(row);
      seen.set(`${provider}:${entry.id}`, row);
    }
  }

  const rungs = [];
  for (const provider of KNOWN_PROVIDERS) {
    for (const modelId of (FALLBACK_CHAINS[provider] || [])) {
      const row = seen.get(`${provider}:${modelId}`) || null;
      const exemption = Object.hasOwn(exemptions, modelId) ? exemptions[modelId] : null;
      rungs.push({
        provider,
        id: modelId,
        kind: 'rung',
        // A rung that is not an offerable entry has never been through any of
        // this — reported as its own failure rather than skipped.
        offered: row !== null,
        pass: row ? row.pass : false,
        lanes: row ? row.lanes : { chat: false, build: false },
        buildSupported: row ? row.buildSupported : false,
        exemption,
        ok: row !== null && row.pass && (row.buildSupported || exemption !== null),
        reasons: row ? row.reasons : [],
      });
    }
  }

  const failures = [...rows, ...rungs].filter(r => !r.ok);
  return {
    offers: rows,
    rungs,
    failures,
    // Deduped by id: one model can appear twice (as an offer AND as a rung) and
    // that is ONE waiver being relied on, not two.
    exemptionsUsed: [...new Set([...rows, ...rungs].filter(r => r.exemption !== null).map(r => r.id))],
    // Exemptions listed but not needed by anything. A stale waiver is not
    // harmless: it is a standing permission for a rule to be broken by whatever
    // takes that id next.
    exemptionsUnused: Object.keys(exemptions)
      .filter(id => ![...rows, ...rungs].some(r => r.id === id && r.exemption !== null)),
  };
}

/**
 * Compare what the user CONFIGURED against what they are actually being billed
 * for right now. Three states, because two would force us to lie:
 *
 *   'costlier' — confirmed higher on input and/or output. Warn plainly. This
 *                INCLUDES a free model falling back onto a priced one, which is
 *                the biggest jump available (see the free branch below).
 *   'similar'  — confirmed same-or-cheaper. Say nothing about cost. Reached by
 *                free -> free and by paid -> free; the word means
 *                same-or-cheaper, not equal.
 *   'unknown'  — at least one id has NO KNOWN PRICE POSTURE: not priced, and not
 *                free either. NEVER imply parity here: any fallback means the
 *                user is off the model they chose, so the honest line is
 *                "pricing may differ", not silence. A FREE model does not land
 *                here — free is a price we know exactly, and filing it under
 *                "no price" is what this function used to do.
 *
 * @returns {'costlier'|'similar'|'unknown'}
 */
export function compareModelCost(requestedModel, usingModel) {
  // ── FREE IS A KNOWN PRICE, NOT A MISSING ONE ──────────────────────────────
  // `getModelPrice()` returns null for a free model BY DESIGN (see FREE_MODELS:
  // a free model is recorded by MEMBERSHIP, never as `{input:0,output:0}`), so
  // the `!a || !b` test below read that null as "we have no idea" and answered
  // 'unknown'. MEASURED: `compareModelCost('minimax/minimax-m3:free',
  // 'claude-haiku-4-5')` returned **'unknown'**, which renders as "pricing for
  // this model is not known here" — on a fallback from a model that bills $0.00
  // to one that bills real money. That is the LARGEST cost transition the app
  // can make, both of its facts are known exactly, and the honest sentence is
  // "you were on a free model and are now being billed."
  //
  // Resolved before the price lookup, because membership is the authority over
  // any price a table might hold for a free id — the same ordering, for the same
  // reason, as `chargeForItem`'s free branch sitting ahead of its priced one.
  const aFree = isFreeModel(requestedModel);
  const bFree = isFreeModel(usingModel);
  if (aFree || bFree) {
    // free -> free: identical, and both figures are known. Nothing to warn about.
    // paid -> free: strictly cheaper, which 'similar' already means here
    //               ("confirmed same-or-cheaper", not "confirmed equal").
    // free -> paid: the transition above. Warn.
    if (bFree) return 'similar';
    return getModelPrice(usingModel) ? 'costlier' : 'unknown';
  }
  const a = getModelPrice(requestedModel);
  const priced = getModelPrice(usingModel);
  // TIERED (2026-10-08): the model a fallback lands on is compared at its UPPER
  // tier — the rate any large call would pay — so "similar" is never claimed
  // for a rung that could cost more on a big ingest. The requested side keeps
  // its lower (headline) rate: the conservative reading on both ends.
  const b = priced ? (estimateRates(usingModel, null) || priced) : null;
  if (!a || !b) return 'unknown';
  return (b.input > a.input || b.output > a.output) ? 'costlier' : 'similar';
}

/**
 * Boolean form of the 'costlier' verdict. Kept as a separate export because the
 * fallback payload carries `costlier` for backwards compatibility; new code
 * should prefer compareModelCost() so the 'unknown' state isn't collapsed into
 * a misleading `false`.
 */
export function isCostlierModel(requestedModel, usingModel) {
  return compareModelCost(requestedModel, usingModel) === 'costlier';
}

/**
 * Module-level snapshot of the most recent fallback event.
 * null when the primary model is working; populated when a fallback is in use.
 * Cleared automatically when a subsequent primary call succeeds.
 */
let _activeFallback = null;

/**
 * @returns {null | {provider: string, requestedModel: string, usingModel: string,
 *                   at: string, costTier: 'costlier'|'similar'|'unknown',
 *                   costlier: boolean}}
 *
 * `costlier` is DERIVED here (not stored on _activeFallback) so the flag always
 * reflects the current tier heuristic, and so the stored record keeps the exact
 * shape it has had since v2.4.0. It is additive: every pre-existing field is
 * returned unchanged, and `/api/config/api-keys` passes this object straight
 * through, so the frontend gets the flag with no route change.
 */
/**
 * The model that ANSWERED the last call made for `model` on `provider`: the
 * fallback rung when the chain walked away from it, otherwise `model` itself.
 * A label or estimate that names a model must name this one — the 2026-11-07
 * measurement found new keys labelled "Flash Lite 2.5" while every call was
 * answered (and billed) by Flash Lite 3.1.
 */
export function answeringModel(provider, model) {
  const fb = _activeFallback;
  if (fb && fb.provider === provider && fb.requestedModel === model
      && typeof fb.usingModel === 'string' && fb.usingModel) return fb.usingModel;
  return model;
}

export function getFallbackStatus() {
  if (!_activeFallback) return null;
  const costTier = compareModelCost(_activeFallback.requestedModel, _activeFallback.usingModel);
  return {
    ..._activeFallback,
    costTier,
    // Legacy boolean kept so anything reading `costlier` keeps working. It
    // collapses 'similar' and 'unknown' into false, which is exactly why the
    // banner drives off costTier instead.
    costlier: costTier === 'costlier',
  };
}

/**
 * ── The user's PERSISTED model choice (Settings) ─────────────────────────────
 *
 * The stored id, or null. Two gates, both load-bearing, both applied on every
 * read because a config change must take effect without a restart.
 *
 * GATE 1 — the key must be SAVED IN CONFIG, read via getApiKeys() and NEVER
 * getEffectiveKey(). This is the v3.0.13 rule and it is not cosmetic here.
 * resolveProviderDefault selects a PROVIDER off getEffectiveKey (config OR
 * .env), so a provider whose key the user Disconnected in Settings can still
 * resolve from a lingering .env key. Honouring the model they picked *before*
 * Disconnecting would be exactly the v3.0.13 bug in a new place — a setting the
 * user believes they removed still steering their spend. The write side (the
 * /api-keys/model route) gates the same config-only way, so the contract is
 * closed at both ends: you can only store a selection for a provider whose key
 * is saved, and it is only honoured while that key remains saved.
 *
 * GATE 2 — the allow-list, applied by the caller via applyModelOverride (see
 * defaultModelFor). Not re-implemented here: isOfferableModel has exactly one
 * application point and two hand-maintained copies of a guard is what produced
 * the v3.2.0 CRITICAL.
 */
function storedSelection(provider) {
  if (!isKnownProvider(provider)) return null;
  const keys = getApiKeys();
  // Explicit branches rather than an object index: this used to be a BINARY
  // ternary (`provider === 'gemini' ? gemini : anthropic`) whose "else" arm
  // silently claimed the Anthropic key for any other provider — the v3.10.1
  // credential-crossing shape.
  let savedKey = null;
  switch (provider) {
    case 'gemini':     savedKey = keys.geminiApiKey; break;
    case 'anthropic':  savedKey = keys.anthropicApiKey; break;
    case 'openrouter': savedKey = keys.openrouterApiKey; break;
    default:           savedKey = null;
  }
  if (!savedKey) return null;
  const stored = getSelectedModel(provider);
  // A pick of a RETIRED model resolves FORWARD to its successor, never down to
  // the provider default (see RETIRED_MODELS). Read-side, so it holds even
  // before migrateRetiredModelSelections has rewritten the stored value.
  return retiredModelSuccessor(provider, stored) || stored;
}

/**
 * The model a provider should DEFAULT to, with the user's stored Settings
 * choice applied.
 *
 * PRECEDENCE, and why. `envModel` is the LLM_MODEL value THIS call site would
 * have used, passed in rather than re-derived, so each site keeps its exact
 * pre-existing LLM_MODEL semantics (getDefaultModel gates LLM_MODEL on the
 * active provider; resolveProviderDefault's branches do not — a pre-existing
 * asymmetry this change deliberately does NOT "fix", because the whole safety
 * claim here is that nothing moves for a user with nothing stored).
 *
 *   per-call preferModel  >  LLM_MODEL  >  stored selection  >  DEFAULTS
 *
 * LLM_MODEL beats the stored selection because they occupy the SAME slot: both
 * reshape the provider default. LLM_MODEL is the unrestricted developer escape
 * hatch (it deliberately bypasses the allow-list); letting a Settings click
 * silently override it would remove the escape hatch and make it untestable.
 * The per-call picker still beats both, because applyModelOverride runs last in
 * getProviderInfo — that ordering is unchanged and already documented there.
 *
 * A stale or non-offerable stored id resolves to DEFAULTS[provider] — the
 * CHEAPEST model on that provider (OFFERABLE_MODELS is cheapest-first and its
 * head IS the default), so the worst case of any refusal is spending less than
 * the user asked for, never more.
 *
 * With NOTHING stored, storedSelection returns null and applyModelOverride
 * returns `defaultModel` on its first line — so this is byte-identical to the
 * pre-v3.12.x expression at every call site. That is the assertion protecting
 * every existing user, and the suite pins it explicitly.
 */
function defaultModelFor(provider, envModel) {
  if (envModel) return envModel;
  // `requireBuildLane: true` — this resolves the PROVIDER DEFAULT, which is what
  // ingest, Health and Compile run on. A stored 'chat-only' pin must not become
  // the build model just because it was allow-listed at the moment it was
  // saved; it falls back to the provider default instead. The per-call chat
  // picker (applied in getProviderInfo) passes no such flag and is unaffected.
  return applyModelOverride(provider, DEFAULTS[provider], storedSelection(provider), true);
}

/**
 * The default model id for a provider (respecting a global LLM_MODEL override
 * only for the currently-active provider, then the user's stored Settings
 * choice). Exported so the UI can display the CURRENT model per provider — when
 * we bump DEFAULTS to a newer model, the chat model selector's label updates
 * automatically with no frontend change.
 */
/** The app's own choice for a provider, whatever the person picked. */
export function appDefaultModel(provider) { return isKnownProvider(provider) ? DEFAULTS[provider] || null : null; }

export function getDefaultModel(provider) {
  if (!isKnownProvider(provider)) return null;
  // LLM_MODEL is a single global dev override tied to the active provider; only
  // surface it for that provider so we never label Gemini with a Claude id.
  const envModel = (process.env.LLM_MODEL && getActiveProvider() === provider)
    ? process.env.LLM_MODEL
    : null;
  return defaultModelFor(provider, envModel);
}

/**
 * Apply a caller's per-call MODEL choice on top of the resolved provider default,
 * enforcing the OFFERABLE_MODELS allow-list.
 *
 * REFUSAL IS A FALL-BACK, NOT A THROW, and the direction is chosen deliberately.
 * A stored selection can outlive the model it names — a user picks Opus 4.8, we
 * later pull it after a bad live probe, and their saved preference now points at
 * an id we refuse. Throwing would hard-fail every chat and every ingest for that
 * user until they noticed a picker somewhere; falling back to the provider's
 * default keeps them working. It is also the safe direction on money: a refusal
 * resolves to the CHEAPEST model on that provider, so the worst case is spending
 * less than the user asked for, never more. This mirrors normalizeChatProvider
 * (invalid provider -> null -> global) and anthropicMaxOutputTokens (unknown id
 * -> conservative cap), both of which fail toward the safe outcome rather than
 * toward an error.
 *
 * Callers who need to KNOW a refusal happened can see it directly: getProviderInfo
 * returns the model it actually resolved, so `result.model !== requested` is the
 * signal. The return shape is deliberately unchanged (no new field) because
 * `{provider, model}` is destructured at ~15 call sites across src/ and mcp/.
 */
function applyModelOverride(provider, defaultModel, preferModel, requireBuildLane = false) {
  if (preferModel === null || preferModel === undefined) return defaultModel;
  // Bounded and newline-stripped: this string is caller-supplied and this repo
  // has a recorded log-forgery finding (v3.0.1-beta.20, connection labels).
  // stderr, never stdout — llm.js is imported by the MCP child process, which
  // reserves stdout for JSON-RPC frames (v2.5.2/v3.9.1).
  const shown = String(preferModel).replace(/[\r\n]+/g, ' ').slice(0, 80);
  if (isOfferableModel(provider, preferModel)) {
    // LANE CHECK, and it is deliberately SEPARATE from the allow-list rather
    // than folded into it: `isOfferableModel` answers "may the user pick this
    // at all", which for a chat-only model is still YES. Merging the two would
    // hide a measured-good chat model from the chat picker, which is the
    // over-correction the 'chat-only' verdict exists to avoid.
    if (!requireBuildLane || isBuildLaneModel(provider, preferModel)) return preferModel;
    // v4.24.0 (owner, decisions 6 and 8): it passed a test once and the test no longer counts (the maker
    // changed it, or our newer test failed). The one in use stays until the person changes it, and its
    // line says why; moving on by itself could cost more. Nobody can CHOOSE it: that asks isBuildLaneModel.
    if (oncePassed(provider, preferModel)) return preferModel;
    console.error(
      `[llm] Refusing model "${shown}" as the ${provider} BUILD model — it is measured unfit for ` +
      `adding sources, Health or Save to wiki (suitability "chat-only"). Using "${defaultModel}" instead. ` +
      `It remains selectable for chat.`
    );
    return defaultModel;
  }
  // v4.24.0: gone, and the person has not chosen the next one. The id stays, so every screen can
  // say which model it is; callLLM refuses it before anything is sent.
  if (modelNeedsAnswer(provider, preferModel)) return preferModel;
  console.error(
    `[llm] Refusing model "${shown}" for provider "${provider}" — not in OFFERABLE_MODELS. ` +
    `Using the provider default "${defaultModel}" instead.`
  );
  return defaultModel;
}

/**
 * @param {('gemini'|'anthropic'|null)} preferProvider - optional per-call
 *   provider override (e.g. the chat model selector). Used ONLY if that
 *   provider has a usable key; otherwise falls through to the global active
 *   provider.
 * @param {(string|null)} preferModel - optional per-call MODEL override (the
 *   multi-model picker). Honoured ONLY if it is in OFFERABLE_MODELS for the
 *   resolved provider; anything else falls back to that provider's default (see
 *   applyModelOverride). It is applied LAST, so an explicit user choice also
 *   outranks the LLM_MODEL dev override — a deliberate ordering: LLM_MODEL exists
 *   to reshape the DEFAULT, and a developer who set it would be surprised to find
 *   it silently overriding a selection made in the UI.
 */
export function getProviderInfo(preferProvider = null, preferModel = null) {
  const base = resolveProviderDefault(preferProvider);
  const model = applyModelOverride(base.provider, base.model, preferModel);
  // ── THE MODEL MUST EXIST ──────────────────────────────────────────────────
  // Every provider currently carries a pinned DEFAULT, so in the shipping
  // configuration this refusal does not fire. It is not therefore decorative:
  // `resolveProviderDefault` reads a STORED per-provider selection and the
  // `LLM_MODEL` env override before falling back to `DEFAULTS`, and a provider
  // added without a default — `local`, already scaffolded — resolves to nothing
  // at all.
  //
  // ⚠ This comment used to assert that OpenRouter "deliberately does not" carry
  // a default because "it has no measured build-lane model". Both halves are
  // false: `DEFAULTS.openrouter` is 'upstage/solar-pro4', which is admitted
  // `suitability: 'general'` — the build lane — on 9 measured runs. The claim
  // dated from before those measurements landed and would have sent the next
  // reader looking for a hole that had been filled.
  //
  // This is the single producer of the model string both SDKs and the adapter
  // receive, so it is the only correct place to refuse. Failing HERE means the
  // failure is loud, free and actionable; passing a null model through would
  // put `"model": null` on the wire and turn a configuration problem into an
  // opaque provider 400 several layers away.
  //
  // The wording deliberately avoids every substring the recovery classifiers
  // key on — no "output token limit" (isOutputTokenLimit), no "not found"
  // (isModelNotFound), no 429/503/"overloaded" (is429/is503) — so this cannot
  // be mistaken for a recoverable condition, retried four times with backoff,
  // or used to walk a fallback chain.
  if (typeof model !== 'string' || model.length === 0) {
    throw new Error(
      `No model is configured for ${providerDisplayName(base.provider)}. ` +
      `This provider has no default model for building your knowledge — pick one in Settings, ` +
      `or switch the active provider.`
    );
  }
  return { provider: base.provider, model };
}

/**
 * Provider + its DEFAULT model, with no model override applied. Split out of
 * getProviderInfo verbatim so the allow-list has exactly one application point;
 * the body below is unchanged, including which branch throws.
 */
function resolveProviderDefault(preferProvider) {
  // Per-call override (v3.0.11: chat model selector). Never honours a stale
  // override whose key is missing — falls through to the global logic below.
  if (isKnownProvider(preferProvider) && getEffectiveKey(preferProvider)) {
    return { provider: preferProvider, model: getDefaultModel(preferProvider) };
  }
  // Honour the user's last-saved active provider (v2.4.2+). Falls back to
  // Gemini-first-if-both behaviour for legacy configs via getActiveProvider().
  const active = getActiveProvider();
  if (active === 'gemini' && getEffectiveKey('gemini')) {
    return { provider: 'gemini', model: defaultModelFor('gemini', process.env.LLM_MODEL) };
  }
  if (active === 'anthropic' && getEffectiveKey('anthropic')) {
    return { provider: 'anthropic', model: defaultModelFor('anthropic', process.env.LLM_MODEL) };
  }
  if (active === 'openrouter' && getEffectiveKey('openrouter')) {
    return { provider: 'openrouter', model: defaultModelFor('openrouter', process.env.LLM_MODEL) };
  }
  // Defensive fallback: active provider is stored but its key is missing.
  // Prefer whichever provider still has a usable key.
  //
  // ORDER IS UNCHANGED for the two original providers, deliberately: this arm
  // decides what an existing user gets when their active provider's key
  // disappears, and nothing about that should move because a third provider
  // exists. OpenRouter is tried LAST, after both — and reaching it produces a
  // named "no model configured" error from getProviderInfo rather than silent
  // spend, which is still strictly more actionable than "No LLM API key found"
  // for a user who does have a key.
  if (getEffectiveKey('gemini')) {
    return { provider: 'gemini', model: defaultModelFor('gemini', process.env.LLM_MODEL) };
  }
  if (getEffectiveKey('anthropic')) {
    return { provider: 'anthropic', model: defaultModelFor('anthropic', process.env.LLM_MODEL) };
  }
  if (getEffectiveKey('openrouter')) {
    return { provider: 'openrouter', model: defaultModelFor('openrouter', process.env.LLM_MODEL) };
  }
  // v3.67.0: names Settings' section and all three providers — the sentence
  // omitted OpenRouter, a first-class provider since v3.15.0. The PREFIX
  // "No LLM API key found." is load-bearing and unchanged: diagnostics, the
  // batch queue and beta15's classifier key on it (test-ai-run.js drives this
  // throw for real and pins both halves).
  throw new Error(
    'No LLM API key found. Add one in Settings › AI model & keys (Gemini, Anthropic or OpenRouter), ' +
    'or set GEMINI_API_KEY / ANTHROPIC_API_KEY in .env.'
  );
}

/**
 * The longest we will SLEEP between two 429 attempts, whatever the provider asks.
 *
 * The 503 ladder has always been bounded (`Math.min(..., 60_000)` at its call
 * site); the 429 ladder was not, and once `parseRetryDelay` started honouring a
 * provider-supplied Retry-After (below) an unbounded value became reachable —
 * a `Retry-After: 3600` would have put a chat turn to sleep for an hour, three
 * times over. Bounding at the SAME 60 s the 503 path already uses means the
 * worst case here is exactly what it was before this change (3 x 60 s), never
 * worse, while any SHORTER hint is now honoured in full.
 *
 * THE CLAMP IS ON THE SLEEP ONLY, NEVER ON THE REPORTED FIGURE. The message
 * tells the user how long the PROVIDER asked them to wait, so clamping the
 * number we render would print a wait the provider never asked for — a
 * fabricated figure on the one line a rate-limited user will act on.
 */
const MAX_RETRY_SLEEP_MS = 60_000;

/**
 * Read a `retry-after` value, in seconds, from a headers-like object.
 *
 * Accepts both shapes an SDK might hand us: a WHATWG `Headers` (has `.get`) and
 * a plain lower-cased object. Returns null for anything that is not a finite,
 * non-negative number — HTTP also permits an absolute HTTP-date here, which is
 * DELIBERATELY NOT parsed: a date is clock-skew-sensitive and this path already
 * has a safe fallback, so guessing at one would trade a known default for an
 * unknown one.
 *
 * NOT VERIFIED AGAINST A LIVE ANTHROPIC 429. This exists because Anthropic's SDK
 * errors carry response headers and the standard header is the only portable
 * place a delay could be; whether that SDK actually populates it in the shape
 * below is UNMEASURED (it cannot be measured without spending real money on a
 * deliberate rate limit). It is written to be inert when absent, so the cost of
 * being wrong is the 60 s default we already had.
 */
function retryAfterSecondsFromHeaders(headers) {
  if (!headers || typeof headers !== 'object') return null;
  let raw = null;
  if (typeof headers.get === 'function') {
    try { raw = headers.get('retry-after'); } catch { return null; }
  } else if (Object.hasOwn(headers, 'retry-after')) {
    raw = headers['retry-after'];
  }
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Extract the retry-after delay in milliseconds from a 429 error.
 *
 * ── WHY A STRUCTURED RUNG COMES FIRST (the defect this closes) ───────────────
 *
 * Both message patterns below are GEMINI's ("retry in 27.1s", `"retryDelay"`),
 * and until now they were the only thing consulted. `openrouter-adapter.js`
 * reads the upstream's `Retry-After` header and puts it on the error as
 * `err.retryAfterSeconds` — and NOTHING READ IT. One producer, zero consumers:
 * the dead-data shape this repo has now shipped several times, and the honest
 * figure was discarded in favour of the 60 s default on the line below.
 *
 * The harm is not cosmetic. An OpenRouter 429 that says "wait 2 seconds" made
 * The Curator sleep 60 s, three times: ~180 s of silence instead of ~6 s, and
 * then a message telling the user to "wait 60 seconds" that the provider never
 * said. On a free model — where a 429 is the EXPECTED outcome, not an
 * exceptional one (v3.15.0 measured free ids sharing an upstream pool: one
 * sibling answered 8/8 while three answered 0/8 over the same ten minutes) —
 * that is the whole of the reported "I waited and then got a wall of red".
 *
 * Precedence is deliberate: a value the provider STATED beats one parsed out of
 * its prose, which beats a clock-derived reading of an absolute reset stamp,
 * which beats a default we invented. The 60 s fallback is unchanged, so an
 * error carrying no hint in any form behaves exactly as it did.
 *
 * ── THE CLOCK-DERIVED RUNG, AND WHY IT SITS LAST BEFORE THE DEFAULT ─────────
 *
 * MEASURED 2026-08-29: OpenRouter emits THREE different 429 shapes and the fix
 * above reaches only one of them. The shape behind the ORIGINAL bug report — a
 * Gemma free model — sends NO `Retry-After` at all. What it sends instead is
 * `x-ratelimit-reset`, an ABSOLUTE epoch in MILLISECONDS. So the honest hint was
 * on the wire and still fell to the 60 s default, three times: ~180 s of
 * silence, the whole of the reported complaint.
 *
 * It is a WEAKER class of evidence than everything above it, and the ordering
 * says so. `Retry-After` and Gemini's two prose forms are DURATIONS: they mean
 * the same thing on any machine. An absolute stamp only becomes a duration by
 * subtracting OUR clock from THEIR clock, so a skewed, frozen or
 * timezone-confused local clock silently changes the answer. A duration the
 * provider stated — even one stated in prose — is therefore better evidence than
 * an arithmetic result, and this rung must never displace one. Placing it last
 * before the default means the ONLY thing it can ever replace is a figure we
 * invented, which is the safest insertion point available.
 *
 * ── THE SANITY BOUND IS EXACTLY THE RANGE WHERE BEING WRONG IS FREE ─────────
 *
 * Accepted only when `0 < delta <= MAX_RETRY_SLEEP_MS`. That bound is not a
 * round number, it is the range in which a WRONG answer costs nothing we were
 * not already prepared to pay:
 *
 *   • Above 60 s — the sleep site clamps to MAX_RETRY_SLEEP_MS anyway, so
 *     accepting a larger value could not change how long we wait. It could only
 *     change the number we PRINT, and a clock-derived "wait 3600 seconds" from a
 *     machine whose clock is a year behind is precisely the invented figure this
 *     project keeps deleting. From inside the process a genuinely long window
 *     and a skewed clock are indistinguishable, so we decline both.
 *   • At or below 0 — the reset is in the past, which either means skew or a
 *     stale value. A 429 was just returned, so "the window already reset" cannot
 *     be true and trusted at the same time.
 *   • Between them — the worst case is a sleep we would have taken regardless
 *     (the ceiling is 60 s either way) and a printed figure that is likewise
 *     ≤ 60 s. The failure direction is IDENTICAL to today: fall through to the
 *     same 60 s default, having cost the user nothing new.
 *
 * The bound also makes the other plausible encodings fail safe without a special
 * case. Seconds-instead-of-milliseconds (~1.7e9) and a relative duration (~5e3)
 * both yield a hugely negative delta against a ~1.7e12 epoch, so both are
 * rejected rather than misread.
 *
 * `now` is injected so a suite can drive a skewed clock deterministically; it is
 * defaulted, so every production call site is unchanged.
 */
function retryDelayFromResetStamp(err, now) {
  const reset = err?.rateLimitResetMs;
  if (typeof reset !== 'number' || !Number.isFinite(reset)) return null;
  const delta = reset - now;
  if (!Number.isFinite(delta) || delta <= 0 || delta > MAX_RETRY_SLEEP_MS) return null;
  return Math.ceil(delta);
}

function parseRetryDelay(err, now = Date.now()) {
  // Structured, provider-stated. `openrouter-adapter.js` sets this from the
  // upstream's own Retry-After header; anything else that learns a delay
  // structurally should set the same property rather than encode it in prose.
  const stated = err?.retryAfterSeconds;
  if (typeof stated === 'number' && Number.isFinite(stated) && stated >= 0) {
    return Math.ceil(stated * 1000);
  }
  const fromHeaders = retryAfterSecondsFromHeaders(err?.headers);
  if (fromHeaders !== null) return Math.ceil(fromHeaders * 1000);

  const msg = err?.message ?? '';

  // Structured: "retryDelay":"27s" or "retryDelay": "27.136533819s"
  const structuredMatch = msg.match(/"retryDelay"\s*:\s*"([\d.]+)s"/);
  if (structuredMatch) return Math.ceil(parseFloat(structuredMatch[1]) * 1000);

  // Plain text: "Please retry in 27.136533819s"
  const plainMatch = msg.match(/retry in ([\d.]+)s/i);
  if (plainMatch) return Math.ceil(parseFloat(plainMatch[1]) * 1000);

  // Clock-derived, sanity-bounded. Weaker than everything above — see the
  // docblock — so it is consulted only once every stated form has been ruled
  // out, and can therefore only ever replace the invented default below.
  const fromReset = retryDelayFromResetStamp(err, now);
  if (fromReset !== null) return fromReset;

  // Default fallback: 60 seconds
  return 60_000;
}

function is429(err) {
  const msg = err?.message ?? '';
  return msg.includes('429') || msg.includes('Too Many Requests') || msg.includes('RESOURCE_EXHAUSTED');
}

function is503(err) {
  const msg = err?.message ?? '';
  return msg.includes('503') || msg.includes('Service Unavailable') || msg.includes('high demand') || msg.includes('overloaded');
}

/**
 * ── LOAD-TIME PROOF THAT THE ADAPTER'S CENSUS STILL DESCRIBES THESE ──────────
 *
 * `openrouter-adapter.js` neutralises upstream prose so a third party's error
 * text cannot make the two functions above (and `isModelNotFound` below) say
 * "retry" or "the model is gone" — either of which SPENDS THE USER'S MONEY.
 * It works from a declared census, and a census can go stale in two directions.
 * The adapter closes one at its own load (every listed token is really stripped).
 * This closes the other: every listed token really is a token these classifiers
 * trip on, so the list can never quietly describe a signal they stopped caring
 * about — which would leave the neutraliser defending a door that moved.
 *
 * Kept as a behavioural probe rather than a shared constant the classifiers
 * read, deliberately: the offline suite extracts these literals from this
 * file's SOURCE with `/\.includes\('([^']+)'\)/`, so rewriting the bodies to
 * loop over an array would silently blind a guard another file owns. The
 * literals stay inline; the agreement is proven by execution instead.
 *
 * NOT ENFORCED, and it is the honest residual: COMPLETENESS. Nothing can
 * enumerate the substrings a function matches, so a token added to `is429`,
 * `is503` or `isModelNotFound` and to neither the census nor a probe is
 * invisible to both halves of this guard. Closing that needs a source-reading
 * assertion, which belongs in the offline suite and not in a module the MCP
 * child process imports.
 */
{
  const missed = [];
  for (const token of RETRY_CLASSIFIER_TOKENS) {
    const probe = { message: `upstream said ${token} for this request` };
    if (!is429(probe) && !is503(probe)) missed.push(`retry token "${token}"`);
  }
  for (const clause of MODEL_NOT_FOUND_CLAUSES) {
    if (!isModelNotFound({ message: clause.join(' ') })) {
      missed.push(`not-found clause [${clause.join(' + ')}]`);
    }
  }
  if (missed.length > 0) {
    throw new Error(
      '[llm] openrouter-adapter.js declares a recovery signal that these classifiers no longer ' +
      'detect, so its neutraliser is defending a door that moved: ' + missed.join('; ') +
      '. Reconcile the census with is429/is503/isModelNotFound.',
    );
  }
}

/**
 * ── A FAILURE THAT CANNOT SUCCEED ON RETRY ───────────────────────────────────
 *
 * `is429`/`is503` classify by MESSAGE SUBSTRING, which is the only thing two
 * vendor SDKs give us in common. That is fine for a genuine outage and wrong for
 * a failure that is deterministic by construction — and OpenRouter produces one:
 * with `allow_fallbacks:false` + `require_parameters:true`, HTTP 503 means "no
 * upstream provider met the required parameters". A capability mismatch does not
 * resolve during a backoff.
 *
 * MEASURED BEFORE THIS EXISTED: the adapter wrote an accurate, specific message
 * naming the real cause; `is503` matched the "503" inside it; the ladder retried
 * four times over ~39 seconds and then REPLACED that message with the generic
 * "infrastructure is temporarily overloaded … affects ALL accounts equally".
 * The user was told the provider was down when the answer was "pick a different
 * model", and on a 40-call multi-phase ingest that is ~26 minutes of apparent
 * hang — the v3.0.17 "the app is hung" complaint, re-armed.
 *
 * A STRUCTURAL TAG, NOT A REWORDED MESSAGE. The producer states the fact as a
 * property; this reads the property. Nothing here parses text, so an upstream
 * cannot acquire or shed the tag by changing its own prose — which is the whole
 * failure mode substring classification has.
 *
 * FAIL-SAFE DIRECTION: absent tag ⇒ classified exactly as before, so every
 * existing provider path is byte-unchanged. A wrongly-tagged transient error
 * surfaces to the user immediately; an untagged deterministic one merely costs
 * the retries it costs today.
 */
function isDeterministicProviderError(err) {
  return !!err && err.curatorDeterministic === true;
}

/**
 * ── Cancellation (v3.3.x, batch-ingest queue) ────────────────────────────────
 *
 * `opts.signal` threads an AbortSignal from the caller (the ingest queue's
 * per-item AbortController) down to the provider SDKs, so a user's Cancel
 * stops at the NEXT LLM call boundary — seconds — instead of after the current
 * FILE finishes, which on a large multi-phase ingest is minutes of API spend
 * the user has already asked us to stop.
 *
 * Everything cancellation-related is tagged with `curatorAborted === true` so
 * callers can tell "the user stopped this" apart from every other failure.
 * That distinction is load-bearing in ingest.js: its three recovery ladders
 * (Phase 1 stricter retry, Phase 2 page-by-page, single-pass -> multi-phase)
 * all exist to DEGRADE rather than fail, and a cancel that got "recovered"
 * would keep spending and write stub pages — the exact opposite of a cancel.
 *
 * NOTE (honest scope): an AbortSignal is client-side. It stops us WAITING for
 * an in-flight response and, far more importantly, stops every SUBSEQUENT call
 * — which is where the money is on a 10-40 call multi-phase ingest. The single
 * in-flight request may still be billed by the provider.
 */
export const ABORT_MESSAGE = '⚠ Cancelled — the operation was stopped before the AI call finished.';

/**
 * The canonical cancellation error. The message deliberately contains none of
 * the substrings any other classifier keys on — not "output token limit"
 * (isOutputTokenLimit), not 429/503/"overloaded" (is429/is503 and the queue's
 * TRANSIENT_PATTERNS), not "not found"/"model" (isModelNotFound) — so a cancel
 * can never be mistaken for a recoverable condition and retried.
 */
export function makeAbortError() {
  const e = new Error(ABORT_MESSAGE);
  e.curatorAborted = true;
  e.name = 'AbortError';
  return e;
}

/**
 * True for our own tagged cancellation AND for a raw `AbortError` thrown by a
 * provider SDK / undici before we get a chance to translate it. Deliberately
 * wide in the SAFE direction: a false positive propagates a fatal error the
 * user sees, while a false negative would let a cancel fall into a recovery
 * ladder and silently produce stub pages.
 */
export function isAbortError(err) {
  if (!err) return false;
  if (err.curatorAborted === true) return true;
  return err.name === 'AbortError';
}

/** Duck-typed so a test double works without constructing a real AbortSignal. */
function normalizeSignal(signal) {
  return (signal && typeof signal.aborted === 'boolean'
    && typeof signal.addEventListener === 'function') ? signal : null;
}

function throwIfAborted(signal) {
  if (signal && signal.aborted) throw makeAbortError();
}

/**
 * `signal` is optional and, when present, makes the wait itself cancellable.
 * That matters: the 429/503 ladder below waits up to ~40s across its retries,
 * and a cancel that had to sit out a 27-second backoff would look exactly like
 * the "Cancelling…" hang this whole change exists to remove.
 */
function sleep(ms, signal = null) {
  if (!signal) return new Promise(resolve => setTimeout(resolve, ms));
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(makeAbortError()); return; }
    let timer = null;
    const onAbort = () => { if (timer) clearTimeout(timer); reject(makeAbortError()); };
    timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Call the active LLM with a system prompt and user message.
 * Automatically retries on:
 *   - 429 rate-limit errors (respects the Retry-After delay from the API)
 *   - 503 service unavailable (exponential backoff: 3 s → 9 s → 27 s)
 *
 * @param {string} systemPrompt
 * @param {string} userPrompt
 * @param {number} maxTokens
 * @param {'text'|'json'} responseFormat  - 'json' enables native JSON mode (Gemini only)
 * @param {function|null} onWait          - optional callback(message) called before each retry wait
 * @param {object} opts                   - {provider, model, onUsage, onDelta, cachePrefixChars, signal} — all optional
 * @returns {Promise<string>}  the model's text. The RETURN TYPE IS A BARE STRING
 *   and must stay that way: ~18 call sites across src/ and mcp/ depend on it.
 *   Token usage is delivered out-of-band via opts.onUsage instead, and live
 *   deltas via opts.onDelta.
 *
 * ── opts.onDelta — STREAMING, AND THE CONTRACT THAT MAKES IT SAFE ───────────
 *
 * `({type: 'content'|'reasoning', text: string}) => void`, called as the model
 * produces output. Four rules, each load-bearing:
 *
 *   • ABSENT ⇒ NOTHING CHANGES. Not "roughly the same" — the same transport,
 *     the same request object, the same usage reporting, the same truncation
 *     ladder, the same error classification. Every branch below is a two-arm
 *     `if (emit)`, matching the shape this file already uses for `signal`.
 *
 *   • THE RETURN VALUE IS AUTHORITATIVE AND COMPLETE; DELTAS ARE A PREVIEW OF
 *     IT. A caller renders deltas as they arrive and then REPLACES that draft
 *     with the returned string — it must never append the return value to the
 *     accumulated deltas, which would double every answer. This is not a
 *     stylistic preference: it is what lets a truncated answer work. On
 *     MAX_TOKENS in text mode the partial has already been streamed, and
 *     `handleOutputTokenLimit` returns that same partial PLUS the "this was cut
 *     off" note — so the note reaches the user through the ordinary return
 *     value, with no second channel to wire and nothing for a caller to forget.
 *     JSON mode still throws, so nothing streamed is ever presented as a
 *     complete structured result.
 *
 *   • REASONING IS NEVER IN THE RETURN VALUE. It is the model's scratchpad, and
 *     it is surfaced live precisely because it is the part that would otherwise
 *     be dead air (measured on z-ai/glm-5.3-flash: reasoning deltas start at
 *     ~1.1 s while content deltas do not start until 38-58 s of a 45-63 s
 *     call). Splicing it into the answer would write a model's private
 *     deliberation into a wiki page.
 *
 *   • ONCE A DELTA IS EMITTED, THE ATTEMPT IS COMMITTED. See `streamCommit`
 *     below.
 */
export async function generateText(systemPrompt, userPrompt, maxTokens = 8192, responseFormat = 'text', onWait = null, opts = {}) {
  // Attempt count lives at module scope (MAX_RETRIES) so the ladder and the
  // message that describes the ladder cannot drift apart.
  // v3.0.11: optional per-call provider override (chat model selector). Ignored
  // unless it names a provider with a usable key (getProviderInfo enforces this).
  const providerOverride = (opts && isKnownProvider(opts.provider)) ? opts.provider : null;
  // Per-call MODEL override (multi-model picker). Only a non-empty string is
  // even a candidate; getProviderInfo then enforces the OFFERABLE_MODELS
  // allow-list and falls back to the provider default if it does not pass.
  const modelOverride = (opts && typeof opts.model === 'string' && opts.model.length > 0)
    ? opts.model : null;

  // v3.0.16: observability + cost controls, both additive and both optional.
  //   onUsage          — real token counts, once per completed provider call
  //                      (retries and fallback rungs included, so the callback
  //                      sees TOTAL spend, not just the successful attempt).
  //   cachePrefixChars — caller-declared stable-prefix length for Anthropic
  //                      prompt caching. The caller owns the "is this prefix
  //                      reused enough to beat the 1.25x write premium?"
  //                      decision; llm.js only enforces the size floor.
  // ── COMMIT-AT-FIRST-DELTA ────────────────────────────────────────────────
  // The retry ladder below (up to MAX_RETRIES attempts, sleeping up to
  // MAX_RETRY_SLEEP_MS between them) and the fallback walk inside callLLM (up to
  // every rung of FALLBACK_CHAINS[provider]) both WRAP the provider call. That
  // is exactly right while nothing has been shown to the user: an attempt that
  // failed produced no output, so replacing it costs nothing.
  //
  // Streaming breaks that premise. The moment one delta has left this module,
  // text is on the user's screen. Retrying then means a SECOND model's tokens
  // are appended to a FIRST model's half-sentence — two voices in one answer,
  // silently, with a green result and a cost line naming only one of them.
  //
  // So: once any delta has been emitted for this logical call, that attempt is
  // committed and a subsequent error is rethrown untouched. A failure BEFORE the
  // first delta keeps today's ladder behaviour exactly, which is the common case
  // (auth, 404, an immediate 429) and the case the ladders were built for.
  //
  // WHY A MUTABLE OBJECT RATHER THAN A BOOLEAN: the flag is written deep inside
  // callProvider (through the emitter) and read in TWO places at two different
  // levels — the catch in this function's retry loop, and the catch in callLLM's
  // fallback walk. A local boolean could be seen by neither. This object is
  // created once per generateText call and shared by reference down the whole
  // stack, so both readers observe the same fact. It is null when not streaming,
  // which makes both reads inert.
  const onDelta = typeof opts?.onDelta === 'function' ? opts.onDelta : null;
  const streamCommit = onDelta ? { emitted: false } : null;

  const callOpts = {
    onUsage: typeof opts?.onUsage === 'function' ? opts.onUsage : null,
    // Both null unless the caller asked to stream; every provider branch tests
    // for that and falls back to its pre-existing non-streaming transport.
    onDelta,
    streamCommit,
    cachePrefixChars: Number.isInteger(opts?.cachePrefixChars) ? opts.cachePrefixChars : 0,
    // v3.3.x: optional AbortSignal. null when absent, so every branch below
    // behaves exactly as it did before for callers that pass no signal.
    signal: normalizeSignal(opts?.signal),
    // Read by callLLM when it resolves the provider; ignored by callProvider,
    // which is handed the already-resolved model id as a positional argument.
    model: modelOverride,
    // Fix round R3: 'limited' or null (thinkingParamsFor). Null for every
    // caller that does not ask, and then no request changes by a byte.
    thinking: opts?.thinking === 'limited' ? 'limited' : null,
    noFallback: opts?.noFallback === true,
  };
  const signal = callOpts.signal;

  // Resolve provider name once for consistent error messaging. If this fails
  // (e.g. no key configured), let the underlying call throw the original
  // "No LLM API key found" message — don't shadow it here.
  let providerName = 'AI provider';
  // The provider ID, not the display name, keys the remedy table: the display
  // name is prose ('Claude' for `anthropic`) and must never be a lookup key.
  // Stays null when resolution fails, which degrades the messages below to
  // generic advice rather than to some other vendor's links.
  let providerId = null;
  try {
    const info = getProviderInfo(providerOverride, modelOverride);
    providerName = providerDisplayName(info.provider);
    providerId = info.provider;
  } catch { /* surface real error from callLLM below */ }

  // Already cancelled before we even dispatch: never spend on a call the user
  // has already asked us to stop.
  throwIfAborted(signal);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await callLLM(systemPrompt, userPrompt, maxTokens, responseFormat, providerOverride, callOpts);
    } catch (err) {
      // ABORT WINS OVER EVERYTHING, and must be checked BEFORE is429/is503:
      // an aborted fetch can surface with a message we would otherwise
      // classify as retryable, and retrying is precisely what a cancel must
      // not do. Normalised to our tagged error so callers get one shape.
      if (isAbortError(err) || (signal && signal.aborted)) throw makeAbortError();
      // COMMIT-AT-FIRST-DELTA — checked after abort and before EVERY classifier.
      // Position matters in both directions. It must come after abort so a
      // cancel mid-stream still normalises to the tagged abort error every
      // caller keys on; and before the classifiers so that a 429 or a 503
      // arriving mid-stream cannot buy a retry whose output would be appended to
      // text the user is already reading.
      //
      // The error is rethrown RAW rather than re-messaged. The friendly
      // rate-limit / service-unavailable wording below describes a ladder that
      // has RUN ("we retried and it kept failing") and carries the
      // `curatorTransient` tag the batch-ingest queue uses to pause a whole
      // batch — neither of which is true or wanted here, where we deliberately
      // declined to retry a single streamed answer.
      if (streamCommit && streamCommit.emitted) throw err;
      // A DETERMINISTIC failure is neither retried NOR re-messaged. Both halves
      // matter: gating only `retryable` would still let the `is503(err)` branch
      // below overwrite an accurate, actionable message with a generic outage
      // claim. Hoisted into two locals so every downstream use — the gate, the
      // two message rewrites, the delay and the log line — reads ONE decision
      // instead of re-asking three classifiers that could drift apart.
      const deterministic = isDeterministicProviderError(err);
      const rateLimited = !deterministic && is429(err);
      const unavailable = !deterministic && is503(err);
      const retryable = rateLimited || unavailable;
      if (!retryable || attempt === MAX_RETRIES) {
        // Out of retries or non-retryable error — surface a clean message that
        // makes clear whether the issue is in The Curator or upstream at the
        // AI provider, and what the user should do next (v3.0.1-beta.4).
        if (rateLimited) {
          const delaySec = Math.ceil(parseRetryDelay(err) / 1000);
          // v3.2.x (batch-ingest queue): tag the error so a caller that only
          // sees the final thrown Error (not the raw provider error) can
          // still tell "retries exhausted, upstream limit" apart from any
          // other failure — e.g. the queue worker pauses the whole batch on
          // a rate limit instead of failing just the one item. Message text
          // is UNCHANGED (existing tests assert on it); this only adds
          // properties.
          // The provider's own figures, forwarded from the raw error to the one
          // message the user actually reads. WIRED ON PURPOSE: the adapter's
          // `_warn` channel is a no-op on every production path (nothing passes
          // `onWarn` to `new OpenRouterAdapter`), so a figure that stopped here
          // would be measured, attached, and read by nobody — the dead-data
          // shape the structured Retry-After half of this ladder already closed.
          const e = new Error(buildRateLimitMessage(
            providerName, providerId, delaySec,
            { limit: err?.rateLimitLimit, remaining: err?.rateLimitRemaining },
          ));
          e.curatorTransient = 'rate_limit';
          e.curatorRetryAfterMs = parseRetryDelay(err);
          throw e;
        }
        if (unavailable) {
          const e = new Error(buildServiceUnavailableMessage(providerName, providerId));
          e.curatorTransient = 'service_unavailable';
          throw e;
        }
        throw err;
      }

      // Calculate delay: 429 respects the provider's own hint, BOUNDED — see
      // MAX_RETRY_SLEEP_MS for why honouring an unbounded Retry-After became
      // reachable only once parseRetryDelay started reading one. 503 uses
      // exponential backoff (3s, 9s, 27s) against the same ceiling.
      const delayMs = rateLimited
        ? Math.min(parseRetryDelay(err), MAX_RETRY_SLEEP_MS)
        : Math.min(3000 * Math.pow(3, attempt - 1), MAX_RETRY_SLEEP_MS);

      const delaySec = Math.ceil(delayMs / 1000);
      const reason = rateLimited ? 'Rate limit' : 'Service busy';
      console.warn(
        `[llm] ${reason} (attempt ${attempt}/${MAX_RETRIES}). Waiting ${delaySec}s...`
      );
      onWait?.(`${reason} — retrying in ${delaySec}s… (attempt ${attempt}/${MAX_RETRIES - 1})`);
      // Abortable: rejects immediately on cancel instead of serving out a
      // backoff of up to 60s.
      await sleep(delayMs, signal);
    }
  }
}

/**
 * Detect "model not found" errors across both provider SDKs.
 *
 * Anthropic throws `NotFoundError` with status 404 and a message containing
 * "not_found_error" / "model".
 * Gemini returns an error whose message includes "404", "not found",
 * "is not supported", or "model_not_found" depending on the API surface.
 *
 * Rate limits (429) and service-unavailable (503) are deliberately excluded —
 * those go through the existing retry path, not the fallback chain.
 */
function isModelNotFound(err) {
  if (!err) return false;
  if (err.status === 404) return true;
  const msg = (err.message || '').toLowerCase();
  if (msg.includes('404') && (msg.includes('not found') || msg.includes('is not supported'))) return true;
  if (msg.includes('model_not_found') || msg.includes('model not found')) return true;
  if (msg.includes('not_found_error') && msg.includes('model')) return true;
  if (msg.includes('model') && msg.includes('does not exist')) return true;
  return false;
}

/** Did the provider say it does not know (or no longer serves) this model? */
export function isModelUnknownError(err) {
  return !!err && (err.curatorModelGone === true || isModelNotFound(err));
}

/**
 * Minimum length, in CHARACTERS, of a stable prompt prefix before it is worth
 * marking with an Anthropic `cache_control` breakpoint.
 *
 * Anthropic's minimum cacheable prefix is model-dependent and NOT monotonic
 * across generations: it is 4096 tokens on claude-haiku-4-5 — the Curator's
 * Anthropic default — and 1024 on every CURRENT fallback rung (sonnet-5,
 * sonnet-4-6, sonnet-4-5), i.e. four times LOWER, not higher. (This comment
 * previously cited 2048 on the claude-3-5-haiku rungs; those were removed in
 * 2026-08 after a live probe found all four returned 404.) Note the floor
 * below is applied without reference to the active model, so a cacheable
 * Sonnet prefix between ~4k and 16k chars is skipped — benign while Sonnet is
 * only ever a fallback, worth revisiting if that changes. A prefix
 * below the model's minimum is silently NOT cached (no error, no write charge,
 * `cache_creation_input_tokens: 0`), so a too-short breakpoint is harmless but
 * pointless. 16,000 chars is ~4,000 tokens at the ~4 chars/token typical of
 * English prose, i.e. the floor at which the default model can cache at all.
 * Being wrong in either direction is cheap: too low → a no-op marker, too high
 * → we skip a cache we could have had.
 *
 * The COSTLY mistake is caching a prefix that is used exactly once — a cache
 * write is billed at 1.25x the base input rate (5-minute TTL), so a single-use
 * breakpoint makes the call 25% MORE expensive. That decision (is this prefix
 * reused?) belongs to the caller, which is why llm.js only enforces the size
 * floor and never sets a breakpoint on its own. Break-even is two calls:
 * 1.25x + 0.1x = 1.35x versus 2.0x uncached.
 */
export const ANTHROPIC_CACHE_MIN_PREFIX_CHARS = 16_000;

/**
 * Build the Anthropic user-message content for a prompt, optionally splitting it
 * into [stable prefix | volatile suffix] with a cache breakpoint on the prefix.
 *
 * Returns the plain string (i.e. today's exact payload) unless ALL hold:
 *   • cachePrefixChars is a positive integer strictly inside the prompt, and
 *   • the prefix is at least ANTHROPIC_CACHE_MIN_PREFIX_CHARS long.
 * Concatenating the two blocks reproduces the original prompt byte for byte.
 *
 * Exported for offline testing.
 */
export function buildAnthropicUserContent(userPrompt, cachePrefixChars) {
  const text = typeof userPrompt === 'string' ? userPrompt : '';
  const n = Number.isInteger(cachePrefixChars) ? cachePrefixChars : 0;
  if (n < ANTHROPIC_CACHE_MIN_PREFIX_CHARS) return text;
  if (n >= text.length) return text;             // nothing volatile left to vary
  return [
    { type: 'text', text: text.slice(0, n), cache_control: { type: 'ephemeral' } },
    { type: 'text', text: text.slice(n) },
  ];
}

/**
 * THE CURATOR'S USAGE CONVENTION (both providers, no exceptions):
 *
 *   inputTokens       tokens processed at FULL price — CACHED TOKENS EXCLUDED
 *   cachedReadTokens  tokens served from cache (~0.1x on Anthropic)
 *   cacheWriteTokens  tokens written to cache (1.25x on Anthropic)
 *
 *   total prompt size = inputTokens + cachedReadTokens + cacheWriteTokens
 *
 * The two providers disagree on the wire and a consumer must never have to know
 * that: Gemini's `promptTokenCount` INCLUDES `cachedContentTokenCount`, while
 * Anthropic's `input_tokens` EXCLUDES its cached counterpart. We normalise to
 * the EXCLUSIVE (Anthropic) convention, so `inputTokens` means one thing
 * everywhere and a cost calculation never has to branch on provider. Keeping
 * both wire conventions would have made `inputTokens + cachedReadTokens * 0.1`
 * double-count on Gemini — silently, in whatever meters this first.
 *
 * Normalise Gemini's `usageMetadata` into that shape. Every field is optional on
 * the wire (older responses, partial candidates), so anything missing degrades
 * to 0 rather than throwing.
 */
export function normalizeGeminiUsage(md) {
  const u = md && typeof md === 'object' ? md : {};
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const cached = num(u.cachedContentTokenCount);
  return {
    // Subtract the cached portion so this field carries the same meaning as
    // Anthropic's input_tokens. Clamped at 0 — a provider that ever reports
    // cached > prompt must not produce a negative that corrupts a running total.
    inputTokens:      Math.max(0, num(u.promptTokenCount) - cached),
    // The visible reply AND the hidden reasoning: Google bills both as output.
    outputTokens:     num(u.candidatesTokenCount) + num(u.thoughtsTokenCount),
    cachedReadTokens: cached,
    // Gemini 2.5 implicit caching has no separate write charge, and the explicit
    // context-cache API (which does) is deliberately not used here.
    cacheWriteTokens: 0,
    // ── HOW MUCH OF `outputTokens` WAS HIDDEN REASONING (v4.22.0) ───────
    // `candidatesTokenCount` does NOT include `thoughtsTokenCount`. Up to v4.21.1
    // this file said it did, and every cost of a thinking Gemini model was too low
    // ($1.32 shown for $1.64 billed on 70 questions). Settled by fact, 2026-12-22:
    //   · 82 of 82 recorded replies with thoughts: totalTokenCount = prompt +
    //     candidates + thoughts (5,109 + 252 + 905 = 6,266); in 81 of them the
    //     thoughts are MORE than the candidates, so they cannot be part of them;
    //   · Google's reference: total is "prompt + tool-use prompt + thoughts +
    //     response candidates", and "response pricing is the sum of output tokens
    //     and thinking tokens".
    // So the field means here what it means for OpenRouter: a part of
    // `outputTokens`, for display. Nobody adds it to a price again.
    // Zero when absent: a Gemini call that did not think reports no thoughts.
    reasoningTokens:  num(u.thoughtsTokenCount),
  };
}

/**
 * Normalise Anthropic's `usage` block into the same shape. Anthropic already
 * uses the exclusive convention documented on normalizeGeminiUsage —
 * `input_tokens` counts only what was billed at full price — so this is a
 * straight field rename.
 */
export function normalizeAnthropicUsage(usage) {
  const u = usage && typeof usage === 'object' ? usage : {};
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    inputTokens:      num(u.input_tokens),
    outputTokens:     num(u.output_tokens),
    cachedReadTokens: num(u.cache_read_input_tokens),
    cacheWriteTokens: num(u.cache_creation_input_tokens),
    // NO `reasoningTokens`: the thinking is billed INSIDE `output_tokens`, so
    // the price is right without it. (Anthropic's documentation now names a part
    // of that total, `output_tokens_details.thinking_tokens`; not read here yet.)
    // Emitting `reasoningTokens: 0` here would be a measurement we do not
    // have, and the one place it would be read — the chat cost breakdown —
    // would then print "0 reasoning" over an answer that certainly reasoned.
    // The breakdown instead says so in words, gated on the MEASURED per-model
    // `thinks` flag that `offerableEntryFor` already publishes; see
    // assistantCostHtml in src/public/next/views/chat.js.
  };
}

/**
 * Normalise OpenRouter's OpenAI-shaped `usage` block into the same shape.
 *
 * ⚠ OPENROUTER FOLLOWS THE GEMINI CONVENTION, NOT ANTHROPIC'S: `prompt_tokens`
 * INCLUDES the cached portion. So this SUBTRACTS, exactly as
 * normalizeGeminiUsage does. Getting this wrong does not throw and does not
 * warn — it silently double-counts cached tokens in every cost calculation
 * downstream, because `chargeForItem` adds `inputTokens` and
 * `cachedReadTokens * 0.1` together.
 *
 * `cache_write_tokens` is reported separately but it is UNVERIFIED whether
 * `prompt_tokens` includes it. It is NOT subtracted, and that choice is
 * deliberate: if it is included, `chargeForItem` bills those tokens at
 * 1.0 + 1.25 = 2.25x instead of 1.25x, i.e. we OVER-report. This repo's
 * standing rule on money is that the fail-safe direction is to warn (v3.9.0:
 * an unrecognised cost tier resolves to 'unknown', never 'similar'), and a user
 * quoted more than they are billed picks a cheaper model than they needed,
 * while a user quoted less was lied to. Re-measure and revisit when a live call
 * with a cache write is available.
 *
 * `reasoning_tokens` is surfaced as an EXTRA field, not folded into anything.
 * By the OpenAI convention it is ALREADY INCLUDED in `completion_tokens`, so
 * adding it to `outputTokens` would bill hidden reasoning twice. It is reported
 * so a caller can show a user how much of a paid answer they never saw — the
 * same fact `thinks` records statically.
 */
export function normalizeOpenRouterUsage(usage) {
  const u = usage && typeof usage === 'object' ? usage : {};
  const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const obj = v => (v && typeof v === 'object' ? v : {});
  const pd = obj(u.prompt_tokens_details);
  const cd = obj(u.completion_tokens_details);
  const cached = num(pd.cached_tokens);
  return {
    // Clamped at 0 — a provider that ever reports cached > prompt must not
    // produce a negative that corrupts a running total.
    inputTokens:      Math.max(0, num(u.prompt_tokens) - cached),
    outputTokens:     num(u.completion_tokens),
    cachedReadTokens: cached,
    cacheWriteTokens: num(pd.cache_write_tokens),
    reasoningTokens:  num(cd.reasoning_tokens),
    // OpenRouter's own figure for this call, only when it gives one. With a person's own maker key
    // behind OpenRouter, `cost` is the fee and the maker's share stands beside it.
    ...(typeof u.cost === 'number' && Number.isFinite(u.cost) && u.cost >= 0
      ? { reportedUsd: u.cost + (u.is_byok === true ? num(obj(u.cost_details).upstream_inference_cost) : 0) } : {}),
  };
}

/**
 * Invoke an optional usage callback. Contract (mirrors the v3.0.4 adapter
 * `onWarn` rule): a throwing callback must NEVER break the LLM call — usage
 * reporting is observability, not correctness. Diagnostics go to stderr because
 * this module is imported by the MCP child process, which reserves stdout for
 * JSON-RPC frames (v2.5.2).
 */
function reportUsage(onUsage, payload) {
  if (typeof onUsage !== 'function') return;
  try { onUsage(payload); }
  catch (err) { console.error(`[llm] onUsage callback threw (ignored): ${err && err.message}`); }
}

/**
 * Build the single funnel every streamed delta passes through, or null when the
 * caller asked for no streaming. NULL IS THE WHOLE POINT: every provider branch
 * tests `emit` and takes its pre-existing non-streaming code when it is null, so
 * ingest, compile, health-ai, query, diagnostics and sharedbrain — none of which
 * stream — reach byte-identical transports, bodies and error handling.
 *
 * Three contracts live here rather than in three provider branches, because a
 * guard applied to one call site and not its siblings is this repo's most
 * repeated defect shape:
 *
 *   1. A THROWING CALLBACK MUST NEVER BREAK THE CALL. Same rule and same reason
 *      as reportUsage above: a delta is a live preview, not the answer. The
 *      answer is the return value, which is unaffected by a broken renderer.
 *
 *   2. `type` IS NORMALISED TO EXACTLY TWO VALUES. Callers switch on it to
 *      decide what is the answer and what is scratchpad; a third value invented
 *      by a provider (or by the OpenRouter adapter, which is a separate module
 *      on a separate agent's clock) would land in whichever branch the caller
 *      wrote as its `else`. Anything that is not literally 'reasoning' is
 *      content — the fail-safe direction, since mislabelling content as
 *      reasoning could HIDE part of the answer, while the reverse only shows
 *      the user something they were going to see anyway.
 *
 *   3. THE COMMIT MARKER IS SET BEFORE THE CALLBACK RUNS, NOT AFTER. See the
 *      commit-at-first-delta rule in generateText. Setting it after would mean a
 *      callback that throws leaves `emitted` false, so the retry ladder would
 *      run a SECOND model and concatenate its text onto whatever the first one
 *      had already put on screen. Committing first costs, at worst, one retry we
 *      could have taken; committing last costs two models in one answer.
 *
 * An empty delta is dropped before any of that: it commits nothing and wakes
 * nobody, because it carries no text for the user to have seen.
 *
 * @param {function|null} onDelta  the caller's `({type, text}) => void`
 * @param {{emitted: boolean}|null} commit  shared marker, see generateText
 * @returns {function|null} `(delta) => void`, or null when not streaming
 */
function makeDeltaEmitter(onDelta, commit) {
  if (typeof onDelta !== 'function') return null;
  return (delta) => {
    const text = (delta && typeof delta.text === 'string') ? delta.text : '';
    if (text.length === 0) return;
    const type = (delta.type === 'reasoning') ? 'reasoning' : 'content';
    if (commit) commit.emitted = true;
    try { onDelta({ type, text }); }
    catch (err) { console.error(`[llm] onDelta callback threw (ignored): ${err && err.message}`); }
  };
}

/**
 * Handle an output-token-limit (MAX_TOKENS) truncation, uniformly across
 * providers and response formats. Exported for offline unit testing.
 *
 * The behaviour DIFFERS by responseFormat, which is the whole point:
 *
 *   • JSON mode — a truncated JSON body is unparseable garbage, so we THROW.
 *     The message deliberately keeps the phrase "output token limit" so that
 *     `isOutputTokenLimit(err)` in ingest.js (and its consumers compile.js /
 *     the single-pass→multi-phase switch) keeps firing and the fallback
 *     ladders recover. The wording is CONTEXT-NEUTRAL — it no longer tells the
 *     caller to "split the source by chapter and ingest each separately" or to
 *     tune "the Phase 2 batch size in src/brain/ingest.js", because this single
 *     chokepoint is shared by chat, query, health-AI, shared-brain, compile and
 *     ingest. Callers that want feature-specific guidance (ingest, compile) add
 *     it at their own level.
 *
 *   • Text mode — a truncated PROSE answer is still useful (a 95%-complete chat
 *     answer beats a hard error). We RETURN the partial text with a clear,
 *     human-readable note appended, instead of discarding it. This is why the
 *     Chat tab used to surface the misleading ingest error on a long question
 *     (see the v3.0.7 fix): chat is text mode, and text mode should degrade,
 *     not fail.
 *
 * @param {string} providerName  'Gemini' | 'Claude'
 * @param {number} maxTokens     the budget that was hit (post-clamp for Anthropic)
 * @param {'text'|'json'} responseFormat
 * @param {string} partialText   whatever text was generated before truncation
 * @returns {string}             text-mode partial answer + note (json mode throws)
 */
export function handleOutputTokenLimit(providerName, maxTokens, responseFormat, partialText) {
  if (responseFormat === 'json') {
    throw new Error(
      `⚠ ${providerName} hit the output token limit (${maxTokens} tokens) on this call. ` +
      `The structured response was cut off before it could be completed and cannot be parsed. ` +
      `This is not a transient error — retrying identically will hit the same limit.`
    );
  }
  const text = typeof partialText === 'string' ? partialText : '';
  const note =
    `\n\n_[⚠ This answer was cut off because it reached the response length limit ` +
    `(${maxTokens} tokens). Ask a more specific or narrower question to see the rest.]_`;
  return text.trimEnd() + note;
}

/**
 * Extract the assistant's answer text from an Anthropic `Message.content` array.
 *
 * THE BUG THIS EXISTS TO CLOSE (v3.9.1). Both call sites used to read
 * `content[0].text`. That is only correct while the FIRST block is the text
 * block — and on `claude-sonnet-5` it routinely is not:
 *
 *   • The Curator never sends a `thinking` parameter. On Sonnet 5 (and the
 *     Opus 4.7+/Fable family) omitting it runs ADAPTIVE thinking, so the model
 *     decides per-prompt whether to think. On `claude-sonnet-4-6` and
 *     `claude-haiku-4-5` omitting it means no thinking at all. That asymmetry
 *     is the whole defect: measured over 3 trials with an ingest-shaped JSON
 *     prompt, sonnet-5 returned [thinking, text] 3/3 while 4-6 and haiku-4-5
 *     returned [text] 3/3.
 *   • A `thinking` block carries `.thinking`, never `.text`, so `content[0].text`
 *     was `undefined` and EVERY call threw the "returned no text content" error.
 *   • `claude-sonnet-5` is FALLBACK_CHAINS.anthropic[0]. The chain exists to keep
 *     users working the day the default is retired; rung 1 was dead on arrival.
 *   • It went uncaught because adaptive thinking is PROMPT-DEPENDENT: a trivial
 *     `Return {"ok":true}` smoke probe returns [text] and passes green while a
 *     real ingest prompt fails. Do not "verify" this path with a toy prompt.
 *
 * WHY IT CONCATENATES rather than taking the first text block. One response can
 * legitimately carry SEVERAL text blocks — citations split a reply into multiple
 * text blocks, and a server-side refusal fallback interleaves a `fallback` block
 * between them. Taking only the first would silently truncate: unparseable JSON
 * in json mode, and a partial prose answer presented as complete in text mode —
 * i.e. paid-for content dropped with a green result, this project's recorded
 * silent-data-loss shape. Blocks are contiguous pieces of one string, so they
 * join with '' (a separator would corrupt JSON). With a single text block this
 * is byte-identical to picking that block, so the common path is unchanged.
 *
 * Matching is on `type === 'text'`, the documented discriminant of the content
 * union — NOT on "has a .text string". A future block type that happens to carry
 * a `.text` field would otherwise be spliced into the answer.
 *
 * @param {unknown} content  `message.content`
 * @returns {string|null}  concatenated text, or null when there is NO text-typed
 *   block at all. null is the caller's signal to throw: a tool-use-only or empty
 *   response is a real failure and must never degrade to a silent empty string.
 *   A present-but-empty text block returns '' — matching the pre-fix behaviour
 *   for that shape, which is a genuine (if odd) model output, not an absence.
 */
export function extractAnthropicText(content) {
  if (!Array.isArray(content)) return null;
  const parts = [];
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string') parts.push(block.text);
  }
  return parts.length === 0 ? null : parts.join('');
}

/**
 * TEST-ONLY seam. Replaces the Anthropic client constructor so an OFFLINE suite
 * can drive the real generateText → callLLM → callProvider path (retry loop and
 * fallback chain included) against synthetic `finalMessage()` shapes, with no
 * network and no spend. Null in production, where `new Anthropic(...)` is used
 * exactly as before — same pattern and rationale as config.js's
 * `__setDomainsDirOverride` and compile.js's `opts.generateText`.
 *
 * Resolved PER CALL, never snapshotted at module load: a top-level
 * `const client = ...` would make the override silently import-order dependent
 * (the v3.1.0 finding).
 */
let _anthropicClientFactoryOverride = null;
export function __setAnthropicClientFactory(factory) {
  _anthropicClientFactoryOverride = typeof factory === 'function' ? factory : null;
}

/**
 * ── ONE RULE FOR EVERY FATAL PROVIDER MESSAGE ────────────────────────────────
 *
 * Several throws in this file interpolate a value into their message, and both
 * `generateText`'s retry gate and `callLLM`'s fallback walk are MESSAGE-
 * SUBSTRING classifiers. So an interpolated value carrying classifier
 * vocabulary silently converts a FATAL error into four automatic retries with
 * ~40s of backoff, or a walk down the provider's fallback chain — real spend,
 * on a request already known to be dead.
 *
 * Measured on this file before these guards existed:
 * `callProvider('model not found', …)` threw a message `isModelNotFound()`
 * returns TRUE for, `'503 Service Unavailable'` satisfied is503, and
 * `'429 Too Many Requests'` satisfied is429. Each throw's own comment claimed
 * the wording "avoids every substring the recovery classifiers key on" — true
 * of the fixed literal, false of the interpolation beneath it. A comment
 * asserting a safety property its own code lacks is this repo's most-recurring
 * early-warning shape (v3.7.0 found four such docblocks; v3.13.1 four more
 * within a day of being written), so the CODE is made true rather than the
 * comment weakened to describe the gap.
 *
 * DELIBERATELY NOT A BLACKLIST of today's classifier vocabulary. A substring
 * stripper is precisely what rots: the day is429/is503/isModelNotFound gains a
 * token, a hand-maintained list silently stops covering it and the claim is
 * quietly false again, with nothing failing. This asks the REAL classifiers
 * instead, so the guard tracks them automatically and cannot drift from them.
 * It asks about the FINISHED message rather than the interpolated fragment,
 * because isModelNotFound ANDs two independent `includes` over the whole string
 * ('404' + 'not found') — a fragment can be clean while the concatenation is
 * not.
 *
 * openrouter-adapter.js's neutralizeRetrySignals was considered and rejected on
 * two counts. It is reachable only through that module's `__testing` surface,
 * and a test-only export has no business on a production dispatch path; and it
 * strips only 429/503/"too many requests"/"service unavailable"/"overloaded"/
 * "high demand" — not "not found", "model_not_found", "does not exist",
 * "is not supported", RESOURCE_EXHAUSTED or "output token limit", i.e. not the
 * first case measured above. Its own docblock scopes it to the echoed detail of
 * a non-transient OpenRouter status, which is a different job from this one.
 *
 * isOutputTokenLimit lives in ingest.js and importing it here would be a cycle
 * (ingest.js imports this module). Testing the phrase locally is not a second
 * copy of someone else's guard: llm.js is the PRODUCER of that literal —
 * handleOutputTokenLimit emits it deliberately so ingest's three recovery
 * ladders and compile's fire — so this is the producer refusing to emit its own
 * sentinel by accident.
 */
function readsAsRecoverable(message) {
  return is429({ message }) || is503({ message }) || isModelNotFound({ message }) ||
    /output token limit/i.test(message);
}

/**
 * Last resort if EVERY rendering offered below is claimed by a classifier —
 * which can only mean a FIXED literal in one of them has acquired classifier
 * vocabulary. That is a source defect, not a runtime condition, so this says
 * the minimum that cannot carry any.
 */
const INERT_FATAL_MESSAGE =
  'The Curator hit a provider error it cannot recover from. This is a defect in The Curator. Please report it.';

/**
 * Return the first rendering no classifier claims.
 *
 * `renderings` is ordered MOST INFORMATIVE FIRST, and the last should
 * interpolate nothing so the ladder normally terminates there. Every rung is
 * checked rather than assumed safe, because "a fixed literal is obviously fine"
 * is exactly the assumption that made the original comments false the moment an
 * interpolation was added beneath them.
 *
 * WITHHOLDING IS BINARY on purpose. A partially-redacted value ("model ###
 * found") reads worse in the bug report these messages ask for than an honest
 * statement that it was withheld, because a mangled value invites the reader to
 * debug the mangling instead of the defect.
 */
function firstInertMessage(renderings) {
  for (const m of renderings) if (!readsAsRecoverable(m)) return m;
  return INERT_FATAL_MESSAGE;
}

/**
 * The fatal "cannot dispatch" message for callProvider's totality throw. The
 * provider id is echoed while it is inert — it is the one thing a bug report
 * needs — and withheld when the finished message would read as recoverable.
 * See readsAsRecoverable above for the rule and the measurement behind it.
 *
 * This is the LEAST exposed of the three sites using that rule: `provider` here
 * can only be what getProviderInfo() resolved, i.e. a member of KNOWN_PROVIDERS.
 * It is guarded anyway because the claim in the throw's own comment should be
 * true as written, rather than true only for the inputs we happen to produce.
 */
function undispatchableProviderMessage(provider) {
  const build = (shown) =>
    `⚠ The Curator cannot dispatch to the AI provider ${shown}. ` +
    `This is a defect in The Curator, not a problem with your API key. Please report it.`;

  const raw = String(provider).replace(/[\r\n]+/g, ' ').slice(0, 40);
  return firstInertMessage([
    build(`"${raw}"`),
    build('(withheld: its name reads as a provider fault)'),
  ]);
}

let _callGuard = null;
/** Scripts only: { open({provider, model, promptChars, promptBytes, maxTokens}) → { close(usage|null, error|null) } }, or null. open() throws to refuse the call. */
export function __setCallGuard(guard) { _callGuard = guard || null; }

/**
 * Invoke a specific provider+model. No retry/fallback here — pure dispatch.
 * Called by `callLLM` which handles fallback, and by the retry loop in `generateText`.
 *
 * @param {{onUsage?: function, cachePrefixChars?: number}} [opts]
 *   onUsage          — invoked once per COMPLETED provider call with normalised
 *                      token counts (see reportUsage). Fired before the
 *                      truncation check, because a truncated response is a call
 *                      that ran and was billed.
 *   cachePrefixChars — Anthropic only. Length of the stable leading portion of
 *                      userPrompt; a `cache_control` breakpoint is placed there
 *                      when it clears ANTHROPIC_CACHE_MIN_PREFIX_CHARS. Gemini
 *                      ignores it (2.5-family models do implicit prefix caching
 *                      with no API change).
 */
async function callProvider(provider, model, systemPrompt, userPrompt, maxTokens, responseFormat, opts = {}) {
  // v4.24.0: the test round's money guard (scripts/model-round/guard.mjs). It may refuse BEFORE anything
  // is sent, and it is told what every call used. Never set in the app.
  if (_callGuard && opts.guarded !== true) {
    const all = String(systemPrompt || '') + String(userPrompt || '');
    const ticket = _callGuard.open({ provider, model, promptChars: all.length, promptBytes: Buffer.byteLength(all, 'utf8'), maxTokens });
    let used = null; let failed = null;
    try {
      return await callProvider(provider, model, systemPrompt, userPrompt, maxTokens, responseFormat, { ...opts, guarded: true,
        onUsage: (u) => { used = u; if (typeof opts.onUsage === 'function') opts.onUsage(u); } });
    } catch (err) { failed = err; throw err; } finally { ticket.close(used, failed); }
  }
  // v3.3.x: null unless the caller threaded one through generateText.
  const signal = opts.signal || null;
  // Null unless the caller asked to stream. Built once here rather than per
  // branch so all three providers share one funnel — see makeDeltaEmitter for
  // the three contracts it enforces.
  const emit = makeDeltaEmitter(opts.onDelta, opts.streamCommit);
  // Cheapest possible cancellation point — before the client is even built.
  throwIfAborted(signal);

  // ── Google Gemini ────────────────────────────────────────────────────────
  if (provider === 'gemini') {
    const GoogleGenerativeAI = await loadGemini();
    const genAI = new GoogleGenerativeAI(getEffectiveKey('gemini'));
    const geminiModel = genAI.getGenerativeModel({
      model,
      systemInstruction: systemPrompt,
    });
    const generationConfig = { maxOutputTokens: maxTokens };
    if (responseFormat === 'json') {
      // Forces Gemini to output structurally valid JSON, preventing
      // unescaped markdown characters (backticks, quotes) from breaking parsing.
      generationConfig.responseMimeType = 'application/json';
    }
    // Fix round R3: only a caller that asked (opts.thinking), only a model measured as thinking.
    const geminiThinking = thinkingParamsFor('gemini', model, opts.thinking);
    if (geminiThinking) generationConfig.thinkingConfig = geminiThinking.thinkingConfig;
    // The two-branch call (rather than passing `{signal: undefined}`) keeps the
    // no-signal path byte-identical to the pre-cancellation code: the SDK sees
    // exactly the same one-argument invocation it always did.
    const geminiRequest = {
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig,
    };
    // ── TRANSPORT SPLIT, AND WHY EVERYTHING BELOW IT IS UNTOUCHED ──────────
    // `generateContentStream` returns `{stream, response}` where `response` is a
    // PROMISE for the SDK's own aggregation of the chunks — same shape
    // `generateContent` resolves to, with `usageMetadata` carried through
    // (last chunk wins, which is right: Gemini's final chunk holds the
    // cumulative totals), `candidates[0].finishReason` carried through, and
    // `.text()` installed by the same `addHelpers`. So the streaming arm
    // rebuilds a `{response}` object of exactly the shape the non-streaming arm
    // produces, and the truncation check, the usage report and the return below
    // read it identically. Nothing downstream of this branch knows which arm ran.
    //
    // DELIBERATELY NOT MIGRATING SDKs. @google/genai is the successor and is
    // where Gemini's thought parts are addressable; swapping it in is its own
    // release with its own verification, not a rider on this one.
    let result;
    if (emit) {
      const streamed = signal
        ? await geminiModel.generateContentStream(geminiRequest, { signal })
        : await geminiModel.generateContentStream(geminiRequest);
      // Park a no-op rejection handler on the aggregate promise BEFORE
      // iterating. Both it and the iterator settle from the same underlying
      // stream, so a mid-stream failure rejects both — and if the `for await`
      // throws first we abandon this promise, which Node would report as an
      // unhandled rejection. Attaching a handler marks it handled without
      // swallowing anything: the real rejection still surfaces, because the
      // line after the loop awaits this same promise.
      const aggregated = streamed.response;
      aggregated.catch(() => {});
      for await (const chunk of streamed.stream) {
        let piece = '';
        // Same guarded read as the truncation path below: a chunk can carry a
        // blocked or partless candidate, on which the SDK's `.text()` throws.
        // Swallowing here loses nothing — the aggregate `.text()` after the loop
        // raises the identical error, so a genuine block still fails the call.
        try { piece = chunk.text(); } catch { /* no text part in this chunk */ }
        if (piece) emit({ type: 'content', text: piece });
      }
      result = { response: await aggregated };
    } else {
      result = signal
        ? await geminiModel.generateContent(geminiRequest, { signal })
        : await geminiModel.generateContent(geminiRequest);
    }
    // NO REASONING DELTAS ON THIS PROVIDER, STATED RATHER THAN IMPLIED AWAY.
    // @google/generative-ai 0.24.1 has no notion of a thought part — the string
    // "thought" appears ZERO times in its dist bundle and its `getText()`
    // concatenates every part carrying `.text` with no discriminator. There is
    // therefore nothing to label as reasoning, and the app never requests
    // thoughts, so none arrive to be mislabelled as content. Gemini streams
    // content only; the reasoning half of this feature is Anthropic and
    // OpenRouter today.
    // v3.0.1-beta.8: detect output-budget truncation. Gemini returns
    // `finishReason: "MAX_TOKENS"` on the first candidate when its response
    // exceeded `maxOutputTokens`. Pre-fix this surfaced as the
    // "AI returned malformed JSON twice in a row" message at parseJSON time —
    // misleadingly framed as "transient" when in fact the next attempt would
    // hit the same wall.
    //
    // v3.0.7: routed through handleOutputTokenLimit — JSON mode still throws
    // (so ingest/compile fallbacks recover), but TEXT mode (chat, query) now
    // returns the partial answer with a note instead of hard-failing on a
    // misleading ingest-specific error.
    reportUsage(opts.onUsage, {
      provider: 'gemini', model,
      ...normalizeGeminiUsage(result?.response?.usageMetadata),
    });
    const finishReason = result?.response?.candidates?.[0]?.finishReason;
    if (finishReason === 'MAX_TOKENS') {
      let partial = '';
      try { partial = result.response.text(); } catch { /* candidate had no text part */ }
      return handleOutputTokenLimit('Gemini', maxTokens, responseFormat, partial);
    }
    return result.response.text();
  }

  // ── OpenRouter (OpenAI-compatible) ───────────────────────────────────────
  if (provider === 'openrouter') {
    return await callOpenRouter(model, systemPrompt, userPrompt, maxTokens, responseFormat, opts, signal, emit);
  }

  // ── Anthropic Claude ─────────────────────────────────────────────────────
  if (provider === 'anthropic') {
    return await callAnthropic(model, systemPrompt, userPrompt, maxTokens, responseFormat, opts, signal, emit);
  }

  // ── Unknown provider — THE `else` THAT IS THE POINT OF THIS STRUCTURE ─────
  // Until v3.15.0 the Anthropic call was UNCONDITIONAL: `if (provider ===
  // 'gemini') {…}` and then straight into
  // `new Anthropic({apiKey: getEffectiveKey('anthropic')})` with no test on
  // `provider` at all. It was unreachable only because resolveProviderDefault
  // could not return a third value.
  //
  // The moment a third provider existed, an OpenRouter request would have gone
  // to api.anthropic.com on the user's ANTHROPIC key, 404'd on an unrecognised
  // model id, been classified retryable by isModelNotFound, and WALKED THE
  // ANTHROPIC FALLBACK CHAIN — spending real Anthropic money on Sonnet while
  // the user believed they were on a free OpenRouter model. Silent, mis-billed,
  // and reported as success.
  //
  // Dispatch is now explicit and TOTAL: every arm names its provider and there
  // is no fall-through body. Adding a fourth provider to KNOWN_PROVIDERS
  // without a branch here lands on this throw — loudly, before any spend —
  // instead of being absorbed by whichever branch happened to be last.
  //
  // The message avoids every substring the recovery classifiers key on (no
  // "not found", no 429/503/"overloaded", no "output token limit") so it can
  // never be retried, nor used to walk a fallback chain.
  //
  // That claim used to cover only the FIXED literal, while the interpolated
  // provider id sailed straight past it — see undispatchableProviderMessage,
  // which now asks the real classifiers about the finished string and withholds
  // the id rather than let this throw be mistaken for a recoverable condition.
  throw new Error(undispatchableProviderMessage(provider));
}

/**
 * OpenRouter dispatch. Split out so `callProvider` reads as pure, total
 * dispatch — see the throw above for why that totality is load-bearing.
 *
 * Everything wire-shaped lives in openrouter-adapter.js; this function owns only
 * the three things that are llm.js's business: usage normalisation, the
 * truncation ladder, and refusing an empty answer.
 *
 * `emit` is the streaming delta funnel, threaded down from callProvider the same
 * way `signal` is rather than rebuilt here — one emitter per logical call is
 * what makes the commit marker inside it mean "this call has shown the user
 * something", not "this branch has". Null means the caller did not ask to
 * stream, and every use of it below is a two-arm branch on exactly that.
 */
/**
 * What every OpenRouter call is limited to (v4.24.0): the price the app shows, and the
 * no-storage hosts when this model has one. A model somebody already used and that has
 * none keeps working as before. Free models have no price to cap.
 */
export function openRouterCallLimits(modelId) {
  const e = findOfferableModel('openrouter', modelId);
  if (!e || isFreeModel(modelId)) return null;
  const price = getModelPrice(modelId);
  if (!price) return null;
  return { maxPrice: { input: price.input, output: price.output }, noStorage: noStorageOf(modelId) === true };
}

/**
 * ── A PRICE THAT ROSE WAITS FOR A PRESS (v4.24.0, money audit F1) ────────────
 * The list may be read again at any moment; a run that was started at one price must not go on
 * at a higher one. → { id, was, now } while OpenRouter's price of this model is above the one the
 * person agreed to (its first use, or their last yes), else null. callOpenRouter refuses such a
 * call before it is sent: the queue, Health, Team's brain, the MCP and every retry alike.
 */
export function openRouterPriceHold(modelId) {
  const now = isFreeModel(modelId) ? null : getModelPrice(modelId);
  const was = now ? agreedPrice(modelId) : null;
  return was && (now.input > was.input || now.output > was.output) ? { id: modelId, was, now: { input: now.input, output: now.output } } : null;
}
/** The press that shows the new price. `shown` must still be the price of the list, or nothing is kept. → true when agreed. */
export function agreeToOpenRouterPrice(modelId, shown = null) {
  const now = isOfferableModel('openrouter', modelId) && !isFreeModel(modelId) ? getModelPrice(modelId) : null;
  if (!now) return false;
  if (shown && !(shown.input >= now.input && shown.output >= now.output)) return false;
  return keepAgreedPrice(modelId, now);
}
let _priceReading = null;
/** The reading of the list that a refused call started, so a screen can wait for the new price. Never rejects. */
export function openRouterPriceReading() { return _priceReading || Promise.resolve(); }

async function callOpenRouter(model, systemPrompt, userPrompt, maxTokens, responseFormat, opts, signal, emit = null) {
  const apiKey = getEffectiveKey('openrouter');
  if (!apiKey) {
    throw new Error(
      '⚠ No OpenRouter API key found. Add one in Settings (it looks like "sk-or-v1-…").'
    );
  }
  const adapter = _openrouterAdapterFactory
    ? _openrouterAdapterFactory({ apiKey })
    : new OpenRouterAdapter({ apiKey });

  // ── STREAMING IS THE ADAPTER'S JOB; THIS IS PURE PASS-THROUGH ────────────
  // openrouter-adapter.js owns everything wire-shaped, SSE parsing included. Its
  // agreed contract: with `stream` truthy it parses the event stream itself,
  // calls `onDelta` per delta, and returns THE SAME normalised object it returns
  // today — `{text, finishReason, model, usage}` — reconstructed from the
  // stream. That is what lets every line below this call stay untouched: usage
  // normalisation, the truncation ladder and the empty-response refusal do not
  // know or care whether the bytes arrived in one piece or many.
  //
  // The keys are ADDED rather than always-present-and-falsy so the non-streaming
  // call is byte-identical to before — the adapter receives the exact object it
  // has always received, which also keeps every existing suite's adapter double
  // valid without touching it. Same two-arm shape this file uses for `signal`.
  const params = { model, systemPrompt, userPrompt, maxTokens, responseFormat, signal };
  const limits = openRouterCallLimits(model);
  if (limits) params.limits = limits;
  if (limits && !_openrouterAdapterFactory) {
    if (openRouterPriceHold(model)) {
      const e = new Error(`⚠ OpenRouter now asks more for "${String(model).replace(/[\r\n]+/g, ' ').slice(0, 80)}" than the price you agreed to. Nothing was spent, and nothing goes on at the new price by itself. ` +
        'Look at the new price under Settings › AI model & keys: agree to it there, or choose another model.');
      e.code = 'OPENROUTER_PRICE_CEILING'; e.curatorPriceRose = true;
      e.curatorDeterministic = true; // no retry, and no walk to another model
      throw e;
    }
    if (!agreedPrice(model)) keepAgreedPrice(model, limits.maxPrice);
  }
  if (emit) {
    params.stream = true;
    // `emit` already normalises `type` to exactly 'content' | 'reasoning' and
    // drops empties, so a delta shape the adapter gets wrong cannot reach the
    // caller as a third variant. Reasoning matters most on this provider: it is
    // where the dead air was measured (z-ai/glm-5.3-flash, reasoning at ~1.1 s
    // against first content at 38-58 s).
    params.onDelta = emit;
  }
  let res;
  try {
    res = await adapter.createChatCompletion(params);
  } catch (err) {
    // The price moved since the list was read: read it again (free), so the next press shows the new one.
    if (err && err.code === 'OPENROUTER_PRICE_CEILING' && !_openrouterAdapterFactory) {
      // What was refused is the most that was agreed to: a price that comes back higher waits for a yes.
      if (limits) keepAgreedPrice(model, limits.maxPrice);
      _priceReading = syncOpenRouterCatalogue({ timeoutMs: 20_000 }).then(() => {}, () => {});
    }
    throw err;
  }

  // Fired BEFORE the truncation check, matching both other providers: a
  // truncated response is a call that ran and was billed.
  //
  // `model:` carries the RESOLVED model from the response body, falling back to
  // the requested id only when the provider did not say. That is the v3.13.2
  // rule — report the outcome, never the request — and it matters more here
  // than anywhere else, because OpenRouter is a router: the id that answers is
  // the id that is billed, and it is what a cost line must name.
  reportUsage(opts.onUsage, {
    provider: 'openrouter',
    model: res.model || model,
    ...normalizeOpenRouterUsage(res.usage),
  });

  // OpenAI-compatible `finish_reason: "length"` is the output-budget
  // truncation. Routed through the same shared handler as the other two
  // providers so JSON mode still throws with the literal phrase "output token
  // limit" that isOutputTokenLimit() matches on — which is what makes ingest's
  // three recovery ladders and compile's full→concise→summary-only ladder fire.
  if (res.finishReason === 'length') {
    return handleOutputTokenLimit('OpenRouter', maxTokens, responseFormat, res.text);
  }

  // Defensive, and NOT the same condition as an empty string: a completion that
  // finished normally with no content at all is a real failure and must never
  // degrade into a silent empty answer written to a wiki page.
  if (typeof res.text !== 'string' || res.text.length === 0) {
    // `finishReason` is PROVIDER-CONTROLLED text arriving off the wire, which
    // makes it strictly MORE exposed than the dispatch throw's provider id: that
    // one can only be a value our own config resolved, whereas this is whatever
    // an aggregator echoes back, from an upstream set that rotates. Echoed while
    // it is inert — it is the single most useful field for diagnosing an empty
    // completion — and withheld when the finished message would read as
    // recoverable. That distinction matters here precisely BECAUSE this message
    // says "usually transient — try again": that is an instruction to the USER,
    // and a classifier claiming it would convert a MANUAL retry into four
    // automatic ones with backoff, or a walk down the fallback chain, spending
    // real money on a completion we already know came back empty.
    const shown = String(res.finishReason || 'unknown').replace(/[\r\n]+/g, ' ').slice(0, 40);
    const build = (reason) =>
      `⚠ OpenRouter returned an empty response (finish reason: ${reason}). ` +
      `This is usually transient — try again. If it persists, pick a different model in Settings.`;
    throw new Error(firstInertMessage([
      build(shown),
      build('withheld — it reads as a provider fault'),
    ]));
  }
  return res.text;
}

/**
 * TEST-ONLY seam, mirroring `__setAnthropicClientFactory`. Null in production,
 * where `new OpenRouterAdapter(...)` is used exactly as written. Resolved PER
 * CALL, never snapshotted at module load — a top-level `const adapter = …`
 * would make the override silently import-order dependent (the v3.1.0 finding).
 *
 * Note the adapter ALSO accepts an injected `fetchImpl`, so a suite has two
 * seams available: this one to swap the whole adapter, and that one to drive
 * the real adapter's real classifier against synthetic HTTP responses.
 */
let _openrouterAdapterFactory = null;
export function __setOpenRouterAdapterFactory(factory) {
  _openrouterAdapterFactory = typeof factory === 'function' ? factory : null;
}

/**
 * Anthropic dispatch. Body moved verbatim out of `callProvider` when dispatch
 * was made total; the logic, the clamp, the cache breakpoint, the streaming
 * transport and every comment below are unchanged.
 *
 * `emit` is the streaming delta funnel, threaded down from callProvider the same
 * way `signal` is. Null means the caller did not ask to stream, in which case
 * the listeners below are never attached and this function is byte-identical to
 * its pre-streaming self — including for the several suites whose Anthropic
 * double returns a bare `{finalMessage}` with no `.on`.
 */
async function callAnthropic(model, systemPrompt, userPrompt, maxTokens, responseFormat, opts, signal, emit = null) {
  // Note: Anthropic's API has no native JSON mode equivalent. Prompts that ask
  // for JSON rely on the "Return ONLY valid JSON" directive in the system prompt
  // plus the jsonrepair fallback in parseJSON (see src/brain/ingest.js).
  const anthropicOptions = { apiKey: getEffectiveKey('anthropic') };
  const client = _anthropicClientFactoryOverride
    ? _anthropicClientFactoryOverride(anthropicOptions)
    : new (await loadAnthropic())(_callGuard ? { ...anthropicOptions, maxRetries: 0 } : anthropicOptions); // the test round: one reservation, one call

  // Clamp to THIS model's hard output cap. Call sites pass 65536 (right for
  // Gemini), which the Anthropic API rejects outright as "max_tokens: 65536 >
  // 64000" on Haiku. Per-model since 2026-08-24: a flat 64000 silently halved
  // the real 128,000 ceiling of the Sonnet 5 / Sonnet 4.6 fallback rungs. An
  // unrecognised id resolves to the conservative 64000 — see
  // anthropicMaxOutputTokens.
  const effectiveMaxTokens = Math.min(maxTokens, anthropicMaxOutputTokens(model));

  // Use the streaming transport, NOT messages.create(). The SDK (>=0.39) throws
  // "Streaming is strongly recommended for operations that may take longer than
  // 10 minutes" for ANY non-streaming call whose max_tokens implies a computed
  // timeout over 10 min — which fires for any budget above ~21,333 tokens,
  // regardless of model or actual response time. messages.stream() uses a fixed
  // 600s timeout and skips that guard. .finalMessage() assembles and returns the
  // identical Message object, so the stop_reason / content checks below are
  // unchanged. (Compile + single-pass ingest both request 65536 → both hit this
  // on Anthropic before this fix.)
  const anthropicBody = {
    model,
    max_tokens: effectiveMaxTokens,
    system: systemPrompt,
    // Either the plain prompt string (unchanged payload) or a two-block split
    // with a cache breakpoint on the stable prefix — see buildAnthropicUserContent.
    messages: [{ role: 'user', content: buildAnthropicUserContent(userPrompt, opts.cachePrefixChars) }],
  };
  // Fix round R3: no extended thinking for a caller that asked to limit it (the planner).
  const anthropicThinking = thinkingParamsFor('anthropic', model, opts.thinking);
  if (anthropicThinking) anthropicBody.thinking = anthropicThinking.thinking;
  // Same two-branch shape as the Gemini call above, and for the same reason:
  // with no signal the SDK is invoked exactly as before. `RequestOptions.signal`
  // is honoured by messages.stream() (SDK 0.39) and aborts the HTTP request.
  //
  // v3.23: streaming is now ALSO the delta source, which is why this call is
  // hoisted into a local instead of being awaited inline — the listeners have to
  // be attached before `.finalMessage()` starts draining. `.finalMessage()`
  // itself is UNCHANGED and still the only thing awaited, so `stop_reason`,
  // `extractAnthropicText`, `normalizeAnthropicUsage` and
  // `handleOutputTokenLimit` all read exactly the object they read before.
  const stream = signal
    ? client.messages.stream(anthropicBody, { signal })
    : client.messages.stream(anthropicBody);
  if (emit) {
    // The SDK's MessageStream surfaces the two block types separately, which is
    // the whole reason Anthropic can distinguish scratchpad from answer without
    // us parsing SSE: `text` fires for text_delta, `thinking` for
    // thinking_delta. Attached only when streaming to the caller — an untouched
    // stream is byte-identical to the pre-change call, and a test double that
    // returns a bare `{finalMessage}` (as several suites in this repo do) stays
    // valid because `.on` is never reached.
    //
    // These are additive listeners, not a transport change: the message is still
    // assembled by, and read from, `.finalMessage()`. In particular the RETURN
    // value still comes from `extractAnthropicText`, which matches on
    // `type === 'text'` and so cannot admit a thinking block — the "reasoning is
    // never in the answer" rule is structural here rather than enforced.
    //
    // MEASURED, AND IT CONTRADICTS THE OBVIOUS EXPECTATION — do not "fix" the
    // empty-delta drop in makeDeltaEmitter to make reasoning appear here.
    // Live against `claude-sonnet-5` with an ingest-shaped prompt (the shape
    // CLAUDE.md warns a toy probe will not reproduce), 4 runs, every one
    // returning content blocks ["thinking", "text"]:
    //
    //   start:thinking 1 · delta:thinking_delta 1 · delta:signature_delta 1
    //   · start:text 1 · delta:text_delta 17
    //
    // So the thinking block is real and the SDK does fire `thinking` — but
    // `event.delta.thinking` is the EMPTY STRING, and the assembled block ends
    // up `thinking.length === 0` carrying only a `signature`. Anthropic returns
    // the deliberation ENCRYPTED, not as plaintext, for the body we send. The
    // reasoning listener is therefore correctly wired and currently delivers
    // nothing: 0 reasoning deltas across all 4 runs, with the ground-truth
    // block types confirming a thinking block existed each time.
    //
    // That makes the emitter's empty-drop LOAD-BEARING rather than defensive.
    // Without it every Anthropic call carrying a thinking block would emit a
    // `{type:'reasoning', text:''}` delta — which shows the user nothing and,
    // far worse, COMMITS the call, disabling the retry ladder and the fallback
    // walk for zero benefit. Anthropic's contribution to removing dead air is
    // its CONTENT stream (measured first content delta 3.1-4.8 s against a
    // ~10 s total on that prompt); the reasoning half of this feature is
    // OpenRouter's in practice today, which is also where it was measured to
    // matter most.
    //
    // The listener stays because it costs nothing and starts working the day
    // Anthropic surfaces summarised thinking text. Emitting a synthetic "the
    // model is thinking" signal in its place was considered and REJECTED: this
    // repo's v3.21.0 doctrine is that an indicator must never be advanced to
    // look busy, and inventing a delta the provider did not send is that.
    stream.on('text', (delta) => emit({ type: 'content', text: delta }));
    stream.on('thinking', (delta) => emit({ type: 'reasoning', text: delta }));
  }
  const message = await stream.finalMessage();
  // `.finalMessage()` assembles the streamed events into the same Message object
  // a non-streaming call returns, including the accumulated `usage` block.
  reportUsage(opts.onUsage, {
    provider: 'anthropic', model,
    ...normalizeAnthropicUsage(message?.usage),
  });
  // v3.0.1-beta.8: detect Anthropic output-budget truncation. When the model
  // hits `max_tokens` mid-response, Anthropic returns
  // `stop_reason: "max_tokens"` and the `text` field contains the partial
  // JSON. Pre-fix this manifested as a deterministic JSON parse failure that
  // the v3.0.1-beta.7 retry-with-stricter-JSON path could never resolve
  // (because the underlying issue was budget, not prompt obedience).
  //
  // Especially impactful for Anthropic users because they have no JSON-mode
  // safety net — Gemini's MAX_TOKENS check (above) catches the analogous
  // condition there.
  // v3.0.7: routed through handleOutputTokenLimit — JSON mode still throws
  // (preserving the "output token limit" phrase isOutputTokenLimit matches on,
  // so ingest/compile fallbacks recover), but TEXT mode (chat, query) returns
  // the partial answer with a note instead of a misleading ingest error.
  if (message.stop_reason === 'max_tokens') {
    // Position-independent: a truncated Sonnet 5 response is [thinking, text],
    // so first-block indexing handed handleOutputTokenLimit an EMPTY partial and
    // a cut-off-but-useful chat answer arrived as nothing but the truncation note.
    const partial = extractAnthropicText(message?.content) ?? '';
    return handleOutputTokenLimit('Claude', effectiveMaxTokens, responseFormat, partial);
  }
  // Defensive: there may be no text block at all if the assistant produced only
  // tool-use blocks (shouldn't happen for these prompts, but better to
  // surface a clear error than to throw an obscure "undefined.text"). This is
  // the ONLY remaining throw case — a text block that is merely not first is a
  // normal response and now extracts correctly.
  const answerText = extractAnthropicText(message?.content);
  if (answerText === null) {
    // Same rule as the OpenRouter site above, and for the same reason:
    // `stop_reason` is provider-supplied text off the wire. Anthropic's enum is
    // tighter than an aggregator's `finish_reason`, so this is the less likely
    // of the two to ever carry classifier vocabulary — but "no evidence a
    // provider does this today" is the argument that lets a latent defect ship,
    // and guarding one of two identical shapes is this repo's guard-applied-to-
    // an-instance-not-a-class pattern (v3.6.0 found four in one release). The
    // cost of closing it is one call to the shared helper.
    const shown = String(message.stop_reason || 'unknown').replace(/[\r\n]+/g, ' ').slice(0, 40);
    const build = (reason) =>
      `⚠ Claude returned no text content (stop_reason: ${reason}). ` +
      `This is rare and usually transient — try again. If it persists, switch ` +
      `provider in Settings.`;
    throw new Error(firstInertMessage([
      build(shown),
      build('withheld — it reads as a provider fault'),
    ]));
  }
  return answerText;
}

/**
 * The fallback rungs that may be walked FROM `headModel`.
 *
 * ── A CHAIN MAY DEGRADE CAPABILITY; IT MAY NOT START CHARGING YOU ──────────
 *
 * `FALLBACK_CHAINS` is unchanged and its semantics are unchanged. This adds ONE
 * subtraction, in one direction: a walk that starts from a FREE id may only
 * land on another free id.
 *
 * The case is concrete and was live before this guard. `FALLBACK_CHAINS.openrouter`
 * is `['ibm-granite/granite-4.0-h-micro']`, which is PAID; `minimax/minimax-m3:free`
 * is a shipped, offerable, build-lane entry that the provider has since removed
 * (measured 2026-09-16). A retirement-shaped 404 on that id — the one shape
 * `classifyNotFoundReason` is allowed to call `model-retired`, and the one that
 * keeps `.status = 404` so `isModelNotFound` fires — would have walked a user
 * who deliberately chose a zero-cost model onto a billed one, silently, and
 * reported success. `_activeFallback` would have told the UI afterwards; the
 * charge would already have happened.
 *
 * WHY HERE AND NOT IN THE TABLE. The table is a per-provider list and the
 * decision is a property of the PAIR (where you started, where you would land),
 * so it cannot be expressed by removing a rung — granite is the right rung for
 * every paid head on that provider. Pricing is read through `isFreeModel`,
 * which is the same registry `chargeForItem` consults, so free-ness here means
 * exactly what free-ness means to the money path.
 *
 * FAIL-SAFE DIRECTION, and its honest cost: a free model that is genuinely
 * retired now surfaces an error instead of degrading onto a paid rung. That is
 * the same trade the OpenRouter 404 classifier already takes — one visible
 * message and one click, against a silent charge — and it is narrower here,
 * because it fires only when the user's own pick was free.
 *
 * A PAID head is byte-unchanged: it gets the full chain, in order.
 */
function fallbackRungsFor(provider, headModel) {
  const rungs = FALLBACK_CHAINS[provider] || [];
  // v4.24.0 (owner, decision 8): never a DEARER model without asking. A developer's own
  // LLM_MODEL has no price here and keeps the whole chain.
  if (!isFreeModel(headModel)) {
    if (process.env.LLM_MODEL === headModel) return rungs;
    // Nor onto a name that a model nobody tested for building answers now (money audit F5).
    return rungs.filter((id) => compareModelCost(headModel, id) === 'similar' && (servedAs(id) === id || isBuildLaneModel(provider, id)));
  }
  const free = rungs.filter(id => isFreeModel(id));
  if (free.length !== rungs.length) {
    // stderr, never stdout — llm.js is imported by the MCP child process, which
    // reserves stdout for JSON-RPC frames (v2.5.2/v3.9.1).
    console.error(
      `[llm] "${String(headModel).replace(/[\r\n]+/g, ' ').slice(0, 80)}" is a free model, so ` +
      `${rungs.length - free.length} paid fallback rung(s) are withheld — a fallback may degrade ` +
      `capability, never start billing a user who chose not to be billed.`,
    );
  }
  return free;
}

/**
 * Call the active LLM with automatic fallback on model-not-found errors.
 *
 * Order of attempts:
 *   1. Primary model from DEFAULTS / LLM_MODEL env override
 *   2. Each entry in FALLBACK_CHAINS[provider]
 *
 * Only "model not found" errors trigger the next attempt. Any other error
 * (auth, rate-limit, network, 5xx) is re-thrown immediately so the outer
 * retry loop or caller can handle it appropriately.
 */
async function callLLM(systemPrompt, userPrompt, maxTokens, responseFormat, providerOverride = null, opts = {}) {
  // opts.model is the caller's per-call model choice, already narrowed to a
  // non-empty string by generateText and allow-listed inside getProviderInfo.
  // The fallback chain below is deliberately the PROVIDER's chain either way: if
  // a user-picked model is retired mid-session, the right recovery is still the
  // cheapest live model on that provider, not silence.
  const { provider, model } = getProviderInfo(providerOverride, opts.model || null);
  if (modelNeedsAnswer(provider, model)) throw makeModelGoneError(provider, model); // asked first, nothing spent
  // Deduped: a user-picked model that is ALSO a fallback rung (e.g. a deliberate
  // claude-sonnet-5) would otherwise be retried against its own 404 before the
  // walk moved on. A no-op for the default path — no chain contains its own
  // provider's default (asserted in test-chat-model.js §9).
  // opts.noFallback: the caller has its own second model (Ask's page choice), so no rung answers.
  const chain = opts.noFallback === true ? [model] : [...new Set([model, ...fallbackRungsFor(provider, model)])];
  let lastErr = null;

  for (let i = 0; i < chain.length; i++) {
    const candidate = chain[i];
    try {
      const result = await callProvider(provider, candidate, systemPrompt, userPrompt, maxTokens, responseFormat, opts);

      if (i === 0) {
        // Primary succeeded — clear any previous fallback state for this provider.
        // Diagnostics use console.error so this module is safe to import from
        // the MCP child process (stdout reserved for JSON-RPC) — v2.5.2.
        if (_activeFallback && _activeFallback.provider === provider) {
          console.error(`[llm] Primary model "${model}" is available again — clearing fallback state.`);
          _activeFallback = null;
        }
      } else {
        // A fallback succeeded — record for the UI to surface
        _activeFallback = {
          provider,
          requestedModel: chain[0],
          usingModel: candidate,
          at: new Date().toISOString(),
        };
        console.warn(
          `[llm] Primary model "${chain[0]}" is unavailable; using fallback "${candidate}". ` +
          `Please run "Check for Updates" in Settings to upgrade to a current model.`
        );
      }
      return result;
    } catch (err) {
      // Checked BEFORE isModelNotFound: walking the fallback chain on a cancel
      // would issue MORE provider calls (up to 5 more rungs) after the user
      // asked us to stop — the single worst thing this code could do here.
      if (isAbortError(err) || (opts.signal && opts.signal.aborted)) throw makeAbortError();
      // ── COMMIT-AT-FIRST-DELTA, THE SECOND OF ITS TWO READERS ──────────────
      // Same marker object generateText created, same rule, and it has to be
      // here for the same reason the deterministic gate below had to be: this
      // loop is INSIDE the retry ladder, so by the time the ladder's copy of the
      // check runs, the chain has already been walked and a second model has
      // already streamed its tokens on top of the first one's.
      //
      // This is strictly the worse of the two sites to be missing, because a
      // chain walk switches MODEL as well as attempt — the answer would change
      // voice mid-sentence, and `_activeFallback` would then report the wrong
      // model as the one that served.
      if (opts.streamCommit && opts.streamCommit.emitted) throw err;
      // ── DETERMINISTIC BEATS NOT-FOUND, AND IT MUST BE CHECKED FIRST ────────
      // `generateText`'s retry ladder already gates on this tag — but the ladder
      // wraps THIS loop, so by the time it runs the chain has already been
      // walked and the money already spent. The gate has to be here too.
      //
      // The case that forced it (MEASURED live 2026-08-28, see
      // openrouter-adapter.js's ROUTING_CONSTRAINT_404_CLAUSES): OpenRouter
      // answers **404** when no upstream can satisfy the parameters we require,
      // and answers it for an account data-policy mismatch too. Both are our own
      // constraints, not a retired model, and `isModelNotFound` cannot tell the
      // difference — so a capability mismatch was being converted into a walk
      // onto a PAID fallback rung the user never asked for. That is not what
      // this chain is for: it exists for RETIREMENT, where the model the user
      // picked has genuinely ceased to exist.
      //
      // FAIL-SAFE DIRECTION: the tag is opt-in and set by exactly one adapter,
      // so every Gemini and Anthropic path is byte-unchanged, and an untagged
      // error classifies exactly as it did before. A wrongly-tagged error costs
      // one visible message; a wrongly-walked one costs money, silently.
      if (isDeterministicProviderError(err)) throw err;
      if (isModelNotFound(err) && i < chain.length - 1) {
        console.warn(`[llm] Model "${candidate}" returned "not found"; trying fallback "${chain[i + 1]}"...`);
        lastErr = err;
        continue;
      }
      // v4.24.0: gone, and only dearer models are left. The person is asked: the sentence and the
      // code every screen already reads as "choose another model".
      if (isModelNotFound(err) && opts.noFallback !== true && isOfferableModel(provider, candidate)
          && (FALLBACK_CHAINS[provider] || []).some((id) => id !== candidate && !chain.includes(id))) {
        throw makeModelGoneError(provider, candidate);
      }
      // Non-deprecation error, or out of fallbacks — propagate
      throw err;
    }
  }
  // Should be unreachable — the loop either returns or throws — but be safe
  throw lastErr || new Error(`All ${provider} models failed`);
}

/**
 * Test-only surface. Lets an offline suite assert the standing invariants that
 * EVERY model id this app can run — default, fallback rung, or user-offerable —
 * is present in the price table and the output-cap map, so adding one without
 * its price fails the suite instead of silently downgrading the user's cost
 * warning to 'unknown', and adding one without its cap fails instead of
 * silently clamping to a conservative guess.
 */
export const __testing = {
  DEFAULTS, FALLBACK_CHAINS, MODEL_PRICES_USD_PER_MTOK, reportUsage,
  ANTHROPIC_MODEL_MAX_OUTPUT_TOKENS, GEMINI_MODEL_MAX_OUTPUT_TOKENS,
  OPENROUTER_MODEL_MAX_OUTPUT_TOKENS,
  PROMOTIONAL_PRICES, OFFERABLE_SUITABILITY,
  KNOWN_PROVIDERS, FREE_MODELS, TIERED_PRICE_MODELS, TIERED_PRICES, CACHE_READ_MULTIPLIER_BY_MODEL,
  // v3.72.1 — the as-of dates and the live-price registry, exposed so the
  // price-truth suite drives the real tables and the real recorder.
  PRICE_VERIFIED_ON, MEASURED_ON, recordLiveStaticPrices, liveStaticPriceFromRecord,
  capsFor, hasKnownPricePosture, hasTieredPricing, providerDisplayName,
  // v3.15.0 guards. Exposed so a suite can drive the real predicates rather than
  // reach them through a provider call: `looksLikeMovingAlias` is the id-shaped
  // half of the alias refusal (the record-shaped half is the adapter's mapper),
  // and `isDeterministicProviderError` is what stops a 39-second retry of a
  // failure that cannot succeed.
  looksLikeMovingAlias, isDeterministicProviderError,
  MODEL_GONE_CODE,
  // The free->paid fallback guard, exposed so a suite can drive the PAIR
  // decision directly. Reaching it through callLLM needs a provider double AND
  // a retirement-shaped 404; the end-to-end path is exercised too, but this is
  // what makes "a paid rung is withheld from a free head" provable in one line.
  fallbackRungsFor,
  // The streaming delta funnel. Exposed so a suite can drive its truth table
  // directly — empty-drop, type normalisation, commit-before-callback, and the
  // throwing-callback rule are four separate contracts, and reaching each of
  // them through a provider call would need four provider doubles to prove one
  // function. The real path is exercised too; this is the unit half.
  makeDeltaEmitter,
  // Transient-failure messaging. Exposed so a suite can EXECUTE the builders
  // for every provider — Gemini's SDK has no injectable client, so the
  // end-to-end path can only reach two of the three — and can drive
  // `providerRemedies` with prototype keys directly.
  PROVIDER_REMEDIES, providerRemedies,
  buildRateLimitMessage, buildServiceUnavailableMessage,
  is429, is503,
  // The retry ladder's own numbers, exposed so a suite drives the REAL delay
  // resolution rather than a re-implementation of it — the defect closed here
  // (a structured Retry-After with no consumer) is invisible to any test that
  // asserts on a copy of the precedence rules.
  parseRetryDelay, retryAfterSecondsFromHeaders, MAX_RETRIES, MAX_RETRY_SLEEP_MS,
  // The clock-derived rung, exposed separately so a suite can drive a SKEWED
  // clock deterministically instead of waiting for one. Its whole risk is that
  // it depends on `Date.now()`, so the injected `now` is the only way to test
  // the bound in both directions without making the suite time-dependent.
  retryDelayFromResetStamp, describeReportedLimit,
  // The private half of the model-resolution path, so a suite can assert the
  // build-lane refusal without having to reach it through a config write.
  applyModelOverride, defaultModelFor, storedSelection, resolveProviderDefault,
  callProvider,
  // Dynamic-price registry. Exposed so a suite can prove a free model registers
  // NO price (getModelPrice must stay null) and that a dynamic entry can never
  // shadow a hand-verified static one.
  registerDynamicPrice,
  // Exposed so the ordering suite can drive the REAL comparator with a free
  // (null-priced) entry directly — the coercion bug it exists to prevent is
  // invisible when only the sorted OUTPUT is inspected, because `null - n`
  // silently yields the right answer whenever free happens to be cheapest.
  compareOfferablePrice,
  dynamicPrices: _dynamicPrices,
  // Exposed so the suite can attempt to build a deliberately under-specified
  // entry and assert the factory REFUSES it — proving "a model may not be
  // offerable unless it is fully specified" is structural, not a convention.
  defineOfferableModel,
};
