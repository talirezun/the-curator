/**
 * own-temp.cjs — a suite deletes the folders IT made, also when it fails or is interrupted.
 *
 *   const { removeOnExit } = require('./test-helpers/own-temp');
 *   const base = removeOnExit(fs.mkdtempSync(path.join(os.tmpdir(), 'curator-x-')));
 *
 * Only the paths handed to removeOnExit are ever removed. Runs on normal exit, process.exit(),
 * an uncaught throw, SIGINT and SIGTERM. (SIGKILL cannot be caught; the runner's private temp
 * root, scripts/test-helpers/temp-root.js, covers that case for a full or named run.)
 */
'use strict';
const fs = require('fs');

const owned = new Set();
let installed = false;

function removeAll() {
  for (const p of owned) { try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }); } catch { /* best effort */ } }
  owned.clear();
}

function removeOnExit(p) {
  owned.add(p);
  if (!installed) {
    installed = true;
    process.on('exit', removeAll);
    for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(sig, () => { removeAll(); process.exit(code); });
  }
  return p;
}

module.exports = { removeOnExit, removeAll };
