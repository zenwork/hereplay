#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
adb="${ADB:-adb}"
package="$1"
if [ -n "${ANDROID_SERIAL:-}" ]; then
  set -- -s "$ANDROID_SERIAL"
else
  set -- -d
fi
"$adb" "$@" shell -T "run-as com.hereplay.app sh -c 'mkdir -p files && cat > files/incoming-game.tmp && mv files/incoming-game.tmp files/incoming-game.hereplay'" < "$package"
echo 'Package queued. Reopen the Games screen on Android to install it.'
