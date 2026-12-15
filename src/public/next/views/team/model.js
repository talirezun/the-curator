// views/team/model.js — what TEAM'S BRAIN says, decided from plain data
// (B-11…B-17, B-22…B-24, B-27; owner-approved 2026-12-02; acceptance pictures
// t1–t6 in handoffs/2026-12-02-brains-design/).
//
// DOM-FREE and import-light: scripts/test-team-brain.js runs every function
// here in plain Node. views/shared.js gathers its state (GET /list, the cached
// members, each connection's card) into these calls and views/team/page.js
// draws the answers from the kit.
//
// ── HONEST BY CONSTRUCTION ──────────────────────────────────────────────────
//   · A copy that is behind is a STATE, never a need (B-24): "○ Pulled 6 days
//     ago", with Get updates secondary. ✓ "Pulled …" only for a recent pull.
//     NEVER "In sync": the app cannot know what the group holds without a
//     network read (P11). `pullState` is the one place this is decided.
//   · Combine says what waits (B-27, V-1 a): "● N people sent since" (the WAITING mark) — each person's
//     LAST send against the last combine, from the members data the page
//     already has (a per-send count is not in that data), or "Nothing new to
//     combine" with no button. Its price is per difference, never a total
//     (the number of differences is only known during the run).
//   · "Who wrote it" lists only people who have SENT (invited-but-never-sent
//     people are invisible in the data, B-14).
//   · There is no send or pull history: only the last timestamps (B-17).
//
// The word "In sync" (any case) never comes out of this file; the suite holds
// every string it returns to that.

import { fmtCount, fmtPages, fmtAge } from '../../shared/format.js';
import * as SBM from '../shared-brain/model.js';
import { TEAM_PROJECTS } from '../../shared/words.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v) => (typeof v === 'string' ? v : '');
const ms = (iso) => { const t = typeof iso === 'string' ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : null; };
const DAY = 86400000;

/** A pull within this many days reads ✓ (B-24); older reads ○, never ◆. */
export const PULL_RECENT_DAYS = 3;

/** The reason line every Send carries (F3): what leaves, and only that.
 *  v4.11.1 (gate-3 #6, picture t3): one sentence, said the same on the Send
 *  row and on Home's Send need. */
export const SEND_REASON = 'The group gets an AI summary of each page, never your original files';
/** Its short form, for the list's narrow cell. */
export const SEND_REASON_SHORT = 'AI summaries only';

/** Words this page may never say (B-24 and the Simple words rule). */
export const TEAM_FORBIDDEN = Object.freeze([/\bin sync\b/i, /\bfellow\b/i, /\bcohort\b/i, /\bsynthesis\b/i]);

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// ═══════════════════════════════════════════════════════════════════════════
// THE TWO DIRECTIONS (the table's columns are the legend, B-12)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Group → your copy. { kind: 'ready' | 'off', text, recent }
 *   ready  ✓ "Pulled 1 day ago" — a pull within PULL_RECENT_DAYS
 *   off    ○ "Pulled 6 days ago" / "Not pulled yet" — neutral, NEVER a need
 */
export function pullState(conn, now = Date.now()) {
  const t = ms(conn && conn.last_pull_at);
  if (t === null) return { kind: 'off', text: 'No updates yet', recent: false };
  const age = fmtAge(conn.last_pull_at, now) || 'a while ago';
  const recent = now - t <= PULL_RECENT_DAYS * DAY;
  return { kind: recent ? 'ready' : 'off', text: 'Updated ' + age, recent };
}

/**
 * Your pages → group. { kind, text, sub?, count }
 *   read-only  none (the cell is "—"): you read this brain, you send nothing
 *   needs-you  ◆ "23 to send" + "AI summaries only"
 *   unknown    "Not counted" — the count could not be taken (never "all sent")
 *   ready      ✓ "All sent" + "3 days ago" (only after a real send)
 *   off        ○ "Nothing to send yet"
 */
export function sendState(conn, now = Date.now()) {
  if (conn && conn.read_only === true) return { kind: 'none', text: '', count: 0 };
  const { pending } = SBM.pendingOf(conn);
  if (pending === null) return { kind: 'unknown', text: 'Not counted', sub: 'the pages waiting could not be counted', count: null };
  if (pending > 0) return { kind: 'needs-you', text: fmtCount(pending) + ' to send', sub: SEND_REASON_SHORT, count: pending };
  if (SBM.hasPushed(conn)) return { kind: 'ready', text: 'All sent', sub: fmtAge(conn.last_contribution_at, now) || '', count: 0 };
  return { kind: 'off', text: 'Nothing to send yet', count: 0 };
}

/** The price of sending `pending` pages, as a kit button's `paid` (or null
 *  when there is no honest figure — the reason line then says why). */
export function sendPaid(conn) {
  const est = conn && conn.estimate;
  const s = SBM.priceState(est);
  if (s === 'free') return { low: 0, high: 0 };
  if (s === 'priced') return { low: est.push.usdLow, high: est.push.usdHigh };
  return null;
}

/** Why Send has no price on it (never-hide), or ''. */
export function sendPriceNote(conn) {
  const est = conn && conn.estimate;
  const s = SBM.priceState(est);
  if (s === 'needs-key') return 'add an API key in Settings to send';
  if (s === 'unpriced') return 'summarised on ' + (str(est.modelLabel) || 'your AI model') + ' · its price is not published, so no estimate';
  if (s === 'unknown') return 'spends API credits · no estimate could be made';
  return '';
}

/** Combine's per-difference price as a kit `paid` ({usd, per}), or null. */
export function combinePaid(conn) {
  const est = conn && conn.estimate;
  const s = SBM.priceState(est);
  if (s === 'free') return { usd: 0, per: 'difference' };
  if (est && est.resolve && num(est.resolve.usd) !== null) return { usd: est.resolve.usd, per: 'difference' };
  return null;
}

/**
 * What waits for Combine (B-27). `members` is the cached members list, or
 * null when it has not been read.
 *   { kind: 'unknown', text: 'Not read yet' }       members not read
 *   { kind: 'ready', text: 'Nothing new to combine', count: 0, canRun: false }
 *   { kind: 'off', text: '1 person sent since', count: 1, names: ['River'], canRun: true }
 * "since" = after the last combine run from this computer
 * (`last_synthesis_at`); never run → everyone who has sent.
 */
/**
 * How long a reading of "who wrote it" may be said as current (fix round A,
 * audit M1). It matches the server's members cache (routes/sharedbrain.js
 * MEMBERS_CACHE_TTL_MS): a page re-asks on every mount, and a reading older
 * than this — or one taken before this computer's own last send — is drawn
 * "as of ‹age›", never as a fact about now.
 */
export const PEOPLE_FRESH_MS = 10 * 60 * 1000;

/** Is a reading of the people current enough to say "nothing new" from? */
export function peopleStale(conn, at, now = Date.now()) {
  const t = ms(at);
  if (t === null) return true;
  if (now - t > PEOPLE_FRESH_MS) return true;
  const mine = ms(conn && conn.last_contribution_at);
  return mine !== null && t < mine;
}

/**
 * How many people sent, ONE figure for the list and the page (fix round A,
 * gate #10). A reading taken before this computer's own last send cannot say
 * "nobody has sent yet" — this computer has — so it says nothing (null).
 */
export function peopleCount(conn, people) {
  if (!people || !Array.isArray(people.members)) return null;
  const n = people.members.length;
  const mine = ms(conn && conn.last_contribution_at);
  const at = ms(people.at);
  if (n === 0 && SBM.hasPushed(conn)) return null;
  if (mine !== null && at !== null && at < mine && n === 0) return null;
  return n;
}

/**
 * A pull's outcome in the page's words (fix round A, gate #12 / t6): one verb
 * ("Get updates" → "Got …"), no log phrasing, no local slug. The server's
 * "Pull complete: 23 new, 1 updated, 0 unchanged. Local domain: shared-x"
 * becomes "Got 23 new pages, 1 updated, 0 unchanged." Anything else is
 * returned as it came.
 */
export function pullOutcomeWords(message) {
  const m = /^(?:Pull complete|Updates received):\s*([^.]*)\.?(?:\s*Local domain:\s*\S+)?\s*$/.exec(String(message || '').trim());
  if (!m) return String(message || '');
  const parts = m[1].split(/,\s*/).filter(Boolean);
  if (parts.length && /^(\d+) new$/.test(parts[0])) {
    const n = Number(/^(\d+)/.exec(parts[0])[1]);
    parts[0] = n + (n === 1 ? ' new page' : ' new pages');
  }
  return 'Got ' + parts.join(', ') + '.';
}

export function combineState(conn, members, selfId, o) {
  if (!Array.isArray(members)) return { kind: 'unknown', text: 'Not read yet', count: null, names: [], canRun: true };
  // A reading that is not current (older than PEOPLE_FRESH_MS, or from before
  // this computer's own last send) never says "Nothing new": it says its age,
  // neutral, and Combine keeps its button (audit M1).
  const opts = o || {};
  const now = num(opts.now) !== null ? opts.now : Date.now();
  const stale = opts.at === undefined ? false : peopleStale(conn, opts.at, now);
  const since = ms(conn && conn.last_synthesis_at);
  const after = members.filter((m) => {
    const t = ms(m && m.last_contributed_at);
    return t !== null && (since === null || t > since);
  });
  // "as of ‹age›" rides every reading-based word (reaudit minor 5): the
  // page ticks the age (shared/age-ticker.js, `asOfAt`) and repaints when
  // the reading turns stale.
  const asOfAt = typeof opts.at === 'string' && ms(opts.at) !== null ? opts.at : null;
  const age = asOfAt ? fmtAge(asOfAt, now) : null;
  if (!after.length && stale) {
    return { kind: 'unknown', text: 'None seen', asOf: age, asOfAt, count: null, names: [], canRun: true, stale: true };
  }
  // v4.11.1 (gate-3 #8, picture t3): a Combine that never ran with nobody
  // who sent is NOT done — "○ Not run yet", no button. v4.17.0 (P2, SIMPLIFY
  // #22): "nobody has sent" is said ONCE, in the page's facts line; the row
  // shows its own state only.
  if (!after.length && since === null && !members.length) {
    return { kind: 'off', text: 'Not run yet', count: 0, names: [], canRun: false, never: true };
  }
  if (!after.length) return { kind: 'ready', text: 'Nothing new to combine', asOf: age, asOfAt, count: 0, names: [], canRun: false };
  const names = after.map((m) => SBM.memberName(m, selfId)).map((n) => (n === 'you' ? 'You' : n));
  // V-1 (a): work that waits with nothing wrong is the neutral WAITING mark
  // (● filled grey dot), never the hollow "off" ring.
  return {
    kind: 'waiting',
    text: fmtCount(after.length) + (after.length === 1 ? ' person sent since' : ' people sent since'),
    count: after.length,
    word: after.length === 1 ? 'person sent since' : 'people sent since',
    names,
    canRun: true,
  };
}

/**
 * What "Get updates" can bring (picture t3). The shared wiki is EMPTY only
 * when the group's reading says nobody has sent and no Combine has run: then
 * "○ Nothing to get yet" and no button. Anything else is the pull's state.
 */
export function getState(conn, people, now = Date.now()) {
  const n = peopleCount(conn, people);
  if (n === 0 && ms(conn && conn.last_synthesis_at) === null) return { kind: 'off', text: 'Nothing to get yet', empty: true, recent: false };
  return { ...pullState(conn, now), empty: false };
}

/** The Combine row's second line: who sent since, when the last run was, and what the AI is asked. */
export function combineLine(conn, cs, now = Date.now()) {
  const last = ms(conn && conn.last_synthesis_at) !== null ? fmtAge(conn.last_synthesis_at, now) : null;
  const who = cs && cs.count > 0 ? SBM.listWords(cs.names.slice(0, 3)) + (cs.names.length > 3 ? ' and ' + fmtCount(cs.names.length - 3) + ' more' : '') : '';
  // Who sent is the line when someone did (picture t6); otherwise what
  // Combine does (picture t3). Its ⓘ says the rest.
  if (who) return last ? who + ' sent since the last combine, ' + last : who + ' sent · never combined from this computer';
  return (last ? 'into the shared wiki · last combined ' + last : 'into the shared wiki') + ' · the AI is asked only where two people say different things';
}

// ═══════════════════════════════════════════════════════════════════════════
// THE LIST (t1): one row per Shared Brain, one action per row
// ═══════════════════════════════════════════════════════════════════════════

/**
 * The rows. `nameOf(slug)` gives a domain's display name; `peopleOf(id)` the
 * cached number of people who sent (or null); `mirrorPagesOf(conn)` the local
 * copy's page count (or null).
 * Each row: { id, name, role, roleWord, people, pages, from: [names], send, pull,
 *             action: { kind: 'send'|'pull'|null, primary }, readOnly }
 * The ONE primary is the first row that needs you (a Send); every other
 * action is secondary (B-12, P7-10). A copy that is behind is never a need.
 */
export function listRows(conns, o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const nameOf = typeof o.nameOf === 'function' ? o.nameOf : (d) => d;
  const peopleOf = typeof o.peopleOf === 'function' ? o.peopleOf : () => null;
  const pagesOf = typeof o.mirrorPagesOf === 'function' ? o.mirrorPagesOf : () => null;
  let primaryGiven = false;
  return (Array.isArray(conns) ? conns : []).map((c) => {
    const role = SBM.roleOf(c);
    const send = sendState(c, now);
    const pull = pullState(c, now);
    let action = null;
    if (send.kind === 'needs-you') {
      action = { kind: 'send', primary: !primaryGiven };
      primaryGiven = true;
    } else if (!pull.recent) {
      action = { kind: 'pull', primary: false };
    }
    return {
      id: str(c && c.id), name: str(c && c.label) || '(unnamed)', role,
      roleWord: role === 'read-only' ? 'reads only' : role,
      people: peopleOf(c && c.id), pages: pagesOf(c),
      from: role === 'read-only' ? [] : SBM.localsOf(c).map(nameOf),
      send, pull, action, readOnly: role === 'read-only',
    };
  });
}

/** The list's one sentence: how many you're in (the needs-you mark beside it
 *  is the page's: "◆ Pages wait to send", only when one does). */
export function listSentence(rows) {
  const n = rows.length;
  return 'You’re in ' + fmtCount(n) + (n === 1 ? ' Shared Brain' : ' Shared Brains');
}
/** Does any row need you (a Send waiting)? */
export function listNeedsYou(rows) {
  return rows.some((r) => r.send && r.send.kind === 'needs-you');
}

/** A row's meta line: "3 people · 120 shared pages" (what is known). */
export function rowMeta(r) {
  const bits = [];
  // "0 people" reads as broken (gate F10): nobody has sent yet, said so.
  if (num(r.people) !== null) bits.push(r.people === 0 ? 'nobody has sent pages yet' : fmtCount(r.people) + (r.people === 1 ? ' person' : ' people'));
  if (num(r.pages) !== null) bits.push(fmtCount(r.pages) + ' shared ' + (r.pages === 1 ? 'page' : 'pages'));
  return bits.join(' · ');
}

// ═══════════════════════════════════════════════════════════════════════════
// ONE SHARED BRAIN (t2, t3, t6)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Whole-number shares that ADD UP TO 100 (gate-3 #5, picture t6): the
 * largest-remainder method. Each share is floored, then the points left are
 * given one each to the largest remainders (ties: the earlier row). Plain
 * rounding can say 101% or 99% for three people. null when nobody has pages.
 */
export function largestRemainder(values) {
  const v = (Array.isArray(values) ? values : []).map((x) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0));
  const total = v.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return v.map(() => null);
  const exact = v.map((x) => (x / total) * 100);
  const out = exact.map((x) => Math.floor(x));
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => (b[0] - a[0]) || (a[1] - b[1]));
  for (let k = 0; left > 0 && k < order.length; k++, left--) out[order[k][1]] += 1;
  return out;
}

/** "Who wrote it" (B-14): people who have SENT, each with their share. */
export function peopleRows(members, selfId, now = Date.now()) {
  const rows = SBM.memberRows(members, selfId, now);
  const list = Array.isArray(members) ? members : [];
  const shares = largestRemainder(rows.map((r) => r.pages));
  return rows.map((r, i) => {
    const m = list[i] || {};
    const first = ms(m.first_contributed_at);
    return {
      ...r,
      share: shares[i],
      display: r.self ? 'You' : r.name,
      // The You avatar reads "You" (picture t6), not "YO".
      initials: r.self ? 'You' : (r.name.replace(/[^A-Za-z0-9 ]/g, '').trim().slice(0, 2).toUpperCase() || '··'),
      sends: num(m.submissions),
      since: first === null ? '' : 'since ' + new Date(first).toLocaleString('en', { month: 'short', timeZone: 'UTC' }),
      firstText: first === null ? '—' : new Date(first).toLocaleString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      sentText: r.lastText === 'not reported' ? 'not reported' : 'sent ' + r.lastText,
    };
  });
}

/** The header's facts line: "3 people · 120 shared pages". */
export function brainFacts(o) {
  const bits = [];
  if (num(o.people) !== null) bits.push(o.people === 0 ? 'nobody has sent pages yet' : fmtCount(o.people) + (o.people === 1 ? ' person' : ' people'));
  if (num(o.pages) !== null) bits.push(fmtCount(o.pages) + ' shared ' + (o.pages === 1 ? 'page' : 'pages'));
  return bits.join(' · ');
}

/**
 * The flow (B-17): You (+ your domains) and the others → the shared wiki →
 * your copy. Edges carry state only where it matters: your edge carries the
 * pages waiting (◆ N to send, null = not known), and the pull edge is labelled
 * with the pull's age; a read-only member has no edge of their own.
 */
export function flowModel(conn, o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const role = SBM.roleOf(conn);
  const send = sendState(conn, now);
  const pull = pullState(conn, now);
  const others = Array.isArray(o.otherNames) ? o.otherNames : null;
  const nameOf = typeof o.nameOf === 'function' ? o.nameOf : (d) => d;
  const name = str(conn && conn.label) || 'the Shared Brain';
  const nodes = [
    { id: 'you', col: 0, row: 0, title: 'You', sub: role === 'read-only' ? 'you read it' : (SBM.listWords(SBM.localsOf(conn).map(nameOf)) || 'your domains'), icon: 'person' },
    { id: 'others', col: 0, row: 1, title: others === null ? 'Others' : (others.length ? fmtCount(others.length) + (others.length === 1 ? ' other' : ' others') : 'No pages from others yet'),
      sub: others === null ? 'not read yet' : (others.length ? others.slice(0, 4).join(', ') : (role === 'admin' ? 'Invite them' : '')), icon: 'person' },
    // The wiki node: its NAME, then "shared wiki · ‹pages›". A long name wraps
    // inside the node (shared/viz.js flowDiagram), never past its border, and
    // keeps the name's own two lines for itself (owner bug, v4.11.0).
    { id: 'wiki', col: 1, row: 0.5, title: name,
      sub: 'shared wiki · ' + (o.empty === true ? 'empty so far' : (num(o.pages) !== null ? fmtPages(o.pages) : 'not on this computer yet')), brain: 'team' },
    { id: 'copy', col: 2, row: 0.5, title: 'Your copy', sub: 'read-only · on this computer', icon: 'pull' },
  ];
  const edges = [];
  if (role !== 'read-only') {
    // "N to send" is said twice on the page: the header and the Send row
    // (gate-3 #6). The edge says "to send" with no number (quiet: true).
    edges.push({ from: 'you', to: 'wiki', verb: 'sends to', what: 'to send', quiet: true, waiting: send.kind === 'unknown' ? null : (send.count || 0) });
  }
  edges.push({ from: 'others', to: 'wiki', verb: 'sends to' });
  // One verb for the pull everywhere: the button, the row and this edge (t6).
  edges.push({ from: 'wiki', to: 'copy', verb: 'flows into', label: 'get updates' });
  return { nodes, edges, label: 'How ' + name + ' moves' };
}

/**
 * v4.19.0: a Shared Brain's PROJECTS. `readers` = your projects that read this
 * brain's copy; `found` = POST /api/team/find's projects ([{ key, name, owner,
 * joined }]). One row says which of your projects use it, and one per Team
 * project not joined here offers Join. [] → nothing is drawn: without a Team
 * project and without a reader the page looks as it did. PURE.
 */
export function projectRows(connId, o = {}) {
  const found = (Array.isArray(o.found) ? o.found : []).filter((p) => p && str(p.key) && str(p.name));
  const used = [...new Set((Array.isArray(o.readers) ? o.readers : []).filter(str).concat(found.filter((p) => p.joined === true).map((p) => p.name)))];
  const rows = used.length ? [{ key: 'used', title: TEAM_PROJECTS.usedBy(used) }] : [];
  for (const p of found) {
    if (p.joined === true) continue;
    const [title, label] = TEAM_PROJECTS.found(p.owner, p.name);
    rows.push({ key: p.key, title, join: { label, target: { section: 'team', flow: 'team-join', step: 1, args: { key: p.key, connection: connId } } } });
  }
  // A search that failed is not "no Team projects": one line says so (second review 11).
  if (o.findFailed === true) rows.push({ key: 'find-failed', title: TEAM_PROJECTS.searchFailed });
  return rows;
}

/** The Send row's words (t3): "23 pages from Early Computing are ready to send". */
export function sendRowWords(conn, o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const nameOf = typeof o.nameOf === 'function' ? o.nameOf : (d) => d;
  const send = sendState(conn, now);
  const from = SBM.listWords(SBM.localsOf(conn).map(nameOf));
  if (send.kind === 'needs-you') {
    // R2 (v4.11.2 fix round): "your first send" only when the members reading
    // has NO entry for you (any computer). With no reading and no send from
    // here, never a claim it cannot back: "new or changed pages".
    // B-2 (v4.11.2 re-audit low, fixed v4.12.0): the COUNT is pages changed
    // since THIS computer's watermark (`last_push_at`), so the "since ‹date›"
    // is that same watermark — never your entry in the members reading (a send
    // from another computer), which named a date the count was not taken
    // from. No send from here → no date ("new or changed pages").
    const people = o.people && typeof o.people === 'object' && Array.isArray(o.people.members) ? o.people : null;
    const self = people ? (people.self || (conn && conn.fellow_id) || null) : null;
    const mine = people && self ? people.members.find((m) => m && m.fellow_id === self) : null;
    const local = ms(conn && conn.last_push_at);
    const lastAt = local !== null ? conn.last_push_at : null;
    const since = lastAt ? 'new or changed since ' + fmtAge(lastAt, now)
      : (mine || SBM.hasPushed(conn) || !people) ? 'new or changed pages' : 'your first send';
    return {
      title: fmtPages(send.count) + (from ? ' from ' + from : '') + (send.count === 1 ? ' is ready to send' : ' are ready to send'),
      line: since + ' · ' + SEND_REASON,
    };
  }
  if (send.kind === 'unknown') return { title: 'Send your pages', line: 'The pages waiting could not be counted · ' + SEND_REASON };
  return { title: 'Send your pages', line: (from ? 'from ' + from + ' · ' : '') + SEND_REASON };
}

// ═══════════════════════════════════════════════════════════════════════════
// JOIN, STEP 1 IN THE DRAWER (V-2 a, owner 2026-12-03; picture t5)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Decode an invite code ON PASTE, in the page, with no request of any kind:
 * an invite is pure metadata (where the group lives and its terms), not a
 * password, so reading it needs nothing but the code. The rules are the
 * server's decodeInviteToken (src/routes/sharedbrain.js) — the same prefix,
 * cap, alphabet, version, repo, single-line name, folder name, branch,
 * storage type and data terms — so the drawer never says ✓ for a code the
 * server would refuse (test-team-brain runs both over the same codes). The
 * wizard asks the server again when it opens; a refusal sends it back to
 * its first step with the server's sentence.
 *   → { ok: true, metadata } | { ok: false, error }
 */
export const INVITE_RULES = Object.freeze({ prefix: 'sbi_', maxChars: 8192, version: 1, nameMax: 200, terms: ['contributor_retains', 'organisational'] });
const INVITE_REPO_RE = /^([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100})$/;
const INVITE_SLUG_RE = /^[a-z0-9][a-z0-9_-]{0,127}$/i;
function b64urlText(body) {
  const pad = body.length % 4 === 0 ? '' : '='.repeat(4 - (body.length % 4));
  const bin = atob(body.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8').decode(bytes);
}
export function decodeInvite(raw) {
  const fail = (error) => ({ ok: false, error });
  const token = typeof raw === 'string' ? raw.trim() : '';
  if (!token) return fail('');
  if (!token.startsWith(INVITE_RULES.prefix)) return fail('An invite code starts with “sbi_”. Paste the whole code you were sent.');
  if (token.length > INVITE_RULES.maxChars) return fail('That code is too long to be an invite code.');
  const body = token.slice(INVITE_RULES.prefix.length);
  if (!/^[A-Za-z0-9_-]+$/.test(body)) return fail('That code has characters an invite code never has. Paste it again, all of it.');
  let p;
  try { p = JSON.parse(b64urlText(body)); } catch { return fail('That code could not be read. Paste it again, all of it.'); }
  if (!p || typeof p !== 'object' || Array.isArray(p)) return fail('That code could not be read. Paste it again, all of it.');
  if (typeof p.v !== 'number' || p.v < 1) return fail('That code could not be read. Ask for a new invite.');
  if (p.v > INVITE_RULES.version) return fail('That invite is from a newer version of The Curator. Update The Curator, then paste it again.');
  const m = typeof p.repo === 'string' ? INVITE_REPO_RE.exec(p.repo) : null;
  if (!m || m[2] === '.' || m[2] === '..') return fail('That invite names no repository. Ask for a new invite.');
  if (typeof p.name !== 'string' || !p.name.trim()) return fail('That invite has no Shared Brain name. Ask for a new invite.');
  if (p.name.length > INVITE_RULES.nameMax || /[\r\n\u2028\u2029]/.test(p.name)) return fail('That invite’s name is not one short line. Ask for a new invite.');
  if (typeof p.shared_domain !== 'string' || !INVITE_SLUG_RE.test(p.shared_domain)) return fail('That invite’s folder name is not valid. Ask for a new invite.');
  // v4.11.2 (audit A10): a non-string branch is a refusal, never a throw.
  if (p.branch && !(typeof p.branch === 'string' && /^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/.test(p.branch) && !p.branch.includes('..'))) return fail('That invite’s branch is not valid. Ask for a new invite.');
  if (p.storage_type && p.storage_type !== 'github') return fail('That invite is not for a GitHub Shared Brain, so it cannot be joined with an invite code. Ask your admin for a GitHub one.');
  const terms = p.data_handling_terms === undefined ? 'contributor_retains' : p.data_handling_terms;
  if (INVITE_RULES.terms.indexOf(terms) === -1) return fail('That invite’s terms are not ones this Curator knows. Update The Curator, or ask for a new invite.');
  return { ok: true, metadata: { ...p, data_handling_terms: terms } };
}

/**
 * The GitHub token's state on a Shared Brain's page (V-3 a, owner
 * 2026-12-03): checked when the page opens, in the SAME read as the people
 * list (GET /:id/members' `token`), kept with it for 10 minutes.
 *   works         ✓ "Token works" · checked ‹age›
 *   inconclusive  ○ "Can't tell yet" — the read found no record, so it cannot
 *                 tell a working token from one that lost access (never ✓)
 *   rejected      ✕ "Token rejected"
 *   unreachable   ○ "Can't check now" (offline, rate limit, server error)
 *   (no reading)  working "Checking…" while the read runs; '' when it does
 *                 not apply (a local-folder Shared Brain has no token)
 */
/**
 * v4.11.2 (audit A3): which of two token verdicts to keep. A verdict read
 * EARLIER than the one on screen (a cached reply dated before a failure the
 * page already saw) never replaces it; an undated one is taken as new. Pure.
 */
export function newerToken(cur, next) {
  const c = cur && typeof cur === 'object' && typeof cur.verdict === 'string' ? cur : null;
  const n = next && typeof next === 'object' && typeof next.verdict === 'string' ? next : null;
  if (!n) return c;
  if (!c) return n;
  const tc = ms(c.checked_at);
  const tn = ms(n.checked_at);
  return tc !== null && tn !== null && tn < tc ? c : n;
}

/** v4.11.2 fix round (audit M2): a READ-ONLY member's connection never
 *  sends, so a token GitHub lets read but not send does everything this
 *  connection does — it reads "works", and no notice is drawn. Pure. */
export function tokenForConnection(conn, t) {
  if (!t || typeof t !== 'object') return t;
  return conn && conn.read_only === true && t.verdict === 'read-only' ? { ...t, verdict: 'works' } : t;
}

export function tokenMark(t, o = {}) {
  if (o.checking) return { kind: 'working', text: 'Checking…' };
  const v = t && typeof t === 'object' ? t.verdict : null;
  const at = t && typeof t.checked_at === 'string' && ms(t.checked_at) !== null ? t.checked_at : null;
  const now = num(o.now) !== null ? o.now : Date.now();
  if (v === 'works') return { kind: 'ready', text: 'GitHub token works', checkedAt: at, checked: at ? fmtAge(at, now) : null };
  if (v === 'rejected') return { kind: 'error', text: 'GitHub token rejected', checkedAt: at, checked: at ? fmtAge(at, now) : null };
  // v4.11.2 (A6, owner option b): GitHub lets the token read but not send.
  if (v === 'read-only') return { kind: 'error', text: 'Can’t send · read only', checkedAt: at, checked: at ? fmtAge(at, now) : null };
  if (v === 'inconclusive') return { kind: 'unknown', text: 'Can’t tell yet', checkedAt: at, checked: at ? fmtAge(at, now) : null };
  if (v === 'unreachable') return { kind: 'off', text: 'Can’t check now' };
  if (o.reading) return { kind: 'working', text: 'Checking…' };
  return null;
}

/** This connection's facts (Simple: one row; Pro: the facts grid; the drawer: all). */
export function connectionFacts(conn, o = {}) {
  const now = num(o.now) !== null ? o.now : Date.now();
  const repo = SBM.repoOf(conn);
  const role = SBM.roleOf(conn);
  const skips = Array.isArray(conn && conn.permanent_skip) ? conn.permanent_skip.filter((p) => typeof p === 'string') : [];
  // By NAME (gate-3 #10, picture t6): the repository as owner/name with its
  // branch beside it, and your copy as its domain's name — never a slug.
  const branch = conn && conn.storage_type === 'github' ? (str(conn.github_branch) || 'main') : '';
  const copyName = str(o.copyName) || str(conn && conn.label);
  return {
    repo: repo.label + (branch ? ' · ' + branch : ''),
    repoName: repo.label,
    branch,
    repoUrl: repo.url,
    copy: conn && conn.shared_brain_slug ? (copyName || 'your copy') + ' · read-only, on this computer' : '—',
    lastCombine: ms(conn && conn.last_synthesis_at) !== null ? fmtAge(conn.last_synthesis_at, now) : (role === 'admin' ? 'never run' : 'run by the admin'),
    failed: skips.length,
    adminToken: role === 'admin' ? 'kept on this computer' : '',
    role,
    parts: ['your GitHub token', 'what is shared'].concat(role === 'admin' ? ['admin code'] : []),
  };
}
