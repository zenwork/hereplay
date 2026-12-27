# Offline tabletop games · MVP development plan

**Project setup** — Start with a Kotlin Multiplatform (KMP) project. Configure Android and iOS targets in the shared Kotlin library from the first commit. Ship the Android host first. Keep the game engine and browser interface in TypeScript so changes to game rules can be tested without a native rebuild.

**Required deliverable** — A signed Android APK that installs on the host’s phone and launches from its app icon. Bundle the games, rules and both host and guest interfaces in the APK. The host can play solo, pass the phone around or start a local multiplayer session. Android and iPhone guests join through a browser without installing an app.

**Pause and resume** — The host can stop at any point, put every phone away and continue the same game later. The game survives closing the app, rebooting the host and losing the entire local network. For the MVP, only the original host phone can resume the game. Section 8 covers a future transfer to another player.

**Product test** — Can one developer change a rule between rounds, then watch a group play again without reinstalling the app or explaining the interface?

**Technical test** — Can ten people, including the host, play on ten mixed iOS and Android phones without an existing Wi-Fi network or any internet connection? Treat this as an open question until tested on hardware.

## 1. Set the scope

| Mode | First release target | What players need |
|---|---|---|
| Solo | One seat, a game-specific challenge | One Android phone with the APK installed, all radios off |
| Pass and play | 2–10 seats taking turns on one device | One Android phone with the APK installed, a handover screen for private choices |
| Hotspot pilot | 2–10 seats, one per phone, including the host | Android host with the app. Android and iPhone guests use Wi-Fi and a browser for the initial test. |
| Developer preview | 1–10 seats on one computer | One browser, selectable seat views and repeatable scenarios |

Assume no existing router, mobile data or internet after installation. The first experiment uses the host’s own Wi-Fi network. Keep Bluetooth and iPhone hosting outside the first MVP. Section 5 outlines a later experiment if needed. Bundle the pilot games, images, fonts and rules. Offer an offline readiness check before leaving coverage. A guest without the app can always join a shared-device game. Combining shared and individual phones in the same session can wait.

Support turns and hidden choices revealed together. Defer reflex games, live drawing, chat, a game editor, cloud sync, online matchmaking and all host transfers. Plan for a voluntary handoff first. Automatic recovery on a different phone after the host disappears is a separate problem. A game declares its supported player counts and modes. Solo variants are authored challenges, so no general AI opponent is required.

### What players experience when play stops

1. **Pause game.** The host taps once, even mid-turn or after a guest has disconnected. Freeze all moves, reveals and game clocks. Save immediately without waiting for guests. Show **Paused · Saved on this phone** only after the save succeeds. Notify connected guests, hide hands, stop the server and release the hotspot. Everyone can close the app or browser.
2. **Resume game.** On the same host phone, open the app and select a saved game by title, round, seat count and time saved. Keep the game frozen. Solo and pass-and-play resume locally with no network. For a group, start a fresh hotspot and display new join codes. A change of location, network address or guest browser must not invalidate a game.
3. **Return to the table.** Returning players choose their old seat icons. The host confirms each assignment in person before any private view is sent. Show which seats are still missing. Once all required seats are accounted for, only the host can tap **Continue**. Restore the exact turn and any remaining time. Reconnecting by itself never starts a clock.
4. **Finish or discard.** Keep **New game** and **Rematch** separate from **Resume**. A new game leaves other saves intact. Require confirmation to discard an unfinished game. Remove its save when discarded or finished.

If the host loses the hotspot or the app is interrupted, recover in the paused state. A brief dropout of one guest during live play leaves their seat reserved. Let them reconnect without rebuilding the whole table. If their move is required, wait for them. Never infer a move, reveal a choice or skip a seat because someone is offline.

## 2. Deliver in small increments

Effort estimates assume one experienced developer, a working Android build setup and access to test phones. The connectivity investigation has a time limit. It may end with a feasibility decision and more work to estimate.

| Order | Effort | Build | Exit test |
|---|---:|---|---|
| 1 · Installable Android app | 3–5 days | Create the KMP project described in section 3. Connect the Android app to the shared library and bundle the Vite build through Capacitor. Produce a signed test APK with the first game, seat switching and reset. | Install on a physical Android phone. Launch offline, play solo and with three people on one phone, then install an update in place. |
| 2 · Hotspot experiment | 3–5 days | Implement the hotspot in `androidMain`. Use the shared Kotlin hosting logic to start the network and serve a lobby with a shared counter over WebSockets. Use synthetic messages. Increase to 4, 6, 8 and 10 phones as soon as possible. | Measure setup and stability on two Android host models. Verify that Safari and Chrome can join the installed host without a guest app. |
| 3 · Second game | 2–4 days | Add the hidden-choice game, a repeatable deal, automated rule tests and a side-by-side preview of ten seats. | Add the game without editing connection code. Verify each preview sees only its own choices. Test with a second group. |
| 4 · Connected play | 5–10 days if the experiment passes | Resolve browser security first. Add private invitations, a lobby, seat assignment, authenticated messaging, resync and rematch. Connect both games to the same session code. | Each game completes on mixed phones. A guest leaves and rejoins the same seat without leaking a choice or repeating a move. |
| 5 · Pause and resume | 3–5 days | Add automatic local saves, a saved-game list, one-tap pause and a rejoin lobby. Implement both desktop and Android storage. | Pass the family trip and interrupted gathering tests in section 7, including a forced host shutdown. |
| 6 · Independent playtests | 3–5 days | Run the acceptance tests below, fix the biggest observed problem and repeat with a new group. | Document supported device combinations, observed limits and the time needed to implement the next variant. |

**Working estimate** — 19–34 developer days including 3–5 days for pause and recovery if the first hotspot design and guest security approach work. This excludes waiting for devices, distribution approvals, production security review, purchases and any radio redesign. A separate BLE experiment adds an estimated 3–5 days before any integration work. Begin arranging access to ten phones on day one. If the hardware test stalls, keep testing game ideas locally.

### Project setup and Android acceptance checklist

- [ ] Check in the Gradle wrapper, Kotlin DSL build files and a short guide for building from a clean checkout. Confirm the Android app consumes the KMP library and builds independently of Xcode.
- [ ] Run the shared hosting tests on Android’s JVM test runner. On a Mac with Xcode, compile the shared iOS simulator target and run those tests there too. Track this separately from Android acceptance. An iOS app is outside the MVP.

- [ ] Produce a versioned, signed APK for every playtest. Use one repeatable build to compile the web assets, sync them into Capacitor, assemble the APK and verify its signature. Keep signing keys outside the repository.
- [ ] Install the APK on a clean physical phone. Disconnect the development machine, disable all radios and launch from the app icon for the first time. Finish a solo game and a shared-device round. Repeat after reboot.
- [ ] Install a second APK with the same application ID and signing key and a higher version code. Verify that the update works without uninstalling the previous build. With saves enabled, resume a compatible game after updating.
- [ ] For multiplayer, turn Wi-Fi on and leave mobile data off. Request nearby Wi-Fi access only when the user selects **Host**. On denial, keep solo and pass-and-play available.
- [ ] Have Android and iPhone guests open the game from the host in their browsers. Finish a round, end the session and verify the hotspot closes. Repeat on a second Android host model.
- [ ] Pause during a turn, close all browsers, force-stop the app and reboot the host. Reopen it offline and recover the turn. Repeat after an abrupt interruption with no manual pause.

Browser previews speed up rule changes. Only a successful installation and playtest on Android counts toward milestone 1.

## 3. Set up Kotlin Multiplatform and keep games easy to change

Use one repository with a KMP library, a separate Android application module and a TypeScript web project. The Android app calls the library through a thin Capacitor plugin. The plugin forwards requests and events. Keep native hosting logic in Kotlin and each game’s rules in one TypeScript module.

| Project area | Responsibility |
|---|---|
| `:shared` · `commonMain` | Coordinate network and server startup, readiness, failures and shutdown. Define interfaces for the network and local server. |
| `:shared` · `commonTest` | Use fake network and server implementations to test permission denial, startup failure, retry and cleanup. |
| `:shared` · `androidMain` | Implement Android local-only hotspot management and the local HTTP and WebSocket server adapters. Release the hotspot if server startup fails. |
| `:shared` · `iosMain` | Configure device and simulator targets now. Later, support a manually enabled network and test server reachability on a physical iPhone. |
| `:app` · Android | Package the APK, request permissions, manage the activity lifecycle and expose the KMP hosting operations through Capacitor. |
| `web/` · TypeScript and Vite | Build host and guest entry points from shared UI components. Keep game state, rules and session decisions in the host build. Serve only the guest assets over the network. |

**First integration test** — Tap **Host** in the Android app. The shared Kotlin code coordinates the Android network and server adapters. Once both are ready, the app shows the join details. An iPhone and an Android guest open the lobby in their browsers and update the same counter. End the session, verify cleanup and start a second session.

### Game module contract

| Owner | Responsibilities |
|---|---|
| Game module | Supported seats and variants, setup, legal moves, scoring, win conditions and each seat’s view |
| Shared session | Seat ownership, invitations, move routing, revisions, saves, pause, rejoin, resume and rematch |
| Shared UI | Handover screen, choices, cards, scores, waiting status and results. Add a custom game component only when needed. |
| Transport | In-memory delivery first, then a local WebSocket. Add BLE only if needed. Keep connection details below the game. |

Start with three pure functions per game and a small view component. For the first game, start with a seat number and two buttons.

```ts
type Game<State, Move, View, Options> = {
  setup(seats: string[], options: Options, seed: number): State
  apply(state: State, seat: string, move: Move): State
  view(state: State, seat: string): View
}
```

The host keeps the complete state, validates each move and returns a fresh, small view to each seat. Invalid moves leave the state unchanged. A view includes the available actions and any result. Deliver the same views in local play. Use fixed seeds in developer previews and fresh randomness for real games. Keep the deal seed on the host. A guest must never receive the full deck or other hands, even as hidden UI fields. The host device is trusted in this prototype.

Use a session ID, unique move ID, round ID and increasing view revision. Bind moves to the seat assigned to the connection. Ignore duplicate moves and old views. For simultaneous decisions, accept different seats’ moves for the same open round even if another seat has already acted. Reconnect by sending the current seat view, without replaying the history. A saved game has a stable ID across sessions. After a full pause or host restart, issue a fresh session ID and reject all moves and invitations from earlier sessions.

### Save the game independently of the connection

**Separate the host role from a player’s seat from day one.** Give each match and seat a stable ID. The current host runs the session and may also play a seat. Keep hosting authority separate from turn order, seat ownership, the hotspot address and the licence holder. No rule may assume that the first seat hosts the game.

The TypeScript session layer owns the save format. Each game supplies serializable state. Store the latest snapshot for each unfinished game behind a small storage interface. Use app-private storage through the Kotlin bridge on Android and local storage on the development computer through a Node.js adapter.

- **Save before confirming.** Serialize moves and pause requests in host order. Save the initial position and atomically replace the last snapshot before acknowledging each accepted move or revealing its result. A move ordered after pause is rejected. If a write fails, freeze play, keep the previous valid save and offer **Retry save**. Never claim the game was saved if the write failed.
- **Preserve the entire position.** Include the game type, match ID, rules and save versions, options, stable seat IDs and order, scores, round, active turn, hands, deck order, random state, committed hidden choices, revision and move IDs needed to prevent duplicates. Freeze any timers as time remaining. A crash restores the last saved position with no elapsed offline time deducted. Guests resubmit only choices the host never accepted.
- **Restore safely.** Keep the versioned game position independent of device storage, encryption keys, purchase receipts and network credentials. Validate the save before use. Keep incompatible saves intact and explain the problem. Rebuild each seat’s view from the saved position. If the hotspot fails to start or someone cannot return, leave the save paused and allow a later retry.
- **Test from a laptop.** Use a local Node.js server and separate browser contexts to simulate 1–10 players. Kill the server, restart on a new port and rejoin from fresh browser contexts. Compare the restored state and next outcome with an uninterrupted run using the same seed. Exercise a failed write and a duplicate submission. As an MVP architecture check, load a synthetic snapshot into a fresh local test process with a different network address. Verify that no seat, hand or turn depends on the host device. These tests require no APK or user-facing transfer feature.

**Iteration rule** — Put round limits, point targets and scoring values in host settings. Change them on rematch without rebuilding. For a new rule, edit the TypeScript module and replay a fixed seed in the browser. If the existing view and action formats suffice, only the host needs the new rules. Check compatible view versions on join. New client controls require an updated guest build. Serve only the guest UI to browsers. Keep the rule engine in the host build.

## 4. Prove reuse with two tiny games

**Game A · Bank or roll, 1–10 players.** Roll a die. A one loses the current turn’s unbanked points. Otherwise add the roll to the turn total and choose whether to bank and end the turn or roll again. Play five rounds with equal turns. Highest banked score wins, with shared ties. Solo aims for 45 points in five turns. Vary the target, turn count and losing faces. Observe whether people discuss the risk or spend the game waiting.

**Game B · Unique bid, 2–10 players.** Everyone starts with cards 1–5. Each round, privately commit one unused card. Reveal together. The highest value played by exactly one person wins a point. If every bid is duplicated, nobody scores. Discard all played cards. After five rounds, highest score wins, with shared ties. Try awarding the card value instead of one point. In shared-device mode, hide the choice before handing over. Observe whether secrecy, reveal timing and waiting work at ten seats.

Extract shared game helpers only after both games need them. A third prototype should take at most one developer day if it uses existing controls. Record what caused any overrun.

## 5. Test one connection method at a time

### First choice when there is no router · Android local-only hotspot

The owner taps **Host**. The Android shell requests a local-only hotspot, starts a small web server restricted to the local network and displays two QR codes in order.

1. **Join network.** Scan the Wi-Fi credentials and accept the system prompt. Test whether phones stay connected when warned that the network has no internet.
2. **Join game.** Scan the local game URL with the phone camera. Serve the guest UI from the host and open a WebSocket back to that same host. Approve each seat at the table. Discover the actual host address at runtime. Do not assume a fixed gateway IP.

Only the host installs the app for this experiment. A browser guest can fetch new UI from the host each session. **This could make every playtest a one-device deployment.** A local browser page need not install a PWA or use a service worker. On pause or exit, close the server, release the hotspot and clear connection credentials. Keep unfinished games available to resume.

Use a synthetic counter and public scores for the initial test. Plain HTTP on a private IP does not provide a secure browser context. Before testing hidden hands with external groups, verify a trusted HTTPS and secure WebSocket setup, and a host identity verified through the invitation. If this fails, keep private play on the shared Android device until browser security is resolved. Do not ask players to bypass certificate warnings.

Run with mobile data off, Wi-Fi on and no upstream network. Mix Safari and Chrome guests. Test 2, 4, 6, 8 and 10 phones including the host, then 20 minutes and 100 moves, a screen lock and a rejoin. Repeat on another Android host. Require zero wrong-seat messages, duplicate moves or lost accepted moves. Verify that guests can reconnect to a second game without internet. Record the highest stable guest count. Nine guests is a target, not a universal phone capability.

**Decision** — Use this route alone for the pilot if it passes and an Android host is available. Apple’s Personal Hotspot is tied to cellular service and user settings. Do not promise an iPhone can create an equivalent local-only network. If any player must be able to host offline, or Wi-Fi radios must stay off, test BLE next. If ten individual phones are essential, a shared phone remains a way to test rules while connectivity is unresolved.

### After the MVP · Optional Bluetooth LE experiment

Start with one host advertising a BLE service as a peripheral and guests acting as centrals. Guests write moves and receive individually addressed updates. Check advertising support before offering hosting. The Capacitor community BLE plugin handles only the central role. Budget for a peripheral plugin or a thin Swift and Kotlin bridge. Do not assume that nine simultaneous links are available. If the number of links in this configuration falls short, test the reverse roles with the same messages. Keep the game host authoritative in either direction.

1. Use a physical iPhone and Android phone, alternating hosts. Test same-OS pairs too. Keep Wi-Fi and cellular data off. Test permission denial and recovery.
2. Add guests progressively. Send a counter plus a different synthetic value per seat. Test both small messages and a view that requires several BLE packets. Confirm that private values reach only the intended guest.
3. At ten phones, run 20 minutes and 100 moves, including simultaneous submissions. Lock and unlock one guest, deliberately interrupt a transfer and reconnect. Repeat with each host OS and include an older phone.
4. Record only host model/OS, device mix, highest stable count, setup time, reconnect time, discrepancies and failed steps. Keep test notes local and omit names or device identifiers.

**Decision** — Proceed when both host platforms complete the test with no lost accepted moves, duplicates or wrong-seat views. On failure, retain the measured device limit for the pilot and offer ten-seat pass and play. Keep ten individual phones as an unmet requirement. If essential, separately test rotating connections for turn-based games and measure the extra wait. Defer a mesh or relay until there is evidence it is needed.

## 6. Protect privacy and preserve the business model

- Use temporary seat icons. No accounts, names, age fields, public profiles, ads, analytics, third-party network assets or automatic internet fallback.
- Before external connected playtests, use established authenticated, encrypted connections. Bind an in-app QR invitation to the host session, approve each guest in person and close discovery once ready. A visible room label alone cannot authorize a join. Test a nearby uninvited phone and an expired invitation.
- In the MVP, keep encrypted saves on the host phone only. Exclude them from cloud backup. Store seat icons in place of personal identifiers. Keep passwords, invitations and connection tokens out of saves. Guests keep private views in memory only and hide them on pause, disconnect, handover or backgrounding. Clear views and session credentials on exit. Verify the app makes no external requests during offline play or when connectivity returns.
- Use `canHost(gameId)` to check the right to start a new game, including solo play. Keep that decision separate from future permission to continue an existing match. Use local test entitlements to demonstrate owned and unowned games. Guests join free. This stub provides no piracy protection.
- Before paid release, implement one-time purchases, verified offline entitlements and restoration on a replacement phone. Test offline cold starts after activation. Review privacy and store requirements before releasing to families. Keep purchase processing separate from play.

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
| Family trip | A parent pauses **Bank or roll** with unbanked points. Close the app, reboot and resume hours later. The same player can still bank those points or roll again. Repeat twice in the same game. |
| Friends lose connectivity | During **Unique bid**, lose a guest after two players commit. Pause without that guest. Close all browsers and resume on a fresh hotspot with guests returning in a different order. Restore the two bids exactly once, keep them secret and wait for the remaining bids. |
| Sudden shutdown | Cut the network and kill the host immediately after a confirmed move. Restore the position, reject the old invitation and prevent a duplicate move. Confirm that a claim to someone else’s seat reveals nothing before host approval. |
| Waiting to resume | Leave one guest absent, retry later and check that the same position is available. With a test clock, verify that neither the break nor the rejoin lobby consumes playing time. |
| Usability | Without coaching, the host pauses in one tap, can tell when it is safe to close the app and finds the saved game on the home screen. Verify that starting another game does not overwrite it. |

After each session, choose one rule change and one usability fix. Re-test before adding infrastructure. Treat a request for another round as evidence about the game, and a successful unassisted start as evidence about the platform.

## 8. After the MVP · Let the host leave without ending the game

**User story** — A friend needs to catch a train. While both phones are still present, the host hands the paused game to another player who can host. The group continues without the departing phone, its hotspot or internet access. This feature is outside the MVP estimate.

### Proposed handoff

1. **Pause and nominate.** The host selects **Transfer hosting**. The recipient accepts in a compatible installed app. Check that it can host the network, load the game and save version, and is entitled to continue this match. A browser guest needs a hosting app to take over.
2. **Resolve the departing seat.** The recipient keeps their own seat. If the former host leaves play, the game’s rules decide whether another person may take that seat or the player can withdraw. Account for pending turns, hidden bids and minimum player count. If no valid option exists, preserve the paused game and explain why. Changing hosts alone never gives the recipient a second hand.
3. **Transfer the paused position.** While the old network is available, send the latest confirmed snapshot directly between the two approved host apps over an authenticated, encrypted channel. The recipient validates the match and revision, saves it under its own device protection and confirms receipt. Keep the imported copy inactive until authority passes. Guest browsers receive only their own views.
4. **Switch hosts once.** The old host records the handoff durably and disables local resume before authorizing the new host to take over. The new host records acceptance. Show **Safe to leave** only after confirmation. Retire the former host’s copy after the handoff succeeds. If interrupted before commitment, the original stays in control. If the outcome is uncertain, keep play paused and retry the same handoff without creating two playable copies.
5. **Rejoin and continue.** The new host starts a fresh session and hotspot. Remaining players scan new join codes and reclaim their seats. Reject old invitations and stale moves. The new host taps **Continue** when the required seats are ready.

**Licensing decision for later** — Decide whether the successor must own the game or may finish this match under a one-game permission. A handoff never transfers the purchase or grants the right to start another paid game.

**Future acceptance test** — Pause a four-player game after a hidden bid. Transfer to another player, resolve the departing seat under the game rules and power off the original phone. Finish the game on the new host without exposing bids or duplicating a turn. Repeat with a failed transfer and a lost confirmation. Verify that at most one phone can resume and the match remains recoverable when the two phones reconnect.

## Technical references

- [Kotlin Multiplatform project structure](https://kotlinlang.org/docs/multiplatform/multiplatform-discover-project.html) and [Android Gradle library plugin for KMP](https://developer.android.com/kotlin/multiplatform/plugin)
- [Android APK builds](https://developer.android.com/build/building-cmdline), [app signing and updates](https://developer.android.com/studio/publish/app-signing) and [local-only hotspot permissions](https://developer.android.com/develop/connectivity/wifi/localonlyhotspot)
- [Android local-only hotspot API](https://developer.android.com/reference/android/net/wifi/WifiManager) and [hotspot client limits](https://source.android.com/docs/core/connect/wifi-softap)
- [Apple Personal Hotspot requirements](https://support.apple.com/en-ca/111785) and [Apple Developer Technical Support on app control](https://developer.apple.com/forums/thread/702058)
- [Browser secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts)
- [Apple engineering guidance on variable BLE connection capacity](https://developer.apple.com/forums/thread/786117)
- [Apple Core Bluetooth peripheral roles and notifications](https://developer.apple.com/library/archive/documentation/NetworkingInternetWeb/Conceptual/CoreBluetooth_concepts/PerformingCommonPeripheralRoleTasks/PerformingCommonPeripheralRoleTasks.html)
- [Android Bluetooth advertising capability](https://developer.android.com/reference/android/bluetooth/BluetoothAdapter) and [application-layer security guidance](https://developer.android.com/develop/connectivity/bluetooth/ble/ble-overview)
- [Web Bluetooth availability](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API), [Capacitor](https://capacitorjs.com/docs) and [community BLE plugin role limitations](https://github.com/capacitor-community/bluetooth-le#readme)
