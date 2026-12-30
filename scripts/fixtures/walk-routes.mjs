/**
 * walk-routes.mjs — preloaded into a real server (NODE_OPTIONS, before anything imports a route) by scripts/test-guard-every-address.js.
 *
 * It knows every route the app has because it watches Express register them: which router a route belongs to, and under which
 * path a router is mounted. Nothing is read from the source and no list is kept by hand.
 *
 * NO ROUTE'S OWN CODE EVER RUNS HERE. A route's last handler is its own code; it is replaced by one that answers 299 and
 * names the route. Everything before it (the app's guards, a router's middleware, a route's own gate) is the real thing.
 * `x-entered` names a route that was chosen, `x-reached` one whose own code would have run. So a request that "reached" a route is one nobody refused, and asking /api/restart or /api/update is safe.
 *
 * Over IPC: { walk: 1 } → { routes: [{ method, path }], unmounted }. CURATOR_TEST_HOLE=1 makes two holes for the suite's own proof.
 */
import express from 'express';

const proto = express.Router;                       // every router's prototype (Express 4)
const mounts = new Map();                           // router → [[parent router | null, path]]
const routes = [];                                  // { router, path, route }
let app = null;
const METHODS = ['post', 'put', 'patch', 'delete'];
const isRouter = (f) => typeof f === 'function' && Array.isArray(f.stack) && typeof f.handle === 'function';
const flat = (l) => l.flat(Infinity);
const note = (child, parent, path) => {
  const l = mounts.get(child) || mounts.set(child, []).get(child);
  if (!l.some(([p, q]) => p === parent && q === path)) l.push([parent, path]);
};

const { use, route, handle } = proto;
proto.use = function (...a) {
  const paths = typeof a[0] === 'function' || (Array.isArray(a[0]) && typeof flat(a)[0] === 'function') ? ['/'] : flat([a[0]]);
  for (const f of flat(a)) if (isRouter(f)) for (const p of paths) note(f, this, p);
  return use.apply(this, a);
};
proto.route = function (path) {
  const r = route.call(this, path);
  for (const p of flat([path])) routes.push({ router: this, path: p, route: r });
  return r;
};
// A router that is loaded at its first request (server.js `later`) was never given to `use`: the request says where it hangs.
proto.handle = function (req, res, out) {
  if (app && this !== app._router && !mounts.has(this)) note(this, app._router, req.baseUrl || '/');
  return handle.call(this, req, res, out);
};
const dispatch = express.Route.prototype.dispatch;
express.Route.prototype.dispatch = function (req, res, done) {
  const last = this.stack[this.stack.length - 1];
  if (last && !last.curatorStub) {
    last.curatorStub = true; const me = this;
    last.handle = (rq, rs) => { rs.setHeader('x-reached', encodeURIComponent(`${rq.method} ${full(me)}`)); rs.status(299).end(); };
  }
  res.setHeader('x-entered', encodeURIComponent(`${req.method} ${full(this)}`));   // the route was chosen; its gate may still refuse
  return dispatch.call(this, req, res, done);
};

const joined = (a, b) => (a + (b === '/' ? '' : b)).replace(/\/+/g, '/') || '/';
function placesOf(router) {
  if (router === app._router) return [''];
  return (mounts.get(router) || []).flatMap(([parent, p]) => placesOf(parent).map((x) => joined(x, String(p))));
}
const full = (r) => { const e = routes.find((x) => x.route === r); return joined(placesOf(e.router)[0] ?? '?', String(e.path)); };

const listen = express.application.listen;
express.application.listen = function (...a) {
  app = this;
  if (process.env.CURATOR_TEST_HOLE) {
    // The two ways a guard can go missing: taken off one route that is there, and a new route that stands before it.
    app.use((req, _res, next) => { if (req.path === '/api/restart') { delete req.headers.origin; delete req.headers['sec-fetch-site']; req.headers.host = 'localhost'; } next(); });
    const fresh = express.Router(); fresh.delete('/thing/:id', (_req, res) => res.json({})); app.use('/api/brand-new', fresh);
    app._router.stack.splice(2, 0, ...app._router.stack.splice(-2));   // after Express' own two
  }
  return listen.apply(this, a);
};

process.on('message', async (m) => {
  if (!m || !m.walk) return;
  const out = []; let unmounted = 0;
  for (const { router, path, route: r } of routes) {
    const at = placesOf(router);
    const methods = r.methods._all ? METHODS : METHODS.filter((x) => r.methods[x]);
    if (!at.length) unmounted += methods.length ? 1 : 0;
    for (const p of at) for (const method of methods) out.push({ method: method.toUpperCase(), path: joined(p, String(path)), pattern: typeof path !== 'string' });
  }
  // Every place something hangs, for the first request that loads what is loaded late.
  const places = [...new Set(app._router.stack.filter((l) => !l.route && !isRouter(l.handle) && !l.regexp.fast_slash).map((l) => /^\^((?:\\\/[a-z0-9-]+)+)/i.exec(l.regexp.source)?.[1].replace(/\\\//g, '/')).filter(Boolean))];
  process.send({ walked: out, unmounted, places });
});
