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
const P = await import('../src/public/next/views/setup/page.js');
const F = await import('../src/public/next/views/setup/flows/index.js');
const AC = await import('../src/public/next/views/setup/flows/add-computer.js');

const text = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const buttons = (h) => (String(h).match(/<button\b[^>]*>[\s\S]*?<\/button>/g) || []).map((b) => ({ label: text(b), act: (/data-su-act="([^"]*)"/.exec(b) || [])[1] || '', primary: /btn-primary/.test(b), quiet: /btn-quiet|btn-ghost|kit-link/.test(b) }));

async function rowFor(status, configured = true) {
  SCN.__setSetupDeps({ laneStatus: status });
  const r = await SO.laneSwitchRow({ configured });
  SCN.__setSetupDeps(null);
  return r;
}
const OV = { ok: true, sections: [{ id: 'backup', title: 'Backup', state: 'ready', summary: { simple: 'Backed up', pro: 'Backed up' },
  items: [{ id: 'backup', kind: 'backup', state: 'ready', title: 'Backup', summary: { simple: 'Last backup 2 min ago', pro: 'x' } }] }] };
const drill = (rows, pro = false) => P.sectionBodyHtml(OV, { pro, view: { section: 'backup', kind: 'item', item: 'backup',
  drill: drillOf(rows, pro), outcome: null } }, 'backup');
// drillModel is what wire.js renders the item through.
const IT = await import('../src/public/next/views/setup/items.js');
function drillOf(rows, pro) { return IT.drillModel({ ok: true, id: 'backup', kind: 'backup', title: { simple: 'Backup', pro: 'Backup' }, rows, actions: [] }, { pro }); }

section('§1 the server row');
{
  const on = await rowFor({ on: true, state: 'ok' });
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
  ok(offPress.length === 1 && offPress[0] === 'src/public/next/views/setup/page.js', 'one “Turn off” press, drawn in one place (Setup’s item rows)', offPress);
}

console.log(`\ntest-lane-switch: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
