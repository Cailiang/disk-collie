#!/usr/bin/env bash
set -euo pipefail

: "${DISPLAY:?Run this script inside xvfb-run}"

# Xvfb supplies an X server, but minimize/restore needs a window manager.
window_manager_log="$(mktemp)"
openbox --sm-disable >"${window_manager_log}" 2>&1 &
window_manager_pid=$!
cleanup() {
  kill "${window_manager_pid}" 2>/dev/null || true
  wait "${window_manager_pid}" 2>/dev/null || true
  rm -f "${window_manager_log}"
}
trap cleanup EXIT

for attempt in {1..50}; do
  if xprop -root _NET_SUPPORTING_WM_CHECK 2>/dev/null | grep -Eq 'window id # 0x[1-9a-fA-F]'; then
    npm run electron:smoke
    exit 0
  fi
  if ! kill -0 "${window_manager_pid}" 2>/dev/null; then
    cat "${window_manager_log}" >&2
    exit 1
  fi
  sleep 0.1
done

cat "${window_manager_log}" >&2
echo 'Window manager did not become ready for the Electron smoke test' >&2
exit 1
