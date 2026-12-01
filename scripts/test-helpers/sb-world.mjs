// The ISOLATED world scripts/e2e-shared-brain.mjs drives (v4.7.0). Nothing here
// touches a real knowledge folder, a real ~/.curator-config.json or GitHub.
//
//   node scripts/test-helpers/sb-world.mjs <empty-base-dir> [--flag-off] [--serve <port>]
//
// Writes, under <base>:
//   domains/   the synthetic demo workspace (scripts/demo-domain.mjs):
//              early-computing (23 pages) and night-sky (6 pages), plus a third
//              domain, "notes", that is in no Shared Brain;
//   userdata/  .curator-config.json (a FAKE Gemini key, Shared Brain on unless
//              --flag-off) and .sharedbrain-config.json with two connections:
//                · "Lab Notes" — LOCAL storage (a folder under <base>), this
//                  install is its ADMIN, early-computing contributes, nothing
//                  pushed yet: the owner's "just created" case;
//                · "Star Club" — GitHub-backed (the stub answers 401), a plain
//                  member, night-sky contributes, one skipped page: the failing
//                  token and skipped-pages fixture;
//                · "Reading Group" — GitHub-backed, this install ADMINS it,
//                  "reading" contributes: the invite helper's fixture;
//   home/      a FAKE HOME;
//   sbstore/   the Lab Notes storage folder.
// Prints a JSON line { base, domains, userData, home, ids, adminToken }.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const SB_IDS = Object.freeze({
  lab: '0f5c1a2e-7d4b-4c3a-9e1f-2b3c4d5e6f70',
  star: '7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  labFellow: 'aa11bb22-cc33-4d44-8e55-ff6677889900',
  starFellow: 'bb22cc33-dd44-4e55-9f66-001122334455',
  reading: '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f',
  readingFellow: 'cc33dd44-ee55-4f66-a077-112233445566',
});
// A synthetic token-shaped string, built at run time so no credential-shaped
// literal sits in the repository (the pre-commit secret guard).
const FAKE_PAT = (tail) => ['github', 'pat', 'E2E_FAKE_NOT_A_CREDENTIAL_' + tail].join('_');
export const SB_ADMIN_TOKEN = 'sbat_' + 'e2eAdminTokenNotACredential0123456789';

export function buildSbWorld(base, opts = {}) {
  if (readdirSync(base).length) throw new Error('sb-world: the base folder must be empty');
  const w = { base, domains: path.join(base, 'domains'), userData: path.join(base, 'userdata'), home: path.join(base, 'home'), store: path.join(base, 'sbstore') };
  for (const d of [w.home, w.store, w.userData]) mkdirSync(d, { recursive: true });
  execFileSync(process.execPath, [path.join(REPO, 'scripts', 'demo-domain.mjs'), w.domains, '--now', opts.now || new Date().toISOString(), '--workspace', w.userData], {
    cwd: REPO, stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, HOME: w.home, CURATOR_TEST_DOMAINS_DIR: w.domains, CURATOR_TEST_USER_DATA_DIR: w.userData },
  });
  // Two small domains: "notes" is in no Shared Brain (the empty tab);
  // "reading" feeds a GitHub-backed brain this install ADMINS (the invite step).
  for (const [slug, title] of [['notes', 'Notes'], ['reading', 'Reading']]) {
    const dir = path.join(w.domains, slug);
    for (const d of ['wiki/entities', 'wiki/concepts', 'wiki/summaries', 'raw']) mkdirSync(path.join(dir, d), { recursive: true });
    writeFileSync(path.join(dir, 'CLAUDE.md'), '# ' + title + '\n\nA synthetic domain.\n');
    writeFileSync(path.join(dir, 'wiki', 'index.md'), '# Index\n\n| Page | Type | Summary |\n|---|---|---|\n| [[entities/a-note]] | entity | A note |\n');
    writeFileSync(path.join(dir, 'wiki', 'log.md'), '# Log\n');
    writeFileSync(path.join(dir, 'wiki', 'entities', 'a-note.md'), '---\ntype: entity\n---\n# A note\n\nA synthetic page.\n');
  }

  writeFileSync(path.join(w.userData, '.curator-config.json'), JSON.stringify({
    activeProvider: 'gemini', domainsPath: w.domains,
    geminiApiKey: 'AIza-E2E-FAKE-KEY-not-a-credential',
    sharedBrainEnabled: !opts.flagOff,
  }, null, 2), { mode: 0o600 });
  const lab = {
    id: SB_IDS.lab, label: 'Lab Notes', storage_type: 'local', local_storage_path: w.store,
    fellow_id: SB_IDS.labFellow, fellow_display_name: 'Ada Demo',
    shared_domain: 'lab-notes', shared_brain_slug: 'lab-notes', local_domains: ['early-computing'],
    attribute_by_name: true, last_push_at: null, last_pull_at: null, pending_retry: {}, permanent_skip: [],
    enabled: true, read_only: false, admin_token: SB_ADMIN_TOKEN, data_handling_terms: 'contributor_retains',
  };
  const star = {
    id: SB_IDS.star, label: 'Star Club', storage_type: 'github',
    github_repo_owner: 'example-club', github_repo_name: 'star-club', github_branch: 'main',
    github_pat: FAKE_PAT('0123456789abcdef'),
    fellow_id: SB_IDS.starFellow, fellow_display_name: 'Ada Demo',
    shared_domain: 'star-club', shared_brain_slug: 'star-club', local_domains: ['night-sky'],
    attribute_by_name: false, last_push_at: null, last_pull_at: null, pending_retry: {},
    permanent_skip: ['concepts/light-pollution.md'], enabled: true, read_only: false,
    data_handling_terms: 'contributor_retains',
  };
  const reading = {
    id: SB_IDS.reading, label: 'Reading Group', storage_type: 'github',
    github_repo_owner: 'example-reader', github_repo_name: 'reading-group', github_branch: 'main',
    github_pat: FAKE_PAT('abcdef0123456789'),
    fellow_id: SB_IDS.readingFellow, fellow_display_name: 'Ada Demo',
    shared_domain: 'reading-group', shared_brain_slug: 'reading-group', local_domains: ['reading'],
    attribute_by_name: true, last_push_at: null, last_pull_at: null, pending_retry: {}, permanent_skip: [],
    enabled: true, read_only: false, admin_token: SB_ADMIN_TOKEN + 'R', data_handling_terms: 'contributor_retains',
  };
  writeFileSync(path.join(w.userData, '.sharedbrain-config.json'), JSON.stringify({ connections: opts.noConnections ? [] : [lab, star, reading] }, null, 2), { mode: 0o600 });
  return w;
}

/** Start the server on `port` against the world, with the model + GitHub stub. */
export function startSbServer(w, port, extraEnv = {}) {
  const env = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GITHUB_TEST_REPO', 'GITHUB_TEST_PAT', 'DOMAINS_PATH', 'LLM_MODEL']) delete env[k];
  Object.assign(env, {
    PORT: String(port), CURATOR_NO_OPEN: '1', HOME: w.home, CURATOR_TEST_USER_DATA_DIR: w.userData,
    CURATOR_TEST_DOMAINS_DIR: w.domains, CURATOR_TEST_INSTALL_HOME: w.home, ...extraEnv,
  });
  return spawn(process.execPath, ['--import', path.join(REPO, 'scripts/test-helpers/sb-model-stub.mjs'), path.join(REPO, 'src', 'server.js')],
    { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const base = path.resolve(process.argv[2]);
  mkdirSync(base, { recursive: true });
  const w = buildSbWorld(base, { flagOff: process.argv.includes('--flag-off') });
  console.log(JSON.stringify({ ...w, ids: SB_IDS }));
  const i = process.argv.indexOf('--serve');
  if (i > 0) {
    const child = startSbServer(w, Number(process.argv[i + 1]), { SB_STUB_LOG: path.join(base, 'stub.log') });
    child.stdout.pipe(process.stdout);
    child.stderr.pipe(process.stderr);
  }
}
