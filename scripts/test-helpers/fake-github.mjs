// A stand-in for GitHub's pull requests, loaded with `node --import` before an invented world's server (messages-world.mjs):
// it answers GET /repos/…/pulls/<n> from the file CURATOR_FAKE_GITHUB and 404 for the rest of api.github.com. Test only.
import { readFileSync } from 'node:fs';

const real = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input && input.url ? input.url : input);
  if (!url.startsWith('https://api.github.com/')) return real(input, init);
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const m = /\/pulls\/(\d+)$/.exec(url);
  if (!m) return reply(404, { message: 'Not Found' });
  const f = JSON.parse(readFileSync(process.env.CURATOR_FAKE_GITHUB, 'utf8'));
  const merged = f.merged === true;
  const at = merged ? new Date().toISOString() : null;
  return reply(200, { number: Number(m[1]), state: merged ? 'closed' : f.state, merged, merged_at: at, closed_at: merged || f.state === 'closed' ? new Date().toISOString() : null,
    head: { sha: f.head }, mergeable: f.clash ? false : true, base: { ref: 'main' } });
};
