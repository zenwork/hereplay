# Hereplay

Project scaffold for the offline tabletop game described in [the MVP plan](plans/Offline-Game-MVP.md). It does not yet implement gameplay, hosting, Capacitor integration or release signing.

## Prerequisites

- JDK 17 or 21, Android SDK Platform 35 and Android build tools, with `ANDROID_HOME` set or `local.properties` configured with `sdk.dir`.
- Node.js 20.19+ or 22.12+ and npm for the web project.
- macOS with a working Xcode installation and an iOS simulator runtime for the iOS placeholder app.

## Build

From a clean checkout, run `./gradlew :app:assembleDebug` to build the Android shell and `./gradlew :shared:allTests` for shared tests. On a Mac with Xcode, `./gradlew :shared:compileKotlinIosSimulatorArm64` checks the simulator target. Gradle downloads its distribution and dependencies on first use.

Run `npm install` and `npm run build` in `web/` to build the placeholder web page. The web build is not yet bundled into the Android app. A signed playtest APK and Capacitor bridge are future implementation work; keep signing keys outside the repository.

## Make commands

Run `make` to list available commands. Run `make setup` once to install web dependencies, then `make web` to start the web development server or `make web-build` to check and build it.

With JDK 21 and the Android SDK configured, run `make android-build` to create a debug APK, or connect a device or start an emulator and run `make android` to install and launch it. The latter requires `adb` on your PATH or `ANDROID_HOME` set; override it with `make android ADB=/path/to/adb` if needed. When multiple devices are connected, set `ANDROID_SERIAL` to select one.

On an Apple Silicon Mac with Xcode and an installed iOS simulator runtime, run `make ios` to build and launch the iOS placeholder. Set `IOS_SIMULATOR_ID` to select a specific simulator, or `DEVELOPER_DIR` if Xcode is installed elsewhere. The iOS shell is not yet connected to the shared Kotlin library or web UI. `make ios-check` checks the shared simulator library, and `make test` runs shared Kotlin tests.

On macOS the Makefile selects JDK 21 for Gradle even if another JDK is active in your shell. Set `GRADLE_JAVA_HOME` to override the selection. On other systems, set `JAVA_HOME` or `GRADLE_JAVA_HOME` to a compatible JDK.

## Android emulator (Apple Silicon)

Install the [Android SDK command-line tools for Mac ARM](https://developer.android.com/studio#command-line-tools-only) and place their `bin` directory at `~/Library/Android/sdk/cmdline-tools/latest/bin`. Review Google's SDK terms during installation. If your SDK is elsewhere, pass `ANDROID_HOME=/path/to/sdk` to each command below.

1. Run `make android-sdk` and review the interactive license prompts. This downloads the Android 35 SDK, emulator and ARM64 system image.
2. Run `make android-avd` to create the `hereplay_api35` virtual device. Existing devices are not overwritten.
3. Run `make emulator` and wait for Android to boot. Leave it running, and in another terminal run `make android` to install and launch the app. If several devices are connected, set `ANDROID_SERIAL` to select the emulator.

The emulator and its data are local to your machine and are not checked into the repository. Override `AVD_NAME` to use a different device name.
