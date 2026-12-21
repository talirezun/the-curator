// scripts/fixtures/win-claude/preload.mjs — A WINDOWS PC WITH THE CLAUDE APP, for a server that runs on any computer.
//
//   node --import <this file> src/server.js   with
//     CURATOR_TEST_INSTALL_PLATFORM=win32   CURATOR_TEST_INSTALL_HOME=C:\Users\Dana
//     CURATOR_FIXTURE_WIN_DISK=<a temp folder that stands for C:\>
//
// The Setup installer then plans for Windows with real Windows paths; every C:\… it reads or writes is that temp
// folder's. The package check answers "Claude is installed" (its folder under Packages exists, as Windows makes it at
// install, before the app was ever opened); the app is running while <disk>/claude-running exists.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { __setSetupDeps } from '../../../src/routes/setup-connect.js';
import { defaultIO } from '../../../src/brain/setup-install/common.js';

const disk = process.env.CURATOR_FIXTURE_WIN_DISK;
if (!disk || !path.isAbsolute(disk)) throw new Error('win-claude fixture: CURATOR_FIXTURE_WIN_DISK is not set');
const onDisk = (p) => (typeof p === 'string' && /^c:\\/i.test(p) ? path.join(disk, ...p.slice(3).split('\\')) : p);
const real = defaultIO();
const io = Object.fromEntries(Object.entries(real).map(([k, f]) => [k, typeof f === 'function' && k !== 'now' && k !== 'sleep' ? (...a) => f(...a.map(onDisk)) : f]));
const deps = { io, appx: { checked: true, families: ['Claude_pzs8sxrjxfjjc'] } };
Object.defineProperty(deps, 'running', { enumerable: true, get: () => ({ 'claude-desktop': { checked: true, running: existsSync(path.join(disk, 'claude-running')) } }) });
__setSetupDeps(deps);
