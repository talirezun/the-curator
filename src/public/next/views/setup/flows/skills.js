// views/setup/flows/skills.js — GET (OR UPDATE) AN AGENT HARNESS'S SKILLS
// (v4.17.0, F; owner A9, s03 → s04 → s04b).
//
// One press from the project's item ("Get the skills") or the harness's
// item: the installer's preview of the two skill folders (parts ['skills']),
// then WHO does it (A6) and the press. The outcome is said once, in place:
// "Antigravity's skills are installed. It can continue from its next session."
// (s04b). A copy newer than this app, or changed by the person, is LEFT AS IT
// IS (a ✓ with its sentence, never ◆, never a downgrade — A9). The Claude
// app's chat skills are an upload (said on screen, with Download the skills).

import { drawerGroup } from '../../../shared/drawer.js';
import { planModel } from '../model.js';
import { esc, refusalHtml, directionsHtml, mainActs, outcomeHtml } from './common.js';

function labelOf(list, id) {
  const h = (Array.isArray(list) ? list : []).find((x) => x && x.id === id);
  return h ? String(h.label).replace(/ \(chat\)$/, '') : id;
}

export const flow = {
  id: 'skills',
  steps: null,
  init(t) {
    return { harness: t.args.harness, domain: t.args.domain || null, project: t.args.project || null, label: t.args.harness, plan: null, planError: null,
      busy: false, loading: true, dir: 'me', outcome: null, copied: null, copyTexts: {} };
  },
  async load(st, api) {
    const h = await api.get('/api/setup/connect/harnesses').catch(() => null);
    st.label = labelOf(h && h.harnesses, st.harness);
    const j = await api.post('/api/setup/connect/plan', { harnesses: [st.harness], role: 'build', parts: ['skills'] }).catch(() => null);
    st.loading = false;
    if (j && j.ok !== false) { st.plan = j; st.copyTexts.prompt = (j.otherWays && j.otherWays.prompt) || ''; }
    else st.planError = j && j.words ? j.words : { simple: 'The Curator could not work out what to change, so it changed nothing.' };
    api.render();
  },
  html(st, ctx) {
    const pro = !!(ctx && ctx.pro);
    const head = '<p class="su-lead">' + esc(st.label) + '’s skills: the two short guides that teach it how to use The Curator.</p>';
    if (st.outcome) return head + outcomeHtml(st.outcome.kind, st.outcome.text, st.outcome.pro, pro);
    if (st.loading) return head + '<p class="su-lead" aria-busy="true">Working out what would change…</p>';
    if (st.planError) return head + refusalHtml(st.planError, pro);
    const pm = planModel(st.plan, st.label, pro);
    const rows = pm.rows.map((r) => (r.icon ? { icon: r.icon, title: r.title, sub: pro && r.display ? r.display : r.sub }
      : { kind: r.kind, title: r.title, sub: r.sub, unseen: r.unseen, word: r.word,
        action: r.upload ? { kind: 'secondary', label: 'Download the skills', attrs: { 'data-su-act': 'download-skills' } } : undefined }));
    const canMe = pm.canConnect;
    const dir = canMe ? st.dir : 'agent';
    const primary = pm.uploads && !canMe ? null
      : dir === 'agent' ? { label: 'Copy the prompt', icon: 'copy', id: 'su-copy-agent', attrs: { 'data-su-act': 'agent-go' } }
        : { label: st.busy ? 'Writing its skills…' : 'Get the skills', id: 'su-skills-go', attrs: { 'data-su-act': 'apply' }, disabled: st.busy };
    return head +
      '<p class="su-plan-line" data-never-pro>' + esc(pm.nothing ? st.label + '’s skills are already in place. Nothing would change.' : pm.line) + '</p>' +
      (rows.length ? drawerGroup({ label: 'On this computer', route: pm.os, rows }) : '') +
      (pm.writes ? '<p class="su-line" data-never-pro>Only a copy this app shipped is replaced; one that is newer, or that you changed, is left as it is.</p>' : '') +
      (pm.backup ? '<p class="su-line su-backup-note" data-never-pro>' + esc(pm.backup) + '</p>' : '') +
      (pm.prompt && !pm.nothing ? directionsHtml(dir) : '') +
      (st.applyError ? refusalHtml(st.applyError, pro) : '') +
      (st.copied ? '<p class="su-line" role="status" data-never-pro>' + esc(st.copied) + '</p>' : '') +
      (primary && !pm.nothing ? mainActs(primary) : '');
  },
  async press(act, el, st, api) {
    if (act === 'direction') { st.dir = el.getAttribute('data-su-value') === 'agent' ? 'agent' : 'me'; api.render(); return; }
    if (act === 'download-skills') {
      api.download(['my-curator', 'curator-continuity'].map((n) => ({ href: '/api/setup/skills/' + n + '.zip', name: n + '.zip' })));
      st.copied = 'Downloading my-curator.zip and curator-continuity.zip. Then upload each one in the Claude app: Customize › Skills › Upload a skill.';
      api.render(); return;
    }
    if (act === 'agent-go') {
      const ok = await api.copy(st.copyTexts.prompt || '');
      st.copied = ok ? 'Copied. Paste it into ' + st.label + '; it runs The Curator’s own setup and shows you the preview first.' : 'Could not copy here. Turn on Pro view to see the prompt.';
      api.render(); return;
    }
    if (act === 'apply') {
      if (!st.plan || !st.plan.token || st.busy) return;
      st.busy = true; st.applyError = null; api.render();
      const j = await api.post('/api/setup/connect/apply', { token: st.plan.token }).catch(() => null);
      st.busy = false;
      if (!j || j.ok === false) { st.applyError = j && j.words ? j.words : { simple: 'Nothing was changed.' }; api.render(); return; }
      const refused = (Array.isArray(j.results) ? j.results : []).filter((x) => x && x.outcome === 'refused').length;
      st.outcome = refused ? { kind: 'needs-you', text: st.label + ': ' + refused + (refused === 1 ? ' part was' : ' parts were') + ' not done.' }
        : { kind: 'ready', text: st.label + '’s skills are installed. It can continue from its next session.' };
      api.changed({ section: 'connect', item: 'harness:' + st.harness, flow: 'skills' });
      if (st.domain && st.project && !refused) api.finish({ item: 'project:' + st.domain + '/' + st.project, outcome: st.outcome });
      else api.render();
    }
  },
};
