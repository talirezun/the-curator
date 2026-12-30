#!/usr/bin/env node
/**
 * scripts/test-home-backup-card.js — OFFLINE (v4.26.0): Pro's Home "Your backup" card
 * (views/home/backup-state.js, views/home/pictures/who.js, views/home/pictures/live.js,
 * views/home/pictures/pictures.css, views/home/model.js, views/home.js):
 *
 *   §1 Every state (a–m, handoffs stopped, failed manual run) rendered through HP.whoHtml
 *   §2 Precedence borders (every adjacent pair that can happen together)
 *   §3 Needs you (model.js) and the card (backup-state.js) agree for every server need & auto-paused
 *   §4 Exhaustive sweep: NEVER "All backed up" when anything waits, is held back, cannot be checked,
 *      a try failed, a need exists, automatic is paused, or handoffs stopped
 *   §5 Card markup, accessibility, screen-reader order, tooltip, doors, no card when disconnected,
 *      no phone saves on the card, long step sentences and big numbers (1,234)
 *   §6 CSS: colours only from STATE_COLOURS (no colour literal), fixed 164×199 size, narrow width stretch,
 *      hwb- prefix (no bk-*), .hw-team rules preserved, onHomeSyncStatus marks backup missing on failed poll
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHtml, textOf } from './test-helpers/pro-guard.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BS = await import('../src/public/next/views/home/backup-state.js');
const HM = await import('../src/public/next/views/home/model.js');
const WM = await import('../src/public/next/views/home/pictures/who-model.js');
const HP = await import('../src/public/next/views/home/pictures/who.js');
const PIC = await import('../src/public/next/views/home/pictures/pictures.js');
const LV = await import('../src/public/next/views/home/pictures/live.js');
const SL = await import('../src/public/next/views/sync/live.js');
const ST = await import('../src/public/next/shared/status.js');
const { arrivals } = await import('../src/public/next/shared/arrivals.js');

let pass = 0;
let fail = 0;
function ok(c, label, detail) {
  if (c) { pass++; console.log('  ✓ ' + label); }
  else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 600) : '')); }
}
const section = (t) => console.log('\n' + t);
const text = (h) => textOf(parseHtml(String(h))).replace(/\s+/g, ' ').trim();

const NOW = Date.parse('2026-12-29T12:00:00.000Z');
const agoMin = (m) => new Date(NOW - m * 60e3).toISOString();
const agoDays = (d) => new Date(NOW - d * 24 * 60 * 60e3).toISOString();

const REPO = 'https://github.com/example/my-brain.git';
const baseSync = (over = {}) => ({
  configured: true,
  repoUrl: REPO,
  lastSync: agoMin(3),
  changesCount: 0,
  needsCount: 0,
  needs: [],
  needsUnknown: false,
  heldBack: 0,
  startsWaiting: [],
  auto: { enabled: false, paused: null, lastOutcome: null },
  ...over,
});

const basePresence = (laneOver = {}, over = {}) => ({
  ok: true,
  now: agoMin(0),
  thisComputer: { name: 'Studio Mac' },
  here: [{ id: 'claude-code', label: 'Claude Code', kind: 'harness', state: 'in-use-now', inUseNow: true, lastUsedAt: agoMin(1), project: { domain: 'work', project: 'demo' } }],
  hereIdle: [],
  others: [{ key: 'm1', name: 'Travel Mac', backupAt: agoMin(10), saves: [] }],
  people: [],
  lane: { on: false, backupConnected: true, ...laneOver },
  events: [],
  ...over,
});

const connOf = (laneOver = {}) => arrivals({
  lane: { on: false, backupConnected: true, ...laneOver },
  computers: [{ name: 'Travel Mac', backupAt: agoMin(10) }],
  now: NOW,
}).connection;

const renderCard = (sync, opts = {}) => {
  const m = WM.whoModel(basePresence(opts.lane || {}), { now: NOW });
  const backup = BS.backupState({
    sync,
    missing: !!opts.missing,
    connection: m.connection,
    live: opts.live || null,
    outcome: opts.outcome || null,
    putAway: opts.putAway || null,
    now: NOW,
  });
  const html = HP.whoHtml(m, {
    backup,
    live: opts.live || null,
    backUp: opts.backUp !== false,
  });
  const start = html.indexOf('<div class="kl-place hw-backup hwb-card');
  if (start < 0) return '';
  const end = html.indexOf('<i class="hw-port" aria-hidden="true"></i></div>', start);
  return end > start ? html.slice(start, end + '<i class="hw-port" aria-hidden="true"></i></div>'.length) : html.slice(start);
};

// ═══════════════════════════════════════════════════════════════════════════
section('§1 Every state (a–m, handoffs stopped, failed manual run) via backupState + HP.whoHtml');
{
  // a. busy (manual and automatic via liveView)
  const lvManual = LV.liveView({ frame: SL.viewSteps([{ id: 'send', state: 'doing', n: 4, startedAt: agoMin(0) }]), auto: false, now: NOW });
  ok(lvManual.going === true && lvManual.auto === false && lvManual.step === 'Sending 4 changes to GitHub…',
    'a: liveView exposes auto=false and step sentence for manual run', lvManual);
  const stA1 = BS.backupState({ sync: baseSync(), connection: connOf(), live: lvManual, now: NOW });
  const hA1 = renderCard(baseSync(), { live: lvManual });
  ok(stA1.id === 'busy' && stA1.tone === 'working' && stA1.words === 'Backing up…' && stA1.busy === true && stA1.backUp === false && stA1.lines[0].text === 'Sending 4 changes to GitHub…',
    'a: busy manual state', stA1);
  ok(/is-busy/.test(hA1) && /is-working/.test(hA1) && /class="kit-mk kit-mk-working is-running"/.test(hA1) && /Backing up…/.test(text(hA1)) && /Sending 4 changes to GitHub…/.test(text(hA1)) && !/hm-back-up-here/.test(hA1),
    'a: busy manual markup has is-busy, working arc wrapped in shared kit-mk is-running, step text, no button');

  const lvAuto = LV.liveView({ frame: SL.viewSteps([{ id: 'ask', state: 'doing', startedAt: agoMin(0) }]), auto: true, now: NOW });
  ok(lvAuto.going === true && lvAuto.auto === true && lvAuto.step === 'Asking GitHub what is new…',
    'a: liveView exposes auto=true and unprefixed step sentence for automatic run', lvAuto);
  const stA2 = BS.backupState({ sync: baseSync(), connection: connOf(), live: lvAuto, now: NOW });
  ok(stA2.words === 'Automatic backup…' && stA2.lines[0].text === 'Asking GitHub what is new…', 'a: busy auto state strips "Automatic backup: " prefix', stA2);

  const lvStart = LV.liveView({ frame: SL.viewSteps([]), auto: false, now: NOW });
  const stA3 = BS.backupState({ sync: baseSync(), connection: connOf(), live: lvStart, now: NOW });
  ok(stA3.words === 'Backing up…' && stA3.lines.length === 0, 'a: busy with no step yet omits line when it equals the title', stA3);

  // b. cannot be read
  const stB1 = BS.backupState({ sync: baseSync({ lastSync: agoMin(3) }), missing: true, connection: connOf(), now: NOW });
  const stB2 = BS.backupState({ sync: null, missing: true, connection: connOf(), now: NOW });
  const stB3 = BS.backupState({ sync: baseSync({ error: 'disk offline', lastSync: null }), connection: connOf(), now: NOW });
  ok(stB1.tone === 'unknown' && stB1.words === "Can't check now" && stB1.lines.length === 1 && stB1.lines[0].text === 'last 3 min ago' && !stB1.backUp,
    'b: missing with lastSync shows "Can\'t check now" + "last 3 min ago", no button', stB1);
  ok(stB2.tone === 'unknown' && stB2.words === "Can't check now" && stB2.lines.length === 0 && stB3.words === "Can't check now" && stB3.lines.length === 0,
    'b: absent or error with no lastSync omits age line', { stB2, stB3 });
  const hB1 = renderCard(baseSync(), { missing: true });
  ok(/is-unknown/.test(hB1) && /Can't check now/.test(text(hB1)) && /last 3 min ago/.test(text(hB1)) && !/hm-back-up-here/.test(hB1), 'b: rendered markup');

  // c. token-refused (and last-run-failed with token code, plus put-away)
  const stC1 = BS.backupState({ sync: baseSync({ needs: [{ id: 'token-refused' }] }), connection: connOf(), now: NOW });
  const stC2 = BS.backupState({ sync: baseSync({ needs: [{ id: 'last-run-failed', code: 'sync-token-rejected' }] }), connection: connOf(), now: NOW });
  const stC1p = BS.backupState({ sync: baseSync({ needs: [{ id: 'token-refused' }] }), putAway: ['backup:token-refused'], connection: connOf(), now: NOW });
  const stC2p = BS.backupState({ sync: baseSync({ needs: [{ id: 'last-run-failed', code: 'sync-token-rejected' }] }), putAway: ['backup:token-refused'], connection: connOf(), now: NOW });
  ok(stC1.tone === 'error' && stC1.words === 'GitHub refused token' && stC1.lines[0].text === 'nothing can be sent' && stC1.lines[1].text === 'see Needs you' && !stC1.backUp,
    'c: token-refused state', stC1);
  ok(stC2.id === 'token-refused' && stC2.words === 'GitHub refused token' && stC2.lines[1].text === 'see Needs you' && !stC2.backUp,
    'c: last-run-failed with token code maps to token-refused without button', stC2);
  ok(stC1p.lines[1].text === 'see Backup' && stC2p.lines[1].text === 'see Backup',
    'c: token-refused put away (backup:token-refused) says "see Backup" instead of "see Needs you"', { stC1p, stC2p });

  // d. merge-stopped
  const stD = BS.backupState({ sync: baseSync({ needs: [{ id: 'merge-stopped' }] }), connection: connOf(), now: NOW });
  ok(stD.tone === 'needs-you' && stD.words === 'Stopped half-way' && stD.lines[0].text === 'nothing moves until' && stD.lines[1].text === 'it is finished' && stD.backUp === true,
    'd: merge-stopped state + button', stD);

  // e. last-run-failed (non-token)
  const stE = BS.backupState({ sync: baseSync({ lastSync: agoDays(2), needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }] }), connection: connOf(), now: NOW });
  ok(stE.tone === 'error' && stE.words === 'Backup failed' && stE.lines[0].text === 'nothing reached GitHub' && stE.lines[1].text === 'last 2 days ago' && stE.backUp === true,
    'e: last-run-failed state + button + age', stE);

  // f. secret-in-repo & nested-repo (with/without waiting changes, put away vs not)
  const stF1 = BS.backupState({ sync: baseSync({ needs: [{ id: 'secret-in-repo', count: 1 }] }), connection: connOf(), now: NOW });
  const stF1c = BS.backupState({ sync: baseSync({ changesCount: 2, needs: [{ id: 'secret-in-repo', count: 1 }] }), putAway: ['backup:secret-in-repo'], connection: connOf(), now: NOW });
  ok(stF1.tone === 'needs-you' && stF1.words === 'Key in backup' && stF1.lines[0].text === 'it is on GitHub' && stF1.lines[1].text === 'see Needs you' && !stF1.backUp,
    'f: secret-in-repo without waiting changes → no button, "see Needs you"', stF1);
  ok(stF1c.words === 'Key in backup' && stF1c.lines[1].text === 'see Backup' && stF1c.backUp === true,
    'f: secret-in-repo put away + waiting changes → "see Backup" + button', stF1c);
  const stF2 = BS.backupState({ sync: baseSync({ needs: [{ id: 'nested-repo', count: 1 }] }), connection: connOf(), now: NOW });
  const stF2p = BS.backupState({ sync: baseSync({ changesCount: 1, needs: [{ id: 'nested-repo', count: 1 }] }), putAway: new Set(['backup:nested-repo']), connection: connOf(), now: NOW });
  ok(stF2.tone === 'needs-you' && stF2.words === 'Folder left out' && stF2.lines[0].text === 'it has its own git' && stF2.lines[1].text === 'see Needs you' && !stF2.backUp,
    'f: nested-repo without waiting changes', stF2);
  ok(stF2p.lines[1].text === 'see Backup' && stF2p.backUp === true, 'f: nested-repo put away + waiting changes → "see Backup" + button', stF2p);

  // g. never backed up
  const stG1 = BS.backupState({ sync: baseSync({ lastSync: null, needs: [{ id: 'never-backed-up' }] }), connection: connOf(), now: NOW });
  const stG2 = BS.backupState({ sync: baseSync({ lastSync: null, needs: [] }), connection: connOf(), now: NOW });
  ok(stG1.tone === 'off' && stG1.words === 'Not backed up yet' && stG1.lines[0].text === 'connected,' && stG1.lines[1].text === 'nothing sent yet' && stG1.backUp === true,
    'g: never-backed-up need', stG1);
  ok(stG2.id === 'never-backed-up' && stG2.tone === 'off' && stG2.backUp === true, 'g: no lastSync without need still gives never-backed-up', stG2);

  // h. needsUnknown or changesCount not a number
  const stH1 = BS.backupState({ sync: baseSync({ needsUnknown: true, changesCount: 0 }), missing: true, connection: connOf(), now: NOW });
  const stH2 = BS.backupState({ sync: baseSync({ needsUnknown: true, changesCount: 5 }), missing: true, connection: connOf(), now: NOW });
  const stH3 = BS.backupState({ sync: baseSync({ changesCount: null }), connection: connOf(), now: NOW });
  ok(stH1.tone === 'unknown' && stH1.words === "Can't check now" && !stH1.backUp && stH1.lines.length === 1 && stH1.lines[0].text === 'last 3 min ago',
    'h: needsUnknown with 0 changes → no button, no waiting line', stH1);
  ok(stH2.tone === 'unknown' && stH2.words === "Can't check now" && stH2.backUp === true && stH2.lines[1].text === '5 changes waiting',
    'h: needsUnknown with 5 changes → button + "5 changes waiting" line', stH2);
  ok(stH3.tone === 'unknown' && stH3.words === "Can't check now" && !stH3.backUp, 'h: non-numeric changesCount → Can\'t check now, no button', stH3);

  // i. stale-changes
  const stI = BS.backupState({ sync: baseSync({ changesCount: 9, needs: [{ id: 'stale-changes', count: 9, days: 4 }], auto: { enabled: false } }), connection: connOf(), now: NOW });
  const stIOn = BS.backupState({ sync: baseSync({ changesCount: 9, needs: [{ id: 'stale-changes', count: 9, days: 4 }], auto: { enabled: true } }), connection: connOf(), now: NOW });
  const stIPaused = BS.backupState({ sync: baseSync({ changesCount: 9, needs: [{ id: 'stale-changes', count: 9, days: 4 }], auto: { enabled: true, paused: 'deletions' } }), connection: connOf(), now: NOW });
  ok(stI.tone === 'needs-you' && stI.num === 9 && stI.words === '9 changes waiting' && stI.lines[0].text === 'oldest 4 days old' && stI.lines[1].text === 'automatic off' && stI.backUp === true,
    'i: stale-changes with auto off', stI);
  ok(stIOn.lines.length === 1 && stIOn.lines[0].text === 'oldest 4 days old', 'i: stale-changes with auto on omits "automatic off"', stIOn);
  ok(stIPaused.id === 'stale-changes' && stIPaused.tone === 'needs-you' && stIPaused.lines[0].text === 'oldest 4 days old' && stIPaused.lines[1].text === 'automatic paused' && stIPaused.backUp === true,
    'i: stale-changes with auto paused wins and says "automatic paused"', stIPaused);

  // j. automatic paused
  const stJ1 = BS.backupState({ sync: baseSync({ lastSync: agoDays(2), auto: { enabled: true, paused: 'deletions' } }), connection: connOf(), now: NOW });
  const stJ2 = BS.backupState({ sync: baseSync({ lastSync: agoDays(2), auto: { enabled: true, lastOutcome: 'waiting-for-back-up-now' } }), connection: connOf(), now: NOW });
  ok(stJ1.tone === 'off' && stJ1.words === 'Automatic paused' && stJ1.lines[0].text === 'last 2 days ago' && stJ1.lines[1].text === 'Back up now resumes' && stJ1.backUp === true,
    'j: automatic paused via auto.paused is quiet (tone off)', stJ1);
  ok(stJ2.id === 'auto-paused' && stJ2.tone === 'off' && stJ2.backUp === true, 'j: automatic paused via fallback lastOutcome', stJ2);

  // k. changesCount > 0
  const stK1 = BS.backupState({ sync: baseSync({ changesCount: 1, auto: { enabled: false } }), connection: connOf(), now: NOW });
  const stK2 = BS.backupState({ sync: baseSync({ changesCount: 3, heldBack: 2, auto: { enabled: false } }), connection: connOf(), now: NOW });
  ok(stK1.tone === 'waiting' && stK1.num === 1 && stK1.words === '1 change waiting' && stK1.lines[0].text === 'last 3 min ago' && stK1.lines[1].text === 'automatic off' && stK1.backUp === true,
    'k: 1 change waiting + auto off', stK1);
  ok(stK2.tone === 'waiting' && stK2.num === 3 && stK2.lines[1].text === '2 files held back',
    'k: changes waiting + heldBack → line 2 says "2 files held back"', stK2);

  // l. heldBack > 0 or startsWaiting not empty
  const stL1 = BS.backupState({ sync: baseSync({ heldBack: 1, auto: { enabled: false } }), connection: connOf(), now: NOW });
  const stL2 = BS.backupState({ sync: baseSync({ startsWaiting: [{ brain: 'work', project: 'alpha' }], auto: { enabled: true } }), connection: connOf(), now: NOW });
  ok(stL1.tone === 'unknown' && stL1.num === 1 && stL1.words === '1 file held back' && stL1.lines[0].text === 'last 3 min ago' && stL1.lines[1].text === 'automatic off' && !stL1.backUp,
    'l: 1 file held back', stL1);
  ok(stL2.tone === 'unknown' && stL2.num === 1 && stL2.words === '1 start held back' && stL2.lines.length === 1 && !stL2.backUp,
    'l: 1 start held back', stL2);

  // m. all well (auto off, auto on + lane off, auto on + lane ok, auto on + lane starting/waiting/quiet)
  const stMOff = BS.backupState({ sync: baseSync({ auto: { enabled: false } }), connection: connOf(), now: NOW });
  const stMAutoOff = BS.backupState({ sync: baseSync({ auto: { enabled: true } }), connection: connOf(), now: NOW });
  const stMOk = BS.backupState({ sync: baseSync({ auto: { enabled: true } }), connection: connOf({ on: true, sentAt: agoMin(2), checkedAt: agoMin(1), arrivedAt: agoMin(5) }), now: NOW });
  const stMWait = BS.backupState({ sync: baseSync({ auto: { enabled: true } }), connection: connOf({ on: true, sentAt: agoMin(2), checkedAt: agoMin(1), arrivedAt: null }), now: NOW });
  const stMStart = BS.backupState({ sync: baseSync({ auto: { enabled: true } }), connection: connOf({ on: true }), now: NOW });
  const stMQuiet = BS.backupState({ sync: baseSync({ auto: { enabled: true } }), connection: connOf({ on: true, sentAt: agoMin(60), checkedAt: agoMin(30), arrivedAt: agoMin(60) }), now: NOW });
  ok(stMOff.tone === 'ready' && stMOff.words === 'All backed up' && stMOff.lines[1].text === 'automatic off', 'm: all backed up, auto off', stMOff);
  ok(stMAutoOff.tone === 'ready' && stMAutoOff.lines.length === 1, 'm: all backed up, auto on, lane off → 1 line (empty second slot in HTML)', stMAutoOff);
  const hMAutoOff = renderCard(baseSync({ auto: { enabled: true } }));
  ok((hMAutoOff.match(/class="hwb-qline/g) || []).length === 2 && /hwb-qline-empty/.test(hMAutoOff), 'm: HTML keeps two line slots when second line is empty');
  ok(stMOk.lines[1].text === 'in step' && stMOk.lines[1].icon === 'curator', 'm: auto on + lane ok → curator icon + "in step"', stMOk);
  const hMOk = renderCard(baseSync({ auto: { enabled: true } }), { lane: { on: true, sentAt: agoMin(2), checkedAt: agoMin(1), arrivedAt: agoMin(5) } });
  ok(/data-icon="curator"/.test(hMOk) && /in step/.test(text(hMOk)), 'm: rendered HTML has curator icon + "in step"');
  ok(stMWait.lines[1].text === 'in step: waiting' && stMStart.lines[1].text === 'in step: waiting' && stMQuiet.lines[1].text === 'in step: waiting',
    'm: auto on + lane starting/waiting/quiet → "in step: waiting"');

  // Handoffs stopped
  const stoppedConn = connOf({ on: true, trouble: 'paused', sentAt: agoMin(5), arrivedAt: agoMin(5) });
  const stStopM = BS.backupState({ sync: baseSync({ auto: { enabled: true } }), connection: stoppedConn, now: NOW });
  ok(stStopM.tone === 'error' && stStopM.words === 'Handoffs stopped' && stStopM.lines[0].text === 'last 3 min ago' && stStopM.lines[1].text === 'see Needs you',
    'handoffs stopped on m → error "Handoffs stopped" / "last 3 min ago" / "not kept in step"', stStopM);
  const stStopK = BS.backupState({ sync: baseSync({ changesCount: 2 }), connection: stoppedConn, now: NOW });
  ok(stStopK.words === '2 changes waiting' && stStopK.lines[1].text === 'handoffs stopped' && stStopK.lines[1].tone === 'error' && stStopK.lines[1].icon === 'error',
    'handoffs stopped on k → second line is red ✕ + "handoffs stopped"', stStopK);
  const hStopK = renderCard(baseSync({ changesCount: 2 }), { lane: { on: true, trouble: 'paused' } });
  ok(/hwb-qline is-error/.test(hStopK) && /kit-mk-error/.test(hStopK) && /handoffs stopped/.test(text(hStopK)),
    'handoffs stopped renders red ✕ mark + "handoffs stopped"');
  const stStopBusy = BS.backupState({ sync: baseSync(), connection: stoppedConn, live: lvManual, now: NOW });
  ok(stStopBusy.id === 'busy' && stStopBusy.lines[0].text === 'Sending 4 changes to GitHub…', 'handoffs stopped does not override busy');
  // Handoffs stopped replacing line 2 must never leave a half-sentence
  const stStopNever = BS.backupState({ sync: baseSync({ lastSync: null, needs: [{ id: 'never-backed-up' }] }), connection: stoppedConn, now: NOW });
  const stStopMerge = BS.backupState({ sync: baseSync({ needs: [{ id: 'merge-stopped' }] }), connection: stoppedConn, now: NOW });
  ok(stStopNever.lines[0].text === 'nothing sent yet' && stStopNever.lines[1].text === 'handoffs stopped',
    'handoffs stopped on never-backed-up keeps whole line "nothing sent yet" (not "connected,")', stStopNever);
  ok(stStopMerge.lines[0].text === 'nothing moves' && stStopMerge.lines[1].text === 'handoffs stopped',
    'handoffs stopped on merge-stopped keeps whole line "nothing moves" (not "nothing moves until")', stStopMerge);

  // Failed manual run (not reported as a server need, e.g. offline)
  const failOut = { kind: 'sync', ok: false, error: 'Offline', at: agoMin(1), dismissed: false };
  const stFailM = BS.backupState({ sync: baseSync(), connection: connOf(), outcome: failOut, now: NOW });
  const stFailL = BS.backupState({ sync: baseSync({ heldBack: 1 }), connection: connOf(), outcome: failOut, now: NOW });
  const stFailK = BS.backupState({ sync: baseSync({ changesCount: 2 }), connection: connOf(), outcome: failOut, now: NOW });
  ok(stFailM.tone === 'unknown' && stFailM.words === "Can't check now" && stFailM.lines[1].text === 'last try failed' && stFailM.lines[1].tone === 'error',
    'failed manual run on m → "Can\'t check now" + red "last try failed"', stFailM);
  ok(stFailL.tone === 'unknown' && stFailL.words === "Can't check now" && stFailL.lines[1].text === 'last try failed',
    'failed manual run on l → "Can\'t check now" + red "last try failed"', stFailL);
  ok(stFailK.words === '2 changes waiting' && stFailK.lines[1].text === 'last try failed' && stFailK.lines[1].tone === 'error',
    'failed manual run on k → keeps waiting + red "last try failed"', stFailK);

  // Failed manual run + handoffs stopped: show BOTH ('last try failed' red, then 'handoffs stopped' with its mark)
  const stBothM = BS.backupState({ sync: baseSync(), connection: stoppedConn, outcome: failOut, now: NOW });
  const stBothK = BS.backupState({ sync: baseSync({ changesCount: 2 }), connection: stoppedConn, outcome: failOut, now: NOW });
  ok(stBothM.words === "Can't check now" && stBothM.lines.length === 2
    && stBothM.lines[0].text === 'last try failed' && stBothM.lines[0].tone === 'error'
    && stBothM.lines[1].text === 'handoffs stopped' && stBothM.lines[1].tone === 'error' && stBothM.lines[1].icon === 'error',
    'failed manual run + handoffs stopped on m shows both lines', stBothM);
  ok(stBothK.words === '2 changes waiting' && stBothK.lines.length === 2
    && stBothK.lines[0].text === 'last try failed' && stBothK.lines[1].text === 'handoffs stopped' && stBothK.lines[1].icon === 'error',
    'failed manual run + handoffs stopped on k shows both lines', stBothK);

  // Manual run stopped at deletion question: second line 'asks before deleting' (needs-you tone), never "All backed up"
  const delOut = { kind: 'sync', ok: false, code: 'sync-deletions-need-confirm', at: agoMin(1), dismissed: false };
  const delPush = { kind: 'push', ok: false, code: 'sync-deletions-need-confirm', at: agoMin(1), dismissed: false };
  const stDelM = BS.backupState({ sync: baseSync(), connection: connOf(), outcome: delOut, now: NOW });
  const stDelL = BS.backupState({ sync: baseSync({ heldBack: 1 }), connection: connOf(), outcome: delPush, now: NOW });
  const stDelK = BS.backupState({ sync: baseSync({ changesCount: 2 }), connection: connOf(), outcome: delOut, now: NOW });
  const stDelStop = BS.backupState({ sync: baseSync(), connection: stoppedConn, outcome: delOut, now: NOW });
  ok(stDelM.tone === 'unknown' && stDelM.words === "Can't check now" && stDelM.lines[0].text === 'asks before deleting' && stDelM.lines[0].tone === 'needs-you',
    'deletion question on m → "Can\'t check now" + needs-you "asks before deleting"', stDelM);
  ok(stDelL.tone === 'unknown' && stDelL.words === "Can't check now" && stDelL.lines[0].text === 'asks before deleting' && stDelL.lines[0].tone === 'needs-you',
    'deletion question (kind push) on l → "Can\'t check now" + needs-you "asks before deleting"', stDelL);
  ok(stDelK.words === '2 changes waiting' && stDelK.lines[0].text === 'asks before deleting' && stDelK.lines[0].tone === 'needs-you',
    'deletion question on k → keeps waiting + needs-you "asks before deleting"', stDelK);
  ok(stDelStop.words === "Can't check now" && stDelStop.lines[0].text === 'asks before deleting' && stDelStop.lines[0].tone === 'needs-you'
    && stDelStop.lines[1].text === 'handoffs stopped' && stDelStop.lines[1].icon === 'error',
    'deletion question + handoffs stopped shows both lines', stDelStop);
  const hDelM = renderCard(baseSync(), { outcome: delOut });
  ok(/hwb-qline is-needs-you/.test(hDelM) && /asks before deleting/.test(text(hDelM)),
    'deletion question renders .hwb-qline.is-needs-you with "asks before deleting"');

  // Ignored outcomes: older than lastSync, dismissed, kind pull, ok true (including dismissed/older/pull deletion question)
  for (const [label, out] of [
    ['older than lastSync', { ...failOut, at: agoMin(10) }],
    ['dismissed', { ...failOut, dismissed: true }],
    ['pull', { ...failOut, kind: 'pull' }],
    ['ok true', { ...failOut, ok: true }],
    ['dismissed deletion question', { ...delOut, dismissed: true }],
    ['older deletion question', { ...delOut, at: agoMin(10) }],
    ['pull deletion question', { ...delOut, kind: 'pull' }],
  ]) {
    const st = BS.backupState({ sync: baseSync(), connection: connOf(), outcome: out, now: NOW });
    ok(st.id === 'ok' && st.words === 'All backed up', 'ignored manual outcome (' + label + ') stays All backed up', st);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§2 Precedence borders (every adjacent pair that can happen together)');
{
  const lv = { going: true, words: 'Sending 2 changes to GitHub…' };
  const borders = [
    ['a > b (busy over missing)', { sync: null, missing: true, live: lv }, 'busy'],
    ['b > c (missing over token-refused)', { sync: baseSync({ needs: [{ id: 'token-refused' }] }), missing: true }, 'cannot-check'],
    ['c > d (token-refused over merge-stopped)', { sync: baseSync({ needs: [{ id: 'merge-stopped' }, { id: 'token-refused' }] }) }, 'token-refused'],
    ['d > e (merge-stopped over last-run-failed)', { sync: baseSync({ needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }, { id: 'merge-stopped' }] }) }, 'merge-stopped'],
    ['e > f (last-run-failed over secret-in-repo)', { sync: baseSync({ needs: [{ id: 'secret-in-repo' }, { id: 'last-run-failed', code: 'sync-push-refused' }] }) }, 'last-run-failed'],
    ['f1 > f2 (secret-in-repo over nested-repo)', { sync: baseSync({ needs: [{ id: 'nested-repo' }, { id: 'secret-in-repo' }] }) }, 'secret-in-repo'],
    ['f > g (nested-repo over never-backed-up)', { sync: baseSync({ lastSync: null, needs: [{ id: 'never-backed-up' }, { id: 'nested-repo' }] }) }, 'nested-repo'],
    ['g > h (never-backed-up over needsUnknown)', { sync: baseSync({ lastSync: null, needsUnknown: true, needs: [{ id: 'never-backed-up' }] }) }, 'never-backed-up'],
    ['h > i (needsUnknown over stale-changes)', { sync: baseSync({ needsUnknown: true, changesCount: 5, needs: [{ id: 'stale-changes', count: 5, days: 4 }] }) }, 'cannot-check'],
    ['i > j (stale-changes over auto-paused)', { sync: baseSync({ changesCount: 5, auto: { enabled: true, paused: 'deletions' }, needs: [{ id: 'stale-changes', count: 5, days: 4 }] }) }, 'stale-changes'],
    ['j > k (auto-paused over changesCount)', { sync: baseSync({ changesCount: 5, auto: { enabled: true, paused: 'deletions' } }) }, 'auto-paused'],
    ['k > l (changesCount over heldBack)', { sync: baseSync({ changesCount: 2, heldBack: 1 }) }, 'waiting'],
    ['l > m (heldBack over ok)', { sync: baseSync({ heldBack: 1 }) }, 'held-back'],
  ];
  for (const [label, input, wantId] of borders) {
    const st = BS.backupState({ connection: connOf(), now: NOW, ...input });
    ok(st.id === wantId, label + ' → ' + st.id, st);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3 Needs you (model.js) and the card (backup-state.js) agree for every server need');
{
  const cases = [
    { need: { id: 'token-refused' }, cardId: 'token-refused', backsUp: false },
    { need: { id: 'last-run-failed', code: 'sync-token-rejected' }, cardId: 'token-refused', backsUp: false },
    { need: { id: 'merge-stopped' }, cardId: 'merge-stopped', backsUp: true },
    { need: { id: 'last-run-failed', code: 'sync-push-refused' }, cardId: 'last-run-failed', backsUp: true },
    { need: { id: 'secret-in-repo', count: 1 }, cardId: 'secret-in-repo', backsUp: false },
    { need: { id: 'nested-repo', count: 1 }, cardId: 'nested-repo', backsUp: false },
    { need: { id: 'never-backed-up' }, cardId: 'never-backed-up', backsUp: true },
    { need: { id: 'stale-changes', count: 4, days: 5 }, cardId: 'stale-changes', backsUp: true },
  ];
  for (const c of cases) {
    const sy = baseSync({
      lastSync: c.need.id === 'never-backed-up' ? null : agoDays(2),
      changesCount: c.need.id === 'stale-changes' ? 4 : 0,
      needsCount: 1,
      needs: [c.need],
    });
    const rows = HM.homeNeeds({ sync: sy, now: NOW });
    const row = rows.find((r) => r.key === 'backup:' + c.need.id);
    const card = BS.backupState({ sync: sy, connection: connOf(), now: NOW });
    const rowBacksUp = !!(row && row.fix && row.fix.kind === 'back-up-now');
    ok(!!row && card.id === c.cardId && rowBacksUp === c.backsUp && card.backUp === c.backsUp && BS.needBacksUp(c.need) === c.backsUp,
      c.need.id + (c.need.code ? ' (' + c.need.code + ')' : '') + ': Needs you row and card agree (backUp=' + c.backsUp + ')', { row, card });
    ok(row.title === BS.backupNeedTitle(c.need) && HM.backupNeedTitle(c.need) === BS.backupNeedTitle(c.need),
      c.need.id + ': Needs you title comes from backup-state.js');
  }
  // Auto-paused agreement between footNote() and backupState()
  const syPaused = baseSync({ auto: { enabled: true, paused: 'deletions' } });
  const fn = HM.footNote(syPaused, true);
  const cardPaused = BS.backupState({ sync: syPaused, connection: connOf(), now: NOW });
  ok(fn && fn.kind === 'auto-paused' && cardPaused.id === 'auto-paused' && BS.isAutoPaused(syPaused) === true,
    'auto-paused: footNote() and backupState() agree through isAutoPaused()');

  // Over the paused states, the card has tone 'needs-you' only when the same reading gives an amber backup row.
  const pausedCases = [
    ['paused alone', baseSync({ auto: { enabled: true, paused: 'deletions' } })],
    ['paused + waiting changes', baseSync({ changesCount: 3, auto: { enabled: true, paused: 'deletions' } })],
    ['paused via lastOutcome', baseSync({ auto: { enabled: true, lastOutcome: 'waiting-for-back-up-now' } })],
    ['paused + stale-changes', baseSync({ changesCount: 5, needsCount: 1, needs: [{ id: 'stale-changes', count: 5, days: 4 }], auto: { enabled: true, paused: 'deletions' } })],
    ['paused + merge-stopped', baseSync({ needsCount: 1, needs: [{ id: 'merge-stopped' }], auto: { enabled: true, paused: 'deletions' } })],
    ['paused + secret-in-repo', baseSync({ needsCount: 1, needs: [{ id: 'secret-in-repo', count: 1 }], auto: { enabled: true, paused: 'deletions' } })],
    ['paused + nested-repo', baseSync({ needsCount: 1, needs: [{ id: 'nested-repo', count: 1 }], auto: { enabled: true, paused: 'deletions' } })],
  ];
  for (const [label, sy] of pausedCases) {
    const hasAmber = HM.homeNeeds({ sync: sy, now: NOW }).some((r) => r.brain === 'backup');
    const card = BS.backupState({ sync: sy, connection: connOf(), now: NOW });
    ok((card.tone === 'needs-you') === hasAmber, '★ paused agreement (' + label + '): tone needs-you === amber backup row (' + hasAmber + ')', { tone: card.tone, hasAmber });
  }
}

// ═══════════════════════════════════════════════════════════════════════════
section('§3b Second reading: every trouble says where to act; the link goes once the computers are kept in step');
{
  const stopped = connOf({ on: true, trouble: 'paused' });
  const fail1 = { kind: 'sync', ok: false, error: 'Offline', at: agoMin(1), dismissed: false };
  const ask1 = { kind: 'sync', ok: false, code: 'sync-deletions-need-confirm', at: agoMin(1), dismissed: false };
  const f = BS.backupState({ sync: baseSync(), connection: connOf(), outcome: fail1, now: NOW });
  ok(f.backUp === true && /id="hm-back-up-here"/.test(renderCard(baseSync(), { outcome: fail1 })), '★ a try that failed with nothing waiting can be tried again on the card', f);
  for (const sy of [baseSync(), baseSync({ heldBack: 1 }), baseSync({ changesCount: 2 })]) {
    const d = BS.backupState({ sync: sy, connection: connOf(), outcome: ask1, now: NOW });
    ok(d.lines.length === 2 && d.lines[0].text === 'asks before deleting' && d.lines[1].text === 'see Backup', '★ the question about deleting says where it is answered (' + d.id + ')', d);
  }
  const h = BS.backupState({ sync: baseSync(), connection: stopped, now: NOW });
  const hp = BS.backupState({ sync: baseSync(), connection: stopped, putAway: ['backup:lane'], now: NOW });
  ok(h.id === 'handoffs-stopped' && h.lines[1].text === 'see Needs you' && hp.lines[1].text === 'see Backup', '★ handoffs stopped says where to act, also after Not now', [h, hp]);
  ok(HM.laneNeedRows({ lane: { on: true, trouble: 'paused' } }, NOW).some((r) => r.key === 'backup:lane'), 'and that row is in Needs you');
  const u = BS.backupState({ sync: baseSync({ needs: [{ id: 'a-need-of-tomorrow' }] }), connection: connOf(), now: NOW });
  ok(u.id !== 'ok' && u.words !== 'All backed up' && u.tone === 'needs-you' && HM.homeNeeds({ sync: baseSync({ needs: [{ id: 'a-need-of-tomorrow' }] }), now: NOW }).length > 0, '★ a need this card does not know is in Needs you and never "All backed up"', u);
  // The link: only while the computers are NOT kept in step and there is another computer.
  const pcs = [{ name: 'Travel Mac', backupAt: agoMin(10) }];
  const states = {
    off: { on: false, backupConnected: true }, starting: { on: true }, waiting: { on: true, sentAt: agoMin(2), checkedAt: agoMin(1) },
    ok: { on: true, sentAt: agoMin(2), checkedAt: agoMin(1), arrivedAt: agoMin(5) }, quiet: { on: true, sentAt: agoMin(200), checkedAt: agoMin(30), arrivedAt: agoMin(300) }, stopped: { on: true, trouble: 'paused' },
  };
  for (const [name, lane] of Object.entries(states)) {
    const c = arrivals({ lane, computers: pcs, now: NOW }).connection;
    const html = PIC.picturesHtml({ presence: basePresence(lane), sync: baseSync(), missing: [], known: ['backup', 'presence'] }, { now: NOW, outcome: null }).who;
    ok(c.state === name && /hwb-card/.test(html) && /Keep computers in step…/.test(html) === (name === 'off'), '★ lane ' + name + ': the link "Keep computers in step…" ' + (name === 'off' ? 'is there' : 'is gone'), { state: c.state });
  }
  const alone = PIC.picturesHtml({ presence: basePresence({}, { others: [] }), sync: baseSync(), missing: [], known: ['backup', 'presence'] }, { now: NOW, outcome: null }).who;
  ok(/hwb-card/.test(alone) && !/Keep computers in step…/.test(alone), 'one computer: no link');
}

section('§4 Exhaustive sweep: NEVER "All backed up" when anything is wrong or unknown');
{
  const syncCases = [
    ['missing=true', baseSync(), { missing: true }],
    ['sync=null', null, {}],
    ['sync.error', baseSync({ error: 'boom' }), {}],
    ['needsUnknown', baseSync({ needsUnknown: true }), {}],
    ['changesCount=null', baseSync({ changesCount: null }), {}],
    ['changesCount=1', baseSync({ changesCount: 1 }), {}],
    ['heldBack=1', baseSync({ heldBack: 1 }), {}],
    ['startsWaiting', baseSync({ startsWaiting: [{ brain: 'a', project: 'b' }] }), {}],
    ['no lastSync', baseSync({ lastSync: null }), {}],
    ['auto paused', baseSync({ auto: { enabled: true, paused: 'deletions' } }), {}],
    ['token-refused', baseSync({ needs: [{ id: 'token-refused' }] }), {}],
    ['merge-stopped', baseSync({ needs: [{ id: 'merge-stopped' }] }), {}],
    ['last-run-failed', baseSync({ needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }] }), {}],
    ['secret-in-repo', baseSync({ needs: [{ id: 'secret-in-repo', count: 1 }] }), {}],
    ['nested-repo', baseSync({ needs: [{ id: 'nested-repo', count: 1 }] }), {}],
    ['stale-changes', baseSync({ changesCount: 3, needs: [{ id: 'stale-changes', count: 3, days: 4 }] }), {}],
  ];
  const conns = [
    ['lane off', connOf()],
    ['lane ok', connOf({ on: true, sentAt: agoMin(2), checkedAt: agoMin(1), arrivedAt: agoMin(5) })],
    ['lane waiting', connOf({ on: true, sentAt: agoMin(2), checkedAt: agoMin(1), arrivedAt: null })],
    ['lane stopped', connOf({ on: true, trouble: 'paused' })],
  ];
  const outcomes = [
    ['no outcome', null],
    ['manual failed', { kind: 'sync', ok: false, at: agoMin(1) }],
    ['deletion question', { kind: 'sync', ok: false, code: 'sync-deletions-need-confirm', at: agoMin(1) }],
  ];
  let checked = 0;
  let violations = [];
  for (const [sName, sy, extra] of syncCases) {
    for (const [cName, conn] of conns) {
      for (const [oName, outcome] of outcomes) {
        checked++;
        const st = BS.backupState({ sync: sy, connection: conn, outcome, now: NOW, ...extra });
        if (st.words === 'All backed up' || st.id === 'ok') {
          violations.push([sName, cName, oName, st.words]);
        }
        if (!Object.prototype.hasOwnProperty.call(ST.STATE_COLOURS, st.tone)) {
          violations.push(['invalid tone', st.tone, sName, cName, oName]);
        }
      }
    }
  }
  // Also clean sync + stopped lane or failed manual outcome must never say All backed up
  for (const [cName, conn] of conns) {
    for (const [oName, outcome] of outcomes) {
      if (conn.state !== 'stopped' && !outcome) continue;
      checked++;
      const st = BS.backupState({ sync: baseSync(), connection: conn, outcome, now: NOW });
      if (st.words === 'All backed up' || st.id === 'ok') violations.push(['clean', cName, oName, st.words]);
    }
  }
  ok(checked >= 130 && violations.length === 0, '★ swept ' + checked + ' non-clean combinations: zero "All backed up" and every tone in STATE_COLOURS', violations);
}

// ═══════════════════════════════════════════════════════════════════════════
section('§5 Card markup, a11y order, tooltip, doors, no phone saves, big numbers & long steps');
{
  const h = renderCard(baseSync({ changesCount: 1234, auto: { enabled: false } }));
  const t = text(h);
  ok(!/\bbk-/.test(h), 'no bk-* class in rendered markup');
  ok(/class="kl-place hw-backup hwb-card"/.test(h) && /data-hw="backup"/.test(h) && /data-pc-connection="off"/.test(h) && /data-hw-say="/.test(h) && /<i class="hw-port" aria-hidden="true"><\/i>/.test(h),
    'preserves kl-place hw-backup, data-hw="backup", data-pc-connection, data-hw-say, hw-port');
  const openTag = h.slice(0, h.indexOf('>') + 1);
  ok(/role="group"/.test(openTag) && /aria-label="Your backup"/.test(openTag) && /tabindex="0"/.test(openTag) && /aria-describedby="hwb-tip"/.test(openTag) && !/\btitle=/.test(openTag),
    'card has role="group", aria-label="Your backup", tabindex="0", aria-describedby="hwb-tip", and NO title attribute', openTag);
  const tipMatch = /<span class="hwb-tip" id="hwb-tip" role="tooltip">([^<]*)<\/span>/.exec(h);
  const infoMatch = /class="hwb-info"[^>]*aria-label="([^"]*)"/.exec(h);
  ok(!!tipMatch && !!infoMatch && tipMatch[1] === infoMatch[1] && tipMatch[1].includes('GitHub · example/my-brain') && tipMatch[1].includes('Handoffs travel only when you back up.') && tipMatch[1].includes('Automatic backup is off on this computer.'),
    'tooltip and ⓘ aria-label match and hold repo, handoff sentence, and auto-off sentence', { tip: tipMatch && tipMatch[1], info: infoMatch && infoMatch[1] });
  // Screen-reader order: name ("Your backup") → state words ("1,234 changes waiting") → lines ("last 3 min ago", "automatic off")
  const iName = t.indexOf('Your backup');
  const iState = t.indexOf('1,234 changes waiting');
  const iLine1 = t.indexOf('last 3 min ago');
  const iLine2 = t.indexOf('automatic off');
  ok(iName >= 0 && iState > iName && iLine1 > iState && iLine2 > iLine1, 'screen-reader order: name → state words → lines', t);
  // Big number 1,234 gets is-long modifier class
  ok(/<span class="hwb-num is-long">1,234<\/span>/.test(h), 'big number 1,234 gets .hwb-num.is-long inside 44 px ring');
  // Foot link is a plain link button (kit-link hwb-link), same id and data-setup-door
  ok(/<button type="button" class="kit-link hwb-link" id="hm-keep-in-step" data-setup-door="[^"]*">Keep computers in step…<\/button>/.test(h),
    'foot link uses kit-link hwb-link, id hm-keep-in-step, data-setup-door');
  // Back up now button id & data-hm-act
  ok(/id="hm-back-up-here"[^>]*data-hm-act="back-up-here"/.test(h), 'Back up now button keeps id hm-back-up-here and data-hm-act="back-up-here"');
  // No card when backup is not connected, OR when sync.configured === false (even if presence still says backupConnected)
  const noBk = HP.whoHtml(WM.whoModel(basePresence({ backupConnected: false }, { others: [] }), { now: NOW }), {});
  ok(!/hwb-card|hw-backup/.test(noBk), 'no backup connected → no card');
  const stDisconn = BS.backupState({ sync: { configured: false }, connection: connOf(), now: NOW });
  ok(stDisconn === null, 'sync.configured === false → backupState returns null', stDisconn);
  const mConn = WM.whoModel(basePresence({ backupConnected: true }), { now: NOW });
  const hNullBackup = HP.whoHtml(mConn, { backup: null });
  ok(!/hwb-card|hw-backup/.test(hNullBackup), 'whoHtml with o.backup === null draws no card even when presence.backupConnected is true');
  const picDisconn = PIC.picturesHtml({ sync: { configured: false }, presence: basePresence({ backupConnected: true }), known: [], missing: [] }, { now: NOW });
  ok(!/hwb-card|hw-backup/.test(picDisconn.who), 'picturesHtml with sync.configured === false draws no card');
  // whoHtml without o.backup (undefined, when backupConnected is true) NEVER says "All backed up"
  const noBackupArg = HP.whoHtml(mConn, {});
  ok(/Can't check now/.test(text(noBackupArg)) && !/All backed up/.test(text(noBackupArg)), '★ whoHtml without o.backup (undefined) falls back to "Can\'t check now"');
  // Keyboard Escape hides tooltip while focused or hovered, and clears only once both focus and pointer leave
  {
    const listeners = {};
    let hovered = false;
    const cls = new Set();
    const child = { getAttribute: () => null, closest: (sel) => (sel === '.hwb-card' ? card : null) };
    const card = {
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
      contains: (n) => n === card || n === child,
      matches: (sel) => sel === ':hover' && hovered,
      closest: (sel) => (sel === '.hwb-card' ? card : null),
    };
    const root = {
      querySelector: (sel) => (sel === '.hwb-card' ? card : null),
      querySelectorAll: () => [],
      addEventListener: (ev, fn) => { listeners[ev] = fn; },
    };
    PIC.wirePictures(root, null, { sync: { configured: false }, presence: basePresence({ backupConnected: true }) });
    // Case 1: Escape while focused + hovered → stays hidden on focusout until pointer also leaves
    hovered = true;
    listeners.keydown({ key: 'Escape', target: child });
    ok(cls.has('is-tip-off'), 'wirePictures Escape inside card adds is-tip-off');
    listeners.focusout({ target: child, relatedTarget: null });
    ok(cls.has('is-tip-off'), 'focusout while still hovered keeps is-tip-off');
    hovered = false;
    listeners.pointerout({ target: card, relatedTarget: null });
    ok(!cls.has('is-tip-off'), 'pointerout after focus left clears is-tip-off');
    // Case 2: Escape while pointer hovers (focus outside card) → hides, then pointerout clears
    hovered = true;
    listeners.keydown({ key: 'Escape', target: {} });
    ok(cls.has('is-tip-off'), 'wirePictures Escape while pointer hovers card adds is-tip-off');
    hovered = false;
    listeners.pointerout({ target: card, relatedTarget: null });
    ok(!cls.has('is-tip-off'), 'pointerout clears is-tip-off when focus is outside');
  }
  // Saves waiting on the phone are not on the card
  const phoneCard = renderCard(baseSync({ phone: { waiting: 7 } }));
  ok(!/phone|7\s+save/i.test(text(phoneCard)) && /All backed up/.test(text(phoneCard)), 'saves waiting on the phone do not appear on the card');
  // Long step sentence wraps in .hwb-quiet.is-wrap
  const hLong = renderCard(baseSync(), { live: { going: true, words: 'Still joining the changes with yours' } });
  ok(/class="hwb-quiet is-wrap"/.test(hLong) && /Still joining the changes with yours/.test(text(hLong)), 'long step sentence renders in wrapping quiet slot');
}

// ═══════════════════════════════════════════════════════════════════════════
section('§6 CSS rules (tokens only, fixed 164×199, narrow stretch, .hw-team intact) & onHomeSyncStatus');
{
  const css = readFileSync(join(ROOT, 'src/public/next/views/home/pictures/pictures.css'), 'utf8');
  const hwbStart = css.indexOf('.hw-backup.hwb-card');
  const hwbEnd = css.indexOf('.hw-others {', hwbStart);
  const hwbBlock = hwbStart >= 0 && hwbEnd > hwbStart ? css.slice(hwbStart, hwbEnd) : '';
  ok(hwbBlock.length > 200, 'pictures.css holds the .hwb-* block');
  ok(!/#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\(/.test(hwbBlock), '★ no colour literal in the new CSS block');
  ok(!/\binfinite\b/.test(hwbBlock), '★ no endless animation in the new CSS block (uses shared marker.css)');
  ok(!/\.bk-/.test(hwbBlock), 'no .bk-* class in the new CSS block');
  ok(/width:\s*164px;/.test(hwbBlock) && /height:\s*199px;/.test(hwbBlock), 'fixed size: 164px wide, 199px high');
  ok(/\.hw-backup\.hwb-card\.is-busy\s*\{[^}]*border-color:\s*var\(--accent\)/.test(hwbBlock),
    '.hw-backup.hwb-card.is-busy restores var(--accent) border');
  ok(/\.hwb-qline\.is-needs-you\s*\{[^}]*color:\s*var\(--st-need\)/.test(hwbBlock),
    '.hwb-qline.is-needs-you uses STATE_COLOURS needs-you token --st-need');
  ok(/\.hwb-card:not\(\.is-tip-off\):hover > \.hwb-tip/.test(hwbBlock) && /\.hwb-card:not\(\.is-tip-off\):focus-within > \.hwb-tip/.test(hwbBlock),
    'tooltip hover/focus rules respect .is-tip-off (Escape dismissal)');
  ok(/@container \(max-width: 1000px\)[\s\S]*?\.hw-backup\.hwb-card\s*\{[^}]*width:\s*auto;/.test(css), 'narrow one-column layout stretches card width while keeping fixed height');
  // Every tone token in .hwb-sign comes from STATE_COLOURS
  for (const [kind, token] of [['ready', '--st-done'], ['needs-you', '--st-need'], ['waiting', '--st-wait'], ['error', '--st-fail'], ['working', '--st-work'], ['off', '--st-off'], ['unknown', '--st-off']]) {
    ok(ST.STATE_COLOURS[kind].token === token && new RegExp('\\.hwb-sign\\.is-' + kind + '\\s*\\{[^}]*var\\(' + token + '\\)').test(hwbBlock),
      'CSS .hwb-sign.is-' + kind + ' uses STATE_COLOURS token ' + token);
  }
  // Old unused .hw-backup rules removed, .hw-team shared rules kept
  ok(!/\.hw-backup\s+\.hw-when\b|\.hw-door\b/.test(css), 'removed old .hw-backup .hw-when and .hw-door rules');
  ok(/\.hw-backup b\[role="link"\]/.test(css) && /\.hw-backup small\b/.test(css) && /\.hw-backup \.hm-pc-link-lane\b/.test(css), '.hw-team shared .hw-backup rules preserved');

  // views/home.js: HTTP 200 status with `error` counts as not read in readHome, withNewestSync, and onHomeSyncStatus
  const homeSrc = readFileSync(join(ROOT, 'src/public/next/views/home.js'), 'utf8');
  ok(/readSyncStatus\(\{ origin: 'home' \}\)\.then\(\(r\) => \{ const s = r && r\.ok && r\.data && typeof r\.data\.configured === 'boolean' && !r\.data\.error \? r\.data : null; if \(!s \|\| s\.needsUnknown === true\) missing\.push\('backup'\); return s; \}\)/.test(homeSrc),
    '★ readHome treats HTTP 200 data.error as failed read (pushes backup to missing, returns null)');
  const extractFn = (src, name) => {
    const start = src.indexOf('function ' + name + '(');
    if (start < 0) return '';
    let i = src.indexOf('{', start);
    let depth = 0;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
    }
    return '';
  };
  const hCode = extractFn(homeSrc, 'withSync') + '\n' + extractFn(homeSrc, 'withNewestSync') + '\n' + extractFn(homeSrc, 'onHomeSyncStatus');
  const prevSync = baseSync({ needs: [{ id: 'stale-changes', count: 3, days: 4 }], changesCount: 3 });
  const storeReading = { ok: true, data: { configured: true, error: 'git failed' } };
  let cache = { sync: prevSync, missing: [], known: ['backup'] };
  let paints = 0;
  const runHome = new Function('HM', 'lastSyncStatus', 'getCache', 'setCache', 'paint', 'myToken', 'painted', 'isCurrentMount',
    'let homeCache = getCache();\n' + hCode + '\n'
    + 'return { withNewestSync: (d) => withNewestSync(d), onHomeSyncStatus: (r) => { homeCache = getCache(); onHomeSyncStatus(r); setCache(homeCache); } };');
  const hApi = runHome(HM, () => storeReading, () => cache, (c) => { cache = c; }, () => { paints++; }, 1, true, () => true);
  const newest = hApi.withNewestSync({ sync: prevSync, missing: [], known: ['backup'] });
  ok(newest.sync === prevSync && newest.missing.includes('backup'),
    '★ withNewestSync treats newer data.error as failed read (keeps last sync, adds backup to missing)', newest);
  hApi.onHomeSyncStatus({ ok: true, data: { configured: true, error: 'git failed' } });
  ok(cache.sync === prevSync && cache.missing.includes('backup') && paints === 1,
    '★ onHomeSyncStatus treats HTTP 200 data.error as failed read (keeps last sync, adds backup to missing, repaints once)', { cache, paints });
  hApi.onHomeSyncStatus({ ok: true, data: { configured: true, error: 'still failing' } });
  ok(paints === 1, 'onHomeSyncStatus does not repaint again while backup is already missing', { paints });
  // And when onHomeSyncStatus gets a failed poll (ok: false), it also keeps last data and marks backup missing
  cache = { sync: prevSync, missing: [], known: ['backup'] };
  paints = 0;
  hApi.onHomeSyncStatus({ ok: false, data: null });
  ok(cache.sync === prevSync && cache.missing.includes('backup') && paints === 1,
    '★ onHomeSyncStatus marks backup missing on failed poll (ok: false) while keeping last sync', { cache, paints });
}

section('§7 A save seen on Home: Backup\'s state is read at once, not at its next minute');
{
  const src = readFileSync(join(ROOT, 'src/public/next/views/home.js'), 'utf8');
  const at = src.indexOf('async function rereadPresence('); const body = src.slice(at, src.indexOf('\n}\n', at) + 2);
  const was = basePresence(); const now = basePresence(); now.here[0].lastSavedAt = agoMin(0);
  const look = async (p, pro) => {
    const reads = [];
    const run = new Function('HM', 'getJson', 'readSyncStatus', 'showsWork', 'isCurrentMount', 'document', 'paintBadge', 'paint', 'was', 'readStarts', 'keptStarts',
      'let homeCache = { presence: was, missing: [], known: [], taskNeeds: [] };\n' + body + '\nreturn rereadPresence;')(HM, async (u) => (u === '/api/presence' ? p : { rows: [] }),
      async (o) => { reads.push(o.origin); }, () => pro, () => true, { visibilityState: 'visible' }, () => {}, () => {}, was,
      async () => ({ changed: false, ok: true }), () => ({ lists: [], halfway: [], elsewhere: [] }));
    await run(1); return reads;
  };
  const one = await look(now, true);
  ok(one.length === 1 && one[0] !== 'home', '★ a new save: Backup is read once, for the card and the rail', one);
  ok((await look(basePresence(), true)).length === 0, 'nothing saved: not read');
  ok((await look(now, false)).length === 0, 'Simple has no card: not read');
}

section('§8 Phone copy failed overlay & server lastTry after reload');
{
  const who = WM.whoModel(basePresence(), { now: NOW });
  const stoppedConn = connOf({ on: true, trouble: 'paused' });
  const failOut = { kind: 'sync', ok: false, error: 'Offline', at: agoMin(1), dismissed: false };

  // Phone failed on ok, waiting, held-back, auto-paused, never-backed-up
  const stPhoneOk = BS.backupState({ sync: baseSync(), connection: connOf(), phoneFailed: true, now: NOW });
  ok(stPhoneOk.id === 'ok' && stPhoneOk.tone === 'ready' && stPhoneOk.words === 'All backed up'
    && stPhoneOk.lines.length === 2 && stPhoneOk.lines[0].text === 'last 3 min ago'
    && stPhoneOk.lines[1].text === 'phone copy failed' && stPhoneOk.lines[1].tone === 'error' && stPhoneOk.lines[1].icon === 'error',
    'phone failed on ok keeps All backed up green and adds red error line "phone copy failed"', stPhoneOk);
  const hPhoneOk = HP.whoHtml(who, { backup: stPhoneOk });
  ok(/hwb-qline is-error/.test(hPhoneOk) && /kit-mk-error/.test(hPhoneOk) && /phone copy failed/.test(text(hPhoneOk)),
    'whoHtml draws red error icon and "phone copy failed" on the card');

  for (const [label, sy, wantId, wantLine1] of [
    ['waiting', baseSync({ changesCount: 2 }), 'waiting', 'last 3 min ago'],
    ['held-back', baseSync({ heldBack: 1 }), 'held-back', 'last 3 min ago'],
    ['auto-paused', baseSync({ auto: { enabled: true, paused: 'deletions' } }), 'auto-paused', 'last 3 min ago'],
    ['never-backed-up', baseSync({ lastSync: null, needs: [{ id: 'never-backed-up' }] }), 'never-backed-up', 'nothing sent yet'],
  ]) {
    const st = BS.backupState({ sync: sy, connection: connOf(), phoneFailed: true, now: NOW });
    ok(st.id === wantId && st.lines.length === 2 && st.lines[0].text === wantLine1
      && st.lines[1].text === 'phone copy failed' && st.lines[1].tone === 'error' && st.lines[1].icon === 'error',
      'phone failed on ' + label + ' keeps ' + wantId + ' and shows "phone copy failed"', st);
  }

  // Beside handoffs stopped and a failed try, the stronger one wins
  const stStopPhoneOk = BS.backupState({ sync: baseSync(), connection: stoppedConn, phoneFailed: true, now: NOW });
  const stStopPhoneWait = BS.backupState({ sync: baseSync({ changesCount: 2 }), connection: stoppedConn, phoneFailed: true, now: NOW });
  const stFailPhoneOk = BS.backupState({ sync: baseSync(), connection: connOf(), outcome: failOut, phoneFailed: true, now: NOW });
  const stFailPhoneWait = BS.backupState({ sync: baseSync({ changesCount: 2 }), connection: connOf(), outcome: failOut, phoneFailed: true, now: NOW });
  ok(stStopPhoneOk.id === 'handoffs-stopped' && !stStopPhoneOk.lines.some((l) => l.text === 'phone copy failed')
    && stStopPhoneWait.lines[1].text === 'handoffs stopped' && !stStopPhoneWait.lines.some((l) => l.text === 'phone copy failed'),
    'handoffs stopped wins over phone copy failed', { stStopPhoneOk, stStopPhoneWait });
  ok(stFailPhoneOk.lines[1].text === 'last try failed' && !stFailPhoneOk.lines.some((l) => l.text === 'phone copy failed')
    && stFailPhoneWait.lines[1].text === 'last try failed' && !stFailPhoneWait.lines.some((l) => l.text === 'phone copy failed'),
    'failed manual try wins over phone copy failed', { stFailPhoneOk, stFailPhoneWait });

  // Not for the six worse states
  for (const [wantId, input] of [
    ['token-refused', { sync: baseSync({ needs: [{ id: 'token-refused' }] }) }],
    ['last-run-failed', { sync: baseSync({ needs: [{ id: 'last-run-failed', code: 'sync-push-refused' }] }) }],
    ['merge-stopped', { sync: baseSync({ needs: [{ id: 'merge-stopped' }] }) }],
    ['secret-in-repo', { sync: baseSync({ needs: [{ id: 'secret-in-repo', count: 1 }] }) }],
    ['nested-repo', { sync: baseSync({ needs: [{ id: 'nested-repo', count: 1 }] }) }],
    ['cannot-check', { sync: baseSync(), missing: true }],
  ]) {
    const st = BS.backupState({ connection: connOf(), phoneFailed: true, now: NOW, ...input });
    ok(st.id === wantId && !st.lines.some((l) => l.text === 'phone copy failed'),
      'phone copy failed is not shown for ' + wantId, st);
  }

  // Not when cloud.setUp === false; 'doing' and 'done' say nothing
  const stRemoved = BS.homeBackupState({ sync: baseSync({ phone: { state: 'failed' } }), who, cloud: { setUp: false }, now: NOW });
  const stCloudOn = BS.homeBackupState({ sync: baseSync({ phone: { state: 'failed' } }), who, cloud: { setUp: true }, now: NOW });
  const stCloudNull = BS.homeBackupState({ sync: baseSync({ phone: { state: 'failed' } }), who, cloud: null, now: NOW });
  ok(stRemoved.id === 'ok' && !stRemoved.lines.some((l) => l.text === 'phone copy failed'),
    'homeBackupState hides phone copy failed when cloud.setUp === false', stRemoved);
  ok(stCloudOn.lines[1].text === 'phone copy failed' && stCloudNull.lines[1].text === 'phone copy failed',
    'homeBackupState shows phone copy failed when cloud is set up or unknown', { stCloudOn, stCloudNull });
  for (const state of ['doing', 'done']) {
    const st = BS.homeBackupState({ sync: baseSync({ phone: { state } }), who, cloud: { setUp: true }, now: NOW });
    ok(st.id === 'ok' && !st.lines.some((l) => l.text === 'phone copy failed'),
      'phone state "' + state + '" says nothing on the card', st);
  }

  // Simple Home foot line
  const foot = BS.backupFoot(stPhoneOk);
  ok(foot && foot.words === 'all backed up · phone copy failed' && foot.tone === 'error' && foot.press === 'Open Backup',
    'Simple backupFoot shows "all backed up · phone copy failed" with tone error and press Open Backup', foot);

  // Server lastTry after reload
  const stReload = BS.homeBackupState({
    sync: baseSync({ lastTry: { kind: 'sync', ok: false, code: 'sync-offline', at: agoMin(1) } }),
    who, outcome: null, now: NOW,
  });
  ok(stReload.id === 'cannot-check' && stReload.words === "Can't check now" && stReload.lines[1].text === 'last try failed',
    'lastTry is shown without an own outcome (after reload)', stReload);
  const stOlderTry = BS.homeBackupState({
    sync: baseSync({ lastSync: agoMin(3), lastTry: { kind: 'sync', ok: false, code: 'sync-offline', at: agoMin(10) } }),
    who, outcome: null, now: NOW,
  });
  ok(stOlderTry.id === 'ok' && stOlderTry.words === 'All backed up',
    'lastTry older than lastSync is ignored', stOlderTry);
  const stOwnNewer = BS.homeBackupState({
    sync: baseSync({ lastTry: { kind: 'sync', ok: false, code: 'sync-offline', at: agoMin(2) } }),
    who, outcome: { kind: 'sync', ok: true, at: agoMin(1) }, now: NOW,
  });
  ok(stOwnNewer.id === 'ok' && stOwnNewer.words === 'All backed up',
    'own newer outcome wins over older lastTry', stOwnNewer);
  const stDismissedSame = BS.homeBackupState({
    sync: baseSync({ lastTry: { kind: 'sync', ok: false, code: 'sync-deletions-need-confirm', at: agoMin(1) } }),
    who, outcome: { kind: 'sync', ok: false, code: 'sync-deletions-need-confirm', at: agoMin(1), dismissed: true }, now: NOW,
  });
  ok(stDismissedSame.id === 'ok' && stDismissedSame.words === 'All backed up',
    'dismissed own outcome of the same moment wins over lastTry', stDismissedSame);
}

console.log('\n' + (fail ? '✗' : '✓') + ' test-home-backup-card: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
