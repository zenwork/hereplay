# Offline tabletop games · MVP development plan

**Decision · Option B** — Install a generic guest app once. The host runs each TypeScript game and sends every player a description of their own screen. The guest renders it with built-in controls and sends actions back. Only the host downloads games. See the [game platform](../specs/game-platform.md), [connectivity](../specs/connectivity.md) and [game library and purchases](../specs/game-library.md) specifications.

**Required deliverable** — A signed Android host build with a local game library, plus free Android and iPhone guest builds. Keep Kotlin Multiplatform (KMP), Capacitor and the TypeScript development preview. Demonstrate two independently installable games, an update and an optional major edition on unchanged app builds. Use test purchases for the MVP and validate real store purchases before paid release.

**Current baseline** — Bank or roll runs locally in the browser and Android shell. The public HTTP counter tested hotspot reachability. The laptop preview runs the first game with a shared screen renderer and an optional Android browser over USB. The Android APK hosts an authenticated synthetic counter, and Android and iPhone guests can join it. The iPhone simulator has joined an OPPO host on shared Wi-Fi. Physical iPhone tests, mixed-device hotspot tests, downloadable packages, purchases and durable saves are planned work. The [browser HTTPS investigation](trusted-local-https.md) is archived.

**Pause and resume** — The host can stop at any point, put every phone away and continue the same game later. The game survives closing the app, rebooting the host and losing the entire local network. For the MVP, only the original host phone can resume the game. Section 8 covers a future transfer to another player.

**Product test** — Can one developer publish a rule change between matches, then watch a group play again without reinstalling the app or explaining the interface?

**Technical test** — Can ten people, including the host, play on ten mixed iOS and Android phones without an existing Wi-Fi network or any internet connection? Treat this as an open question until tested on hardware.

## 1. Set the scope

| Mode | First release target | What players need |
|---|---|---|
| Solo | One seat, a game-specific challenge | Android host with the game installed, all radios off |
| Pass and play | 2–10 seats taking turns on one device | Android host with the game installed and a handover screen for private choices |
| Hotspot pilot | 2–10 seats, one per phone, including the host | Android host with the game installed. Android and iPhone guests join over Wi-Fi with the generic app. |
| Developer preview | 1–10 seats on one computer | Laptop browser with all seats, repeatable seeds and optional Android guest over USB debugging |

The host uses internet to acquire, restore or update a game. Once **Ready offline**, the game must work indefinitely without a router, mobile data, online services or periodic licence checks. Guests need no game download. Test with internet present, lost and restored. Use the host’s personal hotspot by default and an app-created Android local-only hotspot as an alternative. Keep Bluetooth and iPhone hosting outside the MVP. A player without the guest app can join a shared-device game. Combining shared and individual phones in one match can wait.

Support turn-based games and simultaneous reveals of hidden choices. Defer reflex games, live drawing, chat, a game editor, cloud sync, online matchmaking and all host transfers. Plan for a voluntary handoff first. Automatic recovery on a different phone after the host disappears is a separate problem. A game declares its supported player counts and modes. Solo variants are authored challenges, so no general AI opponent is required.

### What players experience when play stops

1. **Pause game.** The host taps once, even mid-turn or after a guest has disconnected. Freeze all moves, reveals and game clocks. Save immediately without waiting for guests. Show **Paused · Saved on this phone** only after the save succeeds. Notify connected guests, hide hands, stop the server and release any app-created hotspot. Leave a personal hotspot running. Everyone can close the app.
2. **Resume game.** On the same host phone, open the app and select a saved game by title, round, seat count and time saved. Keep the game frozen. Solo and pass-and-play resume locally with no network. For a group, connect to a shared local network and display a fresh invitation. A change of location, network address or guest device must not invalidate a game.
3. **Return to the table.** Returning players choose their old seat icons. The host confirms each assignment in person before any private view is sent. Show which seats are still missing. Once all required seats are accounted for, only the host can tap **Continue**. Restore the exact turn and any remaining time. Reconnecting by itself never starts a clock.
4. **Finish or discard.** Keep **New game** and **Rematch** separate from **Resume**. A new game leaves other saves intact. Require confirmation to discard an unfinished game. Remove its save when discarded or finished.

If the host loses the hotspot or the app is interrupted, recover in the paused state. A brief dropout of one guest during live play leaves their seat reserved. Let them reconnect without rebuilding the whole table. If their move is required, wait for them. Never infer a move, reveal a choice or skip a seat because someone is offline.

## 2. Deliver in small increments

Keep the existing local game playable while introducing the new boundaries. The original estimates covered browser guests and bundled games. Re-estimate after proving the installed guest and package runtime on hardware.

| Order | Build | Exit test |
|---|---|---|
| 1 · Android baseline | Keep the signed Bank or roll build and developer preview as the reference. | Verify solo, three-seat pass-and-play, reboot and an in-place app update on Android. |
| 2 · Generic guest and local connection | Replace the browser pilot with an installed guest. Send a synthetic counter screen over an invitation-authenticated channel. Start with Android, then add the iPhone guest. | Both apps render the same schema offline. Verify host identity, seat isolation, reconnect and cleanup on two Android host models. Run the capacity test in section 5. |
| 3 · Independent game delivery | Split Bank or roll into a host package and generic screens. The first Android playtest imports signed packages and records test ownership. The test catalogue is next. | Install the game and an included update without rebuilding either app. Disconnect, reboot and play. Reject invalid packages and preserve the previous working version. |
| 4 · Second game and connected play | Add Unique bid through the catalogue. Use the same session for both games, including lobby, approval, actions, resync and rematch. | An unchanged guest plays both games. Inspect every seat’s messages. Verify simultaneous bids, duplicate rejection and reconnect on mixed phones. |
| 5 · Pause, resume and editions | Add durable host saves, exact package retention, one-tap pause and a rejoin lobby. Simulate a new paid major edition. | Pass section 7. Resume old matches after updates. Decline the new edition, play the old one, then acquire the new one and play both offline. |
| 6 · Independent playtests | Observe new groups. Measure first installation separately from repeat joins. | Document supported devices, capacity, setup time, privacy concerns and effort to add a third game. |
| Before paid release | Replace test purchases with store purchases and restoration. Review package execution, privacy and distribution rules. | Verify one-time charges, interrupted downloads, restoration and offline cold starts with store test accounts. |

The host and guest must remain on the same app builds throughout the game delivery tests. App installation and platform upgrade tests are separate.

The Android playtest installed and ran Bank or Roll 1.0.0 and 1.1.0 on the same OPPO build. It rejected a damaged module and kept 1.1.0 available. An Android emulator reopened and played 1.1.0 after reboot with no default network.

### Project setup and Android acceptance checklist

- [ ] Check in the Gradle wrapper, Kotlin DSL build files and a short guide for building from a clean checkout. Confirm the Android app consumes the KMP library and builds independently of Xcode.
- [ ] Run the shared hosting tests on Android’s JVM test runner. On a Mac with Xcode, compile the shared iOS simulator target and run those tests there too. Track this separately from Android acceptance. Build and test the iPhone guest on a physical device. iPhone hosting is deferred.
- [ ] Produce a versioned, signed APK for every playtest. Use one repeatable build to compile the web assets, sync them into Capacitor, assemble the APK and verify its signature. Keep signing keys outside the repository.
- [ ] Install the APK on a clean physical phone. Use the bundled game for milestone 1. From milestone 3 onward, download the test game and confirm **Ready offline**. Disconnect the development machine, disable all radios and cold-launch from the app icon. Finish a solo game and a shared-device round. Repeat after reboot.
- [ ] Install a second APK with the same application ID and signing key and a higher version code. Verify that the update works without uninstalling the previous build. With saves enabled, resume a compatible game after updating.
- [ ] For offline multiplayer testing, turn Wi-Fi on and leave mobile data off; also test with mobile data and internet available. Explain local network, camera and nearby Wi-Fi prompts when the relevant feature is used. On denial, keep solo and pass-and-play available.
- [ ] Have installed Android and iPhone guests join a game they have never seen. End the session and verify that only an app-created hotspot closes. Repeat on a second Android host model.
- [ ] Pause during a turn, close all guest apps, force-stop the app and reboot the host. Reopen it offline and recover the turn. Repeat after an abrupt interruption with no manual pause.

Browser previews speed up rule changes. Only a successful installation and playtest on Android counts toward milestone 1.

## 3. Set up Kotlin Multiplatform and keep games easy to change

Keep native platform operations in Kotlin and thin platform adapters. Keep rules and presentation in independent TypeScript game modules. Use the [screen contract](../specs/game-platform.md) for all play modes.

| Project area | Responsibility |
|---|---|
| KMP shared library | Session transport, invitation handling, local connections and platform interfaces for storage and package installation. Test failures, cancellation and cleanup with fakes. |
| Android host | Hotspot selection, local listener, restricted package runtime, game library and local purchase records. Keep the existing Capacitor bridge private to the trusted app shell. |
| Android and iPhone guest apps | Join, authenticate, render validated data, send input and hide private information. Ship the controls with the app. |
| TypeScript platform | Provide shared screen types, renderer, session logic, match persistence and developer previews. Keep rules independent of transport and storage. |
| Game package | Define options, supported seats, deterministic rules, outcomes, seat views, screens and assets. Build separately from the app registry. |

### Develop independently of the apps

Build and test each game with [the laptop preview](../README.md#develop-games-without-installing-here-play) before native integration. Run the rules on the laptop, render all seats side by side and verify one seat on a real Android browser through USB debugging. Reproduce an issue with the same seed and actions. A new game using existing controls must need no native build, app registry edit, store transaction, hotspot or deployment. Repeat the mixed-device security and capacity tests separately with installed apps.

### Game module contract

Keep the existing setup, apply and view functions. Add a pure render function that maps a seat view to a versioned screen. Run all four on the host. Local play uses the same screens in memory. Guests receive only validated data and permitted assets. Never deliver the game module, HTML or scripts to guests.

For Bank or roll, separate the current DOM UI from its rules. Replace the state spread in the existing view with an explicit selection of fields. Include a waiting screen for inactive seats. Test that the seed stays local. For Unique bid, ensure no hidden choice reaches another seat before reveal. Use fixed seeds in developer previews and fresh randomness for real games. The host device is trusted in this prototype.

Use a session ID, unique move ID, round ID and increasing view revision. Bind moves to the seat assigned to the connection. Ignore duplicate moves and old views. For simultaneous decisions, accept different seats’ moves for the same open round even if another seat has already acted. Reconnect by sending the current seat view, without replaying the history. A saved game has a stable ID across sessions. After a full pause or host restart, issue a fresh session ID and reject all moves and invitations from earlier sessions.

### Save the game independently of the connection

**Separate the host role from a player’s seat from day one.** Give each match and seat a stable ID. The current host runs the session and may also play a seat. Keep hosting authority separate from turn order, seat ownership, the hotspot address and the licence holder. No rule may assume that the first seat hosts the game.

The TypeScript session layer owns the save format. Each game supplies serializable state. Store the latest snapshot for each unfinished game behind a small storage interface. Use app-private storage through the Kotlin bridge on Android and local storage on the development computer through a Node.js adapter.

- **Save before confirming.** Serialize moves and pause requests in host order. Save the initial position and atomically replace the last snapshot before acknowledging each accepted move or revealing its result. A move ordered after pause is rejected. If a write fails, freeze play, keep the previous valid save and offer **Retry save**. Never claim the game was saved if the write failed.
- **Preserve the entire position.** Include the game ID, major edition, exact package version and digest, match ID, save format version, options, stable seat IDs and order, scores, round, active turn, hands, deck order, random state, committed hidden choices, revision and move IDs needed to prevent duplicates. Freeze any timers as time remaining. A crash restores the last saved position with no elapsed offline time deducted. Guests resubmit only choices the host never accepted.
- **Restore safely.** Keep the versioned game position independent of device storage, encryption keys, purchase receipts and network credentials. Retain each referenced package locally and resume with the exact original rules. Validate the save before use. Keep incompatible saves intact and explain the problem. Rebuild each seat’s view from the saved position. If the hotspot fails to start or someone cannot return, leave the save paused and allow a later retry.
- **Test from a laptop.** Use a local Node.js server and separate browser contexts to simulate 1–10 players. Kill the server, restart on a new port and rejoin from fresh browser contexts. Compare the restored state and next outcome with an uninterrupted run using the same seed. Exercise a failed write and a duplicate submission. As an MVP architecture check, load a synthetic snapshot into a fresh local test process with a different network address. Verify that no seat, hand or turn depends on the host device. These tests require no APK or user-facing transfer feature.

**Iteration rule** — Change settings on rematch without rebuilding. For new rules, edit the TypeScript module, replay a fixed seed in the preview and publish a new test package. The host installs it between matches. Confirm compatible guests need no update. If a new control is essential, check capabilities before play and offer a compatible screen or pass-and-play.

## 4. Prove reuse with two tiny games

**Game A · Bank or roll, 1–10 players.** Roll a die. A one loses the current turn’s unbanked points. Otherwise add the roll to the turn total and choose whether to bank and end the turn or roll again. Play five rounds with equal turns. Highest banked score wins, with shared ties. Solo aims for 45 points in five turns. Vary the target, turn count and losing faces. Observe whether people discuss the risk or spend the game waiting.

**Game B · Unique bid, 2–10 players.** Everyone starts with cards 1–5. Each round, privately commit one unused card. Reveal together. The highest value played by exactly one person wins a point. If every bid is duplicated, nobody scores. Discard all played cards. After five rounds, highest score wins, with shared ties. Try awarding the card value instead of one point. In shared-device mode, hide the choice before handing over. Observe whether secrecy, reveal timing and waiting work at ten seats.

Extract shared game helpers only after both games need them. A third prototype should take at most one developer day if it uses existing controls. Record what caused any overrun.

## 5. Test one connection method at a time

### First test · installed guests on the host’s hotspot

1. Activate the personal hotspot in Android settings. Select **Host** and confirm the local address. Repeat separately with **Create an offline hotspot** and its Wi-Fi QR.
2. Join the hotspot on each guest phone, even with 5G. Open the guest app, scan the game invitation and follow the [connection flow](../specs/connectivity.md). Verify the host key and approve each seat in person. No browser, public DNS or multicast lookup is needed.
3. Send a counter screen and a distinct synthetic value per seat. Verify that the guest can only submit allowed actions for its seat. Test a wrong key, expired invitation and unapproved phone before introducing private choices.
4. End the session, verify cleanup and start a second game offline. Leave personal hotspots running and release app-created hotspots.

Mix Android and iPhone guests. Test 2, 4, 6, 8 and 10 phones including the host. At each supported size, test 20 minutes and 100 moves, screen lock, disconnection and rejoin. Repeat on a second Android host. Test with no upstream internet, then mobile data available, lost and restored. Verify zero external app requests, wrong-seat messages, duplicate moves or lost accepted moves. Record the highest stable count and cases where the phone prefers 5G. Keep ten phones as an open target until measured.

### After the MVP · Optional Bluetooth LE experiment

Start with one host advertising a BLE service as a peripheral and guests acting as centrals. Guests write moves and receive individually addressed updates. Check advertising support before offering hosting. The Capacitor community BLE plugin handles only the central role. Budget for a peripheral plugin or a thin Swift and Kotlin bridge. Do not assume that nine simultaneous links are available. If the number of links in this configuration falls short, test the reverse roles with the same messages. Keep the game host authoritative in either direction.

1. Use a physical iPhone and Android phone, alternating hosts. Test same-OS pairs too. Keep Wi-Fi and cellular data off. Test permission denial and recovery.
2. Add guests progressively. Send a counter plus a different synthetic value per seat. Test both small messages and a view that requires several BLE packets. Confirm that private values reach only the intended guest.
3. At ten phones, run 20 minutes and 100 moves, including simultaneous submissions. Lock and unlock one guest, deliberately interrupt a transfer and reconnect. Repeat with each host OS and include an older phone.
4. Record only host model/OS, device mix, highest stable count, setup time, reconnect time, discrepancies and failed steps. Keep test notes local and omit names or device identifiers.

**Decision** — Proceed when both host platforms complete the test with no lost accepted moves, duplicates or wrong-seat views. On failure, retain the measured device limit for the pilot and offer ten-seat pass and play. Keep ten individual phones as an unmet requirement. If essential, separately test rotating connections for turn-based games and measure the extra wait. Defer a mesh or relay until there is evidence it is needed.

## 6. Protect privacy and test the purchase model

- Use temporary seat icons. No here-play accounts, names, public profiles, ads, analytics or third-party network assets. Show guests what stays on the host and what disappears when they leave.
- Keep encrypted saves on the host only and exclude them from cloud backup. Omit passwords, invitations and connection tokens. Keep guest views in memory, hide them on pause, disconnect, handover or backgrounding, and clear them on exit.
- Implement the [host library and purchase rules](../specs/game-library.md). Each game and major edition is a separate one-time purchase. Include minor updates and fixes. No subscriptions. Guests always join free. No purchase or upgrade may be required to continue using an owned, installed edition.
- Check ownership locally by game ID and major edition before starting a match, including solo. Keep this separate from future transfer rights. Use test ownership records for the MVP. Verify store transactions and restoration separately before paid release.
- Restrict internet use to explicit host acquisition, restoration and update flows after app installation. Verify that a store outage, missing catalogue or time spent offline never blocks installed games.

## 7. Run the first playtests

Use an adult group first. Give the host one instruction, “Start a game and play a round together.” Observe silently. Repeat with a second group, then a larger gathering. Change one setting between rounds. Use anonymous, handwritten or local aggregate notes.

| Proposed target | What to observe |
|---|---|
| Offline readiness | Cold launch after a reboot with no internet. Solo and shared play work with Bluetooth off. |
| Easy start | Four prepared phones reach the first move within 60 seconds and ten within two minutes. Record permission prompts separately. |
| Reliable recovery | A guest resumes within 15 seconds of returning to the app under normal conditions. No other seat’s hidden information appears. |
| Social fit | Record where people stop talking, wait for the phone or need an explanation. Ask whether they want another round and why. |
| Fast iteration | Start a changed variant within two minutes, keeping seats and connections. Track the actual time to build a third game. |

### Acceptance tests for interruptions

| Scenario | Pass condition |
|---|---|
| Update during a break | Pause with hidden bids, install a minor update and a new major edition, then reboot offline. Resume with the original package and verify the same reveal. Start new matches on both owned editions. |
| Failed download | Interrupt a free update. Reboot offline and play the previously installed build. Retry online without paying again. |
| Family trip | A parent pauses **Bank or roll** with unbanked points. Close the app, reboot and resume hours later. The same player can still bank those points or roll again. Repeat twice in the same game. |
| Friends lose connectivity | During **Unique bid**, lose a guest after two players commit. Pause without that guest. Close all guest apps and resume on a fresh hotspot with guests returning in a different order. Restore the two bids exactly once, keep them secret and wait for the remaining bids. |
| Sudden shutdown | Cut the network and kill the host immediately after a confirmed move. Restore the position, reject the old invitation and prevent a duplicate move. Confirm that a claim to someone else’s seat reveals nothing before host approval. |
| Waiting to resume | Leave one guest absent, retry later and check that the same position is available. With a test clock, verify that neither the break nor the rejoin lobby consumes playing time. |
| Usability | Without coaching, the host pauses in one tap, can tell when it is safe to close the app and finds the saved game on the home screen. Verify that starting another game does not overwrite it. |

After each session, choose one rule change and one usability fix. Re-test before adding infrastructure. Treat a request for another round as evidence about the game, and a successful unassisted start as evidence about the platform.

## 8. After the MVP · Let the host leave without ending the game

**User story** — A friend needs to catch a train. While both phones are still present, the host hands the paused game to another player who can host. The group continues without the departing phone, its hotspot or internet access. This feature is outside the MVP.

### Proposed handoff

1. **Pause and nominate.** The host selects **Transfer hosting**. The recipient accepts in a compatible installed app. Check that it can host the network, load the game and save version, and is entitled to continue this match. A guest needs hosting capability and the exact game package to take over.
2. **Resolve the departing seat.** The recipient keeps their own seat. If the former host leaves play, the game’s rules decide whether another person may take that seat or the player can withdraw. Account for pending turns, hidden bids and minimum player count. If no valid option exists, preserve the paused game and explain why. Changing hosts alone never gives the recipient a second hand.
3. **Transfer the paused position.** While the old network is available, send the latest confirmed snapshot directly between the two approved host apps over an authenticated, encrypted channel. The recipient validates the match and revision, saves it under its own device protection and confirms receipt. Keep the imported copy inactive until authority passes. Guest apps receive only their own views.
4. **Switch hosts once.** The old host records the handoff durably and disables local resume before authorizing the new host to take over. The new host records acceptance. Show **Safe to leave** only after confirmation. Retire the former host’s copy after the handoff succeeds. If interrupted before commitment, the original stays in control. If the outcome is uncertain, keep play paused and retry the same handoff without creating two playable copies.
5. **Rejoin and continue.** The new host starts a fresh session and hotspot. Remaining players scan new join codes and reclaim their seats. Reject old invitations and stale moves. The new host taps **Continue** when the required seats are ready.

**Licensing decision for later** — Decide whether the successor must own the game or may finish this match under a one-game permission. A handoff never transfers the purchase or grants the right to start another paid game.

**Future acceptance test** — Pause a four-player game after a hidden bid. Transfer to another player, resolve the departing seat under the game rules and power off the original phone. Finish the game on the new host without exposing bids or duplicating a turn. Repeat with a failed transfer and a lost confirmation. Verify that at most one phone can resume and the match remains recoverable when the two phones reconnect.

## Technical references

- [Kotlin Multiplatform project structure](https://kotlinlang.org/docs/multiplatform/multiplatform-discover-project.html) and [Android Gradle library plugin for KMP](https://developer.android.com/kotlin/multiplatform/plugin)
- [Android APK builds](https://developer.android.com/build/building-cmdline), [app signing and updates](https://developer.android.com/studio/publish/app-signing) and [local-only hotspot permissions](https://developer.android.com/develop/connectivity/wifi/localonlyhotspot)
- [Android local-only hotspot API](https://developer.android.com/reference/android/net/wifi/WifiManager) and [hotspot client limits](https://source.android.com/docs/core/connect/wifi-softap)
- [Apple Personal Hotspot requirements](https://support.apple.com/en-ca/111785) and [Apple Developer Technical Support on app control](https://developer.apple.com/forums/thread/702058)
- [Apple engineering guidance on variable BLE connection capacity](https://developer.apple.com/forums/thread/786117)
- [Apple Core Bluetooth peripheral roles and notifications](https://developer.apple.com/library/archive/documentation/NetworkingInternetWeb/Conceptual/CoreBluetooth_concepts/PerformingCommonPeripheralRoleTasks/PerformingCommonPeripheralRoleTasks.html)
- [Android Bluetooth advertising capability](https://developer.android.com/reference/android/bluetooth/BluetoothAdapter) and [application-layer security guidance](https://developer.android.com/develop/connectivity/bluetooth/ble/ble-overview)
- [Capacitor](https://capacitorjs.com/docs) and [community BLE plugin role limitations](https://github.com/capacitor-community/bluetooth-le#readme)
