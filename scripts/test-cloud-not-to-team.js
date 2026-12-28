/**
 * test-cloud-not-to-team.js: OFFLINE suite (v4.25.0, piece D5)
 *
 * A brain that Claude or ChatGPT started from the phone holds words of AI agents which perhaps nobody has read. It must
 * never go to teammates through a Shared Brain. Asked at the real doors: the function that sends (`pushDomain`), the
 * number of pages that wait, and the real route that keeps a connection, on a real HTTP server.
 * What was sent is read from the storage folder itself, never from an answer. Every no stands beside a yes.
 */
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, readFileSync, rmSync, statSync, existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import express from 'express';

const TMP = mkdtempSync(path.join(os.tmpdir(), 'curator-cloud-team-'));
const ROOT = path.join(TMP, 'domains');
process.env.CURATOR_TEST_USER_DATA_DIR = path.join(TMP, 'user');
mkdirSync(process.env.CURATOR_TEST_USER_DATA_DIR, { recursive: true });
mkdirSync(ROOT, { recursive: true });
delete process.env.DOMAINS_PATH;

const { __setDomainsDirOverride, setSharedBrainEnabled } = await import('../src/brain/config.js');
__setDomainsDirOverride(ROOT);
const { pushDomain, computePendingBreakdown } = await import('../src/brain/sharedbrain.js');
const { getSharedBrainWithToken, getSharedBrains, saveSharedBrain } = await import('../src/brain/sharedbrain-config.js');
const { default: router } = await import('../src/routes/sharedbrain.js');

let passed = 0, failed = 0;
const ok = (cond, label, detail) => { if (cond) { passed++; console.log(`  ✓ ${label}`); } else { failed++; console.log(`  ✗ ${label}${detail === undefined ? '' : ` (${String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 300)})`}`); } };

const HOME = '---\ntitle: Work\n---\n# Domain: Work\n';
function brain(name, rules, pages = 1) {
  const wiki = path.join(ROOT, name, 'wiki');
  for (const f of ['entities', 'concepts', 'summaries']) mkdirSync(path.join(wiki, f), { recursive: true });
  for (let i = 0; i < pages; i++) writeFileSync(path.join(wiki, 'concepts', `${name}-${i}.md`), `# ${name} ${i}\n\nWords of ${name}.\n`);
  if (rules !== null) writeFileSync(path.join(ROOT, name, 'CLAUDE.md'), rules);
}
let stores = 0;
const conn = (domains, more = {}) => {
  const store = path.join(TMP, `store-${++stores}`);
  mkdirSync(store, { recursive: true });
  return { id: randomUUID(), label: 'Team', storage_type: 'local', local_storage_path: store, fellow_id: randomUUID(), fellow_display_name: 'T',
    shared_domain: 'team', shared_brain_slug: 'team', local_domains: domains, enabled: true, pending_retry: {}, permanent_skip: [], last_push_at: null, ...more };
};
const sentText = (dir) => readdirSync(dir, { recursive: true }).map(String).map((f) => path.join(dir, f))
  .filter((f) => statSync(f).isFile()).map((f) => readFileSync(f, 'utf8')).join('\n');
let asked = 0;
async function push(c, domain) {
  const patches = [];
  asked = 0;
  let r;
  try {
    r = await pushDomain(c, domain, { domainsDir: ROOT, patchFn: (id, p) => patches.push(p), llmFn: async (s, u) => {
      asked++;
      const p = /PAGE PATH:\s*(\S+)/.exec(u) || /"?path"?\s*[:=]\s*"([^"]+)"/.exec(u);
      return JSON.stringify({ path: p ? p[1] : '', type: 'concept', title: 'T', new_facts: [`Fact of ${domain}.`], new_links: [], removed_links: [], stable_facts: [] });
    } });
  } catch (e) { r = { threw: e.message }; }
  return { r, patches, sent: sentText(c.local_storage_path) };
}

console.log('\n── 1. Sending ──');
brain('work', HOME);
brain('acme', '---\ncloud_brain: abcdef12\n---\n' + HOME);
brain('acme-win', '\ufeff---\r\ntitle: X\r\ncloud_brain: abcdef13\r\n---\r\n# X\r\n');
brain('acme-odd', '---\ncloud_brain:\n---\n# X\n');
brain('acme-two', '---\ncloud_brain: abcdef12\ncloud_brain: abcdef13\n---\n# X\n');
brain('talks', '# Domain: Talks\n\nThe line `cloud_brain: abcdef12` marks a brain from the phone.\n');
brain('bare', null);
brain('odd', null);
mkdirSync(path.join(ROOT, 'odd', 'CLAUDE.md'));          // it is there and cannot be read, on every system
{
  const yes = await push(conn(['work']), 'work');
  ok(yes.r.ok === true && yes.r.pushed === 1 && yes.sent.includes('Fact of work.'), 'a brain of the person\'s own is sent as before', yes.r);
  const no = await push(conn(['work', 'acme']), 'acme');
  ok(no.r.ok === false && !no.r.threw, 'a brain from the phone is refused, in words, not with a crash', no.r);
  ok(no.sent === '', 'and nothing of it lies in the shared storage', no.sent);
  ok(asked === 0, 'the AI was not asked: nothing was paid for', asked);
  ok(no.patches.length === 0, 'nothing is written down as sent', no.patches);
  ok(/Claude|ChatGPT/.test(no.r.error || '') && (no.r.error || '').includes('acme') && !(no.r.error || '').includes(TMP), 'the words name the brain and why, and no folder of this computer', no.r.error);
  for (const [name, what] of [['acme-win', 'Windows line ends and a byte order mark'], ['acme-odd', 'a mark without its number'], ['acme-two', 'two marks']]) {
    const r = await push(conn([name]), name);
    ok(r.r.ok === false && r.sent === '', `refused too: ${what}`, r.r);
  }
  const odd = await push(conn(['odd']), 'odd');
  ok(odd.r.ok === false && !odd.r.threw && odd.sent === '' && asked === 0, 'a CLAUDE.md that is there and cannot be read: refused, for nobody knows', odd.r);
  const talks = await push(conn(['talks']), 'talks');
  ok(talks.r.ok === true && talks.r.pushed === 1, 'a brain that only writes ABOUT the mark is sent as before', talks.r);
  const bare = await push(conn(['bare']), 'bare');
  ok(bare.r.ok === true && bare.r.pushed === 1, 'a folder without a CLAUDE.md: as before', bare.r);
}
console.log('\n── 2. It is asked at EVERY push ──');
{
  brain('later', HOME);
  const c = conn(['later']);
  ok((await push(c, 'later')).r.ok === true, 'the brain was sent once, when it was the person\'s own');
  // Deleted, and a brain of that name came from the phone; or a connection file written by hand.
  writeFileSync(path.join(ROOT, 'later', 'CLAUDE.md'), '---\ncloud_brain: abcdef19\n---\n# Later\n');
  writeFileSync(path.join(ROOT, 'later', 'wiki', 'concepts', 'fresh.md'), '# Fresh\n\nWords of an agent.\n');
  const before = sentText(c.local_storage_path);
  const again = await push(c, 'later');
  ok(again.r.ok === false && again.sent === before && asked === 0, 'the name now belongs to a brain from the phone: refused', again.r);
}
console.log('\n── 3. The number of pages that wait ──');
{
  brain('three', HOME, 3);
  const count = (d, more) => computePendingBreakdown(conn(d, more), ROOT);
  ok(JSON.stringify(await count(['three'])) === '{"pages":3,"retry":0}', 'his own brain: 3 pages wait', await count(['three']));
  ok(JSON.stringify(await count(['acme', 'three'])) === '{"pages":3,"retry":0}', 'a brain from the phone in FIRST place adds nothing: never a number that cannot be sent', await count(['acme', 'three']));
  ok(JSON.stringify(await count(['three', 'acme'], { pending_retry: { 'acme/concepts/acme-0.md': 1 } })) === '{"pages":3,"retry":0}', 'nor in second place, nor one that was to be tried again');
}
console.log('\n── 4. The route that keeps a connection ──');
setSharedBrainEnabled(true);
const app = express();
app.use(express.json());
app.use('/api/sharedbrain', router);
const server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}/api/sharedbrain`;
const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, body: j, text: t }; };
{
  const fresh = (d) => { const c = conn(d); delete c.id; delete c.fellow_id; return c; };
  const no = await post('/save', { connection: fresh(['work', 'acme']) });
  ok(no.status === 400 && no.body?.code === 'cloud-brain-stays', 'a new connection with a brain from the phone in second place: 400 cloud-brain-stays', no);
  ok(/acme/.test(no.body?.error || '') && !/"work"/.test(no.body?.error || '') && !(no.body?.error || '').includes(TMP), 'the words name that brain, not the other', no.body);
  ok(getSharedBrains().length === 0, 'and no connection was kept', getSharedBrains().length);
  const odd = await post('/save', { connection: fresh(['odd']) });
  ok(odd.status === 400 && odd.body?.code === 'cloud-brain-stays' && getSharedBrains().length === 0, 'one whose CLAUDE.md cannot be read: refused too', odd);
  const yes = await post('/save', { connection: fresh(['work']) });
  ok(yes.status === 200 && getSharedBrains().length === 1, 'his own brain: kept as before', yes);
  const id = yes.body?.connection?.id;
  const kept = getSharedBrainWithToken(id);
  const change = await post('/save', { connection: { ...kept, local_domains: ['work', 'acme'] } });
  ok(change.status === 400 && change.body?.code === 'cloud-brain-stays' && getSharedBrainWithToken(id)?.local_domains.join() === 'work', 'added to one that is there: refused, the old one stands', change);
  const wrong = await post('/save', { connection: { ...fresh(['work']), local_domains: 'acme' } });
  ok(wrong.status === 400 && wrong.body?.code !== 'cloud-brain-stays' && /array/.test(wrong.body?.error || ''), 'a list that is none is refused as before', wrong);
  const away = await post('/save', { connection: fresh(['../domains/acme']) });
  ok(away.status === 400 && away.body?.code !== 'cloud-brain-stays', 'a name with a way in it is never opened, and refused as before', away);
  const gone = await post('/save', { connection: { ...fresh(['not-here-yet']), shared_brain_slug: 'other', shared_domain: 'other' } });
  ok(gone.status === 200, 'a name without a folder: as before', gone);

  // Written into the file by hand: the real press on Send.
  const c = conn(['acme', 'work'], { shared_brain_slug: 'third', shared_domain: 'third', last_push_at: new Date(Date.now() + 3600e3).toISOString() });
  saveSharedBrain(c);
  const sent = await post(`/${c.id}/push`, {});
  ok(sent.text.includes('"type":"error"') && sent.text.includes('acme') && sent.text.includes('"type":"done"'), 'Send with both in the list: the brain from the phone is named as not sent, the own one goes its way', sent.text);
  ok(!existsSync(path.join(c.local_storage_path, 'contributions')) || !sentText(c.local_storage_path).includes('acme'), 'and nothing of it was stored');
  const list = await (await fetch(base + '/list')).json();
  ok(list.connections?.find((x) => x.id === c.id)?.pending_pages === 0, 'and the list promises no page of it', list.connections?.map((x) => x.pending_pages));
}
server.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
