/**
 * plan.mjs: is this build signed with real certificates? One answer, for GitHub and for a local build.
 *
 * OFF is the normal state: none of the names below has a value, and the app is built exactly as before.
 * ON needs EVERY name of that system. Some but not all is a mistake and stops the build, so a release can never
 * go out unsigned because one value was forgotten.
 *
 * The values are GitHub secrets (Settings > Secrets and variables > Actions) with exactly these names. No value
 * may ever be written into this repository: it is public. Nothing here prints a value, only names.
 */
import { appendFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Name -> what goes in. */
export const MAC_SECRETS = Object.freeze({
  CSC_LINK: 'the "Developer ID Application" certificate with its key: the .p12 file as base64 text',
  CSC_KEY_PASSWORD: 'the password given to that .p12 file',
  APPLE_ID: 'the email address of the Apple account that sends the app to Apple',
  APPLE_APP_SPECIFIC_PASSWORD: 'an app-specific password of that account (never its real password)',
  APPLE_TEAM_ID: 'the ten characters Apple shows as Team ID',
});
export const WIN_SECRETS = Object.freeze({
  AZURE_TENANT_ID: 'Directory (tenant) ID of the App registration',
  AZURE_CLIENT_ID: 'Application (client) ID of the App registration',
  AZURE_CLIENT_SECRET: 'the VALUE of its client secret',
  AZURE_SIGNING_ENDPOINT: 'the address of the region, https://<region>.codesigning.azure.net',
  AZURE_SIGNING_ACCOUNT: 'the name of the Artifact Signing account',
  AZURE_SIGNING_PROFILE: 'the name of its Public Trust certificate profile',
  CURATOR_PUBLISHER: 'the company name exactly as on the certificate (its CN); the ONE place the publisher is named',
});
const NAMES = { darwin: MAC_SECRETS, win32: WIN_SECRETS };

/** { on, missing } for one system; throws when only some values are there or one cannot be right. */
export function signingPlan(platform, env = process.env) {
  if (!NAMES[platform]) return { on: false, missing: [] };
  const names = Object.keys(NAMES[platform]);
  const val = (n) => (typeof env[n] === 'string' ? env[n].trim() : '');
  const missing = names.filter((n) => !val(n));
  if (missing.length === names.length) return { on: false, missing };
  if (missing.length) {
    throw new Error(`Signing is half set up. Missing: ${missing.join(', ')}. Add them, or remove the others to build unsigned.`);
  }
  if (platform === 'darwin' && !/^[A-Z0-9]{10}$/.test(val('APPLE_TEAM_ID'))) throw new Error('APPLE_TEAM_ID is not ten capital letters and digits.');
  if (platform === 'win32' && !/^https:\/\/[a-z0-9]+\.codesigning\.azure\.net\/?$/.test(val('AZURE_SIGNING_ENDPOINT'))) {
    throw new Error('AZURE_SIGNING_ENDPOINT is not an address like https://<region>.codesigning.azure.net.');
  }
  return { on: true, missing: [] };
}

/**
 * GitHub's gate job knows only WHETHER each secret has a value (HAS_<NAME>=true|false), never the value.
 * -> { mac: 'on'|'off', win: 'on'|'off' }; throws when a system is half set up.
 */
export function gateAnswer(env = process.env) {
  const one = (names) => {
    const has = Object.keys(names).filter((n) => env[`HAS_${n}`] === 'true');
    if (has.length && has.length < Object.keys(names).length) {
      throw new Error(`Signing is half set up. Missing secrets: ${Object.keys(names).filter((n) => !has.includes(n)).join(', ')}.`);
    }
    return has.length ? 'on' : 'off';
  };
  return { mac: one(MAC_SECRETS), win: one(WIN_SECRETS) };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const a = gateAnswer();
    const text = `mac_signing=${a.mac}\nwin_signing=${a.win}\n`;
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, text);
    process.stdout.write(text);
  } catch (e) { console.error(`::error::${e.message}`); process.exit(1); }
}
