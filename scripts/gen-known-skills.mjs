#!/usr/bin/env node
/**
 * Regenerates src/brain/setup-install/known-skills.json DETERMINISTICALLY from
 * this repository's release tags: for each skill folder under skills/
 * (my-curator, curator-continuity), every distinct version shipped at a tag
 * `vX.Y.Z` (file path relative to the skill folder -> sha256 of its bytes),
 * consecutive tags with identical content merged into one {from, to} range.
 * The Setup installer treats a folder equal to any listed version as "a shipped
 * copy, safe to replace" (src/brain/setup-install/skills-copy.js).
 *
 *   node scripts/gen-known-skills.mjs            write the file
 *   node scripts/gen-known-skills.mjs --check    exit 1 if a release tag holds skills content that is
 *                                                neither listed in the committed file NOR equal to the
 *                                                working tree's skills/ (which always counts as known),
 *                                                so cutting a release tag never reddens it
 *   node scripts/gen-known-skills.mjs --print    print to stdout
 *
 * Needs the release tags (`git fetch --tags`); a checkout without them exits 2.
 * Run it in the release that tags a changed skill (after `git tag vX.Y.Z`).
 * Only tags are read: the working tree's skills/ never enters the file (the
 * current folder always counts as known without being listed).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src', 'brain', 'setup-install', 'known-skills.json');
const SKILLS = ['my-curator', 'curator-continuity'];
const NOTE = 'GENERATED — see skills-copy.js header for the command. Every distinct shipped version of each skill folder at a release tag: file path (relative to the skill folder) → sha256 of its bytes.';

const OS_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const semver = (t) => t.slice(1).split('.').map(Number);
const cmp = (a, b) => { const x = semver(a), y = semver(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

export function generate(root = ROOT) {
  const git = (args, enc = 'utf8') => execFileSync('git', args, { cwd: root, encoding: enc, maxBuffer: 64 * 1024 * 1024 });
  const tags = git(['tag', '--list', 'v[0-9]*.[0-9]*.[0-9]*']).split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t)).sort(cmp);
  if (!tags.length) { const e = new Error('no release tags (git fetch --tags)'); e.code = 'no_tags'; throw e; }
  const skills = {};
  for (const name of SKILLS) {
    const versions = [];
    for (const tag of tags) {
      const listed = git(['ls-tree', '-r', '--name-only', tag, `skills/${name}/`]).split('\n').filter(Boolean).sort();
      if (!listed.length) continue;
      const files = {};
      for (const f of listed) {
        files[f.slice(`skills/${name}/`.length)] = createHash('sha256').update(git(['show', `${tag}:${f}`], 'buffer')).digest('hex');
      }
      const key = JSON.stringify(files);
      const last = versions[versions.length - 1];
      if (last && last.key === key) last.entry.to = tag;
      else versions.push({ key, entry: { from: tag, to: tag, files } });
    }
    skills[name] = versions.map((v) => v.entry);
  }
  return JSON.stringify({ note: NOTE, skills }, null, 1) + '\n';
}

/** The working tree's skills/<name>: {rel: sha256} (OS files ignored), or null when absent. */
export function currentSkill(root, name) {
  const base = path.join(root, 'skills', name);
  if (!existsSync(base)) return null;
  const files = {};
  const walk = (d, rel) => {
    for (const n of readdirSync(d).sort()) {
      if (OS_FILES.has(n)) continue;
      const a = path.join(d, n);
      if (statSync(a).isDirectory()) walk(a, rel + n + '/');
      else files[rel + n] = createHash('sha256').update(readFileSync(a)).digest('hex');
    }
  };
  walk(base, '');
  return files;
}

/**
 * Problems: every version a tag shipped must be in the committed file or equal
 * the working tree's folder. [] = fine. Throws code no_tags without tags.
 */
export function checkKnown(root = ROOT, file = OUT) {
  const gen = JSON.parse(generate(root)).skills;
  const committed = JSON.parse(readFileSync(file, 'utf8')).skills || {};
  const problems = [];
  for (const name of SKILLS) {
    const known = new Set((committed[name] || []).map((v) => JSON.stringify(v.files)));
    const cur = currentSkill(root, name);
    if (cur) known.add(JSON.stringify(cur));
    for (const v of gen[name] || []) {
      if (!known.has(JSON.stringify(v.files))) problems.push(`${name} at ${v.from}${v.to !== v.from ? `..${v.to}` : ''}`);
    }
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.includes('--check')) {
      const problems = checkKnown();
      if (problems.length) { console.error(`known-skills.json lacks shipped versions (run node scripts/gen-known-skills.mjs): ${problems.join('; ')}`); process.exit(1); }
      console.log('known-skills.json covers every release tag (listed, or equal to the current skills/)');
    } else {
      const out = generate();
      if (process.argv.includes('--print')) process.stdout.write(out);
      else { writeFileSync(OUT, out); console.log('wrote', path.relative(ROOT, OUT)); }
    }
  } catch (e) { console.error(e.message); process.exit(e.code === 'no_tags' ? 2 : 1); }
}
