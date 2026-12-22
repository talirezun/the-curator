#!/usr/bin/env node
/**
 * test-lane-switch.js — v4.18.0, the fast lane's off switch (orchestrator,
 * after P14/P15). OFFLINE, pure model + render code.
 *
 * Before: once the person said yes to "Keep your computers in step", the only
 * way back was the card's Undo (30 days) or disconnecting Backup. Now Setup's
 * Backup item carries ONE line, "Keep your computers in step":
 *   on   → state word "On", a quiet "Turn off" (POST /api/sync/lane {on:false})
 *   off  → state word "Off", "Turn on…" opening the `lane` flow: the SAME
 *          consent card as Add this computer (LANE_CARD), one primary.
 *
 *   §1 the server row (setup-overview.js laneSwitchRow), on / off / no Backup.
 *   §2 the Backup item renders it: one lane control on the screen, its word.
 *   §3 the lane flow is the consent card (the same words), one primary.
 *   §4 G1, by source: the ONLY presses that write the lane are the consent
 *      card (Add this computer, the lane flow) and this line's Turn off; no
 *      other page posts to /api/sync/lane.
 *   §5 (audit M4/M5) a lane that is ON but stopped: the line is "Needs you" in
 *      BOTH layouts with a plain sentence (no code in Simple) and one fix door;
 *      the flow's fix screen: Check → Restart (identity conflict, only when the
 *      check says safe) or Try again (every other stop).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let pass = 0;
let fail = 0;
const ok = (c, label, detail) => {
  if (c) { pass++; console.log('  ✓ ' + label); }
  else { fail++; console.log('  ✗ ' + label + (detail !== undefined ? '\n      ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 700) : '')); }
};
const section = (t) => console.log('\n' + t);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SO = await import('../src/routes/setup-overview.js');
const SCN = await import('../src/routes/setup-connect.js');
const P = await import('../src/public/next/views/setup/layers.js');
const F = await import('../src/public/next/views/setup/flows/index.js');
const AC = await import('../src/public/next/views/setup/flows/add-computer.js');

const text = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const buttons = (h) => (String(h).match(/<button\b[^>]*>[\s\S]*?<\/button>/g) || []).map((b) => ({ label: text(b.replace(/<span class="visually-hidden">[^<]*<\/span>/g, '')), act: (/data-su-act="([^"]*)"/.exec(b) || [])[1] || '', primary: /btn-primary/.test(b), quiet: /btn-quiet|btn-ghost|kit-link/.test(b) }));

async function rowFor(status, configured = true) {
  SCN.__setSetupDeps({ laneStatus: status });
  const r = await SO.laneSwitchRow({ configured });
  SCN.__setSetupDeps(null);
  return r;
}
const OV = { ok: true, sections: [{ id: 'backup', title: 'Backup', state: 'ready', summary: { simple: 'Backed up', pro: 'Backed up' },
  items: [{ id: 'backup', kind: 'backup', state: 'ready', title: 'Backup', summary: { simple: 'Last backup 2 min ago', pro: 'x' } }] }] };
// v4.22.0: its line stands on GitHub and your computers, under the drawing (layers.js githubHtml); two computers here.
OV.sections[0].items[0].facts = { repo: 'demo/brain', lastBackupAt: null, auto: false, computers: [{ name: 'A', here: true, lastBackupAt: null }, { name: 'B', here: false, lastBackupAt: null }] };
const drill = (rows, pro = false) => { const h = P.githubHtml(OV, { ans: { ok: true, id: 'backup', kind: 'backup', rows, actions: [] }, rows: [], pro }); return h.slice(h.indexOf('Automatic backup')); };

section('§1 the server row');
{
  const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
  const on = await rowFor({ on: true, state: 'ok', lastSent: ago(2), lastReceived: ago(40), detail: { lastCheckedAt: ago(1) } });
  // v4.19.0 (F4): never ✓ and never "in step" before something arrived; one time per fact; no code on screen, Pro included.
  ok(/^Kept in step · checked 1 min ago$/.test(on.words.simple) && /sent 2 min ago/.test(on.words.pro) && !/state|\d{4}-\d\d/.test(on.words.pro), '★ F4: after an arrival and a fresh check it is kept in step, with the check’s own time', on.words);
  const fresh = await rowFor({ on: true, state: 'ok' });
  const sent = await rowFor({ on: true, state: 'ok', lastSent: ago(1), detail: { lastCheckedAt: ago(1) } });
  ok(fresh.state === 'waiting' && sent.state === 'waiting' && !/in step/i.test(fresh.words.simple + sent.words.simple) && /nothing has arrived yet/.test(sent.words.simple), '★ F4: just turned on, or sent and nothing arrived: waiting, never “in step”', [fresh.words, sent.words]);
  const failing = await rowFor({ on: true, state: 'ok', lastSent: ago(9), lastReceived: ago(40), detail: { lastCheckedAt: ago(1), lastError: { code: 'x' } } });
  ok(failing.state !== 'ready', 'F4: a check that failed is not a check', failing.words);
  ok(on && on.id === 'lane' && on.state === 'ready' && on.act && on.act.lane === 'off' && on.act.words.simple === 'Turn off' && !on.act.target, 'on: a ready line whose act is “Turn off” (acts here, no flow)', on);
  const off = await rowFor({ on: false, state: 'off' });
  ok(off && off.state === 'off' && off.act && off.act.words.simple === 'Turn on…' && off.act.target && off.act.target.flow === 'lane' && !off.act.lane, 'off: “Turn on…” opens the lane flow (consent first)', off);
  ok((await rowFor({ on: true, state: 'ok' }, false)) === null, 'no Backup connected: no line (the route refuses on:true without it)');
  ok((await rowFor(null)) === null, 'the lane’s status unread: no line (never a guess)');
}

section('§2 the Backup item: one lane control, its own state word');
{
  for (const pro of [false, true]) {
    const mode = pro ? 'Pro' : 'Simple';
    const hOn = drill([await rowFor({ on: true, state: 'ok' })], pro);
    const bOn = buttons(hOn);
    const laneOn = bOn.filter((b) => /^Turn (off|on)/.test(b.label));
    ok(laneOn.length === 1 && laneOn[0].label === 'Turn off' && laneOn[0].act === 'lane-off' && !laneOn[0].primary, mode + ', on: ONE quiet “Turn off”', bOn);
    ok(/Keep your computers in step/.test(text(hOn)) && /\bOn\b/.test(text(hOn)) && !/\bDone\b/.test(text(hOn)), mode + ', on: “Keep your computers in step” · On (never “Done”)', text(hOn));
    const hOff = drill([await rowFor({ on: false, state: 'off' })], pro);
    const laneOff = buttons(hOff).filter((b) => /^Turn (off|on)/.test(b.label));
    ok(laneOff.length === 1 && laneOff[0].label === 'Turn on…' && laneOff[0].act === 'target', mode + ', off: ONE “Turn on…”', buttons(hOff));
    ok(/Keep your computers in step/.test(text(hOff)) && /\bOff\b/.test(text(hOff)), mode + ', off: “Keep your computers in step” · Off', text(hOff));
  }
}

section('§3 the lane flow is the consent card, word for word');
{
  const lane = F.FLOWS.lane;
  ok(lane && lane.id === 'lane', 'the lane flow is registered');
  const st = lane.init({});
  st.lane = { on: false };
  const h = lane.html(st, { pro: false });
  ok(h === AC.laneCardHtml(st, false), 'off: exactly Add this computer’s consent card (one wording)');
  ok(text(h).includes(AC.LANE_CARD.text) && text(h).includes(AC.LANE_CARD.title), '…its question and its full explanation', text(h));
  const b = buttons(h);
  ok(b.filter((x) => x.primary).length === 1 && b.find((x) => x.primary).label === AC.LANE_CARD.yes && b.some((x) => x.label === AC.LANE_CARD.no), 'one primary, “' + AC.LANE_CARD.yes + '”, and “' + AC.LANE_CARD.no + '”', b);
  st.lane = { on: true };
  ok(!buttons(lane.html(st, { pro: false })).length && text(lane.html(st, { pro: false })).includes(AC.LANE_CARD.done), 'already on: the outcome, no second switch');
  // The press: only on:true, and only after the consent press.
  const posts = [];
  const api = { post: async (u, body) => { posts.push([u, body]); return { ok: true, on: true, state: 'ok' }; }, render() {}, changed() {}, finish() {} };
  const s2 = lane.init({}); s2.lane = { on: false };
  await lane.press('lane-no', null, s2, api);
  ok(posts.length === 0, '“Not now” writes nothing');
  await lane.press('lane-on', null, s2, api);
  ok(posts.length === 1 && posts[0][0] === '/api/sync/lane' && posts[0][1].on === true, '“Keep them in step” posts {on:true} once', posts);
}

section('§4 G1 by source: no second lane control anywhere');
{
  const files = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const a = path.join(d, n); if (statSync(a).isDirectory()) walk(a); else if (/\.(js|mjs)$/.test(n)) files.push(a); } };
  walk(path.join(ROOT, 'src', 'public'));
  const writers = files.filter((f) => /(post|sendJson)\([^)]*['"]\/api\/sync\/lane['"]/.test(readFileSync(f, 'utf8'))).map((f) => path.relative(ROOT, f)).sort();
  ok(JSON.stringify(writers) === JSON.stringify(['src/public/next/views/setup/flows/add-computer.js', 'src/public/next/views/setup/flows/lane.js', 'src/public/next/views/setup/wire.js']),
    'the lane is written only by the consent card (Add this computer, the lane flow) and Backup’s Turn off', writers);
  const offPress = files.filter((f) => /data-su-act['"]?\s*:\s*['"]lane-off['"]|data-su-act="lane-off"/.test(readFileSync(f, 'utf8'))).map((f) => path.relative(ROOT, f));
  ok(offPress.length === 1 && offPress[0] === 'src/public/next/views/setup/layers.js', 'one “Turn off” press, drawn in one place (GitHub and your computers)', offPress);
}

section('§5 a stopped lane says so, in both layouts, with its fix (audit M4/M5)');
{
  const CODES = /lane-[a-z]|identity-conflict|git-too-old|state (paused|refused|ok)\b/;
  for (const state of ['paused', 'identity-conflict', 'git-too-old', 'refused']) {
    const r = await rowFor({ on: true, state, words: { simple: 'x', pro: 'fast lane: ' + state }, detail: { why: state === 'paused' ? 'GitHub refused the token. The fast lane pauses until Back up now works again.' : null } });
    ok(r && r.state === 'needs-you' && r.never_pro === true, state + ': the line is a need, never Pro-only', r);
    ok(!/within about 2 minutes/.test(r.words.simple) && !CODES.test(r.words.simple), state + ': Simple never promises 2 minutes and shows no code', r.words.simple);
    ok(r.act && r.act.target && r.act.target.flow === 'lane' && !r.act.lane, state + ': its one press opens the lane flow’s fix', r.act);
    ok(r.act.words.simple === (state === 'identity-conflict' ? 'Check and restart…' : 'Try again…'), state + ': the press says what it does', r.act.words);
    for (const pro of [false, true]) {
      const h = drill([r], pro);
      ok(/Needs you/.test(text(h)) && !/\bOn\b/.test(text(h).replace(/Turn on/g, '').replace(/^\s*On this computer/, '')), state + (pro ? ', Pro' : ', Simple') + ': the drawer says “Needs you”, never “On”', text(h));
      ok(buttons(h).filter((b) => /Try again|Check and restart|Turn off/.test(b.label)).length === 1, state + (pro ? ', Pro' : ', Simple') + ': one lane control', buttons(h));
    }
  }
  const lane = F.FLOWS.lane;
  // identity conflict: Check, then Restart only when safe.
  const st = lane.init({}); st.lane = { on: true, state: 'identity-conflict' };
  let b = buttons(lane.html(st, { pro: false }));
  ok(b.filter((x) => x.primary).length === 1 && b.find((x) => x.primary).act === 'lane-check', 'conflict: one primary, Check', b);
  const calls = [];
  const mkApi = (getAns, postAns) => ({ get: async (u) => { calls.push(['GET', u]); return getAns; }, post: async (u, body) => { calls.push(['POST', u, body]); return postAns; }, render() {}, changed() {}, finish(x) { calls.push(['finish', x]); } });
  await lane.press('lane-check', null, st, mkApi({ ok: true, tip: null, safe: false, error: 'Another computer really is sending as this one.' }, null));
  b = buttons(lane.html(st, { pro: false }));
  ok(!b.some((x) => x.act === 'lane-restart') && /really is sending/.test(text(lane.html(st, { pro: false }))), 'a real second writer: no Restart, the refusal said', b);
  await lane.press('lane-restart', null, st, mkApi(null, { ok: true }));
  ok(!calls.some((c) => c[0] === 'POST'), 'a restart press without a safe check posts nothing', calls);
  const tip = 'a'.repeat(40);
  const s2 = lane.init({}); s2.lane = { on: true, state: 'identity-conflict' };
  await lane.press('lane-check', null, s2, mkApi({ ok: true, tip, safe: true }, null));
  b = buttons(lane.html(s2, { pro: false }));
  ok(b.filter((x) => x.primary).length === 1 && b.find((x) => x.primary).act === 'lane-restart', 'safe: one primary, Restart from this computer', b);
  calls.length = 0;
  await lane.press('lane-restart', null, s2, mkApi(null, { ok: true, on: true, state: 'ok' }));
  ok(calls[0][0] === 'POST' && calls[0][1] === '/api/sync/lane/restart' && calls[0][2].confirm === tip, 'Restart posts the checked snapshot as its confirm', calls);
  // any other stop: Try again posts {on:true}.
  const s3 = lane.init({}); s3.lane = { on: true, state: 'paused' };
  b = buttons(lane.html(s3, { pro: false }));
  ok(b.filter((x) => x.primary).length === 1 && b.find((x) => x.primary).act === 'lane-retry', 'paused: one primary, Try again', b);
  calls.length = 0;
  await lane.press('lane-retry', null, s3, mkApi(null, { ok: true, on: true, state: 'ok' }));
  ok(calls[0][0] === 'POST' && calls[0][1] === '/api/sync/lane' && calls[0][2].on === true, 'Try again posts {on:true}', calls);
}

section('§6 the connection (v4.19.0, CONTRACT-v4190 §9.1): never “kept in step” before something arrived');
{
  const { laneConnection, LANE_FRESH_MS, LANE_STOPPED_MS } = await import('../src/brain/lane.js');
  const now = Date.parse('2026-12-15T12:00:00Z'); const ago = (ms) => new Date(now - ms).toISOString();
  const sent = { enabled: true, lastSentAt: ago(9e6), lastReceivedAt: ago(8e6), computers: [{ receivedAt: ago(7e6) }] };
  const c = (st, o = {}) => laneConnection({ ...sent, ...st }, { state: 'ok', lastOkAt: ago(60e3), now, ...o });
  const is = (want, st, o, label) => ok(c(st, o).state === want, want + ': ' + label, c(st, o));
  is('off', { enabled: false }, {}, 'the lane is off');
  is('starting', { lastSentAt: null, lastReceivedAt: null, computers: [] }, {}, 'on, nothing sent yet');
  is('waiting', { lastReceivedAt: null, computers: [] }, {}, 'sent, nothing has arrived yet');
  is('ok', {}, {}, 'a check a minute ago, and something has arrived once');
  is('ok', {}, { lastOkAt: ago(LANE_FRESH_MS) }, 'five minutes is still fresh');
  is('quiet', {}, { lastOkAt: ago(LANE_FRESH_MS + 1) }, 'the last good check is older: asleep, not broken');
  is('quiet', {}, { lastOkAt: ago(10 * LANE_STOPPED_MS) }, 'a whole night asleep is still not broken');
  is('quiet', {}, { lastOkAt: null }, 'no check known');
  is('stopped', {}, { lastOkAt: ago(LANE_STOPPED_MS), failingSince: now - LANE_STOPPED_MS }, 'tried for an hour without success');
  is('quiet', { lastError: { code: 'lane-offline' } }, { state: 'paused', lastOkAt: ago(20 * 60e3), failingSince: now - 20 * 60e3 }, 'offline for twenty minutes');
  for (const s of ['paused', 'identity-conflict', 'git-too-old', 'refused']) is('stopped', {}, { state: s }, 'the lane says ' + s);
  const x = c({});
  ok(x.checkedAt === ago(60e3) && x.sentAt === ago(9e6) && x.arrivedAt === ago(7e6), 'checked, sent and arrived are three different times', x);
}

console.log(`\ntest-lane-switch: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
