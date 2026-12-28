# Trusted HTTPS for local play · feasibility investigation

> **Archived experiment.** The MVP now uses [installed guest apps](../specs/game-platform.md) with [invitation-based host verification](../specs/connectivity.md). The requirements and decision gate below applied to browser guests only. No further browser DNS, multicast or public certificate work is planned for the MVP.

## Original goal

Serve the guest page and WebSocket from the host over HTTPS/WSS with a browser-trusted certificate and authenticated host identity. Guests must not install an app, install a certificate, or bypass browser warnings. Play must continue with no internet after installation. A user-managed hotspot is the default; the app-created offline hotspot remains an alternative.

## Constraints to verify

- Public certificate authorities do not issue browser-trusted certificates for reserved private IP addresses or internal-only names. A self-signed certificate would produce warnings on unconfigured guests.
- A publicly trusted domain certificate can be provisioned separately from the local web server, but the guest must still resolve the name to the current host's local address. A public DNS lookup is not guaranteed to work when the hotspot has no internet. Do not assume a fixed gateway, DNS cache, or control of the user's hotspot DNS settings.
- Each host needs an appropriate private key and certificate lifecycle. Do not embed one shared private key in every app installation: compromising one host could allow impersonation of other hosts. Certificate validation alone must not be treated as proof that the guest joined the intended host.
- Public certificate issuance and renewal have expiry and connectivity requirements. Occasional online provisioning or renewal before a game is acceptable. Joining and play must work offline after that preparation. An expired or unavailable certificate must be reported clearly; do not silently downgrade private play to HTTP.
- Local-only and user-managed hotspots may differ in DNS behavior and routing. Device behavior must be measured on Android and iOS rather than inferred from one network.

## Experiments

1. On the OPPO personal hotspot and the app-created hotspot, record the guest DNS configuration, the host address, and whether the guest can resolve a host-controlled domain while mobile data and upstream internet are both disabled. Do not expose credentials or identifiers in notes.
2. Determine whether an ordinary Android app can provide the needed local DNS behavior on each hotspot without changing guest settings or requiring privileged control of the user's network. Test both Chrome and Safari on physical devices.
3. Separately prototype a browser-trusted certificate provisioned before the offline session, with a per-host private key and domain ownership validated through an established CA. Measure expiration, renewal, and how the device reaches the correct local address without public DNS during the session.
4. Verify that QR invitations identify the intended host, that an adjacent uninvited device cannot impersonate it, and that wrong, expired or stale certificates fail safely. Obtain a security review before using the result for private game data.

### First offline DNS result

With a Mac connected to an OPPO personal hotspot, the phone had no route to a public IP. A fresh DNS query sent to the hotspot's DHCP-provided resolver returned `REFUSED` with no answer. The `dig` command exited with status zero because it received a DNS response; that does not indicate successful name resolution. This is evidence for this device and configuration, not proof about all hotspots. It does not test whether an app can configure a local DNS resolver or whether a previously cached name resolves.

## Local name-resolution findings (28 December 2026)

### User-managed OPPO hotspot

The guest Mac received the OPPO hotspot gateway as its DNS server. With the host offline, that resolver returned `REFUSED` for a fresh name. While the hotspot was active, inspection of the host's UDP listeners showed that Android's tethering DNS service (system UID 1052) already owned port 53 on the hotspot address. Android's tethering implementation configures DNS forwarding through the system network service. This is an observation on this OPPO running Android 14, not a claim about every phone.

The documented `SoftApConfiguration` and local-only hotspot APIs examined do not expose an ordinary application API for replacing the DNS server or DHCP options on an already-running personal hotspot. We have not proven that no OEM-specific option exists. We have not tested whether an app-created hotspot exposes different behavior.

### mDNS and public names

Android network service discovery and mDNS can advertise local services and `.local` hostnames without a DNS server. Supported Android system resolvers query mDNS for `.local` names; actual Android browser, iPhone Safari and hotspot multicast behavior still need device testing. Publicly trusted CAs cannot issue certificates for internal `.local` names. Thus a successful `hereplay.local` lookup would not by itself give an unmodified guest a trusted HTTPS origin.

RFC 6762 permits (but does not require) a resolver to try mDNS for names outside `.local` when no conventional DNS server is available. The OPPO's hotspot provides a conventional resolver, which replied `REFUSED` in the offline test. The documented Android resolver support covers `.local`; it does not establish that current Android Chrome or iOS Safari will multicast queries for a publicly registered domain after a refusal. Treat non-`.local` mDNS as an unverified experiment, not a compatible solution.

### Consequence

We found no documented, generally reliable way for an ordinary host app to provide an offline, publicly certifiable hostname on an arbitrary existing Android hotspot to unmodified browser guests. This is a feasibility finding, not a proof of impossibility. Let’s Encrypt and a per-host key can address certificate issuance ahead of time, but do not make a guest resolve that hostname offline. Public DNS plus a pre-issued certificate is testable with internet, but public DNS availability or a guest cache cannot be assumed for the offline requirement.

A network whose DHCP/DNS is under the host operator's control could answer the public hostname locally, but that changes the assumed infrastructure. An app or a trusted certificate installed on each guest also changes the product requirement. Do not treat either as already approved. Keep HTTP limited to the public counter and keep private connected play blocked until name resolution, per-host identity and HTTPS/WSS work end to end.

References: [Android tethering DNS implementation](https://android.googlesource.com/platform/packages/modules/Connectivity/+/refs/heads/main/Tethering/src/com/android/networkstack/tethering/Tethering.java); [Android system UID definitions](https://android.googlesource.com/platform/system/core/+/master/libcutils/include/private/android_filesystem_config.h); [Android NSD service hostnames](https://developer.android.com/reference/android/net/nsd/NsdServiceInfo); [Android mDNS resolver](https://source.android.com/docs/core/ota/modular-system/dns-resolver); [RFC 6762](https://datatracker.ietf.org/doc/html/rfc6762); [CA/Browser Forum requirements](https://cabforum.org/working-groups/server/baseline-requirements/requirements/).

## Decision gate

A domain and certificate alone do not solve offline DNS or host identity. A publicly trusted domain and per-host certificates are a candidate to investigate, not a verified design. Android and iPhone guests must resolve the actual host address with no internet on both supported hotspot modes. Do not label the current public HTTP counter secure or add private game data. If the DNS, certificate lifecycle or identity requirements cannot all be met without changing guest settings, present the conflict and possible product tradeoffs before changing the no-guest-setup requirement.

References: [CA/Browser Forum baseline requirements](https://cabforum.org/working-groups/server/baseline-requirements/requirements/); [Let's Encrypt challenge types](https://letsencrypt.org/docs/challenge-types/); [MDN secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts).
