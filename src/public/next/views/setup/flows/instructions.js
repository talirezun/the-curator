// views/setup/flows/instructions.js — A PROJECT'S AGENT INSTRUCTIONS,
// GUIDED (v4.17.0, F; owner A10 + A13, contract §3.5.3–3.5.4).
//
// 1 What it needs: the project's folder is scanned (read-only, POST
//   /instructions/scan) and Setup says which agent harness on this computer
//   reads which file, and what the rule recommends (prefer adding to a file
//   that exists; GEMINI.md is never written). For a file the project's
//   repository does not track yet: "Keep it on this computer only" (the
//   approved .git/info/exclude, with its trade-off said).
// 2 What changes: the installer's preview (POST /instructions/plan), then WHO
//   does it (A6): "Connect it for me" (the press) or "Let my agent do it" (the
//   prompt; the agent may commit and push).
// 3 Done: the outcome, and "Commit and push it to share it with your other
//   computers" unless kept on this computer only. The app never commits.
//
// Before package I's routes exist (404), the flow uses the installer's v4.16
// path: the instructions part of /plan for the harnesses on this computer.

import { button } from '../../../shared/button.js';
import { drawerGroup } from '../../../shared/drawer.js';
import { rowName } from '../../../shared/agent-name.js';
import { planModel } from '../model.js';
import { esc, words, railHtml, refusalHtml, directionsHtml, mainActs, outcomeHtml, missing, saidLine } from './common.js';
import { undoHtml, undoButton, undoPress, cardChangesHtml, changeLines } from './common.js';

export const STEPS = Object.freeze(['What it needs', 'What changes', 'Done']);
const BLOCK_WORD = { current: 'up to date', older: 'an earlier section · Update available', none: 'no Curator section', edited: 'up to date, with your own words', custom: 'your own working-state section · left as it is', 'wrong-project': 'names another project', unreadable: 'could not be read' };
const hname = (id) => (id === 'claude-desktop' ? 'the ' : '') + rowName(id);
const list = (a) => (a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

/** The scan's file rows for the drawer group. Pure. */
export function scanRows(scan) {
  const here = Array.isArray(scan && scan.harnessesHere) ? scan.harnessesHere : [];
  return (Array.isArray(scan && scan.files) ? scan.files : []).filter((f) => f && f.name).map((f) => {
    const readers = (Array.isArray(f.readBy) ? f.readBy : []).filter((h) => here.indexOf(h) !== -1).map(hname);
    const g = f.git || null;
    const gitWord = !g ? '' : g.ignored ? 'kept on this computer (git-ignored)' : g.uncommitted ? 'not committed yet · your other computers won’t get it' : g.unpushed ? 'not pushed yet' : g.behind ? 'older here · update it with git pull' : g.tracked ? '' : 'not in the project’s repository yet';
    const state = !f.present ? 'off' : (f.block === 'current' || f.block === 'edited') ? (g && (g.uncommitted || g.unpushed) ? 'waiting' : 'ready') : (f.block === 'older' || f.block === 'custom') ? 'waiting' : f.name === 'GEMINI.md' ? 'off' : 'needs-you';
    // B2: a link to another instruction file is said as that file.
    const blockWord = f.linkTo ? 'a link to ' + f.linkTo + ' · gets the same section' : f.importedFrom ? 'points to ' + f.importedFrom + ' · ' + (BLOCK_WORD[f.block] || '') : (BLOCK_WORD[f.block] || '');
    const sub = [f.present ? blockWord : 'not in this folder', readers.length ? 'read here by ' + list(readers) : '', gitWord].filter(Boolean).join(' · ');
    return { kind: f.name === 'GEMINI.md' ? undefined : state, icon: f.name === 'GEMINI.md' ? 'page' : undefined, title: f.name, sub: sub + (f.name === 'GEMINI.md' ? ' · The Curator never writes this file' : ''),
      word: state === 'needs-you' ? 'Needs you' : undefined, name: f.name, present: !!f.present, tracked: !!(g && g.tracked) };
  });
}

/**
 * The apply's outcome, said truly (review m5): only the instruction FILES
 * count ("in 2 files" — `.curator-project` is the project mark, said on its
 * own); a refused part is counted and named; all refused is never "Nothing
 * needed changing". PURE.
 */
export function instructionsOutcome(results, keepLocal) {
  const rs = Array.isArray(results) ? results : [];
  const nameOf = (x) => String((x && (x.name || x.file || x.display || x.path)) || '');
  const isMark = (x) => (x && x.part === 'marker') || /(^|[\\/])\.curator-project$/.test(nameOf(x));
  const isLead = (x) => !!(x && x.leadTo);
  const done = rs.filter((x) => x && ['written', 'created'].indexOf(x.outcome) !== -1);
  const leadFiles = done.filter((x) => !isMark(x) && isLead(x));
  const sectionFiles = done.filter((x) => !isMark(x) && !isLead(x));
  const mark = done.some(isMark);
  const refused = rs.filter((x) => x && x.outcome === 'refused');
  const share = keepLocal ? '' : 'Commit and push it to share it with your other computers.';
  const parts = [];
  if (sectionFiles.length && leadFiles.length) parts.push('The Curator’s section is in ' + (sectionFiles.length === 1 ? 'the file' : sectionFiles.length + ' files') + ', and CLAUDE.md now points to ' + leadFiles[0].leadTo + '.');
  else if (leadFiles.length) parts.push('CLAUDE.md now has one line that points to ' + leadFiles[0].leadTo + '.');
  else if (sectionFiles.length) parts.push('The Curator’s section is in ' + (sectionFiles.length === 1 ? 'the file' : sectionFiles.length + ' files') + '.');
  if (mark) parts.push('The folder is marked as this project.');
  if (refused.length) {
    const why = refused.map((x) => String((x.words && x.words.simple) || nameOf(x) || 'A file')).join(' ');
    parts.push(refused.length + (refused.length === 1 ? ' part was' : ' parts were') + ' not done: ' + why + ' Check again to try once more.');
    return { kind: 'needs-you', text: parts.join(' '), share: sectionFiles.length || leadFiles.length || mark ? share : '' };
  }
  if (!parts.length) return { kind: 'ready', text: 'Nothing needed changing: the section is already there.', share: '' };
  return { kind: 'ready', text: parts.join(' '), share };
}

/**
 * v4.18.0 (P2): every precedence warning on the screen, once each (by code),
 * in plain words. It never shows a code: a warning that arrives
 * as a bare code (the scan's `warn` before v4.18.0) is said by the general
 * refusal sentence instead.
 */
export function warningsHtml(recWarn, conflict) {
  const list = [];
  const seen = new Set();
  const add = (w) => {
    if (!w) return;
    const code = typeof w === 'string' ? w : str0(w.code);
    if (code && seen.has(code)) return;
    if (code) seen.add(code);
    const wd = typeof w === 'object' && w.words ? w.words : null;
    list.push(wd || { simple: 'The file you chose changes which file another agent harness reads.', pro: code ? 'Precedence warning (' + code + ').' : '' });
  };
  if (conflict && Array.isArray(conflict.warn) && conflict.warn.length) conflict.warn.forEach(add);
  else if (conflict) list.push(conflict.words);
  add(recWarn);
  return list.map((w) => refusalHtml(w)).join('');
}
const str0 = (v) => (typeof v === 'string' && v ? v : '');

export const flow = {
  id: 'instructions',
  steps: STEPS,
  init(t) {
    return { domain: t.args.domain, project: t.args.project, step: 1, scan: null, legacy: false, loading: true, files: [], keepLocal: false,
      plan: null, planError: null, applyError: null, busy: false, dir: 'me', outcome: null, copied: null, copyTexts: {}, harnesses: [], runId: null, undo: null,
      card: !!(t.args && t.args.card === true) };
  },
  async load(st, api) {
    const j = await api.post('/api/setup/connect/instructions/scan', { domain: st.domain, project: st.project }).catch(() => null);
    st.loading = false;
    if (missing(j)) {
      // Package I's scan is not on this build: the v4.16 path (instructions part, the harnesses connected here).
      st.legacy = true;
      const ov = api.overview();
      const conn = ov && Array.isArray(ov.sections) ? ov.sections.find((s) => s.id === 'connect') : null;
      st.harnesses = (conn && Array.isArray(conn.items) ? conn.items : []).filter((i) => i && /^harness:/.test(i.id) && i.state === 'ready').map((i) => i.id.slice(8)).filter((h) => h !== 'claude-desktop');
      if (!st.harnesses.length) st.harnesses = ['claude-code'];
    } else if (j.ok === false) {
      st.planError = j.words || { simple: 'The project’s folder could not be read.' };
    } else {
      st.scan = j;
      const rec = j.recommendation || {};
      st.files = [...new Set([].concat(rec.write || [], rec.create || []))];
      // v4.22.0 (C1 F6): every file is fine and only the project's mark is missing: the same one press adds it.
      if (st.card && !st.files.length && !rec.warn) st.files = (j.files || []).filter((f) => f && f.present && f.name !== 'GEMINI.md' && (f.block === 'current' || f.block === 'edited')).map((f) => f.name).slice(0, 2);
      // v4.17.1 (UI2): inside a card, the recommendation is planned at once (what changes shows in place);
      // a warning, or nothing recommended, keeps the choice on screen.
      if (st.card && st.files.length && !rec.warn) { await flow.press('continue', null, st, api); return; }
    }
    api.render();
  },
  /** Nothing would change: the need this was opened from is over. */
  settled: (st) => !!st.plan && !st.outcome && planModel(st.plan, st.project).nothing,
  /** The one Back (the crumb's): the press that goes a step back, or null on the first step. */
  back(st) { return st.card || st.step !== 2 ? null : 'back'; },
  html(st, ctx) {
    const rail = railHtml('Agent instructions', STEPS, st.step, !!st.outcome);
    if (st.loading) return st.card ? '<p class="su-card-s" aria-busy="true">Reading what changes…</p>' : rail + '<p class="su-lead" aria-busy="true">Reading the project’s folder…</p>';
    if (st.step === 3) {
      const undone = !!(st.undo && st.undo.result);
      return rail + (st.outcome && !undone ? outcomeHtml(st.outcome.kind, st.outcome.text, st.outcome.pro) : '') +
        (st.outcome && st.outcome.share && !undone ? '<p class="su-line" data-never-pro>' + esc(st.outcome.share) + '</p>' : '') +
        saidLine(st.copied, st.copyFail) + undoHtml(st, st.project) +
        '<p class="su-acts">' + button({ kind: 'secondary', size: 'sm', label: 'Check again', id: 'su-instr-again', attrs: { 'data-su-act': 'rescan' } }) + undoButton(st) + '</p>';
    }
    if (st.step === 2 && st.card) {
      if (st.planError) return cardChangesHtml({ error: st.planError });
      const pm = planModel(st.plan, st.project);
      return cardChangesHtml({
        lines: changeLines(st.plan),
        note: pm.canConnect ? [pm.backup, st.keepLocal ? 'Kept on this computer only.' : 'The Curator changes the file; it does not commit it.'].filter(Boolean).join(' ') : '',
        nothing: pm.nothing ? 'Nothing would change: the section is already there.' : '',
        verb: pm.canConnect ? { label: 'Update', id: 'su-card-do', act: 'apply', busy: st.busy, busyLabel: 'Updating…' } : null,
        agent: pm.prompt && !pm.nothing ? { id: 'su-card-agent', act: 'agent-go' } : null,
        applyError: st.applyError, said: st.copied, saidText: st.copyFail,
      });
    }
    if (st.card && st.step === 1 && st.busy) return '<p class="su-card-s" aria-busy="true">Reading what changes…</p>';
    if (st.step === 2) {
      if (st.planError) return rail + refusalHtml(st.planError) + mainActs(null);
      const pm = planModel(st.plan, st.project);
      const rows = pm.rows.map((r) => (r.icon ? { icon: r.icon, title: r.title, sub: r.sub } : { kind: r.kind, title: r.title, sub: r.sub, word: r.word, unseen: r.unseen }));
      const canMe = pm.canConnect;
      const dir = canMe ? st.dir : 'agent';
      const primary = dir === 'agent' ? { label: 'Copy the prompt', icon: 'copy', id: 'su-copy-agent', attrs: { 'data-su-act': 'agent-go' } }
        : canMe ? { label: st.busy ? 'Writing…' : 'Add the section', id: 'su-instr-go', attrs: { 'data-su-act': 'apply' }, disabled: st.busy } : null;
      return rail + '<p class="su-plan-line" data-never-pro>' + esc(pm.nothing ? 'Nothing would change: the section is already there.' : pm.line) + '</p>' +
        (rows.length ? drawerGroup({ label: 'In the project’s folder', route: 'this computer', rows }) : '') +
        (pm.backup ? '<p class="su-line su-backup-note" data-never-pro>' + esc(pm.backup) + '</p>' : '') +
        '<p class="su-line su-repo-note" data-never-pro>' + esc(st.keepLocal ? 'Kept on this computer only: your other computers and your team will not get it.' : 'The Curator changes the file; it does not commit it. Let my agent do it may commit and push it.') + '</p>' +
        (pm.prompt && !pm.nothing ? directionsHtml(dir, { agent: { line: 'Copy one prompt into your agent harness. It runs The Curator’s own setup, then may commit and push the file so your other computers get it.' } }) : '') +
        (st.applyError ? refusalHtml(st.applyError) : '') +
        saidLine(st.copied, st.copyFail) +
        mainActs(pm.nothing ? null : primary);
    }
    // Step 1
    if (st.planError) return rail + refusalHtml(st.planError);
    if (st.legacy) {
      return rail + '<p class="su-lead">The Curator adds its section to the instruction file each agent harness here reads: ' + esc(list(st.harnesses.map(hname))) + '.</p>' +
        mainActs({ label: 'Continue', id: 'su-continue', attrs: { 'data-su-act': 'continue' } });
    }
    const sc = st.scan || {};
    const rec = sc.recommendation || {};
    const rows = scanRows(sc);
    const choosable = rows.filter((r) => r.name !== 'GEMINI.md');
    const create = Array.isArray(rec.create) ? rec.create : [];
    for (const n of create) if (!choosable.some((r) => r.name === n)) choosable.push({ name: n, present: false, tracked: false });
    const picks = '<div class="su-pick" role="group" aria-label="Add The Curator’s section to">' + choosable.map((r) =>
      '<label class="su-opt"><input type="checkbox" class="cur-check" data-su-act="file" data-su-value="' + esc(r.name) + '"' + (st.files.indexOf(r.name) !== -1 ? ' checked' : '') + '><b>' + esc(r.name) + '</b><span>' +
        esc(r.present ? 'add to it' : 'create it') + '</span></label>').join('') + '</div>';
    const newFiles = st.files.filter((n) => !rows.some((r) => r.name === n && r.tracked));
    const keep = sc.repo && sc.repo.known !== false && newFiles.length
      // v4.18.0 (P1): the title and its description STACK beside the box (never one word per line).
      ? '<label class="su-opt su-opt-stack"><input type="checkbox" class="cur-check" data-su-act="keep-local"' + (st.keepLocal ? ' checked' : '') + '><span class="su-opt-text"><b>Keep it on this computer only</b>' +
        '<span>For a team repository: your team will not see the file. It then does not travel to your other computers either.</span></span></label>' : '';
    return rail + '<p class="su-lead">' + esc(words(rec.why, false) || 'What The Curator found in ' + st.project + '’s folder.') + '</p>' +
      // The choice below names the same files (C1 F6): in a card they stand there once.
      (rows.length && !st.card ? drawerGroup({ label: 'In the project’s folder', route: words(sc.repo && sc.repo.words, false) || 'this computer', rows: rows.map((r) => ({ kind: r.kind, icon: r.icon, title: r.title, sub: r.sub, word: r.word })) }) : '') +
      // v4.18.0 (P2): the precedence warning ONCE (the scan's and the plan's are
      // the same warning, by its code), in words — never a code in Simple.
      warningsHtml(rec.warn, st.conflict) +
      (choosable.length ? picks + keep : '') +
      // v4.18.0 (P2): ONE control for the act — with the warning shown, the
      // main press confirms it and goes on ("Add it anyway"), never a second button.
      mainActs(st.files.length ? (st.conflict
        ? { label: st.busy ? 'Checking…' : 'Add it anyway', id: 'su-continue', attrs: { 'data-su-act': 'confirm-warning' }, disabled: st.busy }
        : { label: st.busy ? 'Checking…' : 'Continue', id: 'su-continue', attrs: { 'data-su-act': 'continue' }, disabled: st.busy }) : null);
  },
  async press(act, el, st, api) {
    switch (act) {
      case 'file': {
        const n = el.getAttribute('data-su-value');
        st.files = el.checked ? Array.from(new Set(st.files.concat([n]))) : st.files.filter((x) => x !== n);
        st.confirmWarning = false; st.conflict = null;
        api.render(); return;
      }
      case 'keep-local': st.keepLocal = !!el.checked; api.render(); return;
      case 'confirm-warning': st.confirmWarning = true; st.conflict = null; return flow.press('continue', el, st, api);
      case 'continue': {
        st.busy = true; api.render();
        const j = st.legacy
          ? await api.post('/api/setup/connect/plan', { harnesses: st.harnesses.slice(0, 8), role: 'build', domain: st.domain, project: st.project, parts: ['instructions'] }).catch(() => null)
          : await api.post('/api/setup/connect/instructions/plan', Object.assign({ domain: st.domain, project: st.project, files: st.files, keepLocal: st.keepLocal }, st.confirmWarning ? { confirmWarning: true } : {})).catch(() => null);
        // The rule warns about the files chosen: said, and ONE press confirms it (instruction_rule_conflict).
        if (j && j.ok === false && j.reason === 'instruction_rule_conflict') { st.busy = false; st.step = 1; st.conflict = j; api.render(); return; }
        st.busy = false; st.step = 2;
        if (j && j.ok !== false && !missing(j)) { st.plan = j; st.planError = null; st.copyTexts.prompt = (j.otherWays && j.otherWays.prompt) || ''; }
        else st.planError = j && j.words ? j.words : { simple: 'The Curator could not work out what to change, so it changed nothing.' };
        api.render(); api.focus('su-instr-go') || api.focus('su-copy-agent'); return;
      }
      case 'back': st.step = 1; st.plan = null; st.planError = null; st.applyError = null; st.copied = null; api.render(); return;
      case 'direction': st.dir = el.getAttribute('data-su-value') === 'agent' ? 'agent' : 'me'; api.render(); return;
      case 'agent-go': {
        const ok = await api.copy(st.copyTexts.prompt || '');
        st.copyFail = ok ? '' : st.copyTexts.prompt || '';
        st.copied = ok ? 'Copied. Paste it into your agent harness; it shows you the preview first.' : 'Could not copy here. The prompt is below: select it and copy it.';
        if (st.card) { api.render(); return; }
        if (ok) { st.step = 3; st.outcome = { kind: 'waiting', text: 'Your agent harness adds the section. Check again when it is done.' }; }
        api.render(); return;
      }
      case 'apply': {
        if (!st.plan || !st.plan.token || st.busy) return;
        st.busy = true; st.applyError = null; api.render();
        const j = await api.post(st.legacy ? '/api/setup/connect/apply' : '/api/setup/connect/instructions/apply', { token: st.plan.token }).catch(() => null);
        st.busy = false;
        if (!j || j.ok === false) { st.applyError = j && j.words ? j.words : { simple: 'Nothing was changed.' }; api.render(); return; }
        st.runId = j.runId || null;
        st.outcome = instructionsOutcome(j.results, st.keepLocal);
        st.step = 3;
        api.changed({ section: 'agents-brain', item: 'project:' + st.domain + '/' + st.project, flow: 'instructions' });
        if (st.card) return;
        api.render(); return;
      }
      case 'undo-plan': case 'undo-go': case 'undo-keep':
        await undoPress(act, st, api, { section: 'agents-brain', item: 'project:' + st.domain + '/' + st.project, flow: 'undo' }); return;
      case 'rescan': st.undo = null; st.step = 1; st.loading = true; st.outcome = null; st.copied = null; api.render(); await flow.load(st, api); return;
      default: return;
    }
  },
};
