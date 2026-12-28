#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK directory}"
ADB=${ADB:-"$ANDROID_HOME/platform-tools/adb"}
EMULATOR=${EMULATOR:-"$ANDROID_HOME/emulator/emulator"}
AVD_NAME=${AVD_NAME:-hereplay_api35}

find_emulator() {
  "$ADB" devices | awk '$1 ~ /^emulator-/ && $2 == "device" {print $1}' | while read -r device; do
    name=$("$ADB" -s "$device" emu avd name 2>/dev/null | tr -d '\r' | head -n 1)
    if [ "$name" = "$AVD_NAME" ]; then
      printf '%s\n' "$device"
      break
    fi
  done
}

serial=$(find_emulator)
if [ -z "$serial" ]; then
  log_file=$(mktemp "${TMPDIR:-/tmp}/hereplay-emulator.XXXXXX")
  echo "Starting $AVD_NAME (log: $log_file)"
  "$EMULATOR" -avd "$AVD_NAME" >"$log_file" 2>&1 &
  emulator_pid=$!
fi

echo 'Waiting for the emulator to finish booting...'
attempts=0
while [ "$attempts" -lt 150 ]; do
  if [ -z "$serial" ]; then serial=$(find_emulator); fi
  if [ -n "$serial" ]; then
    booted=$("$ADB" -s "$serial" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)
    [ "$booted" = 1 ] && break
  fi
  if [ -n "${emulator_pid:-}" ] && ! kill -0 "$emulator_pid" 2>/dev/null; then
    echo "Emulator exited before booting. See $log_file" >&2
    exit 1
  fi
  attempts=$((attempts + 1))
  sleep 2
done
if [ "$attempts" -ge 150 ]; then
  echo 'Emulator did not finish booting within five minutes.' >&2
  exit 1
fi

echo "Installing and starting here-play on $serial..."
ANDROID_SERIAL="$serial" JAVA_HOME="${GRADLE_JAVA_HOME:?Set GRADLE_JAVA_HOME to a compatible JDK}" ./gradlew :app:installDebug
"$ADB" -s "$serial" shell am start -n com.hereplay.app/.MainActivity
if [ -n "${emulator_pid:-}" ]; then
  echo 'here-play is running. Close the emulator or press Ctrl+C to stop it.'
  trap 'kill "$emulator_pid" 2>/dev/null || true' INT TERM
  wait "$emulator_pid"
fi
