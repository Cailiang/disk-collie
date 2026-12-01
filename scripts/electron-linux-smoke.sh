#!/usr/bin/env bash
set -euo pipefail

: "${DISPLAY:?Run this script inside xvfb-run}"
: "${DBUS_SESSION_BUS_ADDRESS:?Run this script inside dbus-run-session}"

# Use an isolated, unlocked Secret Service for the real credential-storage checks.
smoke_desktop_directory="$(mktemp -d)"
export XDG_DATA_HOME="${smoke_desktop_directory}/data"
export GNOME_KEYRING_CONTROL="${smoke_desktop_directory}/keyring"
mkdir -p "${XDG_DATA_HOME}" "${GNOME_KEYRING_CONTROL}"
node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))' >"${smoke_desktop_directory}/password"
gnome-keyring-daemon --foreground --unlock --components=secrets \
  --control-directory="${GNOME_KEYRING_CONTROL}" \
  <"${smoke_desktop_directory}/password" >"${smoke_desktop_directory}/keyring.log" 2>&1 &
smoke_keyring_pid=$!

# Xvfb supplies an X server, but minimize/restore needs a window manager.
window_manager_log="$(mktemp)"
openbox --sm-disable >"${window_manager_log}" 2>&1 &
window_manager_pid=$!
cleanup() {
  kill "${window_manager_pid}" 2>/dev/null || true
  wait "${window_manager_pid}" 2>/dev/null || true
  rm -f "${window_manager_log}"
  kill "${smoke_keyring_pid}" 2>/dev/null || true
  wait "${smoke_keyring_pid}" 2>/dev/null || true
  rm -rf "${smoke_desktop_directory}"
}
trap cleanup EXIT

for attempt in {1..50}; do
  if xprop -root _NET_SUPPORTING_WM_CHECK 2>/dev/null | grep -Eq 'window id # 0x[1-9a-fA-F]'; then
    for keyring_attempt in {1..50}; do
      if dbus-send --session --print-reply --dest=org.freedesktop.DBus /org/freedesktop/DBus org.freedesktop.DBus.NameHasOwner string:org.freedesktop.secrets | grep -q 'boolean true'; then
        npm run electron:smoke
        exit 0
      fi
      if ! kill -0 "${smoke_keyring_pid}" 2>/dev/null; then
        cat "${smoke_desktop_directory}/keyring.log"
        exit 1
      fi
      sleep 0.1
    done
    cat "${smoke_desktop_directory}/keyring.log"
    echo 'Secret Service did not become ready for the Electron smoke test' >&2
    exit 1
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
