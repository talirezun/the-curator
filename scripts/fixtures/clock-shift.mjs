// scripts/fixtures/clock-shift.mjs — preloaded (`--import`) into the servers and
// the agents of a simulated world, so "a week later" needs no waiting.
// CURATOR_TEST_CLOCK_SHIFT_MS moves what Date says; timers are not touched.
// What other programs stamp (git, the file system) keeps the real time.
// `shiftSource(ms)` is the same for a browser page.
export const shiftSource = (ms) => `(() => { const Real = Date; const ms = ${Number(ms) || 0}; if (!ms) return;
  const now = () => Real.now() + ms;
  globalThis.Date = new Proxy(Real, {
    construct: (t, a, nt) => Reflect.construct(t, a.length ? a : [now()], nt),
    apply: () => new Real(now()).toString(),
    get: (t, k) => (k === 'now' ? now : Reflect.get(t, k)),
  }); })();`;
const ms = Number(process.env.CURATOR_TEST_CLOCK_SHIFT_MS) || 0;
// eslint-disable-next-line no-eval
if (ms) (0, eval)(shiftSource(ms));
