/**
 * scripts/test-helpers/lane-computer.mjs — one command as one simulated
 * computer, in its own process (test-lane.js's parallel scenarios).
 * The computer is named by CURATOR_TEST_USER_DATA_DIR / CURATOR_TEST_DOMAINS_DIR;
 * the sync git folder and settings live in that user-data folder. Prints one
 * JSON line.
 *
 *   save <domain> <scope> <who> <i>     tick     read <domain> <scope>     push     sync
 */
process.env.CURATOR_NO_OPEN = '1';
const [cmd, ...args] = process.argv.slice(2);
const ws = await import('../../src/brain/working-state.js');
const out = (o) => { process.stdout.write(JSON.stringify(o) + '\n'); };
try {
  if (cmd === 'save') {
    const [domain, scope, who, i] = args;
    const r = await ws.saveWorkingState(domain, { scope, headline: `handoff from ${who} #${i}`, nowState: `${who} was here at ${i}. `.repeat(20), decisions: [`${who} decided ${i}`] });
    out({ ok: !!r.ok });
  } else if (cmd === 'tick') {
    const lane = await import('../../src/brain/lane.js');
    const r = await lane.runLaneOnce();
    out({ ok: true, outcome: r && r.outcome, code: r && r.code });
  } else if (cmd === 'read') {
    const [domain, scope] = args;
    const r = await ws.listScopeMachines(domain, scope);
    const rows = [];
    for (const m of r.machines) {
      const s = await ws.readWorkingState(domain, { scope, machine: m.machine });
      rows.push({ machine: m.machine, headline: (/^> (.*)$/m.exec(s.current && s.current.text || '') || [])[1] || null, via: s.current && s.current.via || 'folder' });
    }
    out({ ok: true, rows });
  } else if (cmd === 'push' || cmd === 'sync') {
    const sync = await import('../../src/brain/sync.js');
    const r = cmd === 'push' ? await sync.push() : await sync.sync();
    out({ ok: true, pushed: !!(r && (r.pushed || (r.pushResult && r.pushResult.pushed))) });
  } else {
    out({ ok: false, error: 'unknown command' });
  }
} catch (err) {
  out({ ok: false, error: String(err && err.message || err).slice(0, 300) });
}
process.exit(0);
