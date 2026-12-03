// src/brain/display-path.js — a folder path in the USER's terms, for a quiet
// line on screen (gate final #4): the home folder as "~", and never a
// temporary folder (a test or demo world under the OS temp dir says nothing
// about where a user's knowledge lives, so it is not shown: null).
// Pure; no file is read.

import os from 'node:os';
import path from 'node:path';

const TEMP_RES = [
  /^\/(private\/)?var\/folders\//, /^\/(private\/)?tmp(\/|$)/,
  /^[A-Za-z]:\\Users\\[^\\]+\\AppData\\Local\\Temp(\\|$)/i, /^[A-Za-z]:\\Windows\\Temp(\\|$)/i,
];

/**
 * displayFolderPath(p, { home, tmp }) → "~/Curator" | "/Volumes/x" | null.
 * `home` and `tmp` default to this machine's; a test passes its own.
 */
export function displayFolderPath(p, o = {}) {
  if (typeof p !== 'string' || !p) return null;
  const home = typeof o.home === 'string' ? o.home : os.homedir();
  const tmp = typeof o.tmp === 'string' ? o.tmp : os.tmpdir();
  const sep = p.includes('\\') && !p.includes('/') ? '\\' : '/';
  const under = (base) => !!base && (p === base || p.startsWith(base.endsWith(sep) ? base : base + sep));
  if (TEMP_RES.some((re) => re.test(p)) || under(tmp) || under(path.resolve(tmp))) return null;
  if (under(home)) return '~' + p.slice(home.length).replace(/\\/g, '/');
  return p;
}
