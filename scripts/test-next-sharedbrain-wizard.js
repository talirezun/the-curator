/**
 * test-next-sharedbrain-wizard.js — OFFLINE suite for the Shared Brain SETUP
 * WIZARD and the connection card's stored-token check.
 *
 * Subject: src/public/next/views/shared-brain-wizard.js + views/shared.js +
 * views/shared.css, pinned against the real route contract in
 * src/routes/sharedbrain.js.
 *
 * No network, no API key, no server, no browser, no dependency. Every
 * function under test is lifted out of the LIVE source by brace-matching and
 * executed with `new Function` — the technique test-next-sharedbrain-admin.js
 * and test-next-settings-scroll-and-scale.js use, and for the reason
 * CLAUDE.md records at v3.0.17: "a test that proves a line exists proves
 * nothing about what it does."
 *
 * ── WHY THIS SUITE EXISTS ────────────────────────────────────────────────
 * v3.43.0 drove the whole Shared Brain flow end to end for the first time,
 * with two isolated instances and a real GitHub repository. What that run
 * found in the wizard was not a crash — every unit of it worked — but a set
 * of places where a person could not get through, or could not get out:
 *
 *   · GitHub's fine-grained token page defaults its **Resource owner** to
 *     the signed-in personal account, so an ORGANISATION's repository is
 *     simply absent from the picker with no error. Nothing in the app named
 *     the field. That is the cohort-killer: it presents as "the collaborator
 *     invitation never arrived".
 *   · GitHub's default **Expiration is 30 days**. Nothing named that either,
 *     so a cohort's pushes stop dead a month after setup, silently.
 *   · Editing the invite token after checking a PAT cleared the verdict in
 *     STATE (the H1 fix) and left the checked token sitting in the field
 *     under a green "verified" line — both describing a repository the
 *     invite no longer names.
 *   · A scrim click discarded a filled-in wizard instantly, including an
 *     admin token that had been minted, SHOWN ONCE, and is persisted only by
 *     the save on step 5.
 *   · Enter did nothing, anywhere. The panels are not a <form>, and every
 *     step change moves focus to the panel's <h3>.
 *
 * ── COVERED, BEHAVIOURALLY (the real functions run, both directions) ──────
 *   §1  stepCountLabel + the REAL goToStep writing it into the DOM
 *   §2  resourceOwnerSentence — one sentence, two renderings — and the REAL
 *       refreshPatStepCopy composing it from the invite metadata, escaped
 *   §3  patCheckRequest: the exact body that carries a live credential
 *   §4  patVerdict / patVerdictAccepts over every response the route emits
 *   §5  bindStep3 DRIVEN against a recording fetch: the Check token button,
 *       the debounce, the sequence guard, and what is stored on each verdict
 *   §6  isDirty + dismissDecision + discardConfirmText, and the REAL
 *       requestDismiss / showDiscardConfirm against a fake DOM
 *   §7  the invite-edit reset (F-14), driven through the REAL bindStep1
 *   §8  enterTargetId / primaryButtonId, per mode, per step, and the nulls
 *   §9  plainInviteError
 *   §10 the markup: what the panels actually say
 *   §11 the CSS: the heading focus ring, and the sheet's clip budget
 *   §12 the card's stored-token check (views/shared.js)
 *
 * ── NOT COVERED (stated, not implied away) ───────────────────────────────
 *   · Anything needing real layout or a real browser: whether step 2's
 *     Continue is REACHED by a scroll at 900px is asserted here as a
 *     stylesheet BUDGET (max-height + overflow), not as a measurement; the
 *     render was checked separately in a headless browser.
 *   · The routes themselves. Request shapes are pinned against the route
 *     source; no HTTP server runs here.
 *   · The clipboard, focus rings as pixels, and the actual GitHub calls.
 */

import { readFileSync } from 'node:fs';
import './test-helpers/net-globals.js'; // v3.99.2: the real net.js helpers, visible to lifted view functions
import { fileURLToPath } from 'node:url';
import path from 'node:path';
// REAL, not a stub (v3.58.0). panelAdminStep1 now puts its glossary behind the
// shared ⓘ mark, and §10 asserts that the glossary is still in this panel's
// markup — a stub returning '' would satisfy the ASSERTION while the user got
// nothing. shared/text.js takes no imports and guards on `typeof document`,
// so it loads headless. Same rule as `settingsBlock` in
// scripts/test-next-settings-sections.js: lift the thing that paints.
// v3.71.1: the wizard's ⓘ marks are shared/explainer.js's `explainerMark`
// (which renders through shared/text.js's renderInfoMark). The REAL kit, for
// the same reason: lift the thing that paints. Import-free and headless.
import { explainerHtml, explainerMark } from '../src/public/next/shared/explainer.js';
import { EXPLAINERS } from '../src/public/next/shared/explainers.js';
import { userMessageFrom, renderErrorDetail } from '../src/public/next/shared/net.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const R = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

const wizard = R('src/public/next/views/shared-brain-wizard.js');
const shared = R('src/public/next/views/shared.js');
const sharedCss = R('src/public/next/views/shared.css');
const appJs = R('src/public/next/app.js');
const routes = R('src/routes/sharedbrain.js');

let passed = 0, failed = 0;
function ok(cond, label) {
  if (cond) { passed++; console.log(`  \u001b[32m✓\u001b[0m ${label}`); }
  else { failed++; console.log(`  \u001b[31m✗ ${label}\u001b[0m`); }
}
function eq(a, b, label) { ok(a === b, `${label} (got ${JSON.stringify(a)})`); }
function section(t) { console.log(`\n${t}`); }

// ── Extraction ───────────────────────────────────────────────────────────
function extractFunction(src, name, where) {
  const marker = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:async\\s+)?function ${name}\\s*\\(`);
  const m = marker.exec(src);
  if (!m) throw new Error(`extractFunction: "${name}" not found in ${where}`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let p = src.indexOf('(', start), parenDepth = 0;
  for (; p < src.length; p++) {
    if (src[p] === '(') parenDepth++;
    else if (src[p] === ')') { parenDepth--; if (parenDepth === 0) { p++; break; } }
  }
  let i = src.indexOf('{', p), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) { i++; break; } }
  }
  const out = src.slice(start, i).replace(/^export\s+/, '');
  // Two tripwires, because several of these are one-liners and the usual
  // `\n}` heuristic would reject them: the text must END at a brace, and it
  // must PARSE. A desync has to fail loudly here, not later as a confusing
  // SyntaxError out of a 400-line new Function().
  if (!/\}$/.test(out)) throw new Error(`extractFunction: "${name}" desynced in ${where}`);
  try { new Function(out); } catch (e) { throw new Error(`extractFunction: "${name}" does not parse (${e.message})`); }
  return out;
}

/** Lifts a top-level `const NAME = …;`. String- and bracket-aware, so a ';'
 *  inside one of these long sentences cannot end the declaration early — and
 *  they are all long sentences. */
function extractConst(src, name, where) {
  const m = new RegExp(`(?:^|\\n)const ${name}\\s*=`).exec(src);
  if (!m) throw new Error(`extractConst: "${name}" not found in ${where}`);
  const start = m.index + (m[0].startsWith('\n') ? 1 : 0);
  let i = src.indexOf('=', start) + 1, depth = 0, quote = null;
  for (; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === '\\') { i++; continue; } if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ';' && depth === 0) { i++; break; }
  }
  const out = src.slice(start, i);
  if (!out.endsWith(';')) throw new Error(`extractConst: "${name}" did not terminate in ${where}`);
  return out;
}

/** The body of one function, for the few STRUCTURAL assertions that remain.
 *  Scoped to the function so a match in a neighbour cannot satisfy it. */
function bodyOf(src, name) { return extractFunction(src, name, 'shared-brain-wizard.js'); }

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
}

const ICON_STUB = 'function icon(name, size) { return "<svg data-icon=\\"" + name + "\\"></svg>"; }\n';
const ESCAPE = extractFunction(appJs, 'escapeHtml', 'app.js');

const WIZ_CONSTS = [
  'STEP_TOTAL', 'PAT_EXPIRY_WARNING', 'PAT_REFUSAL', 'INVITE_EDIT_RESET_NOTICE',
  'DIRTY_TEXT_FIELD_IDS', 'DEFAULT_BRANCH', 'PRIMARY_BUTTON_IDS',
  // v3.71.1: step 4's visible hint (what is irreversible about attribution).
  'ATTRIBUTION_FIXED_NOTE',
  // v4.5.1: the dismiss gestures and the reason the discard bar gives.
  'DISMISS_GESTURES', 'DISMISS_REASON',
  // v4.5.1 (Amendment 2): the "Your token" step's two cases.
  'PAT_KIND_LEAD', 'PAT_CASE_FINE_TITLE', 'PAT_CASE_CLASSIC_TITLE', 'PAT_CLASSIC_BREADTH', 'PAT_KIND_SOURCE',
  // v4.11.2 (A9): a drawer join's one four-step sequence.
  'DRAWER_JOIN_LABELS', 'DRAWER_JOIN_INDEX',
];
const PURE_FNS = [
  'stepCountLabel', 'stepSequence', 'repoOwnerOf', 'resourceOwnerSentence', 'patCheckRequest',
  'patVerdict', 'patVerdictAccepts', 'inviteEditResetNotice', 'plainInviteError',
  'isDirty', 'dismissDecision', 'discardConfirmText', 'primaryButtonId', 'enterTargetId',
  // v3.65.3
  'mirrorSlugForName', 'clashCheckRequest', 'clashMessage',
  // v4.5.1: a pre-ticked domain is not typing; a pasted GitHub link is a repo.
  'selectionChangedFrom', 'normalizeRepoInput', 'repoFormatError', 'classicTokenUrl',
  // v4.5.1 final round: navigate()'s question over a wizard holding typing.
  'wizardLeaveQuestion',
];

const pure = new Function(
  WIZ_CONSTS.map((n) => extractConst(wizard, n, 'wizard')).join('\n') + '\n' +
  PURE_FNS.map((n) => extractFunction(wizard, n, 'wizard')).join('\n\n') + '\n' +
  `return { ${PURE_FNS.join(', ')}, ${WIZ_CONSTS.join(', ')} };`
)();

// ── A DOM small enough to reason about, real enough to drive the code ────
//
// Hand-rolled rather than jsdom: zero dependencies is this repo's house rule
// for offline suites, and — the reason that rule earns its keep — a fixture
// whose behaviour you cannot see is how a guard ends up asserting against a
// shape the product cannot produce (the v3.17.1 lesson, recorded again in
// v3.35.0 where a hand-written fixture string WAS the fiction).
function makeEl(id, attrs) {
  const classes = new Set(String((attrs && attrs.className) || '').split(/\s+/).filter(Boolean));
  const el = {
    id,
    tagName: (attrs && attrs.tagName) || 'INPUT',
    type: (attrs && attrs.type) || 'text',
    value: (attrs && attrs.value) !== undefined ? attrs.value : '',
    disabled: !!(attrs && attrs.disabled),
    textContent: '',
    innerHTML: '',
    clicks: 0,
    focused: 0,
    isConnected: true,
    scrolled: 0,
    listeners: {},
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    },
    addEventListener(kind, fn) { (this.listeners[kind] = this.listeners[kind] || []).push(fn); },
    fire(kind, ev) { (this.listeners[kind] || []).forEach((fn) => fn(ev || {})); },
    click() { this.clicks++; this.fire('click', {}); },
    focus() { this.focused++; },
    scrollIntoView() { this.scrolled++; },
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    // `[data-field="x"]` children, created on first ask — the preview and
    // the review address their cells this way.
    children: {},
    querySelector(sel) {
      const m = /^\[data-field="([^"]+)"\]$/.exec(sel);
      if (!m) return null;
      if (!this.children[m[1]]) this.children[m[1]] = makeEl(m[1], { tagName: 'DD' });
      return this.children[m[1]];
    },
  };
  return el;
}

/** The wizard box: the REAL byId/goToStep/requestDismiss/bindStep1/bindStep3
 *  and friends, over a fake root. `closeWizard` and `populateDomains` are
 *  RECORDING STUBS — closeWizard tears down a real document and replaces
 *  module state, which is not what any assertion here is about; what matters
 *  is WHETHER it was called, and that is exactly what the stub records. */
const DOM_FNS = [
  'isFresh', 'byId', 'qsa', 'setInviteMetadata', 'resetPatVerdict', 'currentValidatedPat',
  'isSaveBlocking', 'requestDismiss', 'dirtySignals', 'showDiscardConfirm', 'hideDiscardConfirm',
  'goToStep', 'refreshStep2Links', 'refreshPatCreateLink', 'refreshPatStepCopy',
  'hasPatToClear', 'onInviteTokenEdited', 'bindStep1', 'bindStep3',
  'fillInvitePreview', // v4.11.1: step 1's preview, shared with the drawer's read invite (V-2 a)
  'appendSupportLine', // wave 3: setValidation / setErrorText put the support line under the sentence
  // v3.65.3: the early clash check and the create-mode invite mint are
  // REAL here, so a driven step 1 exercises them rather than a stub.
  'checkClash', 'mintInvite', 'isReadOnlyVerdict',
  // v4.5.1: the chrome's real listeners (no scrim dismiss; Discard is a gesture).
  'bindChrome',
  // v4.5.1 final round: navigate() asks; Keep editing returns to the field.
  'typedFieldInView', 'sharedBrainWizardHoldsTyping', 'sharedBrainWizardLeaveQuestion', 'returnFocusToSharedBrainWizard',
];
const DOM_CONSTS = ['STEP_PANELS', 'STEP_LABELS', 'ALL_PANEL_IDS', ...WIZ_CONSTS];

function makeBox(opts) {
  const o = opts || {};
  const els = new Map();
  for (const [id, attrs] of Object.entries(o.elements || {})) els.set(id, makeEl(id, attrs));
  const rec = {
    closed: 0, populated: 0, fetches: [], timers: [], activeElement: null,
    el: (id) => els.get(id) || null,
    ensure: (id, attrs) => { if (!els.has(id)) els.set(id, makeEl(id, attrs)); return els.get(id); },
    flush: () => { const t = rec.timers.splice(0); t.forEach((fn) => fn && fn()); },
  };
  const root = {
    querySelector: (sel) => {
      if (sel.startsWith('#')) return els.get(sel.slice(1)) || null;
      // The shown step (o.panel: the ids on it), for typedFieldInView.
      if (sel === '.sbw-panel:not(.sbw-hidden)' && o.panel) return { querySelector: (q) => (q.startsWith('#') && o.panel.includes(q.slice(1)) ? (els.get(q.slice(1)) || null) : null) };
      if (sel === '.sbw-panel:not(.sbw-hidden) h3' && o.panel) return rec.ensure('panel-h3', { tagName: 'H3' });
      return null;
    },
    querySelectorAll: () => [],
    contains: () => true,
  };
  const state = Object.assign({
    mode: 'join', step: 1, inviteMetadata: null,
    step1Seq: 0, step1Debounce: null,
    pat: '', patValidation: null, patValidatedRepo: null, patSeq: 0, patDebounce: null,
    selectedDomains: new Set(), displayName: '', attributeByName: false,
    consent: false, saveInProgress: false, discardConfirmOpen: false,
    slugManuallyEdited: false, generatedInviteToken: null, generatedAdminToken: null,
  }, o.state || {});

  const src =
    'let root = HOST_ROOT;\n' +
    'let state = HOST_STATE;\n' +
    'let wizardGen = 1;\n' +
    ESCAPE + '\n' +
    DOM_CONSTS.map((n) => extractConst(wizard, n, 'wizard')).join('\n') + '\n' +
    PURE_FNS.map((n) => extractFunction(wizard, n, 'wizard')).join('\n\n') + '\n' +
    DOM_FNS.map((n) => extractFunction(wizard, n, 'wizard')).join('\n\n') + '\n' +
    'function closeWizard() { REC.closed++; }\n' +
    'function populateDomains() { REC.populated++; }\n' +
    `return { ${DOM_FNS.join(', ')}, ${PURE_FNS.join(', ')}, state: () => state, bumpGen: () => { wizardGen++; } };`;

  const api = new Function(
    'HOST_ROOT', 'HOST_STATE', 'REC', 'document', 'fetch', 'setTimeout', 'clearTimeout',
    src
  )(
    root, state, rec,
    { get activeElement() { return rec.activeElement; } },
    async (url, init) => {
      rec.fetches.push({ url, init });
      const answer = (o.responses && o.responses[url]) || o.response || { ok: true, body: { valid: true, hasWriteAccess: true, repoFullName: 'org/cohort' } };
      return { ok: answer.ok !== false, json: async () => answer.body };
    },
    (fn) => { rec.timers.push(fn); return rec.timers.length; },
    () => {}
  );
  return { api, rec, state, els };
}

// ═════════════════════════════════════════════════════════════════════════
section('§0  The extraction is real, and the harness can fail');
// ═════════════════════════════════════════════════════════════════════════
ok(typeof pure.stepCountLabel === 'function' && typeof pure.enterTargetId === 'function',
  'the pure decision layer extracts and evaluates as real functions');
ok(pure.PAT_EXPIRY_WARNING.length > 40 && /30 days/.test(pure.PAT_EXPIRY_WARNING),
  'extractConst lifted a whole multi-clause sentence, not a fragment up to its first “;”');
{
  // ANTI-VACUITY. Every section below asserts "the real function answers X".
  // If extraction silently produced something inert, those would all pass on
  // a stub. This drives a function to a KNOWN-WRONG argument and requires
  // the answer to differ, so the box is proven to be computing.
  ok(pure.stepCountLabel(3, 5) !== pure.stepCountLabel(4, 5),
    'control: the same function answers differently for different inputs — the box is executing, not echoing');
}

// ═════════════════════════════════════════════════════════════════════════
section('§1  "Step N of 5" — computed, and written into the DOM by goToStep');
// ═════════════════════════════════════════════════════════════════════════
eq(pure.stepCountLabel(1, 5), 'Step 1 of 5', 'the first step');
eq(pure.stepCountLabel(5, 5), 'Step 5 of 5', 'the last');
eq(pure.stepCountLabel(6, 5), '', 'a step past the end renders NOTHING rather than a confident lie');
eq(pure.stepCountLabel(0, 5), '', '…and so does a step before the start');
eq(pure.stepCountLabel('x', 5), '', '…and so does a non-number');
eq(pure.STEP_TOTAL, 5, 'the total is the constant, not a literal typed into the label');
{
  const box = makeBox({ elements: { 'sbw-stepcount': { tagName: 'P' } } });
  box.api.goToStep(3, 1);
  eq(box.els.get('sbw-stepcount').textContent, 'Step 3 of 5',
    'the REAL goToStep writes the counter — driven, not grepped');
  box.api.goToStep(1, 1);
  eq(box.els.get('sbw-stepcount').textContent, 'Step 1 of 5', '…and rewrites it on the way back');
  // The stale-generation guard applies to this like everything else.
  box.api.goToStep(4, 99);
  eq(box.els.get('sbw-stepcount').textContent, 'Step 1 of 5',
    '…and a stale generation writes nothing at all');
}

// ═════════════════════════════════════════════════════════════════════════
section('§2  Resource owner — the sentence that decides whether a group works');
// ═════════════════════════════════════════════════════════════════════════
{
  const meta = { repo: 'acme-labs/cohort-brain', name: 'Group' };
  eq(pure.repoOwnerOf(meta), 'acme-labs', 'the owner is the half before the slash');
  eq(pure.repoOwnerOf({ repo: '' }), '', 'no repo, no owner');
  eq(pure.repoOwnerOf(null), '', '…and no metadata at all is not a crash');

  const plain = pure.resourceOwnerSentence(meta);
  ok(plain.includes('acme-labs'), 'the sentence names the OWNER from the invite');
  ok(/resource owner/i.test(plain) && /will not appear/i.test(plain),
    '…names the FIELD, and says what happens if it is wrong — the failure is silent on GitHub');
  const fallback = pure.resourceOwnerSentence(null);
  ok(!/undefined|null/.test(fallback) && /resource owner/i.test(fallback),
    'with no metadata it names the field and describes the owner rather than printing an empty name');

  // ONE sentence, TWO renderings. The wrap callback is the whole reason
  // this is not two strings that can drift.
  const html = pure.resourceOwnerSentence(meta, (v) => '<strong>' + v + '</strong>');
  eq(html, plain.replace('acme-labs', '<strong>acme-labs</strong>'),
    'the HTML rendering is the plain one with only the owner wrapped — they cannot drift');
}
{
  const box = makeBox({
    state: { inviteMetadata: { repo: 'acme-labs/cohort-brain' } },
    elements: { 'sbw-pat-owner': { tagName: 'SPAN' }, 'sbw-stepcount': { tagName: 'P' } },
  });
  box.api.refreshPatStepCopy();
  ok(/<strong>acme-labs<\/strong>/.test(box.els.get('sbw-pat-owner').innerHTML),
    'the REAL refreshPatStepCopy composes it into the panel');
  // Panel entry, not panel exit — rule 1. Driven: goToStep(3) must fill it.
  const box2 = makeBox({
    state: { inviteMetadata: { repo: 'acme-labs/cohort-brain' } },
    elements: { 'sbw-pat-owner': { tagName: 'SPAN' }, 'sbw-stepcount': { tagName: 'P' } },
  });
  eq(box2.els.get('sbw-pat-owner').innerHTML, '', 'before entering step 3 the slot is empty');
  box2.api.goToStep(3, 1);
  ok(/acme-labs/.test(box2.els.get('sbw-pat-owner').innerHTML),
    '…and ENTERING step 3 fills it (rule 1: population on entry, never on leaving the previous panel)');
}
{
  // The owner is the one value in that sentence that comes from data, and it
  // reaches innerHTML. It is escaped at the sink.
  const box = makeBox({
    state: { inviteMetadata: { repo: '<img src=x onerror=alert(1)>/repo' } },
    elements: { 'sbw-pat-owner': { tagName: 'SPAN' } },
  });
  box.api.refreshPatStepCopy();
  const out = box.els.get('sbw-pat-owner').innerHTML;
  ok(!/<img/.test(out) && /&lt;img/.test(out),
    'a hostile owner name is ESCAPED before it reaches innerHTML');
}

// ═════════════════════════════════════════════════════════════════════════
section('§3  The request that carries a live credential');
// ═════════════════════════════════════════════════════════════════════════
{
  const meta = { repo: 'org/cohort' };
  const req = pure.patCheckRequest(meta, '  github_pat_11ABCDEFG0abcdefghij  ');
  ok(req.ok === true, 'a plausible token builds a request');
  eq(req.url, '/api/sharedbrain/validate-pat', 'to the route that exists');
  eq(req.method, 'POST', 'by POST');
  eq(Object.keys(req.body).sort().join(','), 'pat,repo',
    'the body carries EXACTLY repo and pat — nothing else travels with a credential');
  eq(req.body.pat, 'github_pat_11ABCDEFG0abcdefghij', 'the token is trimmed, not mangled');
  eq(req.body.repo, 'org/cohort', 'and the repo is the invite’s, not anything typed');

  eq(pure.patCheckRequest(meta, '').code, 'empty', 'an empty field is refused locally');
  eq(pure.patCheckRequest(meta, '   ').code, 'empty', '…whitespace counts as empty');
  eq(pure.patCheckRequest(meta, 'github_pat_1').code, 'short', 'a half-pasted token is refused locally');
  eq(pure.patCheckRequest(null, 'github_pat_11ABCDEFG0abcdefghij').code, 'no-meta',
    'and with no invite metadata there is no repo to check against');
  ok(pure.patCheckRequest(meta, '').ok === false && pure.patCheckRequest(meta, '').body === undefined,
    'a refusal carries NO body — a refused check cannot leak a partial token to the network');

  // The 20-char floor is the SERVER's, mirrored so a half-paste never
  // becomes a 400 the user has to interpret.
  ok(/pat\.length < 20|length < 20/.test(stripComments(routes)),
    'control: the route really does floor the token length at 20, which is what this read-only copies');
}
{
  // The two refusal tables differ, and that difference is the point: the
  // same short token is a nudge mid-paste and an error after a press.
  const t = pure.PAT_REFUSAL.typing, b = pure.PAT_REFUSAL.button;
  eq(t.empty, null, 'clearing the field mid-typing says nothing — an empty field is not an error');
  ok(Array.isArray(b.empty) && b.empty[0] === 'error',
    'but pressing Check token on an empty field always answers');
  eq(t.short[0], 'checking', 'a short token mid-paste is a neutral "keep going"');
  eq(b.short[0], 'error', '…and the same token after a deliberate press is a refusal');
  ok(b.short[1] !== t.short[1], '…with different words, because the user did different things');
}

// ═════════════════════════════════════════════════════════════════════════
section('§4  GitHub’s verdict → the one message both entry points show');
// ═════════════════════════════════════════════════════════════════════════
{
  const meta = { repo: 'org/cohort' };
  const good = pure.patVerdict({ valid: true, hasWriteAccess: true, repoFullName: 'org/cohort' }, meta);
  eq(good.kind, 'ok', 'a write-capable token is ok');
  ok(/org\/cohort/.test(good.message), '…and the message names what it authenticated against');

  const ro = pure.patVerdict({ valid: true, hasWriteAccess: false }, meta);
  eq(ro.kind, 'warn', 'a GitHub read-only token is a WARNING, not an error — read-only membership is supported');
  ok(/get updates/i.test(ro.message) && /Read AND write/.test(ro.message),
    '…and says both what it can do and how to fix it');

  const bad = pure.patVerdict({ valid: false, error: 'GitHub rejected the token (401/403).' }, meta);
  eq(bad.kind, 'error', 'a rejection is an error');
  eq(bad.message, 'GitHub rejected the token (401/403).', '…and relays the server’s own diagnosis verbatim');
  eq(pure.patVerdict({ valid: false }, meta).kind, 'error', 'a rejection with no prose is still an error');
  eq(pure.patVerdict(null, meta).kind, 'error', 'and an unreadable answer is an error, never a pass');

  ok(pure.patVerdictAccepts(good) && pure.patVerdictAccepts(ro), 'ok and warn both let the user continue');
  ok(!pure.patVerdictAccepts(bad) && !pure.patVerdictAccepts(null),
    'an error — and a missing verdict — do not');

  // Pinned against the route: these are the exact fields it returns.
  const routeCode = stripComments(routes);
  ok(/valid: true,\s*\n?\s*hasWriteAccess/.test(routeCode) && /repoFullName/.test(routeCode),
    'control: valid / hasWriteAccess / repoFullName are the route’s own field names');
}

// ═════════════════════════════════════════════════════════════════════════
section('§5  Step 3 DRIVEN: one checker, two triggers, one recording fetch');
// ═════════════════════════════════════════════════════════════════════════
function step3Box(opts) {
  const o = opts || {};
  const box = makeBox({
    state: Object.assign({ inviteMetadata: { repo: 'org/cohort' }, step: 3 }, o.state),
    response: o.response,
    elements: {
      'sbw-pat-input': { tagName: 'INPUT', type: 'password', value: o.value === undefined ? '' : o.value },
      'sbw-pat-validation': { tagName: 'DIV', className: 'sbw-status sbw-hidden' },
      'sbw-step3-next': { tagName: 'BUTTON', disabled: true },
      'sbw-pat-check': { tagName: 'BUTTON' },
    },
  });
  box.api.bindStep3();
  return box;
}
{
  const box = step3Box({ value: 'github_pat_11ABCDEFG0abcdefghij' });
  box.els.get('sbw-pat-check').click();
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  eq(box.rec.fetches.length, 1, 'the Check token button issues exactly one request');
  const f = box.rec.fetches[0];
  eq(f.url, '/api/sharedbrain/validate-pat', '…to the validate route');
  eq(f.init.method, 'POST', '…by POST');
  eq(JSON.parse(f.init.body).pat, 'github_pat_11ABCDEFG0abcdefghij',
    '…carrying the token from the field');
  eq(JSON.parse(f.init.body).repo, 'org/cohort', '…and the repo from the invite');
  ok(!/github_pat_/.test(f.url), 'the token is NEVER placed in the URL');
  eq(box.state.pat, 'github_pat_11ABCDEFG0abcdefghij', 'a valid verdict stores the token');
  eq(box.state.patValidatedRepo, 'org/cohort',
    '…recorded against the repo it was actually checked for (the H1 rule)');
  eq(box.els.get('sbw-step3-next').disabled, false, '…and Continue unlocks');
  ok(/sbw-status-ok/.test(box.els.get('sbw-pat-validation').className),
    '…with the verdict shown in the same place the debounce uses');
}
{
  const box = step3Box({ value: 'nope' });
  box.els.get('sbw-pat-check').click();
  await Promise.resolve();
  eq(box.rec.fetches.length, 0, 'a too-short token is refused LOCALLY — nothing leaves the browser');
  ok(/sbw-status-error/.test(box.els.get('sbw-pat-validation').className),
    '…and the deliberate press still gets an answer');
  eq(box.state.pat, '', '…and nothing is stored');
}
{
  const box = step3Box({
    value: 'github_pat_11ABCDEFG0abcdefghij',
    response: { ok: true, body: { valid: false, error: 'GitHub rejected the token (401/403).' } },
  });
  box.state.pat = 'stale-previously-accepted';
  box.state.patValidation = { valid: true };
  box.state.patValidatedRepo = 'org/cohort';
  box.els.get('sbw-pat-check').click();
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  eq(box.state.pat, '', 'a REJECTION clears a previously-accepted token rather than leaving it standing');
  eq(box.state.patValidatedRepo, null, '…and the repo it was accepted for');
  eq(box.els.get('sbw-step3-next').disabled, true, '…and re-locks Continue');
}
{
  // The debounce path: typing does not fetch until the timer runs, and the
  // timer is gated on the sequence so a superseded keystroke never sends.
  const box = step3Box({});
  const input = box.els.get('sbw-pat-input');
  input.value = 'github_pat_11ABCDEFG0abcdefghij';
  input.fire('input');
  eq(box.rec.fetches.length, 0, 'typing schedules a check rather than firing one per keystroke');
  box.rec.flush();
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  eq(box.rec.fetches.length, 1, '…and the scheduled check does fire');
  eq(box.state.pat, 'github_pat_11ABCDEFG0abcdefghij', '…storing the same token the button would');
}
{
  const box = step3Box({});
  const input = box.els.get('sbw-pat-input');
  input.value = 'github_pat_11ABCDEFG0abcdefghij';
  input.fire('input');          // schedules timer A
  input.value = 'github_pat_22ZYXWVUTS9zyxwvutsr';
  input.fire('input');          // supersedes it (patSeq bumps)
  box.rec.flush();              // both timers run
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  eq(box.rec.fetches.length, 1,
    'a superseded keystroke never reaches the network — the sequence guard gates the SEND, not just the response');
  eq(JSON.parse(box.rec.fetches[0].init.body).pat, 'github_pat_22ZYXWVUTS9zyxwvutsr',
    '…and the one request carries the token that is actually in the field');
}
{
  const box = step3Box({ value: 'github_pat_11ABCDEFG0abcdefghij' });
  box.els.get('sbw-pat-check').click();   // the request leaves…
  box.api.bumpGen();                       // …and THEN the wizard is closed and reopened
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  eq(box.rec.fetches.length, 1, 'control: the request really was in flight when the wizard was reopened');
  eq(box.state.pat, '', 'a response landing after a close-and-reopen is discarded, not aliased into the new session');
}

// ═════════════════════════════════════════════════════════════════════════
section('§6  The discard guard — a scrim click can no longer destroy a token');
// ═════════════════════════════════════════════════════════════════════════
{
  const empty = { typedFields: 0, branchChanged: false, validatedPat: false, selectedDomains: 0, generatedInvite: false, consent: false };
  ok(!pure.isDirty(empty), 'an untouched wizard is not dirty');
  ok(!pure.isDirty(null), '…and neither is a missing signal set');
  ok(pure.isDirty({ ...empty, typedFields: 1 }), 'one typed field is dirty');
  ok(pure.isDirty({ ...empty, branchChanged: true }), 'a changed branch is dirty');
  ok(pure.isDirty({ ...empty, validatedPat: true }), 'a checked token is dirty');
  ok(pure.isDirty({ ...empty, selectedDomains: 1 }), 'a picked domain is dirty');
  ok(pure.isDirty({ ...empty, generatedInvite: true }),
    'AND A MINTED INVITE IS DIRTY — by then the admin code has been shown once and is saved only at step 5');
  ok(pure.isDirty({ ...empty, consent: true }), 'a ticked consent box is dirty');
}
{
  const d = (o) => pure.dismissDecision(o);
  eq(d({ saveInProgress: true, dirty: true, confirmOpen: false }), 'blocked',
    'a save in flight refuses every dismiss gesture (M3), dirty or not');
  eq(d({ saveInProgress: true, dirty: false, confirmOpen: true }), 'blocked',
    '…and outranks the guard itself');
  eq(d({ saveInProgress: false, dirty: true, confirmOpen: false }), 'confirm',
    'a dirty wizard asks before closing');
  eq(d({ saveInProgress: false, dirty: false, confirmOpen: false }), 'close',
    'an untouched one just closes — no confirm nobody needs');
  // RETIRED (v4.5.1, REPRO-sb-wizard-dismiss): "A SECOND GESTURE CLOSES".
  // It was the mechanism that wiped the owner's typed token twice: with the
  // bar up, a second stray click on the backdrop, a second Escape or Enter on
  // the focused Discard closed the wizard. Replaced by: only Discard discards.
  const dirtyOpen = { saveInProgress: false, dirty: true, confirmOpen: true };
  eq(d({ ...dirtyOpen, gesture: 'escape' }), 'keep',
    'with the bar up, a second Escape means KEEP EDITING — never a close');
  eq(d({ ...dirtyOpen, gesture: 'close' }), 'confirm',
    '…a second Close (×) leaves the question up');
  eq(d({ ...dirtyOpen, gesture: 'cancel' }), 'confirm',
    '…and so does a second Cancel');
  eq(d({ ...dirtyOpen, gesture: undefined }), 'confirm',
    '…and a gesture with no name is not a discard either');
  eq(d({ ...dirtyOpen, gesture: 'discard' }), 'close',
    'ONLY THE DISCARD BUTTON closes a dirty wizard with the bar up');
  for (const g of ['escape', 'close', 'cancel', undefined]) {
    eq(d({ saveInProgress: false, dirty: true, confirmOpen: false, gesture: g }), 'confirm',
      'a dirty wizard asks first, whatever the gesture (' + g + ')');
  }
  eq(d({ saveInProgress: true, dirty: true, confirmOpen: true, gesture: 'discard' }), 'blocked',
    'a save in flight refuses even Discard (M3)');
  ok(pure.DISMISS_GESTURES.indexOf('scrim') === -1 && pure.DISMISS_GESTURES.indexOf('backdrop') === -1,
    'the backdrop is not a dismiss gesture at all');
}
{
  // v4.5.1 (the Shared Brain builder's request): a domain pre-ticked by
  // "Join" on a domain page is not typing.
  const empty = { typedFields: 0, branchChanged: false, validatedPat: false, generatedInvite: false, consent: false };
  ok(!pure.isDirty({ ...empty, selectedDomains: 1, selectionChanged: false }),
    'a wizard whose only change is the domain its opener pre-ticked is NOT dirty');
  ok(pure.isDirty({ ...empty, selectedDomains: 2, selectionChanged: true }),
    '…a domain the user ticked themselves IS');
  ok(pure.isDirty({ ...empty, selectedDomains: 0, selectionChanged: true }),
    '…and so is un-ticking the pre-ticked one');
  eq(pure.selectionChangedFrom(new Set(['alpha']), ['alpha']), false, 'the same set as the opener ticked: unchanged');
  eq(pure.selectionChangedFrom(new Set(['alpha', 'beta']), ['alpha']), true, 'one more: changed');
  eq(pure.selectionChangedFrom(new Set(['beta']), ['alpha']), true, 'a different one of the same size: changed');
  eq(pure.selectionChangedFrom(new Set(), []), false, 'nothing ticked, nothing pre-ticked: unchanged');
}
{
  // v4.5.1: the Repository field takes a pasted GitHub link.
  const n = pure.normalizeRepoInput;
  for (const [typed, want] of [
    ['https://github.com/my-org/cohort-brain', 'my-org/cohort-brain'],
    ['https://github.com/my-org/cohort-brain.git', 'my-org/cohort-brain'],
    ['https://github.com/my-org/cohort-brain/', 'my-org/cohort-brain'],
    ['http://www.github.com/my-org/cohort-brain.git/', 'my-org/cohort-brain'],
    ['HTTPS://GitHub.com/My-Org/Brain', 'My-Org/Brain'],
    ['github.com/my-org/cohort-brain', 'my-org/cohort-brain'],
    ['  my-org/cohort-brain  ', 'my-org/cohort-brain'],
    ['my-org/cohort-brain', 'my-org/cohort-brain'],
  ]) eq(n(typed), want, 'Repository "' + typed + '" → "' + want + '"');
  eq(n('https://gitlab.com/a/b'), 'gitlab.com/a/b', 'another host is not rewritten into something it is not (the format check then names it)');
  ok(!/space/i.test(pure.repoFormatError('gitlab.com/a/b')), 'the format error does not mention spaces when there are none');
  ok(/space/i.test(pure.repoFormatError('my org/brain')), '…and does when there are');
  ok(/owner\/name/.test(pure.repoFormatError('x')), '…and always names the owner/name shape');
  ok(/^https:\/\/github\.com\/settings\/tokens\/new\?scopes=repo&description=/.test(pure.classicTokenUrl('Curator Shared Brain - C')),
    'the classic token link asks for the repo scope only, with the name filled in');
}
{
  const sig = { typedFields: 1, generatedInvite: false };
  ok(/Discard what you typed\?/.test(pure.discardConfirmText(sig)), 'the guard asks the question plainly');
  ok(/^You pressed Escape\. /.test(pure.discardConfirmText(sig, 'escape')), 'the bar says WHY it appeared — Escape');
  ok(/^You pressed Close\. /.test(pure.discardConfirmText(sig, 'close')), '…Close');
  ok(/^You pressed Cancel\. /.test(pure.discardConfirmText(sig, 'cancel')), '…Cancel');
  ok(!/admin code/i.test(pure.discardConfirmText(sig)),
    '…and does not mention an admin code that was never minted');
  ok(/admin code/i.test(pure.discardConfirmText({ ...sig, generatedInvite: true })),
    '…but names it when one HAS been minted, because that is the thing being destroyed');
}
{
  // The REAL requestDismiss, over a fake DOM.
  const els = {
    'sbw-discard': { tagName: 'DIV', className: 'sbw-discard sbw-hidden' },
    'sbw-discard-text': { tagName: 'SPAN' },
    'sbw-discard-yes': { tagName: 'BUTTON' },
    'sbw-discard-no': { tagName: 'BUTTON' },
    'sbw-admin-branch': { tagName: 'INPUT', value: 'main' },
    'sbw-admin-repo': { tagName: 'INPUT', value: '' },
  };
  const clean = makeBox({ elements: els });
  clean.api.requestDismiss('escape');
  eq(clean.rec.closed, 1, 'an untouched wizard closes on the first gesture');

  const dirtyBox = makeBox({ elements: { ...els, 'sbw-admin-repo': { tagName: 'INPUT', value: 'org/cohort' } } });
  dirtyBox.api.requestDismiss('escape');
  eq(dirtyBox.rec.closed, 0, 'a filled-in wizard does NOT close on the first gesture');
  ok(!dirtyBox.els.get('sbw-discard').classList.contains('sbw-hidden'), '…the guard is shown instead');
  ok(/^You pressed Escape\. Discard what you typed\?/.test(dirtyBox.els.get('sbw-discard-text').textContent),
    '…carrying why it appeared, then its question');
  eq(dirtyBox.els.get('sbw-discard-no').focused, 1,
    '…with focus on KEEP EDITING (v4.5.1): Enter or Space by reflex keeps the typing');
  eq(dirtyBox.els.get('sbw-discard-yes').focused, 0, '…never on Discard');
  eq(dirtyBox.els.get('sbw-discard').scrolled, 1,
    '…and scrolled into view, because the sheet scrolls and the bar sits above the panels');
  dirtyBox.api.requestDismiss('escape');
  eq(dirtyBox.rec.closed, 0, 'a SECOND Escape does not close (it was the gesture that wiped a typed token)');
  ok(dirtyBox.els.get('sbw-discard').classList.contains('sbw-hidden') && dirtyBox.state.discardConfirmOpen === false,
    '…it means Keep editing: the bar goes, the wizard and its values stay');
  eq(dirtyBox.els.get('sbw-admin-repo').value, 'org/cohort', '…the typed value is intact');
  dirtyBox.api.requestDismiss('close');
  dirtyBox.api.requestDismiss('close');
  eq(dirtyBox.rec.closed, 0, 'Close twice: still open, the question still up');
  ok(!dirtyBox.els.get('sbw-discard').classList.contains('sbw-hidden'), '…the bar is showing');
  ok(/^You pressed Close\./.test(dirtyBox.els.get('sbw-discard-text').textContent), '…and it says Close this time');
  dirtyBox.api.requestDismiss('discard');
  eq(dirtyBox.rec.closed, 1, 'only DISCARD closes it — nobody is trapped in the wizard');

  // THE REAL bindChrome: clicks on its controls, and on the backdrop.
  const chromeEls = { ...els, 'sbw-admin-repo': { tagName: 'INPUT', value: 'org/cohort' },
    'sbw-scrim': { tagName: 'DIV', className: 'sbw-scrim open' }, 'sbw-close': { tagName: 'BUTTON' } };
  const cb = makeBox({ elements: chromeEls });
  cb.api.bindChrome();
  const scrim = cb.els.get('sbw-scrim');
  scrim.fire('click', { target: scrim });
  scrim.fire('click', { target: scrim });
  let prevented = 0;
  cb.rec.activeElement = null;   // focus already lost: the press brings it back into the wizard
  scrim.fire('mousedown', { target: scrim, preventDefault: () => { prevented++; } });
  eq(cb.rec.closed, 0, 'a click (and a double click) on the BACKDROP closes nothing');
  ok(cb.els.get('sbw-discard').classList.contains('sbw-hidden'), '…and does not even ask: the backdrop is not a gesture');
  ok(!(scrim.listeners.click || []).length, '…no click listener on it');
  eq(prevented, 1, 'FINAL ROUND (re-audit open 6): a press on the backdrop does not move the focus (its mousedown default is prevented, so focus never falls to body)');
  const fieldOnScreen = makeBox({ elements: chromeEls, panel: ['sbw-admin-repo'] });
  fieldOnScreen.api.bindChrome();
  fieldOnScreen.rec.activeElement = null;
  const sc2 = fieldOnScreen.els.get('sbw-scrim');
  sc2.fire('mousedown', { target: sc2, preventDefault() {} });
  eq(fieldOnScreen.els.get('sbw-admin-repo').focused, 1, '…and with focus already outside the wizard it goes to the field holding the text');
  sc2.fire('mousedown', { target: { tagName: 'DIV' }, preventDefault() { prevented += 100; } });
  ok(prevented < 100, '…a press that starts inside the card is left alone');
  cb.els.get('sbw-close').click();
  ok(!cb.els.get('sbw-discard').classList.contains('sbw-hidden') && cb.rec.closed === 0, 'Close (×) on a typed wizard asks');
  cb.els.get('sbw-discard-no').click();
  ok(cb.els.get('sbw-discard').classList.contains('sbw-hidden') && cb.rec.closed === 0, 'Keep editing puts the bar away, the wizard stays');
  cb.els.get('sbw-close').click();
  cb.els.get('sbw-discard-yes').click();
  eq(cb.rec.closed, 1, 'the bar\'s Discard button is the one that closes');
  {
    // A pre-ticked domain alone: Close closes at once (the builder's request).
    const pre = makeBox({ elements: { ...els }, state: { selectedDomains: new Set(['alpha']), preselectedDomains: ['alpha'] } });
    pre.api.requestDismiss('close');
    eq(pre.rec.closed, 1, 'a wizard opened by "Join" on a domain page, with only that domain ticked, closes without asking');
    const picked = makeBox({ elements: { ...els }, state: { selectedDomains: new Set(['alpha', 'beta']), preselectedDomains: ['alpha'] } });
    picked.api.requestDismiss('close');
    eq(picked.rec.closed, 0, '…one where the user ticked another asks first');
  }

  const saving = makeBox({ elements: els, state: { saveInProgress: true } });
  saving.api.requestDismiss();
  eq(saving.rec.closed, 0, 'and a save in flight refuses outright');
  ok(saving.els.get('sbw-discard').classList.contains('sbw-hidden'),
    '…without even raising the guard, because the answer is not the user’s to give yet');
}
{
  // The branch field ships pre-filled with `main`. Comparing it to EMPTY
  // rather than to its default would call every fresh admin wizard dirty.
  const els = {
    'sbw-discard': { tagName: 'DIV', className: 'sbw-hidden' },
    'sbw-discard-text': { tagName: 'SPAN' },
    'sbw-discard-yes': { tagName: 'BUTTON' },
    'sbw-admin-branch': { tagName: 'INPUT', value: 'main' },
  };
  const fresh = makeBox({ elements: els });
  ok(!fresh.api.isDirty(fresh.api.dirtySignals()),
    'a freshly-opened admin wizard, with its default branch, is NOT dirty');
  const edited = makeBox({ elements: { ...els, 'sbw-admin-branch': { tagName: 'INPUT', value: 'develop' } } });
  ok(edited.api.isDirty(edited.api.dirtySignals()), '…and one whose branch was changed IS');
}

// ═════════════════════════════════════════════════════════════════════════
section('§7  F-14 — editing the invite clears the token, and says why');
// ═════════════════════════════════════════════════════════════════════════
eq(pure.inviteEditResetNotice(false), null, 'nothing to clear ⇒ no accusation on the user’s first keystroke');
ok(/checked against the previous repository|previous repository/i.test(pure.inviteEditResetNotice(true) || ''),
  'and when something WAS cleared, the notice says why — the verdict belonged to another repo');
{
  const box = makeBox({
    state: { pat: 'github_pat_old', patValidation: { valid: true }, patValidatedRepo: 'org/old' },
    elements: {
      'sbw-pat-input': { tagName: 'INPUT', type: 'password', value: 'github_pat_old' },
      'sbw-pat-validation': { tagName: 'DIV', className: 'sbw-status sbw-status-ok' },
      'sbw-step3-next': { tagName: 'BUTTON', disabled: false },
    },
  });
  const hadPat = box.api.hasPatToClear();
  ok(hadPat, 'hasPatToClear sees the standing verdict');
  const seqBefore = box.state.patSeq;
  box.api.onInviteTokenEdited(hadPat);
  eq(box.els.get('sbw-pat-input').value, '', 'THE FIELD IS EMPTIED — the visible half of the H1 fix');
  eq(box.els.get('sbw-step3-next').disabled, true, 'Continue re-locks');
  ok(/sbw-status-warn/.test(box.els.get('sbw-pat-validation').className),
    'and the green "verified" line becomes a warning');
  ok(/Check GitHub token/.test(box.els.get('sbw-pat-validation').textContent),
    '…that tells the user exactly what to do next');
  ok(box.state.patSeq > seqBefore,
    'and any check already in flight for the OLD repo is superseded');
}
{
  const box = makeBox({
    elements: {
      'sbw-pat-input': { tagName: 'INPUT', value: '' },
      'sbw-pat-validation': { tagName: 'DIV', className: 'sbw-status' },
      'sbw-step3-next': { tagName: 'BUTTON', disabled: true },
    },
  });
  box.api.onInviteTokenEdited(box.api.hasPatToClear());
  ok(box.els.get('sbw-pat-validation').classList.contains('sbw-hidden'),
    'with nothing to clear, the panel stays silent rather than warning about a loss that did not happen');
}
{
  // End to end through the REAL step-1 handler: type an invite, get a
  // verdict, then edit it.
  const box = makeBox({
    response: { ok: true, body: { valid: true, metadata: { repo: 'org/cohort', name: 'C', branch: 'main', shared_domain: 'c' } } },
    // THE FIXTURE MUST BE A STATE THE PRODUCT CAN REACH. A stored verdict
    // exists only because an invite was parsed first, so inviteMetadata is
    // set — and setInviteMetadata resets the verdict on a repo CHANGE, which
    // never happens if the fixture pretends there was no invite at all. A
    // fixture in an impossible shape is this repo's recorded way of writing
    // a guard that cannot fail (v3.17.1, v3.35.0).
    state: {
      inviteMetadata: { repo: 'org/old', name: 'Old', branch: 'main', shared_domain: 'old' },
      pat: 'github_pat_old', patValidation: { valid: true }, patValidatedRepo: 'org/old',
    },
    elements: {
      'sbw-invite-token': { tagName: 'INPUT', value: 'sbi_something' },
      'sbw-invite-preview': { tagName: 'DIV', className: 'sbw-preview sbw-hidden' },
      'sbw-step1-next': { tagName: 'BUTTON', disabled: true },
      'sbw-step1-status': { tagName: 'DIV', className: 'sbw-status sbw-hidden' },
      'sbw-pat-input': { tagName: 'INPUT', value: 'github_pat_old' },
      'sbw-pat-validation': { tagName: 'DIV', className: 'sbw-status sbw-status-ok' },
      'sbw-step3-next': { tagName: 'BUTTON', disabled: false },
    },
  });
  box.api.bindStep1();
  box.els.get('sbw-invite-token').fire('input');
  eq(box.els.get('sbw-pat-input').value, '',
    'editing the invite code clears the access-token field through the REAL step-1 handler');
  eq(box.state.pat, '', '…and the stored verdict with it (the H1 half)');
}

// ═════════════════════════════════════════════════════════════════════════
section('§8  Enter advances the step — and knows when not to');
// ═════════════════════════════════════════════════════════════════════════
{
  eq(pure.primaryButtonId('join', 1), 'sbw-step1-next', 'join step 1');
  eq(pure.primaryButtonId('create', 1), 'sbw-admin-step1-next', 'create step 1 is a DIFFERENT button');
  // v3.65.3 (D4): create is setup → TOKEN → invite → domains → save, so its
  // step 2 is the shared token panel's Continue and step 3 the invite's.
  eq(pure.primaryButtonId('create', 2), 'sbw-step3-next', 'create step 2 is the TOKEN step (moved before the invite)');
  eq(pure.primaryButtonId('create', 3), 'sbw-admin-step2-next', 'create step 3 is the invite');
  eq(pure.primaryButtonId('join', 5), 'sbw-step5-save', 'the last step is the save');
  eq(pure.primaryButtonId('create', 5), 'sbw-step5-save', '…shared by both modes, as the panels are');
  eq(pure.primaryButtonId('join', 6), null, 'there is no sixth step');
  eq(pure.primaryButtonId('join', 0), null, '…and no zeroth');

  const base = { mode: 'join', step: 1, saveInProgress: false, discardConfirmOpen: false };
  eq(pure.enterTargetId({ ...base, tag: 'INPUT', type: 'text' }), 'sbw-step1-next',
    'Enter in a text field advances');
  eq(pure.enterTargetId({ ...base, tag: 'H3' }), 'sbw-step1-next',
    'Enter on the focused heading advances — which is where focus IS after every step change');
  eq(pure.enterTargetId({ ...base, tag: 'BUTTON' }), null,
    'Enter on a button is left to the browser — intercepting it would fire the WRONG control');
  eq(pure.enterTargetId({ ...base, tag: 'A' }), null, '…and on a link');
  eq(pure.enterTargetId({ ...base, tag: 'TEXTAREA' }), null, '…and in a textarea, where Enter is a newline');
  eq(pure.enterTargetId({ ...base, tag: 'SELECT' }), null, '…and in a select');
  eq(pure.enterTargetId({ ...base, tag: 'INPUT', type: 'checkbox' }), null,
    'and NEVER from a checkbox — the consent box must not commit a credential write with a stray Enter');
  eq(pure.enterTargetId({ ...base, tag: 'INPUT', type: 'radio' }), null, '…nor a radio');
  eq(pure.enterTargetId({ ...base, tag: 'INPUT', saveInProgress: true }), null, 'nor mid-save');
  eq(pure.enterTargetId({ ...base, tag: 'INPUT', discardConfirmOpen: true }), null,
    'nor while the discard guard is up, where the gesture belongs to the guard’s own buttons');
}
{
  // The keydown handler is where "when it is enabled" lives.
  const keydown = stripComments(bodyOf(wizard, 'onWizardKeydown'));
  ok(/enterTargetId\(/.test(keydown), 'onWizardKeydown asks enterTargetId rather than deciding inline');
  ok(/btn\.disabled/.test(keydown),
    '…and refuses a DISABLED primary, so Enter means exactly what clicking means — nothing');
  ok(/btn\.click\(\)/.test(keydown), '…and otherwise performs the same click');
  ok(/root\.contains\(active\)/.test(keydown),
    '…only for focus inside the wizard, so a keystroke elsewhere on the page is not stolen');
}

// ═════════════════════════════════════════════════════════════════════════
section('§9  The server’s prose, translated where a person meets it');
// ═════════════════════════════════════════════════════════════════════════
{
  const decoded = pure.plainInviteError('Invite code is malformed (could not decode payload)');
  ok(!/payload/i.test(decoded), '"could not decode payload" does not reach the user');
  ok(/damaged|copying/i.test(decoded), '…and what replaces it says what probably happened');
  eq(pure.plainInviteError('Something new the route started saying'),
    'Something new the route started saying',
    'anything unrecognised is passed through VERBATIM — never flattened into a generic message');
  ok(pure.plainInviteError('').length > 0, 'and an empty error still produces a usable sentence');
  ok(/Update The Curator/.test(pure.plainInviteError('uses version 2; this Curator install supports up to v1')),
    'a version-too-new token gains the action the original message lacked');
  // Pinned against the route: this is the string being translated.
  ok(/could not decode payload/.test(routes),
    'control: the route really does emit "could not decode payload" — the translation is not aimed at a ghost');
  // v3.99.2: an older server's RAW machine text is no longer passed through.
  const rawOld = pure.plainInviteError("EACCES: permission denied, open '/Users/a/.curator/sharedbrain.json'");
  ok(!/EACCES|\/Users\//.test(rawOld) && /didn't let The Curator use a file/.test(rawOld),
    'raw computer text from an older server becomes the plain sentence (v3.99.2)', rawOld);
}
{
  // v3.99.2: setErrorText — the lead, the plain sentence, and the detail as a
  // muted line INSIDE the same status element, all by textContent.
  const setErrorText = new Function(extractFunction(wizard, 'setErrorText', 'wizard') + '\n' + extractFunction(wizard, 'appendSupportLine', 'wizard') + '\nreturn setErrorText;')();
  const mk = (tag) => ({ tag, className: '', textContent: '', children: [], ownerDocument: null,
    appendChild(c) { this.children.push(c); } });
  const doc = { createElement: (t) => mk(t) };
  const el = mk('p'); el.ownerDocument = doc;
  setErrorText(el, 'Could not save. ', { error: 'Plain words.', detail: '<b>raw</b> 500', code: 'x' });
  eq(el.textContent, 'Could not save. Plain words.', 'the lead and the plain sentence are the status text');
  ok(el.children.length === 1 && el.children[0].className === 'tx-error-detail' &&
    el.children[0].textContent === 'Technical detail (for support): <b>raw</b> 500',
    '…and the detail is a tx-error-detail line inside it, as TEXT (never parsed as HTML)');
  const el2 = mk('p'); el2.ownerDocument = doc;
  setErrorText(el2, 'Could not load domains. ', new TypeError('Failed to fetch'));
  ok(/^Could not load domains\. The Curator isn't responding\./.test(el2.textContent) && el2.children.length === 1 &&
    el2.children[0].textContent === 'Technical detail (for support): code: server-unreachable',
    'a raw "Failed to fetch" reads as the server-unreachable sentence; the support line is its catalogue code alone (wave 3)', el2.textContent);
}

// ═════════════════════════════════════════════════════════════════════════
section('§10  What the panels actually say');
// ═════════════════════════════════════════════════════════════════════════
// wizardShellHtml() composes every panel builder, so all of them load.
const MARKUP_FNS = [
  'panelStep1', 'panelStep2', 'panelStep3', 'panelStep4', 'panelStep5',
  'panelAdminStep1', 'panelAdminStep2', 'wizardShellHtml',
];
const markup = new Function('explainerMark',
  ESCAPE + '\n' + ICON_STUB +
  WIZ_CONSTS.map((n) => extractConst(wizard, n, 'wizard')).join('\n') + '\n' +
  MARKUP_FNS.map((n) => extractFunction(wizard, n, 'wizard')).join('\n\n') + '\n' +
  `return { ${MARKUP_FNS.join(', ')} };`
)(explainerMark);
{
  const labels = extractConst(wizard, 'STEP_LABELS', 'wizard');
  ok(!/'PAT'/.test(labels), 'no progress pip is labelled "PAT" any more');
  ok(/'Your GitHub token'/.test(labels), '…it is "Your token" — whose it is was the confusing part');
  ok((labels.match(/'Your GitHub token'/g) || []).length === 2, '…in both modes');
}
{
  const shell = markup.wizardShellHtml('create');
  const p1 = markup.panelAdminStep1();
  ok(/Set up a new Shared Brain/.test(shell), 'the card title still names the flow');
  ok(!/<h3>Set up a new Shared Brain<\/h3>/.test(p1),
    'and step 1 no longer REPEATS that title 40px below it');
  ok(/<h3>Name your Shared Brain and its repository<\/h3>/.test(p1),
    '…it names what this panel is for');
  ok(/id="sbw-stepcount"/.test(shell), 'the shell carries the step counter');
  ok(/id="sbw-discard"/.test(shell) && /sbw-discard-yes/.test(shell) && /sbw-discard-no/.test(shell),
    '…and the discard guard, with both answers');
  ok(/role="alertdialog"/.test(shell), '…announced as a question, not as decoration');
}
{
  const p3 = markup.panelStep3();
  ok(/Resource owner/.test(p3), 'step 3 names the Resource owner field');
  ok(/id="sbw-pat-owner"/.test(p3), '…with a slot the invite’s own owner is written into');
  ok(/Expiration/.test(p3) && /30 days/.test(p3), '…names Expiration and GitHub’s 30-day default');
  ok(/GitHub token stops working with no notice/.test(p3), '…and says what expiry does, not merely that it exists');
  // v4.5.1 (Amendment 2): BOTH kinds, each for its case. The old pin ("the
  // one GitHub page that works") was false for a collaborator on a personal
  // repository, which GitHub documents a fine-grained token cannot reach.
  ok(/fine-grained/.test(p3) && /an organization you are a member of, or to you: a fine-grained token/.test(p3),
    '…says a FINE-GRAINED token for a repository owned by an organization you belong to, or by you');
  ok(/Contents/.test(p3) && /Read and write/.test(p3) && /Only select repositories/.test(p3),
    '…limited to that repository, with Contents: Read and write');
  ok(/collaborator on someone’s personal repository, or as an outside collaborator on an organization’s repository: a classic token/.test(p3) && /<code>repo<\/code>/.test(p3),
    '…and a CLASSIC token with the repo scope for a collaborator on a personal repository OR an outside collaborator on an organization’s (final round: GitHub lists both as fine-grained limits)');
  ok(/every private repository your account can reach/.test(p3) && /Set an expiry/.test(p3),
    '…saying its breadth plainly, and to set an expiry');
  ok(/id="sbw-pat-create-link"[^>]*personal-access-tokens\/new/.test(p3) && /id="sbw-pat-classic-link"[^>]*settings\/tokens\/new\?scopes=repo/.test(p3),
    '…with BOTH GitHub links');
  ok(/documented limits on fine-grained tokens; it was not tested live/.test(p3),
    '…and says this follows GitHub’s documented limits and was not tested live');
  ok(/ghp_/.test(p3) && /github_pat_/.test(p3), '…and names both prefixes, so a pasted classic token does not look wrong');
  ok(/id="sbw-pat-check"/.test(p3) && /Check GitHub token/.test(p3), 'and the field has a Check token button beside it');
  // v3.71.1: the gloss is the `shared.wizard-token` explainer, in the ⓘ at
  // first use — asserted as THAT panel, then on what it says.
  ok(p3.includes(explainerMark('sbw-pat-info', 'shared.wizard-token').panel),
    'the word "token" is glossed at first use — the shared.wizard-token explainer is in the step');
  ok(/password-like/.test(explainerHtml('shared.wizard-token')),
    '…and that explainer says what a token is, in one sentence');
}
{
  const p1 = markup.panelStep1(), p2 = markup.panelStep2(), a1 = markup.panelAdminStep1();
  // v3.71.1: the glosses are the `shared.wizard-repo` explainer.
  const repoXp = explainerHtml('shared.wizard-repo');
  ok(/<strong>private repository<\/strong>/.test(a1) && /folder GitHub keeps for you/.test(repoXp),
    '"repository" is glossed where an admin first meets it (in the shared.wizard-repo explainer)');
  // ── WHERE THE GLOSS SITS (v3.58.0) ────────────────────────────────────
  // The 54-word paragraph under this panel's heading became a 13-word
  // instruction plus an ⓘ holding the two glosses. Both halves need pinning,
  // because each can regress into the other: the gloss can be deleted (the
  // assertion above catches that), or the whole paragraph can come back
  // un-folded (nothing caught that). The visible sentence is measured by the
  // same rule Settings' ledes are — a word is a whitespace-separated token
  // carrying a letter or digit, tags stripped first.
  {
    const vis = (a1.match(/<p class="sbw-hint">([\s\S]*?)<\/p>/) || [, ''])[1]
      .replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, ' ').trim()
      .split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
    ok(vis.length >= 4 && vis.length <= 13,
      `…and the sentence above it is ${vis.length} visible words (4..13): "${vis.join(' ')}"`);
    ok(/class="tx-vh-panel"[^>]*hidden/.test(a1),
      '…with the gloss inside a fold that ships CLOSED, present in the markup rather than fetched');
    // The panel IS the explainer, byte for byte, with its id and name
    // unchanged; the glosses are in it and NOT in the visible markup.
    const mark = explainerMark('sbw-admin-repo-info', 'shared.wizard-repo');
    ok(a1.includes(mark.panel) && a1.includes(mark.btn)
      && mark.panel.includes('aria-label="' + EXPLAINERS['shared.wizard-repo'].label + '"'),
      '…and it is THAT fold (the shared.wizard-repo explainer) the glosses are in');
    ok(/folder GitHub keeps for you/.test(repoXp) && /collaborator lets them write to it/.test(repoXp)
      && !/folder GitHub keeps for you/.test(a1.replace(mark.panel, '')),
      '…both glosses, and not a second copy somewhere visible');
  }
  ok(/<strong>collaborator<\/strong>/.test(p2) && /read and write that repository/.test(p2),
    '"collaborator" is glossed where a member first meets it');
  ok(/branch is one line of history/.test(a1), '"branch" is glossed beside the branch field');
  ok(!/slug/i.test(p1), 'the word "slug" is gone from step 1');
  ok(!/slug/i.test(a1), '…and from the admin setup panel');
  ok(/Folder in the repo/.test(p1), '…replaced by what it actually is');
  ok(!/\(auto from brain name\)/.test(a1),
    'the folder field’s placeholder is no longer PROSE rendered in the monospace face');
  ok(/placeholder="spring-2026-ml-cohort"/.test(a1),
    '…it is an EXAMPLE of the literal that goes there, which is what monospace is for');
}
{
  const code = stripComments(wizard);
  ok(!/git ref name/.test(code), '"git ref name" never reaches a user');
  ok(/Branch name: use letters, digits/.test(code), '…the branch refusal says the rule in plain words');
  ok(/Folder name: use letters, digits/.test(code), '…and so does the folder refusal');
  ok(!/coming soon/i.test(code), 'and the wizard promises nothing that does not exist');
}
{
  // The credential discipline this file's own header claims.
  const code = stripComments(wizard);
  ok(!/localStorage|sessionStorage/.test(code), 'no wizard code touches browser storage');
  ok(!/console\.(log|warn|error|info)/.test(code), '…or writes anything to the console');
}

// ═════════════════════════════════════════════════════════════════════════
section('§11  The CSS: the ring that was photographed, and the clip budget');
// ═════════════════════════════════════════════════════════════════════════
{
  const css = stripComments(sharedCss);
  ok(/\.sbw-panel h3:focus[^{]*\{[^}]*outline:\s*none/.test(css),
    'the programmatically-focused heading draws no focus outline (photographed on admin step 2)');
  ok(/\.sbw-panel h3:focus[^{]*\{[^}]*box-shadow:\s*none/.test(css),
    '…and no ring shadow either, which is what the design system draws focus WITH');
  ok(/\.sbw-input:focus\s*\{[^}]*box-shadow:\s*var\(--ring-focus\)/.test(css),
    'CONTROL: the fields that ARE operable keep their ring — this is a heading exception, not a blanket removal');
  ok(/\.sbw-discard\b/.test(css) && /\.sbw-stepcount\b/.test(css),
    'the two new elements are styled rather than left to the browser');
}
{
  // THE CLIP CHECK, as a budget rather than a measurement. There is no
  // layout here; what CAN be asserted is that the sheet is bounded by the
  // viewport and scrolls its own overflow, which is what makes a tall panel
  // reachable at 900px. The render itself was checked in a browser.
  const css = stripComments(sharedCss);
  const card = /\.sbw-card\s*\{([^}]*)\}/.exec(css);
  ok(!!card, '.sbw-card is declared');
  ok(/max-height:\s*calc\(100vh - \d+px\)/.test(card[1]),
    '…bounded by the VIEWPORT, so it can never grow past the window it hangs from');
  ok(/overflow-y:\s*auto/.test(card[1]),
    '…and scrolls its own overflow, which is what puts a tall panel’s Continue in reach at 900px');
  const inset = /max-height:\s*calc\(100vh - (\d+)px\)/.exec(card[1]);
  ok(Number(inset[1]) >= 24 && 900 - Number(inset[1]) > 400,
    `…leaving ${900 - Number(inset[1])}px of scrollable sheet at a 900px viewport, and ${inset[1]}px of chrome inset`);
}

// ═════════════════════════════════════════════════════════════════════════
section('§12  The card: is the STORED token still good?');
// ═════════════════════════════════════════════════════════════════════════
const cardBox = new Function('userMessageFrom', 'renderErrorDetail',
  'let state = { expandedAdmin: new Set() };\n' + ESCAPE + '\n' + ICON_STUB +
  ['classifyTokenCheck', 'tokenCheckApplies', 'renderTokenCheck']
    .map((n) => extractFunction(shared, n, 'shared.js')).join('\n\n') + '\n' +
  'return { classifyTokenCheck, tokenCheckApplies, renderTokenCheck };'
)(userMessageFrom, renderErrorDetail);
{
  const c = cardBox.classifyTokenCheck;
  const good = c({ ok: true, memberCount: 3, repoLabel: 'org/cohort' });
  eq(good.kind, 'ok', 'a listing with members in it proves the token still works');
  ok(/3 member records/.test(good.message) && /org\/cohort/.test(good.message),
    '…and the message reports what it actually read');
  eq(c({ ok: true, memberCount: 1, repoLabel: 'org/cohort' }).message.includes('1 member record'), true,
    '…singular when there is one');

  const empty = c({ ok: true, memberCount: 0, repoLabel: 'org/cohort' });
  eq(empty.kind, 'unknown',
    'AN EMPTY LISTING IS NOT A PASS: GitHub answers 404 for a repo a token cannot see, and the adapter reads that as an empty tree');
  ok(/cannot/.test(empty.message) && /sent/.test(empty.message),
    '…so it says what it cannot tell, and when the answer becomes conclusive');

  for (const err of [
    'listMembers: could not list contributions: GitHub GET tree:main → 401: Bad credentials',
    'SHARED_BRAIN_AUTH something',
    'GitHub GET tree:main → 403: forbidden',
    'SHARED_BRAIN_FORBIDDEN',
  ]) {
    eq(c({ ok: false, error: err, repoLabel: 'org/cohort' }).kind, 'rejected',
      `a rejection is recognised: ${err.slice(0, 42)}…`);
  }
  const rejected = c({ ok: false, error: '… → 401: Bad credentials', repoLabel: 'org/cohort' });
  ok(/EXPIRED/.test(rejected.message), 'the rejection names expiry, which is the likeliest cause and the one nobody is told about');
  ok(/Replace GitHub token below/.test(rejected.message) && !/Leave this Shared Brain|re-join/.test(rejected.message),
    '…and names Replace token, which opens under the verdict (v3.99.2), never Leave and re-join (refused for the same brain)');

  const off = c({ ok: false, error: 'fetch failed', repoLabel: 'org/cohort' });
  eq(off.kind, 'unreachable', 'a network failure is not a verdict on the token');
  ok(/failure of the CHECK/.test(off.message), '…and says so, rather than implying the token is bad');
  ok(!/fetch failed/.test(off.message) && /fetch failed/.test(off.detail || ''),
    '…in plain words, with the raw text kept as the support detail (v3.99.2)');

  // v3.99.2: the server now answers a dead token with a PLAIN error, the code
  // and the raw text in `detail`. The code decides, not the wording.
  const plainBody = {
    ok: false,
    error: "GitHub didn't accept the GitHub token for this Shared Brain. Create a new token on GitHub, then use Replace token on this Shared Brain's card (Domains › a domain that takes part in it › Shared Brain).",
    detail: 'listMembers: could not list contributions: GitHub GET tree:main → 401: Bad credentials',
    code: 'github-token-rejected',
    repoLabel: 'org/cohort',
  };
  const viaCode = c(plainBody);
  eq(viaCode.kind, 'rejected', 'a plain body with code github-token-rejected is a REJECTION (not "a failure of the CHECK")');
  eq(viaCode.detail, plainBody.detail, '…and keeps the raw GitHub text as the support detail');
  eq(c({ ...plainBody, detail: '' }).kind, 'rejected', '…decided by the code alone, with no raw text at all');
  eq(c({ ok: false, error: 'Some plain sentence.', detail: 'GitHub GET tree:main → 401: Bad credentials', repoLabel: 'x' }).kind,
    'rejected', 'an older body with no code: the raw patterns are read over the DETAIL too');
  const busy = c({ ok: false, error: 'GitHub is limiting requests from this token right now. Wait a few minutes, then try again.',
    detail: 'GitHub GET tree:main → 403: API rate limit exceeded', code: 'github-busy', repoLabel: 'x' });
  eq(busy.kind, 'unreachable', "another code is the server's own diagnosis: a rate limit's 403 is NOT a dead token");
  ok(/limiting requests/.test(busy.message) && !/\.\./.test(busy.message), '…and its plain sentence reads cleanly inside the verdict');
  const down = c({ ok: false, error: "The Curator isn't responding. It may be restarting, or it may have been closed. Wait a few seconds, then try again. If it doesn't come back, quit The Curator and open it again.", code: 'server-unreachable', repoLabel: 'x' });
  eq(down.kind, 'unreachable', "the fetch wrapper's server-unreachable error is not a verdict on the token");
  const vhtml = cardBox.renderTokenCheck({ storage_type: 'github' }, { tokenChecking: false, tokenCheck: viaCode });
  ok(/class="tx-error-detail">Technical detail \(for support\): listMembers/.test(vhtml),
    'the verdict shows its support detail visibly below it');
}
// v3.99.2 (agent F): the verdict carries its catalogue code, and both places
// that show it (the Admin section's line and the monitor) put it on the
// support line, the way every other error does.
{
  const c = cardBox.classifyTokenCheck;
  const viaCode = c({ ok: false, error: 'x', detail: 'GitHub GET tree:main → 401: Bad credentials', code: 'github-token-rejected', repoLabel: 'o/r' });
  eq(viaCode.code, 'github-token-rejected', 'F1: a rejection verdict carries the catalogue code');
  eq(c({ ok: false, error: 'GitHub GET tree:main → 401: Bad credentials', repoLabel: 'o/r' }).code, 'github-token-rejected',
    'F1: …also from an older server that sent no code');
  const busy = c({ ok: false, error: 'GitHub is limiting requests from this token right now. Wait a few minutes, then try again.',
    detail: 'GitHub GET tree:main → 403: API rate limit exceeded', code: 'github-busy', repoLabel: 'x' });
  eq(busy.code, 'github-busy', "F1: an unreachable verdict keeps the server's code");
  const html = cardBox.renderTokenCheck({ storage_type: 'github' }, { tokenChecking: false, tokenCheck: viaCode });
  ok(/Technical detail \(for support\): GitHub GET tree:main → 401: Bad credentials \(code: github-token-rejected\)<\/div>/.test(html),
    'F1: the Admin section line shows the detail AND the code');
  // v4.7.0: RETIRED by name with the section's monitor (tokenVerdictLoud is
  // gone): "F1: the monitor gets the verdict and one support line", "F1:
  // …and the monitor support line carries the code too", "F1: a code with no
  // detail still reaches support", "F1: a passing verdict is not loud". The
  // Shared Brain tab draws a failing verdict as a kit notice followed by the
  // same renderErrorDetail support line (detail + code), and a passing one as
  // no notice; scripts/test-shared-brain-behaviour.js pins both over the REAL
  // tab render.
}
// v3.99.2 (agent F): the revoke picker is an ADMIN screen, so its members
// read asks for the admin wording (the route allow-lists ?surface=admin).
{
  const urls = [];
  const box = new Function('fetch',
    'const cards = {}; function ensureCard(id) { return cards[id] || (cards[id] = {}); }\n' +
    'function render() {} function isCurrentMount() { return true; }\n' +
    extractFunction(shared, 'loadRevokeMembers', 'shared.js') + '\nreturn { loadRevokeMembers, cards };'
  )(async (u) => { urls.push(String(u)); return new Response(JSON.stringify({ members: [] }), { status: 200 }); });
  await box.loadRevokeMembers(1, 'c9');
  eq(urls[0], '/api/sharedbrain/c9/members?surface=admin', 'F1: the revoke picker asks for the admin wording');
  ok(Array.isArray(box.cards.c9.revokeMembers.members), 'F1: …and still reads the members list');
}
// v3.99.2 (agent F): the cohort panel's members read keeps the route's
// detail and code (it threw `new Error(data.error || …)` and dropped both).
{
  const box = new Function('fetch',
    'const cards = {}; function ensureCard(id) { return cards[id] || (cards[id] = {}); }\n' +
    'function render() {} function isCurrentMount() { return true; }\n' +
    'function findConnection() { return { id: "c1" }; } function mirrorDomainFor() { return null; }\n' +
    extractFunction(shared, 'loadCohortDetails', 'shared.js') + '\nreturn { loadCohortDetails, cards };'
  )(async () => new Response(JSON.stringify({ error: 'Plain group sentence.', detail: 'GH GET tree:main → 502', code: 'github-unavailable' }), { status: 502 }));
  await box.loadCohortDetails(1, 'c1');
  const ce = box.cards.c1.cohort && box.cards.c1.cohort.error;
  eq(ce, 'Plain group sentence.', 'F7: CONTROL the group panel shows the route sentence');
  ok(globalThis.errorDetailHtml(ce).includes('GH GET tree:main → 502 (code: github-unavailable)'),
    'F7: …with its detail and code on the support line');
}
// v3.99.2 (agent F): an SSE error frame's code survives the "Error: " prefix.
{
  const frames = [{ type: 'error', error: 'Plain sentence from the server.', detail: 'raw: GitHub PUT x → 500', code: 'github-unavailable' },
  ];
  const box = new Function('fetch',
    'let state = { cards: {}, connections: [], expandedCohort: new Set(), expandedSecRows: new Set(), freshPages: {} };\n' +
    'let hostCtx = { mode: "view" };\n' +
    'function ensureCard(id) { return state.cards[id] || (state.cards[id] = { acting: null, message: null, error: false, group: null }); }\n' +
    'function findConnection() { return { id: "c1", local_domains: ["a"], shared_brain_slug: "cohort" }; }\n' +
    'function domainsForAction() { return ["a"]; } function mirrorDomainFor() { return "shared-cohort"; }\n' +
    'function isDomainWriteBusy() { return false; } function getDomainWriteLabel() { return null; }\n' +
    'function beginDomainWrite() { return () => {}; } function render() {} function isCurrentMount() { return true; }\n' +
    'function reportAsyncActionFailure() {} async function refreshConnections() {} async function loadCohortDetails() {}\n' +
    ['composeDoneMessage', 'invalidateCohort', 'refreshMirrorPages', 'runSseAction']
      .map((n) => extractFunction(shared, n, 'shared.js')).join('\n') + '\nreturn { runSseAction, state };'
  )(async () => new Response(new ReadableStream({ start(c) {
    c.enqueue(new TextEncoder().encode(frames.map((f) => 'data: ' + JSON.stringify(f) + '\n\n').join(''))); c.close(); } }),
    { headers: { 'content-type': 'text/event-stream' } }));
  await box.runSseAction(1, 'c1', 'push');
  const msg = box.state.cards.c1.message || '';
  ok(/^Error: Plain sentence from the server\./.test(msg), 'F1: CONTROL the error frame is shown: ' + msg);
  eq(globalThis.errorDetailHtml(msg), '<div class="tx-error-detail">Technical detail (for support): raw: GitHub PUT x → 500 (code: github-unavailable)</div>',
    "F1: the card message keeps the frame's detail AND its code");
}
{
  ok(cardBox.tokenCheckApplies({ storage_type: 'github' }), 'the check is offered for a GitHub-backed brain');
  ok(!cardBox.tokenCheckApplies({ storage_type: 'local' }),
    '…and not for a local-folder brain, which has no token to check');
  ok(!cardBox.tokenCheckApplies(null), '…and not for nothing at all');

  const html = cardBox.renderTokenCheck({ storage_type: 'github' }, { tokenChecking: false, tokenCheck: null });
  ok(/data-sb-action="token-check"/.test(html), 'the control renders with its action');
  ok(/expire on the date you chose/.test(html), '…and the hint states the expiry fact up front, before anything breaks');
  ok(/costs no AI credits/.test(html), '…and what it costs, because every other button on this card spends something');
  eq(cardBox.renderTokenCheck({ storage_type: 'local' }, {}), '',
    'and nothing at all renders for a brain that has no token');

  const busy = cardBox.renderTokenCheck({ storage_type: 'github' }, { tokenChecking: true, tokenCheck: null });
  ok(/disabled/.test(busy) && /Checking…/.test(busy), 'while checking, the button says so and cannot be pressed again');

  const withVerdict = cardBox.renderTokenCheck(
    { storage_type: 'github' },
    { tokenChecking: false, tokenCheck: { kind: 'rejected', message: 'SENTINEL-9f3c the token was rejected' } }
  );
  ok(/SENTINEL-9f3c/.test(withVerdict), 'the verdict’s own message reaches the markup — traced value to pixels');
  ok(/sb-token-check-rejected/.test(withVerdict), '…carrying its kind, which is what colours it');

  const hostile = cardBox.renderTokenCheck(
    { storage_type: 'github' },
    { tokenChecking: false, tokenCheck: { kind: 'ok', message: '<img src=x onerror=alert(1)>' } }
  );
  ok(!/<img/.test(hostile) && /&lt;img/.test(hostile), 'and it is escaped at the sink');
}
{
  const code = stripComments(shared);
  const handler = extractFunction(shared, 'onCheckStoredToken', 'shared.js');
  ok(/\/api\/sharedbrain\/' \+ connId \+ '\/members/.test(handler),
    'the check exercises the STORED credential through GET /:id/members');
  ok(!/validate-pat/.test(handler),
    '…and NOT through validate-pat, which needs a plaintext token this screen must never hold');
  ok(/tokenCheckApplies\(conn\)/.test(handler),
    'the affordance is re-checked at the ACTION, not only in the render');
  ok(/card\.tokenChecking/.test(handler), 'and re-entry is refused on its own flag');
  ok(!/card\.acting/.test(handler),
    '…while taking no part in the per-connection action lock: this reads, so it must not block a Send');
  // Pinned against the route.
  ok(/router\.get\('\/:id\/members'/.test(routes), 'control: that route exists and is a GET');
  ok(/The full PAT is NEVER returned/.test(routes),
    'control: …and the reason validate-pat is unusable here is the route file’s own stated rule');
  // The reading-position fix that makes the shown-once token survivable.
  ok(/preserveMainScroll\(\(\) => \{/.test(extractFunction(shared, 'render', 'shared.js')),
    'every render in this view goes through preserveMainScroll — one chokepoint, ~30 call sites');
  ok(/revealShownAdminToken\(connId\)/.test(extractFunction(shared, 'onRotateAdminToken', 'shared.js')),
    '…and the shown-once token is additionally scrolled into view, because "where you were" may be nowhere near it');
}

// ═════════════════════════════════════════════════════════════════════════
section('§13  v3.65.3 — the read-only copy name, the early refusal, the order, the notes, the leave guard');
// ═════════════════════════════════════════════════════════════════════════
{
  // D1 — ONE rule, byte-identical to the one every existing member used.
  // The reference below is the v3.65.2 inline expression, copied verbatim;
  // if mirrorSlugForName ever drifts from it, a cohort forks its mirror.
  const legacy = (name) => name.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'cohort';
  const cases = ['Research_Group 2026', 'a  b', 'ÄÖ', 'x'.repeat(30) + ' ' + 'y'.repeat(29), '--Mixed--Case--', 'Spring 2026 ML Group'];
  for (const c of cases) eq(pure.mirrorSlugForName(c), legacy(c), `mirrorSlugForName(${JSON.stringify(c.slice(0, 24))}) is the v3.65.2 rule`);
  eq(pure.mirrorSlugForName('Research_Group 2026'), 'research-group-2026', 'the measured case: NOT the folder field\u2019s research_group-2026');
  eq(pure.mirrorSlugForName('ÄÖ'), 'cohort', 'a name with nothing slug-able falls back to "cohort"');
  eq(pure.mirrorSlugForName('x'.repeat(60)).length, 40, 'a 60-character name is cut to 40');

  // …and it is the ONLY derivation: the save, the admin line, the preview
  // and the review all call it, and no second inline copy survives.
  const code = stripComments(wizard);
  eq((code.match(/\.replace\(\/\[\^a-z0-9-\]\+\/g, '-'\)/g) || []).length, 1,
    'the rule is written exactly ONCE in the wizard (inside mirrorSlugForName)');
  ok(/const brainSlug = mirrorSlugForName\(meta\.name\)/.test(stripComments(bodyOf(wizard, 'bindStep5'))),
    'the SAVE derives shared_brain_slug through mirrorSlugForName');
  ok(/mirrorSlugForName\(/.test(stripComments(bodyOf(wizard, 'bindAdminStep1'))), 'admin step 1\u2019s live line calls it');
  ok(/fillInvitePreview\(/.test(stripComments(bodyOf(wizard, 'bindStep1'))) && /mirrorSlugForName\(/.test(stripComments(bodyOf(wizard, 'fillInvitePreview'))), 'the join preview calls it (through fillInvitePreview, v4.11.1)');
  ok(/mirrorSlugForName\(/.test(stripComments(bodyOf(wizard, 'populateReview'))), 'the review calls it');
  ok(/shared_brain_slug: mirrorSlugForName\(meta\.name\)/.test(stripComments(bodyOf(wizard, 'clashCheckRequest'))),
    'and the early clash check asks about THAT name, not a second derivation');
}
{
  // The false promise, gone; the true one, present.
  const a1 = markup.panelAdminStep1();
  ok(!/Each member sees this as <code>shared-&lt;this&gt;<\/code>/.test(a1), 'the folder help no longer promises shared-<folder>');
  ok(/Where wiki pages live in the repository: <code>collective\/&lt;this&gt;\/wiki\/<\/code>/.test(a1), 'it says what the folder is');
  ok(/id="sbw-admin-mirror"[^>]*>On every member’s computer this brain appears as <code data-field="mirror">/.test(a1),
    'and a live line names the read-only copy every member will get');
  const p1 = markup.panelStep1();
  ok(/<dt>On this computer<\/dt><dd class="mono" data-field="mirror">/.test(p1), 'the join preview has an "On this computer" row');
  ok(!/Token verified/.test(p1) && /Invite read/.test(p1), 'D9: the preview says "Invite read" — nothing was verified');
  const p5 = markup.panelStep5();
  ok(/data-field="mirror"/.test(p5) && /data-field="folder"/.test(p5) && /data-field="admin-token"/.test(p5),
    'D18: the review names the read-only copy, the folder and branch, and the admin code line');
}
{
  // D2/D3 — the refusal happens where it is first knowable.
  const req = pure.clashCheckRequest({ repo: 'acme/cohort-brain', name: 'Research_Group 2026', shared_domain: 'mkt' });
  eq(JSON.stringify(Object.keys(req).sort()),
    JSON.stringify(['github_repo_name', 'github_repo_owner', 'shared_brain_slug', 'shared_domain', 'storage_type']),
    'the clash request carries exactly the five public fields — no credential');
  eq(req.shared_brain_slug, 'research-group-2026', '…asking about the read-only copy the save would write');
  eq(pure.clashCheckRequest({ repo: 'nope', name: 'x' }), null, 'metadata that names no repo asks nothing');
  eq(pure.clashMessage({ ok: true }, 'join'), null, 'no clash, no sentence');
  const mirror = { ok: false, kind: 'mirror', label: 'Reading Group', mirror: 'shared-reading-group', error: 'SharedBrain connection: …' };
  ok(/already uses the local domain shared-reading-group/.test(pure.clashMessage(mirror, 'join')) &&
     /ask this brain’s admin to rename it, or leave “Reading Group” first/.test(pure.clashMessage(mirror, 'join')),
    'a member meeting a read-only copy clash is told the two ways out');
  ok(/choose a different brain name/.test(pure.clashMessage(mirror, 'create')) && !/admin/.test(pure.clashMessage(mirror, 'create')),
    'an admin still NAMING the brain is told to name it differently — not to ask themselves');
  const dup = { ok: false, kind: 'identity', label: 'X', error: 'SharedBrain connection: this computer is already connected to that shared brain (“X”).' };
  ok(/^This computer is already connected/.test(pure.clashMessage(dup, 'join')),
    'the same-brain refusal keeps the server\u2019s sentence, minus its API prefix');
  // Pinned against the route: the check the wizard calls exists and runs the store's function.
  ok(/router\.post\('\/check-clash'/.test(routes) && /connectionClash\(candidate/.test(routes),
    'control: POST /check-clash exists and runs connectionClash — the same function /save runs');
}
{
  // DRIVEN: join step 1 with a clashing brain keeps Continue grey and says why.
  const answer = { valid: true, metadata: { repo: 'carol/books', name: 'Reading Group', branch: 'main', shared_domain: 'club' } };
  const mk = (clash) => makeBox({
    responses: {
      '/api/sharedbrain/parse-invite': { ok: true, body: answer },
      '/api/sharedbrain/check-clash': { ok: true, body: clash },
    },
    elements: {
      'sbw-invite-token': { tagName: 'INPUT', value: 'sbi_x' },
      'sbw-invite-preview': { tagName: 'DIV', className: 'sbw-preview sbw-hidden' },
      'sbw-step1-next': { tagName: 'BUTTON', disabled: true },
      'sbw-step1-status': { tagName: 'DIV', className: 'sbw-status sbw-hidden' },
    },
  });
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const refused = mk({ ok: false, kind: 'mirror', label: 'Reading Group', mirror: 'shared-reading-group', error: 'x' });
  refused.api.bindStep1();
  refused.els.get('sbw-invite-token').fire('input');
  refused.rec.flush();
  for (let i = 0; i < 6; i++) await settle();
  ok(refused.rec.fetches.some((f) => f.url === '/api/sharedbrain/check-clash'), 'step 1 asks check-clash once the invite is read');
  const sent = JSON.parse((refused.rec.fetches.find((f) => f.url === '/api/sharedbrain/check-clash') || { init: { body: '{}' } }).init.body);
  eq(sent.shared_brain_slug, 'reading-group', '…about the read-only copy mirrorSlugForName derives');
  eq(refused.els.get('sbw-step1-next').disabled, true, 'a clash keeps Continue grey on STEP 1 — not a refusal at step 5');
  ok(/Two brains can’t share one read-only copy/.test(refused.els.get('sbw-step1-status').textContent), '…and says why, on the step');
  eq(refused.els.get('sbw-invite-preview').children.mirror.textContent, 'shared-reading-group',
    'the preview names the read-only copy this computer would get');

  const clear = mk({ ok: true });
  clear.api.bindStep1();
  clear.els.get('sbw-invite-token').fire('input');
  clear.rec.flush();
  for (let i = 0; i < 6; i++) await settle();
  eq(clear.els.get('sbw-step1-next').disabled, false, 'ACCEPTANCE: no clash, Continue enables');

  const down = makeBox({
    responses: { '/api/sharedbrain/parse-invite': { ok: true, body: answer }, '/api/sharedbrain/check-clash': { ok: false, body: {} } },
    elements: {
      'sbw-invite-token': { tagName: 'INPUT', value: 'sbi_x' },
      'sbw-invite-preview': { tagName: 'DIV', className: 'sbw-preview sbw-hidden' },
      'sbw-step1-next': { tagName: 'BUTTON', disabled: true },
      'sbw-step1-status': { tagName: 'DIV', className: 'sbw-status sbw-hidden' },
    },
  });
  down.api.bindStep1();
  down.els.get('sbw-invite-token').fire('input');
  down.rec.flush();
  for (let i = 0; i < 6; i++) await settle();
  eq(down.els.get('sbw-step1-next').disabled, false, 'a check that could not RUN does not block — /save still refuses late');
}
{
  // D4 — the order, in both tables that must agree.
  const panels = extractConst(wizard, 'STEP_PANELS', 'wizard');
  ok(/create:\s*\['admin-step-1', 'step-3', 'admin-step-2', 'step-4', 'step-5'\]/.test(panels),
    'create is setup → token → invite → domains → save');
  ok(/join:\s*\['step-1', 'step-2', 'step-3', 'step-4', 'step-5'\]/.test(panels), 'join is unchanged');
  const labels = extractConst(wizard, 'STEP_LABELS', 'wizard');
  ok(/create:\s*\['Setup', 'Your GitHub token', 'Invite', 'Domains', 'Save'\]/.test(labels), 'and the pips say so');
  const a1 = stripComments(bodyOf(wizard, 'bindAdminStep1'));
  ok(!/generate-invite/.test(a1), 'admin step 1 no longer mints an invite for an unchecked repository');
  ok(/checkClash\(meta\)/.test(a1) && /setInviteMetadata\(meta\)/.test(a1), '…it records the metadata the token step checks, after the clash check');
  const s3 = stripComments(bodyOf(wizard, 'bindStep3'));
  ok(/state\.mode === 'create'[\s\S]*mintInvite\(/.test(s3), 'the token step\u2019s Continue mints the invite in create mode');
  ok(/populateDomains\(\)/.test(stripComments(bodyOf(wizard, 'bindAdminStep2'))),
    'the invite\u2019s Continue populates the domains (rule 2 moved with the step)');

  // DRIVEN: mintInvite keeps the FIRST admin token (rule 7) and lands on step 3.
  const box = makeBox({
    state: { mode: 'create', step: 2, inviteMetadata: { repo: 'acme/cohort-brain', name: 'R', shared_domain: 'r', branch: 'main' },
      pat: 'github_pat_x', patValidation: { valid: true, hasWriteAccess: true }, patValidatedRepo: 'acme/cohort-brain',
      generatedAdminToken: 'sbat_FIRST' },
    responses: { '/api/sharedbrain/generate-invite': { ok: true, body: { token: 'sbi_NEW', admin_token: 'sbat_SECOND' } } },
    elements: {
      'sbw-admin-invite-token': { tagName: 'CODE' }, 'sbw-admin-admin-token': { tagName: 'CODE' },
      'sbw-admin-collab-link': { tagName: 'A' }, 'sbw-step3-status': { tagName: 'DIV' },
      'sbw-step3-next': { tagName: 'BUTTON' }, 'sbw-stepcount': { tagName: 'P' },
    },
  });
  await box.api.mintInvite(1, box.els.get('sbw-step3-next'));
  eq(box.state.generatedAdminToken, 'sbat_FIRST', 'rule 7 survives the move: the FIRST admin code is kept');
  eq(box.els.get('sbw-admin-admin-token').textContent, 'sbat_FIRST', '…and it is the one displayed');
  eq(box.els.get('sbw-admin-invite-token').textContent, 'sbi_NEW', 'the invite (deterministic) is re-shown');
  eq(box.state.step, 3, 'and the wizard lands on the invite, step 3');
  eq(box.els.get('sbw-step3-next').disabled, false, 'Continue stays live for a standing verdict');
}
{
  // D12 — every note is icon + ONE text span; no bare text node in the flex row.
  const all = [markup.panelStep2(), markup.panelAdminStep2()].join('');
  const notes = all.match(/<p class="sbw-hint sbw-note-block">[\s\S]*?<\/p>/g) || [];
  ok(notes.length === 3, `three note blocks on the two panels that carry them (found ${notes.length})`);
  for (const n of notes) {
    const inner = n.replace(/^<p[^>]*>/, '').replace(/<\/p>$/, '');
    const rest = inner.replace(/^<svg[^>]*><\/svg>/, '');
    ok(/^<span class="sbw-note-text">[\s\S]*<\/span>$/.test(rest),
      'a note is [icon][one .sbw-note-text span] — nothing else in the flex row: ' + rest.slice(24, 64));
  }
  ok(/\.sbw-note-text\s*\{[^}]*flex:\s*1 1 auto/.test(stripComments(sharedCss)), 'the span takes the row as one flex item');
}
{
  // D5 — the leave guard: added on open, removed on close, gated on isDirty.
  const open = stripComments(bodyOf(wizard, 'openSharedBrainWizard'));
  const close = stripComments(bodyOf(wizard, 'closeWizard'));
  ok(/window\.addEventListener\('beforeunload', onWizardBeforeUnload\)/.test(open), 'opening the wizard adds the beforeunload guard');
  ok(/window\.removeEventListener\('beforeunload', onWizardBeforeUnload\)/.test(close), '…closing it removes the SAME listener');
  const guard = new Function('isDirty', 'dirtySignals', 'ROOT',
    'let root = ROOT;\n' + extractFunction(wizard, 'onWizardBeforeUnload', 'wizard') + '\nreturn onWizardBeforeUnload;');
  const ev = () => ({ prevented: 0, returnValue: undefined, preventDefault() { this.prevented++; } });
  const dirtyEv = ev();
  guard(pure.isDirty, () => ({ generatedInvite: true }), {})(dirtyEv);
  eq(dirtyEv.prevented, 1, 'a wizard holding a minted admin code asks before the page unloads');
  eq(dirtyEv.returnValue, '', '…with no text of its own (the browser supplies the prompt; no credential rides it)');
  const cleanEv = ev();
  guard(pure.isDirty, () => ({}), {})(cleanEv);
  eq(cleanEv.prevented, 0, 'an untouched wizard never prompts');
  const closedEv = ev();
  guard(pure.isDirty, () => ({ generatedInvite: true }), null)(closedEv);
  eq(closedEv.prevented, 0, 'and a closed wizard never prompts');
}
{
  // D8, D13, D14, D15 and rule 3 inside the sheet.
  const code = stripComments(wizard);
  ok(!/You can change this later/.test(code), 'D8: the false "(You can change this later.)" is gone');
  ok(/This is fixed when you join — to change it later you leave and join again/.test(code), '…replaced by what is true');
  const p3 = markup.panelStep3();
  ok(!/btn-primary sbw-link-btn/.test(p3) && /btn btn-secondary sbw-link-btn/.test(p3), 'D13: the GitHub door is secondary');
  eq((p3.match(/btn-primary/g) || []).length, 1, '…leaving step 3 exactly ONE primary (Continue)');
  ok(/class="btn btn-ghost sbw-toggle-vis"[^>]*aria-pressed="false"[^>]*>Show<\/button>/.test(p3), 'D14: the toggle says "Show", with aria-pressed');
  ok(!/The admin never sees it/.test(p3), 'the sentence that read as nonsense to an admin is gone');
  const p4 = markup.panelStep4();
  ok(/Leave empty to appear as “Anonymous Fellow”/.test(p4), 'D15: the substitution is said at the field');
  // v3.71.1: the mechanism is the `shared.wizard-attribution` explainer in a
  // closed ⓘ; what is IRREVERSIBLE about it is printed visibly (v3.16.1).
  ok(/class="tx-vh-panel"[^>]*hidden>/.test(p4)
    && p4.includes(explainerMark('sbw-attribution-info', 'shared.wizard-attribution').panel),
    'rule 3: the attribution mechanism lives in a closed ⓘ (the shared.wizard-attribution explainer), not inline');
  const help = (p4.match(/<span class="sbw-help">([\s\S]*?)<button/) || [, ''])[1];
  ok(/Fixed when you join: changing it means leaving and joining again\./.test(help)
    && /cannot remove a name already published/.test(help),
    '…while what is irreversible (fixed at join; cannot unpublish a name) is VISIBLE in the hint, never folded');
  ok(/import \{ domainIdentityClass \} from '\.\.\/shared\/sidebar\.js'/.test(wizard), 'D16: the domain list imports the kit\u2019s identity mapping');
  ok(/domainIdentityClass\(identity, name\)/.test(stripComments(bodyOf(wizard, 'populateDomains')))
    && /j\.identity/.test(stripComments(bodyOf(wizard, 'populateDomains')))
    && !/indexOf\(name\)/.test(stripComments(bodyOf(wizard, 'populateDomains'))),
    '…keyed on the domain\u2019s RECORDED slot from GET /api/domains\u2019 `identity` map (v3.76.0), never a position');
}

// ═════════════════════════════════════════════════════════════════════════
section('§14  v4.5.1 final round — leaving a wizard that holds typing, and Keep editing');
// ═════════════════════════════════════════════════════════════════════════
{
  const base = {
    'sbw-discard': { tagName: 'DIV', className: 'sbw-discard sbw-hidden' },
    'sbw-discard-text': { tagName: 'SPAN' }, 'sbw-discard-yes': { tagName: 'BUTTON' }, 'sbw-discard-no': { tagName: 'BUTTON' },
    'sbw-admin-branch': { tagName: 'INPUT', value: 'main' }, 'sbw-admin-repo': { tagName: 'INPUT', value: '' },
    'sbw-close': { tagName: 'BUTTON' },
  };
  // x3: Keep editing gives the focus back to the field holding the text —
  // also when the gesture was a press on Close, which took the focus first.
  const b = makeBox({ elements: { ...base, 'sbw-admin-repo': { tagName: 'INPUT', value: 'org/cohort' } }, panel: ['sbw-admin-repo', 'sbw-admin-branch'] });
  const bar = b.els.get('sbw-discard'); bar.contains = (x) => x === b.els.get('sbw-discard-no');
  b.rec.activeElement = b.els.get('sbw-close');
  b.api.requestDismiss('close');
  ok(b.state.discardConfirmOpen === true, 'x3: Close on a typed wizard asks (control)');
  b.api.hideDiscardConfirm();
  eq(b.els.get('sbw-admin-repo').focused, 1, 'x3: Keep editing after a press on Close returns the focus to the FIELD holding the text, not the Close button');
  eq(b.els.get('sbw-close').focused, 0, '…never to the pressed button');
  const b2 = makeBox({ elements: { ...base, 'sbw-admin-repo': { tagName: 'INPUT', value: 'org/cohort' } }, panel: ['sbw-admin-repo'] });
  b2.els.get('sbw-discard').contains = () => false;
  b2.rec.activeElement = b2.els.get('sbw-admin-repo');
  b2.api.requestDismiss('escape');
  b2.rec.activeElement = b2.els.get('sbw-discard-no');
  b2.api.requestDismiss('escape');
  eq(b2.els.get('sbw-admin-repo').focused, 1, 'x3: Escape, then Escape (Keep editing): the field that was being typed in has the focus again');

  // navigate()'s question: typed fields, a checked token, a minted admin token.
  const clean = makeBox({ elements: base, panel: ['sbw-admin-repo'] });
  ok(clean.api.sharedBrainWizardHoldsTyping() === false, 'an untouched wizard (branch still "main") holds no typing: navigation closes it as before');
  const typed = makeBox({ elements: { ...base, 'sbw-admin-repo': { tagName: 'INPUT', value: 'org/cohort' } } });
  ok(typed.api.sharedBrainWizardHoldsTyping() === true, 'a typed field: navigate() must ask');
  const branch = makeBox({ elements: { ...base, 'sbw-admin-branch': { tagName: 'INPUT', value: 'dev' } } });
  ok(branch.api.sharedBrainWizardHoldsTyping() === true, 'a changed branch is typing');
  const pat = makeBox({ elements: base, state: { pat: 'github_pat_checked' } });
  ok(pat.api.sharedBrainWizardHoldsTyping() === true, 'a CHECKED token (held in state, its field cleared) is typing');
  const minted = makeBox({ elements: base, state: { generatedInviteToken: 'sbi_x' } });
  ok(minted.api.sharedBrainWizardHoldsTyping() === true, 'a MINTED admin code is typing');
  const saving = makeBox({ elements: { ...base, 'sbw-admin-repo': { tagName: 'INPUT', value: 'org/cohort' } }, state: { saveInProgress: true } });
  ok(saving.api.sharedBrainWizardHoldsTyping() === false, 'during a save nothing is lost (the save completes), so it does not ask');
  const ticked = makeBox({ elements: base, state: { selectedDomains: new Set(['a']), preselectedDomains: [] } });
  ok(ticked.api.sharedBrainWizardHoldsTyping() === false, 'a ticked domain alone is not typing (the three things a person would lose: text, a checked token, a minted admin code)');
  const q = minted.api.sharedBrainWizardLeaveQuestion('Settings');
  ok(q.title === 'Discard what you typed?' && /Going to Settings closes it\./.test(q.message) && /admin code is not saved either/.test(q.detail),
    'the question names where it goes and, with a minted admin code, that it cannot be shown again');
  ok(pure.wizardLeaveQuestion('Sync', false).detail === '', '…and says nothing about an admin code when none was minted');
  minted.api.returnFocusToSharedBrainWizard();
  ok(minted.rec.el('panel-h3') === null || minted.rec.el('panel-h3').focused === 0, '(no shown step in this box: nothing focused by accident)');
  const back = makeBox({ elements: { ...base, 'sbw-admin-repo': { tagName: 'INPUT', value: 'org/cohort' } }, panel: ['sbw-admin-repo'] });
  back.api.returnFocusToSharedBrainWizard();
  eq(back.els.get('sbw-admin-repo').focused, 1, 'Keep editing on navigate()\'s question puts the focus back in the field holding the text');
  const back2 = makeBox({ elements: base, panel: ['sbw-admin-repo'], state: { generatedInviteToken: 'sbi_x' } });
  back2.api.returnFocusToSharedBrainWizard();
  eq(back2.rec.el('panel-h3') && back2.rec.el('panel-h3').focused, 1, '…or, with no text on the shown step, on the step\'s heading — inside the wizard, never body');
}

// ═════════════════════════════════════════════════════════════════════════
console.log('\n────────────────────────────────────────────────────────────');
console.log(`Passed: ${passed}   Failed: ${failed}`);
if (failed > 0) {
  console.log('❌ Shared Brain wizard assertions failed');
  process.exit(1);
}
console.log('✅ All Shared Brain wizard assertions green');
