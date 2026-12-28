#!/usr/bin/env node
/**
 * test-cloud-remove-late.js: Setup › Claude & ChatGPT › Remove repairs beside the switches. Offline, invented data.
 *   §1 switch press ignored on Remove or while busy   §2 saves forgotten after Remove   §3 stop drawn after half-done Remove
 */
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
process.on('unhandledRejection', (err) => { ok(false, 'nothing failed unheard', String(err && err.stack).slice(0, 500)); });
const PF = await import('../src/public/next/views/setup/flows/phone.js');
const { world, SAVES, on, tick } = await import('./test-helpers/cloud-setup-flow.mjs');
const say = (over) => ({ ...SAVES, ...over }); const no = (code, words, fix, more = {}) => ({ ok: false, code, words, fix, ...more });
const NONE = say({ waiting: 0, recording: on(false) }), R = '/api/cloud/remove', S = '/api/cloud/saves', REC = '/api/cloud/recording';
const WAIT = (n) => no('saves-wait', 'Saves from Claude or ChatGPT are still waiting on your server, and nothing was deleted. Saving is off now, so no more come in.', 'Press Back up now, then press “Remove” again.', { waiting: n, heldBy: null });
const SILENT = no('saves-silent', 'Your server did not answer, so nobody can say how many saves are waiting there.', 'Check this computer’s internet connection and try again.', { waiting: 7 });
const NOKEY = no('saves-no-key', 'This computer cannot see whether saves are waiting on your server.', 'Press “Update” here first.');
const ASLEEP = no('store-asleep', 'Your server has used up today’s free limit.', 'Nothing is lost. Try again after it wakes up.', { wakesAt: '2026-12-27T00:00:00.000Z' });
const SWITCH = no('switching', 'Your new server was sent, and Cloudflare has not switched over to it yet.', 'Nothing is wrong: this can take a few more minutes.');
const PARTIAL = { ok: false, code: 'remove-partial', words: 'Some parts could not be removed yet.', fix: 'Press again.', effects: [{ id: 'server', done: false }] };
const LEFT = { ok: false, code: 'remove-partial', words: 'Your server is deleted, but the hidden index branch on GitHub is not deleted yet.', fix: 'Press again.', left: ['branch'], effects: [{ id: 'server', done: true }, { id: 'branch', done: false }] };
const GONE = { ok: true, effects: ['server', 'storage', 'branch', 'local'].map((id) => ({ id, done: true })), byHand: [] };
const TOKEN = ['cfT', 'oken', 'Q'.repeat(12), 'w9', 'Z'.repeat(22)].join('');
const red = (w) => /id="su-ph-remove-go"/.test(w.html().replace(/<div hidden>[\s\S]*?<\/ol><\/div>/g, ''));
const all = [];
const remove = async (saves, o = {}) => { const { answers = {}, ...rest } = o; const w = world(PF, { ...rest, answers: { [S]: (_b, n) => (n === 1 ? SAVES : typeof saves === 'function' ? saves(n) : saves), [R]: GONE, ...answers } }); all.push(w); await w.open(); await w.press('su-ph-remove'); return w; };

section('§1 switch press ignored on Remove or while busy');
{
  let w = await remove(NONE, { answers: { ['PUT ' + REC]: { ok: true, recording: on(true) } } });
  await PF.flow.press('ph-may', { getAttribute: () => 'claude' }, w.st, w.api);
  ok(w.count(REC) === 0 && w.count('/api/computers') === 0, 'ph-may sends nothing while the Remove page stands', w.sent.map((s) => s.p));
  w.st.savesAsk = { app: 'claude', others: [] }; await PF.flow.press('ph-may-go', null, w.st, w.api);
  ok(w.count(REC) === 0, 'ph-may-go sends nothing while the Remove page stands');
  w = world(PF, { answers: { [S]: SAVES, ['PUT ' + REC]: { ok: true, recording: on(false) } } }); all.push(w); await w.open();
  w.st.busy = true; await PF.flow.press('ph-may', { getAttribute: () => 'claude' }, w.st, w.api);
  w.st.savesAsk = { app: 'claude', others: [] }; await PF.flow.press('ph-may-go', null, w.st, w.api);
  ok(w.count(REC) === 0, 'ph-may and ph-may-go send nothing while st.busy');
  w.st.busy = false; w.st.savesAsk = null; await w.press('su-ph-may-claude');
  ok(w.count(REC) === 1, 'control: idle on the main page sends the switch press');
  await PF.flow.press('ph-lose', null, w.st, w.api); await PF.flow.press('ph-remove-go', null, w.st, w.api);
  ok(w.count(R) === 0, 'ph-lose and ph-remove-go send nothing unless the Remove page stands');
  let answer;
  w = world(PF, { status: { recorded: false }, answers: { [S]: NONE, '/api/computers': () => new Promise((r) => { answer = r; }), ['PUT ' + REC]: { ok: true, recording: on(true) } } });
  all.push(w); await w.open(); await w.press('su-ph-may-claude', false); await tick();
  w.st.busy = true; answer({ ok: true, others: [] }); await w.running; await tick();
  ok(w.count(REC) === 0, 'a late /api/computers answer while st.busy sends no recording press');
}

section('§2 st.saves forgotten after a finished Remove');
{
  let w = await remove(NONE); await w.press('su-ph-remove-go');
  ok(w.st.saves === null && w.st.lose === null && w.st.stopSaid === false, 'finished Remove forgets st.saves and st.lose', { saves: w.st.saves, lose: w.st.lose });
  w = await remove(say({})); await w.press('su-ph-lose');
  ok(w.st.saves === null && w.st.lose === null, 'finished Remove after ph-lose forgets st.saves and st.lose');
  w = await remove(NONE, { answers: { [R]: (_b, n) => (n === 1 ? LEFT : GONE) } });
  await w.press('su-ph-remove-go'); await w.press('su-ph-remove-rest');
  ok(w.st.saves === null && w.st.lose === null, 'finished ph-remove-rest forgets st.saves and st.lose');
  w = await remove((n) => (n === 2 ? say({ waiting: 0, recording: on(true) }) : say({ waiting: 2, recording: on(false) })), { answers: { [R]: WAIT(2) } });
  await w.press('su-ph-remove-go'); await PF.flow.press('ph-keep', null, w.st, w.api); await tick();
  ok(w.count(S) === 3 && w.sw('claude') === false, 'refused Remove then Back re-asks and shows saving off', [w.count(S), w.sw('claude')]);
}

section('§3 refusal after a half-done Remove draws the stop');
{
  let w = await remove(NONE, { answers: { [R]: (_b, n) => (n === 1 ? PARTIAL : n === 2 ? WAIT(2) : GONE) } });
  await w.press('su-ph-remove-go');
  ok(red(w) && /Remove again/.test(w.text()), 'half-done removal that is not refused still shows Remove again');
  await w.press('su-ph-remove-go');
  ok(!red(w) && /2 saves are only on your server/.test(w.text()) && /Remove and lose 2 saves/.test(w.text()), 'saves-wait after half-done draws the stop', w.text().slice(-260));
  ok(w.focus === 'su-ph-stop-backup', 'focus goes to Open Backup, never to the loss', w.focus);
  await PF.flow.press('ph-remove-go', null, w.st, w.api);
  ok(w.count(R) === 2, 'plain ph-remove-go sends nothing while that stop stands');
  await w.press('su-ph-lose');
  ok(w.count(R) === 3 && JSON.stringify(w.last(R).body) === '{"lose":2}' && /is deleted/.test(w.text()), 'way past names the loss and sends lose', w.last(R));

  for (const [label, ref, re, focus, lose] of [
    ['saves-silent', SILENT, /Your server did not answer/, 'su-ph-stop-again', 'unknown'],
    ['saves-no-key', NOKEY, /cannot see whether saves wait/, 'su-ph-stop-key', 'unknown'],
    ['store-asleep', ASLEEP, /Your server is asleep/, 'su-ph-stop-again', null],
    ['switching', SWITCH, /not reached yet/, 'su-ph-stop-again', 'unknown'],
  ]) {
    w = await remove(NONE, { answers: { [R]: (_b, n) => (n === 1 ? PARTIAL : n === 2 ? ref : GONE) } });
    await w.press('su-ph-remove-go'); await w.press('su-ph-remove-go');
    ok(!red(w) && re.test(w.text()) && w.focus === focus, label + ' after half-done draws the stop with safe focus', [w.focus, w.text().slice(-200)]);
    if (lose === null) ok(!/su-ph-lose/.test(w.html()), label + ' has no loss button');
    else { await w.press('su-ph-lose'); ok(w.count(R) === 3 && JSON.stringify(w.last(R).body) === JSON.stringify({ lose }), label + ' way past sends lose ' + lose, w.last(R)); }
  }

  w = await remove(NONE, { status: { tokenKept: null }, answers: { [R]: (_b, n) => (n === 1 ? PARTIAL : n === 2 ? WAIT(2) : GONE) } });
  w.token = TOKEN; w.st.cfShape = true; await w.press('su-ph-remove-go');
  w.token = TOKEN; w.st.cfShape = true; await w.press('su-ph-remove-go');
  ok(!red(w) && /Remove and lose 2 saves/.test(w.text()) && w.focus === 'su-ph-stop-backup', 'without kept token: stop drawn after half-done');
  await w.press('su-ph-lose');
  ok(w.count(R) === 3 && w.last(R).body.token === TOKEN && w.last(R).body.lose === 2, 'without kept token: kept pasted token and lose go together', w.last(R));
}

section('§4 non-stop refusal after ph-lose forgets yes and draws stop again');
{
  for (const [label, ans, re] of [
    ['offline', no('offline', 'Your computer appears to be offline.', 'Connect and try again.'), /appears to be offline/],
    ['cf-busy', no('cf-busy', 'Cloudflare is busy just now.', 'Try again in a minute.'), /Cloudflare is busy/],
    ['busy', no('busy', 'Claude & ChatGPT is already working on something.', 'Wait until it has finished.'), /already working/],
    ['settings file', no('config_unreadable', 'Your settings file could not be read, so nothing was saved.', 'Fix the file.'), /settings file could not be read/],
    ['no answer', null, /The Curator did not answer\. Nothing was changed\./],
  ]) {
    const w = await remove(say({}), { answers: { [R]: ans } });
    await w.press('su-ph-lose');
    ok(w.st.lose === null && !red(w) && re.test(w.text()) && /Remove and lose 7 saves/.test(w.text()) && w.focus === 'su-ph-stop-backup',
      label + ' after ph-lose forgets yes, shows refusal words and stop with safe focus', [w.st.lose, w.focus, w.text().slice(-240)]);
  }
  for (const [label, ans, re] of [
    ['keptEnded', { ok: false, code: 'cf-token-refused', keptEnded: true, words: 'Your kept Cloudflare token was refused.', fix: 'Create a new one.' }, /kept Cloudflare token was refused/],
    ['cf-none-kept', no('cf-none-kept', 'No Cloudflare token is kept on this computer.', 'Create a new one.'), /No Cloudflare token is kept/],
    ['cf-paste-needed', no('cf-paste-needed', 'Paste a Cloudflare token to remove this server.', 'Create one on Cloudflare.'), /Paste a Cloudflare token/],
  ]) {
    const w = await remove(say({}), { answers: { [R]: () => { if (ans.code !== 'cf-paste-needed') w.status.tokenKept = null; return ans; } } });
    await w.press('su-ph-lose');
    ok(w.st.lose === null && !red(w) && re.test(w.text()) && /Remove and lose 7 saves/.test(w.text()) && w.focus === 'su-ph-stop-backup',
      label + ' after ph-lose forgets yes, shows refusal words and stop with safe focus', [w.st.lose, w.focus, w.text().slice(-240)]);
  }
  {
    const w = await remove(NONE, { answers: { [R]: no('offline', 'Your computer appears to be offline.', 'Connect and try again.') } });
    await w.press('su-ph-remove-go');
    ok(red(w) && /appears to be offline/.test(w.text()) && w.focus === 'su-ph-remove-go', 'without a yes: refusal keeps red button and focus as today', w.focus);
  }
  {
    const w = await remove(say({}), { answers: { [R]: (_b, n) => (n === 1 ? PARTIAL : n === 2 ? no('offline', 'Your computer appears to be offline.', 'Connect and try again.') : GONE) } });
    await w.press('su-ph-lose');
    await w.press('su-ph-remove-go');
    ok(w.st.lose === 7 && red(w) && /Remove again/.test(w.text()) && /appears to be offline/.test(w.text()), 'half-done removal keeps yes across a later refusal', [w.st.lose, w.focus]);
    await w.press('su-ph-remove-go');
    ok(w.count(R) === 3 && JSON.stringify(w.last(R).body) === '{"lose":7}', 'half-done removal still sends lose on the next Remove again', w.last(R));
  }
}

section('§5 no Back, ph-keep or ph-remove while st.busy');
{
  let answer;
  const w = await remove(NONE, { answers: { [R]: () => new Promise((r) => { answer = r; }) } });
  await w.press('su-ph-remove-go', false); await tick();
  ok(w.st.busy === true && PF.flow.back(w.st) === null, 'back(st) is null while Remove is running', PF.flow.back(w.st));
  await PF.flow.press('ph-keep', null, w.st, w.api);
  ok(w.st.page === 'remove', 'ph-keep does nothing while st.busy', w.st.page);
  answer(GONE); await w.running; await tick();

  const w2 = world(PF, { answers: { [S]: NONE } }); all.push(w2); await w2.open();
  w2.st.busy = true;
  w2.st.page = 'update'; ok(PF.flow.back(w2.st) === null, 'back(st) is null on update while st.busy');
  w2.st.page = 'domains'; ok(PF.flow.back(w2.st) === null, 'back(st) is null on domains while st.busy');
  w2.st.page = null;
  await PF.flow.press('ph-remove', null, w2.st, w2.api); await tick();
  ok(w2.st.page === null && w2.count(S) === 1, 'ph-remove does nothing while st.busy', [w2.st.page, w2.count(S)]);
  w2.st.busy = false;
  await w2.press('su-ph-remove');
  ok(w2.st.page === 'remove' && PF.flow.back(w2.st) === 'ph-keep', 'control: idle ph-remove opens Remove and back(st) is ph-keep');
}

section('§6 pasted token cleared when field is drawn away');
{
  const w = await remove(NONE, { status: { tokenKept: null }, answers: { [R]: SILENT } });
  w.token = TOKEN; PF.flow.input({ id: PF.CF_FIELD, value: TOKEN }, w.st, w.api);
  await w.press('su-ph-remove-go');
  ok(w.token === TOKEN && /su-ph-stop-again/.test(w.html()), 'stop after paste keeps hidden token before Try again');
  w.answers[S] = NONE;
  await w.press('su-ph-stop-again');
  ok(w.token === '' && w.st.cfShape === null, 'Try again clears field and forgets shape', [w.token, w.st.cfShape]);
  ok((await w.press('su-ph-remove-go')) === false && w.count(R) === 1, 'red button is disabled over the empty field after Try again');

  const w2 = await remove(say({}), { status: { tokenKept: null }, answers: { [R]: no('offline', 'Your computer appears to be offline.', 'Connect and try again.') } });
  await w2.press('su-ph-lose');
  w2.token = TOKEN; PF.flow.input({ id: PF.CF_FIELD, value: TOKEN }, w2.st, w2.api);
  await w2.press('su-ph-remove-go');
  ok(w2.st.lose === null && w2.token === '' && w2.st.cfShape === null && w2.focus === 'su-ph-stop-backup', 'refusal after paste + ph-lose clears token and shape', [w2.st.lose, w2.token, w2.st.cfShape, w2.focus]);
  await w2.press('su-ph-lose');
  ok(w2.count(R) === 1 && (await w2.press('su-ph-remove-go')) === false, 'pressing ph-lose again sends nothing and shows disabled red button', w2.count(R));
}

section('§7 pasted token bound to the server it was pasted for');
{
  const w = await remove(NONE, { status: { tokenKept: null, worker: 'curator-old111' } });
  w.token = TOKEN; PF.flow.input({ id: PF.CF_FIELD, value: TOKEN }, w.st, w.api);
  w.st.status = { ...w.st.status, worker: 'curator-new222' };
  await w.press('su-ph-remove-go');
  ok(w.count(R) === 0 && w.token === '' && w.st.cfShape === null && w.focus === PF.CF_FIELD, 'ph-remove-go drops token when server changed', [w.count(R), w.token, w.st.cfShape, w.focus]);
  ok((await w.press('su-ph-remove-go')) === false, 'red button is disabled after token is dropped');

  const w2 = await remove(NONE, { status: { tokenKept: null, worker: 'curator-old111' }, answers: { [R]: WAIT(2) } });
  w2.token = TOKEN; PF.flow.input({ id: PF.CF_FIELD, value: TOKEN }, w2.st, w2.api);
  await w2.press('su-ph-remove-go');
  w2.st.status = { ...w2.st.status, worker: 'curator-new222' };
  await w2.press('su-ph-lose');
  ok(w2.count(R) === 1 && w2.token === '' && w2.st.cfShape === null && w2.focus === PF.CF_FIELD, 'ph-lose drops token when server changed and sends nothing', [w2.count(R), w2.token, w2.st.cfShape, w2.focus]);

  const w3 = await remove(NONE, { status: { tokenKept: null, worker: 'curator-old111' } });
  w3.token = TOKEN; PF.flow.input({ id: PF.CF_FIELD, value: TOKEN }, w3.st, w3.api);
  await w3.press('su-ph-remove-go');
  ok(w3.count(R) === 1 && w3.last(R).body.token === TOKEN, 'control: same server sends the pasted token');

  const w4 = await remove(NONE, { status: { tokenKept: null, worker: 'curator-old111' } });
  w4.token = TOKEN; w4.st.cfShape = true;
  w4.st.status = { ...w4.st.status, worker: 'curator-new222' };
  await w4.press('su-ph-remove-go');
  ok(w4.count(R) === 1 && w4.last(R).body.token === TOKEN, 'control: token set without input has no remembered server and still sends');

  const faults = all.flatMap((x) => x.faults);
  ok(faults.length === 0, 'no screen control faults on any screen', faults.slice(0, 3));
}
done();
