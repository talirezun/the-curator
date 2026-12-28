#!/usr/bin/env node
/**
 * test-cloud-questions.js: cloud/worker/questions.js, which questions of stuck agents are still open.
 *
 *   §1  the file: pure, never throws
 *   §2  what counts as a question
 *   §3  when it is gone: the same agent went on, or a later handoff decided it
 *   §4  awkward surroundings: times, spellings, order, length
 *
 * Offline, invented data.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
const ok = (c, name, detail) => {
  if (c) { passed++; console.log(`  ✓ ${name}`); } else { failed++; console.log(`  ✗ ${name}${detail === undefined ? '' : `\n      ${String(JSON.stringify(detail)).slice(0, 500)}`}`); }
};
const section = (t) => console.log(`\n${t}`);
const done = () => { console.log(`\nPassed: ${passed}   Failed: ${failed}`); process.exit(failed ? 1 : 0); };
process.on('uncaughtException', (err) => { ok(false, 'the suite ran to its end', String(err && err.message)); done(); });
let M = null;
try { M = await import('../cloud/worker/questions.js'); } catch (err) { ok(false, 'cloud/worker/questions.js can be loaded', err.message.split('\n')[0]); done(); }

const at = (min) => new Date(Date.parse('2026-12-20T10:00:00Z') + min * 60e3).toISOString();
const h = (agent, min, o = {}) => ({ agent, app: 'claude', at: at(min), headline: `${agent} at ${min}`, tasks: [], decisions: [], ...o });
const blocked = (id, note) => ({ id, state: 'blocked', ...(note === undefined ? {} : { note }) });
const q = (list, o) => M.openQuestions(list, o);
const ids = (r) => r.map((x) => `${x.agent}/${x.id}`).join(' ');
const LOGO = 'Which of the two logos?';

section('§1 the file');
{
  const code = readFileSync(path.join(ROOT, 'cloud/worker/questions.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(!/\bimport\b|Date\.now|new\s+Date\s*\(\s*\)|\bconsole\b|\bprocess\b|^export\s+default\b/m.test(code), 'pure: no import, no clock, nothing printed, named exports only');
  let calm = true;
  for (const v of [undefined, null, 5, 'x', {}, [null, 3, 'x', []], [{}], [h('a', 1, { tasks: 'x', decisions: 7 })], [h('a', 1, { tasks: [null, 4, {}, { id: 5, state: 'blocked' }], decisions: [null, {}] })], [{ agent: 4, at: 9, tasks: [{ state: 'blocked', note: {} }] }]]) { try { if (!Array.isArray(q(v)) || q(v).length) calm = false; } catch { calm = false; } }
  ok(calm, 'never throws; from nothing usable comes no question');
  const input = [h('a', 1, { tasks: [blocked('T-001', LOGO)] })]; const before = JSON.stringify(input); q(input);
  ok(JSON.stringify(input) === before, 'what is handed in stays as it is');
}

section('§2 what counts');
{
  const r = q([h('site', 5, { tasks: [{ id: 'T-001', state: 'done' }, blocked('T-002', LOGO)] })]);
  ok(JSON.stringify(r) === JSON.stringify([{ id: 'T-002', agent: 'site', app: 'claude', question: LOGO, said: true, at: at(5) }]), 'a blocked task (the second in the list) with its question, who asks and when', r);
  ok(['todo', 'in-progress', 'in-review', 'done', 'released', '', null, 'BLOCKED?'].every((state) => q([h('a', 1, { tasks: [{ id: 'T-001', state, note: LOGO }] })]).length === 0), 'no other state asks, also with a note');
  const n = q([h('a', 1, { headline: 'Waiting for the logo', tasks: [blocked('T-001')] })]);
  ok(n.length === 1 && n[0].question === 'Waiting for the logo' && n[0].said === false, 'blocked without a word: the headline stands in, and it is marked: it must still reach somebody', n);
  ok(ids(q([h('a', 1, { tasks: [blocked('T-001', 'x'), blocked('T-002', 'y')] }), h('b', 2, { tasks: [blocked('T-001', 'z')] })])) === 'b/T-001 a/T-001 a/T-002', 'two of one agent, and the same task of two agents: all three, the newest handoff first');
}

section('§3 when it is gone');
{
  const ask = h('site', 5, { tasks: [blocked('T-003', LOGO)] });
  ok(q([ask, h('site', 9, { tasks: [{ id: 'T-003', state: 'in-progress' }] })]).length === 0, 'the agent went on');
  ok(q([ask, h('site', 9)]).length === 0, 'the agent saved again and no longer says it');
  ok(ids(q([h('site', 9, { tasks: [blocked('T-004', 'And now?')] }), ask])) === 'site/T-004', 'only its newest handoff counts, wherever it stands in the list');
  ok(q([ask, h('other', 9)]).length === 1, 'another agent’s handoff changes nothing');
  ok(q([ask, h('other', 9, { decisions: ['Something else', 'T-003: the blue logo'] })]).length === 0, 'decided in a later handoff of anybody (the second decision there)');
  ok(q([ask, h('other', 9, { decisions: ['T-003: the blue logo'] }), h('other', 20)]).length === 0, 'it stays decided when that agent has saved again since');
  ok(q([ask, h('other', 4, { decisions: ['T-003: the red logo'] })]).length === 1, 'an earlier decision does not answer a later question');
  ok(q([ask, h('other', 5, { decisions: ['T-003: the red logo'] })]).length === 1 && q([{ ...ask, decisions: ['T-003: I would take blue'] }]).length === 1, 'nor one of the same moment, nor the asking agent’s own words beside its question');
}

section('§4 awkward surroundings');
{
  const ask = h('site', 5, { tasks: [blocked('T-003', LOGO)] }); const with_ = (d) => q([ask, h('o', 9, { decisions: [d] })]).length;
  ok([' t-003 : blue', '- T-003: blue', '* T-003: blue', 'T-003:blue'].every((d) => with_(d) === 0), 'small letters, a list sign, spaces: still that task');
  ok(['T-0031: blue', 'T-03: blue', 'XT-003: blue', 'See T-003: blue', 'T-003', 'T-003:', 'T-003 is open', 'T-003, T-004: blue'].every((d) => with_(d) === 1), 'another number, the task in the middle, or no decision after it: the question stays', ['T-0031: blue', 'T-03: blue', 'XT-003: blue', 'See T-003: blue', 'T-003', 'T-003:', 'T-003 is open', 'T-003, T-004: blue'].filter((d) => with_(d) !== 1));
  ok(q([ask, h('o', 9, { decisions: 'T-003: blue' })]).length === 0, 'a text in place of a list is a list of one');
  const zone = [{ ...ask, at: '2026-12-20T12:05:00+02:00' }, h('o', 6, { decisions: ['T-003: blue'] })];
  ok(q(zone).length === 0 && q([{ ...ask, at: '2026-12-20T10:05:00Z' }, { ...h('site', 0), at: '2026-12-20T10:05:00.500Z' }]).length === 0, 'times are compared as times, not as texts');
  ok(q([{ ...ask, at: 'soon' }]).length === 1 && q([{ ...ask, at: 'soon' }])[0].at === null && q([{ ...ask, at: 'soon' }, h('site', 1)]).length === 0, 'a handoff without a time is the oldest, and its question is not lost');
  ok(q([ask, { ...h('site', 5), tasks: [] }]).length === 0, 'two of one agent at the same moment: the later in the list');
  const long = q([h('a', 1, { tasks: [blocked('T-001', `${'😀'.repeat(250)}`)] })])[0].question;
  ok(Array.from(long).length === 200 && long.endsWith('…') && long.isWellFormed() && q([h('a', 1, { tasks: [blocked('T-001', 'x'.repeat(200))] })])[0].question === 'x'.repeat(200), 'at most 200 signs, never through an emoji; exactly 200 stay whole');
  ok(q([h('a', 1, { tasks: [blocked('T-001', 'Which\n\none\u0007?\u2028Now')] })])[0].question === 'Which one ?Now'.replace('?Now', '? Now'), 'one line, without control signs');
  ok(q([h('a', 1, { tasks: [blocked('T-001', 'first'), { id: 'T-001', state: 'done' }] })])[0].question === 'first', 'a task named twice: the first counts, as in the app');
  const many = Array.from({ length: 30 }, (_, i) => h(`a${i}`, i, { tasks: [blocked('T-001', 'x')] }));
  ok(q(many).length === 20 && q(many)[0].agent === 'a29' && q(many, { max: 3 }).length === 3, 'at most 20, the newest');
  ok(ids(q([h('__proto__', 1, { tasks: [blocked('T-001', 'x')] }), h('constructor', 2, { tasks: [blocked('T-001', 'y')] })])) === 'constructor/T-001 __proto__/T-001', 'agents named like parts of the language');
  ok(ids(q([h('a', 1, { tasks: [{ id: 'T-001', state: 'done' }, { id: 'T-002', state: ' blocked ', note: LOGO }] })])) === 'a/T-002', 'blanks around `blocked`: it asks, as the app reads it');
  const t0 = performance.now(); const blank = with_(`T-003:${' '.repeat(100000)}`); const took = performance.now() - t0;
  ok(blank === 1 && took < 200, 'a decision of 100,000 blanks decides nothing and costs no time', took);
}
done();
