#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
if [ -z "${IOS_SIMULATOR_ID:-}" ]; then
  devices=$(xcrun simctl list devices available --json)
  IOS_SIMULATOR_ID=$(printf '%s' "$devices" | python3 -c 'import json,sys
items = [d for group in json.load(sys.stdin)["devices"].values() for d in group if d.get("isAvailable") and d["name"].startswith("iPhone")]
items.sort(key=lambda d: d["state"] != "Booted")
print(items[0]["udid"] if items else "")')
fi
if [ -z "$IOS_SIMULATOR_ID" ]; then
  runtimes=$(xcrun simctl list runtimes --json)
  runtime=$(printf '%s' "$runtimes" | python3 -c 'import json,sys
items = [r for r in json.load(sys.stdin)["runtimes"] if r.get("isAvailable") and r["identifier"].startswith("com.apple.CoreSimulator.SimRuntime.iOS-")]
print(items[-1]["identifier"] if items else "")')
  if [ -z "$runtime" ]; then
    echo 'No iOS simulator runtime is installed. Install one in Xcode Settings > Components.' >&2
    exit 1
  fi
  IOS_SIMULATOR_ID=$(xcrun simctl create 'Hereplay iPhone' com.apple.CoreSimulator.SimDeviceType.iPhone-17 "$runtime")
fi
xcrun simctl bootstatus "$IOS_SIMULATOR_ID" -b
device_hub="$(dirname "$DEVELOPER_DIR")/Applications/DeviceHub.app"
simulator="$DEVELOPER_DIR/Applications/Simulator.app"
if [ -d "$device_hub" ]; then
  open -a "$device_hub" --args -CurrentDeviceUDID "$IOS_SIMULATOR_ID"
elif [ -d "$simulator" ]; then
  open -a "$simulator" --args -CurrentDeviceUDID "$IOS_SIMULATOR_ID"
else
  open -a Simulator
fi
xcodebuild -project ios/Hereplay.xcodeproj -target Hereplay -configuration Debug -sdk iphonesimulator SYMROOT="$PWD/ios/build" CODE_SIGNING_ALLOWED=NO build
xcrun simctl install "$IOS_SIMULATOR_ID" "$PWD/ios/build/Debug-iphonesimulator/Hereplay.app"
xcrun simctl launch "$IOS_SIMULATOR_ID" com.hereplay.app
