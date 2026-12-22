#!/usr/bin/env node
/**
 * test-constellation-tiers.js — OFFLINE (T6). The Map's drawing ladder,
 * shared/constellation/tiers.js, and the grey line that says when it is
 * lighter (shared/constellation/model.js tierLine; CN-1, CN-15, CN-17).
 *
 *   §1  the start: a software renderer → Light; a graphics card → Full; no
 *       WebGL → the still drawing; on battery → Light (not remembered)
 *   §2  the measuring: a window is slow over 40 ms; three slow ones in a row,
 *       10 s apart, step down ONE level; one slow moment never does (P16)
 *   §3  not up while it is open; up again by itself on a later day
 *   §4  the settings: Full is never stepped down by a probe; Light may still;
 *       Off draws nothing
 *   §5  the line: over the whole grid, `lighter` (and the grey line) exactly
 *       when the drawing is lower than the setting asks for; Off has no stage
 *   §6  p90 itself, and a DUMB CROSS-CHECK against a sort-and-index
 */
import { chooseTier, createPace, rememberedLevel, p90, targetTier, isSoftwareRenderer, TIERS, SETTINGS, SLOW_MS, SLOW_WINDOWS, SLOW_APART_MS, WINDOW_FRAMES, WINDOW_MIN, LIFT_MS, REASONS } from '../src/public/next/shared/constellation/tiers.js';
import { tierLine, TIER_LINE } from '../src/public/next/shared/constellation/model.js';

let passed = 0; let failed = 0;
function ok(cond, name, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); }
}
const rank = (t) => TIERS.indexOf(t);
const M3 = 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)';
const SW = 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';
const LLVM = 'llvmpipe (LLVM 15.0.7, 256 bits)';

console.log('§1 the start');
{
  const a = chooseTier({ setting: 'auto', rendererString: M3 });
  ok(a.tier === 'full' && !a.lighter && a.reason === null, 'a graphics card starts Full, no line', a);
  const s = chooseTier({ setting: 'auto', rendererString: SW });
  ok(s.tier === 'light' && s.lighter && s.reason === 'software' && s.words === REASONS.software, 'SwiftShader → Light at once, said in plain words', s);
  ok(chooseTier({ setting: 'auto', rendererString: LLVM }).tier === 'light', 'llvmpipe → Light');
  ok(chooseTier({ setting: 'auto', rendererString: 'Microsoft Basic Render Driver' }).tier === 'light', 'Microsoft Basic Render → Light');
  ok(s.remember === false, 'a software renderer is not REMEMBERED (it is checked every time; a new driver can lift it)', s);
  const b = chooseTier({ setting: 'auto', rendererString: M3, onBattery: true });
  ok(b.tier === 'light' && b.reason === 'battery' && b.remember === false && b.lighter, 'on battery → Light, not remembered', b);
  const n = chooseTier({ setting: 'auto', webgl: false });
  ok(n.tier === 'still' && n.reason === 'no-webgl', 'no WebGL → the still drawing', n);
  ok(isSoftwareRenderer(SW) && isSoftwareRenderer(LLVM) && !isSoftwareRenderer(M3) && !isSoftwareRenderer(''), 'isSoftwareRenderer');
}

console.log('§2 the measuring: windows of frames (createPace)');
{
  /** Feed `ms` of frames of `dt` each from time t; `counts` per frame. → the closed windows, and the time after. */
  const feed = (pace, t, ms, dt, counts = true) => { const out = []; const end = t + ms; while (t < end) { t += dt; const w = pace.frame(dt, t, counts); if (w) out.push({ ...w, t }); } return { out, t }; };
  const downs = (o) => o.filter((w) => w.down).length;
  { const p = createPace(); const r = feed(p, 0, 60000, 16.7); ok(r.out.length > 80 && downs(r.out) === 0, 'a minute at 60 frames a second: never down'); }
  { const p = createPace(); const r = feed(p, 0, 60000, 33.3); ok(downs(r.out) === 0, '★ a steady 30 frames a second is good enough for the full map (an M1 on a large screen)'); }
  { const p = createPace(); const a = feed(p, 0, 9500, 90); const b = feed(p, a.t, 20000, 16.7); const c = feed(p, b.t, 9500, 90); ok(a.out.length > 3 && downs([...a.out, ...b.out, ...c.out]) === 0, '★ one slow moment, however many windows it fills, never lowers it; a second one after a good moment does not either'); }
  { const p = createPace(); const a = feed(p, 0, 15000, 90); const b = feed(p, a.t, 20000, 16.7); const c = feed(p, b.t, 9500, 90); ok(a.out.some((w) => w.slow === 2) && downs([...a.out, ...b.out, ...c.out]) === 0, '★ two slow moments, a good one, one slow: a good window forgets the slow ones'); }
  { const p = createPace(); const r = feed(p, 0, 60000, 50); const at = r.out.find((w) => w.down); ok(at && at.slow === SLOW_WINDOWS && at.t >= (SLOW_WINDOWS - 1) * SLOW_APART_MS && at.t < 26000, '★ slow for good: down after ' + SLOW_WINDOWS + ' slow windows, each ' + SLOW_APART_MS / 1000 + ' s apart', at); }
  { const p = createPace(); const r = feed(p, 0, 60000, 90, false); ok(r.out.length === 0, '★ a moment that does not count (loading, hidden, a Backup) is never measured'); }
  { const p = createPace(); let t = 0; let n = 0; for (let k = 0; k < 200; k++) { for (let i = 0; i < 20; i++) { t += 60; if (p.frame(i === 0 ? 0 : 60, t, true)) n++; } } ok(n === 0, 'a run broken before the window is full is thrown away, never joined to the next'); }
  { const p = createPace(); const r = feed(p, 0, 90000, 700); ok(r.out.length > 0 && downs(r.out) >= 1, 'very slow frames (0.7 s) still close a window, by its ' + WINDOW_MIN + ' frames', r.out[0]); }
  { const p = createPace(); const a = feed(p, 0, 26000, 50); p.reset(); const b = feed(p, a.t, 15000, 50); ok(downs(a.out) === 1 && downs(b.out) === 0, 'after a step the next level is measured from its own start'); }
  { const p = createPace(); let d = null; let t = 0; for (let i = 0; i < WINDOW_FRAMES; i++) { t += SLOW_MS; d = p.frame(SLOW_MS, t, true) || d; } ok(d && d.slow === 0, 'a p90 of exactly ' + SLOW_MS + ' ms is not slow'); }
}

console.log('§2b one level at a time');
{
  const l = chooseTier({ setting: 'auto', rendererString: M3, slow: true, current: 'full' });
  ok(l.tier === 'light' && l.remember === true && l.reason === 'slow', '★ from Full always to Light, never straight to the still drawing', l);
  const s = chooseTier({ setting: 'auto', rendererString: M3, slow: true, current: 'light', currentReason: 'slow' });
  ok(s.tier === 'still' && s.reason === 'very-slow' && s.remember, 'the still drawing only when Light itself was slow', s);
  const s2 = chooseTier({ setting: 'auto', rendererString: SW, slow: true, current: 'light', currentReason: 'software' });
  ok(s2.tier === 'still' && s2.remember, 'SwiftShader, slow in Light → still', s2);
  ok(chooseTier({ setting: 'auto', rendererString: M3, slow: true, current: 'still' }).remember === false, 'nothing below the still drawing, nothing stored again');
}

console.log('§3 not up while the map is open; up again by itself on a later day');
{
  let faults = 0; let cases = 0;
  for (const setting of ['auto', 'light']) for (const current of TIERS) for (const slow of [true, false, undefined]) for (const remembered of [null, ...TIERS]) {
    cases++;
    const r = chooseTier({ setting, rendererString: M3, current, slow, remembered });
    if (rank(r.tier) < rank(current) || rank(r.tier) - Math.max(rank(current), rank(targetTier(setting)), remembered ? rank(remembered) : 0) > 1) faults++;
  }
  ok(faults === 0, 'over ' + cases + ' cases the open map never goes up, and never down by more than one level', faults);
  const now = Date.parse('2026-12-22T12:00:00Z'); const kept = (level, ago) => rememberedLevel({ level, at: new Date(now - ago).toISOString() }, now);
  ok(kept('light', 3600e3) === 'light' && kept('still', 3600e3) === 'still', 'the same day: the level it measured');
  ok(kept('light', LIFT_MS) === null && kept('still', LIFT_MS) === 'light' && kept('still', 2 * LIFT_MS) === null, '★ a day later one level higher, two days later the full map: by itself');
  ok(rememberedLevel('still', now) === null && rememberedLevel('light', now) === null && rememberedLevel(null, now) === null && rememberedLevel({ level: 'still' }, now) === null && kept('still', -5000) === null, '★ what v4.21 stored (a bare word), or a time that cannot be, holds nothing down: measured afresh');
  const rem = chooseTier({ setting: 'auto', rendererString: M3, remembered: 'light' });
  ok(rem.tier === 'light' && rem.lighter && rem.reason === 'remembered', 'a remembered Light opens Light, with the line', rem);
  ok(chooseTier({ setting: 'full', rendererString: M3, remembered: 'still', slow: true }).tier === 'full', '★ the person’s Full wins over anything measured');
}

console.log('§4 the settings');
{
  ok(chooseTier({ setting: 'full', rendererString: M3, slow: true, current: 'full' }).tier === 'full', 'Full is never stepped down by the measuring');
  ok(chooseTier({ setting: 'full', rendererString: SW }).tier === 'full', 'Full on a software renderer stays Full (the person chose it)');
  ok(chooseTier({ setting: 'full', rendererString: M3, onBattery: true }).tier === 'full', 'Full on battery stays Full');
  ok(chooseTier({ setting: 'full', webgl: false }).tier === 'still', 'Full without WebGL is the still drawing (nothing else can draw)');
  const lt = chooseTier({ setting: 'light', rendererString: M3 });
  ok(lt.tier === 'light' && !lt.lighter, 'Light that keeps up stays Light, no line (that is what was asked for)', lt);
  const ls = chooseTier({ setting: 'light', rendererString: M3, slow: true, current: 'light' });
  ok(ls.tier === 'still' && ls.lighter, 'Light that is slow → the still drawing, with the line', ls);
  const off = chooseTier({ setting: 'off', rendererString: M3 });
  ok(off.tier === null && !off.lighter, 'Off → no stage at all', off);
  ok(targetTier('auto') === 'full' && targetTier('full') === 'full' && targetTier('light') === 'light' && targetTier('off') === null, 'targetTier');
  ok(chooseTier({ setting: 'nonsense', rendererString: M3 }).tier === 'full', 'an unknown setting reads as Auto');
}

console.log('§5 the grey line');
{
  let bad = []; let n = 0;
  for (const setting of SETTINGS) for (const r of [M3, SW, '']) for (const bat of [true, false, null]) for (const webgl of [true, false]) for (const slow of [undefined, true]) for (const current of [undefined, ...TIERS]) {
    n++;
    const c = chooseTier({ setting, rendererString: r, onBattery: bat, webgl, slow, current });
    const target = targetTier(setting);
    const lower = c.tier !== null && rank(c.tier) > rank(target);
    const line = tierLine({ lighter: c.lighter });
    if (c.lighter !== lower || (!!line !== lower) || (line && line.text !== TIER_LINE) || (line && line.mark !== 'off')) bad.push({ setting, r, bat, webgl, slow, current, c });
  }
  ok(bad.length === 0, 'over ' + n + ' cases the grey ○ line shows exactly when the drawing is lower than the setting', bad.slice(0, 3));
  ok(tierLine({ lighter: true }).mark === 'off', 'the line\'s mark is the grey ○ (off), never amber (CN-17)');
}

console.log('§6 p90');
{
  ok(p90([]) === null && p90(null) === null, 'no frames → null');
  ok(p90([0, 0, 10]) === 10, 'zero deltas (a first frame after a wake) are ignored');
  ok(p90([5]) === 5 && p90([900, 1100]) === 1100, 'one or two slow frames still decide');
  let seed = 3; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let mismatch = 0;
  for (let k = 0; k < 2000; k++) {
    const v = Array.from({ length: 1 + Math.floor(rnd() * 80) }, () => +(rnd() * 60).toFixed(2) + 0.01);
    const s = v.slice().sort((a, b) => a - b);
    const ref = s[Math.max(0, Math.ceil(s.length * 0.9) - 1)];
    if (p90(v) !== ref) mismatch++;
  }
  ok(mismatch === 0, 'cross-check against sort-and-index over 2,000 random windows', mismatch);
}

console.log('\n' + '─'.repeat(60));
console.log('Passed: ' + passed + '   Failed: ' + failed);
process.exit(failed ? 1 : 0);
