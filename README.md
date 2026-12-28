# here-play

Project scaffold for the offline tabletop game described in [the MVP plan](plans/Offline-Game-MVP.md). The first game, Bank or roll, runs in the browser and in the Android Capacitor shell. The Android host can play Bank or Roll with installed Android and iPhone guests. Durable saves and release signing are planned.

The planned architecture uses a [generic guest app](specs/game-platform.md), [authenticated local connections](specs/connectivity.md) and [independently downloadable host games](specs/game-library.md). The standalone game registry and Android counter describe the current prototype.

## Prerequisites

- JDK 17 or 21, Android SDK Platform 35 and Android build tools, with `ANDROID_HOME` set or `local.properties` configured with `sdk.dir`.
- Node.js 20.19+, 22.12+, or 24+ and npm for the web project.
- macOS with a working Xcode installation and an iOS simulator runtime for the iOS placeholder app.

## Develop games without installing here-play

Run `make setup` once with Node.js and npm. Choose one preview command at a time.

| Command | Result |
|---|---|
| `make preview` | Run the game on the laptop with 1–10 simulated seats. No Android SDK, JDK or Xcode required. |
| `make preview-usb` | Run the same preview and open Player 2 in the browser on one USB-connected Android phone. |
| `make preview-usb SEAT=1` | Give the phone the first turn in Bank or roll. |

Open [the laptop preview](http://127.0.0.1:4174/) in a browser. Choose the game, number of players and random seed, then select **Restart game**. Play any seat from the dashboard, or use **Open seat** for a separate browser view. If a selected seat is waiting for the table to grow, increase the player count and restart. Reloading the page reconnects to the current match. Editing game code restarts the match with the selected settings.

USB mode additionally needs Android platform-tools. Unlock the phone, enable USB debugging and approve the laptop. Select a specific device with `make preview-usb ANDROID_SERIAL=...` if necessary. The command uses `adb reverse` for port 4175 and opens the printed phone URL. No hotspot, internet or APK is needed. Stop with Ctrl+C to release the mapping. After unplugging the phone, stop and rerun the command to reconnect.

The preview runs trusted local TypeScript in Node and serves only a bundled renderer and screen data over loopback. The laptop can control every player. The USB endpoint accepts only the selected seat. Use synthetic data. This developer tool has no persistent saves, device authentication or production package isolation.

### Add a preview game

Create `web/src/games/<id>/preview.ts` with a default export implementing [PreviewGame](web/src/games/preview.ts). The preview discovers it automatically. See [Bank or roll](web/src/games/bank-or-roll/preview.ts) for a working adapter. Keep private state in the match, emit [screen components](web/src/platform/screens/screen.ts) from `screen(seat)`, and validate the chosen action in `act(seat, action)`. Adapter indices start at zero. Player labels and the `SEAT` option start at one. Run `npm test --prefix web` and `make web-build` to check changes.

## Install a game package on the Android host

1. Run `make game-package` to build `build/game-packages/bank-or-roll-1.0.0.hereplay`. Run `make android-playtest VERSION_CODE=10 VERSION_NAME=0.5.0` and install that APK once if your phone still has an older playtest build. Both commands share the local test publisher key in `.hereplay-test/`. Retain that directory while updating games on a build that trusts it.
2. Transfer the package file to Android Downloads. With USB debugging, `adb push build/game-packages/bank-or-roll-1.0.0.hereplay /sdcard/Download/` copies it. Open **Game library**, select **Import game package**, choose the file, and select **Add test ownership and install**.
3. Select **Play offline**, with one or more players. For pass-and-play, choose a seat and select **Show player screen** after handing over the phone.
4. Run `make game-package GAME_VERSION=1.1.0` to build an update. Transfer and import the new file, then select **Install owned edition**. You can edit the game rules before building the update. Keep the same host and guest builds.

The playtest library uses local test ownership and accepts signed single-module packages. Android 8 or later and a WebView that supports JavaScript sandbox limits are required for package play. The catalogue, store purchases and saved matches are planned.

## Build

From a clean checkout, run `make setup` and `make android-build` to build the Android shell and bundle the web assets. Run `./gradlew :shared:allTests` for shared tests. On a Mac with Xcode, `./gradlew :shared:compileKotlinIosSimulatorArm64` checks the simulator target. Gradle downloads its distribution and dependencies on first use.

Run `npm install` and `npm run build` in `web/` to build the web app. The Android Make targets build and sync the web assets through Capacitor before invoking Gradle.

## Make commands

Run `make` to list available commands. Run `make setup` once to install web dependencies, then `make web` to start the web development server or `make web-build` to check and build it.

With JDK 21 and the Android SDK configured, run `make android-build` to create a debug APK, or connect a device or start an emulator and run `make android` to install and launch it. The latter requires `adb` on your PATH or `ANDROID_HOME` set; override it with `make android ADB=/path/to/adb` if needed. When multiple devices are connected, set `ANDROID_SERIAL` to select one.

On an Apple Silicon Mac with Xcode and an installed iOS simulator runtime, run `make ios` to build and launch the iPhone guest. Set `IOS_SIMULATOR_ID` to select a specific simulator, or `DEVELOPER_DIR` if Xcode is installed elsewhere. `make ios-check` checks the shared simulator library, and `make test` runs shared Kotlin tests.

On macOS the Makefile selects JDK 21 for Gradle even if another JDK is active in your shell. Set `GRADLE_JAVA_HOME` to override the selection. On other systems, set `JAVA_HOME` or `GRADLE_JAVA_HOME` to a compatible JDK.

## Android emulator (Apple Silicon)

Install the [Android SDK command-line tools for Mac ARM](https://developer.android.com/studio#command-line-tools-only) and place their `bin` directory at `~/Library/Android/sdk/cmdline-tools/latest/bin`. Review Google's SDK terms during installation. If your SDK is elsewhere, pass `ANDROID_HOME=/path/to/sdk` to each command below.

1. Run `make android-sdk` and review the interactive license prompts. This downloads the Android 35 SDK, emulator and ARM64 system image.
2. Run `make android-avd` to create the `hereplay_api35` virtual device. Existing devices are not overwritten.
3. Run `make emulator` to start the emulator, wait for it to boot, and install and launch the app. The command targets the named emulator even when other devices are connected.

The emulator and its data are local to your machine and are not checked into the repository. Override `AVD_NAME` to use a different device name.

## Android playtest APK

Run `make setup` after checkout, then `make android-playtest VERSION_CODE=1 VERSION_NAME=0.1.0`. This builds and syncs the web assets, assembles the debug APK, and verifies its signature. The APK is at `app/build/outputs/apk/debug/app-debug.apk`. It is signed with the Android debug key in your user profile, not a release key. Keep that key to install updates without uninstalling, and increase `VERSION_CODE` for every update (for example, `VERSION_CODE=2 VERSION_NAME=0.1.1`). Do not use this debug key for a production release.

Bank or roll supports solo and pass-and-play with up to ten seats. Starting a new game discards the current game; saving and resuming are planned for a later milestone. Physical-device offline and update acceptance tests still need to be performed.

## Adding games to the existing standalone app

Web game code lives under `web/src/games/`. Each game has its own rules, UI and tests; Bank or roll is in `bank-or-roll/`. The generic rules and UI interfaces are in `contract.ts`. Rules take the game options explicitly on each move, so the caller must retain the same options throughout a match.

To add a game, implement its rules and a `GameModule` that mounts its UI into the supplied element and returns a cleanup function. Add the module to `registry.ts`. The platform mounts a single game directly; when several games are registered, it displays a game selector. Platform code does not access game state. This is a local-play boundary only: shared sessions, transport and save storage are still future work.

## Test the installed Android guest

The debug APK provides both roles. Install the same build on the host and each Android guest. The connection test only sends a synthetic counter and seat labels.

1. On the host, turn on your personal hotspot in Android settings. Open **Connection test**, choose its local address if several are listed and tap **Start connection test**. For an app-managed network, choose **Create an offline hotspot** and give the app permission.
2. Join that Wi-Fi network on the guest phone, even if mobile data is available. For the temporary network, use the Wi-Fi QR and stay connected if the phone reports there is no internet.
3. On the guest, tap **Join game** and **Scan invitation**, then point the camera at the host's here-play QR code. **Copy invitation** and **Or paste an invitation** also support manual testing. Invitations expire after five minutes.
4. Compare the guest code on both screens. Approve that code on the host, then tap **Add one** on either phone and check the counter on both.
5. Stop accepting new guests once everyone is in. Background and reopen the guest, then select **Reconnect** and check that it restores the same seat. End the connection test on the host to invalidate every invitation and seat. A personal hotspot stays on.

The guest binds the connection to the Wi-Fi interface and verifies the session certificate supplied in the QR code. The desktop USB preview and the [archived browser experiment](plans/trusted-local-https.md) use separate transports.

The [connectivity spec](specs/connectivity.md) lists checks for offline operation, a second host model, mixed Android and iPhone guests and the target of ten phones.

## Play a hosted game from the iPhone simulator

1. Run `make ios` and keep here-play open in the simulator.
2. On the Android host using version 0.6.0 or later, open **Game library**, find an installed Bank or Roll package and select **Host for 2 players**. Confirm the host network and select **Open lobby**. The Mac and phone can share an existing Wi-Fi network. Select the phone's Wi-Fi address for that network. To test the personal hotspot, join it from the Mac first.
3. Connect the Android host by USB with debugging authorised. Keep the full here-play invitation QR visible and run `make ios-copy-invite`. The command copies the invitation to the Mac and simulator clipboards. It defaults to one connected Android phone and the booted simulator. Use `ANDROID_SERIAL` or `IOS_SIMULATOR_ID` to select a device when needed.
4. Select **Paste** in the iPhone guest. If iOS asks to allow local network access, allow it. Compare the approval code on the iPhone and the host, then approve it on Android. Select **Start game** once both players are connected.
5. The OPPO is Player 1. Roll and bank or roll a 1 to pass the turn to the iPhone. If the iPhone guest moves to the background, select **Reconnect** when it returns to restore its seat. End the game and open a new lobby to play again.

A physical iPhone can scan the invitation with camera access. The counter remains available through **Connection test**. Bank or Roll games in this playtest live in memory until the host ends the session.

## Playtest Unique Bid

Run `make preview`, select **Unique Bid**, and start with 2–10 players. Use the laptop dashboard to test every seat or open individual player views to check what each receives.

For an Android host and iPhone guest, build the package with `make game-package GAME=unique-bid`. Import `build/game-packages/unique-bid-1.0.0.hereplay` on an Android host running 0.7.0 or later. Select **Host for 2 players** in the game library and follow the same invitation steps as Bank or Roll. The installed guest uses the existing screen format.

Each player starts with cards 1–5. Choose one unused card per round. A submitted card stays visible to its owner and hidden from the other players until everyone has bid. The highest value played exactly once earns a point. Select **Ready for next round** after reviewing the reveal. The highest score after five rounds wins, with shared ties.

### Historical browser experiment · testing offline DNS

Connect the Mac to the host phone's hotspot and connect the phone by USB with debugging authorized. In a terminal, `cd` to the project. Turn off mobile data and upstream Wi-Fi on the host while leaving its hotspot on; the Mac may lose access to Codex. Run `./scripts/test-offline-dns.sh` locally and keep its output. Reconnect to the internet, then share the output. The script reports the host's route to a public IP and asks the hotspot's DHCP-provided DNS server for a fresh test name. It does not change network settings. A failed query is evidence about this specific setup, not every device or network.
