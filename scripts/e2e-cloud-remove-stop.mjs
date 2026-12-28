#!/usr/bin/env node
/**
 * e2e-cloud-remove-stop.mjs: LIVE_LOCAL. Setup › Claude & ChatGPT › Remove stops while saves wait (picture D), pressed for
 * real, at 1440 docked and 375 px, dark and light. Nothing is sent anywhere. SHOTS=<folder> keeps pictures.
 */
import { inBrowser, delay } from './test-helpers/cloud-setup-browser.mjs';
await inBrowser('e2e-cloud-remove-stop', async ({ start, press, X, until, step, shot, fits, say, sent, size, focus, key }) => {
  const seven = { ok: true, waiting: 7, oldest: null, recording: { claude: true, chatgpt: false }, heldBy: null };
  const there = (id) => X((x) => !!document.getElementById(x), id); const bodies = () => sent('/api/cloud/remove', 'POST');
  for (const [name, w, h, theme] of [['1440-dark', 1440, 1000, 'dark'], ['1440-light', 1440, 1000, 'light'], ['375-dark', 375, 812, 'dark']]) {
    console.log('\n' + name); await size(w, h); await start({ status: { recorded: true }, saves: seven }, theme);
    await press('su-ph-remove'); if (!await until('the stop', () => !!document.getElementById('su-ph-lose'), null, 6000).catch(() => null)) { step('Remove stops while 7 saves wait', false); return; }
    await delay(200); await shot(name + '-wait');
    step('7 saves wait: the stop, no red button, the focus on Open Backup, in sight', /7 saves are only on your server/.test(await say()) && !await there('su-ph-remove-go') && await focus() === 'su-ph-stop-backup' && await fits() && await X(() => { const r = document.getElementById('su-ph-stop-backup').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), [await say(), await focus()]);
    step('nothing was deleted', (await bodies()).length === 0);
    await X(() => { window.__x.remove = { ok: false, code: 'saves-wait', words: 'Saves are still waiting on your server, and nothing was deleted. Saving is off now.', fix: 'Press Back up now, then press “Remove” again.', waiting: 8, heldBy: null }; });
    await press('su-ph-lose'); await until('eight', () => /Remove and lose 8 saves/.test(document.querySelector('#setup-dock .su-flow').innerText));
    step('one more came: the new number, and the focus is on Open Backup, not on the loss', JSON.stringify(await bodies()) === '[{"lose":7}]' && await focus() === 'su-ph-stop-backup', [await bodies(), await focus()]);
    await X(() => { window.__x.remove = null; }); await press('su-ph-lose'); await until('removed', () => !!document.getElementById('su-ph-removed')); step('his yes to eight: removed', JSON.stringify(await bodies()) === '[{"lose":7},{"lose":8}]', await bodies());
    await start({ status: { recorded: true }, saves: { ok: false, code: 'saves-silent', words: 'Your server did not answer.', fix: 'Try again.', waiting: 7 } }, theme); await press('su-ph-remove'); await until('silent', () => !!document.getElementById('su-ph-stop-again')); await delay(200); await shot(name + '-silent');
    step('silent: Try again has the focus, the loss names no number', await focus() === 'su-ph-stop-again' && /When last asked: 7\./.test(await say()) && /Remove and lose what waits/.test(await say()) && await fits(), await say());
    await X((s) => { window.__x.saves = { ...s, waiting: 0 }; }, seven); await key('Enter'); await until('the red button', () => !!document.getElementById('su-ph-remove-go'));
    step('Enter asks again: nothing waits, the red button of today', !await there('su-ph-lose') && (await bodies()).length === 0); await shot(name + '-none');
    await press('su-ph-remove-go'); await until('removed', () => !!document.getElementById('su-ph-removed')); step('and it carries no yes for a loss', JSON.stringify(await bodies()) === '[{}]', await bodies());
    await start({ status: { recorded: true }, saves: seven }, theme); await press('su-ph-remove'); await press('su-ph-stop-backup'); await until('Backup', () => localStorage.getItem('curator-next-view') === 'sync' || !!document.querySelector('.syn-page, [class^="syn-"]')); step('Open Backup opens the Backup page', (await bodies()).length === 0); await shot(name + '-backup');
    await start({ status: { recorded: true }, saves: seven }, theme); await press('su-ph-remove'); await until('the stop', () => !!document.getElementById('su-ph-lose'));
    await X(() => { window.__x.remove = { ok: false, code: 'offline', words: 'Your computer appears to be offline.', fix: 'Connect and try again.' }; });
    await press('su-ph-lose'); await until('offline refusal', () => /offline/.test(document.querySelector('#setup-dock .su-flow').innerText));
    await key('Enter'); await delay(300);
    step('non-stop refusal after loss: Enter sends no second remove', (await bodies()).length === 1, await bodies());
  }
});
