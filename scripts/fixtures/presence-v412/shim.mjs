// scripts/fixtures/presence-v412/shim.mjs — for the e2e suites of package C
// (e2e-projects, e2e-home) while package A's v4.12.0 routes are not on the
// branch: a browser-side fetch wrapper that answers ONLY when the server
// says 404 for GET /api/computers, /api/presence or /api/health/background,
// with the CONTRACT's own example shapes (this folder). Once the real routes
// exist they answer and the shim never speaks. It never touches a write.
//
// `setupUse` (optional): { toolId: useObject } is added to a setup payload's
// tools that carry no `use` yet (the server before A), so Set up later can be
// driven; a payload that has `use` is left exactly as the server sent it.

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
  return `(() => {
    const FX = ${JSON.stringify({ computers, presence, background, setupUse })};
    window.__v412fx = FX;
    const orig = window.fetch.bind(window);
    const json = (v) => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } });
    window.fetch = async function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      const method = String((init && init.method) || 'GET').toUpperCase();
      const res = await orig(input, init);
      if (method !== 'GET') return res;
      const p = url.replace(/^https?:\\/\\/[^/]+/, '').split('?')[0];
      if (res.status === 404) {
        if (p === '/api/computers') return json(window.__v412fx.computers);
        if (p === '/api/presence') return json(window.__v412fx.presence);
        if (p === '/api/health/background') return json(window.__v412fx.background);
      }
      if (window.__v412fx.setupUse && res.ok && /^\\/api\\/setup\\/projects\\/[^/]+\\/[^/]+(\\/last)?$/.test(p)) {
        const body = await res.clone().json().catch(() => null);
        const data = body && (body.reading || body);
        const tools = data && Array.isArray(data.tools) ? data.tools : null;
        if (tools && tools.every((t) => !t || !t.use)) {
          for (const t of tools) if (t && window.__v412fx.setupUse[t.id]) t.use = window.__v412fx.setupUse[t.id];
          return json(body);
        }
      }
      return res;
    };
  })();`;
}
