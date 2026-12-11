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
 *   node scripts/gen-known-skills.mjs --check    exit 1 if the committed file differs
 *   node scripts/gen-known-skills.mjs --print    print to stdout
 *
 * Needs the release tags (`git fetch --tags`); a checkout without them exits 2.
 * Run it in the release that tags a changed skill (after `git tag vX.Y.Z`).
 * Only tags are read: the working tree's skills/ never enters the file (the
 * current folder always counts as known without being listed).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src', 'brain', 'setup-install', 'known-skills.json');
const SKILLS = ['my-curator', 'curator-continuity'];
const NOTE = 'GENERATED — see skills-copy.js header for the command. Every distinct shipped version of each skill folder at a release tag: file path (relative to the skill folder) → sha256 of its bytes.';

const git = (args, enc = 'utf8') => execFileSync('git', args, { cwd: ROOT, encoding: enc, maxBuffer: 64 * 1024 * 1024 });
const semver = (t) => t.slice(1).split('.').map(Number);
const cmp = (a, b) => { const x = semver(a), y = semver(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };

export function generate() {
  const tags = git(['tag', '--list', 'v[0-9]*.[0-9]*.[0-9]*']).split('\n').filter((t) => /^v\d+\.\d+\.\d+$/.test(t)).sort(cmp);
  if (!tags.length) { console.error('no release tags (git fetch --tags)'); process.exit(2); }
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = generate();
  if (process.argv.includes('--print')) process.stdout.write(out);
  else if (process.argv.includes('--check')) {
    const cur = readFileSync(OUT, 'utf8');
    if (cur !== out) { console.error('known-skills.json is out of date: run node scripts/gen-known-skills.mjs'); process.exit(1); }
    console.log('known-skills.json matches the release tags');
  } else { writeFileSync(OUT, out); console.log('wrote', path.relative(ROOT, OUT)); }
}
