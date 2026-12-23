#!/usr/bin/env node
/** test-first-ten.js (v4.24.0): the first ten minutes on Home (views/home/first). */
let failed = 0; let n = 0; const ok = (c, what) => { n++; if (!c) { failed++; console.log('  ✗ ' + what); } };
const M = await import('../src/public/next/views/home/first/model.js'); const P = await import('../src/public/next/views/home/first/page.js');
ok(M.showsFirst(true, null) && !M.showsFirst(false, null), 'new people only: a brain with pages never sees it');
ok(M.showsFirst(false, { article: { title: 'x' } }) && !M.showsFirst(true, { done: true }), 'goes on after the first pages; "Not now" ends it for good');
ok(['AIzaSyA', 'sk-ant-x', 'sk-or-v1-x', 'hello'].map(M.providerOfKey).join() === 'gemini,anthropic,openrouter,', 'the key says whose it is; anything else is not guessed');
const s = (o) => ({ hasKey: false, key: '', busy: '', error: '', file: null, price: null, progress: null, pages: [], article: null, askable: false, ...o });
const words = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const h1 = P.firstHtml(s()); ok(/type="password"/.test(h1) && /id="ft-key-go"[^>]*disabled|disabled[^>]*id="ft-key-go"/.test(h1) && !/ft-pick/.test(h1), 'one open step: the key');
ok(/free tier/.test(words(h1)) && (h1.match(/target="_blank"/g) || []).length === 3, 'where to get one, and who bills');
const h2 = P.firstHtml(s({ hasKey: true, file: { name: 'a<b>.pdf' } })); ok(/Reading the price/.test(h2) && /disabled/.test(h2) && /a&lt;b&gt;\.pdf/.test(h2), 'no press before its price');
ok(/Read it · up to \$0\.04/.test(words(P.firstHtml(s({ hasKey: true, file: { name: 'a' }, price: 'up to $0.04' })))), 'the price stands on the press');
const pages = M.pagesOf([{ path: 'concepts/slow-reading.md' }, { path: 'summaries/a.md' }, { path: 'index.md' }, { path: 'concepts/slow-reading.md' }, null]);
ok(pages.map((p) => p.path).join() === 'summaries/a.md,concepts/slow-reading.md' && pages[1].name === 'Slow reading', 'pages: the summary first, once each, no index');
const h3 = P.firstHtml(s({ hasKey: true, pages, askable: true, article: { title: 'On reading', domain: 'my-notes', pages: 2 } }));
ok(/became 2 pages/.test(words(h3)) && /What are the main points of ‘On reading’\?/.test(words(h3)), 'then the first question, about the article');
for (const h of [h1, h2, h3]) ok((h.match(/btn-primary/g) || []).length === (h === h3 ? 0 : 1) && /id="ft-no"/.test(h) && (h.match(/aria-current/g) || []).length === 1, 'one primary (on the last step Home’s own Ask is it), one step, always a way out');
const lv = (keys) => ({ levels: { red: [], amber: keys.map((key) => ({ key })), grey: [] }, missing: [] }); const seen = (m) => P.needsBeside(m, (x) => x.levels.amber.map((i) => i.key).join());
ok(seen(lv(['left:start:api-key', 'left:start:domain'])) === '' && seen(lv(['left:start:api-key', 'agents:x'])) === 'agents:x', 'what the steps ask for is not said twice; every other need stays');
ok(P.needsBeside({ levels: { red: [], amber: [], grey: [] }, missing: ['team'] }, () => 'DRAWN') === 'DRAWN', 'what could not be read is still said');
console.log((failed ? '✗ ' : '✓ ') + 'test-first-ten: ' + (n - failed) + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
