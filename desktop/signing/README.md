# Signing

Ready, and switched off. Without certificates nothing in this folder runs and the app is built as always
(`npm run dist`, ad hoc signature on the Mac, none on Windows). Nothing here is packed into the app.

| File | What it does |
|---|---|
| `plan.mjs` | Says whether this build is signed. Names every value that is needed and what goes in |
| `electron-builder.signed.mjs` | What signing adds to `../electron-builder.yml` |
| `build.mjs` | The signed build, one command: `node signing/build.mjs` |
| `dry-run.mjs` | The Mac signing without a certificate, on a copy of a built app |
| `../../scripts/check-signing.mjs` | Lists what Apple or Windows would refuse in a built app |

**Turn it on:** create the GitHub secrets with the names in `plan.mjs`: five for the Mac, seven for Windows. Each
system switches on alone, when all its names have a value. Some of them but not all stops the release with the
missing names. **Never write a value into this repository; it is public.**

**First try:** push a rehearsal tag such as `v4.25.0-signtest.1`. It signs, notarises and checks, keeps the
installers as downloads of that run, and publishes nothing.

**The app ID stays** `com.talirezun.the-curator`, whatever the company is called. macOS ties permissions to it, and
Windows the installed copy: with a new one every update would become a second app.

**The dry run,** on a Mac, after `npm run dist`:

```sh
node signing/dry-run.mjs "dist/mac-arm64/The Curator.app" "/some/new/folder/The Curator.app"
node ../scripts/check-signing.mjs --mac "/some/new/folder/The Curator.app" --without-certificate
```
