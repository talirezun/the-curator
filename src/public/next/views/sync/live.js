// views/sync/live.js — BACKUP, LIVE (v4.22.0, the owner's T11: "so we know what is happening, that something is not
// stuck somewhere"). Facts, the server's steps and an outcome in, ONE plain picture out; views/sync/page.js draws it
// with shared/live-steps.js. PURE and DOM-free.
//
//   · A thing moves only while the server says its step runs (GET /api/sync/job). No step known: words, no movement.
//   · A line to another computer never moves: it fetches by itself and we cannot see it. So "up to 41 waiting": a
//     computer that only fetched leaves no trace.
//   · The phone's copy is its own job AFTER the backup: "backed up" is said first, and stays true when the copy fails.
//   · One line says where the backup stands. When it carries the button, the header carries none.

import { fmtCount } from '../../shared/format.js';
import { PHONE_AND_WEB, CLOUD_BACKUP, CLOUD_NEEDS } from '../../shared/words.js';
import { withAge } from '../../shared/format.js';
import { ageOf, incomingFromWords, heldBackWords, splitFirstSentence, supportLine, needItems, needsHoldBackUp, stateOfOthers, TOKEN_DOOR } from './model.js';
import { FIX_IN_SETUP } from '../projects/doors.js';
import { deletionAsk } from '../../shared/sync-deletion-card.js';

const changes = (n) => fmtCount(n) + (n === 1 ? ' change' : ' changes');
const plural = (n, one, many) => fmtCount(n) + ' ' + (n === 1 ? one : many);
const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

/** A step's sentence is slow after this long. */
export const SLOW_MS = 8000;
/** The steps in which something travels between here and GitHub. */
export const TRIPS = Object.freeze(['ask', 'in', 'send']);
// `count` is the server's second `look`: after what came in is joined, the push half looks for changes again.
const ORDER = Object.freeze(['look', 'ask', 'in', 'join', 'count', 'send']);
const TITLES = Object.freeze({ look: 'Look for changes here', ask: 'Ask GitHub', in: 'Bring in changes', join: 'Join them with yours', count: 'Look for changes here again', send: 'Send changes', phone: 'Prepare the phone’s copy', 'phone-send': 'Send the phone’s copy' });

/**
 * The server's steps as the picture counts them: every step of ORDER once, 'waiting' until it began. A step that is
 * done carries `quick`: shown between two readings, it makes its one journey instead of a loop.
 */
export function viewSteps(steps) {
  const list = Array.isArray(steps) ? steps.filter((s) => s && typeof s.id === 'string') : [];
  const by = Object.fromEntries(list.map((s) => [s.id, s]));
  const after = (a, b) => !!(a && b && Date.parse(a.startedAt) > Date.parse(b.startedAt));
  // The second look: it began after the join (or, with nothing to bring in, after GitHub was asked).
  const again = by.look && (after(by.look, by.join) || (by.ask && by.ask.state !== 'doing' && after(by.look, by.ask)));
  return ORDER.map((id) => {
    const s = id === 'count' ? (again ? by.look : null) : by[id];
    if (!s) return { id, state: 'waiting' };
    if (id === 'look' && again) return { id, state: 'done', quick: true };
    return { id, state: s.state, quick: s.state !== 'doing', ...(isNum(s.n) ? { n: s.n } : {}), startedAt: s.startedAt };
  });
}

const WORDS = {
  look: () => 'Looking for changes here…',
  ask: () => 'Asking GitHub what is new…',
  in: (s) => (isNum(s.n) ? 'Bringing in ' + changes(s.n) + '…' : 'Bringing in changes…'),
  join: () => 'Joining them with yours…',
  count: () => 'Looking for changes here…',
  send: (s) => (isNum(s.n) ? 'Sending ' + changes(s.n) + ' to GitHub…' : 'Sending changes to GitHub…'),
};
const SLOW = {
  look: ['Still looking for changes here', 'Started'],
  ask: ['GitHub is slow to answer', 'Asked'],
  in: ['Bringing in the changes takes a while', 'Started'],
  join: ['Still joining the changes with yours', 'Started'],
  count: ['Still looking for changes here', 'Started'],
  send: ['Sending to GitHub takes a while', 'Started'],
};
const SAFE = 'Your changes are safe on this computer; you can leave this page.';
export function agoWords(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return plural(s, 'second', 'seconds') + ' ago';
  return plural(Math.round(s / 60), 'minute', 'minutes') + ' ago';
}
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);

/** The step a frame is at: the one that goes, else the last that ended. */
function nowIn(frame) {
  const f = frame || [];
  return f.find((s) => s.state === 'doing') || [...f].reverse().find((s) => s.state !== 'waiting') || null;
}

/** The line while a run goes. */
export function runLine(frame, { auto = false, now = Date.now() } = {}) {
  const s = nowIn(frame);
  if (!s) return { state: 'doing', words: auto ? 'Automatic backup…' : 'Backing up…' };
  const t = Date.parse(s.startedAt);
  const ms = s.state === 'doing' && !s.quick && Number.isFinite(t) ? now - t : 0;
  // The counted seconds stand beside the sentence, not in it: a screen reader hears the sentence once.
  if (ms >= SLOW_MS) return { state: 'doing', words: SLOW[s.id][0], more: SAFE, quiet: SLOW[s.id][1] + ' ' + agoWords(ms) + '.' };
  const w = WORDS[s.id](s);
  return { state: 'doing', words: auto ? 'Automatic backup: ' + lower(w) : w };
}

/** "just now" · "10:35 today" · "yesterday 13:00" · "5 Dec 13:00": when a copy was made, said exactly. */
export function whenWords(iso, now) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  if (Math.abs(now - t) < 120000) return 'just now';
  const d = new Date(t);
  const clock = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const day = (ms) => new Date(ms).toDateString();
  if (d.toDateString() === day(now)) return clock + ' today';
  if (d.toDateString() === day(now - 86400000)) return 'yesterday ' + clock;
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) }) + ' ' + clock;
}

/** Claude & ChatGPT's box: what stands (`p`, /overview) and the copy being made (`job`). null when it is not on. */
export function phoneBox(p, job, now) {
  const goes = job && job.state === 'doing' ? job : null;
  if (!p && !goes) return null;
  const x = p || { state: 'none' };
  const out = { id: 'phone', phone: true, name: PHONE_AND_WEB, when: x.asOf ? 'as of ' + whenWords(x.asOf, now) : 'no copy from here yet', look: CLOUD_BACKUP.look };
  const st = goes && (goes.steps || []).filter((s) => s && s.state === 'doing').pop();
  if (st && st.id === 'phone' && isNum(st.of) && st.of > 0) {
    const n = Math.min(isNum(st.n) ? st.n : 0, st.of);
    return { ...out, on: true, strong: true, tone: 'wait', state: Math.min(n + 1, st.of) + ' of ' + plural(st.of, 'domain', 'domains'), share: { n, of: st.of, doing: true } };
  }
  if (goes) return { ...out, on: true, strong: true, tone: 'wait', state: 'being refreshed' };
  if ((job && job.state === 'failed') || (!job && x.line)) return { ...out, strong: true, tone: 'bad', mark: 'failed', state: 'not refreshed' };
  if (job && job.state === 'done' && job.result && job.result.asOf) return { ...out, when: 'as of ' + whenWords(job.result.asOf, now), tone: 'lit', mark: 'done', state: 'same as GitHub' };
  if (x.state === 'same') return { ...out, tone: 'lit', mark: 'done', state: 'same as GitHub' };
  if (x.state === 'older') return { ...out, strong: true, tone: 'wait', mark: 'still', state: 'older than GitHub' };
  if (x.state === 'none' || !x.asOf) return { ...out, strong: true, tone: 'wait', mark: 'off', state: 'not made here yet' };
  // Another computer may have refreshed it since: only what is known here is said.
  return { ...out, tone: 'dim', state: 'last sent from here' };
}

/** What the phone's copy is doing now, in words; '' when nothing goes. */
function phoneNow(p, job) {
  if (!job || job.state !== 'doing') return '';
  const st = (job.steps || []).filter((s) => s && s.state === 'doing').pop();
  if (st && st.id === 'phone-send') return 'Now sending your phone’s copy to GitHub.';
  const share = st && isNum(st.of) && st.of > 0 ? ': domain ' + Math.min((isNum(st.n) ? st.n : 0) + 1, st.of) + ' of ' + st.of : '';
  return 'Now preparing the copy your phone reads' + share + '.' + (!p || p.state === 'none' ? ' The first time takes a few minutes. You can leave this page.' : '');
}

/** The phone's own line, when its copy failed: the red mark stands here, never at "backed up". */
function phoneFailed(p, job, now) {
  const why = job ? (job.state === 'failed' ? job.line || 'The copy could not be made.' : '') : p && p.line;
  if (!why) return null;
  return { state: 'failed', words: p && p.asOf ? 'Your phone still reads the copy as of ' + whenWords(p.asOf, now) : 'Your phone has no copy yet', more: why };
}

const TOKEN_CODES = Object.freeze(['sync-token-rejected', 'sync-token-no-access']);
const runFix = (it) => it.fix && it.fix.act === 'back-up-now';
const fold = (list) => list.map((it) => it.reason + (it.id === 'merge-stopped' ? ': ' + it.detail : '')).map((t) => t.replace(/\.?$/, '.')).join(' ');
const join = (...p) => p.filter(Boolean).join(' ');

/** The line at rest: the first need, else where the knowledge stands. → { line, used (needs it speaks for) } */
function restLine(f, needs, auto, put = [], now = Date.now()) {
  const held = f.heldBack ? heldBackWords(f.heldBack).replace(/\.?$/, '.') : '';
  const from = incomingFromWords(f);
  const starts = f.starts || [];
  const half = starts.length ? 'The start of ' + starts.map((x) => x.name).join(' and ') + ' stopped halfway, so it waits here. Finish it or undo it.' : '';
  const wait = f.incoming > 0 ? changes(f.incoming) + (from ? ' from ' + from : '') + (f.incoming === 1 ? ' waits' : ' wait') + ' on GitHub.' : '';
  if (needs.length) {
    const it = needs[0];
    // One button on the screen for one action: the other needs Back up now fixes are said in the same line.
    const same = runFix(it) ? needs.slice(1).filter(runFix) : [];
    const failed = it.id === 'last-run-failed';
    const more = join(it.detail.replace(/^./, (c) => c.toUpperCase()).replace(/\.?$/, '.'), fold(same));
    // Back up now has one place, at the top right, before the press and while it runs; any other fix stands under the line.
    return { line: { state: failed ? 'failed' : 'ask', words: it.reason, more, ...(runFix(it) ? { atTop: true } : { fix: it }) }, used: [it, ...same] };
  }
  // A trouble that was only put off is still there: never "backed up" over it, only when the last one was.
  const trouble = put.some((n) => n.id !== 'secret-in-repo' && n.id !== 'stale-changes');
  const lastFailed = put.some((n) => n.id === 'last-run-failed');
  const say = (state, words, more) => (state === 'done' && trouble
    ? { line: { state: 'still', words: lastFailed ? 'Last try failed' : withAge('Last backup', ageOf(f.lastBackupAt, now)), more: more || '' }, used: [] }
    : { line: { state, words, more: more || '' }, used: [] });
  if (f.pending === null) return say('unknown', 'The changes here could not be counted', wait);
  if (f.pending > 0) return say('still', changes(f.pending) + (f.pending === 1 ? ' here is' : ' here are') + ' not backed up', join(wait || (auto && auto.enabled && !auto.paused ? 'Automatic backup sends them within 15 min.' : ''), held, half));
  if (!f.lastBackupAt) return say('off', 'Not backed up yet', 'Back up now sends this computer’s knowledge to GitHub.');
  if (f.needsUnknown) return say('unknown', 'Can’t check the backup now');
  if (f.heldBack) return say('still', plural(f.heldBack, 'file is', 'files are') + ' not backed up', join(f.heldBack === 1 ? 'It looks like a key or password, so it is never sent.' : 'They look like keys or passwords, so they are never sent.', wait));
  if (half) { const s = say('still', 'Not everything is backed up', join(half, wait)); s.line.start = starts[0]; return s; }
  if (f.wikiBackedUp === false) return say('still', 'Not everything is backed up', wait);
  if (f.phone && Number.isSafeInteger(f.phone.waiting) && f.phone.waiting > 0) return say('still', CLOUD_NEEDS.waits(f.phone.waiting), join(CLOUD_NEEDS.waitsLine, wait));
  // Only a MEASURED zero of originals may say everything (C-11); otherwise their row says what is only here.
  const none = f.phone && f.phone.state === 'none' ? 'The copy your phone reads was not made on this computer yet. Back up now makes it.' : '';
  return say('done', f.originals && f.originals.count === 0 ? 'Everything is backed up' : 'Your knowledge is backed up', wait || none);
}

/** What Back up now brought home from Claude & ChatGPT, and whether more wait (kind: 'sync' only). */
function cloudWords(o, hasBox = true) {
  // Only Back up now fetches from the server; Get only never asks, and a non-object answer must not break the line.
  const c = o && o.kind === 'sync' && o.result && o.result.pullResult && typeof o.result.pullResult.cloud === 'object' ? o.result.pullResult.cloud : null;
  if (!c) return { say: '', ask: false, came: 0 };
  const took = isNum(c.took) && c.took > 0 ? c.took : 0;
  const unmade = isNum(c.unmade) && c.unmade > 0 ? c.unmade : 0;
  const came = took - unmade;
  // Count `took` minus `unmade`, never `made`: a save that made room for the merge is made a second time.
  const lead = came > 0 ? CLOUD_BACKUP.came(plural(came, 'save', 'saves')) : unmade > 0 ? CLOUD_NEEDS.waits(unmade) + '.' : '';
  // Only the settings file may say "remove": every other file holds texts that may stand nowhere else.
  // `held` wins over `more` (another computer fetched them); any other `stopped` is never shown verbatim.
  let wait = ''; let ask = unmade > 0;
  if (c.stopped === 'unsent-damaged') { wait = hasBox ? CLOUD_BACKUP.damaged : CLOUD_BACKUP.damagedNoBox; ask = true; }
  else if (c.stopped && typeof c.where === 'string' && c.where) { wait = CLOUD_BACKUP.unreadable(c.where, c.stopped === 'settings-unreadable'); ask = true; }
  else if (c.held) { wait = CLOUD_BACKUP.held; ask = true; }
  else if (c.more || (unmade && came > 0)) { wait = CLOUD_BACKUP.more; ask = true; }
  else if (c.stopped && !unmade) { wait = CLOUD_BACKUP.unknown; }
  return { say: join(lead, wait), ask, came };
}

/** What a finished run did, in words. `extras`: what else must be said (folders removed, kept copies, a gap). */
export function doneLine(o, { now = Date.now(), extras = '', gap = '', hasBox = true } = {}) {
  if (!o.result && o.message) { const t = splitFirstSentence(o.message); return { state: 'done', words: t.title, more: t.line }; }
  const r = o.result || {};
  const pull = o.kind === 'pull' ? r : r.pullResult || {};
  const push = o.kind === 'push' ? r : r.pushResult || {};
  const nIn = isNum(pull.filesChanged) ? pull.filesChanged : 0;
  const nOut = push.pushed && isNum(push.filesChanged) ? push.filesChanged : 0;
  const age = ageOf(o.at, now) || 'just now';
  if (o.kind === 'pull') {
    return { state: gap ? 'ask' : 'done', words: nIn ? 'Brought in ' + changes(nIn) : 'Nothing new on GitHub', more: join(age.replace(/^./, (c) => c.toUpperCase()) + '.', gap, extras) };
  }
  const cw = cloudWords(o, hasBox);
  const did = [nOut ? 'sent ' + fmtCount(nOut) : '', nIn ? 'brought in ' + fmtCount(nIn) : ''].filter(Boolean).join(', ');
  const tail = did ? did.charAt(0).toUpperCase() + did.slice(1) + ', ' + age + '.' : cw.came > 0 || cw.ask ? '' : 'Nothing new to send.';
  return { state: gap || cw.ask ? 'ask' : 'done', words: gap ? 'Backed up, with a gap' : cw.ask ? CLOUD_BACKUP.waiting : 'Your knowledge is backed up',
    more: join(cw.say, tail, gap, extras) };
}

/** What a failed run left: what did arrive, and what is still only here. */
export function failedLine(o, f, needs, { catalogue = () => true } = {}) {
  const { title, line } = splitFirstSentence(o.error || 'The backup did not finish.');
  const steps = Object.fromEntries(viewSteps(o.steps).map((s) => [s.id, s]));
  // In only counts when it was joined: a run stopped before that put everything back.
  const came = steps.in && isNum(steps.in.n) && steps.join && steps.join.state === 'done' ? changes(steps.in.n) + ' came in.' : '';
  const left = f.pending > 0 && o.kind !== 'pull' && !/still (?:only )?on this computer/i.test(o.error || '')
    ? 'Your ' + changes(f.pending) + (f.pending === 1 ? ' is' : ' are') + ' still only on this computer.' : '';
  const stale = needs.find((n) => n.id === 'stale-changes');
  const token = TOKEN_CODES.includes(o.code);
  // Its sentence says "Press Back up now": the same press would be refused again after Push only.
  const behind = o.code === 'sync-remote-ahead';
  return { state: 'failed', words: title.replace(/\.$/, ''), more: join(line, came, left, stale ? stale.reason.replace(/^.*· t/, 'T').replace(/\.?$/, '.') : '', fold(needs.filter((n) => n.id === 'merge-stopped'))),
    support: supportLine(o.detail, catalogue(o.code) ? o.code : ''),
    button: token ? { act: 'setup', label: FIX_IN_SETUP, door: TOKEN_DOOR } : behind ? { act: 'back-up-now', label: 'Back up now' } : { act: 'try-again', label: 'Try again' } };
}

/**
 * THE PICTURE. m = { f (backupFacts), now, auto (autoBackupModel),
 *   frame: the paced steps while a run goes, else null · acting: kind | null · runAuto,
 *   outcome: { kind, ok, result, error, … } | null, extras, gap, ask: the deletion guard's details | null,
 *   settling: the counts are older than the outcome,
 *   note: { words, more, state } | null (Cancel; what arrived by itself), once: { how, icon, n } | null, phoneJob }
 * → { me, main, github, outs, lines, steps, band, header }
 */
export function livePicture(m) {
  const { now } = m;
  let { f } = m;
  let needs = needItems(f);
  // The run has its answer and the counts are not read again yet: they say what they were before it.
  if (m.settling && m.outcome && m.outcome.ok) {
    f = { ...f, incoming: 0, ...(m.outcome.kind === 'pull' ? {} : { pending: 0 }) };
    needs = needs.filter((n) => !runFix(n));
  }
  // v4.26.0: what was put off with Not now leaves the line and the list; the marks on the way go on saying what is so.
  const every = needs;
  const off = typeof m.off === 'function' ? m.off : () => null;
  const put = needs.map((n) => ({ ...n, until: off(n.putItem) })).filter((n) => n.until);
  needs = needs.filter((n) => !put.some((x) => x.id === n.id));
  const going = !!(m.frame || m.acting);
  const o = !going && m.outcome ? m.outcome : null;
  const failed = o && o.ok === false && !m.ask ? o : null;
  const frame = m.frame || (o && o.steps ? viewSteps(o.steps) : null);
  const last = going ? nowIn(m.frame) : null;
  const step = last && last.state === 'doing' ? last : null;
  const phoneRuns = !!(m.phoneJob && m.phoneJob.state === 'doing');
  const phoneSends = phoneRuns && (m.phoneJob.steps || []).some((s) => s && s.id === 'phone-send' && s.state === 'doing');
  const phone = phoneBox(f.phone, going ? null : m.phoneJob, now);
  const hasBox = !!phone;

  // ── the line(s) ──
  const cw = o && o.ok ? cloudWords(o, hasBox) : { say: '', ask: false };
  let line; let used = []; let bandNeeds;
  if (going) { line = runLine(m.frame, { auto: m.runAuto, now }); bandNeeds = needs.filter((n) => !runFix(n)); }
  else if (m.ask) { line = { ...deletionAsk(m.ask), state: 'ask', ask: true }; bandNeeds = needs.filter((n) => !runFix(n)); }
  else if (failed) { line = failedLine(failed, f, needs, m); bandNeeds = needs.filter((n) => !runFix(n) && !(line.button.door && n.id === 'token-refused')); }
  else if (m.note) { line = { ...m.note }; bandNeeds = needs; }
  // "Backed up" stands until something here changes; what the run had to say beside it stays.
  else if (o && o.ok && (o.kind === 'pull' || !(f.pending > 0))) { line = doneLine(o, { ...m, hasBox }); bandNeeds = needs; }
  else {
    ({ line, used } = restLine(f, needs, m.auto, put, now));
    if (used.length) line.put = used.map((n) => n.putItem);
    bandNeeds = needs.filter((n) => !used.includes(n));
    // Keep what came home beside restLine when something changed here meanwhile.
    if (o && o.ok) line.more = join(cw.say, line.more, m.gap, m.extras);
  }
  const lines = [line];
  if (!going && !m.ask && !failed) {
    const p = phoneNow(f.phone, m.phoneJob);
    // Keep what came home while the phone's copy is being prepared (it replaces the done line for minutes).
    if (p) line.more = line.state === 'done' ? join(cw.say, p, m.gap, m.extras) : join(line.more, p);
    const bad = phoneFailed(f.phone, m.phoneJob, now);
    if (bad) { if (!line.fix && !line.atTop && !needsHoldBackUp(bandNeeds)) bad.button = { act: 'back-up-now', label: 'Back up now' }; lines.push(bad); }
  }

  // ── this computer ──
  const stale = every.some((n) => n.id === 'stale-changes');
  const age = ageOf(f.lastBackupAt, now);
  // The stamp also moves when a run brought changes in and then failed to send: it is no "last backup" then.
  const tryFailed = !!failed || every.some((n) => n.id === 'last-run-failed');
  const lastWords = tryFailed ? 'Last try failed' : age ? 'Last backup' + (age === 'time not known' ? ' · ' : ' ') + age : 'Not backed up yet';
  const me = { name: f.thisName || 'This computer' };
  if (!going && o && o.ok && o.kind !== 'pull' && !every.length && !(f.pending > 0)) Object.assign(me, { mark: 'done', sub: 'Backed up ' + (ageOf(o.at, now) || 'just now') });
  else if (failed && f.pending > 0) Object.assign(me, { mark: 'still', sub: changes(f.pending) + ' not backed up' });
  else if (f.pending === null) Object.assign(me, { mark: 'unknown', sub: 'Changes not counted' });
  else if (!f.lastBackupAt) Object.assign(me, { mark: 'off', sub: lastWords });
  else if (f.pending > 0) Object.assign(me, { mark: stale ? 'ask' : 'still', sub: lastWords });
  else if (every.length || f.heldBack || tryFailed) Object.assign(me, { mark: 'still', sub: lastWords });
  else if (f.needsUnknown) Object.assign(me, { mark: 'unknown', sub: lastWords });
  else Object.assign(me, { mark: 'done', sub: 'Backed up' + (age === 'time not known' ? ' · ' : ' ') + age });
  const stop = failed || m.ask ? (frame || []).find((s) => s.state === 'failed') : null;
  const atHome = failed && stop && !TRIPS.includes(stop.id);
  if (step && !TRIPS.includes(step.id)) me.state = 'busy';
  if (atHome) me.state = 'bad';

  // ── this computer ⇄ GitHub ──
  const main = { state: '', up: '', down: '' };
  if (step && TRIPS.includes(step.id)) {
    const back = step.id === 'in';
    main.run = { icon: step.id === 'ask' ? 'ask' : 'page', label: isNum(step.n) ? fmtCount(step.n) : '', how: step.quick ? (back ? 'back' : 'there') : back ? 'coming' : 'going' };
  } else if (!going) {
    const up = f.pending; const down = f.incoming;
    main.state = m.ask ? 'need' : failed ? (atHome ? 'wait' : 'bad') : up === null ? 'dim' : stale ? 'need' : up > 0 || down > 0 || !f.lastBackupAt ? 'wait' : 'lit';
    if (m.ask) main.mark = 'ask';
    else if (failed && !atHome) main.mark = 'failed';
    else {
      main.up = up === null ? 'not counted' : up > 0 ? fmtCount(up) + ' to send' : '';
      main.upOpens = up > 0;
      main.down = down === null ? 'GitHub not checked' : down > 0 ? fmtCount(down) + ' to bring in' : '';
      main.downOpens = down > 0;
    }
    if (phoneSends) { main.run = { icon: 'phone', how: 'going' }; main.up = ''; main.down = ''; }
    else if (m.once) { main.run = m.once; main.up = ''; main.down = ''; }
  }

  const github = { sub: f.remoteDomains !== null ? plural(f.remoteDomains, 'domain', 'domains') : '',
    state: step && (step.id === 'ask' || step.id === 'send') ? 'on' : '' };

  const outs = stateOfOthers(f, now).concat(phone ? [phone] : []);

  const said = (frame || []).filter((s) => s.state !== 'waiting').map((s) => ({ words: TITLES[s.id] + (isNum(s.n) ? ' (' + fmtCount(s.n) + ')' : ''), state: s.state }));
  const pSteps = !going && m.phoneJob && Array.isArray(m.phoneJob.steps) ? m.phoneJob.steps.filter((s) => s && TITLES[s.id]).map((s) => ({ words: TITLES[s.id], state: s.state })) : [];

  // One place for the press: the line, the band, or the header.
  const held = lines.some((l) => l.ask || (l.button && l.button.act !== 'setup')) || needsHoldBackUp(bandNeeds);
  // (With Back up now at the top as the first need's answer, the other needs' fixes step down to it.)
  const asks = lines.some((l) => l.ask || l.button || l.fix) || (!line.atTop && bandNeeds.length > 0);
  return { me, main, github, outs, lines, steps: said.concat(pSteps), band: bandNeeds, put,
    header: held && !going ? 'none' : !going && !asks && (line.atTop || f.primary === 'back-up-now') ? 'primary' : 'secondary' };
}
