#!/usr/bin/env node
/**
 * test-cloud-may-save.js: Setup › Claude & ChatGPT, the rows "May save" and "Waiting" (picture C, order F6). Offline, invented data.
 *   §1 both may save; one constant can hold ChatGPT back   §2 what the rows say   §3 what is not known   §4 a press
 *   §5 the question before the first one               §6 the untrue sentences are gone
 * The expensive mistake: a switch or a number on the screen that the server did not say.
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { removeOnExit } = createRequire(import.meta.url)('./test-helpers/own-temp.cjs');
let passed = 0, failed = 0; const log = console.log;
const ok = (c, name, detail) => { if (c) { passed++; log(`  ✓ ${name}`); } else { failed++; log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 700)}`}`); } };
const section = (t) => log(`\n${t}`);
const done = () => { log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.stack).slice(0, 500)); done(); });
process.on('unhandledRejection', (err) => { ok(false, 'nothing failed unheard', String(err && err.stack).slice(0, 500)); });
const T = removeOnExit(mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-may-'))); const D = path.join(T, 'domains');
for (const d of ['domains', 'user', 'logs']) mkdirSync(path.join(T, d));
Object.assign(process.env, { CURATOR_TEST_USER_DATA_DIR: path.join(T, 'user'), CURATOR_TEST_DOMAINS_DIR: D, CURATOR_TEST_LOG_FALLBACK_DIR: path.join(T, 'logs'), CURATOR_NO_OPEN: '1' });
(await import('../src/brain/config.js')).__setDomainsDirOverride(D);
const CD = await import('../src/brain/cloud-deploy.js'), CC = await import('../src/brain/cloud-config.js'), P = await import('../src/brain/paths.js');
if (typeof CD.CHATGPT_MAY_SAVE !== 'boolean') { ok(false, 'cloud-deploy.js exports the constant CHATGPT_MAY_SAVE'); done(); }
const PF = await import('../src/public/next/views/setup/flows/phone.js');
const { world, SAVES, CHECK, on, tick } = await import('./test-helpers/cloud-setup-flow.mjs');
const say = (over) => ({ ...SAVES, ...over }); const no = (code, words, fix, more = {}) => ({ ok: false, code, words, fix, ...more });
const at = (days, h, m) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, m, 0, 0); return d.toISOString(); };
const all = []; const open = async (o) => { const w = await world(PF, o).open(); all.push(w); return w; };

section('§1 both may save, and one constant can hold ChatGPT back');
{
  ok(CD.CHATGPT_MAY_SAVE === true, 'CHATGPT_MAY_SAVE is true: a real save from ChatGPT was seen');
  const W = 'curator-abc123', KEY = 'k'.repeat(43); let said = on(false), asked = [];
  const fetchImpl = async (u, i) => { const b = JSON.parse(i.body || '{}'); asked.push(b); Object.assign(said, b.recording || {}); return { status: 200, headers: new Headers(), json: async () => ({ ok: true, server: W, recording: { ...said }, saves: 0 }) }; };
  const put = (o) => CD.__setCloudDeployForTest({ fetchImpl, sleep: async () => {}, ...o }); put({ chatgptMaySave: false });
  CC.writeCloudSettings({ on: true, worker: W, subdomain: 'ana', accountId: 'a'.repeat(32), kvId: 'c'.repeat(32), domains: ['work'], deployedVersion: '6' });
  mkdirSync(path.dirname(P.getCloudAdminSecretPath()), { recursive: true }); writeFileSync(P.getCloudAdminSecretPath(), JSON.stringify({ v: 1, worker: W, secret: KEY }), { mode: 0o600 });
  ok(CD.cloudStatus().chatgptMaySave === false && CD.cloudStatus().recorded === false, 'the status says both: held back, and never switched on', CD.cloudStatus());
  let r = await CD.setRecording({ chatgpt: true });
  ok(r.ok === false && r.code === 'chatgpt-not-yet' && r.words && asked.length === 0, 'switching it on is refused here too, and the server is not asked', r);
  r = await CD.setRecording({ claude: true, chatgpt: true }); ok(r.code === 'chatgpt-not-yet' && asked.length === 0, 'also together with Claude', r);
  said = on(true, true); r = await CD.setRecording({ chatgpt: false }); ok(r.ok && r.recording.chatgpt === false && r.recording.claude === true, 'switching it OFF always works', r);
  ok(CD.cloudStatus().recorded === true, 'once a switch was on, the status says so');
  await CD.setRecording({ claude: false }); ok(CD.cloudStatus().recorded === true, 'and still after it went off again');
  put({}); r = await CD.setRecording({ chatgpt: true }); ok(r.ok && r.recording.chatgpt && CD.cloudStatus().chatgptMaySave === true, 'as shipped, with nothing set from outside, ChatGPT goes on', r);
  const route = readFileSync(new URL('../src/routes/cloud.js', import.meta.url), 'utf8'); ok(/'chatgpt-not-yet': 409/.test(route), 'the route has a status for it');
  CD.__setCloudDeployForTest(null);
}

section('§2 the rows');
{
  let w = await open({ answers: { '/api/cloud/saves': say({ oldest: at(1, 21, 34) }) } });
  ok(w.sw('claude') === true && w.sw('chatgpt') === false, 'two switches, as the server said', w.row('May save'));
  ok(/^Claude ChatGPT They add to brains you start there, and leave notes in your projects\. Brains made on your computer they can read, but not add to\. Your scheduled tasks can then save too\.$/.test(w.row('May save')), 'what it means', w.row('May save'));
  ok(w.row('Waiting') === '7 saves The oldest from yesterday 21:34. Back up now brings them home.', 'seven wait, the oldest from yesterday 21:34', w.row('Waiting'));
  const t = w.text(); ok(['Apps ', 'May save', 'Waiting', 'Reads'].map((x) => t.indexOf(x)).every((n, i, a) => n > 0 && (!i || n > a[i - 1])), 'the order: Apps, May save, Waiting, Reads');
  ok(/aria-label="Claude may save"/.test(w.html()) && /aria-label="ChatGPT may save"/.test(w.html()), 'each switch says what it is to a screen reader');
  ok(w.count('/api/cloud/saves') === 1 && /fresh=1/.test(w.last('/api/cloud/saves').url), 'the server was asked once, now, not from what was kept', w.sent.map((s) => s.url));
  for (let i = 0; i < 5; i++) w.api.render(); await tick(30); ok(w.count('/api/cloud/saves') === 1, 'painting asks nothing');
  w = await open({ answers: { '/api/cloud/saves': say({ waiting: 1, oldest: at(0, 8, 5) }) } }); ok(w.row('Waiting') === '1 save From today 08:05. Back up now brings it home.', 'one save', w.row('Waiting'));
  w = await open({ answers: { '/api/cloud/saves': say({ waiting: 2, oldest: null }) } }); ok(w.row('Waiting') === '2 saves Back up now brings them home.', 'no time known: none is said', w.row('Waiting'));
  w = await open({ answers: { '/api/cloud/saves': say({ waiting: 0 }) } }); ok(w.row('Waiting') === 'No saves', 'counted, and none', w.row('Waiting'));
  w = await open({ answers: { '/api/cloud/saves': say({ waiting: 0, recording: on(false) }) } }); ok(w.row('Waiting') === null && w.sw('claude') === false, 'both off and nothing waits: no row for it (the third picture)');
  w = await open({ answers: { '/api/cloud/saves': say({ waiting: 3, recording: on(false) }) } }); ok(/^3 saves/.test(w.row('Waiting')), 'both off and three wait: said all the same', w.row('Waiting'));
  w = await open({ answers: { '/api/cloud/saves': say({ heldBy: 'beef01', heldByName: 'Laptop' }) } }); ok(w.row('Waiting') === '7 saves Laptop fetched some. Open The Curator there and press Back up now.', 'another computer has them: Back up now here would not bring them', w.row('Waiting'));
  w = await open({ answers: { '/api/cloud/saves': say({ heldBy: 'beef01', heldByName: null }) } }); ok(/^7 saves Another computer fetched some/.test(w.row('Waiting')), 'and without a name', w.row('Waiting'));
  w = await open({ answers: { '/api/cloud/saves': say({ heldBy: 'beef01', heldByName: '<img src=x>' }) } }); ok(!/<img/.test(w.html()), 'a name from another computer is text, never markup');
  // An app that was signed in before its switch went on keeps its old list of tools: a short row, and its button opens the steps.
  const IN = { signedInAt: '2026-12-20T10:00:00Z' }, both = { ...CHECK, apps: { claude: IN, chatgpt: IN } }, reload = (recording, check) => open({ answers: { '/api/cloud/saves': say({ recording }), '/api/cloud/check': check, '/api/cloud/pairing-code': { ok: true, code: '48217730', expiresAt: null } } });
  const CLAUDE = 'Claude 1 On claude.ai open Settings › Connectors › My Curator Cloud MCP 2 Press Disconnect, then Connect 3 Type the new code it asks for Show a code 4 Start a new chat';
  const CHATGPT = 'ChatGPT 1 On chatgpt.com open My Curator Cloud MCP 2 Press Settings › Manage app › Refresh tools 3 Start a new chat';
  w = await reload(on(true, true), both); ok(w.row('Read-only?') === 'If an app still says so, it needs the new tools once. Show me how', 'both on and signed in: the short row, word for word', w.row('Read-only?'));
  await w.press('su-ph-tools'); ok(w.text() === CLAUDE + ' ' + CHATGPT && w.focus === 'su-title', 'Show me how: Claude’s steps, then ChatGPT’s, and nothing else', w.text());
  ok((w.html().match(/data-su-act="ph-pair"/g) || []).length === 1, 'one Show a code on the screen');
  await w.press('su-ph-pair'); ok(/Type the new code it asks for Show a new code Pairing code: 4821 7730 .*4 Start a new chat/.test(w.text()) && w.focus === 'su-ph-pair', 'the code opens under its button, inside the step', w.text());
  w.st.check = { ...both, apps: { claude: null, chatgpt: IN } }; ok(/^Claude 1/.test(w.text()), 'Claude is signed out by its own second step: its steps stay');
  const back = async () => { const a = PF.flow.back(w.st); await PF.flow.press(a, null, w.st, w.api); return a; };
  ok(await back() === 'ph-keep' && w.st.page === null && w.focus === 'su-ph-tools' && /4821 7730/.test(w.text()), 'Back: the row again, the focus on its button, the code still there', w.focus);
  w = await reload(on(true, false), both); await w.press('su-ph-tools'); ok(w.text() === CLAUDE, 'only the app whose switch is on', w.text());
  w.st.check = { ...both, apps: { claude: null, chatgpt: null } }; await back(); ok(w.row('Read-only?') === null && w.focus === 'su-title', 'Back when the row has gone: the focus is on the title', w.focus);
  w = await reload(on(false, true), both); await w.press('su-ph-tools'); ok(w.text() === CHATGPT && !/ph-pair/.test(w.html()), 'and the other way round: no code, ChatGPT asks for none', w.text());
  for (const [what, r, c] of [['no switch on', on(false), both], ['not signed in yet: it will read the new list when it is added', on(true, true), { ...CHECK, apps: { claude: null, chatgpt: null } }], ['the server did not say who is signed in', on(true), no('offline', 'Your server did not answer.', 'Try again.')]]) {
    w = await reload(r, c); ok(w.row('Read-only?') === null && !/su-ph-tools/.test(w.html()), what + ': no row');
  }
  w = await open({ status: { chatgptMaySave: false } });
  ok(w.sw('claude') === true && w.sw('chatgpt') === null
    && w.row('May save') === 'Claude Claude adds to brains you start there, and leaves notes in your projects. Brains made on your computer it can read, but not add to. Your scheduled tasks can then save too. ChatGPT can only read for now.'
    && w.html().includes('<small>Claude adds to brains you start there, and leaves notes in your projects. Brains made on your computer it can read, but not add to. Your scheduled tasks can then save too.</small><small>ChatGPT can only read for now.</small>'),
    'held back: no switch for ChatGPT, both small lines name Claude and ChatGPT', w.row('May save'));
  w = await open({ status: { chatgptMaySave: false }, answers: { '/api/cloud/saves': say({ recording: on(true, true) }) } });
  ok(w.sw('chatgpt') === true && !/only read for now/.test(w.text()) && /They add to brains you start there/.test(w.row('May save')), 'held back, but on at the server already: shown as it is, to be switched off');
}

section('§2b Sign out every app, and Back after Show codes here instead');
{
  const IN = { signedInAt: '2026-12-20T10:00:00Z' }, both = { ...CHECK, apps: { claude: IN, chatgpt: IN } }, row = (w) => (w.html().match(/<button[^>]*id="su-ph-tools"[^>]*>/) || [''])[0];
  let answer;
  let w = await open({ answers: { '/api/cloud/saves': say({ recording: on(true, true) }), '/api/cloud/check': both, '/api/cloud/sign-out-all': () => new Promise((r) => { answer = r; }) } });
  ok(row(w) !== '' && !/\sdisabled\b/.test(row(w)), 'before: Show me how can be pressed', row(w));
  await w.press('su-ph-signout', false); await tick(); ok(/\sdisabled\b/.test(row(w)) && !(await w.press('su-ph-tools')), 'while Sign out every app runs, Show me how is held like its neighbours', row(w));
  answer({ ok: true, signedOut: 2 }); await w.running; await tick(); ok(w.row('Read-only?') === null && row(w) === '' && w.focus === 'su-ph-signout', 'signed out everywhere: the row Read-only? goes', w.row('Read-only?'));
  w = await open({ answers: { '/api/cloud/saves': say({ recording: on(true, true) }), '/api/cloud/check': both, '/api/cloud/sign-out-all': no('offline', 'Your server did not answer.', 'Try again.') } });
  await w.press('su-ph-signout'); ok(row(w) !== '' && !/\sdisabled\b/.test(row(w)), 'a sign-out that failed leaves the row, to be pressed', row(w));
  let moved = false;
  const noKey = no('no-admin', 'Another computer shows the codes.', 'Do it there.');
  w = await open({ status: { adminHere: false, tokenKept: { since: '2026-12-20T10:00:00Z' } }, answers: { '/api/cloud/check': () => (moved ? both : noKey), '/api/cloud/saves': say({ recording: on(true, true) }), '/api/cloud/update': () => { moved = true; return { ok: true }; } } });
  await w.press('su-ph-move'); await w.press('su-ph-update-go');
  ok(w.st.page === null && row(w) !== '', 'Show codes here instead has worked, and the row is there', w.st.page);
  await w.press('su-ph-tools'); await PF.flow.press(PF.flow.back(w.st), null, w.st, w.api); ok(w.st.page === null && w.focus === 'su-ph-tools', 'Back from Show me how after it: the focus on its button', w.focus);
}

section('§3 what is not known');
{
  const LEAKS = /\b0 saves|No saves|aria-checked/;
  let w = world(PF, { answers: { '/api/cloud/saves': () => new Promise(() => {}) } }); all.push(w); await PF.flow.load(w.st, w.api); await tick();
  ok(/^Asking your server/.test(w.row('May save')) && !LEAKS.test(w.html()) && /su-ph-pair/.test(w.html()), 'not answered yet: it says so, and holds nothing else of the page up', w.row('May save'));
  const silent = no('saves-silent', 'Your server did not answer, so nobody can say how many saves are waiting there.', 'Check this computer’s internet connection and try again.', { waiting: 7 });
  w = await open({ answers: { '/api/cloud/saves': silent } });
  ok(/^Not known Your server did not answer/.test(w.row('May save')) && w.row('Waiting') === 'Not known When last asked: 7.' && !LEAKS.test(w.html()), 'silent: not known, with the last number as the last number', [w.row('May save'), w.row('Waiting')]);
  ok(/id="su-ph-recheck"/.test(w.html()), 'and Check again is there');
  w.answers['/api/cloud/saves'] = say({ waiting: 2 }); await w.press('su-ph-recheck'); ok(w.sw('claude') === true && /^2 saves/.test(w.row('Waiting')), 'which asks for the saves too', w.row('Waiting'));
  w = await open({ answers: { '/api/cloud/saves': { ...silent, waiting: null } } }); ok(w.row('Waiting') === 'Not known', 'silent and never asked before: no number at all', w.row('Waiting'));
  w = await open({ answers: { '/api/cloud/check': no('offline', 'Your server did not answer.', 'Try again.'), '/api/cloud/saves': silent } }); ok(w.row('May save') === 'Not known', 'the page says already that the server is silent: not said twice', w.row('May save'));
  for (const [what, bad] of [['no number', { waiting: null }], ['a number as text', { waiting: '7' }], ['a part of a save', { waiting: 1.5 }], ['less than none', { waiting: -1 }], ['no switches', { recording: null }], ['half a switch', { recording: { claude: true } }], ['a switch as text', { recording: { claude: 'false', chatgpt: 'false' } }]]) {
    w = await open({ answers: { '/api/cloud/saves': say(bad) } }); ok(/^Not known/.test(w.row('May save')) && /^Not known/.test(w.row('Waiting')) && !LEAKS.test(w.html()), `an answer with ${what} is not known`, [w.row('May save'), w.row('Waiting')]);
  }
  for (const a of [null, 'throw']) { w = await open({ answers: { '/api/cloud/saves': a } }); ok(/^Not known The Curator did not answer/.test(w.row('May save')) && !LEAKS.test(w.html()), 'The Curator itself is silent', w.row('May save')); }
  const wakes = new Date(); wakes.setHours(1, 0, 0, 0);
  w = await open({ answers: { '/api/cloud/saves': no('store-asleep', 'Your server has used up today’s free limit and is asleep.', 'Nothing is lost. Try again after it wakes up.', { wakesAt: wakes.toISOString() }) } });
  ok(/asleep\. Nothing is lost\. It wakes at 01:00\.$/.test(w.row('May save')) && !LEAKS.test(w.html()), 'asleep: until when, in the person’s own time', w.row('May save'));
  const noKey = no('saves-no-key', 'This computer cannot see whether saves are waiting on your server: it has no key that the server accepts.', 'Do this on the computer that shows the pairing codes, or press “Update” here first: that gives this computer the key.');
  const noAdmin = no('no-admin', 'Another computer shows the codes.', 'Do it there.');
  w = await open({ status: { adminHere: false }, answers: { '/api/cloud/check': noAdmin, '/api/cloud/saves': noKey } });
  ok(w.row('May save') === 'Not known Press Show codes here instead below, or open The Curator on the computer that shows the codes.' && w.row('Waiting') === 'Not known' && w.html().indexOf('>May save<') > 0 && w.html().indexOf('id="su-ph-move"') > w.html().indexOf('>May save<') && !/su-ph-recheck/.test(w.html()) && !LEAKS.test(w.html()), 'no key here: points to Show codes here instead below, after May save', w.row('May save'));
  w = await open({ status: { adminHere: false, updateAvailable: true }, answers: { '/api/cloud/check': noAdmin, '/api/cloud/saves': noKey } });
  ok(w.row('May save') === 'Not known Press Update my server above; then you can switch it on here.' && w.row('Waiting') === 'Not known' && w.html().indexOf('id="su-ph-update"') > 0 && w.html().indexOf('id="su-ph-update"') < w.html().indexOf('>May save<') && !/su-ph-move/.test(w.html()) && !LEAKS.test(w.html()), 'no key here, update offered: points to Update my server above, before May save', w.row('May save'));
  w = await open({ status: { adminHere: false, appOlder: true }, answers: { '/api/cloud/check': noAdmin, '/api/cloud/saves': noKey } });
  ok(w.row('May save') === 'Not known Only the computer that shows the pairing codes can ask.' && w.row('Waiting') === 'Not known' && !/su-ph-move/.test(w.html()) && !LEAKS.test(w.html()), 'no key here, server newer than this app: keeps who can ask, no Show codes here instead', w.row('May save'));
  const older = no('saves-older', 'Your server is from an earlier version and cannot keep saves yet.', 'Press “Update” first.');
  w = await open({ status: { updateAvailable: true }, answers: { '/api/cloud/saves': older } }); ok(w.row('May save') === null && w.row('Waiting') === null && /id="su-ph-update"/.test(w.html()), 'a server from before: the Update card of today, and no switch');
  w = await open({ answers: { '/api/cloud/saves': older } }); ok(/^Not known Your server is from an earlier version/.test(w.row('May save')), 'the same without the card: said in the row');
}

section('§4 a press');
{
  let answer; const later = () => new Promise((r) => { answer = r; });
  let w = await open({ answers: { '/api/cloud/recording': later } });
  await w.press('su-ph-may-claude', false); await tick();
  ok(w.sw('claude') === true && /id="su-ph-may-claude"[^>]*aria-busy="true"|aria-busy="true"[^>]*id="su-ph-may-claude"/.test(w.html()) && w.focus === 'su-ph-may-claude', 'pressed: it says it is working, and stands as it was', w.html().match(/<button[^>]*su-ph-may-claude[^>]*>/));
  const css = readFileSync(new URL('../src/public/next/views/setup/setup.css', import.meta.url), 'utf8');
  ok(/<p class="su-ph-sw-note" role="status" aria-busy="true"[^>]*>Asking your server…<\/p>/.test(w.html())
    && /\.su-ph-sw\s*>\s*button\[aria-busy="true"\][^}]*animation:\s*shell-wait\b[^}]*var\(--loop\)/.test(css)
    && /@media\s*\(prefers-reduced-motion:\s*reduce\)[^{]*\{[^}]*\.su-ph-sw\s*>\s*button\[aria-busy="true"\][^}]*animation:\s*none/.test(css),
    'pressed: the row says Asking your server… and the switch has the busy look with reduced motion', w.row('May save'));
  await w.press('su-ph-may-claude', false); await w.press('su-ph-may-chatgpt', false); await tick(); ok(w.count('/api/cloud/recording') === 1, 'a second press while it works sends nothing');
  ok(JSON.stringify(w.last('/api/cloud/recording').body) === '{"claude":false}' && w.last('/api/cloud/recording').method === 'PUT', 'only the pressed one is sent', w.last('/api/cloud/recording'));
  answer({ ok: true, recording: on(false), cloudIndex: { ok: true } }); await w.running; await tick(); ok(w.sw('claude') === false && w.focus === 'su-ph-may-claude' && /^7 saves/.test(w.row('Waiting')), 'answered: off, and what waits still waits');
  w = await open({ answers: { '/api/cloud/recording': { ok: true, recording: on(true, false) } } }); await w.press('su-ph-may-chatgpt'); ok(w.sw('chatgpt') === false && /did not change it/.test(w.row('May save')), 'the server says something else than was wished: its answer is shown, and said', w.row('May save'));
  w = await open({ answers: { '/api/cloud/recording': { ok: true, recording: on(true, true), cloudIndex: { ok: false, line: 'A Backup is running; the index goes with your next Back up now.' } } } }); await w.press('su-ph-may-chatgpt'); ok(w.sw('chatgpt') === true && /A Backup is running/.test(w.row('May save')), 'on, but GitHub does not have it yet: said in the row', w.row('May save'));
  for (const [what, a, re] of [['a set-up, an Update or a Remove runs', no('busy', 'Claude & ChatGPT is already working on something.', 'Wait until it has finished.'), /already working/], ['a write runs', { error: 'Cannot change it while a write operation is running: work (ingest).', conflict: 'write_in_progress' }, /while a write operation is running/],
    ['the settings file cannot be read', no('config_unreadable', 'Your settings file could not be read, so nothing was saved.', 'Fix the file.'), /settings file could not be read/], ['no names yet', no('saves-names', 'Your server does not know the names of your brains yet.', 'Press Back up now, then switch it on.'), /press back up now, then switch it on/i]]) {
    w = await open({ answers: { '/api/cloud/recording': a } }); await w.press('su-ph-may-chatgpt'); ok(w.sw('chatgpt') === false && w.sw('claude') === true && re.test(w.row('May save')) && /role="alert"/.test(w.html()) && w.focus === 'su-ph-may-chatgpt', what + ': said beside the switch, which stands as it was', w.row('May save'));
  }
  for (const [what, a] of [['the server is silent', no('saves-silent', 'Your server did not answer.', 'Try again.', { waiting: 7 })], ['The Curator is silent', null]]) {
    w = await open({ answers: { '/api/cloud/recording': a } }); await w.press('su-ph-may-chatgpt'); ok(w.sw('chatgpt') === null && w.sw('claude') === null && /^Not known/.test(w.row('May save')) && w.focus === 'su-ph-recheck', what + ' at the press: nobody knows whether it went on, so no switch is drawn', w.row('May save'));
  }
  // The answer to the question of before the press comes after the press.
  let old; w = world(PF, { answers: { '/api/cloud/saves': (_b, n) => (n === 1 ? SAVES : new Promise((r) => { old = r; })), '/api/cloud/recording': { ok: true, recording: on(false) } } }); all.push(w); await w.open();
  PF.flow.ask(w.st, w.api); await tick(); await w.press('su-ph-may-claude'); old(SAVES); await tick(); ok(w.sw('claude') === false, 'an old answer that comes late does not switch it back');
  w = await open({ answers: { '/api/cloud/recording': later } }); await w.press('su-ph-may-claude', false); await tick(); w.gone = true; const n = w.faults.length; answer({ ok: true, recording: on(false) }); await w.running; ok(w.faults.length === n, 'left meanwhile: nothing is painted');
}

section('§5 the question before the first one');
{
  const OFF = { status: { recorded: false }, answers: { '/api/cloud/saves': say({ waiting: 0, recording: on(false) }), '/api/cloud/recording': (b) => ({ ok: true, recording: { ...on(false), ...b } }) } };
  const mk = (computers, more = {}) => open({ ...OFF, ...more, answers: { ...OFF.answers, '/api/computers': computers } });
  let w = await mk({ ok: true, others: [{ name: 'Laptop' }, { name: 'Studio <b>' }, { name: null }] }); ok(w.count('/api/computers') === 0, 'the list of computers is not asked for before the press');
  await w.press('su-ph-may-claude');
  ok(w.count('/api/cloud/recording') === 0 && w.sw('claude') === false && /Update The Curator on all your computers first You also have: Laptop, Studio <b>|Update The Curator on all your computers first You also have: Laptop, Studio &lt;b&gt;/.test(w.text()) && /Unnamed computer\. If an older version there removes this server, saves that wait are lost\./.test(w.text()), 'it asks first, and names the other computers', w.text().slice(-700));
  ok(!/Laptop (has|is)|version \d/.test(w.text().split('Update The Curator')[1].split('Reads')[0]) && !/Studio <b>/.test(w.html()), 'it does not say which version they have, and a name is text');
  ok(/Turn on for Claude/.test(w.text()) && w.focus === 'su-ph-may-go', 'its button says what it does');
  await w.press('su-ph-may-not'); ok(w.count('/api/cloud/recording') === 0 && w.sw('claude') === false && !/Update The Curator/.test(w.text()) && w.focus === 'su-ph-may-claude', 'Not now: nothing was sent');
  await w.press('su-ph-may-chatgpt'); ok(/Turn on for ChatGPT/.test(w.text()), 'the other switch asks for itself');
  await w.press('su-ph-may-go'); ok(JSON.stringify(w.last('/api/cloud/recording').body) === '{"chatgpt":true}' && w.sw('chatgpt') === true && !/Update The Curator/.test(w.text()), 'yes: that one is switched on', w.last('/api/cloud/recording'));
  await w.press('su-ph-may-claude'); ok(w.sw('claude') === true && w.count('/api/computers') === 2, 'it asks once: the second one goes on at once', w.count('/api/computers'));
  w = await mk({ ok: true, others: [] }); await w.press('su-ph-may-claude'); ok(w.sw('claude') === true && !/Update The Curator/.test(w.text()), 'no other computer: no question');
  for (const c of [null, 'throw', { ok: false }, { ok: true }]) { w = await mk(c); await w.press('su-ph-may-claude'); ok(w.count('/api/cloud/recording') === 0 && /could not be read just now\. If an older version/.test(w.text()), 'the other computers are not known: it asks all the same', w.text().slice(-300)); }
  w = await mk({ ok: true, others: [{ name: 'Laptop' }] }, { status: { recorded: true } }); await w.press('su-ph-may-claude'); ok(w.sw('claude') === true && w.count('/api/computers') === 0, 'was on once before: no question again');
}

section('§6 the sentences');
{
  const w = world(PF, { status: { setUp: false } }); await PF.flow.load(w.st, w.api); const g = w.text();
  ok(!/can.t change anything/.test(g) && /save nothing until you switch it on/.test(g), 'the first page no longer says that they can change nothing', g.slice(0, 300));
  ok(!/They read only/.test(readFileSync(new URL('../src/public/next/views/home/pictures/map-model.js', import.meta.url), 'utf8')), 'nor does the picture on Home');
  const faults = all.flatMap((x) => x.faults); ok(faults.length === 0, 'on no screen of this suite do two controls do the same', faults.slice(0, 3));
  ok(all.length > 30 && all.every((x) => !/api_key|k{20}|cfat_/.test(x.html())), 'and no key stands in a page'); ok(CHECK.ok, 'the stand-in is as it was');
}
done();
