// scripts/fixtures/memo-clock.mjs: preloaded into the server by idle-server.mjs (`heldClock: true`),
// AFTER resource-probe.mjs. The clock of the app's kept git readings (git-limit.js memo()), held and
// moved over the IPC channel, so "nothing changed" can be asked without "and a lifetime ran out"
// depending on how fast this computer is:
//   { clock: n, hold: true }     stop it where it is
//   { clock: n, forwardMs: ms }  move it on (held or not); it never goes back
//   { clock: n, hold: false }    let it run on from there
// Each is answered with { clock: n }. Until the first message it is the real time.
import { __resetGitLimit } from '../../src/brain/git-limit.js';

let ahead = 0;
let heldAt = null;
const now = () => (heldAt === null ? Date.now() + ahead : heldAt);
__resetGitLimit({ now });

if (process.send) {
  process.on('message', (m) => {
    if (!m || m.clock === undefined) return;
    if (m.forwardMs > 0) { if (heldAt === null) ahead += m.forwardMs; else heldAt += m.forwardMs; }
    if (m.hold === true && heldAt === null) heldAt = now();
    if (m.hold === false && heldAt !== null) { ahead = Math.max(ahead, heldAt - Date.now()); heldAt = null; }
    process.send({ clock: m.clock });
  });
  if (process.channel && process.channel.unref) process.channel.unref();
}
