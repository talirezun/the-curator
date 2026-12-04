#!/usr/bin/env node
// scripts/fixtures/world-v412/save-as.mjs — ONE working-state save, made by the
// app's own store (src/brain/working-state.js) at a chosen time, for the
// v4.12.0 world (world.mjs). Run as a child process so the store resolves
// ITS paths from the env it is given (CURATOR_TEST_DOMAINS_DIR,
// CURATOR_TEST_USER_DATA_DIR): the world's two computers are two such pairs.
//
//   node save-as.mjs '<json>'   json = { at, domain, project, scope, harness,
//                                        model, headline, nowState, nextSteps }
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const o = JSON.parse(process.argv[2]);
const at = Date.parse(o.at);
const RealDate = Date;
class FakeDate extends RealDate {
  constructor(...a) { if (a.length === 0) super(at); else super(...a); }
  static now() { return at; }
}
globalThis.Date = FakeDate;
const ws = await import(pathToFileURL(path.join(REPO, 'src/brain/working-state.js')).href);
const r = await ws.saveWorkingState(o.domain, {
  project: o.project, scope: o.scope, harness: o.harness, model: o.model, replace: true,
  headline: o.headline, nowState: o.nowState, nextSteps: o.nextSteps || [],
});
if (!r || r.ok === false) { console.error('save failed:', JSON.stringify(r)); process.exit(1); }
process.exit(0);
