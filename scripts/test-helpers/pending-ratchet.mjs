// scripts/test-helpers/pending-ratchet.mjs — v4.17.1 GATE: an ACCEPTANCE
// CHECKLIST that is also a suite.
//
// The real-state suites assert what the app MUST do on the owner's real
// states. On the release they were written against (v4.17.0) several of those
// assertions fail, and they are the list the other v4.17.1 packages work
// from. So every assertion carries a FINDING ID (FINDINGS-v4171: A1, B1, C3 …):
//
//   · an assertion whose id is NOT pending must pass — a failure is red;
//   · an assertion whose id IS pending may fail: it prints `PENDING <id>`,
//     and the suite stays green (the defect is known and owned);
//   · a pending id whose every assertion now PASSES is red ("remove <id>
//     from PENDING"): the list only shrinks, and a fix is recorded the moment
//     it lands, never silently;
//   · REAL_STATES_STRICT=1 (the release gate) turns every pending failure red.
//
// Each package removes its ids from the suite's PENDING table in the same
// commit as its fix.
export function ratchet(pending, { strict = process.env.REAL_STATES_STRICT === '1' } = {}) {
  const byId = new Map();
  let pass = 0; let fail = 0; let pend = 0;
  const failures = [];
  const rec = (id) => { if (!byId.has(id)) byId.set(id, { pass: 0, fail: 0, msgs: [] }); return byId.get(id); };
  function check(id, cond, msg, detail) {
    const r = rec(id || 'control');
    if (cond) { pass++; r.pass++; return true; }
    r.fail++;
    r.msgs.push(msg);
    if (id && pending[id] && !strict) { pend++; console.log(`  PENDING ${id}  ${msg}${detail ? '  — ' + String(detail).slice(0, 300) : ''}`); return false; }
    fail++;
    failures.push(`${id || 'control'}: ${msg}`);
    console.log(`  ✗ ${id || 'control'}  ${msg}${detail ? '  — ' + String(detail).slice(0, 400) : ''}`);
    return false;
  }
  function section(t) { console.log('\n' + t); }
  /** Print the tally; return the exit code. */
  function done(title) {
    const stale = Object.keys(pending).filter((id) => byId.has(id) && byId.get(id).fail === 0 && byId.get(id).pass > 0);
    const unseen = Object.keys(pending).filter((id) => !byId.has(id));
    for (const id of stale) { fail++; failures.push(`${id}: every assertion now passes — remove it from PENDING`); console.log(`  ✗ ${id}  every assertion now passes — remove it from PENDING (the fix landed)`); }
    for (const id of unseen) { fail++; failures.push(`${id}: listed in PENDING but no assertion carries it`); console.log(`  ✗ ${id}  listed in PENDING but no assertion carries it`); }
    const open = [...byId.entries()].filter(([id, r]) => pending[id] && r.fail > 0).map(([id]) => id);
    console.log(`\n${title}: ${pass} passed, ${fail} failed, ${pend} pending${open.length ? ' (open: ' + open.join(', ') + ')' : ''}`);
    if (failures.length) console.log('FAILURES:\n  ' + failures.join('\n  '));
    return fail ? 1 : 0;
  }
  return { check, section, done, byId };
}
