// scripts/fixtures/presence-v412/shim.mjs — for the e2e suites of package C
// (e2e-projects, e2e-home) while package A's v4.12.0 routes are not on the
// branch: a browser-side fetch wrapper that answers ONLY when the server
// says 404 for GET /api/computers, /api/presence or /api/health/background,
// with the CONTRACT's own example shapes (this folder). Once the real routes
// exist they answer and the shim never speaks. It never touches a write.
//
// `setupUse` (optional): { toolId: useObject } REPLACES the listed tools'
// `use` verdict in a setup payload, so Set up later can be driven in a demo
// world where every harness is in use (v4.12.0 integration: the real server
// now sends `use`; the verdict itself is pinned offline in test-in-use.js).
// Tools not listed are left exactly as the server sent them.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(path.join(DIR, f), 'utf8'));

export function shimSource(o = {}) {
  const computers = o.computers || read('computers.json');
  const presence = o.presence || read('presence.json');
  const background = o.background || read('background.json');
  const setupUse = o.setupUse || null;
  // `force` (optional): reads answered from the fixtures EVEN when the server
  // answers — e2e-home draws Home over the CONTRACT's presence (one harness in
  // use now, a chat app, an idle one, another computer), a world the demo
  // folder cannot make; the routes themselves are pinned offline
  // (test-computers-route §4).
  const force = Array.isArray(o.force) ? o.force : [];
  return `(() => {
    const FX = ${JSON.stringify({ computers, presence, background, setupUse, force })};
    window.__v412fx = FX;
    const orig = window.fetch.bind(window);
    const json = (v) => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } });
    window.fetch = async function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = String((init && init.method) || 'GET').toUpperCase();
      const res = await orig(input, init);
      if (method !== 'GET') return res;
      const p = url.replace(/^https?:\\/\\/[^/]+/, '').split('?')[0];
      const forced = (k) => window.__v412fx.force.indexOf(k) !== -1;
      if (p === '/api/presence' && forced('presence')) return json(window.__v412fx.presence);
      if (p === '/api/computers' && forced('computers')) return json(window.__v412fx.computers);
      if (res.status === 404) {
        if (p === '/api/computers') return json(window.__v412fx.computers);
        if (p === '/api/presence') return json(window.__v412fx.presence);
        if (p === '/api/health/background') return json(window.__v412fx.background);
      }
      if (window.__v412fx.setupUse && res.ok && /^\\/api\\/setup\\/projects\\/[^/]+\\/[^/]+(\\/last)?$/.test(p)) {
        const body = await res.clone().json().catch(() => null);
        const data = body && (body.reading || body);
        const tools = data && Array.isArray(data.tools) ? data.tools : null;
        if (tools && tools.some((t) => t && window.__v412fx.setupUse[t.id])) {
          for (const t of tools) if (t && window.__v412fx.setupUse[t.id]) t.use = window.__v412fx.setupUse[t.id];
          return json(body);
        }
      }
      return res;
    };
  })();`;
}
