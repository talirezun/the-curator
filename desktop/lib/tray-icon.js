/**
 * The menubar glyph, generated rather than shipped.
 *
 * ╔═══════════════════════════════════════════════════════════════════════════╗
 * ║  WHY A GENERATOR AND NOT A .png IN THE REPO                               ║
 * ╚═══════════════════════════════════════════════════════════════════════════╝
 *
 * A checked-in binary is unreviewable and unassertable: a suite can say a file
 * exists and hash it, and nothing more. Generated from a description, the glyph
 * becomes ordinary code — the offline suite EXECUTES this module, decodes the
 * bytes back with the same zlib the encoder used, and asserts the actual pixel
 * coverage. That is the difference between "a file is present" and "the dotted
 * state really does differ from the idle state, in the middle of the mark, and
 * every pixel of it is black with only alpha varying".
 *
 * It also costs nothing at runtime: four 18px and four 36px images, built on
 * demand as states are needed, a few hundred microseconds each.
 *
 * ── IT IS A TEMPLATE IMAGE, WHICH IS A HARD CONSTRAINT ─────────────────────
 *
 * macOS renders a template image by taking ONLY its alpha channel and tinting
 * it for the current menu bar — light, dark, tinted wallpaper, and the inverted
 * state while the menu is open. That is the only thing guaranteed to look right
 * everywhere, and it is why this encoder emits 8-bit GREYSCALE+ALPHA with every
 * grey value pinned at 0. A coloured glyph would render as a coloured smear on
 * half of those backgrounds, and there is no way to carry colour in a template
 * image at all — Electron's own tray guidance says so, and the open Electron PR
 * that would allow a layered coloured dot has not landed.
 *
 * main.js must still call `image.setTemplateImage(true)`; the pixels being
 * correct is necessary and not sufficient. The suite asserts that call by
 * source scan and says so in its NOT ENFORCED block.
 *
 * ── THE FOUR STATES THE GLYPH CARRIES ─────────────────────────────────────
 *
 *   idle    open ring                              calm
 *   work    ring + dot in the middle               an agent on this computer is at work
 *   needs   ring + gap at top right + corner dot   something waits for you
 *   both    ring + middle dot + gap + corner dot   both at once
 *
 * No number and no animation. The corner dot comes from readings (lib/tray-reader.js);
 * the middle dot tails the usage log (lib/call-tail.js), with one one-shot timeout
 * to clear it 30 seconds after the last local call.
 */

import { deflateSync } from 'node:zlib';

/** Logical size in POINTS. 18pt is the conventional menu bar extra size; the
 *  bar itself is 22pt, so this leaves the standard breathing room above and
 *  below without the mark looking timid. */
export const ICON_POINTS = 18;

/** Supersampling factor for coverage. 4 means each output pixel is the mean of
 *  16 samples, which is enough to make an 18px circle read as a circle rather
 *  than as a staircase, and cheap enough to be irrelevant. */
const SS = 4;

// ── PNG encoding ────────────────────────────────────────────────────────────

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/** PNG signature, as its own export so the suite can assert against the
 *  specification's bytes rather than against this module's own opinion. */
export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

/** Colour type 4 = greyscale + alpha, 8 bits each. Two bytes per pixel. */
const COLOR_TYPE_GRAY_ALPHA = 4;

/**
 * Encode an alpha matrix as an 8-bit greyscale+alpha PNG with every grey value
 * at 0 — i.e. pure black shape, all information in alpha.
 *
 * @param {number[][]} alpha  rows of 0..255
 */
export function encodeAlphaPng(alpha) {
  const height = alpha.length;
  const width = height ? alpha[0].length : 0;
  if (!width || !height) throw new Error('encodeAlphaPng: empty matrix');

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;                       // bit depth
  ihdr[9] = COLOR_TYPE_GRAY_ALPHA;   // colour type
  ihdr[10] = 0;                      // compression: deflate
  ihdr[11] = 0;                      // filter: adaptive
  ihdr[12] = 0;                      // interlace: none

  // One filter byte (0 = None) then two bytes per pixel. Filter None keeps the
  // decode side trivially assertable: the suite inflates and reads the matrix
  // straight back out, with no filter reconstruction to get wrong in the test
  // and therefore no way for the test to agree with a broken encoder.
  const raw = Buffer.alloc(height * (1 + width * 2));
  let p = 0;
  for (let y = 0; y < height; y++) {
    raw[p++] = 0;
    for (let x = 0; x < width; x++) {
      raw[p++] = 0;                                  // grey: black
      raw[p++] = Math.max(0, Math.min(255, Math.round(alpha[y][x])));
    }
  }

  return Buffer.concat([
    PNG_SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── The mark ────────────────────────────────────────────────────────────────

function coverage(px, py, size, test) {
  let hit = 0;
  for (let sy = 0; sy < SS; sy++) {
    for (let sx = 0; sx < SS; sx++) {
      const x = px + (sx + 0.5) / SS;
      const y = py + (sy + 0.5) / SS;
      if (test(x, y, size)) hit++;
    }
  }
  return (hit / (SS * SS)) * 255;
}

/** The four legal tray icon states. Anything else normalises to 'idle'. */
export const TRAY_ICON_STATES = Object.freeze(['idle', 'work', 'needs', 'both']);

/** Normalise any state name to one of the four legal states (unknown → 'idle'). */
export function normalizeTrayState(state) {
  return state === 'work' || state === 'needs' || state === 'both' ? state : 'idle';
}

/**
 * The alpha matrix for one state at one pixel size.
 *
 * Everything is expressed as a FRACTION of the canvas so the 1x and 2x
 * representations are the same drawing at two resolutions rather than two
 * drawings that happen to look similar — which is the failure mode that makes
 * a retina icon subtly not match its own low-resolution twin.
 *
 * Geometry (fractions of canvas size n):
 *   ring:       centre (0.5n, 0.5n), outer radius 0.36n, width 0.095n
 *   middle dot: centre (0.5n, 0.5n), radius 0.15n                 (work, both)
 *   corner dot: centre (0.79n, 0.21n), radius 0.17n               (needs, both)
 *   gap:        transparent hole radius 0.24n at corner dot       (needs, both)
 *
 * @param {number} size    pixels
 * @param {'idle'|'work'|'needs'|'both'} state
 */
export function glyphMatrix(size, state) {
  const s = normalizeTrayState(state);
  const hasWork = s === 'work' || s === 'both';
  const hasNeeds = s === 'needs' || s === 'both';

  const c = size * 0.5;
  const outer = size * 0.36;                // ring outer radius
  const inner = size * 0.36 - size * 0.095; // ring inner radius (width 0.095n)
  const midDot = size * 0.15;               // filled centre: agent on this computer is at work
  const cornerX = size * 0.79;
  const cornerY = size * 0.21;
  const cornerDot = size * 0.17;            // top-right dot: something waits for you
  const gap = size * 0.24;                  // transparent cutout around corner dot

  const outer2 = outer * outer;
  const inner2 = inner * inner;
  const midDot2 = midDot * midDot;
  const cornerDot2 = cornerDot * cornerDot;
  const gap2 = gap * gap;

  const test = (x, y) => {
    if (hasNeeds) {
      const cdx = x - cornerX, cdy = y - cornerY;
      const cr2 = cdx * cdx + cdy * cdy;
      if (cr2 <= cornerDot2) return true;   // corner dot inside the cutout
      if (cr2 <= gap2) return false;        // transparent gap cutting the ring
    }
    const dx = x - c, dy = y - c;
    const r2 = dx * dx + dy * dy;
    if (r2 <= outer2 && r2 >= inner2) return true; // the ring
    if (hasWork && r2 <= midDot2) return true;     // the middle dot
    return false;
  };

  const rows = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) row.push(coverage(x, y, size, test));
    rows.push(row);
  }
  return rows;
}

/**
 * Both scale representations of one glyph state.
 *
 * TWO representations, not one: a 1x-only image is soft on every Mac sold in
 * the last decade, and a 2x-only image handed to a 1x display is downsampled by
 * the OS rather than drawn. main.js builds the nativeImage from `scale1` and
 * adds `scale2` as a second representation.
 *
 * @param {'idle'|'work'|'needs'|'both'} state
 * @returns {{points:number, state:'idle'|'work'|'needs'|'both', scale1:Buffer, scale2:Buffer}}
 */
export function trayIconPngs(state) {
  const s = normalizeTrayState(state);
  return {
    points: ICON_POINTS,
    state: s,
    scale1: encodeAlphaPng(glyphMatrix(ICON_POINTS, s)),
    scale2: encodeAlphaPng(glyphMatrix(ICON_POINTS * 2, s)),
  };
}
