/**
 * overlap-world.mjs — An invented, awkward long-used knowledge folder for e2e-home-overlap.mjs.
 *
 * Produces at 'week' range:
 *   a) a busy project whose sub-line reads "76 handoffs and 20 plans · changed hands 43×" (two agents alternating
 *      with spec saves in the orchestrator's journal);
 *   b) merged tasks inside the shown week (plan-history spec diffs transitioning tasks to merged), so green .wk-mk
 *      signs stand under the boxes in the newest days;
 *   c) quiet projects without a handoff, long project names, and a finished plan with 11 tasks (some merged without
 *      a time, some merged by the person);
 *   d) letters over bars (.wk-lt b).
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { writePair, writeDomain, writeComputer, HERE, THERE } from './work-world.mjs';

export { HERE, THERE };
export const BUSY_PROJECT = 'observatory-field-calibration-suite';
export const SECOND_PROJECT = 'archival-plate-digitisation-pipeline';
export const FINISHED_PROJECT = 'botanical-herbarium-catalogue-viewer';
export const PLAIN_PROJECT = 'coastal-tide-gauge-archive';
export const QUIET_PROJECTS = Object.freeze([
  'meridian-transit-almanac',
  'seismic-drum-recorder-notes',
  'lighthouse-optic-maintenance',
  'harbour-signal-lantern-index',
]);

const HEADLINES = [
  'Calibration table aligned with the dome controller reading',
  'Checked mirror thermal compensation against night log',
  'Trimmed duplicate sensor entries from the batch export',
  'Shutter drift curve updated for low-angle exposures',
  'Verified offline cache survives a power cycle',
  'Rebuilt plate index with corrected focal lengths',
  'Added fallback label for missing station telemetry',
  'Cleaned stale lock files from the overnight run',
];

function specFile({ project, version, orchestrator, agents, savedAt, merged, goal, taskLines }) {
  const head = [
    '---',
    'curator-spec: 1',
    `project: ${project}`,
    `version: ${version}`,
    `orchestrator: ${orchestrator}`,
    `agents: ${agents.join(', ')}`,
    `saved: ${new Date(savedAt).toISOString()}`,
    ...(merged && merged.length ? [`merged: ${merged.map(([id, ms]) => `${id}=${new Date(ms).toISOString()}`).join(', ')}`] : []),
    '---',
  ].join('\n');
  return `${head}\n# Spec: ${project}\n\n## Goal\n\n${goal}\n\n## Tasks\n\n${taskLines.join('\n')}\n`;
}

function writeOrchestration(domains, domain, project, orchestratorScope, orchestratorMachine, sinceAt) {
  writeFileSync(
    path.join(domains, domain, 'state', project, 'project.json'),
    JSON.stringify({
      version: 1,
      orchestration: {
        v: 1,
        on: true,
        orchestrator: { scope: orchestratorScope, machine: orchestratorMachine },
        excluded: [],
        since: new Date(sinceAt).toISOString(),
        by: orchestratorMachine,
        version: 1,
      },
    }, null, 2) + '\n',
  );
}

/** Build the awkward world ending at or before `now` (every save inside the 7-day week and strictly <= `now`). */
export function writeOverlapWorld(domains, now = Date.now()) {
  const D = 'projects';
  // Before 21:00 local time, anchor on yesterday 21:00 so all 08:00..20:55 saves stay <= now and within the 7-day week.
  let end = now;
  if (new Date(end).getHours() < 21) {
    const d = new Date(end);
    end = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 21, 0, 0, 0).getTime();
  }
  const at = (back, h, m = 0) => {
    const d = new Date(end);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, h, m, 0, 0).getTime();
  };

  writeDomain(domains, D, [BUSY_PROJECT, SECOND_PROJECT, FINISHED_PROJECT, PLAIN_PROJECT, ...QUIET_PROJECTS]);
  writeComputer(domains, 'cc22dd', 'Travel MacBook');

  const CC = `claude-code/${HERE}`;
  const AG = `antigravity/${HERE}`;
  const CX = `codex/${THERE}`;

  // ── 1. Busy orchestrated project: 76 handoffs, 20 plans, ~43 hand changes, merged marks in newest days ──
  {
    const tasks = [
      { id: 'T-001', title: 'Dome azimuth encoder zero-point offset check', by: AG },
      { id: 'T-002', title: 'Thermal drift table for primary mirror cell', by: CX },
      { id: 'T-003', title: 'Filter wheel homing sequence after cold start', by: AG },
      { id: 'T-004', title: 'Barometer pressure correction in refraction model', by: CX },
      { id: 'T-005', title: 'Nightly dark-frame median stack verification', by: AG },
      { id: 'T-006', title: 'Export calibration summary to archive manifest', by: CX },
      { id: 'T-007', title: 'Calibrate twilight shutter drift curve on dome controller', by: AG },
      { id: 'T-008', title: 'Verify telemetry packet checksums across observatory mirrors', by: CX, review: CC, pr: '#42', merge: 'you' },
      { id: 'T-009', title: 'Document offline fallback procedure for weather station display', by: AG },
    ];
    const stateOf = new Map(tasks.map((t) => [t.id, 'todo']));
    const recOf = (t) => ({
      id: t.id, title: t.title, state: stateOf.get(t.id), by: t.by,
      ...(t.review ? { review: t.review } : {}), ...(t.pr ? { pr: t.pr } : {}),
    });

    const ccSaves = [];
    const agSaves = [];
    const cxSaves = [];

    // 76 handoffs across back = 5..0: 12, 12, 13, 13, 13, 13.
    // Pattern alternates claude-code / antigravity (with occasional codex) to produce >40 hand changes.
    const perDay = [12, 12, 13, 13, 13, 13];
    let seq = 0;
    for (let di = 0; di < perDay.length; di++) {
      const back = 5 - di;
      const count = perDay[di];
      for (let j = 0; j < count; j++) {
        const totalMin = 8 * 60 + Math.floor((j * 12 * 60) / count);
        const t = at(back, Math.floor(totalMin / 60), totalMin % 60);
        const hl = HEADLINES[seq % HEADLINES.length] + ` (#${seq + 1})`;
        const body = seq === 75
          ? 'All six baseline calibration tasks merged.\n\n## Next steps\n\n- Answer the twilight shutter drift baseline question and merge PR #42 after verifying telemetry checksums\n'
          : undefined;
        // Group a few saves so hand changes land around 43 while still alternating frequently across days.
        const slot = seq % 5;
        if (slot === 0 || slot === 1) {
          ccSaves.push({ at: t, harness: 'claude-code', headline: hl, ...(body ? { body } : {}) });
        } else if (slot === 2 || slot === 3) {
          agSaves.push({ at: t, harness: 'antigravity', headline: hl });
        } else {
          cxSaves.push({ at: t, harness: 'codex', headline: hl });
        }
        seq++;
      }
    }

    // 20 spec saves (versions 1..20) by claude-code across back = 5..0; T-001..T-006 merge in back = 1 and back = 0.
    const specPlan = [
      { back: 5, h: 9, m: 15, init: true },
      { back: 5, h: 13, m: 15, id: 'T-001', state: 'in-progress' },
      { back: 5, h: 17, m: 15, id: 'T-002', state: 'in-progress' },
      { back: 4, h: 10, m: 15, id: 'T-001', state: 'in-review' },
      { back: 4, h: 14, m: 15, id: 'T-003', state: 'in-progress' },
      { back: 4, h: 18, m: 15, id: 'T-002', state: 'in-review' },
      { back: 3, h: 9, m: 15, id: 'T-004', state: 'in-progress' },
      { back: 3, h: 13, m: 15, id: 'T-003', state: 'in-review' },
      { back: 3, h: 17, m: 15, id: 'T-005', state: 'in-progress' },
      { back: 2, h: 10, m: 15, id: 'T-004', state: 'in-review' },
      { back: 2, h: 14, m: 15, id: 'T-006', state: 'in-progress' },
      { back: 2, h: 18, m: 15, id: 'T-005', state: 'in-review' },
      { back: 1, h: 9, m: 15, id: 'T-006', state: 'in-review' },
      { back: 1, h: 12, m: 15, id: 'T-001', state: 'merged' },
      { back: 1, h: 15, m: 15, id: 'T-002', state: 'merged' },
      { back: 1, h: 18, m: 15, id: 'T-003', state: 'merged' },
      { back: 0, h: 9, m: 15, id: 'T-007', state: 'blocked' },
      { back: 0, h: 12, m: 15, id: 'T-004', state: 'merged' },
      { back: 0, h: 15, m: 15, id: 'T-005', state: 'merged' },
      { back: 0, h: 18, m: 15, id: 'T-006', state: 'merged' },
    ];
    const mergedTimes = [];
    let v1At = 0;
    let v20At = 0;
    specPlan.forEach((step, idx) => {
      const version = idx + 1;
      const t = at(step.back, step.h, step.m);
      if (version === 1) v1At = t;
      v20At = t;
      if (step.init) {
        ccSaves.push({
          at: t,
          kind: 'spec',
          version,
          harness: 'claude-code',
          headline: 'Spec v1: initial calibration plan',
          changed: tasks.map((x) => x.id),
          plan: { of: tasks.length, tasks: tasks.map(recOf) },
        });
      } else {
        stateOf.set(step.id, step.state);
        if (step.state === 'merged') mergedTimes.push([step.id, t]);
        const target = tasks.find((x) => x.id === step.id);
        ccSaves.push({
          at: t,
          kind: 'spec',
          version,
          harness: 'claude-code',
          headline: `Spec v${version}: ${step.id} ${step.state}`,
          changed: [step.id],
          plan: { of: tasks.length, tasks: [recOf(target)] },
        });
      }
    });

    const plannerDir = writePair(domains, { domain: D, project: BUSY_PROJECT, scope: 'claude-code', machine: HERE, saves: ccSaves });
    writePair(domains, { domain: D, project: BUSY_PROJECT, scope: 'antigravity', machine: HERE, saves: agSaves });
    writePair(domains, { domain: D, project: BUSY_PROJECT, scope: 'codex', machine: THERE, saves: cxSaves });
    writeOrchestration(domains, D, BUSY_PROJECT, 'claude-code', HERE, v1At);

    const specLines = [
      `- [x] T-001 Dome azimuth encoder zero-point offset check | status: merged | by: ${AG}`,
      `- [x] T-002 Thermal drift table for primary mirror cell | status: merged | by: ${CX}`,
      `- [x] T-003 Filter wheel homing sequence after cold start | status: merged | by: ${AG}`,
      `- [x] T-004 Barometer pressure correction in refraction model | status: merged | by: ${CX}`,
      `- [x] T-005 Nightly dark-frame median stack verification | status: merged | by: ${AG}`,
      `- [x] T-006 Export calibration summary to archive manifest | status: merged | by: ${CX}`,
      `- [ ] T-007 Calibrate twilight shutter drift curve on dome controller | status: blocked | by: ${AG} | note: Should the twilight curve use the winter baseline or the spring baseline?`,
      `- [ ] T-008 Verify telemetry packet checksums across observatory mirrors | status: in-review | by: ${CX} | review: ${CC} | pr: #42 | merge: you`,
      `- [ ] T-009 Document offline fallback procedure for weather station display | status: in-progress | by: ${AG}`,
    ];
    writeFileSync(
      path.join(plannerDir, 'SPEC.md'),
      specFile({
        project: BUSY_PROJECT,
        version: 20,
        orchestrator: CC,
        agents: [CC, AG, CX],
        savedAt: v20At,
        merged: mergedTimes,
        goal: 'Keep every observatory dome sensor calibrated and verified offline.',
        taskLines: specLines,
      }),
    );
  }

  // ── 2. Second active orchestrated project with long name & merged marks ──
  {
    const tasks = [
      { id: 'T-001', title: 'Flat-field illumination profile for glass plate scanner', by: CX },
      { id: 'T-002', title: 'Lossless TIFF metadata writer for plate envelopes', by: AG },
      { id: 'T-003', title: 'Batch checksum verifier for overnight plate transfers', by: CX, review: CC },
      { id: 'T-004', title: 'Contrast preview generator for damaged emulsion edges', by: AG, review: CC, pr: '#19' },
    ];
    const cc = [];
    const ag = [];
    const cx = [];
    for (let i = 0; i < 6; i++) {
      const back = 4 - Math.min(4, Math.floor(i * 5 / 6));
      cc.push({ at: at(back, 9 + (i % 4) * 2, 10), harness: 'claude-code', headline: HEADLINES[i % HEADLINES.length], ...(i === 5 ? { body: 'Scanner pipeline running.\n\n## Next steps\n\n- Review PR #19 for emulsion edge contrast\n' } : {}) });
      ag.push({ at: at(back, 10 + (i % 4) * 2, 20), harness: 'antigravity', headline: HEADLINES[(i + 2) % HEADLINES.length] });
      cx.push({ at: at(back, 11 + (i % 4) * 2, 30), harness: 'codex', headline: HEADLINES[(i + 4) % HEADLINES.length] });
    }
    const v1At = at(4, 8, 30);
    const v2At = at(2, 14, 30);
    const v3At = at(1, 16, 30);
    const v4At = at(0, 17, 30);
    cc.push(
      { at: v1At, kind: 'spec', version: 1, harness: 'claude-code', headline: 'Spec v1: plate pipeline', changed: tasks.map((x) => x.id), plan: { of: 4, tasks: tasks.map((x) => ({ ...x, state: 'todo' })) } },
      { at: v2At, kind: 'spec', version: 2, harness: 'claude-code', headline: 'Spec v2: T-001 in-review', changed: ['T-001'], plan: { of: 4, tasks: [{ ...tasks[0], state: 'in-review' }] } },
      { at: v3At, kind: 'spec', version: 3, harness: 'claude-code', headline: 'Spec v3: T-001 merged', changed: ['T-001'], plan: { of: 4, tasks: [{ ...tasks[0], state: 'merged' }] } },
      { at: v4At, kind: 'spec', version: 4, harness: 'claude-code', headline: 'Spec v4: T-002 merged', changed: ['T-002'], plan: { of: 4, tasks: [{ ...tasks[1], state: 'merged' }] } },
    );
    const plannerDir = writePair(domains, { domain: D, project: SECOND_PROJECT, scope: 'claude-code', machine: HERE, saves: cc });
    writePair(domains, { domain: D, project: SECOND_PROJECT, scope: 'antigravity', machine: HERE, saves: ag });
    writePair(domains, { domain: D, project: SECOND_PROJECT, scope: 'codex', machine: THERE, saves: cx });
    writeOrchestration(domains, D, SECOND_PROJECT, 'claude-code', HERE, v1At);
    writeFileSync(
      path.join(plannerDir, 'SPEC.md'),
      specFile({
        project: SECOND_PROJECT,
        version: 4,
        orchestrator: CC,
        agents: [CC, AG, CX],
        savedAt: v4At,
        merged: [['T-001', v3At], ['T-002', v4At]],
        goal: 'Digitise fragile glass plates with repeatable exposure and lossless metadata.',
        taskLines: [
          `- [x] T-001 Flat-field illumination profile for glass plate scanner | status: merged | by: ${CX}`,
          `- [x] T-002 Lossless TIFF metadata writer for plate envelopes | status: merged | by: ${AG}`,
          `- [ ] T-003 Batch checksum verifier for overnight plate transfers | status: todo | by: ${CX} | review: ${CC}`,
          `- [ ] T-004 Contrast preview generator for damaged emulsion edges | status: in-review | by: ${AG} | review: ${CC} | pr: #19`,
        ],
      }),
    );
  }

  // ── 3. Finished plan with 11 tasks (some merged without a time, some merged by the person) ──
  {
    const finishedTasks = [
      { id: 'T-001', title: 'Specimen sheet barcode parser for archival folders', by: AG, mergeTime: at(3, 11, 0) },
      { id: 'T-002', title: 'Collector handwriting index lookup table', by: CX, merge: 'you', mergeTime: at(3, 15, 0) },
      { id: 'T-003', title: 'Latin genus synonym normaliser for 19th-century labels', by: AG, mergeTime: at(2, 10, 0) },
      { id: 'T-004', title: 'High-contrast leaf vein zoom preset for curators', by: CX, mergeTime: at(2, 14, 0) },
      { id: 'T-005', title: 'Drawer location cross-reference export for print', by: AG, merge: 'you', mergeTime: at(1, 11, 0) },
      { id: 'T-006', title: 'Offline thumbnail cache for field tablet visits', by: CX, mergeTime: at(1, 16, 0) },
      { id: 'T-007', title: 'Collection date range filter with uncertain-year support', by: AG, mergeTime: at(0, 14, 0) },
      // Merged without a time (omitted from SPEC.md `merged:` front matter):
      { id: 'T-008', title: 'Legacy cabinet numbering migration from card catalogue', by: CX },
      { id: 'T-009', title: 'Press-sheet condition flag vocabulary and legend', by: AG, merge: 'you' },
      { id: 'T-010', title: 'Duplicate accession detector across regional annexes', by: CX },
      { id: 'T-011', title: 'Curator sign-off notes export for annual audit binder', by: AG, merge: 'you' },
    ];
    const v1At = at(3, 8, 30);
    const v2At = at(0, 14, 0);
    const cc = [
      { at: at(3, 9, 0), harness: 'claude-code', headline: 'Started herbarium catalogue plan' },
      { at: at(2, 11, 0), harness: 'claude-code', headline: 'Reviewed genus synonym rules' },
      { at: at(1, 12, 0), harness: 'claude-code', headline: 'Checked offline thumbnail cache' },
      { at: at(0, 13, 30), harness: 'claude-code', headline: 'Wrapped up final herbarium catalogue tasks', body: 'All eleven tasks merged.\n\n## Next steps\n\n- Archive the finished herbarium viewer release notes\n' },
      { at: v1At, kind: 'spec', version: 1, harness: 'claude-code', headline: 'Spec v1: herbarium plan', changed: finishedTasks.map((t) => t.id), plan: { of: 11, tasks: finishedTasks.map((t) => ({ id: t.id, title: t.title, state: 'todo', by: t.by })) } },
      { at: v2At, kind: 'spec', version: 2, harness: 'claude-code', headline: 'Spec v2: T-007 merged', changed: ['T-007'], plan: { of: 11, tasks: [{ id: 'T-007', title: finishedTasks[6].title, state: 'merged', by: AG }] } },
    ];
    const ag = [
      { at: at(3, 10, 0), harness: 'antigravity', headline: 'Built barcode parser for archival folders' },
      { at: at(2, 9, 30), harness: 'antigravity', headline: 'Normalised genus synonyms' },
      { at: at(1, 10, 30), harness: 'antigravity', headline: 'Exported drawer location table' },
      { at: at(0, 12, 30), harness: 'antigravity', headline: 'Finished date range filter' },
    ];
    const cx = [
      { at: at(2, 13, 30), harness: 'codex', headline: 'Added leaf vein zoom preset' },
      { at: at(1, 15, 30), harness: 'codex', headline: 'Verified tablet thumbnail cache' },
    ];
    const plannerDir = writePair(domains, { domain: D, project: FINISHED_PROJECT, scope: 'claude-code', machine: HERE, saves: cc });
    writePair(domains, { domain: D, project: FINISHED_PROJECT, scope: 'antigravity', machine: HERE, saves: ag });
    writePair(domains, { domain: D, project: FINISHED_PROJECT, scope: 'codex', machine: THERE, saves: cx });
    writeOrchestration(domains, D, FINISHED_PROJECT, 'claude-code', HERE, v1At);
    writeFileSync(
      path.join(plannerDir, 'SPEC.md'),
      specFile({
        project: FINISHED_PROJECT,
        version: 2,
        orchestrator: CC,
        agents: [CC, AG, CX],
        savedAt: v2At,
        merged: finishedTasks.filter((t) => t.mergeTime).map((t) => [t.id, t.mergeTime]),
        goal: 'Make every pressed specimen sheet searchable offline by barcode, genus and drawer.',
        taskLines: finishedTasks.map((t) => `- [x] ${t.id} ${t.title} | status: merged | by: ${t.by}${t.merge ? ` | merge: ${t.merge}` : ''}`),
      }),
    );
  }

  // ── 4. Plain unorchestrated project (sits in Home's fold and in All projects "without a plan") ──
  {
    writePair(domains, {
      domain: D,
      project: PLAIN_PROJECT,
      scope: 'claude-code',
      machine: HERE,
      saves: [
        { at: at(3, 10, 0), harness: 'claude-code', headline: 'Parsed tide gauge CSV headers' },
        { at: at(2, 15, 0), harness: 'claude-code', headline: 'Fixed spring-tide peak rounding' },
        { at: at(1, 10, 0), harness: 'claude-code', headline: 'Checked station datum offsets', body: 'Datum offsets match.\n\n## Next steps\n\n- Compare harbour sensor logs against 2025 baseline\n' },
      ],
    });
    writePair(domains, {
      domain: D,
      project: PLAIN_PROJECT,
      scope: 'codex',
      machine: THERE,
      saves: [
        { at: at(2, 11, 0), harness: 'codex', headline: 'Imported buoy archive snapshots' },
      ],
    });
  }
}
