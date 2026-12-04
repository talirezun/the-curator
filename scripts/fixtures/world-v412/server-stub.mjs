// scripts/fixtures/world-v412/server-stub.mjs — preloaded into the server
// (`node --import …/server-stub.mjs src/server.js`) for the v4.12.0 world.
// Only what a test world must not touch on the real computer is answered
// here; every route and every reading is otherwise the app's own:
//   · Time Machine: "no backup disk" (never this Mac's real tmutil answer);
//   · Show in Finder: recorded, never opens Finder;
//   · the OS computer name: "Tali’s Mac mini" (the editor's hint);
//   · no outbound network: any non-local fetch answers 503.
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const imp = (p) => import(pathToFileURL(path.join(REPO, p)).href);

const tm = await imp('src/brain/time-machine.js');
tm.__setTimeMachineDepsForTest({
  platform: 'darwin', exists: () => true, home: process.env.HOME || null,
  execFile: (f, a, o, cb) => cb(null, 'tmutil: No destinations configured.\n', ''),
});
const comp = await imp('src/brain/computers.js');
if (typeof comp.__setOsNameForTest === 'function') comp.__setOsNameForTest(() => 'Tali’s Mac mini');
const routes = await imp('src/routes/sync.js');
globalThis.__worldReveals = [];
routes.__setOriginalsRevealerForTest((dir, cb) => { globalThis.__worldReveals.push(dir); cb(null); });
routes.__setRevealPlatformForTest(() => 'darwin');

const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  let host = '';
  try { host = new URL(String(url && url.url ? url.url : url)).hostname; } catch { /* relative */ }
  if (host === 'localhost' || host === '127.0.0.1' || host === '') return realFetch(url, opts);
  return new Response('{}', { status: 503 });
};
