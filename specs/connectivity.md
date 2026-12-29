# Connectivity

here-play uses installed guest apps and a local, authenticated connection. The Android host runs the session and sends [seat-specific screens](game-platform.md) to Android and iPhone guests. Solo and pass-and-play require no network.

## Offline guarantee

After app installation and [host game preparation](game-library.md), hosting, joining, playing, reconnecting, saving, resuming and rematching require no internet. A guest needs only the generic app, even for a game released after they installed it. Offer pass-and-play when a new player arrives offline without the app.

Internet may be present, disappear or return. Neither app may initiate external requests during play. Keep purchases, downloads, restoration and updates separate from sessions. Never fall back to a relay, external DNS, public certificate provisioning or a licence server.

## Join over Wi-Fi

1. **Prepare the network.** By default the host enables and manages their existing personal hotspot. here-play never requests its password or changes its settings. An app-created Android local-only hotspot is an alternative when supported. Request Wi-Fi permissions only for the features that need them. Keep solo and pass-and-play available on denial.
2. **Join the same network.** Show this instruction on the host before the invitation and on the guest join screen. Players must connect to the host's hotspot even with 5G available. For a local-only hotspot, offer the network QR first and explain that the phone may ask to stay connected without internet. If the phone changes networks, explain how to reconnect.
3. **Scan the game invitation.** The host selects the actual reachable local address at runtime. The guest app scans a fresh invitation containing the local endpoint, protocol version, session identifier, session certificate for host verification and a short-lived invitation token. The guest uses the certificate as a trust anchor limited to that connection and pins its public key. Never assume a fixed gateway or require multicast discovery.
4. **Verify the connection.** Use an established TLS implementation in the app. Verify that the host proves possession of the key identified by the invitation before sending credentials or private data. Limit trust to that session. No system certificate installation, global trust override or insecure fallback. Restrict the listener to the intended local interface and invitations to supported local endpoints.
5. **Approve a seat.** Confirm protocol and screen compatibility. The host approves each guest in person before sending any private view. The final approval can also explicitly start the game. Bind seats to authenticated connections. Close enrolment when ready. A QR alone cannot claim another player's seat.
6. **Recover or leave.** If the host loses its network, pause the match and keep the current game and seats in memory. Restore the local listener when the host selects a reachable network. Guests can reconnect to the original address if it is available, or scan the updated invitation to reach the new address. Reuse seat credentials only after verifying the same match and host key. Hide private information during disconnection and pause play until every seat returns. Ending the match or closing the host app clears the in-memory game and credentials. Release only hotspots created by here-play.

For the first implementation, use a local WebSocket over TLS with invitation-based verification in the app. Keep the game protocol independent of Wi-Fi so a later Bluetooth transport can use the same screens and actions.

## Validation

- Test Android and iPhone guest apps on both hotspot modes with mobile data off and no upstream network. Repeat with internet available and with guests preferring cellular data. Verify no external app requests when connectivity returns.
- Verify that a wrong host key, stale invitation, unapproved device or wrong-seat request fails safely before any private view is disclosed. Test permission denial, network loss, lock, rejoin and cleanup.
- Use synthetic seat data until authenticated encryption, guest approval and seat isolation pass on devices. Measure capacity and latency using the [MVP test plan](../plans/Offline-Game-MVP.md).

The historical HTTP browser counter was a public diagnostic. The [browser HTTPS investigation](../plans/trusted-local-https.md) records why that path was retired. Browser trust and multicast tests are outside the MVP.
