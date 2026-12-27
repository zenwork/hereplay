# Hereplay

Project scaffold for the offline tabletop game described in [the MVP plan](plans/Offline-Game-MVP.md). The first game, Bank or roll, runs in the browser and in the Android Capacitor shell. Hosting, durable saves and release signing are not implemented yet.

## Prerequisites

- JDK 17 or 21, Android SDK Platform 35 and Android build tools, with `ANDROID_HOME` set or `local.properties` configured with `sdk.dir`.
- Node.js 20.19+, 22.12+, or 24+ and npm for the web project.
- macOS with a working Xcode installation and an iOS simulator runtime for the iOS placeholder app.

## Build

From a clean checkout, run `make setup` and `make android-build` to build the Android shell and bundle the web assets. Run `./gradlew :shared:allTests` for shared tests. On a Mac with Xcode, `./gradlew :shared:compileKotlinIosSimulatorArm64` checks the simulator target. Gradle downloads its distribution and dependencies on first use.

Run `npm install` and `npm run build` in `web/` to build the web app. The Android Make targets build and sync the web assets through Capacitor before invoking Gradle.

## Make commands

Run `make` to list available commands. Run `make setup` once to install web dependencies, then `make web` to start the web development server or `make web-build` to check and build it.

With JDK 21 and the Android SDK configured, run `make android-build` to create a debug APK, or connect a device or start an emulator and run `make android` to install and launch it. The latter requires `adb` on your PATH or `ANDROID_HOME` set; override it with `make android ADB=/path/to/adb` if needed. When multiple devices are connected, set `ANDROID_SERIAL` to select one.

On an Apple Silicon Mac with Xcode and an installed iOS simulator runtime, run `make ios` to build and launch the iOS placeholder. Set `IOS_SIMULATOR_ID` to select a specific simulator, or `DEVELOPER_DIR` if Xcode is installed elsewhere. The iOS shell is not yet connected to the shared Kotlin library or web UI. `make ios-check` checks the shared simulator library, and `make test` runs shared Kotlin tests.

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

## Adding games

Web game code lives under `web/src/games/`. Each game has its own rules, UI and tests; Bank or roll is in `bank-or-roll/`. The generic rules and UI interfaces are in `contract.ts`. Rules take the game options explicitly on each move, so the caller must retain the same options throughout a match.

To add a game, implement its rules and a `GameModule` that mounts its UI into the supplied element and returns a cleanup function. Add the module to `registry.ts`. The platform mounts a single game directly; when several games are registered, it displays a game selector. Platform code does not access game state. This is a local-play boundary only: shared sessions, transport and save storage are still future work.
