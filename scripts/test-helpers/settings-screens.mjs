// scripts/test-helpers/settings-screens.mjs — v4.17.0 (package P2): the REAL
// Settings page (views/settings.js, mounted in plain Node by
// settings-world.mjs over the settings fixtures) painted tab by tab in Simple
// and Pro, printed as JSON lines {name, pro, html} for
// scripts/test-one-control-per-action.js (G1), which runs it in a CHILD
// process: the settings harness installs its own module hooks (app.js,
// memory.js), and one process may hold only one set.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { world, mount, setPro, settle, lastMain, settingsModule } from './settings-world.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const FIX = JSON.parse(readFileSync(join(ROOT, 'scripts/test-helpers/settings-fixtures.json'), 'utf8'));
const M = await import('../../src/public/next/views/settings/model.js');
const T = settingsModule.__testing;
const clone = (o) => JSON.parse(JSON.stringify(o));
const out = [];
for (const tab of M.SETTINGS_TAB_IDS) {
  for (const pro of [false, true]) {
    world.answers = Object.assign(Object.create(null), clone(FIX), tab === 'storage'
      ? { '/api/config/github-read-token': { ok: true, present: true, last4: '7c2e', kind: 'fine-grained' } } : {});
    world.writeGate.busy = false;
    await setPro(pro);
    await mount({ section: tab });
    await settle(30);
    out.push({ name: 'Settings · ' + tab + ' · ' + (pro ? 'Pro' : 'Simple'), pro, html: lastMain() });
  }
}
// A key row opened (Simple): the provider's own row, every key task in Simple.
world.answers = Object.assign(Object.create(null), clone(FIX));
await setPro(false);
await mount({ section: 'providers' });
await settle(30);
T.state.stgKeyOpen = 'gemini'; T.repaint(); await settle(10);
out.push({ name: 'Settings · providers · a key row open · Simple', pro: false, html: lastMain() });
process.stdout.write(JSON.stringify(out));
