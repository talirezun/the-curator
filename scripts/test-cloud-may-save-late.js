#!/usr/bin/env node
/**
 * test-cloud-may-save-late.js: Setup › Claude & ChatGPT, late answers and asleep server on press. Offline, invented data.
 *   §1 Check again overtakes a press (normal and first switch-on)   §2 store-asleep on press   §3 flow left meanwhile
 */
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => log(`\n${t}`), done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
process.on('unhandledRejection', (err) => { ok(false, 'nothing failed unheard', String(err && err.stack).slice(0, 500)); });

const PF = await import('../src/public/next/views/setup/flows/phone.js');
const { world, SAVES, on, tick } = await import('./test-helpers/cloud-setup-flow.mjs');
const say = (over) => ({ ...SAVES, ...over });
const OFFLINE = { ok: false, code: 'offline', words: 'Your server did not answer.', fix: 'Try again.' };
const all = [];
const open = async (o) => {
  const w = world(PF, o), base = w.api.render;
  w.paints = 0; w.painted = '';
  w.api.render = () => { w.paints++; w.painted = w.html(); base(); };
  all.push(w); return w.open();
};

section('§1 Check again overtakes a press');
{
  let putDone, savesDone;
  const w = await open({ answers: { '/api/cloud/check': OFFLINE, '/api/cloud/saves': (_b, n) => (n === 1 ? SAVES : new Promise((r) => { savesDone = r; })), '/api/cloud/recording': () => new Promise((r) => { putDone = r; }) } });
  await w.press('su-ph-may-claude', false); await tick();
  ok(/aria-busy="true"/.test(w.painted), 'normal press starts busy');
  await w.press('su-ph-recheck');
  savesDone(SAVES); await tick();
  ok(/aria-busy="true"/.test(w.painted), 'still busy after Check again answers while press is out');
  const before = w.paints;
  putDone({ ok: true, recording: on(false) }); await w.running; await tick();
  ok(w.paints > before && !/aria-busy="true"|aria-disabled="true"/.test(w.painted), 'normal press: painted again with no switch busy', { before, after: w.paints });
  ok(w.sw('claude') === true && w.count('/api/cloud/saves') === 2, 'late press did not overwrite Check again or re-ask');
}
{
  let compDone, savesDone;
  const offSaves = say({ waiting: 0, recording: on(false) });
  const w = await open({ status: { recorded: false }, answers: { '/api/cloud/check': OFFLINE, '/api/cloud/saves': (_b, n) => (n === 1 ? offSaves : new Promise((r) => { savesDone = r; })), '/api/computers': () => new Promise((r) => { compDone = r; }) } });
  await w.press('su-ph-may-claude', false); await tick();
  ok(/aria-busy="true"/.test(w.painted), 'first switch-on starts busy while /api/computers is out');
  await w.press('su-ph-recheck');
  savesDone(offSaves); await tick();
  ok(/aria-busy="true"/.test(w.painted), 'still busy after Check again answers while /api/computers is out');
  const before = w.paints;
  compDone({ ok: true, others: [{ name: 'Laptop' }] }); await w.running; await tick();
  ok(w.paints > before && !/aria-busy="true"|aria-disabled="true"/.test(w.painted), 'first switch-on: painted again with no switch busy', { before, after: w.paints });
  ok(!/Update The Curator/.test(w.painted) && w.count('/api/cloud/recording') === 0, 'overtaken first switch-on opens no notice and sends nothing');
}

section('§2 store-asleep on press');
{
  const wakes = new Date(); wakes.setHours(2, 30, 0, 0);
  const asleep = { ok: false, code: 'store-asleep', words: 'Your server has used up today’s free limit and is asleep.', fix: 'Nothing is lost. Try again after it wakes up.', wakesAt: wakes.toISOString() };
  const w = await open({ answers: { '/api/cloud/recording': asleep } });
  await w.press('su-ph-may-chatgpt');
  ok(w.sw('claude') === null && w.sw('chatgpt') === null && !/aria-checked/.test(w.painted), 'asleep on press: no switch drawn on or off', w.row('May save'));
  ok(/^Not known .*asleep\. Nothing is lost\. It wakes at 02:30\.$/.test(w.row('May save')) && w.row('Waiting') === 'Not known', 'asleep on press: Not known with asleep words', [w.row('May save'), w.row('Waiting')]);
  ok(/id="su-ph-recheck"/.test(w.painted) && w.focus === 'su-ph-recheck', 'asleep on press: Check again is shown and focused', w.focus);
  ok(w.count('/api/cloud/saves') === 1, 'asleep on press: did not ask the server again');
}

section('§3 flow left meanwhile');
{
  let putDone;
  const w = await open({ answers: { '/api/cloud/recording': () => new Promise((r) => { putDone = r; }) } });
  await w.press('su-ph-may-claude', false); await tick();
  PF.flow.stop(w.st); w.gone = true; const before = w.paints;
  putDone({ ok: true, recording: on(false) }); await w.running; await tick();
  ok(w.paints === before, 'left during press: nothing is painted', { before, after: w.paints });
}
{
  let compDone;
  const w = await open({ status: { recorded: false }, answers: { '/api/cloud/saves': say({ waiting: 0, recording: on(false) }), '/api/computers': () => new Promise((r) => { compDone = r; }) } });
  await w.press('su-ph-may-claude', false); await tick();
  PF.flow.stop(w.st); w.gone = true; const before = w.paints;
  compDone({ ok: true, others: [{ name: 'Laptop' }] }); await w.running; await tick();
  ok(w.paints === before, 'left during first switch-on: nothing is painted', { before, after: w.paints });
}
section('§4 ph-up asks for saves when check is present and saves are empty');
{
  const w = await open();
  w.st.step = 4; w.st.saves = null;
  const before = w.count('/api/cloud/saves');
  await PF.flow.press('ph-up', null, w.st, w.api); await tick();
  ok(w.count('/api/cloud/saves') === before + 1 && w.sw('claude') === true && !/Asking your server/.test(w.row('May save') || ''),
    'ph-up with st.check and empty st.saves asks for saves instead of sticking on Asking your server…', [w.count('/api/cloud/saves'), w.row('May save')]);
  w.st.step = 4;
  await PF.flow.press('ph-up', null, w.st, w.api); await tick();
  ok(w.count('/api/cloud/saves') === before + 1, 'ph-up does not re-ask when st.saves is already present', w.count('/api/cloud/saves'));
}
const faults = all.flatMap((x) => x.faults);
ok(faults.length === 0, 'no screen control faults across all paints', faults.slice(0, 3));
done();
