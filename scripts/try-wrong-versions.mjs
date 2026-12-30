#!/usr/bin/env node
/**
 * try-wrong-versions.mjs: is there a check for it? Each entry below is one deliberate fault that a reader put into a finished
 * piece and that no suite saw. This script puts them in again, one at a time, and says which are still not seen.
 *
 *   node scripts/try-wrong-versions.mjs            all of them
 *   node scripts/try-wrong-versions.mjs steer-busy one, or several by their names
 *
 * It works on a COPY of this folder in the system's temporary place and removes it at the end: nothing here is changed, and a
 * stop in the middle leaves no wrong version behind. First every suite named below must be green in the copy as it is; else a
 * red one would prove nothing.
 *
 *   seen       the suite ended by itself and at least one check in it is red
 *   NOT SEEN   the suite stayed green: a check is missing
 *   BROKEN     the place was not found (or more than once), the changed file is no JavaScript, or the suite crashed or never
 *              ended: that says nothing about a check
 *
 * Exit 0 only when all are seen. Not a suite of `npm test`: it takes minutes. No network, no paid call.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, constants } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STEER = 'test-cloud-steer.js';
const DEPLOY = 'src/brain/cloud-deploy.js', ROUTE = 'src/routes/cloud.js';
const F6 = 'test-cloud-may-save.js', F7 = 'test-cloud-remove-stop.js';
const FLOWS = 'src/public/next/views/setup/flows/', MAY = FLOWS + 'phone-saves.js', STOP = FLOWS + 'phone-stop.js', PHONE = FLOWS + 'phone.js';

/** name, what is wrong in it, the file, the text that stands there once, what stands there instead, the suites one of which must be red */
const WRONG = [
  ["steer-busy", "`setRecording` does not say “busy” while a set-up, an Update or a Remove runs", DEPLOY,
    "  return inTurn(async () => {\n    if (_running) return refusal('busy');\n",
    "  return inTurn(async () => {\n", [STEER]],
  ["steer-turn", "two questions to the server go at the same time: an old answer that comes late notes the switch as it was", DEPLOY,
    "(_turn = _turn.then(fn, fn))",
    "fn()", [STEER]],
  ["steer-key", "a key just sent, and the old server still answers: “no key here” instead of “not switched over yet”", DEPLOY,
    "([401, 403].includes(status) && !!readAdminSecret(s.worker)?.fresh)",
    "(false)", [STEER]],
  ["steer-unreadable", "PUT /recording goes on although the settings file cannot be read", ROUTE,
    "router.put('/recording', gate, readable, noWrites('change what Claude & ChatGPT may record'), ",
    "router.put('/recording', gate, noWrites('change what Claude & ChatGPT may record'), ", [STEER]],
  ["steer-write", "PUT /recording goes on in the middle of another write", ROUTE,
    "router.put('/recording', gate, readable, noWrites('change what Claude & ChatGPT may record'), ",
    "router.put('/recording', gate, readable, ", [STEER]],
  ["steer-holder", "any text of the server is taken for the mark of another computer", DEPLOY,
    "/^[0-9a-f]{4,16}$/.test(heldBy) && heldBy !== installId()",
    "heldBy && heldBy !== installId()", [STEER]],
  // The screens of the switch and of Remove (orders F6 and F7). The lines looked for stand word for word in the orders.
  ["may-known", "an answer without a readable number or switch is drawn as a switch that is off and “0”", MAY,
    "export const isKnown = (s) => !!s && s.ok === true && Number.isSafeInteger(s.waiting) && s.waiting >= 0 && isYesNo(s.recording);",
    "export const isKnown = (s) => !!s && s.ok === true && !!s.recording;", [F6]],
  ["may-wish", "the switch shows what was wished, not what the server answered", MAY,
    "    st.saves = { ...st.saves, recording: j.recording };",
    "    st.saves = { ...st.saves, recording: { ...st.saves.recording, [app]: on } };", [F6]],
  ["may-late", "an old answer that comes after a press switches it back", MAY,
    "  if (!api.isCurrent(st) || st.savesSeq !== seq) return;",
    "  if (!api.isCurrent(st)) return;", [F6]],
  ["may-kept", "the page shows a number up to ten minutes old as if it were now", MAY,
    "api.get('/api/cloud/saves?fresh=1')",
    "api.get('/api/cloud/saves')", [F6]],
  ["may-held", "ChatGPT's switch is there although the constant holds it back", MAY,
    "  const held = !chatgpt && !(st.status && st.status.chatgptMaySave === true);",
    "  const held = false;", [F6]],
  ["may-route", "ChatGPT can be switched on past the constant, by the route", DEPLOY,
    "    if (chatgpt === true && !chatgptMaySave()) return refusal('chatgpt-not-yet');\n",
    "", [F6]],
  ["may-first", "the first one goes on without the question when the other computers cannot be read", MAY,
    "  if (others && !others.length) {",
    "  if (!others || !others.length) {", [F6]],
  ["may-lost", "an answer lost on the way leaves the switch as if nothing had happened", MAY,
    "  else st.saves = j && j.code ? j : { ok: false };\n",
    "", [F6]],
  ["stop-known", "Remove takes an answer nobody can read for “nothing waits”", STOP,
    "  if ((isKnown(s) && s.waiting === 0) || s.code === 'saves-older') return null;",
    "  if (!s.waiting && s.ok || s.code === 'saves-older') return null;", [F7]],
  ["stop-silent", "Remove goes on when the server is silent", STOP,
    "  if ((isKnown(s) && s.waiting === 0) || s.code === 'saves-older') return null;",
    "  if ((isKnown(s) && s.waiting === 0) || ['saves-older', 'saves-silent'].includes(s.code)) return null;", [F7]],
  ["stop-asleep", "a server asleep can be removed with what waits", STOP,
    "  if (s.code === 'store-asleep') return box(",
    "  if (s.code === 'never') return box(", [F7]],
  ["stop-focus", "after a refusal the focus stands on the loss: a second Enter deletes", PHONE,
    "['su-ph-stop-backup', 'su-ph-stop-again', 'su-ph-stop-key'].some((id) => api.focus(id));",
    "api.focus('su-ph-lose');", [F7]],
  ["stop-guard", "the plain Remove deletes although the stop stands", PHONE,
    "      if (st.page !== 'remove' || st.busy || (!st.removed && st.lose === null && (!st.saves || stopOf(st)))) return;",
    "      if (st.page !== 'remove' || st.busy) return;", [F7]],
  ["stop-forget", "a yes for seven that was not used counts at the next Remove", PHONE,
    "    st.saves = null; st.lose = null; st.stopSaid = false; api.render(); api.focus('su-title');",
    "    st.saves = null; st.stopSaid = false; api.render(); api.focus('su-title');", [F7]],
  ["stop-number", "the press past the stop sends no number", PHONE,
    "...(st.lose === null ? {} : { lose: st.lose })",
    "", [F7]],
  ["stop-again", "back from a stopped Remove the switches still stand on, though saving is off", PHONE,
    "      if (st.stopSaid) { st.saves = null; askSaves(st, api); }\n",
    "", [F7]],
];

const names = process.argv.slice(2);
const list = names.length ? WRONG.filter(([name]) => names.includes(name)) : WRONG;
if (names.some((n) => !WRONG.some(([name]) => name === n))) { console.log('There is no such name. They are: ' + WRONG.map(([name]) => name).join(', ')); process.exit(1); }

const root = mkdtempSync(path.join(os.tmpdir(), 'curator-wrong-'));
const copy = path.join(root, 'app');
const run = (suite) => {
  const r = spawnSync(process.execPath, ['scripts/' + suite], { cwd: copy, encoding: 'utf8', timeout: 600000, maxBuffer: 1 << 28 });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`;
  const red = out.split('\n').filter((l) => /^\s*✗ /.test(l) && !/✗ test-/.test(l));
  return { green: r.status === 0, red, ended: r.status !== null && /\b\d+ failed|Failed:\s*\d+/.test(out), out };
};
let notSeen = 0, broken = 0, seen = 0;
const say = (word, name, text, more = '') => console.log(`${word.padEnd(9)} ${name.padEnd(9)} ${text}${more ? '\n                      ' + more : ''}`);
try {
  cpSync(HERE, copy, { recursive: true, mode: constants.COPYFILE_FICLONE, filter: (f) => !['node_modules', '.git', 'domains', 'dist-app'].includes(path.relative(HERE, f)) });
  symlinkSync(path.join(HERE, 'node_modules'), path.join(copy, 'node_modules'), 'junction');
  for (const suite of new Set(list.flatMap((w) => w[5]))) {
    const r = run(suite);
    if (!r.green) { broken++; say('BROKEN', suite, 'is red as it is, before anything was changed', (r.red[0] || r.out.trim().split('\n').at(-1) || '').trim().slice(0, 200)); }
  }
  for (const [name, what, file, from, to, suites] of broken ? [] : list) {
    const at = path.join(copy, file);
    let text; try { text = readFileSync(at, 'utf8'); } catch { text = ''; }
    const found = text.split(from).length - 1;
    if (found !== 1) { broken++; say('BROKEN', name, what, `the place stands ${found} times in ${file}`); continue; }
    writeFileSync(at, text.replace(from, () => to));
    try {
      if (spawnSync(process.execPath, ['--check', at]).status !== 0) { broken++; say('BROKEN', name, what, 'the changed file is no JavaScript'); continue; }
      const all = suites.map(run), hit = all.find((r) => r.ended && r.red.length);
      if (hit) { seen++; say('seen', name, what, hit.red[0].trim().slice(0, 160)); }
      else if (all.every((r) => r.green)) { notSeen++; say('NOT SEEN', name, what, suites.join(', ')); }
      else { broken++; say('BROKEN', name, what, 'the suite crashed or did not end: ' + all.find((r) => !r.green).out.trim().split('\n').at(-1).slice(0, 160)); }
    } finally { writeFileSync(at, text); }
  }
} finally { rmSync(root, { recursive: true, force: true }); }
console.log(`\n${notSeen || broken ? '✗' : '✓'} try-wrong-versions: ${seen} seen, ${notSeen} not seen, ${broken} broken`);
process.exit(notSeen || broken ? 1 : 0);
