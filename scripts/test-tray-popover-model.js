#!/usr/bin/env node
/**
 * test-tray-popover-model.js — OFFLINE. The Windows popover's payload and its gate (v4.19.0):
 *   §1 the payload: the same lines as the native menu, plain data, no place in it
 *   §2 the generation gate: an id of an older paint never opens what now has that id
 */
const P = await import('../desktop/lib/tray-popover-model.js');
let passed = 0, failed = 0;
const ok = (c, label, extra) => { if (c) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${extra === undefined ? '' : '  ' + JSON.stringify(extra)}`); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, { got: a, want: b });

const rows = (name = 'alpha') => [
  { kind: 'header', label: 'Needs you' },
  { kind: 'row', id: 'need:0', mark: 'need', label: name, detail: 'T-007 waits for your merge', target: { view: 'projects', domain: 'secret-domain', project: name } },
  { kind: 'statement', mark: null, label: 'Read 3 min ago', detail: null }, { kind: 'separator' },
  { kind: 'row', id: 'open', mark: null, label: 'Open The Curator', detail: null, target: null },
  { kind: 'quit', id: 'quit', label: 'Quit The Curator' },
];
console.log('\n§1 the payload');
{
  const pressed = [];
  const { payload, actions } = P.widgetPopover(rows(), { theme: 'light', press: (t) => pressed.push(t) });
  const out = payload.pages.root.rows;
  eq(out.map((r) => r.kind), ['header', 'action', 'statement', 'separator', 'action', 'action'], 'every line in order');
  eq([out[1].label, out[1].sublabel, out[1].id], ['alpha', 'T-007 waits for your merge', 'need:0'], 'words and id');
  ok(!JSON.stringify(payload).includes('secret-domain') && !/target|view/.test(Object.keys(out[1]).join()), '★ where a press leads is not sent to the page');
  eq(JSON.parse(JSON.stringify(payload)), payload, 'plain JSON');
  ok(out[1].img.sources.length === 4 && out[1].img.sources.every((s) => s.url.startsWith('data:image/png;base64,iVBOR')) && out[2].img === null, 'the mark at every scale, and only where there is one');
  eq([...actions.keys()], ['need:0', 'open', 'quit'], 'only the lines that can be pressed have an action');
  actions.get('need:0')(); ok(pressed[0].project === 'alpha' && actions.get('quit') === P.QUIT_ACTION, 'the place stays in main; Quit is main\'s own');
  ok(P.widgetPopover(rows(), { theme: 'dark', press() {} }).payload.pages.root.rows[1].img.sources[0].url !== out[1].img.sources[0].url, 'a dark and a light mark');
}
console.log('\n§2 the gate');
{
  const opened = []; const build = (name, theme = 'dark') => P.widgetPopover(rows(name), { theme, press: (t) => opened.push(t && t.project) });
  const gate = P.createPopoverActionGate();
  ok(gate.current() === null && gate.act(1, 'open') === false, 'nothing published: every press refused');
  const p1 = gate.publish(build('alpha')), p2 = gate.publish(build('beta'));
  ok(p2.gen === p1.gen + 1, 'a changed reading is a new generation');
  ok(gate.act(p1.gen, 'need:0') === false && opened.length === 0, '★ a press on the old paint is refused: it would have opened another project');
  ok(gate.act(p2.gen, 'need:0') === true && opened.join() === 'beta', 'the current one opens what it shows');
  ok(gate.publish(build('beta')) === p2, 'the same reading again: the same payload, no repaint, and the press still works');
  ok(gate.publish(build('beta', 'light')).gen === p2.gen + 1, 'another theme is painted again');
  const g = gate.current().gen;
  for (const [a, b] of [[0, 'open'], [-1, 'open'], [g + 1, 'open'], [String(g), 'open'], [NaN, 'open'], [g, ''], [g, 'x'.repeat(201)], [g, 7], [g, null], [g, '__proto__'], [g, 'constructor']]) ok(gate.act(a, b, { quit() { throw new Error('no'); } }) === false, `refused: ${String(a)}, ${String(b).slice(0, 12)}`);
  let quits = 0;
  ok(gate.act(g, 'quit') === false && gate.act(g, 'quit', { quit: () => quits++ }) === true && quits === 1, 'Quit runs what main hands in, and nothing without it');
  const boom = P.createPopoverActionGate(); const b = boom.publish(P.widgetPopover(rows(), { theme: 'dark', press() { throw new Error('x'); } }));
  ok(boom.act(b.gen, 'open') === false, 'a press that throws is false, never an error');
  let threw = false; try { gate.publish({ payload: {}, actions: {} }); } catch { threw = true; }
  ok(threw && gate.current().gen === g, 'something else is refused and the current one stays');
}
console.log(`\n${failed ? '✗' : '✓'} test-tray-popover-model: ${passed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;
