/**
 * The build config WITH certificates: electron-builder.yml plus what signing adds. Read only by build.mjs, and
 * only when every value of plan.mjs is there. Without them nobody opens this file and electron-builder.yml alone
 * decides, as always.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { signingPlan } from './plan.mjs';

const DESKTOP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * What osx-sign must NOT sign. It takes every binary file for a program: the app's five pictures, and Electron's
 * data files. Each would cost a call to Apple's time server and get a signature in its file attributes, which some
 * copies lose. Contents/Resources holds no program (scripts/check-signing.mjs refuses a build where it does);
 * the rest are Electron's own data files. ShipIt, a program under Versions/A/Resources, is signed.
 */
export const MAC_SIGN_IGNORE = Object.freeze(['/Contents/Resources/', '\\.(pak|dat|bin|nib|icns|car|plist|json|strings)$']);

/** Electron's libraries that come without a signature. Smart App Control in Windows 11 looks at every .dll. */
export const WIN_SIGN_DLLS = Object.freeze(['ffmpeg.dll', 'libEGL.dll', 'libGLESv2.dll', 'vk_swiftshader.dll', 'vulkan-1.dll', 'dxcompiler.dll']);

/** electron-builder signs every .exe it copies. Git's stay byte for byte as published: afterPack and check-build compare them. */
export function gitExclusions(manifest, sep = path.sep) {
  const out = Object.keys((manifest && manifest.files) || {}).filter((f) => /\.exe$/i.test(f)).map((f) => `!${sep}git${sep}${f.split('/').join(sep)}`);
  if (!out.length) throw new Error('No list of the bundled git: run `node lib/fetch-mingit.mjs` before building.');
  return out;
}

export function signedConfig({ platform = process.platform, env = process.env, manifest = null, sep = path.sep } = {}) {
  if (!signingPlan(platform, env).on) throw new Error('No certificates: build with `npm run dist`.');
  const v = (n) => env[n].trim();
  const base = { extends: './electron-builder.yml', forceCodeSigning: true };
  if (platform === 'darwin') {
    return {
      ...base,
      // The Team ID picks the certificate: electron-builder looks for it in the full name of each
      // "Developer ID Application" certificate, which ends with the team in brackets.
      mac: { identity: v('APPLE_TEAM_ID'), type: 'distribution', signIgnore: [...MAC_SIGN_IGNORE], notarize: true },
      dmg: { sign: true },
    };
  }
  return {
    ...base,
    // "Company" in the file's properties and "Publisher" in Windows' list of apps.
    extraMetadata: { author: { name: v('CURATOR_PUBLISHER') } },
    win: {
      azureSignOptions: {
        publisherName: v('CURATOR_PUBLISHER'),
        endpoint: v('AZURE_SIGNING_ENDPOINT'),
        codeSigningAccountName: v('AZURE_SIGNING_ACCOUNT'),
        certificateProfileName: v('AZURE_SIGNING_PROFILE'),
      },
      signExts: [...WIN_SIGN_DLLS, ...gitExclusions(manifest, sep)],
    },
  };
}

export default async function config() {
  let manifest = null;
  if (process.platform === 'win32') {
    const { DEFAULT_OUT_DIR, STAGE_DIR_NAME, MANIFEST_FILE } = await import('../lib/fetch-mingit.mjs');
    const f = path.join(path.resolve(DESKTOP, DEFAULT_OUT_DIR), STAGE_DIR_NAME, MANIFEST_FILE);
    if (existsSync(f)) manifest = JSON.parse(readFileSync(f, 'utf8'));
  }
  return signedConfig({ manifest });
}
