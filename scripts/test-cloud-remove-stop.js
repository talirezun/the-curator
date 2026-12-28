#!/usr/bin/env node
/**
 * test-cloud-remove-stop.js: Setup › Claude & ChatGPT › Remove stops while saves wait (picture D, order F7). Offline, invented data.
 *   §1 nothing waits   §2 saves wait   §3 what is not known   §4 refused by the press itself   §5 without a kept token
 *   §6 no way past it that was not read
 * The expensive mistake: a server deleted while the only copy of a text stands there, by a press that did not say so.
 */
import { existsSync } from 'node:fs';
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
process.on('unhandledRejection', (err) => { ok(false, 'nothing failed unheard', String(err && err.stack).slice(0, 500)); });
if (!existsSync(new URL('../src/public/next/views/setup/flows/phone-stop.js', import.meta.url))) { ok(false, 'src/public/next/views/setup/flows/phone-stop.js is there'); done(); }
const PF = await import('../src/public/next/views/setup/flows/phone.js');
const { world, SAVES, on, tick } = await import('./test-helpers/cloud-setup-flow.mjs');
const say = (over) => ({ ...SAVES, ...over }); const no = (code, words, fix, more = {}) => ({ ok: false, code, words, fix, ...more });
const NONE = say({ waiting: 0, recording: on(false) }), R = '/api/cloud/remove', S = '/api/cloud/saves';
const SILENT = no('saves-silent', 'Your server did not answer, so nobody can say how many saves are waiting there.', 'Check this computer’s internet connection and try again.', { waiting: 7 });
const WAIT = (n, more = {}) => no('saves-wait', 'Saves from Claude or ChatGPT are still waiting on your server, and nothing was deleted. Saving is off now, so no more come in.', 'Press Back up now, then press “Remove” again.', { waiting: n, heldBy: null, ...more });
const NOKEY = no('saves-no-key', 'This computer cannot see whether saves are waiting on your server.', 'Press “Update” here first.');
const GONE = { ok: true, effects: ['server', 'storage', 'branch', 'local'].map((id) => ({ id, done: true })), byHand: [] };
const all = [];
/** The page is open, then Remove… is pressed; `saves` is what the server says to that second question. */
const remove = async (saves, o = {}) => { const { answers = {}, ...rest } = o; const w = world(PF, { ...rest, answers: { [S]: (_b, n) => (n === 1 ? SAVES : typeof saves === 'function' ? saves(n) : saves), [R]: GONE, ...answers } }); all.push(w); await w.open(); await w.press('su-ph-remove'); return w; };
const red = (w) => /id="su-ph-remove-go"/.test(w.html().replace(/<div hidden>[\s\S]*?<\/ol><\/div>/g, ''));
const TOKEN = ['cfT', 'oken', 'Q'.repeat(12), 'w9', 'Z'.repeat(22)].join('');

section('§1 nothing waits: as ever');
{
  let w = await remove(NONE); ok(w.count(S) === 2 && /fresh=1/.test(w.last(S).url), 'the server is asked when Remove is opened, now', w.sent.map((s) => s.url));
  ok(red(w) && /Remove Claude & ChatGPT/.test(w.text()) && !/kit-notice/.test(w.html()) && w.focus === 'su-ph-remove-go' && w.count(R) === 0, 'the page of today with its red button');
  await w.press('su-ph-remove-go'); ok(JSON.stringify(w.last(R).body) === '{}' && /is deleted/.test(w.text()), 'the press carries no yes for a loss', w.last(R));
  w = await remove(no('saves-older', 'x', 'y')); ok(red(w), 'a server from before keeps nothing: as ever');
  let answer; w = world(PF, { answers: { [S]: (_b, n) => (n === 1 ? NONE : new Promise((r) => { answer = r; })), [R]: GONE } }); all.push(w); await w.open(); await w.press('su-ph-remove', false); await tick();
  ok(!red(w) && /Asking your server whether saves wait/.test(w.text()), 'not answered yet: no red button, also when it said “none” a moment ago');
  await PF.flow.press('ph-remove-go', null, w.st, w.api); await PF.flow.press('ph-lose', null, w.st, w.api); ok(w.count(R) === 0, 'and a press that comes all the same sends nothing');
  answer(NONE); await w.running; await tick(); ok(red(w), 'answered: there it is');
}

section('§2 saves wait');
{
  let w = await remove(say({}));
  ok(!red(w) && /7 saves are only on your server Bring them home first: press Back up now, then come back here\. Open Backup Remove and lose 7 saves$/.test(w.text()), 'the stop of the picture, in place of the red button', w.text().slice(-260));
  ok(/kit-notice-attention/.test(w.html()) && /class="[^"]*btn-primary[^"]*"[^>]*id="su-ph-stop-backup"/.test(w.html()) && /class="[^"]*btn-danger[^"]*"[^>]*id="su-ph-lose"/.test(w.html()) && !/btn-danger-solid/.test(w.html()), 'Open Backup first, the loss as an outline');
  ok(w.focus === 'su-ph-stop-backup' && /will be deleted/.test(w.text()), 'the focus is on Open Backup; what Remove does stands there as before');
  await w.press('su-ph-stop-backup'); ok(w.pages.join() === 'backup' && w.count(R) === 0, 'which opens the Backup page', w.pages);
  await w.press('su-ph-lose'); ok(w.count(R) === 1 && JSON.stringify(w.last(R).body) === '{"lose":7}' && /is deleted/.test(w.text()), 'the way past it: one press, with the number that was read', w.last(R));
  w = await remove(say({ waiting: 1 })); ok(/1 save is only on your server Bring it home first/.test(w.text()) && /Remove and lose 1 save$/.test(w.text()), 'one save', w.text().slice(-200));
  w = await remove(say({ heldBy: 'beef01', heldByName: 'Laptop' })); ok(/7 saves are only on your server Laptop fetched some\. They are not in your backup yet\. Open The Curator there and press Back up now, then try again\. Try again Remove and lose 7 saves$/.test(w.text()) && !/Open Backup/.test(w.text()), 'another computer has them: go there, not to Backup here', w.text().slice(-260));
  w.answers[S] = NONE; await w.press('su-ph-stop-again'); ok(red(w) && !/kit-notice/.test(w.html()), 'Try again asks again: they came home, the red button is there');
}

section('§3 what is not known');
{
  let w = await remove(SILENT);
  ok(!red(w) && /kit-notice-error/.test(w.html()) && /Your server did not answer Nobody can say how many saves wait there\. When last asked: 7\. Try again Remove and lose what waits$/.test(w.text()), 'silent: the red stop of the picture', w.text().slice(-260));
  ok(w.focus === 'su-ph-stop-again', 'the focus is on Try again'); await w.press('su-ph-lose'); ok(JSON.stringify(w.last(R).body) === '{"lose":"unknown"}', 'unknown goes along when the server is silent', w.last(R));
  w = await remove({ ...SILENT, waiting: null }); ok(!/When last asked|\b0\b/.test(w.text().split('Nobody can say')[1]) , 'never asked before: no number is said'); await w.press('su-ph-lose'); ok(JSON.stringify(w.last(R).body) === '{"lose":"unknown"}', 'unknown goes along when never asked before', w.last(R));
  for (const bad of [{ waiting: null }, { waiting: '0' }, { recording: null }, { waiting: -1 }]) { w = await remove(say(bad)); ok(!red(w) && /kit-notice-error/.test(w.html()), 'an answer nobody can read is no “nothing waits”', bad); }
  w = await remove(null); ok(!red(w) && /The Curator did not answer/.test(w.text()) && !/su-ph-lose/.test(w.html()) && /su-ph-stop-again/.test(w.html()), 'The Curator itself is silent: only Try again', w.text().slice(-200));
  w = await remove(NOKEY); ok(!red(w) && /This computer cannot see whether saves wait/.test(w.text()) && /Show codes here instead Remove and lose what waits$/.test(w.text()), 'no key here: get it, or the second press', w.text().slice(-260));
  await w.press('su-ph-lose'); ok(JSON.stringify(w.last(R).body) === '{"lose":"unknown"}', 'nobody is kept from removing their own server for ever', w.last(R));
  w = await remove(NOKEY); await w.press('su-ph-stop-key'); ok(w.st.page === 'update' && /Show codes here/.test(w.text()) && w.count(R) === 0, 'and the other button gets the key');
  w = await remove(NOKEY, { status: { updateAvailable: true } }); ok(/Update my server Remove and lose what waits$/.test(w.text()), 'an older server: Update is that button', w.text().slice(-120));
  const wakes = new Date(); wakes.setHours(1, 0, 0, 0);
  w = await remove(no('store-asleep', 'Your server has used up today’s free limit.', 'Nothing is lost. Try again after it wakes up.', { wakesAt: wakes.toISOString() })); ok(!red(w) && /It wakes at 01:00\. Try again$/.test(w.text()) && (w.text().match(/asleep/gi) || []).length === 1 && !/su-ph-lose/.test(w.html()), 'asleep: it wakes by itself, says asleep once, and has no way past it', w.text().slice(-200));
  w = await remove(no('switching', 'Your new server was sent, and Cloudflare has not switched over to it yet.', 'Nothing is wrong: this can take a few more minutes.')); ok(!red(w) && /has not switched over/.test(w.text()) && /su-ph-stop-again/.test(w.html()), 'just updated: said, and not “it is broken”', w.text().slice(-260));
  await w.press('su-ph-lose'); ok(JSON.stringify(w.last(R).body) === '{"lose":"unknown"}', 'switching sends unknown on explicit loss', w.last(R));
}

section('§4 refused by the press itself');
{
  let w = await remove(NONE, { answers: { [R]: (_b, n) => (n === 1 ? WAIT(2) : n === 2 ? WAIT(3) : GONE) } }); await w.press('su-ph-remove-go');
  ok(!red(w) && /2 saves are only on your server/.test(w.text()) && /nothing was deleted\. Saving is off now/.test(w.text()) && /Remove and lose 2 saves/.test(w.text()), 'two came after the question: the stop, with the server’s own sentence', w.text().slice(-420));
  ok(w.focus === 'su-ph-stop-backup', 'the focus is not on the loss: a second Enter must delete nothing', w.focus);
  await w.press('su-ph-lose'); ok(JSON.stringify(w.last(R).body) === '{"lose":2}' && /3 saves are only on your server/.test(w.text()) && /Remove and lose 3 saves/.test(w.text()), 'one more came: he is asked again, with the new number', w.text().slice(-200));
  await w.press('su-ph-lose'); ok(JSON.stringify(w.last(R).body) === '{"lose":3}' && w.count(R) === 3, 'and only that yes counts');
  w = await remove(NONE, { answers: { [R]: WAIT(2, { heldBy: 'beef01', heldByName: 'Laptop' }) } }); await w.press('su-ph-remove-go'); ok(/2 saves are only on your server Laptop fetched some\./.test(w.text()) && /off now/.test(w.text()), 'held by another computer: its name, and that saving is off', w.text().slice(-260));
  w = await remove(NONE, { answers: { [R]: SILENT } }); await w.press('su-ph-remove-go'); ok(!red(w) && /Your server did not answer/.test(w.text()) && w.focus === 'su-ph-stop-again', 'silent now: the same stop as from the question', w.focus);
  // Back: a stopped Remove has switched saving off, and the page must not show it on.
  w = await remove((n) => (n === 2 ? say({ waiting: 0, recording: on(true) }) : say({ waiting: 2, recording: on(false) })), { answers: { [R]: WAIT(2) } }); await w.press('su-ph-remove-go'); await PF.flow.press('ph-keep', null, w.st, w.api); await tick();
  ok(w.count(S) === 3 && w.sw('claude') === false && /^2 saves/.test(w.row('Waiting')), 'back on the page the switches are asked for again: off', [w.count(S), w.sw('claude')]);
  w = await remove(say({})); await PF.flow.press('ph-keep', null, w.st, w.api); await tick(); ok(w.count(S) === 2 && w.sw('claude') === true, 'nothing pressed: Back asks nothing more');
  for (const [what, a, re] of [['busy', no('busy', 'Claude & ChatGPT is already working on something.', 'Wait until it has finished.'), /already working/], ['settings file', no('config_unreadable', 'Your settings file could not be read, so nothing was saved.', 'Fix the file.'), /settings file could not be read/]]) { w = await remove(NONE, { answers: { [R]: a } }); await w.press('su-ph-remove-go'); ok(red(w) && re.test(w.text()), what + ': said above the button, as today', w.text().slice(-260)); }
  w = await remove(say({}), { answers: { [R]: (_b, n) => (n === 1 ? { ok: false, code: 'remove-partial', words: 'Some parts could not be removed yet.', fix: 'Press again.', effects: [{ id: 'server', done: false }] } : GONE) } }); await w.press('su-ph-lose'); await w.press('su-ph-remove-go'); ok(w.count(R) === 2 && JSON.stringify(w.last(R).body) === '{"lose":7}', 'half done and pressed again: his yes to the seven still counts', w.last(R));
}

section('§5 without a kept token');
{
  const o = { status: { tokenKept: null } };
  let w = await remove(NONE, o); ok(/su-ph-cf-token/.test(w.html()) && red(w) && w.focus === 'su-ph-cf-create' && !/lose/i.test(w.text()), 'nothing waits: the steps for a token, as ever');
  w = await remove(say({}), o); ok(!/su-ph-cf-token/.test(w.html()) && /Remove and lose 7 saves/.test(w.text()), 'saves wait: the stop first, no token is asked for');
  await w.press('su-ph-lose'); ok(w.count(R) === 0 && /su-ph-cf-token/.test(w.html()) && /when you press Remove and lose 7 saves/.test(w.text()) && w.focus === 'su-ph-cf-create', 'then the steps, and the button still names the loss', w.text().slice(-260));
  w.token = TOKEN; w.st.cfShape = true; await w.press('su-ph-remove-go'); ok(JSON.stringify(w.last(R).body) === JSON.stringify({ token: TOKEN, lose: 7 }), 'token and number go together');
  w = await remove(NONE, { ...o, answers: { [R]: (_b, n) => (n === 1 ? WAIT(2) : GONE) } }); w.token = TOKEN; w.st.cfShape = true; await w.press('su-ph-remove-go');
  ok(w.token === TOKEN && /<div hidden>[\s\S]*su-ph-cf-token/.test(w.html()) && /Remove and lose 2 saves/.test(w.text()) && !w.html().includes(TOKEN), 'stopped after the paste: the token stays in its hidden field, and nowhere in the page');
  await w.press('su-ph-lose'); ok(w.count(R) === 2 && w.last(R).body.token === TOKEN && w.last(R).body.lose === 2, 'so the second press needs no new one', w.last(R).body.lose);
}

section('§6 no way past it that was not read');
{
  let w = await remove(say({})); await PF.flow.press('ph-remove-go', null, w.st, w.api); ok(w.count(R) === 0, 'the plain Remove does nothing while the stop stands');
  await PF.flow.press('ph-keep', null, w.st, w.api); await w.press('su-ph-remove'); await PF.flow.press('ph-remove-go', null, w.st, w.api); ok(w.count(R) === 0 && /7 saves are only/.test(w.text()), 'left and opened again: asked and stopped again');
  w = await remove(say({}), { status: { tokenKept: null } }); await w.press('su-ph-lose'); await PF.flow.press('ph-keep', null, w.st, w.api); w.answers[S] = NONE; await w.press('su-ph-remove'); w.token = TOKEN; w.st.cfShape = true; await w.press('su-ph-remove-go'); ok(JSON.stringify(w.last(R).body) === JSON.stringify({ token: TOKEN }), 'a yes that was not used is forgotten with Back', Object.keys(w.last(R)?.body || {}));
  let answer; w = await remove(say({}), { answers: { [R]: () => new Promise((r) => { answer = r; }) } }); await w.press('su-ph-lose', false); await tick(); await PF.flow.press('ph-lose', null, w.st, w.api); await tick(); ok(w.count(R) === 1, 'pressed twice: sent once'); answer(GONE); await w.running;
  const faults = all.flatMap((x) => x.faults); ok(faults.length === 0, 'on no screen of this suite do two controls do the same', faults.slice(0, 3));
}
done();
