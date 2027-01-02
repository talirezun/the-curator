/**
 * A stand-in for `gh api` (v4.27.0): enough of it to run the bell's own script
 * (docs/the-pass/ring.yml, job `ready`) in scripts/test-pass-kit.js. No network.
 * WORLD names a JSON file { pr, comments: [text of the owner's account, or a whole comment], claims: { 'claim/T-201-1': message }, refuse };
 * every write is only noted in WORLD + '.log'.
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');

const world = JSON.parse(fs.readFileSync(process.env.WORLD, 'utf8'));
const args = process.argv.slice(3);   // after `api`
let method = 'GET'; let jq = '.'; let route = ''; const fields = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '-X') method = args[++i];
  else if (args[i] === '--jq') jq = args[++i];
  else if (args[i] === '-f') { fields.push(args[++i]); if (method === 'GET') method = 'POST'; }
  else if (args[i] !== '--paginate') route = args[i];
}
if (method !== 'GET') {
  fs.appendFileSync(process.env.WORLD + '.log', JSON.stringify([method, route, fields]) + '\n');
  process.exit(0);
}
const p = route.replace('repos/OWNER/REPO/', '');
const REFS = 'git/matching-refs/';
let out;
if (p === 'pulls/7') out = world.pr;
else if (p === 'issues/7/comments') out = world.comments.map((c) => (typeof c === 'string' ? { body: c, author_association: 'OWNER' } : c));
else if (p.startsWith(REFS) && !world.refuse) {
  out = Object.keys(world.claims).filter((n) => ('heads/' + n).startsWith(p.slice(REFS.length)))
    .map((n) => ({ object: { sha: n.replace('/', '_') } }));
} else if (p.startsWith('git/commits/')) out = { message: world.claims[p.slice(12).replace('_', '/')] };
else process.exit(1);
const r = spawnSync('jq', ['-r', jq], { input: JSON.stringify(out), encoding: 'utf8' });
process.stdout.write(r.stdout); process.stderr.write(r.stderr);
process.exit(r.status);
