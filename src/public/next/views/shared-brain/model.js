// views/shared-brain/model.js — what the Domain page's Shared Brain TAB says,
// decided from plain data (phase 5, release 2: CONTRACT-sharedbrain-v470,
// 2026-11-29; the owner approved PROPOSAL-phase5.md P5-D7, D8 and D9).
//
// DOM-FREE and import-light: scripts/test-shared-brain-page.js runs every
// function here in plain Node. views/shared.js gathers its state into these
// calls and views/shared-brain/page.js draws the answers from the shared kit.
//
// ── THE WORDS (contract §5) ─────────────────────────────────────────────────
// No internal id is ever said in Simple ("fellow bf356d1e…" was the old Leave
// row's reading): a member is their display name, or "you". "Cohort" is
// "group" everywhere on this tab. No prose is set in mono.
//
// ── NEVER-HIDE (D1) ─────────────────────────────────────────────────────────
// What a person must see — the pages waiting and their price, every confirm,
// every outcome and error, skipped pages, the token's verdict, a write already
// running, Leave's consequences, the shown-once admin token, a revoke's outcome
// and the invite error — is decided HERE for both modes alike. Pro adds data
// (the figure strip, the members table) and the admin's tools; it never owns
// the only copy of a warning.

import { fmtCount, fmtPages, fmtAge } from '../../shared/format.js';
import { formatUsdTypical } from '../../shared/format-usd.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v) => (typeof v === 'string' ? v : '');
const ms = (iso) => { const t = typeof iso === 'string' ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : null; };
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : (many || one + 's'));

/** The connection's role on this computer. `has_admin_token` is the list's own
 *  explicit boolean (never inferred from a masked credential). */
export function roleOf(conn) {
  if (conn && conn.read_only === true) return 'read-only';
  if (conn && conn.has_admin_token === true) return 'admin';
  return 'member';
}
/** The role in words, for the identity row. */
export const ROLE_WORDS = Object.freeze({ admin: 'admin', member: 'member', 'read-only': 'read-only member' });

/** The pending reading: `null` = could not be counted (never "nothing to send"). */
export function pendingOf(conn) {
  const pending = num(conn && conn.pending_pages);
  const r = num(conn && conn.pending_retry_pages);
  return { pending, retry: r === null ? 0 : Math.min(r, pending === null ? 0 : pending) };
}

/** The domains a connection draws on, in order, strings only. */
export function localsOf(conn) {
  return Array.isArray(conn && conn.local_domains) ? conn.local_domains.filter((d) => typeof d === 'string' && d) : [];
}

/** "Articles", "Articles and Work", "Articles, Work and Notes". */
export function listWords(names) {
  const a = (names || []).filter(Boolean);
  if (a.length <= 1) return a[0] || '';
  return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
}

/** The repository as a person reads it, and a link only for a real GitHub repo. */
export function repoOf(conn) {
  if (conn && conn.storage_type === 'github' && conn.github_repo_owner && conn.github_repo_name) {
    const label = conn.github_repo_owner + '/' + conn.github_repo_name;
    return { label, url: 'https://github.com/' + label, collaboratorsUrl: 'https://github.com/' + label + '/settings/access' };
  }
  if (conn && conn.storage_type === 'local') return { label: 'a folder on this computer', url: null, collaboratorsUrl: null };
  return { label: 'its storage', url: null, collaboratorsUrl: null };
}

/**
 * Did this connection ever SEND a contribution? Only `last_contribution_at`
 * says so: it is set when a contribution was actually written to the group's
 * storage. `last_push_at` is the push's SCAN WATERMARK (src/brain/
 * sharedbrain.js) — it advances on a push that sent nothing ("No pages
 * changed", or every page failing), so it never ticks a step or says "sent"
 * (fix round, audit M1).
 */
export function hasPushed(conn) {
  return !!(conn && ms(conn.last_contribution_at) !== null);
}

// ═══════════════════════════════════════════════════════════════════════════
// THE STATUS SENTENCE — composed only from what the tab reads
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ONE sentence (two short clauses) about where this brain stands for you.
 *
 *   o.conn         the connection (GET /list, masked)
 *   o.mirrorPages  pages in the local mirror (null = unknown / not pulled)
 *   o.onMirror     true on the `shared-*` mirror's own page
 *   now            the clock
 */
export function statusSentence(o, now = Date.now()) {
  const conn = (o && o.conn) || {};
  const role = roleOf(conn);
  const mirrorPages = num(o && o.mirrorPages);
  const pulledAge = ms(conn.last_pull_at) !== null ? fmtAge(conn.last_pull_at, now) : null;
  const parts = [];
  if (o && o.onMirror) {
    parts.push('This is the group’s shared wiki, read-only on this computer.');
  } else if (role === 'read-only') {
    parts.push('You read this brain; you do not send pages to it.');
  } else {
    const { pending } = pendingOf(conn);
    if (pending === null) parts.push('The pages waiting to be sent could not be counted.');
    else if (pending > 0) parts.push('You have ' + fmtPages(pending) + ' ready to send.');
    else if (hasPushed(conn)) parts.push('Everything you wrote has been sent.');
    else parts.push('There is nothing to send yet.');
  }
  // The second clause: what the shared wiki holds, as far as this computer knows.
  if (mirrorPages !== null && mirrorPages > 0) {
    parts.push('The shared wiki has ' + fmtPages(mirrorPages) + (pulledAge ? ', updated ' + pulledAge + '.' : '.'));
  } else if (role === 'admin' && !o.onMirror && ms(conn.last_synthesis_at) === null) {
    parts.push('You have not combined yet, so the shared wiki is empty until you do.');
  } else if (pulledAge === null) {
    parts.push('You have not got the group’s pages yet.');
  } else {
    parts.push('Last updated ' + pulledAge + '.');
  }
  return parts.join(' ');
}

// ═══════════════════════════════════════════════════════════════════════════
// THE PRICE (P5-D9)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * "about $0.02–$0.12" for the pages waiting, from GET /api/sharedbrain/estimate
 * (priced server-side, one call per page, through llm.js priceUsageUsd — the
 * stated assumption lives in src/brain/sharedbrain-estimate.js). '' when there
 * is nothing honest to say.
 */
export function rangeText(low, high) {
  const lo = formatUsdTypical(low);
  const hi = formatUsdTypical(high);
  if (!lo || !hi) return '';
  return 'about ' + (lo === hi ? lo : lo + '–' + hi);
}

/** The estimate's state for a price clause: 'loading' | 'needs-key' | 'free' |
 *  'priced' | 'unpriced' | 'unknown'. */
export function priceState(est) {
  if (est === 'loading') return 'loading';
  if (!est || typeof est !== 'object' || est.error) return 'unknown';
  if (est.needsKey) return 'needs-key';
  if (est.free) return 'free';
  if (est.push && num(est.push.usdLow) !== null) return 'priced';
  return 'unpriced';
}

/** The Send row's cost clause (Simple and Pro alike). */
export function sendCostWords(est, pending) {
  const s = priceState(est);
  if (s === 'needs-key') return 'add an API key in Settings to send';
  if (s === 'free') return 'free on ' + str(est.modelLabel);
  if (s === 'priced') {
    const t = rangeText(est.push.usdLow, est.push.usdHigh);
    return (est.modelLabel ? 'summarised on ' + est.modelLabel + ' · ' : '') + (t || 'priced per page');
  }
  if (s === 'unpriced') return 'summarised on ' + str(est.modelLabel || 'your AI model') + ' · its price is not published, so no estimate';
  if (s === 'loading') return 'pricing…';
  void pending;
  return 'spends API credits · no estimate could be made';
}

/** The Push confirm's sentence (both modes). Always says it spends credits. */
export function pushConfirmWords(o) {
  const conn = (o && o.conn) || {};
  const est = o && o.estimate;
  const { pending } = pendingOf(conn);
  const from = listWords(localsOf(conn).map((d) => (o && typeof o.nameOf === 'function' ? o.nameOf(d) : d)));
  const pages = pending === null ? 'the pages changed since your last send' : fmtPages(pending);
  const q = 'Send ' + pages + (from ? ' from ' + from : '') + '?';
  const s = priceState(est);
  let cost;
  if (s === 'priced') {
    const t = rangeText(est.push.usdLow, est.push.usdHigh);
    cost = 'Each is summarised with ' + str(est.modelLabel) + ' before it is sent — this spends API credits, ' + (t || 'priced per page')
      + (pending !== null && pending > 0 ? ' for ' + fmtPages(pending) : '') + '.';
  } else if (s === 'free') {
    cost = 'Each is summarised with ' + str(est.modelLabel) + ' before it is sent; that model is free.';
  } else if (s === 'unpriced') {
    cost = 'Each is summarised with ' + str(est.modelLabel || 'your AI model') + ' before it is sent — this spends API credits, and that model’s price is not published, so there is no estimate.';
  } else {
    cost = 'Each is summarised with your AI model before it is sent — this spends API credits, and there is no cost estimate right now.';
  }
  return { question: q, line: cost + ' Nothing has been sent yet.' };
}

/** The Run synthesis price clause: per conflicting pair, never a run total
 *  (the number of pairs is unknown until the run reads the contributions). */
export function synthCostWords(est) {
  const s = priceState(est);
  if (s === 'needs-key') return 'Add an API key in Settings to run it.';
  if (s === 'free') return 'It runs on ' + str(est.modelLabel) + ', which is free.';
  if (est && est.resolve && num(est.resolve.usd) !== null) {
    const one = formatUsdTypical(est.resolve.usd);
    return 'It calls ' + str(est.modelLabel || 'your AI model') + ' only for facts two members state differently — about ' + one
      + ' for each such pair; how many a run meets is not known until it runs.';
  }
  return 'It calls your AI model for facts two members state differently — this spends API credits, and there is no cost estimate right now.';
}

// ═══════════════════════════════════════════════════════════════════════════
// THE ROWS (Simple; Pro draws the same rows)
// ═══════════════════════════════════════════════════════════════════════════

/** "What leaves this computer" — composed from local_domains + the repo. */
export function whatLeaves(conn, nameOf) {
  const names = localsOf(conn).map((d) => (typeof nameOf === 'function' ? nameOf(d) : d));
  const repo = repoOf(conn);
  // Said ONCE (REVIEW-screen-v470 item 1): the row has no meta line of its
  // own; the sentence under it is the whole answer.
  return {
    title: 'What leaves this computer',
    meta: '',
    line: 'An AI summary of each new or changed page in ' + (listWords(names) || 'the domains you chose')
      + ' — never your sources, and never your other domains. It goes to ' + repo.label + '.',
  };
}

export function sendRow(conn, est, acting) {
  const { pending, retry } = pendingOf(conn);
  const meta = pending === null ? 'The pages waiting could not be counted'
    : pending === 0 ? 'Nothing waiting' : fmtPages(pending) + ' ready'
      + (retry > 0 ? ' (' + fmtCount(retry) + ' of them retried)' : '');
  void est;
  return { title: 'Send your contributions', meta, action: acting === 'push' ? 'Sending…' : 'Send…' };
}

/**
 * The never-hide cost line under the Send row while pages wait: it always says
 * that Push spends API credits, and the typical price when one is honest.
 * (The row's meta is one ellipsised line; this line wraps, so the price is
 * never cut off at 375 px.)
 */
export function pushCostLine(est, pending) {
  const s = priceState(est);
  const each = 'Send summarises each page with your AI model, which spends API credits';
  if (s === 'needs-key') return each + '. Add an API key in Settings to send.';
  if (s === 'free') return 'Send summarises each page with ' + str(est.modelLabel) + ', which is free.';
  if (s === 'priced') {
    const t = rangeText(est.push.usdLow, est.push.usdHigh);
    return 'Send summarises each page with ' + str(est.modelLabel) + ', which spends API credits'
      + (t ? ': ' + t + (num(pending) !== null && pending > 0 ? ' for ' + fmtPages(pending) : '') + '.' : '.');
  }
  if (s === 'unpriced') return each + '; that model’s price is not published, so there is no estimate.';
  if (s === 'loading') return each + '.';
  return each + '; there is no cost estimate right now.';
}

/** The Run synthesis row's meta: when it last ran from this computer. */
export function lastSynthesisMeta(conn, now = Date.now()) {
  return ms(conn && conn.last_synthesis_at) !== null
    ? 'Last run ' + fmtAge(conn.last_synthesis_at, now) + ' · merges everyone’s summaries into the shared wiki'
    : 'Never run · merges everyone’s summaries into the shared wiki';
}

export function pullRow(conn, mirror, mirrorPages, acting, now = Date.now()) {
  const pulled = ms(conn && conn.last_pull_at) !== null ? 'last updated ' + fmtAge(conn.last_pull_at, now) : 'no updates yet';
  const into = mirror ? ' into ' + mirror + (num(mirrorPages) !== null ? ' (' + fmtPages(mirrorPages) + ', read-only)' : ' (read-only)') : '';
  return {
    title: 'Get the group’s updates',
    meta: pulled.charAt(0).toUpperCase() + pulled.slice(1) + into,
    action: acting === 'pull' ? 'Getting updates…' : 'Get updates',
  };
}

export function skippedRow(skips) {
  const list = Array.isArray(skips) ? skips.filter((p) => typeof p === 'string' && p) : [];
  if (!list.length) return null;
  return {
    title: 'Skipped pages',
    meta: plural(list.length, 'page') + ' skipped after repeated failures: ' + list.slice(0, 3).join(', ') + (list.length > 3 ? ' and ' + fmtCount(list.length - 3) + ' more' : ''),
    action: 'Retry on next send',
  };
}

/** The token's state in words (checked / not checked) — never only a chevron. */
export const TOKEN_EXPIRY_WORDS = 'GitHub tokens expire without notice';
export function tokenRow(verdict, checking) {
  const said = checking ? 'Checking…'
    : !verdict ? 'Not checked'
      : verdict.kind === 'ok' ? 'Checked just now: it works'
        : verdict.kind === 'unknown' ? 'Checked: not conclusive yet'
          : verdict.kind === 'rejected' ? 'Checked: GitHub rejected it'
            : 'The check could not run';
  return { title: 'GitHub token', meta: said + ' · ' + TOKEN_EXPIRY_WORDS, action: checking ? 'Checking…' : 'Check now' };
}

export function leaveRow() {
  return { title: 'Leave this Shared Brain…', meta: 'Your files stay; only this connection is removed from this computer.', action: 'Leave…' };
}

/** Today's Leave consequences, said in the confirm (never behind anything).
 *  `extra` is leaveConsequences(conn) from views/shared.js (escaped text). */
export function leaveConfirmWords(mirror) {
  return 'Your knowledge files stay exactly as they are, including the read-only '
    + (mirror ? mirror + ' read-only copy' : 'read-only copy')
    + ' — only the connection is removed from this computer. This does not remove you as a GitHub collaborator on the repository; ask the admin for that. You can rejoin any time with a new invite code.';
}

/** Admin in Simple (P5-D7 as amended by the owner, 2026-11-29 and
 *  2026-11-30): Run synthesis and Invite someone are rows in BOTH modes;
 *  rotating the admin token and removing a member stay Pro's, named in one
 *  sentence + Turn on Pro (what they do is still said in both modes). */
export const ADMIN_SIMPLE_LINE = 'You are this brain’s admin. Rotating the admin code and removing a member are in Pro.';

/** The admin's "Invite someone" row (owner, 2026-11-30): permanent, in both
 *  modes, on a GitHub brain; it opens the invite helper. */
export function inviteRow() {
  return { title: 'Invite someone', meta: 'Add them on GitHub, then send them the invite code', action: 'Invite…' };
}

// ═══════════════════════════════════════════════════════════════════════════
// NEXT STEPS — the checklist for a new brain (contract §2)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * The steps, each ticked from REAL state, or null when there is nothing to
 * walk (every step done, or a read-only membership — its one task is the Get
 * updates row itself).
 *
 *   admin:  Send your pages · Invite your group · Run a synthesis · Get updates
 *   member: Send your pages · Get the group's updates
 *
 *   o.conn      the connection
 *   o.invited     the admin pressed Copy invite token (or Pro saw a group of
 *                 more than one): stored per connection, this computer only
 *   o.mirrorPages the local mirror's page count, when known (the pull step)
 */
export function nextSteps(o) {
  const conn = (o && o.conn) || {};
  const role = roleOf(conn);
  if (role === 'read-only') return null;
  const sent = hasPushed(conn);
  const { pending } = pendingOf(conn);
  const steps = [{
    key: 'send', title: 'Send your pages', done: sent,
    line: !sent && pending === 0
      ? 'There is nothing to send yet: Send turns on when a page in these domains is added or changed.'
      : 'Send sends an AI summary of each page to the group’s repository.',
    // Nothing waiting: the press cannot run (minor 1). aria-disabled, so
    // focus can still rest on it.
    action: { label: 'Send…', attrs: { 'data-sb-action': 'push-open', ...(pending === 0 ? { 'aria-disabled': 'true' } : {}) } },
  }];
  if (role === 'admin' && conn.storage_type === 'github') {
    // The invite token is a GitHub repository's (a local-folder brain has none).
    // Ticked ONLY by the stored mark (Copy invite token, or a group of more
    // than one seen in Pro and remembered by views/shared.js), so Simple and
    // Pro always agree (fix round, minor 5).
    steps.push({
      key: 'invite', title: 'Invite your group', done: !!(o && o.invited),
      line: 'Add each person as a collaborator on GitHub, then send them the invite code.',
      action: { label: 'Invite…', attrs: { 'data-sb-act': 'invite-helper' } },
    });
  }
  if (role === 'admin') {
    const synthDone = ms(conn.last_synthesis_at) !== null;
    steps.push({
      key: 'synth', title: 'Combine, so the shared wiki fills', done: synthDone,
      // Owner decision 2026-11-29: Run synthesis is in BOTH modes for an admin;
      // this press opens the SAME confirm as the Run synthesis row, under it.
      line: 'It merges everyone’s summaries into the shared wiki.',
      action: { label: 'Combine…', attrs: { 'data-sb-action': 'synthesize-open' } },
    });
  }
  // A pull ticks only when it brought pages (fix round, minor 9): a pull of
  // an empty collective (before anyone ran a synthesis) leaves the step open.
  // The mirror's page count decides when it is known; otherwise an admin's
  // pull must come after their synthesis, and a member's pull counts.
  const pullAt = ms(conn.last_pull_at);
  const synthAt = ms(conn.last_synthesis_at);
  const mp = num(o && o.mirrorPages);
  const pullDone = pullAt !== null && (mp !== null ? mp > 0 : !(role === 'admin' && (synthAt === null || pullAt < synthAt)));
  const pulledEmpty = pullAt !== null && !pullDone;
  steps.push({
    key: 'pull', title: 'Get the group’s updates', done: pullDone,
    line: pulledEmpty
      ? 'The shared wiki was empty when you got updates. Get updates again after ' + (role === 'admin' ? 'you combine' : 'the admin combines') + ' the sends.'
      : 'Get updates brings the shared wiki onto this computer, read-only.',
    action: { label: 'Get updates', attrs: { 'data-sb-action': 'pull' } },
  });
  if (steps.every((s) => s.done)) return null;
  return steps.map((s, i) => ({ ...s, n: i + 1, action: s.done ? null : s.action }));
}

/** The invite helper's words (contract §2; the token advice of v4.5.1
 *  Amendment 2 / B-SB6). Both GitHub cases are shown: which one applies cannot
 *  be told reliably from the invite. */
export function inviteHelp(conn) {
  const repo = repoOf(conn);
  return {
    title: 'Invite your group',
    collaborators: repo.collaboratorsUrl
      ? { label: 'Add collaborators on GitHub', url: repo.collaboratorsUrl, line: 'Each person needs a collaborator invitation to ' + repo.label + ', and must accept it.' }
      : null,
    inviteLine: 'Then send each of them the invite code. It carries the repository, branch and terms, and no password.',
    // Never to be confused with the ADMIN token (secret, shown once).
    notAdmin: 'It is not your admin code: that one stays secret and is never shown here.',
    tokenTitle: 'What each person needs from GitHub',
    tokenCases: [
      { when: 'If the repository belongs to an organization they are a member of:',
        what: 'a fine-grained token for this repository only, with Contents: Read and write.',
        link: { label: 'Fine-grained token', url: 'https://github.com/settings/personal-access-tokens/new' } },
      { when: 'If you invited them as a collaborator on your personal repository:',
        what: 'GitHub does not let fine-grained tokens write there, so a classic token with the repo scope. It reaches every private repository they can reach — they should set an expiry.',
        link: { label: 'Classic token', url: 'https://github.com/settings/tokens/new?scopes=repo&description=The%20Curator' } },
    ],
    tokenNote: 'This follows GitHub’s documented limits on fine-grained tokens; it was not tested live.',
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// PRO — figures and members
// ═══════════════════════════════════════════════════════════════════════════

/** The member's name as a person reads it — never a bare internal id. */
export function memberName(m, selfId) {
  if (m && selfId && m.fellow_id === selfId) return 'you';
  const n = m && typeof m.display_name === 'string' ? m.display_name.trim() : '';
  return n || 'Unnamed member';
}

/** The group's share figures from GET /:id/members (distinct pages summed). */
export function shareOf(members, selfId) {
  const list = Array.isArray(members) ? members : [];
  const total = list.reduce((n, m) => n + (num(m && m.pages) || 0), 0);
  const self = selfId ? list.find((m) => m && m.fellow_id === selfId) : null;
  const mine = self ? (num(self.pages) || 0) : 0;
  return { total, mine, pct: total > 0 ? Math.round((mine / total) * 100) : null };
}

/**
 * Pro's six figures. `cohort` is { members, selfFellowId } once loaded, the
 * string 'loading', null (not loaded) or { error }.
 */
export function figureTiles(o, now = Date.now()) {
  const conn = (o && o.conn) || {};
  const tile = (label, value, sub) => ({ label, value: value === null || value === undefined || value === '' ? '—' : value, sub: sub || '' });
  const { pending } = pendingOf(conn);
  const skips = Array.isArray(conn.permanent_skip) ? conn.permanent_skip.length : 0;
  const c = o && o.cohort;
  const loaded = c && typeof c === 'object' && Array.isArray(c.members);
  const share = loaded ? shareOf(c.members, c.selfFellowId) : null;
  const syn = ms(conn.last_synthesis_at) !== null ? fmtAge(conn.last_synthesis_at, now) : null;
  const pulled = ms(conn.last_pull_at) !== null ? 'updated ' + fmtAge(conn.last_pull_at, now) : 'no updates yet';
  return [
    tile('To send', conn.read_only ? 'none' : (pending === null ? 'unknown' : fmtCount(pending)), conn.read_only ? 'read-only member' : 'pages ready'),
    tile('Skipped', fmtCount(skips), 'after failures'),
    tile('Members', loaded ? fmtCount(c.members.length) : null, loaded ? 'in ' + str(conn.label) : (c === 'loading' ? 'reading…' : (c && c.error ? 'could not be read' : 'not read yet'))),
    tile('Your share', share && share.pct !== null ? share.pct + '%' : (loaded ? 'none yet' : null), share && share.total > 0 ? fmtCount(share.mine) + ' of ' + fmtCount(share.total) + ' pages' : ''),
    tile('Your copy', num(o && o.mirrorPages) !== null ? fmtCount(o.mirrorPages) : null, 'pages · ' + pulled),
    tile('Combine', syn || 'never', syn ? (roleOf(conn) === 'admin' ? 'run by you' : 'run from this computer') : (roleOf(conn) === 'admin' ? 'you run it' : 'run by the admin')),
  ];
}

/** The members table's columns (Pro). */
export const MEMBER_COLUMNS = Object.freeze([
  { id: 'member', label: 'Member', sort: true },
  { id: 'pages', label: 'Pages', sort: true, numeric: true },
  { id: 'share', label: 'Share', sort: true, numeric: true },
  { id: 'last', label: 'Last send', sort: true, numeric: true },
]);

/** The members table's rows. `revokeHtml(m)` draws the admin's Revoke…
 *  button for a member (the caller's; never for "you"). */
export function memberRows(members, selfId, now = Date.now()) {
  const list = Array.isArray(members) ? members : [];
  const { total } = shareOf(list, selfId);
  return list.map((m, i) => {
    const pages = num(m && m.pages) || 0;
    const t = ms(m && m.last_contributed_at);
    return {
      id: 'm' + i,
      fellowId: m && m.fellow_id,
      self: !!(selfId && m && m.fellow_id === selfId),
      name: memberName(m, selfId),
      short: m && typeof m.short_id === 'string' ? m.short_id : '',
      pages,
      share: total > 0 ? Math.round((pages / total) * 100) : null,
      lastText: t === null ? 'not reported' : fmtAge(m.last_contributed_at, now),
      lastSort: t,
    };
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// THE EMPTY TAB (P5-D8)
// ═══════════════════════════════════════════════════════════════════════════

/** The empty tab's words: the flag off, or on with this domain in none. */
export function emptyWords(o) {
  const enabled = !!(o && o.enabled);
  return {
    title: 'This domain isn’t part of a Shared Brain',
    line: 'A Shared Brain is a wiki a group writes together. You choose which of your domains send pages to it when you join.'
      + (enabled ? '' : ' Shared Brain is off in this copy of The Curator; joining turns it on.'),
    join: enabled ? 'Join with an invite…' : 'Turn on Shared Brain and join…',
    start: enabled ? 'Start a new Shared Brain…' : 'Turn on Shared Brain and start one…',
  };
}

/** Words a Simple screen of this tab may never say (the guard's list). */
export const SIMPLE_FORBIDDEN = Object.freeze([/\bfellow\b/i, /\bcohort\b/i]);
