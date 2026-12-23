#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Rebuilds The Curator.app from the current install.sh AppleScript template.
# Called by the update endpoint after git pull to ensure the .app stays current.
# Also called manually if the .app gets corrupted or needs rebuilding.
#
# Usage: bash scripts/build-app.sh [install-dir]
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

INSTALL_DIR="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
NODE_PATH="$(which node 2>/dev/null || echo '/usr/local/bin/node')"
APP_ICON="${INSTALL_DIR}/images/applet.icns"

echo "[build-app] Building The Curator.app at ${INSTALL_DIR}..."
echo "[build-app] Node.js: ${NODE_PATH}"

# Generate the AppleScript source
cat > /tmp/TheCurator.applescript << ASEOF
property appURL : "http://localhost:3333"
property projectPath : "${INSTALL_DIR}"
property nodeBin : "${NODE_PATH}"

on doStart()
    -- Make port 3333 free: only an earlier server of THIS install is ended, never another program
    try
        do shell script "/bin/bash " & quoted form of (projectPath & "/scripts/free-port.sh") & " 3333 " & quoted form of projectPath
    on error msg number n
        if n is 3 then
            display dialog "The Curator could not start." & return & return & msg buttons {"OK"} default button 1 with icon stop
            return
        end if
    end try
    delay 0.5
    do shell script "export PATH=\"/usr/local/bin:/opt/homebrew/bin:/opt/homebrew/sbin:\$PATH\"; cd " & quoted form of projectPath & " && nohup " & quoted form of nodeBin & " src/server.js >> /tmp/the-curator.log 2>&1 &"
    set attempts to 0
    repeat
        delay 1
        set attempts to attempts + 1
        try
            do shell script "curl -s --max-time 1 " & appURL & " > /dev/null 2>&1"
            do shell script "open " & appURL
            return
        end try
        if attempts > 20 then
            display dialog "The Curator could not start." & return & return & "Log: /tmp/the-curator.log" buttons {"OK"} default button 1 with icon stop
            return
        end if
    end repeat
end doStart

on run
    try
        do shell script "curl -s --max-time 1 " & appURL & " > /dev/null 2>&1"
        do shell script "open " & appURL
        return
    end try
    my doStart()
end run

on reopen
    try
        do shell script "curl -s --max-time 1 " & appURL & " > /dev/null 2>&1"
        do shell script "open " & appURL
    on error
        my doStart()
    end try
end reopen
ASEOF

# Compile
osacompile -o "${INSTALL_DIR}/The Curator.app" /tmp/TheCurator.applescript 2>/tmp/the-curator-build.log
if [[ ! -f "${INSTALL_DIR}/The Curator.app/Contents/Info.plist" ]]; then
  echo "[build-app] ERROR: osacompile failed"
  cat /tmp/the-curator-build.log 2>/dev/null
  exit 1
fi

# Apply icon
if [[ -f "$APP_ICON" ]]; then
  cp "$APP_ICON" "${INSTALL_DIR}/The Curator.app/Contents/Resources/applet.icns"
fi

# Stay-open so on reopen works
/usr/libexec/PlistBuddy -c "Add :OSAAppletStayOpen bool true" \
  "${INSTALL_DIR}/The Curator.app/Contents/Info.plist" 2>/dev/null || true

# Sign and clean
xattr -rd com.apple.quarantine "${INSTALL_DIR}/The Curator.app" 2>/dev/null || true
codesign --force --deep --sign - "${INSTALL_DIR}/The Curator.app" 2>/dev/null || true
touch "${INSTALL_DIR}/The Curator.app"

echo "[build-app] Done."
