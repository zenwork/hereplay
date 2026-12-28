# Host game library and purchases

A host can add a game or update an installed game independently of the here-play app. Once a game is ready, the host can start, pause, resume and replay it indefinitely offline. Guests join free through the [generic renderer](game-platform.md).

## What the host buys

| Host choice | Charge | Result |
|---|---|---|
| Buy a new game, e.g. Bank or roll 1.0 | One payment | Own the selected major edition, including all 1.x updates. |
| Install 1.1 or 1.1.2 | Included | Get improvements and fixes for the owned edition. |
| Decline 2.0 | None | Keep playing 1.x, including new matches and existing saves. |
| Buy 2.0 | One optional payment | Add the new major edition alongside 1.x. Ownership of 1.x remains intact. |
| Restore or download an owned edition again | None | Recover the purchase through the original store and reinstall that edition. |
| Join another host's game | None | No game purchase, catalogue download or here-play account. |

No subscriptions, expiry, renewal checks, per-session charges or per-seat fees. A platform app update does not constitute a paid game edition. Show the edition, price, compatibility and included updates before purchase. Distinguish **Buy**, **Download**, **Update free**, **Buy new edition** and **Play offline**. Never purchase or replace an edition automatically.

## Online preparation and offline play

- **Online on request.** The host opens the catalogue to acquire, restore or update a game. Use the platform store for payment. Verify the purchase, store durable local proof of ownership and download the complete package. A store account may be required for this step. No separate here-play sign-in is required.
- **Offline by default.** Open the installed library from local storage. Check package integrity, compatibility, assets and ownership locally. **Ready offline** means all are present. No startup catalogue refresh, recurring licence validation, remote assets, analytics or server clock. The game must work through a reboot, a long absence from the internet and an unavailable store.
- **Recovery.** If a purchase completes and the download fails, show **Retry download** without charging again. Restoring after app data loss or device replacement is an online acquisition step. Restoring purchases does not restore local saves. Cross-store transfer is outside the MVP.

## Publishing without an app release

Build, test and sign each game separately from the app. Publish the versioned package and a catalogue entry with the game ID, edition, store product, description, download size, compatibility requirements and release notes. The host discovers titles through this catalogue. Adding a title must require no change to a compiled registry in either app.

When the host selects **Check for updates**, compare installed versions with the catalogue. Show included updates separately from optional paid editions. Keep installed titles visible and playable if the catalogue is unavailable or no longer lists them. Do not send match data, saves or player identifiers to the catalogue.

## Package and version contract

Keep four decisions separate.

| Identifier | Purpose |
|---|---|
| Stable game ID and major edition | Key ownership by this pair. Map each paid edition to a distinct non-consumable store product. Check this pair for new matches, including solo play. |
| Exact package version and content digest | Identify the installed rules and assets used by a match. The package major version must match its edition. |
| Host runtime API and guest screen requirements | Check the installed host before activation and guest capabilities before play. A new edition need not change either API. |
| Save format version | Validate restored state using the original package. Keep save data separate from purchase records. |

Each here-play-published package contains a signed manifest, a compiled TypeScript game module and all required assets. The manifest identifies the game, edition, version, entry point, compatibility requirements, save format and file sizes and digests. The host verifies publisher authenticity independently of purchase ownership. Never send the module or purchase proof to guests.

The first playtest format carries a single bundled JavaScript module with its size and digest in the signed manifest. The developer CLI stages packages in the Android debug app over USB. The Games screen installs staged packages when it opens. It verifies the signature with a publisher key set when the host is built. The test host records ownership separately and uses Android's isolated JavaScript runtime with heap, response size and execution limits. Asset packaging and the online catalogue are subsequent work.

Run downloaded game logic in a restricted interpreter with a small data-only interface. Keep native plugins, the Capacitor bridge, network, filesystem, payment and device APIs outside its reach. The host app supplies state and inputs and validates returned data. Bound execution time and memory. No downloaded native binaries or changes to the app shell.

## Safe installation and saves

1. Check compatibility and space, including versions needed by saved games. Stage downloads separately. Validate the signature, manifest, file set, sizes, integrity and runtime compatibility before loading. Reject damaged, substituted or unsupported packages.
2. Activate a verified version atomically for future matches. Recover the previous working version if activation fails. An interruption or failed update must leave the installed library and saves usable offline.
3. Pin each match to its exact package at creation. Never change rules mid-match. Keep that package locally while a live or saved match references it, including after minor updates. Prevent removal that would strand saves. Retain the latest installed version of each owned edition unless the host explicitly removes it.
4. Resume with the original version offline. Preserve incompatible saves and explain any problem. Do not force a paid upgrade, silently migrate a match or require a download to continue a retained save.

## Release checks

- Prove independent delivery with two signed test packages and local test ownership records. Exercise an included update, an unowned major edition, a declined upgrade and two owned editions on unchanged host and guest builds.
- Interrupt downloads and activation, run out of space, and try an invalid signature, a missing asset and an incompatible runtime. Reboot offline and play the previous version. Resume an older hidden-choice match after an update and compare its next result with an uninterrupted game.
- Before taking payments, test store purchase, cancellation, retry, restoration and offline play on physical devices. Verify the package runtime and distribution model against current store requirements. Signing alone does not establish store acceptance.

For Android, review [Google Play's interpreted code policy](https://support.google.com/googleplay/android-developer/answer/16559646?hl=en), [payments policy](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en) and [one-time products](https://developer.android.com/google/play/billing/one-time-products). Before adding iOS hosting, review [Apple's App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) sections 2.5.2, 3.1.1 and 4.7, including mini-game distribution, indexing, permissions and age restrictions. The iOS guest receives only screen data and permitted assets.
