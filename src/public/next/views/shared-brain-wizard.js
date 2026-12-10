// Shared Brain setup wizard — a faithful PORT of the shipping app's
// five-step #sharedbrain-wizard (src/public/index.html markup +
// src/public/app.js's sbWizard/*Sb* functions), restyled to the /next
// design system. Read this file's own comments together with the task
// brief before changing ANYTHING here: this module is the single place
// in the /next shell that handles a GitHub Personal Access Token and a
// Shared Brain admin token — the highest-risk credential path in the
// app. The governing rule is "port the FLOW verbatim, restyle the CHROME
// only" — every behaviour below is a real bug that was found and fixed
// in the shipping wizard (see CLAUDE.md's v3.0.4 / v3.0.5 changelog
// entries) and MUST survive this port unchanged:
//
//   1. Outbound links (the step-2 "Open the repo on GitHub" link, the
//      step-3 PAT-create deep link) populate on panel ENTRY, inside
//      goToStep() — never when LEAVING the previous panel. Before the
//      shipping fix, step 2's link was empty on first entry: the one
//      step designed to resolve collaborator-invite confusion opened
//      the Curator itself.
//   2. Step-4 domain checkboxes are REBUILT CHECKED from the saved
//      `state.selectedDomains`, with stale selections (a domain that no
//      longer exists) pruned against the live domain list, every time
//      the panel is populated — see populateDomains(). This only runs
//      from step 3's "Continue" handler, not from goToStep() itself and
//      not from Back — exactly mirroring the shipping call graph, so a
//      Back-then-forward through step 3 rebuilds the list (and must
//      still show prior selections); a Back FROM step 5 into step 4
//      alone does not rebuild anything, because the checkbox DOM nodes
//      already reflect state.selectedDomains and are never torn down
//      just by moving between already-populated panels.
//   3. Both debounced validations (invite-token parse in step 1, PAT
//      validate in step 3) carry MONOTONIC SEQUENCE GUARDS — a slow
//      response for an old input value can never overwrite the verdict
//      for whatever the user has typed since.
//   4. The PAT is stored in wizard state ONLY after a valid (or
//      valid-but-read-only) verdict from POST /validate-pat. A
//      rejected or stale token is never carried into `state.pat`.
//   5. Wizard state — including the PAT and the admin token — is reset
//      after a successful save, AND on close. This port goes one step
//      further than the shipping app for the same reason: close()
//      removes the wizard's DOM subtree from the document entirely
//      (not just hidden) AND explicitly clears the PAT input's .value
//      before detaching it (see closeWizard()'s own comment — root.remove()
//      alone does not clear an input's value, only take it out of the
//      document) AND cancels both debounced timers (an audit found one of
//      them could otherwise still run post-close and reach for
//      state.inviteMetadata, which by then had already gone null — an
//      INCIDENTAL guard, not a deliberate one; see the L4 fix in
//      closeWizard() and the hoisted freshness checks in bindStep1/
//      bindStep3 for the actual, deliberate guarantee this now rests on).
//   6. Accessibility: role="dialog", aria-modal="true", aria-labelledby;
//      Escape closes; Tab is focus-trapped inside the card; focus moves
//      to the active panel's <h3> on every step change; focus returns
//      to whatever had focus before the wizard opened, on close;
//      progress pips carry aria-current="step" on the active step;
//      status regions are aria-live="polite".
//   7. The admin token (Phase 4.1's revocation credential) is shown
//      ONCE, on admin step 2. The FIRST generated admin token is kept
//      if the admin goes Back and regenerates the invite — the invite
//      token is deterministic (safe to regenerate), the admin token is
//      random, and silently replacing an already-noted-down token would
//      strand the admin from ever revoking a contributor again.
//   8. This wizard NEVER sends a PAT/admin-token value that ends in the
//      masking ellipsis ("…") back to the server — it only ever holds
//      a freshly-typed, freshly-validated credential in memory. The
//      server-side refusal of a masked value (sharedbrain-config.js
//      validateConnection) is a defence this wizard's own design keeps
//      out of reach of, not something it needs to work around.
//
// FIXES APPLIED AFTER AN INDEPENDENT AUDIT (all reproduced live before
// being fixed, and re-verified after):
//   H1 (HIGH) — a PAT verdict obtained for repo A survived an invite-token
//       edit to repo B: no re-validation call fired, Continue stayed
//       enabled, and a save could persist `read_only` derived from a repo
//       the PAT was never checked against. Fixed via setInviteMetadata()/
//       resetPatVerdict()/currentValidatedPat() — see their own comments,
//       just above isFresh() and around isReadOnlyVerdict()/bindStep5.
//   M2 — admin step 1's branch field was never validated client-side
//       (despite a comment claiming it mirrored the server's checks
//       verbatim) — a malformed branch advanced past this step and 200'd
//       from POST /generate-invite, only to be refused by every
//       contributor's own parse-invite AND, for the admin, by /save five
//       panels later. Fixed in bindAdminStep1's validation block below,
//       using the exact rule src/routes/sharedbrain.js's decodeInviteToken
//       and src/brain/sharedbrain-config.js's validateConnection both use.
//   M3 — Escape, the backdrop click, and the Close button had no
//       AbortController on the save fetch and no in-flight check, so any
//       of them closed the wizard instantly while POST /save kept running
//       server-side with zero further feedback. Fixed via isSaveBlocking()
//       (used by onWizardKeydown and bindChrome) and setSaveChromeDisabled
//       (used by bindStep5's save handler) — see their own comments, and
//       closeSharedBrainWizardIfOpen's comment for the deliberate decision
//       to leave rail-navigation UNguarded (already safe by construction).
//   L4 — both debounced timers (invite-token parse, PAT validate) were
//       neither cancelled on close nor gated by a freshness check BEFORE
//       their first `await` — only after. Fixed in closeWizard() (cancels
//       both timers, explicitly clears the PAT input's value) and in
//       bindStep1/bindStep3 (freshness check hoisted above the fetch).
//   N5 — bindStep5's save handler built `connection` (including
//       `meta.name.toLowerCase()` / `meta.repo.split('/')`) OUTSIDE its
//       own try/catch; unreachable today, but a future throw there would
//       have left "Saving…" stuck with no recovery but a now-blocked
//       Escape (see M3). Moved inside the try.
//
// CREDENTIAL DISCIPLINE, additional to the eight points above:
//   - The PAT and the admin token exist ONLY in this module's `state`
//     object. They are never written to localStorage, sessionStorage, a
//     URL, or any console/log line — grep this file for
//     `localStorage`/`sessionStorage`/`console.` to re-verify that on
//     every future edit.
//   - `wizardGen` is a plain module-level counter (never part of the
//     replaceable `state` object, exactly the reasoning app.js's own
//     `mountToken` docblock gives for keeping ITS counter outside any
//     replaceable state) — bumped on every open() AND on every close().
//     Every async handler captures `const myGen = wizardGen` as its
//     FIRST statement (before any `await`), and re-checks
//     `myGen === wizardGen` after every `await`, before touching
//     `state.*` OR the DOM. This closes the case a naive "reset state,
//     re-check isOpen" guard would miss: state is wholesale REPLACED by
//     freshState() on both open() and close(), so a stale response
//     landing after a close-then-reopen could otherwise alias into a
//     brand-new session's state (the same trap app.js's docblock names
//     for its own mountToken).
//   - close() removes the wizard's root DOM node from the document
//     entirely (`root.remove()`), not merely a hidden-class toggle, AND
//     explicitly clears the PAT input's `.value` before removal, AND
//     cancels both debounced timers before either of those — see
//     closeWizard()'s own comment for the specific gap this closes (an
//     audit found the PAT-timer's only protection against firing
//     post-close was an INCIDENTAL side effect of `state` being replaced,
//     not a deliberate guard). What this actually guarantees: no reachable
//     reference to the PAT survives close() — not "no stray input element
//     could ever hold one", which overclaimed what root.remove() alone
//     does (it detaches a node; it does not clear its value).
//
// Owned only by views/shared.js — never registered as a view (no
// registerView() call here), never imported anywhere else.

import { escapeHtml, icon } from '../app.js';
import { createLoadingGate, loaderHtml } from '../shared/loading-gate.js';
import { isConfirmOpen } from '../shared/confirm.js';
// The ⓘ mark (v3.58.0). One affordance app-wide: shared/text.js owns the
// markup AND the single delegated toggle listener, which it installs on
// import, so a panel rendered here behaves exactly as one in Settings.
import { explainerMark } from '../shared/explainer.js';
// The identity dot (v3.65.1, design rule 5): one domain, one colour,
// everywhere it is named — step 4's domain list names domains, so it carries
// them. Imported, never re-implemented; shared/sidebar.js is the kit's.
import { domainIdentityClass } from '../shared/sidebar.js';
// Plain-language errors (v3.99.2): a failed request reads as a sentence, and
// its technical detail rides on a muted line inside the same status element.
import { plainError, userMessageFrom, errorFromResponse, supportLineText } from '../shared/net.js';

/** Put `lead` + the plain sentence for `err` in a status element, with its
 *  technical detail (if any) as a visible, muted, selectable line inside it.
 *  DOM only, textContent throughout: nothing here is parsed as HTML. */
function setErrorText(el, lead, err) {
  if (!el) return;
  const u = userMessageFrom(err);
  el.textContent = lead + u.error;
  appendSupportLine(el, supportLineText(u.detail, u.code));
}

/** The support line ("Technical detail (for support): … (code: …)") as a
 *  muted tx-error-detail child of `el`, by textContent. Nothing when empty. */
function appendSupportLine(el, line) {
  if (!el || !line || !el.ownerDocument) return;
  const d = el.ownerDocument.createElement('div');
  d.className = 'tx-error-detail';
  d.textContent = line;
  el.appendChild(d);
}

// ── State ────────────────────────────────────────────────────────────────

function freshState() {
  return {
    mode: 'join',            // 'join' | 'create'
    step: 1,
    onSaved: null,             // caller's refresh callback, run after a real save
    prevFocus: null,

    // Step 1 — invite token
    inviteMetadata: null,       // {repo, name, branch, shared_domain, storage_type, data_handling_terms}
    step1Seq: 0,
    step1Debounce: null,

    // Step 3 — PAT
    pat: '',                      // set ONLY after a valid/warn verdict — see rule 4 above
    patValidation: null,           // {valid, hasWriteAccess, ...} | null
    patValidatedRepo: null,         // H1 fix — the repo `pat`/`patValidation` were actually checked against; see currentValidatedPat()/isReadOnlyVerdict() below
    patSeq: 0,
    patDebounce: null,

    // Step 4 — domains + display name
    selectedDomains: new Set(),
    displayName: '',
    attributeByName: false,

    // Step 5 — save
    consent: false,
    saveInProgress: false,

    // The discard guard (see dismissDecision()). A dismiss gesture on a
    // wizard the user has typed into raises this instead of closing. Only
    // its Discard button closes; Escape answers it "Keep editing" (v4.5.1).
    discardConfirmOpen: false,
    // The domains ticked by whoever OPENED the wizard ("Join" on a domain
    // page pre-ticks that domain, D16). Not the user's typing, so they do not
    // make the wizard dirty on their own.
    preselectedDomains: [],
    // Where focus was when the discard bar took it, so Keep editing gives it
    // back.
    focusBeforeDiscard: null,

    // Admin path
    slugManuallyEdited: false,
    generatedInviteToken: null,
    generatedAdminToken: null,     // kept across a Back+regenerate — rule 7 above
  };
}

let state = freshState();
let wizardGen = 0;   // module-level, NEVER part of `state` — see the file header
let root = null;      // the wizard's own detached DOM subtree, or null when closed

// Delay-gated reveal of the step-4 domain list placeholder. Created per
// populateDomains() call and cancelled in its finally; also cancelled on
// wizard close so a timer can never outlive the overlay. See
// shared/loading-gate.js.
let domainsGate = null;

function isFresh(myGen) { return myGen === wizardGen; }

// ── H1 fix: a PAT verdict is only trustworthy for the repo it was ─────────
// actually checked against.
//
// Bug (found by audit, reproduced live before this fix): state.pat and
// state.patValidation were cleared ONLY inside step 3's own 'input'
// handler. state.inviteMetadata is (re)assigned in three other places
// (step 1's parse-invite success, admin step 1's generate-invite success)
// and NONE of them touched the verdict — so pasting a token for repo A,
// validating a PAT, going Back, and pasting a token for repo B carried
// the repo-A verdict straight into a save for repo B: no /validate-pat
// call for B, Continue stayed enabled, and the saved connection's
// `read_only` flag (the ONLY thing step 3 exists to produce) described a
// repository the PAT was never checked against. Reproduced both
// directions; captured payload showed `read_only: false` for a PAT that
// was actually only ever validated against a different repo.
//
// setInviteMetadata() is the single assignment point for
// state.inviteMetadata — every call site below goes through it instead of
// writing the field directly, so the reset can't be forgotten at a future
// call site. But per the audit's own framing, "clear on the event that
// usually causes staleness" is a fragile shape by itself (an event can be
// missed, mis-ordered, or bypassed by a future edit) — the DURABLE
// guarantee is currentValidatedPat()/isReadOnlyVerdict() below, which are
// the ONLY two ways the rest of this file reads the verdict, and BOTH
// independently refuse to return anything unless state.patValidatedRepo
// still equals state.inviteMetadata.repo. Losing the proactive reset
// still degrades gracefully (Continue would show a stale-looking success
// state, but bindStep5's save can never actually SEND that stale verdict
// or derive read_only from it); losing the accessor guard would not.
function setInviteMetadata(newMeta) {
  const oldRepo = state.inviteMetadata && state.inviteMetadata.repo;
  state.inviteMetadata = newMeta;
  const newRepo = newMeta && newMeta.repo;
  if (oldRepo !== newRepo) resetPatVerdict();
}

// Clears the PAT/verdict and visibly resets step 3's UI (re-disables
// Continue, hides the validation box) — all panels exist in the DOM
// simultaneously while the wizard is open, so this is safe to call
// regardless of which step is currently visible.
function resetPatVerdict() {
  state.pat = '';
  state.patValidation = null;
  state.patValidatedRepo = null;
  const nextBtn = byId('sbw-step3-next');
  if (nextBtn) nextBtn.disabled = true;
  const validation = byId('sbw-pat-validation');
  if (validation) {
    validation.textContent = '';
    validation.className = 'sbw-status sbw-hidden';
  }
}

// The only way bindStep5's save handler may read the PAT — returns '' (an
// obviously-unusable value, never the real token) unless the verdict on
// file was actually obtained for the CURRENT invite metadata's repo.
function currentValidatedPat() {
  if (!state.inviteMetadata || !state.patValidation) return '';
  if (state.patValidatedRepo !== state.inviteMetadata.repo) return '';
  return state.pat;
}

// ── Panel / label tables (mirrors SB_STEP_PANELS / SB_STEP_LABELS) ────────

// ── CREATE: THE TOKEN COMES BEFORE THE INVITE (v3.65.3, D4) ──────────────
// It used to be setup → invite → token: the admin was handed an invite and a
// shown-once admin token for a repository nothing had checked, and a typo'd
// `owner/name` became an invite to nothing, already sent. Checking the
// admin's own token first is the check that the repository EXISTS and this
// person can write to it (POST /validate-pat is repo-bound, H1), so the
// invite is minted only once there is something real for it to name.
const STEP_PANELS = {
  join:   ['step-1', 'step-2', 'step-3', 'step-4', 'step-5'],
  create: ['admin-step-1', 'step-3', 'admin-step-2', 'step-4', 'step-5'],
};
// STEP 3 IS "Your token", NOT "PAT". Three letters of GitHub jargon labelled
// the step that decides who can and cannot join, and nothing on screen said
// what a PAT is or whose it is. "Your token" answers both — and the
// possessive is the load-bearing half, because join's step 1 is the ADMIN's
// invite token and step 3 is the contributor's OWN credential. The two are
// one word apart in the labels and are told apart by the headings.
const STEP_LABELS = {
  join:   ['GitHub token', 'Access', 'Your GitHub token', 'Domains', 'Save'],
  create: ['Setup', 'Your GitHub token', 'Invite', 'Domains', 'Save'],
};

const STEP_TOTAL = 5;
const ALL_PANEL_IDS = Array.from(new Set([...STEP_PANELS.join, ...STEP_PANELS.create]));


// ── The decision layer, written as pure functions on purpose ─────────────
//
// Everything below is a decision this wizard makes that a person met in the
// live run and got wrong, or could not get out of. Each one is a function of
// its arguments and touches no DOM, because the alternative — a condition
// spelled inline inside a click handler — is exactly the shape this repo
// keeps finding untested (a `//` comment satisfies a source scan; only an
// executed function proves what it decides). scripts/test-next-sharedbrain-
// wizard.js drives every one of them, both directions.

/** "Step 3 of 5". The wizard had five progress pips and no number: a pip row
 *  says WHERE you are only if you can already count the pips, and it says
 *  nothing at all to a screen reader beyond the label. Empty (not "Step 0 of
 *  5") for a step outside the range, so a future sixth panel cannot render a
 *  confident lie. */
function stepCountLabel(n, total) {
  const t = Number.isFinite(total) ? total : STEP_TOTAL;
  const step = Number(n);
  if (!Number.isFinite(step) || step < 1 || step > t) return '';
  return 'Step ' + step + ' of ' + t;
}

/**
 * v4.11.2 (audit A9): a join that began in Team's brain's drawer ("Step 1 of
 * 4 · The invite") continues on the page as the SAME four steps — The
 * invite → Your GitHub token → What you share → Join — never "Step 3 of 5"
 * with a skipped number. Panel n (1–5) → `{step, total, labels, hidden}`:
 * the Access panel (2) belongs to the invite step, so its pip is hidden.
 * Any other wizard keeps its five steps. Pure (pinned offline).
 */
const DRAWER_JOIN_LABELS = ['The invite', 'Your GitHub token', 'What you share', 'Join'];
const DRAWER_JOIN_INDEX = [1, 1, 2, 3, 4];
function stepSequence(mode, fromDrawer, n) {
  const k = Number(n);
  if (mode === 'join' && fromDrawer === true) {
    return { step: Number.isInteger(k) && k >= 1 && k <= 5 ? DRAWER_JOIN_INDEX[k - 1] : 0, total: DRAWER_JOIN_LABELS.length,
      labels: DRAWER_JOIN_LABELS, pipOf: (pip) => (pip === 2 ? 0 : DRAWER_JOIN_INDEX[pip - 1]) };
  }
  return { step: Number.isInteger(k) ? k : 0, total: STEP_TOTAL, labels: STEP_LABELS[mode] || STEP_LABELS.join, pipOf: (pip) => pip };
}

/** The `owner` half of an `owner/name` repo, or '' when there isn't one.
 *  Reads the invite metadata rather than any field the user typed, because
 *  the repo the token must reach is the one the INVITE names. */
function repoOwnerOf(meta) {
  const repo = meta && typeof meta.repo === 'string' ? meta.repo : '';
  const owner = repo.split('/')[0] || '';
  return owner.trim();
}

/** THE LOCAL MIRROR'S NAME — ONE FUNCTION, USED BY THE SAVE AND BY EVERY
 *  PLACE THE WIZARD SHOWS IT (v3.65.3, D1).
 *
 *  The rule is BYTE-IDENTICAL to the one the save handler has always inlined
 *  (lowercase, every run of anything but a-z 0-9 and "-" becomes one "-",
 *  trimmed, 40 characters, "cohort" when nothing survives). It is NOT the
 *  folder field's slugify, and it must not be "cleaned up" into it: every
 *  member of every existing brain derived their mirror with THIS rule, so
 *  changing it would give two members of one cohort two different local
 *  domains for the same brain.
 *
 *  What was wrong was not the rule but the promise: admin step 1 told the
 *  admin each member sees `shared-<folder>`, when the save has always used
 *  the brain NAME. So the name is now shown, live, from this function, and
 *  the save calls the same function — the screen and the disk cannot differ. */
function mirrorSlugForName(name) {
  return String(name || '').toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'cohort';
}

/** The body of POST /api/sharedbrain/check-clash for one invite's metadata —
 *  the five PUBLIC fields a clash is decided on, never a credential. Null
 *  when the metadata cannot name a brain (nothing to ask about). */
function clashCheckRequest(meta) {
  if (!meta || typeof meta.repo !== 'string' || typeof meta.name !== 'string') return null;
  const [owner, name] = meta.repo.split('/');
  if (!owner || !name) return null;
  return {
    storage_type: meta.storage_type || 'github',
    github_repo_owner: owner,
    github_repo_name: name,
    shared_domain: typeof meta.shared_domain === 'string' ? meta.shared_domain : '',
    shared_brain_slug: mirrorSlugForName(meta.name),
  };
}

/** The server's clash answer, as the sentence a person on THIS step can act
 *  on — null when there is no clash. The server's sentence is the one /save
 *  would refuse with (one function, connectionClash); only its API prefix is
 *  dropped, and a MIRROR clash met by an admin who is still NAMING the brain
 *  gets the one action open to them, since "ask this brain's admin" would be
 *  asking themselves. */
function clashMessage(answer, mode) {
  if (!answer || answer.ok !== false) return null;
  const text = String(answer.error || '').replace(/^SharedBrain connection:\s*/, '');
  if (answer.kind === 'mirror') {
    const label = String(answer.label || 'another brain');
    const mirror = String(answer.mirror || 'that read-only copy');
    return 'Another Shared Brain on this computer, “' + label + '”, already uses the local domain ' +
      mirror + '. Two brains can’t share one read-only copy — ' +
      (mode === 'create'
        ? 'choose a different brain name.'
        : 'ask this brain’s admin to rename it, or leave “' + label + '” first.');
  }
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'This Shared Brain is already connected on this computer.';
}

/** THE COHORT-KILLER, IN ONE SENTENCE.
 *
 *  GitHub's fine-grained token page defaults **Resource owner** to the
 *  signed-in personal account. When the cohort repo belongs to an
 *  organisation — which is the normal case for a cohort — the repository
 *  simply IS NOT IN THE LIST, with no error and no explanation, and the
 *  person concludes the invitation never arrived. That is where the live run
 *  stalled, and no copy anywhere in the app named the field.
 *
 *  ONE sentence, TWO renderings (plain text and HTML with the owner
 *  emphasised) — via `wrap`, so the wording cannot drift between them. The
 *  fallback names the field rather than the value when the metadata has no
 *  repo: a step whose whole job is "look for THIS owner" must not print an
 *  empty name and read as satisfied. */
function resourceOwnerSentence(meta, wrap) {
  const w = typeof wrap === 'function' ? wrap : (v) => v;
  const owner = repoOwnerOf(meta);
  const subject = owner || 'the account or organisation that owns the group repository';
  return 'Choose ' + w(subject) + ' as the resource owner, or the repository will not appear.';
}

/** The expiry warning, stated as a consequence rather than as advice.
 *  GitHub's default is 30 days and the app never mentioned it, so every
 *  contributor's connection was one month from silently failing.
 *  v3.72.1 (truth audit F15): the figure is a THIRD PARTY's default, which
 *  GitHub can change with no signal to this string — so it carries the date
 *  it was last checked, inside the string. Re-check it and move the date
 *  together; the value lives in GitHub's fine-grained token form. */
/** The "Your token" step's two cases (v4.5.1, Amendment 2) — one source for
 *  the wizard, its suite and the docs' wording. */
const PAT_KIND_LEAD = 'Which kind of GitHub token you need depends on who owns the repository. ' +
  'Follow the case that fits, then paste the GitHub token below.';
const PAT_CASE_FINE_TITLE = 'The repository belongs to an organization you are a member of, or to you: a fine-grained token';
const PAT_CASE_CLASSIC_TITLE = 'You were added as a collaborator on someone’s personal repository, or as an outside collaborator on an organization’s repository: a classic token';
const PAT_CLASSIC_BREADTH = 'A classic token cannot be limited to one repository: it can read and write every private repository your account can reach. ' +
  'Set an expiry, and delete it on GitHub when you leave the brain.';
const PAT_KIND_SOURCE = 'Why two kinds: GitHub documents that a fine-grained token cannot contribute to a repository where you are a collaborator rather than a member. ' +
  'This follows GitHub’s documented limits on fine-grained tokens; it was not tested live.';

const PAT_EXPIRY_WARNING =
  'GitHub sets an expiry by default (30 days when last checked, September 2026); ' +
  'on that day your GitHub token stops working with no notice — ' +
  'pick the longest your organisation allows, and put the date in your calendar.';

/** The request the "Check token" button (and the debounced check behind the
 *  field) issues — built as data so a suite can assert its SHAPE without a
 *  network. Refusals carry a CODE, not prose, because the same refusal reads
 *  differently mid-paste and after a deliberate press (see PAT_REFUSAL). */
function patCheckRequest(meta, rawPat) {
  const pat = typeof rawPat === 'string' ? rawPat.trim() : '';
  if (!pat) return { ok: false, code: 'empty' };
  // The server's own floor (routes/sharedbrain.js: "pat is required
  // (fine-grained PAT, 20-400 chars)"). Refusing here means a half-pasted
  // token never becomes a 400 the user has to interpret.
  if (pat.length < 20) return { ok: false, code: 'short' };
  const repo = meta && typeof meta.repo === 'string' ? meta.repo : '';
  if (!repo) return { ok: false, code: 'no-meta' };
  return {
    ok: true,
    code: 'ready',
    url: '/api/sharedbrain/validate-pat',
    method: 'POST',
    // EXACTLY the two fields the route reads. Nothing else may be added
    // here: this body carries a live credential to localhost, and every
    // extra field is one more thing to audit.
    body: { repo, pat },
  };
}

const PAT_REFUSAL = {
  // Mid-paste. `empty` is deliberately silent — clearing the field is not an
  // error, and a red box for it would train people to ignore the red box.
  typing: {
    empty: null,
    short: ['checking', 'GitHub token looks too short — keep pasting.'],
    'no-meta': ['error', 'Lost the invite details — go back to step 1.'],
  },
  // A deliberate press must always answer, including for an empty field.
  button: {
    empty: ['error', 'Paste your GitHub token into the field first, then press Check GitHub token.'],
    short: ['error', 'That is too short to be a GitHub token — paste the whole thing, then press Check GitHub token.'],
    'no-meta': ['error', 'Lost the invite details — go back to step 1.'],
  },
};

/** GitHub's verdict, turned into the one message both entry points show.
 *  Before this there was one copy inside the debounce; the Check button
 *  would have been a second, and two renderings of one verdict is the drift
 *  shape this repo keeps recording. */
function patVerdict(j, meta, mode) {
  if (!j || typeof j !== 'object') {
    return { kind: 'error', message: 'GitHub’s answer could not be read. Press Check GitHub token to try again.' };
  }
  // v4.1.2 (audit B6): in CREATE mode the person at this step IS the admin,
  // so the contributor's words ("ask the admin", "continue as a read-only
  // member") are wrong — and an admin's connection must write (synthesis and
  // revoke write to the repository), so a read-only token cannot continue.
  const forAdmin = mode === 'create';
  if (forAdmin && j.valid === false && j.code === 'sharedbrain-pat-no-access') {
    return {
      kind: 'error',
      message: 'Repository not found, or your GitHub token cannot open it. Check the repository you typed in the ' +
        'first step (owner/name, exactly as on GitHub), and that the GitHub token’s Resource owner is the account or ' +
        'organisation that owns it. Then press Check GitHub token again.',
    };
  }
  if (forAdmin && j.valid && !j.hasWriteAccess) {
    return {
      kind: 'error',
      message: 'GitHub token works but is read-only. As the admin you need write access: synthesis and revoke write ' +
        'to the repository. Re-create the GitHub token with Contents: Read AND write, then re-paste.',
    };
  }
  if (!j.valid) {
    // The sentence is the server's (or this fallback), unchanged; a body that
    // carries a detail or a catalogue code (a thrown error the server
    // translated) keeps it as the support line under the sentence.
    const support = supportLineText(j.detail, j.code);
    return support
      ? { kind: 'error', message: j.error || 'GitHub token rejected by GitHub.', support }
      : { kind: 'error', message: j.error || 'GitHub token rejected by GitHub.' };
  }
  if (!j.hasWriteAccess) {
    return {
      kind: 'warn',
      message: 'GitHub token works but is read-only. You can continue as a read-only member — ' +
        'you’ll be able to get updates from the shared wiki, but not send contributions. ' +
        'To contribute, re-create the GitHub token with Contents: Read AND write, then re-paste.',
    };
  }
  return {
    kind: 'ok',
    message: 'GitHub token verified. Authenticated against ' +
      (j.repoFullName || (meta && meta.repo) || 'the repository') + '.',
  };
}

/** Continue is enabled on ok AND on warn — a read-only member is a real,
 *  supported outcome (v3.0.4). Only an error blocks. */
function patVerdictAccepts(verdict) {
  return !!(verdict && (verdict.kind === 'ok' || verdict.kind === 'warn'));
}

/** F-14. Editing the invite token after a PAT was checked invalidates that
 *  check (H1: the verdict belongs to the repo it was checked against). The
 *  state half was already correct and INVISIBLE: the field still showed a
 *  token, the green verdict still showed, and the only signal was Continue
 *  going grey on a panel the user was not looking at. This is the sentence
 *  that says why — null when there was nothing to clear, so an untouched
 *  step 3 never accuses the user of losing something. */
const INVITE_EDIT_RESET_NOTICE =
  'You changed the invite code, so the GitHub token below was cleared — it had been checked against the ' +
  'previous repository, and that answer says nothing about this one. Paste it again and press Check GitHub token.';

function inviteEditResetNotice(hadPat) {
  return hadPat ? INVITE_EDIT_RESET_NOTICE : null;
}

/** Plain words for the two server refusals a person actually meets on step 1.
 *  The route's own prose is written for its API consumers ("could not decode
 *  payload"), and it is not this wizard's to edit — so it is TRANSLATED at
 *  the one place it reaches a human, and anything unrecognised is passed
 *  through verbatim rather than flattened into a generic message. */
function plainInviteError(serverError) {
  const raw = typeof serverError === 'string' ? serverError.trim() : '';
  if (!raw) return 'That invite code could not be read. Ask your admin to send it again.';
  if (/could not decode payload/i.test(raw)) {
    return 'That invite code is damaged — it looks like part of it was lost in copying. ' +
      'Copy it again from your admin’s message, including the whole line.';
  }
  if (/supports up to v/i.test(raw)) {
    // v4.1.2 (audit B9): the server's sentence already ends "Update The
    // Curator.", so appending ours said it twice.
    return raw.replace(/\s*Update The Curator\.?\s*$/i, '') + ' Update The Curator (Settings → Updates), then paste the GitHub token again.';
  }
  return plainError(raw);
}

/** What counts as "the user has typed something they would lose".
 *  Split in two on purpose: `dirtySignals()` reads the DOM and state,
 *  `isDirty()` decides — so the decision is drivable with no DOM at all.
 *
 *  BRANCH IS COMPARED AGAINST ITS DEFAULT, not against empty: the field
 *  ships pre-filled with `main`, so an emptiness test would call every
 *  freshly-opened admin wizard dirty and put a confirm in front of a person
 *  who typed nothing.
 *
 *  A GENERATED INVITE COUNTS, and it is the most important entry: by then
 *  the admin token has been minted and SHOWN ONCE, and it is persisted only
 *  by the save on step 5. Closing there loses it with no way back. */
const DIRTY_TEXT_FIELD_IDS = [
  'sbw-invite-token', 'sbw-admin-repo', 'sbw-admin-name',
  'sbw-admin-shared-domain', 'sbw-pat-input', 'sbw-display-name',
];
const DEFAULT_BRANCH = 'main';

/** A Repository field's value as `owner/name`. A pasted GitHub link is
 *  accepted: the scheme (`https://`, `http://`), `www.`, `github.com/`, a
 *  trailing `.git` and trailing slashes are removed. Anything else is left
 *  as typed, for the format check to name. PURE. */
export function normalizeRepoInput(raw) {
  let v = String(raw == null ? '' : raw).trim();
  v = v.replace(/^https?:\/\//i, '');
  v = v.replace(/^www\./i, '');
  v = v.replace(/^github\.com\//i, '');
  v = v.replace(/\/+$/, '');
  v = v.replace(/\.git$/i, '');
  v = v.replace(/\/+$/, '');
  return v;
}

/** The Repository format error. It mentions spaces only when there are
 *  spaces (v4.5.1: "(no spaces)" on a pasted link with none read as the
 *  wrong diagnosis). PURE. */
export function repoFormatError(repo) {
  return /\s/.test(String(repo || ''))
    ? 'Repository must be in “owner/name” format, with no spaces — for example your-org/cohort-brain.'
    : 'Repository must be in “owner/name” format — for example your-org/cohort-brain, or the repository’s GitHub link.';
}

function isDirty(sig) {
  if (!sig || typeof sig !== 'object') return false;
  return !!(
    (Number(sig.typedFields) > 0) ||
    sig.branchChanged ||
    sig.validatedPat ||
    // The user's OWN domain choices: a domain pre-ticked by the door that
    // opened the wizard is not typing (selectionChanged; the count stays for
    // a caller that has no preselection to compare with).
    (sig.selectionChanged === undefined ? (Number(sig.selectedDomains) > 0) : !!sig.selectionChanged) ||
    sig.generatedInvite ||
    sig.consent
  );
}

/** The one function every dismiss gesture asks — Escape, the Close (x),
 *  both Cancel buttons and the discard bar's own Discard. Same discipline as
 *  isSaveBlocking(), which it subsumes: one place answers "what does this
 *  gesture do now", so the gestures cannot disagree.
 *
 *  v4.5.1 (the owner lost a typed token twice, REPRO-sb-wizard-dismiss):
 *   · THE BACKDROP IS NOT A GESTURE. A click on the scrim — which covers the
 *     whole window, rail included — closed an empty wizard and raised the
 *     bar on a typed one; a text selection that ended outside the card did
 *     the same (the click lands on the common ancestor). Nothing listens to
 *     the scrim now.
 *   · ONLY DISCARD DISCARDS. With the bar up, a second Escape (or Enter on
 *     the focused Discard) used to close and wipe a typed token and the
 *     shown-once admin token. Now Escape answers "Keep editing" ('keep'),
 *     Close and Cancel leave the question up ('confirm'), and only the
 *     'discard' gesture — the bar's Discard button — returns 'close' while
 *     there is something to lose.
 *  Returns 'blocked' | 'confirm' | 'keep' | 'close'. */
const DISMISS_GESTURES = ['escape', 'close', 'cancel', 'discard'];
function dismissDecision({ saveInProgress, dirty, confirmOpen, gesture }) {
  if (saveInProgress) return 'blocked';
  if (gesture === 'discard') return confirmOpen ? 'close' : (dirty ? 'confirm' : 'close');
  if (confirmOpen) return gesture === 'escape' ? 'keep' : 'confirm';
  return dirty ? 'confirm' : 'close';
}

/** Why the bar appeared, then the question. PURE. */
const DISMISS_REASON = {
  escape: 'You pressed Escape.',
  close: 'You pressed Close.',
  cancel: 'You pressed Cancel.',
};
function discardConfirmText(sig, gesture) {
  const why = Object.prototype.hasOwnProperty.call(DISMISS_REASON, gesture || '') ? DISMISS_REASON[gesture] + ' ' : '';
  const base = why + 'Discard what you typed? Nothing here has been saved yet.';
  return (sig && sig.generatedInvite)
    ? base + ' Your admin code is not saved either — it is stored only when you finish step 5, and it cannot be shown again.'
    : base;
}

/** ENTER ADVANCES THE STEP. It did not, anywhere: the panels are not a
 *  <form>, so nothing submitted, and every step change moves focus to the
 *  panel's <h3> — where Enter did nothing at all.
 *
 *  Returns the id of the step's primary button, or null to leave the key
 *  alone. The nulls are the interesting part:
 *   · BUTTON / A — the browser already activates those; intercepting would
 *     fire the WRONG control (the focused Cancel would run Continue).
 *   · TEXTAREA / SELECT — Enter means newline / open, and this wizard would
 *     be stealing it.
 *   · checkbox / radio — Space toggles them; Enter here would let the
 *     CONSENT box commit a credential write while it is being read.
 *   · mid-save, or with the discard guard up — the gesture belongs to the
 *     thing already on screen. */
const PRIMARY_BUTTON_IDS = {
  join:   ['sbw-step1-next', 'sbw-step2-next', 'sbw-step3-next', 'sbw-step4-next', 'sbw-step5-save'],
  create: ['sbw-admin-step1-next', 'sbw-step3-next', 'sbw-admin-step2-next', 'sbw-step4-next', 'sbw-step5-save'],
};

function primaryButtonId(mode, step) {
  const ids = PRIMARY_BUTTON_IDS[mode === 'create' ? 'create' : 'join'];
  const n = Number(step);
  if (!Number.isFinite(n) || n < 1 || n > ids.length) return null;
  return ids[n - 1];
}

function enterTargetId({ mode, step, tag, type, saveInProgress, discardConfirmOpen }) {
  if (saveInProgress || discardConfirmOpen) return null;
  const t = String(tag || '').toUpperCase();
  if (t === 'BUTTON' || t === 'A' || t === 'TEXTAREA' || t === 'SELECT') return null;
  const inputType = String(type || '').toLowerCase();
  if (t === 'INPUT' && (inputType === 'checkbox' || inputType === 'radio')) return null;
  return primaryButtonId(mode, step);
}

function byId(id) { return root ? root.querySelector('#' + id) : null; }
function qsa(sel) { return root ? Array.from(root.querySelectorAll(sel)) : []; }

// ── Open / close ─────────────────────────────────────────────────────────

// opts.onSaved(): called once, after a real successful save (i.e. never on
// Cancel/Escape/close-without-saving). Callers pass their own refresh —
// see views/shared.js.
//
// opts.invite (v4.11.1, V-2 a): { token, metadata } — an invite code already
// READ in Team's brain's Start or join drawer (step 1 there: the code is not
// a password, so it may sit in a drawer; the GitHub token never does). The
// wizard then opens AT the token step ("Your token", the drawer's step 2)
// with the code in step 1's field and its preview filled, focus in the token
// field. The server reads the code again (parse-invite, then the clash check,
// both on this computer); a refusal goes back to step 1 and says why.
export function openSharedBrainWizard(mode, opts) {
  if (root) return; // one instance at a time — defensive, the CTA buttons that call this are never both visible+enabled at once anyway
  wizardGen += 1;
  const myGen = wizardGen;

  state = freshState();
  state.mode = mode === 'create' ? 'create' : 'join';
  state.onSaved = (opts && typeof opts.onSaved === 'function') ? opts.onSaved : null;
  // D16: opened from a domain page, that domain is the obvious contributor —
  // pre-ticked, still un-tickable. populateDomains() prunes it if it is a
  // mirror or no longer exists, like any other stale selection (rule 2).
  if (opts && typeof opts.domain === 'string' && opts.domain) state.selectedDomains.add(opts.domain);
  state.preselectedDomains = [...state.selectedDomains];
  state.prevFocus = document.activeElement;

  root = document.createElement('div');
  root.innerHTML = wizardShellHtml(state.mode);
  document.body.appendChild(root);

  document.addEventListener('keydown', onWizardKeydown, true);
  // D5 (v3.65.3): a reload or a window close used to destroy a half-typed
  // wizard — and, in create mode, a shown-once admin token — with no word.
  // Removed in closeWizard(), symmetric; gated on the same isDirty() every
  // dismiss gesture asks. It carries no credential: the browser shows its own
  // generic prompt and ignores any text a page supplies.
  window.addEventListener('beforeunload', onWizardBeforeUnload);

  bindChrome();
  bindStep1();
  bindStep2();
  bindAdminStep1();
  bindAdminStep2();
  bindStep3();
  bindStep4();
  bindStep5();

  const invite = opts && opts.invite;
  if (wizardStartStep(state.mode, invite) === 3) startFromReadInvite(invite, myGen);
  else goToStep(1, myGen);
}

/** Where the wizard opens: the token step (3) for a join that brings an
 *  invite already read in the drawer, else step 1. Pure (pinned offline). */
function wizardStartStep(mode, invite) {
  return mode === 'join' && invite && typeof invite.token === 'string' && invite.token.startsWith('sbi_') &&
    invite.metadata && typeof invite.metadata === 'object' && typeof invite.metadata.repo === 'string' && typeof invite.metadata.name === 'string'
    ? 3 : 1;
}

/** Fill step 1 from the drawer's read invite and open at the token step;
 *  then let the server confirm it (the same two local checks step 1 runs). */
function startFromReadInvite(invite, myGen) {
  state.fromDrawer = true;
  const input = byId('sbw-invite-token');
  if (input) input.value = invite.token;
  setInviteMetadata(invite.metadata);
  fillInvitePreview(invite.metadata);
  const next = byId('sbw-step1-next');
  if (next) next.disabled = false;
  goToStep(3, myGen);
  const pat = byId('sbw-pat-input');
  if (pat && typeof pat.focus === 'function') { try { pat.focus({ preventScroll: false }); } catch { /* not focusable */ } }
  const back = (message) => {
    if (!isFresh(myGen)) return;
    setInviteMetadata(null);
    if (next) next.disabled = true;
    goToStep(1, myGen);
    const status = byId('sbw-step1-status');
    if (status && message) { status.textContent = message; status.className = 'sbw-status sbw-status-error'; }
  };
  (async () => {
    try {
      const r = await fetch('/api/sharedbrain/parse-invite', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: invite.token }),
      });
      const j = await r.json();
      if (!isFresh(myGen)) return;
      if (!j || !j.valid) { back(plainInviteError(j && j.error)); return; }
      // v4.11.2 (audit A9): from here on the SERVER's reading of the invite
      // is the one the wizard uses (never only the page's own decode).
      if (j.metadata && typeof j.metadata === 'object') { setInviteMetadata(j.metadata); fillInvitePreview(j.metadata); }
      const refusal = await checkClash(j.metadata);
      if (!isFresh(myGen)) return;
      if (refusal) back(refusal);
    } catch { /* a check that could not RUN does not block: /save still refuses, as step 1 does */ }
  })();
}

// Safe to call whether or not the wizard is open — used by views/shared.js
// so navigating away from the Shared Brain view always closes any open
// wizard rather than leaving a credential-holding overlay mounted behind
// the next view.
//
// M3 DECISION — deliberately NOT gated on isSaveBlocking(), unlike
// Escape/backdrop/Close. Reasoning:
//   (a) The rail-navigation contract this shell already enforces (see
//       app.js's navigate(): an overlay must never survive a view change)
//       is a hard, unconditional rule the whole shell relies on. Carving
//       out "unless a Shared Brain save is in flight" would make this the
//       one view whose overlay can trap the user on it against a rail
//       click — a worse UX than the thing M3 is fixing.
//   (b) It is already SAFE by construction, not merely convenient:
//       closeWizard() bumps wizardGen, and bindStep5's save handler's own
//       `if (!isFresh(myGen)) return;` (present before this fix, for the
//       unrelated close-during-save race) means the in-flight fetch
//       finishes in the background but its result-handling — including
//       closeWizard()+onSaved() on success — becomes a no-op. The POST
//       still completes server-side (the connection IS created; nothing
//       is silently lost), it just isn't reflected by THIS callback. The
//       next time the user opens Shared Brain, GET /list runs fresh
//       (loadConnections in views/shared.js, unrelated to wizardGen) and
//       shows it. No token round-trips twice, nothing hangs.
//   (c) L4's fix (clearing the PAT input's value before root.remove())
//       applies here too, since this function calls the same closeWizard()
//       — so navigating away mid-save leaves no credential in a detached
//       node any more than an ordinary close does.
// If a future change makes the save itself abortable (an AbortController,
// matching this app's own v3.4.0 ingest-cancel precedent), navigate-away
// would be the natural place to also abort it — deliberately out of scope
// here since M3 asked about dismiss gestures on an open dialog, not about
// making the write itself cancellable.
export function closeSharedBrainWizardIfOpen() {
  if (root) closeWizard();
}

/**
 * Is a wizard mounted right now? (v3.64.0.)
 *
 * The one caller is views/shared.js's sharedSectionBusy(), which the domain
 * page consults before it re-renders the SHARED BRAIN section it hosts. An
 * open wizard holds a GitHub PAT and, in admin mode, a Shared Brain admin
 * token, in DOM inputs this module deliberately never mirrors into state —
 * and a host re-render unmounts the section, whose teardown calls
 * closeSharedBrainWizardIfOpen() above. So a host that re-rendered while this
 * was open would destroy a half-typed credential with no warning and no way
 * to recover it. Reporting `root !== null` is the whole job: a boolean about
 * DOM presence, never anything about what is typed into it.
 */
export function isSharedBrainWizardOpen() {
  return root !== null;
}

/**
 * Would leaving this place now lose what was typed? (v4.5.1 final round,
 * re-audit open 2.) navigate() asks this before it tears the host view down,
 * because that teardown closes the wizard unconditionally (views/shared.js).
 * A rail click cannot reach the rail through the scrim, but the Mac app's
 * ⌘, and its tray items CLICK the rail button from the main process
 * (desktop/main.js), and any programmatic navigate() is the same path: a
 * minted, shown-once admin token went with it.
 *
 * True for typed text, a checked token or a minted admin token — the three
 * things a person would lose. Not during a save: the save completes on its
 * own (closeSharedBrainWizardIfOpen's M3 decision), so nothing is lost.
 */
export function sharedBrainWizardHoldsTyping() {
  if (!root || state.saveInProgress) return false;
  const sig = dirtySignals();
  return !!(Number(sig.typedFields) > 0 || sig.branchChanged || sig.validatedPat || sig.generatedInvite);
}

/** The words of navigate()'s question for a wizard holding typing. PURE
 *  over its argument. */
export function wizardLeaveQuestion(where, generatedInvite) {
  return {
    title: 'Discard what you typed?',
    message: 'The Shared Brain setup holds what you typed, and nothing in it is saved yet. Going to ' + (where || 'another place') + ' closes it.',
    detail: generatedInvite
      ? 'Your admin code is not saved either — it is stored only when you finish step 5, and it cannot be shown again.'
      : '',
  };
}

/** navigate()'s question, for the open wizard. */
export function sharedBrainWizardLeaveQuestion(where) {
  return wizardLeaveQuestion(where, !!(root && state.generatedInviteToken));
}

/** Keep editing (navigate()'s question): focus goes back into the wizard, to
 *  the field that holds the text. */
export function returnFocusToSharedBrainWizard() {
  if (!root) return;
  const target = typedFieldInView() || root.querySelector('.sbw-panel:not(.sbw-hidden) h3') || root.querySelector('.sbw-card');
  if (target && typeof target.focus === 'function') { try { target.focus({ preventScroll: true }); } catch { /* not focusable */ } }
}

/** The first text field on the shown step that holds typing (null if none). */
function typedFieldInView() {
  if (!root) return null;
  const panel = root.querySelector('.sbw-panel:not(.sbw-hidden)');
  if (!panel) return null;
  for (const id of DIRTY_TEXT_FIELD_IDS.concat(['sbw-admin-branch'])) {
    const el = panel.querySelector('#' + id);
    if (!el || typeof el.value !== 'string') continue;
    const v = el.value.trim();
    if (id === 'sbw-admin-branch' ? (v !== '' && v !== DEFAULT_BRANCH) : v !== '') return el;
  }
  return null;
}

function closeWizard() {
  if (!root) return;
  wizardGen += 1; // any in-flight handler from this session is now stale — see the file header

  // L4 fix, belt: cancel both debounce timers outright. Before this, the
  // freshness check inside each timer's callback only ran AFTER `await
  // fetch(...)` — so the callback itself, and everything before the
  // first await, still executed post-close. For the PAT timer specifically
  // that meant it still called `state.inviteMetadata` (by then null, since
  // `state` had already been replaced below) — the ONLY thing stopping the
  // validate-pat POST (carrying the real PAT) from firing was that
  // incidental null-check, not a deliberate guard. See the file header:
  // "the check does not reach what it was written to protect" is the named
  // failure shape this closes. (The L4 fix, suspenders — hoisting the
  // freshness check to the TOP of each callback, before any await — lives
  // in bindStep1/bindStep3 themselves, so this protection holds even if a
  // future edit ever left a debounce timer running past a close by some
  // other path.)
  clearTimeout(state.step1Debounce);
  clearTimeout(state.patDebounce);

  // Same rule for the step-4 loading gate's delay timer: an armed timer
  // that outlived this close would paint into a detached (or re-opened)
  // overlay. populateDomains()'s own finally also clears it; this is the
  // unconditional path for a close that happens mid-fetch.
  if (domainsGate) { domainsGate.cancel(); domainsGate = null; }

  // L4 fix: explicitly clear the PAT input's value before detaching it.
  // root.remove() takes the node out of the document, but does NOT clear
  // its .value — the input is garbage-COLLECTIBLE after this function
  // returns (nothing keeps a reference to it once `root` itself is reset
  // to null below), but for the instant between now and whenever the GC
  // actually runs, an unclearred detached node would still hold the full
  // PAT in memory, reachable by anything that happened to have captured a
  // reference to it (e.g. a timer closure — see the clearTimeout calls
  // just above for why that specific path is now also closed). This line
  // is what the docblock's "no stray input element can keep holding a
  // typed credential" claim actually rests on — root.remove() alone did
  // not make that claim true.
  const patInput = byId('sbw-pat-input');
  if (patInput) patInput.value = '';

  document.removeEventListener('keydown', onWizardKeydown, true);
  window.removeEventListener('beforeunload', onWizardBeforeUnload);
  const prevFocus = state.prevFocus;
  root.remove();
  root = null;
  state = freshState(); // wipes pat / generatedAdminToken / everything else — rule 5 above
  if (prevFocus && typeof prevFocus.focus === 'function') {
    try { prevFocus.focus(); } catch { /* element may be gone */ }
  }
}

/** The leave-page guard (D5). Asks the dismiss guard's own question — "would
 *  closing now lose something typed?" — and, when it would, asks the browser
 *  to confirm. Never while nothing is typed: a prompt on an empty wizard
 *  trains people to click through it. */
function onWizardBeforeUnload(e) {
  if (!root || !isDirty(dirtySignals())) return undefined;
  e.preventDefault();
  e.returnValue = '';
  return '';
}

// M3 fix: the single check every dismiss path (Escape, backdrop click, the
// Close button, the Cancel buttons on step 1/admin step 1) goes through.
// Escape had NO AbortController on the save fetch and NO check here, so it
// closed the wizard instantly while the credential-carrying POST /save
// kept running in the background with zero further UI feedback — a user
// pressing Escape during a save reasonably believes they cancelled it;
// they did not, and the resulting connection (holding their real PAT)
// doesn't appear until they leave Shared Brain and come back. Reproduced
// live before this fix with millisecond timestamps: the wizard's DOM was
// gone ~7ms after Escape while the mocked save didn't even start firing
// until ~4.25s later. This function is intentionally the ONLY place that
// answers "is a dismiss allowed right now" — every call site below reads
// it rather than re-deriving its own copy of the condition.
function isSaveBlocking() { return !!(root && state.saveInProgress); }

// The gesture side of dismissDecision(). Every dismiss path calls this and
// nothing else decides: Escape, the Close (x), both Cancel buttons and the
// bar's Discard. Before this, a scrim click on a wizard with a repository
// name, a checked token and a minted admin token in it closed instantly and
// silently — the admin token is minted at step 2 and PERSISTED only by the
// save at step 5, so that click destroyed a credential that cannot be shown
// again. (Since v4.5.1 the scrim is not a dismiss path at all.)
function requestDismiss(gesture) {
  if (!root) return;
  const g = DISMISS_GESTURES.indexOf(gesture) !== -1 ? gesture : 'close';
  const decision = dismissDecision({
    // isSaveBlocking() stays the ONE answer to "is a credential write in
    // flight" (M3). This function widens the question from "may this
    // close" to "what should this gesture do"; it does not re-derive M3's
    // half of it.
    saveInProgress: isSaveBlocking(),
    dirty: isDirty(dirtySignals()),
    confirmOpen: state.discardConfirmOpen,
    gesture: g,
  });
  if (decision === 'blocked') return;   // M3: a credential write is in flight
  if (decision === 'keep') { hideDiscardConfirm(); return; }
  if (decision === 'confirm') { showDiscardConfirm(g); return; }
  closeWizard();
}

/** Reads the fields and the wizard state. Split from isDirty() so the
 *  DECISION is drivable with no DOM — see isDirty's own comment. */
function dirtySignals() {
  const val = (id) => {
    const el = byId(id);
    return el && typeof el.value === 'string' ? el.value.trim() : '';
  };
  const branch = val('sbw-admin-branch');
  return {
    typedFields: DIRTY_TEXT_FIELD_IDS.filter((id) => val(id) !== '').length,
    branchChanged: branch !== '' && branch !== DEFAULT_BRANCH,
    validatedPat: !!state.pat,
    selectedDomains: state.selectedDomains ? state.selectedDomains.size : 0,
    selectionChanged: selectionChangedFrom(state.selectedDomains, state.preselectedDomains),
    generatedInvite: !!state.generatedInviteToken,
    consent: !!state.consent,
  };
}

/** Did the user change the domain choices from what the opener ticked?
 *  PURE. */
function selectionChangedFrom(selected, preselected) {
  const now = selected instanceof Set ? selected : new Set(Array.isArray(selected) ? selected : []);
  const was = new Set(Array.isArray(preselected) ? preselected : []);
  if (now.size !== was.size) return true;
  for (const d of now) if (!was.has(d)) return true;
  return false;
}

function showDiscardConfirm(gesture) {
  const bar = byId('sbw-discard');
  if (!bar) { closeWizard(); return; }  // no bar to show ⇒ never trap the user in the wizard
  if (!state.discardConfirmOpen) {
    const a = document.activeElement;
    state.focusBeforeDiscard = a && a !== document.body && root && root.contains(a) && !bar.contains(a) ? a : null;
  }
  state.discardConfirmOpen = true;
  const text = byId('sbw-discard-text');
  if (text) text.textContent = discardConfirmText(dirtySignals(), gesture);
  bar.classList.remove('sbw-hidden');
  // The card scrolls (it is a sheet with its own max-height), so a bar under
  // the header can be off screen at the moment it matters.
  if (typeof bar.scrollIntoView === 'function') bar.scrollIntoView({ block: 'nearest' });
  // Focus on KEEP EDITING (v4.5.1): Enter or Space on a focused Discard was
  // one more way to wipe a typed token by reflex.
  const keep = byId('sbw-discard-no');
  if (keep && typeof keep.focus === 'function') keep.focus();
}

function hideDiscardConfirm() {
  const wasOpen = state.discardConfirmOpen === true;
  state.discardConfirmOpen = false;
  const bar = byId('sbw-discard');
  if (bar) bar.classList.add('sbw-hidden');
  if (!wasOpen) return;
  // Focus goes back where it was (the field being typed in), never to body.
  const back = state.focusBeforeDiscard;
  state.focusBeforeDiscard = null;
  // A press on Close or Cancel took the focus from the field, so the field
  // holding the text wins over the pressed button (final round, x3).
  const kept = back && back.isConnected && root && root.contains(back) ? back : null;
  const isField = kept && /^(INPUT|TEXTAREA)$/.test(kept.tagName || '');
  let target = isField ? kept : (typedFieldInView() || kept);
  if (!target && root) target = root.querySelector('.sbw-panel:not(.sbw-hidden) h3') || root.querySelector('.sbw-card');
  if (target && typeof target.focus === 'function') { try { target.focus({ preventScroll: true }); } catch { /* not focusable */ } }
}

// v3.0.4 (L16) parity: Escape closes; Tab cycles within the wizard card.
function onWizardKeydown(e) {
  if (!root) return;
  // navigate()'s question is up over the wizard: its keys are its own (its
  // Escape is Keep editing, its Tab stays in it).
  if (isConfirmOpen()) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    // Every dismiss gesture asks the same question — see requestDismiss().
    // The save block that used to live here is now one arm of it. With the
    // discard bar up, Escape is "Keep editing".
    requestDismiss('escape');
    return;
  }
  if (e.key === 'Enter') {
    const active = document.activeElement;
    if (!active || !root.contains(active)) return;
    const id = enterTargetId({
      mode: state.mode,
      step: state.step,
      tag: active.tagName,
      type: active.type,
      saveInProgress: state.saveInProgress,
      discardConfirmOpen: state.discardConfirmOpen,
    });
    if (!id) return;
    const btn = byId(id);
    // A DISABLED PRIMARY IS A DELIBERATE NO. Continue is grey while a token
    // is unchecked or a domain unpicked, and Enter must mean exactly what
    // clicking means — nothing — rather than a second, looser way in.
    if (!btn || btn.disabled) return;
    e.preventDefault();
    btn.click();
    return;
  }
  if (e.key !== 'Tab') return;
  const focusables = qsa(
    'button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
  );
  const visible = focusables.filter((el) => el.offsetParent !== null);
  if (visible.length === 0) return;
  const first = visible[0];
  const last = visible[visible.length - 1];
  if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) {
    e.preventDefault();
    first.focus();
  }
}

// ── Step navigation ──────────────────────────────────────────────────────

function goToStep(n, myGen) {
  if (!isFresh(myGen)) return;
  state.step = n;
  const panelIds = STEP_PANELS[state.mode];

  for (const id of ALL_PANEL_IDS) {
    const panel = byId('sbw-panel-' + id);
    if (panel) panel.classList.add('sbw-hidden');
  }
  const activeId = panelIds[n - 1];
  const active = activeId ? byId('sbw-panel-' + activeId) : null;
  if (active) active.classList.remove('sbw-hidden');

  // Rule 1 — link population happens on ENTRY, here, not on leaving the
  // previous panel. The resource-owner sentence joins the same rule for the
  // same reason: it is derived from the invite metadata, which admin step 1
  // only sets when it mints the token, so composing it any earlier prints
  // the fallback on a panel that could have named the owner.
  if (activeId === 'step-2') refreshStep2Links();
  if (activeId === 'step-3') { refreshPatCreateLink(); refreshPatStepCopy(); }

  const seq = stepSequence(state.mode, state.fromDrawer === true, n);
  const counter = byId('sbw-stepcount');
  if (counter) counter.textContent = stepCountLabel(seq.step, seq.total);

  // Any real step change answers the discard question by itself — the user
  // is carrying on. Hiding it HERE rather than in each navigation handler
  // is the same chokepoint argument as rule 1's link population.
  hideDiscardConfirm();

  const labels = seq.labels;
  qsa('.sbw-pip').forEach((el) => {
    const pip = Number(el.dataset.step);
    const num = seq.pipOf(pip);
    // A pip outside the sequence (the drawer join's Access panel) is hidden
    // with the line before it, so the row reads 1 · 2 · 3 · 4.
    const hide = num === 0;
    el.hidden = hide;
    const line = el.previousElementSibling;
    if (line && line.classList && line.classList.contains('sbw-pip-line')) line.hidden = hide;
    if (hide) return;
    el.classList.toggle('active', num === seq.step);
    el.classList.toggle('done', num < seq.step);
    if (num === seq.step) el.setAttribute('aria-current', 'step');
    else el.removeAttribute('aria-current');
    const numEl = el.querySelector('.sbw-pip-num');
    if (numEl) numEl.textContent = String(num);
    const labelEl = el.querySelector('[data-label]');
    if (labelEl && labels[num - 1]) labelEl.textContent = labels[num - 1];
  });

  if (active) {
    const heading = active.querySelector('h3');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: false });
    }
  }
}

// ── Markup ───────────────────────────────────────────────────────────────

function wizardShellHtml(mode) {
  const title = mode === 'create' ? 'Set up a new Shared Brain' : 'Join a Shared Brain';
  const subtitle = mode === 'create'
    ? 'Create one for your group or team.'
    : 'Connect to your group’s shared wiki.';

  return (
    '<div class="sbw-scrim open" id="sbw-scrim">' +
      '<div class="sbw-card" role="dialog" aria-modal="true" aria-labelledby="sbw-title">' +
        '<button type="button" class="sbw-close" id="sbw-close" aria-label="Close">' + icon('x', 15) + '</button>' +
        '<div class="sbw-header">' +
          '<div class="sbw-header-icon">' + icon('users', 22) + '</div>' +
          '<h2 class="sbw-title" id="sbw-title">' + escapeHtml(title) + '</h2>' +
          '<p class="sbw-subtitle">' + escapeHtml(subtitle) + '</p>' +
          // Filled by goToStep(). Empty in the markup rather than "Step 1 of
          // 5", so a shell that somehow never reached goToStep() shows no
          // number at all instead of a stale one.
          '<p class="sbw-stepcount" id="sbw-stepcount" aria-live="polite"></p>' +
        '</div>' +

        '<div class="sbw-progress">' +
          [1, 2, 3, 4, 5].map((n, i) => (
            (i > 0 ? '<div class="sbw-pip-line"></div>' : '') +
            '<div class="sbw-pip' + (n === 1 ? ' active' : '') + '" data-step="' + n + '">' +
              '<span class="sbw-pip-num mono">' + n + '</span>' +
              '<span class="sbw-pip-label" data-label="step' + n + '"></span>' +
            '</div>'
          )).join('') +
        '</div>' +

        // The discard guard. Rendered once, hidden, and revealed by a
        // dismiss gesture on a wizard the user has typed into — see
        // dismissDecision(). It sits ABOVE the panels so it reads as chrome
        // rather than as one step's control, and showDiscardConfirm()
        // scrolls it into view because the card scrolls.
        '<div class="sbw-discard sbw-hidden" id="sbw-discard" role="alertdialog" aria-labelledby="sbw-discard-text">' +
          '<span id="sbw-discard-text"></span>' +
          '<div class="sbw-discard-actions">' +
            '<button type="button" class="btn btn-secondary btn-xs" id="sbw-discard-yes">Discard</button>' +
            '<button type="button" class="btn btn-ghost btn-xs" id="sbw-discard-no">Keep editing</button>' +
          '</div>' +
        '</div>' +

        panelStep1() +
        panelStep2() +
        panelAdminStep1() +
        panelAdminStep2() +
        panelStep3() +
        panelStep4() +
        panelStep5() +
      '</div>' +
    '</div>'
  );
}

function panelStep1() {
  return (
    '<div id="sbw-panel-step-1" class="sbw-panel">' +
      '<h3>Paste your invite code</h3>' +
      '<p class="sbw-hint">Your group admin should have sent you a code starting with <code>sbi_</code>. ' +
        'It names the GitHub <strong>repository</strong> — the shared folder the group’s wiki lives in — and carries no password of any kind.</p>' +
      '<div class="sbw-field">' +
        '<label class="sbw-label" for="sbw-invite-token">Invite code</label>' +
        '<input type="text" id="sbw-invite-token" class="sbw-input mono" placeholder="sbi_..." autocomplete="off" spellcheck="false">' +
      '</div>' +
      '<div id="sbw-invite-preview" class="sbw-preview sbw-hidden">' +
        // "Invite read", not "Token verified" (D9): the invite is unsigned
        // base64, decoded locally, and nothing about it was VERIFIED — the
        // repository is checked on step 3, with your own token.
        '<h4>' + icon('check', 13) + ' Invite read</h4>' +
        '<dl>' +
          '<dt>Brain name</dt><dd data-field="name"></dd>' +
          '<dt>GitHub repo</dt><dd class="mono" data-field="repo"></dd>' +
          '<dt>Branch</dt><dd class="mono" data-field="branch"></dd>' +
          '<dt>Folder in the repo</dt><dd class="mono" data-field="shared_domain"></dd>' +
          '<dt>On this computer</dt><dd class="mono" data-field="mirror"></dd>' +
        '</dl>' +
      '</div>' +
      '<div id="sbw-step1-status" class="sbw-status sbw-hidden" aria-live="polite"></div>' +
      '<div class="sbw-actions">' +
        '<button type="button" class="btn btn-ghost" data-sbw-action="close">Cancel</button>' +
        '<button type="button" class="btn btn-primary" id="sbw-step1-next" disabled>Continue →</button>' +
      '</div>' +
    '</div>'
  );
}

function panelStep2() {
  return (
    '<div id="sbw-panel-step-2" class="sbw-panel sbw-hidden">' +
      '<h3>Confirm GitHub access</h3>' +
      '<p class="sbw-hint">Before we can connect, your admin has to add you as a <strong>collaborator</strong> — someone GitHub lets read and write that repository. ' +
        'GitHub emails an invitation you have to accept; nothing works until you do.</p>' +
      '<div class="sbw-access-card">' +
        '<div class="sbw-access-icon">' + icon('alertCircle', 20) + '</div>' +
        '<div class="sbw-access-text">' +
          '<strong>Check your email</strong>' +
          '<span>Look for an invitation to <strong><span data-field="invite-repo">the group repo</span></strong> — the subject typically starts with “[GitHub]”. Click <strong>View invitation</strong> → <strong>Accept invitation</strong>.</span>' +
        '</div>' +
      '</div>' +
      '<a id="sbw-repo-link" href="" target="_blank" rel="noopener" class="btn btn-secondary sbw-link-btn">' + icon('folder', 14) + ' Open the repo on GitHub</a>' +
      // ONE text span per note (D12): `.sbw-note-block` is a flex row, so a
      // bare text node and every <strong> inside it became their own flex
      // COLUMN — measured six columns on one sentence. The row is now exactly
      // two children, the icon and the text.
      '<p class="sbw-hint sbw-note-block">' + icon('alertCircle', 12) + '<span class="sbw-note-text">Don’t see the invitation in your inbox? Check your spam folder, or ask the admin to resend it from the repo’s <strong>Settings → Collaborators</strong> page.</span></p>' +
      '<div class="sbw-actions">' +
        '<button type="button" class="btn btn-secondary" data-sbw-action="back">← Back</button>' +
        '<button type="button" class="btn btn-primary" id="sbw-step2-next">I’ve accepted — continue →</button>' +
      '</div>' +
    '</div>'
  );
}

function panelAdminStep1() {
  const repoWhy = explainerMark('sbw-admin-repo-info', 'shared.wizard-repo');
  return (
    '<div id="sbw-panel-admin-step-1" class="sbw-panel sbw-hidden">' +
      '<h3>Name your Shared Brain and its repository</h3>' +
      // ── ONE INSTRUCTION, THEN THE ⓘ (v3.58.0) ────────────────────────────
      // 54 words under a heading, of which the two INSTRUCTIONS were sixteen:
      // create the repo, add the members. Everything else glossed a word
      // ("repository", "collaborator") or previewed a field two rows down —
      // definitions and mechanism, which is what the mark is for. The glosses
      // are moved, not cut: they are the first thing a first-time admin meets
      // those words in, and scripts/test-next-sharedbrain-wizard.js §10 checks
      // both are still in this panel's markup.
      '<p class="sbw-hint">Create a <strong>private repository</strong> on GitHub, then add each member as a <strong>collaborator</strong>. ' +
        repoWhy.btn + '</p>' +
      repoWhy.panel +
      '<a href="https://github.com/new" target="_blank" rel="noopener" class="btn btn-secondary sbw-link-btn">' + icon('plus', 14) + ' Open GitHub → create a new private repo</a>' +
      '<div class="sbw-field">' +
        '<label class="sbw-label" for="sbw-admin-repo">Repository <span class="sbw-label-note">(owner/name)</span></label>' +
        '<input type="text" id="sbw-admin-repo" class="sbw-input mono" placeholder="your-org/cohort-brain" autocomplete="off" spellcheck="false">' +
      '</div>' +
      '<div class="sbw-field">' +
        '<label class="sbw-label" for="sbw-admin-name">Brain name <span class="sbw-label-note">(a friendly label, not a URL)</span></label>' +
        '<input type="text" id="sbw-admin-name" class="sbw-input" placeholder="Spring 2026 ML Group">' +
        // THE ONE LIVE LINE (D1): what the name becomes on every member's
        // computer, from mirrorSlugForName() — the function the save calls.
        '<span class="sbw-help" id="sbw-admin-mirror">On every member’s computer this brain appears as <code data-field="mirror">shared-cohort</code>.</span>' +
      '</div>' +
      '<div class="sbw-field-row">' +
        '<div class="sbw-field">' +
          '<label class="sbw-label" for="sbw-admin-shared-domain">Folder inside the repo <span class="sbw-label-note">(filled in from the brain name — you can change it)</span></label>' +
          '<input type="text" id="sbw-admin-shared-domain" class="sbw-input mono" placeholder="spring-2026-ml-cohort" autocomplete="off" spellcheck="false">' +
          // FALSE until v3.65.3 (D1): it promised `shared-<folder>`, and the
          // save has always named the mirror from the brain NAME. The mirror
          // line above says what is true; this says what the folder is.
          '<span class="sbw-help">Where wiki pages live in the repository: <code>collective/&lt;this&gt;/wiki/</code>.</span>' +
        '</div>' +
        '<div class="sbw-field">' +
          '<label class="sbw-label" for="sbw-admin-branch">Branch</label>' +
          '<input type="text" id="sbw-admin-branch" class="sbw-input mono" value="main" autocomplete="off" spellcheck="false">' +
          '<span class="sbw-help">A branch is one line of history inside the repository. A new repository has one, called <code>main</code> — keep that unless your group agreed otherwise.</span>' +
        '</div>' +
      '</div>' +
      '<div class="sbw-field">' +
        '<label class="sbw-label">Data handling terms <span class="sbw-label-note">(can’t be changed after invites go out)</span></label>' +
        '<div class="sbw-dht-options">' +
          '<label class="sbw-dht-card">' +
            '<input type="radio" name="sbw-admin-dht" value="contributor_retains" checked>' +
            '<div class="sbw-dht-text"><strong>Contributor retains copyright</strong><span>For classes and research groups. Contributors keep copyright in their original wiki pages; the organisation owns the combined output.</span></div>' +
          '</label>' +
          '<label class="sbw-dht-card">' +
            '<input type="radio" name="sbw-admin-dht" value="organisational">' +
            '<div class="sbw-dht-text"><strong>Organisational (IP transfer)</strong><span>For enterprise deployments where employee contracts cover IP. Contributors assign copyright in contributed pages to the organisation at contribution time.</span></div>' +
          '</label>' +
        '</div>' +
      '</div>' +
      '<div id="sbw-admin-step1-status" class="sbw-status sbw-hidden" aria-live="polite"></div>' +
      '<div class="sbw-actions">' +
        '<button type="button" class="btn btn-ghost" data-sbw-action="close">Cancel</button>' +
        '<button type="button" class="btn btn-primary" id="sbw-admin-step1-next">Continue →</button>' +
      '</div>' +
    '</div>'
  );
}

function panelAdminStep2() {
  return (
    '<div id="sbw-panel-admin-step-2" class="sbw-panel sbw-hidden">' +
      '<h3>Share this invite with your group</h3>' +
      '<p class="sbw-hint">Send the code below to each member by email or chat. They paste it in their own Curator wizard — it’s metadata only and contains no credentials.</p>' +
      '<div class="sbw-token-box">' +
        '<code id="sbw-admin-invite-token" class="sbw-token-display mono">sbi_…</code>' +
        '<button type="button" id="sbw-admin-copy-invite" class="btn btn-ghost btn-xs sbw-copy-btn">' + icon('copy', 13) + ' <span>Copy</span></button>' +
      '</div>' +
      '<div class="sbw-admin-token-block">' +
        '<h4>' + icon('lockAlt', 14) + ' Your admin code — keep it secret, store it now</h4>' +
        '<p class="sbw-hint">This code authorises <strong>member revocation</strong> (GDPR erasure). It is shown <strong>only here, only once</strong> — save it in your password manager. Do NOT share it with members; it is not the invite code above.</p>' +
        '<div class="sbw-token-box">' +
          '<code id="sbw-admin-admin-token" class="sbw-token-display mono">sbat_…</code>' +
          '<button type="button" id="sbw-admin-copy-admin-token" class="btn btn-ghost btn-xs sbw-copy-btn">' + icon('copy', 13) + ' <span>Copy</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="sbw-checklist">' +
        '<h4>Now invite your members as collaborators</h4>' +
        '<ol>' +
          '<li>Open <a id="sbw-admin-collab-link" href="" target="_blank" rel="noopener">Settings → Collaborators</a> on your new repo.</li>' +
          '<li>Click <strong>Add people</strong>, type each member’s GitHub username or email, send.</li>' +
          '<li>Send them the invite code above. They run the Shared Brain wizard with the <strong>“I have an invite code”</strong> option.</li>' +
        '</ol>' +
        '<p class="sbw-hint sbw-note-block">' + icon('alertTriangle', 12) + '<span class="sbw-note-text">If you go <strong>Back</strong> and change any setting, a <strong>new</strong> invite code is generated — make sure members get the latest one.</span></p>' +
        // Rewritten for the new order: the token is already checked, so the
        // two steps left are domains and consent — and the one fact that
        // matters about the admin token is WHEN it is stored.
        '<p class="sbw-hint sbw-note-block">' + icon('lockAlt', 12) + '<span class="sbw-note-text">Next: pick which of <strong>your own</strong> domains contribute, then review and save. Your admin code is stored on this computer when you press <strong>Save &amp; Connect</strong>.</span></p>' +
      '</div>' +
      '<div class="sbw-actions">' +
        '<button type="button" class="btn btn-secondary" data-sbw-action="back">← Back</button>' +
        '<button type="button" class="btn btn-primary" id="sbw-admin-step2-next">Continue →</button>' +
      '</div>' +
    '</div>'
  );
}

function panelStep3() {
  // Rule 3 (v3.65.3): the gloss moves into the ⓘ; the visible line is the
  // instruction. "The admin never sees it" is gone from both — in create mode
  // the reader IS the admin, and the sentence read as nonsense there.
  const tokenWhy = explainerMark('sbw-pat-info', 'shared.wizard-token');
  return (
    '<div id="sbw-panel-step-3" class="sbw-panel sbw-hidden">' +
      '<h3>Create your GitHub token</h3>' +
      '<p class="sbw-hint">' + escapeHtml(PAT_KIND_LEAD) + ' ' + tokenWhy.btn + '</p>' +
      tokenWhy.panel +
      // TWO CASES, BOTH ON SCREEN (v4.5.1, Amendment 2). GitHub documents
      // that a fine-grained token cannot contribute to a repository where
      // the user is an outside or repository COLLABORATOR — the usual case
      // for a friend invited to someone's PERSONAL repository — and the
      // backend accepts a classic `ghp_` token too (sharedbrain-token.js).
      // An invite cannot tell an organisation from a personal account, so
      // the step does not guess: it shows both, each with its own link.
      '<p class="sbw-label sbw-pat-case" id="sbw-pat-case-fine"><strong>' + escapeHtml(PAT_CASE_FINE_TITLE) + '</strong></p>' +
      '<ol class="sbw-steps">' +
        '<li>Click <strong>Open GitHub: fine-grained token</strong> below. It opens GitHub’s <strong>fine-grained token</strong> page with the name already filled in.</li>' +
        // THE TWO STEPS THAT DECIDED WHETHER A COHORT WORKED, AND WERE NOT
        // ON SCREEN. Resource owner is filled by refreshPatStepCopy() on
        // panel entry (rule 1) from the invite's own repo.
        '<li><strong>Resource owner</strong> — <span id="sbw-pat-owner" data-field="resource-owner"></span></li>' +
        '<li><strong>Expiration</strong> — ' + escapeHtml(PAT_EXPIRY_WARNING) + '</li>' +
        '<li><strong>Repository access</strong> — choose <strong>Only select repositories</strong>, then pick the group repo.</li>' +
        '<li><strong>Permissions</strong> — click <strong>+ Add permissions</strong>, add <strong>Contents</strong>, and set it to <strong>Read and write</strong>.</li>' +
        '<li>Scroll down, click <strong>Generate token</strong>, and copy it — it starts with <code>github_pat_</code> and GitHub shows it only once.</li>' +
      '</ol>' +
      // SECONDARY (D13): a door out to GitHub commits nothing, and this panel
      // already has its one primary — Continue.
      '<a id="sbw-pat-create-link" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener" class="btn btn-secondary sbw-link-btn sbw-link-btn-wide">Open GitHub: fine-grained token →</a>' +
      '<p class="sbw-label sbw-pat-case" id="sbw-pat-case-classic" style="margin-top:16px"><strong>' + escapeHtml(PAT_CASE_CLASSIC_TITLE) + '</strong></p>' +
      '<ol class="sbw-steps">' +
        '<li>Click <strong>Open GitHub: classic token</strong> below. It opens GitHub’s <strong>classic token</strong> page with the name filled in and the <code>repo</code> scope ticked.</li>' +
        '<li><strong>Scope</strong> — <code>repo</code>. ' + escapeHtml(PAT_CLASSIC_BREADTH) + '</li>' +
        '<li><strong>Expiration</strong> — set one; do not choose “No expiration”. On that day your GitHub token stops working, so put the date in your calendar.</li>' +
        '<li>Click <strong>Generate token</strong> and copy it — it starts with <code>ghp_</code> and GitHub shows it only once.</li>' +
      '</ol>' +
      '<a id="sbw-pat-classic-link" href="https://github.com/settings/tokens/new?scopes=repo" target="_blank" rel="noopener" class="btn btn-secondary sbw-link-btn sbw-link-btn-wide">Open GitHub: classic token →</a>' +
      '<p class="sbw-hint sbw-pat-source">' + escapeHtml(PAT_KIND_SOURCE) + '</p>' +
      '<div class="sbw-field" style="margin-top:16px">' +
        '<label class="sbw-label" for="sbw-pat-input">Paste your GitHub token here</label>' +
        '<div class="sbw-input-row">' +
          '<input type="password" id="sbw-pat-input" class="sbw-input mono" placeholder="github_pat_… or ghp_…" autocomplete="off" spellcheck="false">' +
          // A WORD, not a bare glyph (D14): "Show"/"Hide" says what a press
          // does, and aria-pressed says which state it is in. The title and
          // accessible name are kept verbatim — the name CONTAINS the visible
          // word (WCAG 2.5.3), and test-next-header-adoption pins the pair.
          '<button type="button" class="btn btn-ghost sbw-toggle-vis" data-target="sbw-pat-input" title="Show/hide" aria-label="Show or hide the GitHub token" aria-pressed="false">Show</button>' +
          // A CHECK THE USER CAN ASK FOR. The debounced check behind the
          // field is silent about itself: paste something wrong and the
          // only signal is a grey Continue. This button issues the same
          // request and answers in the same place.
          '<button type="button" class="btn btn-secondary" id="sbw-pat-check">Check GitHub token</button>' +
        '</div>' +
        '<div id="sbw-pat-validation" class="sbw-status sbw-hidden" aria-live="polite"></div>' +
      '</div>' +
      '<div id="sbw-step3-status" class="sbw-status sbw-hidden" aria-live="polite"></div>' +
      '<div class="sbw-actions">' +
        '<button type="button" class="btn btn-secondary" data-sbw-action="back">← Back</button>' +
        '<button type="button" class="btn btn-primary" id="sbw-step3-next" disabled>Continue →</button>' +
      '</div>' +
    '</div>'
  );
}

// What is irreversible about name attribution, said where the choice is made.
const ATTRIBUTION_FIXED_NOTE = 'Fixed when you join: changing it means leaving and joining again. ' +
  'It applies only to future sends and cannot remove a name already published.';

function panelStep4() {
  // v3.71.1: the ⓘ is the `shared.wizard-attribution` explainer. What is
  // IRREVERSIBLE about this choice is not in it — it is the visible hint
  // under the checkbox (v3.16.1: irreversibility never folds).
  const attrWhy = explainerMark('sbw-attribution-info', 'shared.wizard-attribution');
  return (
    '<div id="sbw-panel-step-4" class="sbw-panel sbw-hidden">' +
      '<h3>What to contribute</h3>' +
      '<p class="sbw-hint">Pick which of your personal domains contribute pages to this Shared Brain. Only their content gets sent — everything else stays on this computer.</p>' +
      '<div class="sbw-field">' +
        '<label class="sbw-label">Contributing domains</label>' +
        '<div id="sbw-domain-checkboxes" class="sbw-domain-checkboxes"></div>' +
      '</div>' +
      '<div class="sbw-field">' +
        '<label class="sbw-label" for="sbw-display-name">Your display name</label>' +
        '<input type="text" id="sbw-display-name" class="sbw-input" placeholder="Your name">' +
        // D15: the substitution is said where the field is, not discovered
        // on the review.
        '<span class="sbw-help">Stored on this computer. Leave empty to appear as “Anonymous Fellow”.</span>' +
      '</div>' +
      '<div class="sbw-field">' +
        '<label class="sbw-checkbox-label"><input type="checkbox" class="cur-check" id="sbw-attribute-name"><span>Show my name in my contribution records (default: anonymous UUID)</span></label>' +
        '<span class="sbw-help">' + escapeHtml(ATTRIBUTION_FIXED_NOTE) + ' ' + attrWhy.btn + '</span>' + attrWhy.panel +
      '</div>' +
      '<div id="sbw-step4-status" class="sbw-status sbw-hidden" aria-live="polite"></div>' +
      '<div class="sbw-actions">' +
        '<button type="button" class="btn btn-secondary" data-sbw-action="back">← Back</button>' +
        '<button type="button" class="btn btn-primary" id="sbw-step4-next">Continue →</button>' +
      '</div>' +
    '</div>'
  );
}

function panelStep5() {
  return (
    '<div id="sbw-panel-step-5" class="sbw-panel sbw-hidden">' +
      '<h3>Review and consent</h3>' +
      '<div class="sbw-review">' +
        '<dl>' +
          '<dt>Connecting to</dt><dd data-field="name"></dd>' +
          '<dt>Repo</dt><dd class="mono" data-field="repo"></dd>' +
          // D18: everything the save will write that the admin set on step 1
          // — including the mirror name, from the save's own function.
          '<dt>Folder · branch</dt><dd class="mono" data-field="folder"></dd>' +
          '<dt>On this computer</dt><dd class="mono" data-field="mirror"></dd>' +
          '<dt>Contributing domains</dt><dd data-field="domains"></dd>' +
          '<dt>Display name</dt><dd data-field="display-name"></dd>' +
          '<dt>Name attribution</dt><dd data-field="attribution"></dd>' +
          '<dt class="sbw-hidden" data-field="admin-token-dt" hidden>Admin code</dt><dd class="sbw-hidden" data-field="admin-token" hidden></dd>' +
        '</dl>' +
      '</div>' +
      '<div class="sbw-consent">' +
        '<p>By clicking <strong>Save &amp; Connect</strong> you agree:</p>' +
        '<ul>' +
          '<li>Only pages from the domains you selected above will be pushed to the Shared Brain.</li>' +
          '<li></li>' + // populated by refreshConsentTextForMode()
          '<li>You can disconnect anytime — your local wiki is unaffected.</li>' +
          '<li>Your GitHub token is stored locally on this computer only. We never transmit it except to GitHub on your behalf.</li>' +
        '</ul>' +
        // THE CONSENT GATE. This is the control by which a user agrees to
        // contribute their own knowledge to a Shared Brain, and until this
        // release it rendered as raw OS chrome inside an otherwise-designed
        // dialog. `cur-check` is the design system's own Checkbox, whose
        // prompt names the consent gate as the pattern it exists for.
        '<label class="sbw-checkbox-label sbw-consent-check"><input type="checkbox" class="cur-check" id="sbw-consent"><span>I understand and consent to the above.</span></label>' +
      '</div>' +
      '<div id="sbw-step5-status" class="sbw-status sbw-hidden" aria-live="polite"></div>' +
      '<div class="sbw-actions">' +
        '<button type="button" class="btn btn-secondary" data-sbw-action="back">← Back</button>' +
        '<button type="button" class="btn btn-primary" id="sbw-step5-save" disabled>Save &amp; Connect</button>' +
      '</div>' +
    '</div>'
  );
}

// ── Chrome: close / back / cancel / password-visibility toggles ──────────

function bindChrome() {
  // M3 fix, now one layer up: all three dismiss paths below route through
  // requestDismiss(), which reads isSaveBlocking() — see its own comment
  // for why a save in progress must refuse every dismiss path, not just
  // Escape. requestDismiss() adds the discard guard on top of that.
  byId('sbw-close')?.addEventListener('click', () => requestDismiss('close'));
  // NO DISMISS ON THE SCRIM (v4.5.1, REPRO-sb-wizard-dismiss): a click outside
  // the card — a stray click, a text selection that ended outside it, a double
  // click — never closes this wizard or asks to. See dismissDecision().
  // The one listener here keeps the FOCUS (final round, re-audit open 6): a
  // press on the scrim, which cannot take focus, sent it to body. A press
  // that starts on the scrim itself does not move focus; if focus is already
  // outside the wizard, it goes to the shown step.
  const scrimEl = byId('sbw-scrim');
  scrimEl?.addEventListener('mousedown', (e) => {
    if (e.target !== scrimEl) return;
    if (typeof e.preventDefault === 'function') e.preventDefault();
    const a = document.activeElement;
    if (!a || a === document.body || !root || !root.contains(a)) returnFocusToSharedBrainWizard();
  });

  byId('sbw-discard-yes')?.addEventListener('click', () => requestDismiss('discard'));
  byId('sbw-discard-no')?.addEventListener('click', () => hideDiscardConfirm());

  qsa('[data-sbw-action]').forEach((btn) => {
    const action = btn.dataset.sbwAction;
    btn.addEventListener('click', () => {
      const myGen = wizardGen;
      if (action === 'close') {
        requestDismiss('cancel');
      } else if (action === 'back') {
        const n = state.step;
        // v4.11.2 (A9): a drawer join's token step goes back to The invite.
        const to = state.mode === 'join' && state.fromDrawer === true && n === 3 ? 1 : n - 1;
        if (n > 1) goToStep(to, myGen); // link population runs inside goToStep — rule 1
      }
    });
  });

  qsa('.sbw-toggle-vis').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = byId(btn.dataset.target);
      if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
      const shown = input.type === 'text';
      btn.textContent = shown ? 'Hide' : 'Show';
      btn.setAttribute('aria-pressed', shown ? 'true' : 'false');
    });
  });
}

// ── The early clash check (v3.65.3) ───────────────────────────────────────
/** Ask the server whether this brain can join the ones already here. Returns
 *  the sentence to show, or null to carry on — including when the check
 *  itself could not run, because /save still refuses late with the same
 *  function, and a wizard that stopped on a failed PRE-check would be a gate
 *  with nothing behind it. */
async function checkClash(meta) {
  const body = clashCheckRequest(meta);
  if (!body) return null;
  try {
    const r = await fetch('/api/sharedbrain/check-clash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) return null;
    return clashMessage(await r.json(), state.mode);
  } catch {
    return null;
  }
}

// ── Step 1: invite token paste + decode ───────────────────────────────────

function bindStep1() {
  const input = byId('sbw-invite-token');
  const preview = byId('sbw-invite-preview');
  const nextBtn = byId('sbw-step1-next');
  const statusEl = byId('sbw-step1-status');
  if (!input) return;

  input.addEventListener('input', () => {
    clearTimeout(state.step1Debounce);
    const mySeq = ++state.step1Seq; // rule 3: anything in flight is now stale
    const myGen = wizardGen;
    nextBtn.disabled = true;
    // F-14: read BEFORE setInviteMetadata, which resets the verdict — so
    // "was there anything to clear" is asked while the answer still exists.
    const hadPat = hasPatToClear();
    // H1 fix: goes through setInviteMetadata (not a direct assignment) so
    // editing the token also invalidates any PAT verdict obtained for
    // whatever repo the field previously held — see that function's
    // comment for why this alone isn't the whole guarantee.
    setInviteMetadata(null);
    // …and this is the half the user can SEE. H1 cleared the verdict in
    // state and left the token in the field with a green "verified" line
    // above it, both describing a repository this invite no longer names.
    onInviteTokenEdited(hadPat);
    statusEl.classList.add('sbw-hidden');
    preview.classList.add('sbw-hidden');
    const token = input.value.trim();
    if (!token) return;
    state.step1Debounce = setTimeout(async () => {
      if (mySeq !== state.step1Seq || !isFresh(myGen)) return; // L4 fix: gate the SEND, not just the response
      try {
        const r = await fetch('/api/sharedbrain/parse-invite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const j = await r.json();
        if (mySeq !== state.step1Seq || !isFresh(myGen)) return;
        if (!j.valid) {
          statusEl.textContent = plainInviteError(j.error);
          statusEl.className = 'sbw-status sbw-status-error';
          statusEl.classList.remove('sbw-hidden');
          return;
        }
        setInviteMetadata(j.metadata); // H1 fix — see setInviteMetadata's comment
        fillInvitePreview(j.metadata);

        // ── REFUSED HERE, NOT ON STEP 5 (v3.65.3, D2/D3) ─────────────────
        // The first moment the wizard knows which brain this is, it asks
        // whether this computer can take it: the same brain again (a second
        // membership) or a different brain on the same local mirror. Before
        // this, both were found only by /save, after a token, a domain list
        // and a consent. Same function server-side, so the answers agree.
        // Same sequence guard as the parse above (rule 3). A check that
        // could not RUN does not block: /save still refuses, as it always did.
        const refusal = await checkClash(j.metadata);
        if (mySeq !== state.step1Seq || !isFresh(myGen)) return;
        if (refusal) {
          statusEl.textContent = refusal;
          statusEl.className = 'sbw-status sbw-status-error';
          statusEl.classList.remove('sbw-hidden');
          return;
        }
        nextBtn.disabled = false;
      } catch (err) {
        if (mySeq !== state.step1Seq || !isFresh(myGen)) return;
        setErrorText(statusEl, 'Could not read that GitHub token. ', err);
        statusEl.className = 'sbw-status sbw-status-error';
        statusEl.classList.remove('sbw-hidden');
      }
    }, 280);
  });

  nextBtn.addEventListener('click', () => goToStep(2, wizardGen));
}

/** Step 1's preview of a read invite (also filled when the drawer brings one). */
function fillInvitePreview(meta) {
  const preview = byId('sbw-invite-preview');
  if (!preview || !meta) return;
  const set = (f, v) => { const el = preview.querySelector('[data-field="' + f + '"]'); if (el) el.textContent = v; };
  set('name', meta.name);
  set('repo', meta.repo);
  set('branch', meta.branch || 'main');
  set('shared_domain', meta.shared_domain);
  set('mirror', 'shared-' + mirrorSlugForName(meta.name));
  preview.classList.remove('sbw-hidden');
}

/** Is there a checked token, or a token in the field, that a change of
 *  invite would invalidate? Reads the field as well as the state, because
 *  a half-typed token nobody has checked yet is still something the user
 *  would be confused to see survive a change of repository. */
function hasPatToClear() {
  const input = byId('sbw-pat-input');
  return !!(state.pat || state.patValidation || (input && input.value));
}

function onInviteTokenEdited(hadPat) {
  // Anything already in flight for the OLD repo is now stale. The sequence
  // bump is what makes that true for a response that has already left.
  state.patSeq += 1;
  clearTimeout(state.patDebounce);

  const input = byId('sbw-pat-input');
  if (input) input.value = '';
  const next = byId('sbw-step3-next');
  if (next) next.disabled = true;

  const validation = byId('sbw-pat-validation');
  if (!validation) return;
  const notice = inviteEditResetNotice(hadPat);
  if (notice) {
    validation.className = 'sbw-status sbw-status-warn';
    validation.textContent = notice;
    validation.classList.remove('sbw-hidden');
  } else {
    // Nothing was cleared, so say nothing. A notice here would accuse the
    // user of losing something on their first keystroke of step 1.
    validation.classList.add('sbw-hidden');
    validation.textContent = '';
  }
}

// ── Step 2: confirm GitHub access ─────────────────────────────────────────

function bindStep2() {
  byId('sbw-step2-next')?.addEventListener('click', () => goToStep(3, wizardGen));
}

// Populated on panel entry — see goToStep()'s rule-1 comment.
function refreshStep2Links() {
  const meta = state.inviteMetadata;
  if (!meta) return;
  const repoLink = byId('sbw-repo-link');
  if (repoLink) repoLink.href = 'https://github.com/' + meta.repo;
  const repoName = byId('sbw-panel-step-2')?.querySelector('[data-field="invite-repo"]');
  if (repoName) repoName.textContent = meta.repo;
}

// Populated on panel entry — works for both the contributor and admin
// paths, exactly like the shipping app's refreshPatCreateLink().
function refreshPatCreateLink() {
  const meta = state.inviteMetadata;
  if (!meta) return;
  const name = ('Curator Shared Brain - ' + meta.name).slice(0, 60);
  const patLink = byId('sbw-pat-create-link');
  if (patLink) patLink.href = 'https://github.com/settings/personal-access-tokens/new?name=' + encodeURIComponent(name);
  const classic = byId('sbw-pat-classic-link');
  if (classic) classic.href = classicTokenUrl(name);
}

/** GitHub's classic token page with the note filled in and only `repo`
 *  ticked. PURE. */
export function classicTokenUrl(name) {
  return 'https://github.com/settings/tokens/new?scopes=repo&description=' + encodeURIComponent(String(name || 'Curator Shared Brain').slice(0, 60));
}

// The resource-owner sentence, composed on panel ENTRY (rule 1) from the
// invite's own repo. The ONE dynamic value is escaped at the sink; the
// sentence itself comes from resourceOwnerSentence() so the plain-text and
// HTML renderings cannot drift apart.
function refreshPatStepCopy() {
  const el = byId('sbw-pat-owner');
  if (!el) return;
  el.innerHTML = resourceOwnerSentence(
    state.inviteMetadata,
    (value) => '<strong>' + escapeHtml(value) + '</strong>'
  );
}

// ── Step 3: PAT paste + live validation ───────────────────────────────────

function bindStep3() {
  const input = byId('sbw-pat-input');
  const validation = byId('sbw-pat-validation');
  const nextBtn = byId('sbw-step3-next');
  const checkBtn = byId('sbw-pat-check');
  if (!input) return;

  // `support` (optional): the "Technical detail (for support): …" line, shown
  // inside the status, visible and muted, as tx-error-detail (wave 3: the
  // sentence used to be shown alone and the detail was dropped).
  function setValidation(kind, message, support) {
    validation.className = 'sbw-status sbw-status-' + kind;
    validation.textContent = message;
    appendSupportLine(validation, support);
    validation.classList.remove('sbw-hidden');
  }

  function clearVerdict() {
    // Rule 4, in one place: no PAT is held without a CURRENT valid verdict
    // for the CURRENT repo (H1). Called on every keystroke and on every
    // refusal, so the "checked" state can never outlive what earned it.
    state.pat = '';
    state.patValidation = null;
    state.patValidatedRepo = null;
    nextBtn.disabled = true;
  }

  // ONE checker, TWO triggers: the debounce behind the field and the
  // explicit "Check token" button. They differ ONLY in `source`, which
  // selects the refusal copy (a half-typed token mid-paste is not an
  // error; the same token after a deliberate press is). Two copies of this
  // — one per trigger — is the drift this file already records twice.
  async function runPatCheck(source) {
    const mySeq = ++state.patSeq;
    const myGen = wizardGen;
    const req = patCheckRequest(state.inviteMetadata, input.value);

    if (!req.ok) {
      clearVerdict();
      const refusal = (PAT_REFUSAL[source] || PAT_REFUSAL.button)[req.code];
      if (refusal) setValidation(refusal[0], refusal[1]);
      else { validation.classList.add('sbw-hidden'); validation.textContent = ''; }
      return;
    }

    setValidation('checking', 'Checking your GitHub token against GitHub…');
    try {
      const r = await fetch(req.url, {
        method: req.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body),
      });
      const j = await r.json();
      if (mySeq !== state.patSeq || !isFresh(myGen)) return;

      const verdict = patVerdict(j, state.inviteMetadata, state.mode);
      setValidation(verdict.kind, verdict.message, verdict.support);
      if (!patVerdictAccepts(verdict)) { clearVerdict(); return; }

      // Accepted (valid, or valid-but-read-only) → store it, and record
      // the repo it was checked against — REQ's repo, not whatever the
      // metadata says now, so the two can never disagree (H1).
      state.patValidation = j;
      state.pat = req.body.pat;
      state.patValidatedRepo = req.body.repo;
      nextBtn.disabled = false;
    } catch (err) {
      if (mySeq !== state.patSeq || !isFresh(myGen)) return;
      clearVerdict();
      const u = userMessageFrom(err);
      setValidation('error', 'Could not check your GitHub token. ' + u.error, supportLineText(u.detail, u.code));
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(state.patDebounce);
    const mySeq = ++state.patSeq;   // rule 3: anything in flight is now stale
    const myGen = wizardGen;
    clearVerdict();

    const pat = input.value.trim();
    if (!pat) { validation.classList.add('sbw-hidden'); validation.textContent = ''; return; }
    if (pat.length < 20) {
      const refusal = PAT_REFUSAL.typing.short;
      setValidation(refusal[0], refusal[1]);
      return;
    }

    state.patDebounce = setTimeout(() => {
      // L4 fix: gate the SEND, not just the response.
      if (mySeq !== state.patSeq || !isFresh(myGen)) return;
      runPatCheck('typing');
    }, 400);
  });

  // The button answers immediately — no debounce, and it cancels a pending
  // one so the same token is not checked twice.
  checkBtn?.addEventListener('click', () => {
    clearTimeout(state.patDebounce);
    runPatCheck('button');
  });

  nextBtn.addEventListener('click', async () => {
    // CREATE: the token step comes BEFORE the invite (D4), so its Continue is
    // what mints the invite — for a repository the token has just reached.
    if (state.mode === 'create') {
      await mintInvite(wizardGen, nextBtn);
      return;
    }
    goToStep(4, wizardGen);
    populateDomains();
  });
}

// ── Step 4: pick personal domains + display name ──────────────────────────

async function populateDomains() {
  const container = byId('sbw-domain-checkboxes');
  if (!container) return;
  const myGen = wizardGen;
  // Delay-gated: the field label and its help text are already on screen, so
  // a domain list that arrives in a few milliseconds never paints a
  // placeholder at all. Only a genuinely slow read reveals one.
  container.innerHTML = '';
  if (domainsGate) domainsGate.cancel();
  domainsGate = createLoadingGate({
    onChange: () => {
      if (!isFresh(myGen) || !domainsGate || !domainsGate.visible) return;
      const c = byId('sbw-domain-checkboxes');
      if (c) c.innerHTML = loaderHtml('Loading domains…', 'sbw-hint');
    },
  });
  domainsGate.begin();

  try {
    const r = await fetch('/api/domains');
    const j = await r.json();
    if (!isFresh(myGen)) return;
    const domains = Array.isArray(j) ? j : (j.domains || []);
    // Never contribute from a mirror.
    const eligible = domains.filter((d) => {
      const name = typeof d === 'string' ? d : d.name;
      return name && !name.startsWith('shared-');
    });

    if (eligible.length === 0) {
      container.innerHTML = '';
      const p = document.createElement('p');
      p.className = 'sbw-hint';
      p.textContent = 'No personal domains found. Create one from the Domains view first, then come back.';
      container.appendChild(p);
      return;
    }

    // Rule 2: rebuild CHECKED from state, pruning stale selections against
    // the live domain list.
    const eligibleNames = new Set(eligible.map((d) => (typeof d === 'string' ? d : d.name)));
    for (const sel of [...state.selectedDomains]) {
      if (!eligibleNames.has(sel)) {
        state.selectedDomains.delete(sel);
        // A pruned pre-tick is not the user's change either.
        state.preselectedDomains = (state.preselectedDomains || []).filter((d) => d !== sel);
      }
    }

    container.innerHTML = '';
    // The domain's RECORDED identity slot (rule 5, v3.76.0) from the route's
    // `identity` map — never a position — so a domain is the same colour here
    // as on its sidebar row.
    const identity = j && typeof j === 'object' && !Array.isArray(j) ? j.identity : null;
    for (const d of eligible) {
      const name = typeof d === 'string' ? d : d.name;
      const label = document.createElement('label');
      label.className = 'sbw-checkbox-label';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      // Same component as the two markup-string checkboxes in this file.
      // This site is built with createElement rather than an HTML string,
      // which is exactly why a hand-written audit list missed it — the
      // class invariant in scripts/test-next-checkbox.js enumerates BOTH
      // shapes from disk for that reason.
      cb.className = 'cur-check';
      cb.value = name;
      cb.checked = state.selectedDomains.has(name); // rule 2
      const span = document.createElement('span');
      span.className = 'sbw-domain-name';
      const dot = document.createElement('span');
      dot.className = ('cur-sb-dot ' + domainIdentityClass(identity, name)).trim();
      dot.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.textContent = (d && typeof d === 'object' && d.displayName) ? d.displayName : name;
      span.appendChild(dot);
      span.appendChild(text);
      label.appendChild(cb);
      label.appendChild(span);
      cb.addEventListener('change', () => {
        if (cb.checked) state.selectedDomains.add(name);
        else state.selectedDomains.delete(name);
      });
      container.appendChild(label);
    }
  } catch (err) {
    if (!isFresh(myGen)) return;
    container.textContent = '';
    const p = document.createElement('p');
    p.className = 'sbw-status sbw-status-error';
    setErrorText(p, 'Could not load domains. ', err);
    container.appendChild(p);
  } finally {
    // Timer hygiene (load-bearing): covers every early return in the try
    // above. An armed delay timer that outlived this call would paint
    // "Loading domains…" over an already-populated (or torn-down) list.
    if (domainsGate) { domainsGate.cancel(); domainsGate = null; }
  }
}

// A connection is read-only when the PAT verdict was valid-but-no-write —
// H1 fix: AND that verdict was actually obtained for the CURRENT invite
// metadata's repo (same guard as currentValidatedPat(), independently
// enforced here since this is the other of the only two places the rest
// of the file reads the verdict).
function isReadOnlyVerdict() {
  if (!state.inviteMetadata || !state.patValidation) return false;
  if (state.patValidatedRepo !== state.inviteMetadata.repo) return false;
  const v = state.patValidation;
  return !!(v.valid && !v.hasWriteAccess);
}

function bindStep4() {
  const nameEl = byId('sbw-display-name');
  const attrEl = byId('sbw-attribute-name');
  const next = byId('sbw-step4-next');
  const status = byId('sbw-step4-status');
  if (!next) return;

  nameEl?.addEventListener('input', () => { state.displayName = nameEl.value.trim(); });
  attrEl?.addEventListener('change', () => { state.attributeByName = attrEl.checked; });

  next.addEventListener('click', () => {
    const myGen = wizardGen;
    status?.classList.add('sbw-hidden');
    if (state.selectedDomains.size === 0 && !isReadOnlyVerdict()) {
      if (status) {
        // D8: "(You can change this later.)" was false — a connection's
        // domains are fixed at join; changing them means leave and re-join.
        status.textContent = 'Pick at least one domain to contribute. This is fixed when you join — to change it later you leave and join again.';
        status.className = 'sbw-status sbw-status-error';
        status.classList.remove('sbw-hidden');
      }
      return;
    }
    if (!state.displayName) {
      state.displayName = 'Anonymous Fellow';
      if (nameEl) nameEl.value = 'Anonymous Fellow';
    }
    refreshConsentTextForMode();
    populateReview();
    goToStep(5, myGen);
  });
}

// ── Step 5: review + consent + save ───────────────────────────────────────

function populateReview() {
  const meta = state.inviteMetadata;
  const box = byId('sbw-panel-step-5')?.querySelector('.sbw-review');
  if (!box || !meta) return;
  box.querySelector('[data-field="name"]').textContent = meta.name;
  const set = (field, text) => { const el = box.querySelector('[data-field="' + field + '"]'); if (el) el.textContent = text; };
  set('folder', 'collective/' + (meta.shared_domain || '') + '/wiki/ · ' + (meta.branch || 'main'));
  set('mirror', 'shared-' + mirrorSlugForName(meta.name));
  const adminDt = box.querySelector('[data-field="admin-token-dt"]');
  const adminDd = box.querySelector('[data-field="admin-token"]');
  const holdsAdmin = state.mode === 'create' && !!state.generatedAdminToken;
  // v4.1.2 (audit B9): `.sbw-hidden` has only compound CSS rules, none for a
  // dt/dd, so the class alone left an empty ADMIN TOKEN row on every join.
  // The `hidden` attribute is what hides it; the class is kept for callers.
  if (adminDt) { adminDt.classList.toggle('sbw-hidden', !holdsAdmin); adminDt.hidden = !holdsAdmin; }
  if (adminDd) {
    adminDd.classList.toggle('sbw-hidden', !holdsAdmin);
    adminDd.hidden = !holdsAdmin;
    adminDd.textContent = holdsAdmin ? 'stored on this computer when you press Save & Connect' : '';
  }
  box.querySelector('[data-field="repo"]').textContent =
    meta.repo + (isReadOnlyVerdict() ? ' (read-only member — Get updates only)' : '');
  box.querySelector('[data-field="domains"]').textContent =
    [...state.selectedDomains].join(', ') || (isReadOnlyVerdict() ? '(none — read-only members don’t send)' : '(none)');
  box.querySelector('[data-field="display-name"]').textContent = state.displayName;
  box.querySelector('[data-field="attribution"]').textContent =
    state.attributeByName ? 'show name in contribution records' : 'anonymous UUID (default)';
}

function refreshConsentTextForMode() {
  const meta = state.inviteMetadata;
  if (!meta) return;
  const ul = byId('sbw-panel-step-5')?.querySelector('.sbw-consent ul');
  if (!ul) return;
  const ipLineText = meta.data_handling_terms === 'organisational'
    ? 'By contributing, you assign copyright in contributed pages to the organisation per your employment agreement.'
    : 'You retain copyright in your original content. The group owns the combined output.';
  const items = ul.querySelectorAll('li');
  if (items[1]) items[1].textContent = ipLineText;
}

function bindStep5() {
  const consent = byId('sbw-consent');
  const save = byId('sbw-step5-save');
  const status = byId('sbw-step5-status');
  if (!consent || !save) return;

  consent.addEventListener('change', () => {
    state.consent = consent.checked;
    save.disabled = !consent.checked || state.saveInProgress;
  });

  save.addEventListener('click', async () => {
    if (!state.consent) return;
    const myGen = wizardGen;
    state.saveInProgress = true;      // M3 fix: gates Escape/backdrop/close — see onWizardKeydown and bindChrome
    save.disabled = true;
    save.textContent = 'Saving…';
    status?.classList.add('sbw-hidden');
    setSaveChromeDisabled(true);       // M3 fix: Close (x) + this panel's Back also disabled while a credential write is in flight

    try {
      // N5 fix: this whole block used to sit OUTSIDE the try — a throw
      // here (e.g. state.inviteMetadata somehow null) left the button
      // stuck at "Saving…", disabled, with no recovery but Escape (which
      // is now itself blocked while saveInProgress — see M3 fix above).
      const meta = state.inviteMetadata;
      if (!meta) throw new Error('Lost the connection details — go back to step 1 and try again.');

      // ONE function (v3.65.3, D1): the rule is unchanged, byte for byte,
      // and it is now the SAME function every step shows the mirror name
      // from — see mirrorSlugForName(). A DIFFERENT slugify than the admin
      // step-1 "folder inside the repo" field, on purpose.
      const brainSlug = mirrorSlugForName(meta.name);

      const connection = {
        label: meta.name,
        storage_type: meta.storage_type || 'github',
        github_repo_owner: meta.repo.split('/')[0],
        github_repo_name: meta.repo.split('/')[1],
        github_pat: currentValidatedPat(), // H1 fix: '' unless the verdict actually matches this repo
        github_branch: meta.branch || 'main',
        fellow_display_name: state.displayName,
        shared_domain: meta.shared_domain,
        shared_brain_slug: brainSlug,
        local_domains: [...state.selectedDomains],
        attribute_by_name: state.attributeByName,
        read_only: isReadOnlyVerdict(), // H1 fix: same repo-matching guard
        data_handling_terms: meta.data_handling_terms || 'contributor_retains',
        enabled: true,
      };
      if (state.mode === 'create' && state.generatedAdminToken) {
        connection.admin_token = state.generatedAdminToken;
      }

      const r = await fetch('/api/sharedbrain/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connection }),
      });
      const j = await r.json().catch(() => ({}));
      if (!isFresh(myGen)) return;
      if (!r.ok) throw errorFromResponse(r, j, 'The server did not say why.');

      const onSaved = state.onSaved;
      closeWizard(); // rule 5: wipes state, incl. the PAT, and tears down the DOM
      if (typeof onSaved === 'function') onSaved();
    } catch (err) {
      if (!isFresh(myGen)) return;
      if (status) {
        setErrorText(status, 'Could not save. ', err);
        status.className = 'sbw-status sbw-status-error';
        status.classList.remove('sbw-hidden');
      }
      save.textContent = 'Save & Connect';
      state.saveInProgress = false;
      save.disabled = false;
      setSaveChromeDisabled(false); // M3 fix
    }
  });
}

// M3 fix: disables/re-enables the Close (x) button and step 5's own Back
// button for the duration of a save. Escape and the backdrop click are
// blocked by checking state.saveInProgress directly (see onWizardKeydown
// and bindChrome) rather than by relying on these being disabled — two
// independent guards, same shape as the rest of this file's credential
// paths (see e.g. the H1 fix above): losing either one still leaves the
// other.
function setSaveChromeDisabled(disabled) {
  const closeBtn = byId('sbw-close');
  if (closeBtn) closeBtn.disabled = disabled;
  const step5Back = byId('sbw-panel-step-5')?.querySelector('[data-sbw-action="back"]');
  if (step5Back) step5Back.disabled = disabled;
}

// ── Admin step 1: collect form, generate invite + admin token ────────────

// Verbatim from the shipping app's slugifyForSharedDomain — deliberately a
// DIFFERENT function than the brainSlug derivation in bindStep5's save
// handler (this one keeps underscores and collapses repeated hyphens; that
// one doesn't). See this file's header and bindStep5's own comment.
function slugifyForSharedDomain(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 40);
}

function bindAdminStep1() {
  const next = byId('sbw-admin-step1-next');
  const status = byId('sbw-admin-step1-status');
  if (!next) return;

  const nameEl = byId('sbw-admin-name');
  const slugEl = byId('sbw-admin-shared-domain');

  const mirrorEl = byId('sbw-admin-mirror');
  const paintMirror = () => {
    const code = mirrorEl && mirrorEl.querySelector ? mirrorEl.querySelector('[data-field="mirror"]') : null;
    if (code) code.textContent = 'shared-' + mirrorSlugForName(nameEl ? nameEl.value.trim() : '');
  };
  if (nameEl && slugEl) {
    nameEl.addEventListener('input', () => {
      if (!state.slugManuallyEdited) slugEl.value = slugifyForSharedDomain(nameEl.value);
      paintMirror();
    });
    slugEl.addEventListener('input', () => {
      state.slugManuallyEdited = slugEl.value.length > 0;
    });
  }

  next.addEventListener('click', async () => {
    const myGen = wizardGen;
    // A pasted GitHub link is accepted (v4.5.1): what reaches the check is
    // owner/name, and the field shows it so the person sees what was used.
    const repoEl = byId('sbw-admin-repo');
    const repoTyped = repoEl.value;
    const repo = normalizeRepoInput(repoTyped);
    if (repo && repo !== repoTyped.trim()) repoEl.value = repo;
    const name = byId('sbw-admin-name').value.trim();
    const sharedDomain = byId('sbw-admin-shared-domain').value.trim();
    const branch = byId('sbw-admin-branch').value.trim() || 'main';
    const dht = byId('sbw-panel-admin-step-1')?.querySelector('input[name="sbw-admin-dht"]:checked')?.value || 'contributor_retains';

    status?.classList.add('sbw-hidden');

    function fail(msg) {
      if (status) { status.textContent = msg; status.className = 'sbw-status sbw-status-error'; status.classList.remove('sbw-hidden'); }
    }

    // Client-side validation mirroring the server's checks for repo,
    // display name, shared_domain, AND branch (M2 fix — the branch rule
    // was missing here entirely, despite this comment's own prior claim
    // of "verbatim"; that overclaim is exactly why it went unnoticed: a
    // comment that says more than the code does stops the next reviewer
    // looking). The branch regex is copied byte-for-byte from BOTH
    // decodeInviteToken (src/routes/sharedbrain.js) and validateConnection
    // (src/brain/sharedbrain-config.js) — those two already had to match
    // each other for parse-invite and save to agree; this is now a third,
    // client-side copy of the same rule, so a malformed branch is caught
    // here instead of silently minting a token every contributor's wizard
    // (and the admin's own eventual /save) will refuse.
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/.test(repo)) {
      fail(repoFormatError(repo));
      return;
    }
    if (!name) { fail('Display name is required.'); return; }
    if (!/^[a-z0-9][a-z0-9_-]{0,127}$/i.test(sharedDomain)) {
      fail('Folder name: use letters, digits, hyphens or underscores — no spaces, and it has to start with a letter or a digit.');
      return;
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/.test(branch) || branch.includes('..')) {
      fail('Branch name: use letters, digits, dots, hyphens, underscores or slashes — no spaces, and no “..”. Most groups want “main”.');
      return;
    }

    // ── NO INVITE YET (v3.65.3, D4) ────────────────────────────────────
    // This step used to mint the invite and the admin token here, before
    // anything had checked the repository. It now records the metadata —
    // which is what the token step checks against — asks whether this
    // computer can take the brain (D2: a mirror name another brain here
    // already uses), and moves on. The invite is minted by the token step's
    // Continue, once the token has reached the repository.
    const meta = { v: 1, repo, name, shared_domain: sharedDomain, branch, data_handling_terms: dht, storage_type: 'github' };
    next.disabled = true;
    next.textContent = 'Checking…';
    try {
      const refusal = await checkClash(meta);
      if (!isFresh(myGen)) return;
      if (refusal) { fail(refusal); return; }
      setInviteMetadata(meta); // H1 fix — a changed repo clears the token verdict
      goToStep(2, myGen);
    } finally {
      if (isFresh(myGen)) { next.disabled = false; next.textContent = 'Continue →'; }
    }
  });
  paintMirror();
}

/** Create mode's token-step Continue: mint the invite (and, once, the admin
 *  token) for the metadata step 1 recorded, then show it (v3.65.3, D4).
 *  POST /generate-invite is a pure local encode; what makes this the right
 *  moment is that the token beside it has just reached the repository. */
async function mintInvite(myGen, btn) {
  const meta = state.inviteMetadata;
  const status = byId('sbw-step3-status');
  if (status) { status.classList.add('sbw-hidden'); status.textContent = ''; }
  if (!meta || !isFresh(myGen)) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Generating…'; }
  try {
    const r = await fetch('/api/sharedbrain/generate-invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repo: meta.repo, name: meta.name, shared_domain: meta.shared_domain, branch: meta.branch,
        data_handling_terms: meta.data_handling_terms, storage_type: 'github',
      }),
    });
    const j = await r.json();
    if (!isFresh(myGen)) return;
    if (!r.ok) throw errorFromResponse(r, j, 'The server did not say why.');

    state.generatedInviteToken = j.token;
    // Rule 7: keep the FIRST generated admin token across a Back+regenerate.
    if (!state.generatedAdminToken && j.admin_token) state.generatedAdminToken = j.admin_token;

    const inviteTokEl = byId('sbw-admin-invite-token');
    if (inviteTokEl) inviteTokEl.textContent = j.token;
    const adminTokEl = byId('sbw-admin-admin-token');
    if (adminTokEl && state.generatedAdminToken) adminTokEl.textContent = state.generatedAdminToken;
    const collabLink = byId('sbw-admin-collab-link');
    if (collabLink) collabLink.href = 'https://github.com/' + meta.repo + '/settings/access';

    goToStep(3, myGen);
  } catch (err) {
    if (!isFresh(myGen)) return;
    if (status) {
      setErrorText(status, 'Could not generate the invite. ', err);
      status.className = 'sbw-status sbw-status-error';
      status.classList.remove('sbw-hidden');
    }
  } finally {
    // Re-enabled only while a verdict still stands: a Back-and-edit in the
    // meantime (H1) clears the verdict and must leave Continue grey.
    if (isFresh(myGen) && btn) { btn.textContent = 'Continue →'; btn.disabled = !currentValidatedPat(); }
  }
}

// ── Admin step 2: copy invite/admin token, advance to PAT step ───────────

function bindCopyButton(btnId, getText) {
  const copyBtn = byId(btnId);
  if (!copyBtn) return;
  copyBtn.addEventListener('click', async () => {
    const text = getText();
    if (!text) return;
    const label = copyBtn.querySelector('span');
    try {
      await navigator.clipboard.writeText(text);
      const original = label ? label.textContent : 'Copy';
      copyBtn.classList.add('copied');
      if (label) label.textContent = 'Copied';
      setTimeout(() => { copyBtn.classList.remove('copied'); if (label) label.textContent = original; }, 1800);
    } catch {
      if (label) {
        const original = label.textContent;
        label.textContent = 'Copy blocked — select and copy manually';
        setTimeout(() => { label.textContent = original; }, 4000);
      }
    }
  });
}

function bindAdminStep2() {
  bindCopyButton('sbw-admin-copy-invite', () => state.generatedInviteToken);
  bindCopyButton('sbw-admin-copy-admin-token', () => state.generatedAdminToken);
  // The invite is step 3 in create mode now (D4); its Continue goes on to
  // the domains, and is therefore what populates them (rule 2's call site).
  byId('sbw-admin-step2-next')?.addEventListener('click', () => {
    goToStep(4, wizardGen);
    populateDomains();
  });
}
