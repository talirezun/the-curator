// Preloaded into the server by scripts/e2e-instant.mjs (`node --import`): the first source is read by a
// canned Gemini answer (one page), so nothing is sent and nothing is paid. Any other host answers 503.
const local = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  const u = String(url && url.url ? url.url : url);
  let host = ''; try { host = new URL(u).hostname; } catch { /* relative */ }
  if (['', 'localhost', '127.0.0.1'].includes(host)) return local(url, opts);
  if (!u.includes('generateContent')) return new Response('{}', { status: 503 });
  const text = JSON.stringify({ title: 'Punched cards', slug: 'punched-cards', pages: [
    { path: 'summaries/punched-cards.md', content: '---\ntype: summary\n---\n# Punched cards\n\n**Source:** cards.txt\n\n## Key Takeaways\n- A card has 80 columns.\n\n## Concepts Introduced or Referenced\n- [[punched-card]]\n' },
    { path: 'concepts/punched-card.md', content: '---\ntype: concept\n---\n# Punched card\n\n## Definition\nA paper card with 80 columns.\n\n## Related\n- [[punched-cards]]\n' }] });
  return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP', index: 0 }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 200, totalTokenCount: 1100 } }), { status: 200, headers: { 'content-type': 'application/json' } });
};
