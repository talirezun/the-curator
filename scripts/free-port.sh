#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# v4.24.0: make the app's port free, ending ONLY this install's own server.
#
# The launcher and the installer used to end whatever held the port
# (`lsof -ti :3333 | xargs kill -9`): any other program's server, and even a
# browser that merely had a connection to it. Now a process is ended only when
#   · it LISTENS on the port, and
#   · it is `src/server.js` of the given install folder.
# It is asked to end first, and forced after 3 seconds.
#
# Usage: bash scripts/free-port.sh <port> <install-dir>
#   exit 0  the port is free
#   exit 3  another program holds it: its name is on stderr, nothing was ended
# ─────────────────────────────────────────────────────────────────────────────
set -u
export PATH="/usr/sbin:/usr/bin:/bin:/sbin:${PATH:-}"
PORT="${1:-}"; DIR="${2:-}"
[[ "$PORT" =~ ^[0-9]+$ && -d "$DIR" ]] || { echo "Usage: free-port.sh <port> <install-dir>" >&2; exit 2; }
DIR="$(cd "$DIR" && pwd -P)"

listeners() { lsof -nP -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | sort -u; }

# Is this process the server of THIS install? By its command and the folder it runs in.
is_ours() {
  local cmd cwd
  cmd="$(ps -ww -o command= -p "$1" 2>/dev/null)" || return 1
  [[ "$cmd" == *" $DIR/src/server.js"* ]] && return 0
  [[ "$cmd" == *" src/server.js"* ]] || return 1
  cwd="$(lsof -a -p "$1" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | head -1)"
  [[ "$cwd" == "$DIR" ]]
}

OURS=()
for pid in $(listeners); do
  if is_ours "$pid"; then OURS+=("$pid"); continue; fi
  name="$(basename "$(ps -o comm= -p "$pid" 2>/dev/null)" 2>/dev/null)"
  echo "Port $PORT is used by another program (${name:-unknown}, process $pid). Close it, then open The Curator again." >&2
  exit 3
done
[[ ${#OURS[@]} -eq 0 ]] && exit 0

for pid in "${OURS[@]}"; do kill "$pid" 2>/dev/null; done
for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  [[ -z "$(listeners)" ]] && exit 0
  sleep 0.2
done
# Asked and still there: the process number may have been given to another program meanwhile, so look again.
for pid in "${OURS[@]}"; do is_ours "$pid" && kill -9 "$pid" 2>/dev/null; done
sleep 0.3
exit 0
