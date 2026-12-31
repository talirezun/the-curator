// An invented world for the two "Needs you" messages (v4.26.1): one orchestrated project whose task T-014 waits for
// the person's merge of #15, its code folder and a second copy of it, and a stand-in for GitHub. Everything lives
// under `base`; nothing of the real computer is read or written. Used by e2e-messages.mjs and by hand.
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HEAD = 'a'.repeat(40);

export function worldPaths(base) {
  const home = path.join(base, 'home');
  return { base, home, domains: path.join(home, 'Knowledge'), user: path.join(base, 'data'),
    repo: path.join(home, 'Projects', 'curator'), copy: path.join(home, 'old', 'curator'), github: path.join(base, 'github.json') };
}

/** The environment a server (or a builder) of this world runs in. */
export function worldEnv(base) {
  const w = worldPaths(base);
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
  return Object.assign(env, { HOME: w.home, CURATOR_NO_OPEN: '1', CURATOR_TEST_USER_DATA_DIR: w.user, CURATOR_TEST_DOMAINS_DIR: w.domains,
    CURATOR_TEST_INSTALL_HOME: w.home, CURATOR_TEST_LOG_FALLBACK_DIR: path.join(base, 'logs'), DOTENV_CONFIG_PATH: path.join(base, 'none.env'),
    GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', CURATOR_FAKE_GITHUB: w.github });
}

/** `node --import <this> src/server.js`: GitHub answers from the world's file. */
export const FAKE_GITHUB = pathToFileURL(path.join(ROOT, 'scripts', 'test-helpers', 'fake-github.mjs')).href;

/** What GitHub says of #15 from now on: { head, merged, state, clash }. */
export function sayGitHub(base, over = {}) {
  const file = worldPaths(base).github;
  let was = {};
  try { was = JSON.parse(readFileSync(file, 'utf8')); } catch { was = {}; }
  writeFileSync(file, JSON.stringify({ head: HEAD, merged: false, state: 'open', clash: false, ...was, ...over }));
}

/** Build it. `agents`: 'both' | 'claude' | 'antigravity'. `second`: a second merge task T-015. → paths */
export function buildWorld(base, { agents = 'both', second = false, pro = true } = {}) {
  const w = worldPaths(base);
  rmSync(base, { recursive: true, force: true });
  for (const d of [w.domains, w.user, w.repo, w.copy]) mkdirSync(d, { recursive: true });
  for (const d of [w.repo, w.copy]) writeFileSync(path.join(d, '.curator-project'), 'curator\n');
  const env = worldEnv(base);
  execFileSync('git', ['init', '-q', '-b', 'main', w.repo], { env });
  execFileSync('git', ['-C', w.repo, 'remote', 'add', 'origin', 'https://github.com/ana-org/curator-site.git'], { env });
  writeFileSync(path.join(w.home, '.claude.json'), JSON.stringify({ projects: { [w.repo]: {}, [w.copy]: {} } }));
  writeFileSync(path.join(w.user, '.curator-config.json'), JSON.stringify({
    domainsPath: w.domains, uiDetail: pro ? 'pro' : 'simple', projectRepos: {},
    geminiApiKey: ['AIza', 'InventedOnly'.padEnd(35, '0')].join(''),   // so Home does not ask for one; no model is ever called
    githubReadTokens: { 'ana-org': ['github', 'pat', 'InventedOnly'.padEnd(40, '0')].join('_') },
  }), { mode: 0o600 });
  mkdirSync(path.join(w.domains, 'work', 'wiki'), { recursive: true });
  writeFileSync(path.join(w.domains, 'work', 'CLAUDE.md'), '# work\n\nAn invented domain.\n');
  writeFileSync(path.join(w.domains, 'work', 'wiki', 'index.md'), '# Index\n');
  mkdirSync(path.join(w.domains, 'work', 'wiki', 'concepts'), { recursive: true });
  writeFileSync(path.join(w.domains, 'work', 'wiki', 'concepts', 'sign-in.md'), '---\ntitle: Sign-in\n---\n\n# Sign-in\n\nInvented.\n');
  sayGitHub(base);
  const src = (f) => JSON.stringify(pathToFileURL(path.join(ROOT, f)).href);
  execFileSync(process.execPath, ['--input-type=module', '-e', `
    const WS = await import(${src('src/brain/working-state.js')});
    const { setProjectRepo } = await import(${src('src/brain/config.js')});
    const M = WS.machineId();
    const lead = ${JSON.stringify(agents)} === 'antigravity' ? 'antigravity' : 'claude-code';
    const builder = ${JSON.stringify(agents)} === 'claude' ? 'codex' : 'antigravity';
    await WS.createProject('work', 'curator', {});
    for (const sc of [...new Set([lead, builder])]) await WS.saveWorkingState('work', { project: 'curator', scope: sc, headline: 'Sign-in', nowState: 'Invented.', harness: sc });
    await WS.setOrchestration('work', 'curator', { on: true, orchestrator: lead + '/' + M, excluded: [], expect: 0 });
    const review = builder === lead ? '' : ' | review: ' + lead + '/' + M;
    const line = (id, title, pr) => '- [ ] ' + id + ' ' + title + ' | status: in-review | by: ' + builder + '/' + M + ' | pr: ' + pr + ' | merge: you' + review;
    const tasks = [line('T-014', 'Sign-in through the back office', '#15')];
    if (${second ? 'true' : 'false'}) tasks.push(line('T-015', 'The price list page', '#16'));
    const s = await WS.saveSpec('work', 'curator', { scope: lead, baseVersion: 0, text: '## Goal\\nShip.\\n\\n## Tasks\\n' + tasks.join('\\n') + '\\n' });
    if (!s.ok) throw new Error(JSON.stringify(s));
    setProjectRepo('work', 'curator', ${JSON.stringify(w.repo)});
    // The folder is set up and committed, so nothing else of this project asks for anything.
    const { composeProjectSection } = await import(${src('src/public/next/shared/agent-instructions.js')});
    const { writeFileSync } = await import('node:fs');
    writeFileSync(${JSON.stringify(path.join(w.repo, 'AGENTS.md'))}, composeProjectSection({ domain: 'work', project: 'curator' }));
    writeFileSync(${JSON.stringify(path.join(w.repo, 'CLAUDE.md'))}, '@AGENTS.md\\n');
  `], { env, encoding: 'utf8' });
  execFileSync('git', ['-C', w.repo, 'add', '-A'], { env });
  execFileSync('git', ['-C', w.repo, '-c', 'user.name=Ana', '-c', 'user.email=ana@example.invalid', 'commit', '-q', '-m', 'Invented'], { env });
  return w;
}
