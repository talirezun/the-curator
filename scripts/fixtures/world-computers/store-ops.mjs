#!/usr/bin/env node
// scripts/fixtures/world-computers/store-ops.mjs — run a list of working-state
// operations through The Curator's OWN store (src/brain/working-state.js), each
// at a chosen time, for the multi-computer world (scripts/world-computers.mjs).
//
// Run as a CHILD process whose env already points the test seams
// (CURATOR_TEST_DOMAINS_DIR, CURATOR_TEST_USER_DATA_DIR, HOME) at ONE
// computer's throwaway folders, so the store resolves that computer's paths and
// stamps that computer's machine segment (`.curator-machine-id` in its user
// data). Nothing here touches a real folder.
//
//   node store-ops.mjs '<json array of ops>'
//   op = { op: 'createProject', at, domain, project, brief }
//      | { op: 'saveFoundation', at, domain, project, slug, role, title, text, readFirst? }
//      | { op: 'save', at, domain, project, scope, harness, model, headline, nowState, nextSteps?, decisions? }
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ops = JSON.parse(process.argv[2] || '[]');
const RealDate = Date;
let now = RealDate.now();
class FakeDate extends RealDate {
  constructor(...a) { if (a.length === 0) super(now); else super(...a); }
  static now() { return now; }
}
globalThis.Date = FakeDate;
const ws = await import(pathToFileURL(path.join(REPO, 'src/brain/working-state.js')).href);
const must = (r, what) => { if (!r || r.ok === false) { console.error(what + ' failed: ' + JSON.stringify(r)); process.exit(1); } return r; };
for (const o of ops) {
  now = o.at ? RealDate.parse(o.at) : RealDate.now();
  if (o.op === 'createProject') {
    must(await ws.createProject(o.domain, o.project, { brief: o.brief }), 'createProject ' + o.project);
  } else if (o.op === 'saveFoundation') {
    must(await ws.saveFoundation(o.domain, o.project, { slug: o.slug, role: o.role, title: o.title, text: o.text }), 'saveFoundation ' + o.slug);
    if (o.readFirst) await ws.setFoundationReadFirst(o.domain, o.project, o.slug, true);
  } else if (o.op === 'save') {
    must(await ws.saveWorkingState(o.domain, { project: o.project, scope: o.scope, harness: o.harness, model: o.model, replace: true,
      headline: o.headline, nowState: o.nowState, nextSteps: o.nextSteps || [], decisions: o.decisions || [] }), 'save ' + o.project + '/' + o.scope);
  } else {
    console.error('unknown op ' + o.op); process.exit(1);
  }
}
process.exit(0);
