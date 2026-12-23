/**
 * scripts/test-helpers/e2e-fixb.mjs — the Map release's fix round B, pinned IN
 * Ask (the ONE world of scripts/e2e-constellation.mjs, the stub model). Called
 * by that script; it hands its helpers in. Every press that stands for a
 * person is a REAL pointer at the control's coordinates; every key a REAL key.
 *
 *   runSplitNotes  B6 — a Sources title is never crushed by its side note
 *                  ("◌ stands alone · from the earlier answer, not in your
 *                  selection"): with Ask's column at 420, 500 and 640 px the
 *                  title keeps ≥ 60% of the row's text room, or its whole
 *                  width when shorter; the note gives way (ellipsized), never
 *                  the title.
 *   runEnd         B1 — an answer asked on a NARROW stage (1100 px window,
 *                  Ask's column at 640: a ≈ 390 px stage) is fitted, not held
 *                  at the edges; the window grows → the same fit again.
 *                  B6 at 375 px. B7 — the phone (375×812): the end of the
 *                  answer (Copy, Ask again…, Show on the map, the
 *                  cost) scrolls clear of the composer, and nothing of a line
 *                  scrolled under the sticky "↑ Q" line shows through it.
 */

/** B10: every picker in the composer's strip sits inside it, clear of the
 *  priced button (Ask or "Ask about N pages"), and a real point on each
 *  length segment hits that segment. */
function composerFaults(page) {
  return page.evaluate(() => {
    const strip = document.getElementById('chat-composer-pickers'); if (!strip) return { missing: true };
    const panel = document.getElementById('chat-options');
    const sel = document.querySelector('#chat-composer[data-selection] .chp-sel-send #chat-sel-ask');
    const send = sel && sel.getBoundingClientRect().width ? sel : document.getElementById('chat-send-btn');
    const sr = send ? send.getBoundingClientRect() : null; const st = strip.getBoundingClientRect();
    const bad = [];
    const parts = [strip, panel].filter(Boolean).flatMap((box) => [...box.querySelectorAll('.lb-btn, #chat-options-btn, [data-kit-seg]')]).filter((e) => e.getBoundingClientRect().width > 0);
    for (const e of parts) {
      const r = e.getBoundingClientRect(); const t = (e.textContent || '').trim().slice(0, 20);
      if (r.right > (panel && panel.contains(e) ? panel.getBoundingClientRect() : st).right + 1) bad.push(t + ' past the strip');
      if (sr && r.left < sr.right && r.right > sr.left && r.top < sr.bottom && r.bottom > sr.top) bad.push(t + ' under ' + send.id);
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !(hit === e || e.contains(hit))) bad.push(t + ' covered');
    }
    return { segs: parts.filter((e) => e.hasAttribute('data-kit-seg')).length, parts: parts.length, sendId: send && send.id, selection: !!sel, bad };
  });
}
async function composerAtWidths(C, label) {
  const { page, delay, key } = C;
  const out = [];
  for (const [k, code, vk, want] of [['Home', 'Home', 36, 420], ['Enter', 'Enter', 13, 500], ['End', 'End', 35, 640]]) {
    await page.evaluate(() => { const e = document.querySelector('.chp-grip'); if (e) e.focus(); });
    await key(k, code, vk); await delay(450);
    out.push(Object.assign({ want, label }, await composerFaults(page)));
  }
  await page.evaluate(() => { const e = document.querySelector('.chp-grip'); if (e) e.focus(); });
  await key('Enter', 'Enter', 13); await delay(300);
  return out;
}
/** B10 with Options shut and open (the length control is the kit segmented), at the three column widths. */
export async function runComposerFit(C, label) {
  const { page, press, delay, step } = C;
  const simple = await composerAtWidths(C, label + ' · Options shut');
  await press('#chat-options-btn'); await delay(500);
  const pro = await composerAtWidths(C, label + ' · Options open');
  // the owner's case: a LONG priced label ("Ask about 125 pages · ≈ $0.0123–$0.0456") leaves the strip
  // ~145 px beside it at the 500 px column — the layout must hold for any width of that button
  await page.evaluate(() => { const e = document.getElementById('chat-sel-ask'); const b = e && e.getBoundingClientRect().width ? e : document.getElementById('chat-send-btn'); if (b) { b.style.minWidth = '300px'; b.setAttribute('data-e2e-wide', ''); } });
  await delay(300);
  const wide = Object.assign({ want: 500, label: label + ' · a 300 px priced button' }, await composerFaults(page));
  await page.evaluate(() => { const b = document.querySelector('[data-e2e-wide]'); if (b) { b.style.minWidth = ''; b.removeAttribute('data-e2e-wide'); } });
  await press('#chat-options-btn'); await delay(500);
  const all = simple.concat(pro, [wide]);
  step('★ B10 (' + label + '): at 420, 500 and 640 px, Options shut and open, every composer picker (Short · Balanced · Long included) is inside its strip, clear of the priced button, and a real point on it hits it',
    all.length === 7 && wide.segs >= 3 && all.every((o) => !o.missing && o.parts >= 1 && o.bad.length === 0) && pro.some((o) => o.segs >= 3), JSON.stringify(all));
}

/** The last answer's rows that carry a side note, measured. */
function notesRows(page) {
  return page.evaluate(() => {
    // the last answer with a side note (the newest answer may have none)
    const withNotes = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].filter((m) => m.querySelector('.answer-src-notes'));
    const last = withNotes.pop();
    if (!last) return [];
    last.scrollIntoView({ block: 'center' });
    return [...last.querySelectorAll('[data-src-row]')].filter((s) => s.querySelector('.answer-src-notes') && s.getBoundingClientRect().width > 0).map((s) => {
      const box = s.getBoundingClientRect();
      const num = s.querySelector('.answer-src-n').getBoundingClientRect();
      const t = s.querySelector('.answer-src-title'); const tr = t.getBoundingClientRect();
      const nb = s.querySelector('.answer-src-notes').getBoundingClientRect();
      const room = box.width - num.width;
      const truncated = t.scrollWidth > t.clientWidth + 1;
      return { title: t.textContent.slice(0, 32), share: Math.round((tr.width / room) * 100) / 100, truncated, noteW: Math.round(nb.width),
        inRow: nb.right <= box.right + 1 && tr.right <= nb.left + 1, ok: (!truncated || tr.width >= 0.6 * room - 2) && nb.width >= 14 && nb.right <= box.right + 1 };
    });
  });
}

export async function runSplitNotes(C) {
  const { page, delay, step, key } = C;
  const grip = '.chp-grip';
  const focusGrip = () => page.evaluate((g) => { const e = document.querySelector(g); if (e) e.focus(); return !!e; }, grip);
  const widthNow = () => page.evaluate((g) => { const e = document.querySelector(g); return e ? Number(e.getAttribute('aria-valuenow')) : null; }, grip);
  const out = [];
  for (const [k, code, vk, want] of [['Home', 'Home', 36, 420], ['Enter', 'Enter', 13, 500], ['End', 'End', 35, 640]]) {
    if (!(await focusGrip())) { out.push({ want, grip: false }); continue; }
    await key(k, code, vk);
    await delay(500);
    out.push({ want, at: await widthNow(), rows: await notesRows(page) });
  }
  // back to the default column (Enter)
  if (await focusGrip()) { await key('Enter', 'Enter', 13); await delay(400); }
  await runComposerFit(C, 'with a selection');
  step('★ B6 (l1–l3): with Ask\'s column at 420, 500 and 640 px every Sources title keeps ≥ 60% of its row (or its whole width) — the side note gives way, ellipsized, never the title',
    out.length === 3 && out.every((o) => o.at === o.want && o.rows.length >= 1 && o.rows.every((r) => r.ok)), JSON.stringify(out));
}

export async function runEnd(C) {
  const { page, press, until, delay, step, ask, KOJI, decodePng, shot } = C;
  const grip = '.chp-grip';
  // B10 again here, where the selection of §10 has been cleared (Ask's own priced button)
  await runComposerFit(C, 'later in the chat');
  // ── B1 in Ask: an answer on a narrow stage is FITTED (the owner's numbers held at the edge) ──
  await page.setViewport(1100, 800, 1);
  await delay(700);
  const mapOpen = () => page.evaluate(() => !!document.querySelector('#chat-map .chp-map-stage .cst'));
  if (!(await mapOpen())) {
    const b = await page.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => /^Show (the|on the) map/.test(e.textContent.trim())); if (!x) return false; x.setAttribute('data-e2e-fixb-map', '1'); return true; });
    if (b) { await press('[data-e2e-fixb-map="1"]'); await delay(1500); }
  }
  await page.evaluate((g) => { const e = document.querySelector(g); if (e) e.focus(); }, grip);
  await C.key('End', 'End', 35);
  await delay(600);
  await ask(KOJI);
  await until('the numbers on the narrow map', () => document.querySelectorAll('#chat-map .cst-badge:not([hidden])').length >= 6, null, 20000);
  await delay(2600);
  const narrow = await page.evaluate(() => {
    const sp = document.querySelector('#chat-map .cst-space').getBoundingClientRect();
    const bs = [...document.querySelectorAll('#chat-map .cst-badge:not([hidden])')].map((b) => { const r = b.getBoundingClientRect(); return { n: b.dataset.n, edge: b.hasAttribute('data-edge'), in: r.left >= sp.left && r.right <= sp.right && r.top >= sp.top && r.bottom <= sp.bottom }; });
    return { stageW: Math.round(sp.width), badges: bs };
  });
  step('★ B1 (owner, 1100 px window, Ask at 640): the answer on a ' + narrow.stageW + ' px stage is FITTED — every quoted number on its dot, none held at an edge',
    narrow.stageW < 480 && narrow.badges.length >= 6 && narrow.badges.every((b) => !b.edge && b.in), JSON.stringify(narrow));
  await shot('fixb-b1-narrow');
  // the window grows under the settled answer: the same fit again
  await page.setViewport(1440, 900, 1);
  await delay(2200);
  const wide = await page.evaluate(() => [...document.querySelectorAll('#chat-map .cst-badge:not([hidden])')].map((b) => b.hasAttribute('data-edge')));
  step('★ B1: the window grows (1100 → 1440): the answer is fitted again, none held at an edge', wide.length >= 6 && wide.every((e) => !e), JSON.stringify(wide));
  await page.evaluate((g) => { const e = document.querySelector(g); if (e) e.focus(); }, grip);
  await C.key('Enter', 'Enter', 13);
  await delay(400);

  // ── the phone (375×812): the map closed, Ask alone ──
  if (await mapOpen()) { await press('#chat-map-close'); await delay(700); }
  await page.setViewport(375, 812, 1);
  await delay(900);
  // B6 at 375: the title wins there too
  const phoneRows = await notesRows(page);
  step('★ B6 (375 px): a Sources title keeps ≥ 60% of its row beside "◌ stands alone"', phoneRows.length >= 1 && phoneRows.every((r) => r.ok), JSON.stringify(phoneRows));
  // B7 (m7): the end of the answer scrolls clear of the composer
  const end = await page.evaluate(() => {
    const main = document.getElementById('main') || document.scrollingElement;
    main.scrollTop = main.scrollHeight; window.scrollTo(0, document.documentElement.scrollHeight);
    const last = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop();
    const wrap = document.getElementById('chat-composer-wrap') || document.getElementById('chat-composer');
    const top = wrap.getBoundingClientRect().top;
    const ctrls = [...last.querySelectorAll('.answer-actions button, .answer-actions .answer-cost')].filter((e) => e.getBoundingClientRect().width > 0);
    return { composerTop: Math.round(top), ctrls: ctrls.map((e) => { const r = e.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { t: e.textContent.trim().slice(0, 30), bottom: Math.round(r.bottom), clear: r.bottom <= top + 1 && !!hit && (hit === e || e.contains(hit)) }; }) };
  });
  step('★ B7 (m7, 375×812): scrolled to its end, the answer\'s Copy, Ask again…, Show on the map and its cost sit ABOVE the composer, each pressable',
    end.ctrls.length >= 4 && end.ctrls.every((c) => c.clear) && end.ctrls.some((c) => /Copy/.test(c.t)) && end.ctrls.some((c) => /\$|free/.test(c.t)), JSON.stringify(end));
  // B7: a line of the answer scrolled half under the sticky head does not show through under it
  const placed = await page.evaluate(() => {
    const head = document.querySelector('.chp-head'); const hb = head.getBoundingClientRect().bottom;
    const last = [...document.querySelectorAll('.chat-msg-assistant:not(.chat-msg-thinking)')].pop();
    const p = last && last.querySelector('.answer-body p, .chat-md p, p');
    if (!p) return null;
    const rg = document.createRange(); rg.selectNodeContents(p); const lines = [...rg.getClientRects()];
    const main = document.getElementById('main') || document.scrollingElement;
    // put the middle of a line 4 px under the head's bottom edge
    const ln = lines[Math.min(1, lines.length - 1)]; main.scrollTop += (ln.top + ln.height / 2) - (hb + 4);
    const r2 = head.getBoundingClientRect();
    return { x: Math.round(r2.left), w: Math.round(r2.width), y: Math.round(r2.bottom) };
  });
  await delay(300);
  let band = null;
  if (placed && decodePng) {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: placed.x, y: placed.y + 1, width: placed.w, height: 6, scale: 1 } });
    const img = decodePng(Buffer.from(data, 'base64'));
    const lum = []; for (let i = 0; i < img.width * img.height; i++) { const k = i * img.channels; lum.push(0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]); }
    const min = Math.min(...lum); const max = Math.max(...lum);
    band = { min: Math.round(min), max: Math.round(max), spread: Math.round(max - min) };
  }
  step('★ B7 (m7): the 6 px under the sticky head are the canvas — no half line of the answer shows through (a line placed 4 px under it)', !!band && band.spread <= 6, JSON.stringify({ placed, band }));
  await shot('fixb-b7-phone');
  await page.setViewport(1440, 900, 1);
  await delay(600);
}
