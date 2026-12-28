#!/bin/sh
# Run while the Mac is connected to the phone's hotspot and the phone has no upstream connection.
set -u
ADB=${ADB:-"$HOME/Library/Android/sdk/platform-tools/adb"}
WIFI_INTERFACE=${WIFI_INTERFACE:-en0}

if [ ! -x "$ADB" ]; then
  echo "Android Debug Bridge not found at $ADB. Set ADB to its location." >&2
  exit 1
fi
if ! command -v dig >/dev/null 2>&1; then
  echo 'dig is required for this test.' >&2
  exit 1
fi

laptop_ip=$(ipconfig getifaddr "$WIFI_INTERFACE" 2>/dev/null || true)
resolver=$(ipconfig getoption "$WIFI_INTERFACE" domain_name_server 2>/dev/null | awk '{print $1}' | head -1)
gateway=$(ipconfig getoption "$WIFI_INTERFACE" router 2>/dev/null | awk '{print $1}' | head -1)
if [ -z "$laptop_ip" ] || [ -z "$resolver" ] || [ -z "$gateway" ]; then
  echo "Could not read a DHCP address, gateway and DNS server from $WIFI_INTERFACE. Connect the Mac to the phone hotspot first." >&2
  exit 1
fi
if ! "$ADB" get-state >/dev/null 2>&1; then
  echo 'Connect and authorize the host phone over USB. If multiple devices are connected, set ANDROID_SERIAL.' >&2
  exit 1
fi

printf 'Mac Wi-Fi address: %s\nHotspot gateway: %s\nDHCP DNS server: %s\n' "$laptop_ip" "$gateway" "$resolver"
printf '\nHost route to a public IP (unreachable is expected):\n'
"$ADB" shell ip route get 1.1.1.1 2>&1 || true
query="hereplay-$(date +%s)-$$.example.com"
printf '\nFresh DNS lookup through the hotspot resolver (%s):\n' "$query"
dig "@$resolver" "$query" A +tries=1 +time=3 +noall +comments +answer
status=$?
printf '\nDNS command exit status: %s\n' "$status"
printf '%s\n' 'A timeout, SERVFAIL or REFUSED indicates this resolver did not resolve the fresh name during this test. A zero dig exit status means the server replied; it does not mean the lookup succeeded. A response alone does not prove the whole route or setup is safe or generally available.'
