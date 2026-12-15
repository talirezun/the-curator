#!/usr/bin/env node
/**
 * live-team-check.mjs — v4.19.0, the live test of CONTRACT-v4190 §15. A PERSON
 * runs it, by hand, in a terminal: `node scripts/live-team-check.mjs`.
 *
 * THE QUESTION. A Team project follows a person's branch only after GitHub names
 * the right account for it (Amendment O1). GitHub's page says the activity list
 * associates changes "with commits and users"; it never says "the account whose
 * token pushed". So two accounts push over each other here, each claiming in the
 * commit to be the other one, and the list is read back.
 *
 * WHAT IT NEVER DOES
 *   · a token is typed into the terminal, never shown, never an argument, never
 *     an environment variable, never in a file, a message or the result;
 *   · it works in ONE repository the person names, and refuses it unless it is
 *     private and empty; no other repository is ever opened;
 *   · the result holds no account name, no repository name and no token.
 * It deletes the branches and the file it made, also when it is stopped.
 *
 * The suites run it against scripts/fixtures/fake-github.js, never the real one.
 * This file imports nothing of the app on purpose: it must not see its settings.
 */
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { realpathSync } from 'node:fs';

const API = 'https://api.github.com';
const PREFIX = 'refs/heads/curator-team/';
const TOKEN_RE = /^[A-Za-z0-9_-]{20,400}$/;
const REPO_RE = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const LIST_WAIT_MS = 180000;
const FILES = (n) => [{ path: 'format.json', mode: '100644', type: 'blob', content: `{ "v": 1, "test": ${n} }\n` }];

/** A reason to stop that is safe to print. */
export class Stop extends Error {}

/**
 * @param io { ask(question) → text, askHidden(question) → text, say(line), fetch, sleep(ms), now() }
 * @returns { rows: [[question, answer]], verdict: 'yes'|'no'|'unknown', cleaned: bool }
 */
export async function runLiveTest(io) {
  const rows = [];
  const row = (q, a) => { rows.push([q, a]); io.say(`   ${q}: ${a}`); };
  const refs = new Set();
  let A = null; let B = null; let repo = null; let readme = false; let lastWrite = 0;
  let cleaned = true;

  async function call(token, method, path, body, extra = {}) {
    if (method !== 'GET') {              // GitHub asks for a second between writes
      const wait = 1000 - (io.now() - lastWrite);
      if (wait > 0) await io.sleep(wait);
      lastWrite = io.now();
    }
    let r;
    try {
      r = await io.fetch(`${API}${path}`, {
        method,
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'the-curator-live-team-check', ...(body ? { 'Content-Type': 'application/json' } : {}), ...extra },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(30000),
      });
    } catch (err) { if (err instanceof Stop) throw err; throw new Stop('GitHub could not be reached. Check the internet connection and start again.'); }
    let json = null;
    try { json = await r.json(); } catch { json = null; }
    const h = (n) => r.headers.get(n);
    if (r.status === 429 || (r.status === 403 && h('x-ratelimit-remaining') === '0')) throw new Stop('GitHub asks us to wait. Try again in an hour.');
    return { status: r.status, json, etag: h('etag'), used: Number(h('x-ratelimit-used')) };
  }
  const R = (p) => `/repos/${repo}${p}`;
  const must = (r, ok, what) => { if (!ok.includes(r.status)) throw new Stop(`GitHub answered ${r.status} when the test tried to ${what}. Copy this line into your answer.`); return r; };

  async function who(label) {
    for (let i = 0; i < 3; i++) {
      const token = (await io.askHidden(`Paste the token of the ${label} account (nothing is shown), then press Enter: `)).trim();
      if (!TOKEN_RE.test(token)) { io.say('That does not look like a GitHub token. Copy all of it and try again.'); continue; }
      const r = await call(token, 'GET', '/user');
      if (r.status === 200 && Number.isSafeInteger(r.json && r.json.id) && typeof r.json.login === 'string') {
        return { token, id: r.json.id, login: r.json.login, label, kind: token.startsWith('github_pat_') ? 'new kind (fine-grained)' : 'older kind (classic)' };
      }
      io.say('GitHub did not accept this token. Check that you copied all of it.');
    }
    throw new Stop('No working token. Nothing was changed.');
  }
  const named = (actor) => (!actor || !Number.isSafeInteger(actor.id) ? 'nobody' : actor.id === A.id ? 'the first account' : actor.id === B.id ? 'the second account' : 'another account');

  /** One commit on a test branch. `claims` is who the commit SAYS wrote it. */
  async function commit(by, parent, claims, n) {
    const tree = must(await call(by.token, 'POST', R('/git/trees'), { tree: FILES(n) }), [201], 'write a file list').json.sha;
    return must(await call(by.token, 'POST', R('/git/commits'), {
      message: 'The Curator: live test', tree, parents: parent ? [parent] : [],
      author: { name: claims.login, email: `${claims.id}+${claims.login}@users.noreply.github.com`, date: new Date(io.now()).toISOString() },
    }), [201], 'write a commit').json.sha;
  }
  const create = async (by, ref, sha) => { refs.add(ref); return call(by.token, 'POST', R('/git/refs'), { ref, sha }); };
  const push = (by, ref, sha, force = false) => call(by.token, 'PATCH', R(`/git/${ref}`), { sha, force });

  /** Wait until GitHub's list shows this push as the newest of the branch. */
  async function listed(reader, ref, sha) {
    const t0 = io.now();
    for (let wait = 500; ; wait = Math.min(wait * 1.6, 10000)) {
      const r = await call(reader.token, 'GET', R(`/activity?ref=${encodeURIComponent(ref)}&per_page=30`));
      const top = r.status === 200 && Array.isArray(r.json) ? r.json[0] : null;
      if (top && top.after === sha) return { seconds: Math.round((io.now() - t0) / 100) / 10, actor: named(top.actor), type: String(top.activity_type).replace(/[^a-z_]/g, ''), all: r.json };
      if (io.now() - t0 > LIST_WAIT_MS) return { seconds: null, actor: r.status === 200 ? 'not in the list after 3 minutes' : `GitHub answered ${r.status}`, type: '', all: [] };
      await io.sleep(wait);
    }
  }
  const good = [];
  async function check(question, right, reader, ref, sha) {
    const l = await listed(reader, ref, sha);
    good.push(l.actor === right);
    row(question, `${l.actor}${l.actor === right ? ' (right)' : ' (WRONG)'}${l.seconds === null ? '' : `, after ${l.seconds} s, as "${l.type}"`}`);
    return l;
  }

  /** What the second account can do now: open the repository, and send. */
  async function access(when, { patient = false } = {}) {
    let r;
    for (let i = 0; ; i++) {
      r = await call(B.token, 'GET', R(''));
      if (r.status === 200 || !patient || i >= 5) break;
      await io.sleep(2000);
    }
    const ref = `${PREFIX}u${B.id}/${randomBytes(4).toString('hex')}`;
    const base = must(await call(A.token, 'GET', R('/git/matching-refs/heads/')), [200], 'list the branches').json[0].object.sha;
    const w = await create(B, ref, base);
    if (w.status === 201) await call(B.token, 'DELETE', R(`/git/${ref}`)); else refs.delete(ref);
    const opens = r.status === 200;
    row(`${when}: open the repository`, opens ? 'yes' : `no (GitHub answers ${r.status})`);
    row(`${when}: send`, w.status === 201 ? 'yes' : `no (GitHub answers ${w.status})${opens ? `, and says "may write": ${r.json && r.json.permissions && r.json.permissions.push === true ? 'yes' : 'no'}` : ''}`);
    return { opens, sends: w.status === 201 };
  }

  try {
    io.say('This test writes into ONE empty private repository on GitHub that you name.');
    repo = (await io.ask('Address of the empty test repository (owner/name): ')).trim().replace(/^https:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, '');
    if (!REPO_RE.test(repo) || /\/\.{1,2}$/.test(repo)) throw new Stop('That is not an address like owner/name. Nothing was changed.');

    A = await who('first');
    const info = await call(A.token, 'GET', R(''));
    if (info.status !== 200) throw new Stop(`The first account cannot open this repository (GitHub answers ${info.status}). Nothing was changed.`);
    if (info.json.private !== true) throw new Stop('This repository is not private. The test refuses it. Nothing was changed.');
    if (!(info.json.permissions && info.json.permissions.push === true)) throw new Stop('The first account cannot write to this repository. Nothing was changed.');
    const before = await call(A.token, 'GET', R('/git/matching-refs/heads/'));
    const isEmpty = before.status === 409 || (before.status === 200 && Array.isArray(before.json) && before.json.length === 0);
    if (!isEmpty || info.json.fork === true || Number(info.json.size) > 0) throw new Stop('This repository is not empty. The test refuses it. Make a new one without a README file. Nothing was changed.');
    const org = !!(info.json.owner && info.json.owner.type === 'Organization');
    B = await who('second');
    if (B.id === A.id) throw new Stop('Both tokens belong to the same account. The test needs two accounts. Nothing was changed.');

    io.say('\n1 of 4. The tokens and the empty repository');
    row('Repository belongs to', org ? 'an organization' : 'a personal account');
    row('First token', `${A.kind}; GitHub says whose it is: yes`);
    row('Second token', `${B.kind}; GitHub says whose it is: yes`);
    row('Answer for "list the branches" when empty', `GitHub answers ${before.status}`);
    const t = await call(A.token, 'POST', R('/git/trees'), { tree: FILES(0) });
    row('First write, the direct way, into the empty repository', t.status === 201 ? 'works' : `refused (GitHub answers ${t.status})`);
    readme = true;
    const put = await call(A.token, 'PUT', R('/contents/README.md'), { message: 'The Curator: live test', content: Buffer.from('A test of The Curator. You can delete this repository.\n').toString('base64') });
    must(put, [201], 'write the first file');
    let ready = null; const t0 = io.now();
    for (let i = 0; i < 20 && ready === null; i++) {
      const again = await call(A.token, 'POST', R('/git/trees'), { tree: FILES(0) });
      if (again.status === 201) ready = Math.round((io.now() - t0) / 100) / 10; else await io.sleep(1000);
    }
    row('The same write after a first README file', ready === null ? 'still refused' : `works, after ${ready} s`);
    if (ready === null) throw new Stop('GitHub does not take the first write. The rest cannot be tested.');

    io.say('\n2 of 4. What the second person can do, step by step');
    const has = /^y/i.test((await io.ask('Can the second account already open this repository? (yes/no): ')).trim());
    let now;
    const skipped = (what, why) => row(what, `NOT TESTED (${why})`);
    if (!has) {
      await access('Before the invitation');
      await io.ask(`On GitHub, invite the second account to the ${org ? 'organization' : 'repository'}. Do NOT accept it yet. Then press Enter. `);
      const early = /^y/i.test((await io.ask('Did the second account already accept the invitation? (yes/no): ')).trim());
      if (early) skipped('Invited, not accepted yet', 'it was already accepted');
      else {
        await access('Invited, not accepted yet');
        await io.ask('Now accept the invitation with the second account. Then press Enter. ');
      }
      now = await access('Accepted, same token as before', { patient: true });
    } else {
      skipped('Before the invitation, and before accepting it', 'the second account had access already');
      now = await access('Access given before this test', { patient: true });
    }
    if (!org) skipped('A person who may only read', 'a personal account gives everyone you add the right to write');
    else if (now.sends) skipped('A member without the role Write', 'this member could send at once: look at the organization’s Settings, Member privileges, Base permissions');
    else if (now.opens) row('A member without the role Write', 'can open the repository, cannot send');
    if (!now.sends && org) {
      await io.ask('On GitHub, give the second account the role "Write" on this repository. Then press Enter. ');
      now = await access('With the role Write, same token', { patient: true });
    }
    for (let i = 0; i < 2 && !now.sends; i++) {
      io.say('The second token still cannot send. Make a new token for the second account now (see the guide).');
      const nb = await who('second');
      if (nb.id !== B.id) throw new Stop('That token belongs to another account than before.');
      B = nb;
      now = await access(`With a new token, ${B.kind}`, { patient: true });
    }
    if (!/^new/.test(B.kind)) skipped('A fine-grained token of the second person', 'this run used the older kind');
    if (!now.sends) throw new Stop('The second account cannot send yet, so the main question could not be tested.');

    io.say('\n3 of 4. Who does GitHub name? Every commit here claims to be from the OTHER account.');
    const ref = `${PREFIX}u${A.id}/${randomBytes(4).toString('hex')}`;
    const c1 = await commit(A, null, B, 1);
    must(await create(A, ref, c1), [201], 'make a test branch');
    await check('The first account makes a branch', 'the first account', A, ref, c1);
    const list1 = await call(A.token, 'GET', R('/git/matching-refs/heads/curator-team/'));
    const list2 = await call(A.token, 'GET', R('/git/matching-refs/heads/curator-team/'), null, { 'If-None-Match': list1.etag || '' });
    row('Asking again when nothing changed', `GitHub answers ${list2.status}${Number.isFinite(list2.used) && Number.isFinite(list1.used) ? `, ${list2.used > list1.used ? 'and counts it' : 'and does not count it'}` : ''}`);
    const c2 = await commit(B, c1, A, 2);
    must(await push(B, ref, c2), [200], 'push over the branch');
    await check('The second account pushes over it', 'the second account', A, ref, c2);
    const stale = await commit(A, c1, B, 3);
    const refused = await push(A, ref, stale);
    row('A push that would drop the newer one', refused.status === 200 ? 'ACCEPTED' : `refused (GitHub answers ${refused.status})`);
    const cur = refused.status === 200 ? stale : c2;
    must(await push(B, ref, c1, true), [200], 'move the branch back');
    await check('The second account moves the branch back to the first one’s older commit', 'the second account', A, ref, c1);
    const c4 = await commit(A, c1, B, 4);
    must(await push(A, ref, c4), [200], 'push again');
    const own = await check('The first account pushes again', 'the first account', A, ref, c4);
    const ref2 = `${PREFIX}u${A.id}/${randomBytes(4).toString('hex')}`;
    const c5 = await commit(B, null, A, 5);
    must(await create(B, ref2, c5), [201], 'make a second test branch');
    await check('The second account makes a new branch in the first one’s name', 'the second account', A, ref2, c5);
    const other = await listed(B, ref, c4);
    row('The second account reads the same list', other.actor === own.actor ? 'same names' : `different: ${other.actor}`);

    io.say('\n4 of 4. Once more, a little later');
    await io.sleep(20000);
    const late = await listed(A, ref, c4);
    const want = [[c4, A.id], [c1, B.id], ...(cur === c2 ? [] : [[cur, A.id]]), [c2, B.id], [c1, A.id]];
    const seen = late.all.map((e) => [e.after, e.actor && e.actor.id]);
    const same = JSON.stringify(seen) === JSON.stringify(want);
    good.push(same);
    row('All pushes are listed, newest first, with the right accounts', same ? 'yes' : 'NO');
  } catch (err) {
    const msg = err instanceof Stop ? err.message : 'Something unexpected happened. The test stopped.';
    io.say(`\n${msg}`);
    rows.push(['The test stopped early', msg]);
  } finally {
    if (A && repo && (refs.size || readme)) {
      io.say('\nCleaning up…');
      const bad = [];
      for (const ref of refs) { try { const r = await call(A.token, 'DELETE', R(`/git/${ref}`)); if (![204, 404, 422].includes(r.status)) bad.push(ref); } catch { bad.push(ref); } }
      if (readme) {
        try {
          const f = await call(A.token, 'GET', R('/contents/README.md'));
          if (f.status === 200 && (await call(A.token, 'DELETE', R('/contents/README.md'), { message: 'The Curator: live test, cleaned up', sha: f.json.sha })).status !== 200) bad.push('README.md');
        } catch { bad.push('README.md'); }
      }
      cleaned = bad.length === 0;
      io.say(cleaned ? 'The test branches and the file are deleted. You can now delete the repository on GitHub.' : 'Some test files could not be deleted. Please delete the whole test repository on GitHub.');
    }
    if (A) A.token = '';
    if (B) B.token = '';
  }
  const verdict = good.length < 6 ? 'unknown' : good.every(Boolean) ? 'yes' : 'no';
  return { rows, verdict, cleaned };
}

/** The text a person pastes back. */
export function resultTable({ rows, verdict, cleaned }) {
  const w = Math.min(72, Math.max(...rows.map(([q]) => q.length), 10));
  return ['', '===== RESULT (copy from here) =====',
    ...rows.map(([q, a]) => `${q.padEnd(w)} | ${a}`),
    `${'Test files deleted'.padEnd(w)} | ${cleaned ? 'yes' : 'NO'}`,
    '',
    verdict === 'yes' ? 'ANSWER: GitHub always named the account that really pushed.'
      : verdict === 'no' ? 'ANSWER: GitHub did NOT always name the account that really pushed. Do not switch Team projects on.'
        : 'ANSWER: not known. The test did not get to the end.',
    '===== RESULT (to here) =====', ''].join('\n');
}

// ── the terminal ─────────────────────────────────────────────────────────

/** One line from the terminal. Hidden: raw mode, nothing is echoed, not even stars. */
export function readLine(input, output, question, { hidden }) {
  return new Promise((resolve, reject) => {
    output.write(question);
    let buf = '';
    const raw = !!input.isTTY;
    if (raw) input.setRawMode(true);
    input.setEncoding('utf8'); input.resume();
    const end = (fn, v) => { input.removeListener('data', on); if (raw) input.setRawMode(false); input.pause(); output.write('\n'); fn(v); };
    function on(chunk) {
      // A terminal may wrap a paste in these two marks.
      for (const ch of chunk.replace(/\x1b\[20[01]~/g, '')) {
        if (ch === '\r' || ch === '\n') return end(resolve, buf);
        if (ch === '\x03' || ch === '\x04') return end(reject, new Stop('You stopped the test.'));
        if (ch === '\x7f' || ch === '\b') { if (buf) { buf = buf.slice(0, -1); if (!hidden) output.write('\b \b'); } continue; }
        if (ch < ' ') continue;
        buf += ch;
        if (!hidden) output.write(ch);
      }
    }
    input.on('data', on);
  });
}

async function main() {
  const { stdin, stdout, argv, env } = process;
  if (argv.length > 2) { stdout.write('This test takes nothing on the command line. If you typed a token there, delete that token on GitHub: the terminal keeps what you type.\n'); return 2; }
  if (!stdin.isTTY || !stdout.isTTY) { stdout.write('Run this test yourself in a terminal window: it asks for two tokens, and they must not come from a file.\n'); return 2; }
  if (env.NODE_DEBUG || env.NODE_OPTIONS) { stdout.write('NODE_DEBUG or NODE_OPTIONS is set, and could write a token to the screen. Open a new terminal window and start again.\n'); return 2; }
  const ac = new AbortController();
  // Between two questions Ctrl-C must still clean up: the next wait is refused.
  process.on('SIGINT', () => ac.abort());
  const guard = () => { if (ac.signal.aborted) { throw new Stop('You stopped the test.'); } };
  let cleaning = false;
  const r = await runLiveTest({
    ask: (q) => { guard(); return readLine(stdin, stdout, q, { hidden: false }); },
    askHidden: (q) => { guard(); return readLine(stdin, stdout, q, { hidden: true }); },
    say: (l) => { if (l.includes('Cleaning up')) cleaning = true; stdout.write(`${l}\n`); },
    fetch: (u, i) => { if (!cleaning) guard(); return globalThis.fetch(u, { ...i, redirect: 'error' }); },
    sleep: (ms) => new Promise((res) => setTimeout(res, ms)),
    now: () => Date.now(),
  });
  stdout.write(resultTable(r));
  return r.verdict === 'yes' && r.cleaned ? 0 : 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => { process.exitCode = code; }, () => { process.stdout.write('The test stopped.\n'); process.exitCode = 1; });
}
