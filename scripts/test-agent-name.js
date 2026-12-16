/**
 * test-agent-name.js — OFFLINE (v4.19.1, owner F38 and F46): ONE AGENT, ONE NAME.
 *
 * shared/agent-name.js is the one function that names an agent harness and
 * in-use.js claudePlaceOf the one rule for which Claude a save came from.
 * Here: the rule, case by case, with its evidence removed one piece at a time;
 * and that the maps that had their own copy of the names give the same one.
 */
import { agentName, rowName } from '../src/public/next/shared/agent-name.js';
import { saveNamesFrom } from '../src/brain/save-names.js';
import { normaliseHarness, harnessRowLabel, KNOWN_HARNESS_IDS } from '../src/brain/harness-names.js';
import { harnessOfAgent } from '../src/brain/computers.js';
import { groupComputers } from '../src/brain/setup-check.js';
import { toolsOf, projectRelaySaves } from '../src/routes/memory.js';
import { labelOfHarness } from '../src/public/next/views/setup/left.js';
import { monogram } from '../src/public/next/views/projects/model.js';

let pass = 0, fail = 0;
const ok = (c, name, d) => { if (c) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name + (d === undefined ? '' : '\n      ' + JSON.stringify(d))); } };

const NOW = Date.now() - 60_000;
const at = new Date(NOW).toISOString();
const HERE = 'alpha-1a2b3c'; const THERE = 'beta-4d5e6f';
const session = (client, app, t = NOW) => ({ client, app, saveAts: [t + 300], firstAt: t - 5000, lastAt: t });
const namer = (sessions = [], connected = []) => saveNamesFrom({ here: [HERE], sessions, connected });
const save = (o = {}) => ({ harness: 'claude-code', at, machine: HERE, ...o });

console.log('\nwhich Claude a save came from');
ok(namer([session('claude-code', 'claude-desktop')]).nameOf(save()) === 'Claude app', 'the Code tab of the Claude app: "Claude app"');
ok(namer([session('claude-code', 'other')]).nameOf(save()) === 'Claude Code (terminal)', 'a session started by something else: "Claude Code (terminal)"');
ok(namer().nameOf(save()) === 'Claude', 'no evidence: "Claude"');
ok(namer([], ['claude-desktop']).nameOf(save()) === 'Claude', 'being set up here is no evidence of where an old save came from');
ok(namer([session('claude-code', 'claude-desktop', NOW - 60_000)]).nameOf(save()) === 'Claude', 'a session that saved at another time says nothing');
ok(namer([session('claude-code', 'claude-desktop'), session('claude-code', 'other')]).nameOf(save()) === 'Claude', 'two sessions that disagree say nothing');
ok(namer([session('claude-code', 'claude-desktop')]).nameOf(save({ machine: THERE })) === 'Claude', 'another computer’s save is never named by a session of this one');
ok(namer().nameOf(save({ harness: 'Claude Code (desktop app)', machine: THERE })) === 'Claude app' && namer().nameOf(save({ harness: 'Claude Code (CLI)', machine: THERE })) === 'Claude Code (terminal)', 'a save that says it itself is believed, from any computer');
ok(namer().nameOf(save({ harness: 'Claude app (chat)' })) === 'Claude app', 'the chat is "Claude app" too');
ok(namer().nameOf(save({ harness: 'Codex' })) === 'Codex' && namer().nameOf(save({ harness: 'My Tool' })) === 'My Tool', 'other harnesses keep their name');

console.log('\none save, every reader');
{
  const n = namer([session('claude-code', 'claude-desktop')]);
  const pair = { scope: 'claude-code', machine: HERE, harness: 'claude-code', writtenAt: at, saveTimes: [NOW], saveHarnesses: ['claude-code'] };
  const names = {
    list: toolsOf([pair], n)[0].label,
    relay: projectRelaySaves({ ok: true, scopes: [pair] }, Date.now(), n).saves[0].label,
    setup: groupComputers([pair], { domain: 'work', project: 'demo', isHere: (m) => m === HERE, sync: null, nameOf: n.nameOf }).rows[0].saves[0].label,
  };
  ok(Object.values(names).every((x) => x === 'Claude app'), 'the project list, the timeline and Setup say the same', names);
  ok(monogram('claude-code', 'Claude app') === 'CA', 'and the two letters follow the name');
}

console.log('\nthe copies of the names are gone, the store’s words stay');
ok(KNOWN_HARNESS_IDS.every((id) => labelOfHarness(id) === rowName(id) && harnessRowLabel(id) === rowName(id)), 'Setup and the server name every row alike');
ok(KNOWN_HARNESS_IDS.filter((id) => !id.startsWith('claude')).every((id) => agentName(id) === normaliseHarness(id).label), 'and as the store does, but for the two Claude rows');
ok(normaliseHarness('claude-code').label === 'Claude Code' && harnessOfAgent(`claude-code/${HERE}`).label === 'Claude Code', 'what an agent reads over the MCP is unchanged: "Claude Code"');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
