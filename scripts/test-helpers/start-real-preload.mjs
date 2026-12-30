/**
 * start-real-preload.mjs: loaded with `node --import` before src/server.js by e2e-start-real.mjs. The REAL routes of a start list, over
 * a fake home with agent apps on it (start-world.mjs). START_KILL_AT=<step>: the server kills itself there, as in a power cut.
 * START_STEP_MS: each step takes this long, so that a person could see it.
 */
import { load } from './start-world.mjs';
const { CURATOR_TEST_INSTALL_HOME: HOME, CURATOR_TEST_USER_DATA_DIR: UD, CURATOR_TEST_DOMAINS_DIR: DOM, START_KILL_AT: at, START_STEP_MS: ms } = process.env;
if (/server\.js$/.test(process.argv[1] || '')) {
  await load({ HOME, UD, DOM });
  const { __setStartDepsForTest } = await import('../../src/routes/start.js');
  __setStartDepsForTest({ afterStep: async (name) => { if (name === at) process.kill(process.pid, 'SIGKILL'); if (/^[\w-]+$/.test(name) && Number(ms)) await new Promise((r) => { setTimeout(r, Number(ms)); }); } });
}
