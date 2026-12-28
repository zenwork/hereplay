#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
adb="${ADB:-adb}"
if [ -n "${ANDROID_SERIAL:-}" ]; then
  set -- -s "$ANDROID_SERIAL"
else
  set -- -d
fi
"$adb" "$@" get-state >/dev/null
invitation=$("$adb" "$@" exec-out screencap -p | xcrun swift scripts/read-hereplay-qr.swift)
if [ -z "$invitation" ]; then
  echo 'Show the entire here-play invitation QR on the Android host screen and try again.' >&2
  exit 1
fi
printf '%s' "$invitation" | pbcopy
xcrun simctl pbsync host "${IOS_SIMULATOR_ID:-booted}"
echo 'Invitation copied. Select Paste in the iPhone guest.'
