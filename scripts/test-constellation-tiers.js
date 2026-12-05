#!/usr/bin/env node
/**
 * test-constellation-tiers.js — OFFLINE (PLAN T6). The Map's drawing ladder,
 * shared/constellation/tiers.js, and the grey line that says when it is
 * lighter (shared/constellation/model.js tierLine; CN-1, CN-15, CN-17).
 *
 *   §1  the start: a software renderer → Light; a graphics card → Full; no
 *       WebGL → the still drawing; on battery → Light (not remembered)
 *   §2  the probe: p90 > 25 ms → Light, p90 > 40 ms → the still drawing,
 *       remembered; the thresholds' edges
 *   §3  NEVER UP BY ITSELF: from every tier, every probe, a remembered tier
 *   §4  the settings: Full is never stepped down by a probe; Light may still;
 *       Off draws nothing
 *   §5  the line: over the whole grid, `lighter` (and the grey line) exactly
 *       when the drawing is lower than the setting asks for; Off has no stage
 *   §6  p90 itself, and a DUMB CROSS-CHECK against a sort-and-index
 */
import { chooseTier, p90, targetTier, isSoftwareRenderer, TIERS, SETTINGS, P90_LIGHT_MS, P90_STILL_MS, REASONS } from '../src/public/next/shared/constellation/tiers.js';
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

console.log('§2 the probe');
{
  ok(chooseTier({ setting: 'auto', rendererString: M3, probeP90: 8.3 }).tier === 'full', 'p90 8.3 ms (120 Hz) stays Full');
  ok(chooseTier({ setting: 'auto', rendererString: M3, probeP90: P90_LIGHT_MS }).tier === 'full', 'p90 exactly 25 ms stays Full (> 25 steps)');
  const l = chooseTier({ setting: 'auto', rendererString: M3, probeP90: 25.1, current: 'full' });
  ok(l.tier === 'light' && l.remember === true && l.reason === 'slow', 'p90 25.1 ms → Light, remembered', l);
  ok(chooseTier({ setting: 'auto', rendererString: M3, probeP90: P90_STILL_MS, current: 'full' }).tier === 'light', 'p90 exactly 40 ms → Light, not still');
  const s = chooseTier({ setting: 'auto', rendererString: M3, probeP90: 41, current: 'full' });
  ok(s.tier === 'still' && s.remember === true, 'p90 41 ms from Full → the still drawing, remembered', s);
  const s2 = chooseTier({ setting: 'auto', rendererString: SW, probeP90: 733, current: 'light', currentReason: 'software' });
  ok(s2.tier === 'still' && s2.reason === 'very-slow' && s2.remember, 'SwiftShader at 733 ms from Light → still, "even the simpler map drew too slowly"', s2);
}

console.log('§3 never up by itself');
{
  let faults = 0; let cases = 0;
  for (const setting of ['auto', 'light']) {
    for (const current of TIERS) {
      for (const probe of [1, 8, 16, 24, 25, 26, 39, 40, 41, 90, 1000]) {
        for (const remembered of [null, ...TIERS]) {
          cases++;
          const r = chooseTier({ setting, rendererString: M3, current, probeP90: probe, remembered });
          if (rank(r.tier) < rank(current)) faults++;
          if (setting === 'auto' && remembered && rank(r.tier) < rank(remembered)) faults++;
        }
      }
    }
  }
  ok(faults === 0, 'over ' + cases + ' cases no probe ever lifts the tier above where it is or what was remembered', faults);
  ok(chooseTier({ setting: 'auto', rendererString: M3, current: 'light', probeP90: 5 }).tier === 'light', 'a fast probe after a step down keeps Light');
  ok(chooseTier({ setting: 'auto', rendererString: M3, current: 'still', probeP90: 5 }).tier === 'still', 'a fast probe keeps the still drawing');
  const rem = chooseTier({ setting: 'auto', rendererString: M3, remembered: 'light' });
  ok(rem.tier === 'light' && rem.lighter && rem.reason === 'remembered', 'a remembered Light stays Light on the next open, with the line', rem);
  ok(chooseTier({ setting: 'full', rendererString: M3, remembered: 'still' }).tier === 'full', 'the person choosing Full starts again from the top (remembered is Auto\'s)');
}

console.log('§4 the settings');
{
  ok(chooseTier({ setting: 'full', rendererString: M3, probeP90: 500, current: 'full' }).tier === 'full', 'Full is never stepped down by a probe');
  ok(chooseTier({ setting: 'full', rendererString: SW }).tier === 'full', 'Full on a software renderer stays Full (the person chose it)');
  ok(chooseTier({ setting: 'full', rendererString: M3, onBattery: true }).tier === 'full', 'Full on battery stays Full');
  ok(chooseTier({ setting: 'full', webgl: false }).tier === 'still', 'Full without WebGL is the still drawing (nothing else can draw)');
  const lt = chooseTier({ setting: 'light', rendererString: M3, probeP90: 30 });
  ok(lt.tier === 'light' && !lt.lighter, 'Light at 30 ms stays Light, no line (that is what was asked for)', lt);
  const ls = chooseTier({ setting: 'light', rendererString: M3, probeP90: 60, current: 'light' });
  ok(ls.tier === 'still' && ls.lighter, 'Light at 60 ms → the still drawing, with the line', ls);
  const off = chooseTier({ setting: 'off', rendererString: M3 });
  ok(off.tier === null && !off.lighter, 'Off → no stage at all', off);
  ok(targetTier('auto') === 'full' && targetTier('full') === 'full' && targetTier('light') === 'light' && targetTier('off') === null, 'targetTier');
  ok(chooseTier({ setting: 'nonsense', rendererString: M3 }).tier === 'full', 'an unknown setting reads as Auto');
}

console.log('§5 the grey line');
{
  let bad = []; let n = 0;
  for (const setting of SETTINGS) for (const r of [M3, SW, '']) for (const bat of [true, false, null]) for (const webgl of [true, false]) for (const probe of [undefined, 10, 30, 50]) for (const current of [undefined, ...TIERS]) {
    n++;
    const c = chooseTier({ setting, rendererString: r, onBattery: bat, webgl, probeP90: probe, current });
    const target = targetTier(setting);
    const lower = c.tier !== null && rank(c.tier) > rank(target);
    const line = tierLine({ lighter: c.lighter });
    if (c.lighter !== lower || (!!line !== lower) || (line && line.text !== TIER_LINE) || (line && line.mark !== 'off')) bad.push({ setting, r, bat, webgl, probe, current, c });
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
