// scripts/fixtures/setup-e2e-preload.mjs — preloaded into the server by
// scripts/e2e-setup.mjs only (`node --import world-v412/server-stub.mjs
// --import setup-e2e-preload.mjs src/server.js`).
//
// Under a test world the app never probes this computer for agent harness
// commands (harness-detect.js probesDisabled: CURATOR_TEST_INSTALL_HOME), so a
// fake vendor binary on PATH would never be found. It also marks the Claude
// app as found here, so Setup may create its settings file in the FAKE home
// (the json-merge writer, which Undo can put back). This hands the Setup
// routes the FAKE `codex` the suite wrote in the OS temp folder, through the
// routes' own documented test seam (setup-connect.js __setSetupDeps): the
// planner then takes the vendor-cli path and the executor really runs that
// fake (vendor-cli.js refuses any binary outside the temp folder under a test
// process, so the maintainer's real `codex` can never run here).
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const fake = process.env.CURATOR_E2E_FAKE_CODEX;
if (fake && path.isAbsolute(fake)) {
  const r = await import(pathToFileURL(path.join(REPO, 'src/routes/setup-connect.js')).href);
  r.__setSetupDeps({ clis: { checked: true, byBin: { codex: fake } }, detected: { codex: true, 'claude-desktop': true } });
}
