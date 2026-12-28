.PHONY: help setup game-signing game-package android-import-game web preview preview-usb web-build web-sync android-build android-playtest android android-sdk android-avd emulator ios ios-copy-invite ios-check test

ANDROID_HOME ?= $(HOME)/Library/Android/sdk
export ANDROID_HOME
ADB ?= $(ANDROID_HOME)/platform-tools/adb
SDKMANAGER ?= $(ANDROID_HOME)/cmdline-tools/latest/bin/sdkmanager
AVDMANAGER ?= $(ANDROID_HOME)/cmdline-tools/latest/bin/avdmanager
EMULATOR ?= $(ANDROID_HOME)/emulator/emulator
AVD_NAME ?= hereplay_api35
ANDROID_IMAGE ?= system-images;android-35;google_apis;arm64-v8a
# Override GRADLE_JAVA_HOME if JDK 21 is installed elsewhere.
GRADLE_JAVA_HOME ?= $(or $(shell /usr/libexec/java_home -v 21 2>/dev/null),$(JAVA_HOME))
GRADLE = JAVA_HOME="$(GRADLE_JAVA_HOME)" ./gradlew
SEAT ?= 2
GAME ?= bank-or-roll
GAME_VERSION ?= 1.0.0
VERSION_CODE ?= 1
VERSION_NAME ?= 0.1.0

help:
	@printf '%s\n' \
	  'make setup          Install web dependencies' \
	  'make android-import-game  Build and send a signed game package to the Android debug app' \
	  'make game-package   Build a signed playtest game (GAME and GAME_VERSION)' \
	  'make web            Start the web development server' \
	  'make preview        Play all seats on the laptop at http://127.0.0.1:4174' \
	  'make preview-usb    Also open Android guest in browser (SEAT=2 by default)' \
	  'make web-build      Type-check and build the web project' \
	  'make android-build  Build the Android debug APK' \
	  'make android-playtest  Build and verify a versioned debug-signed APK' \
	  'make android        Build, install and start the Android host (VERSION_CODE and VERSION_NAME)' \
	  'make android-sdk    Install SDK packages (licenses prompted interactively)' \
	  'make android-avd    Create the here-play emulator' \
	  'make emulator       Start the emulator and launch here-play' \
	  'make ios            Build and launch the iPhone guest in Simulator' \
	  'make ios-copy-invite  Copy a visible Android host QR to the simulator clipboard' \
	  'make ios-check      Compile the shared iOS simulator library' \
	  'make test           Run shared Kotlin tests'

setup:
	npm ci --prefix web

game-signing:
	node web/packages/package-game.mjs --key-only

game-package:
	node web/packages/package-game.mjs "$(GAME)" "$(GAME_VERSION)"

android-import-game: game-package
	ADB="$(ADB)" ./scripts/android-import-game.sh "build/game-packages/$(GAME)-$(GAME_VERSION).hereplay"

web:
	npm run dev --prefix web

preview:
	cd web && node preview/serve.mjs

preview-usb:
	cd web && ADB="$(ADB)" SEAT="$(SEAT)" node preview/serve.mjs --usb

web-build:
	npm run build --prefix web

web-sync: web-build
	cd web && npx cap sync android

android-build: game-signing web-sync
	$(GRADLE) :app:assembleDebug

android-playtest: game-signing web-sync
	$(GRADLE) :app:assembleDebug -PappVersionCode=$(VERSION_CODE) -PappVersionName=$(VERSION_NAME)
	JAVA_HOME="$(GRADLE_JAVA_HOME)" "$(ANDROID_HOME)/build-tools/35.0.0/apksigner" verify --verbose --print-certs app/build/outputs/apk/debug/app-debug.apk

android: game-signing web-sync
	$(GRADLE) :app:installDebug -PappVersionCode=$(VERSION_CODE) -PappVersionName=$(VERSION_NAME)
	"$(ADB)" shell am start -n com.hereplay.app/.MainActivity

android-sdk:
	JAVA_HOME="$(GRADLE_JAVA_HOME)" "$(SDKMANAGER)" --licenses
	JAVA_HOME="$(GRADLE_JAVA_HOME)" "$(SDKMANAGER)" "platform-tools" "platforms;android-35" "build-tools;35.0.0" "emulator" "$(ANDROID_IMAGE)"

android-avd:
	JAVA_HOME="$(GRADLE_JAVA_HOME)" "$(AVDMANAGER)" create avd -n "$(AVD_NAME)" -k "$(ANDROID_IMAGE)" -d pixel_2

emulator: game-signing web-sync
	ADB="$(ADB)" EMULATOR="$(EMULATOR)" AVD_NAME="$(AVD_NAME)" GRADLE_JAVA_HOME="$(GRADLE_JAVA_HOME)" ./scripts/android-emulator.sh

ios:
	./scripts/ios-simulator.sh

ios-copy-invite:
	ADB="$(ADB)" ./scripts/ios-copy-invite.sh

ios-check:
	$(GRADLE) :shared:compileKotlinIosSimulatorArm64

test:
	npm test --prefix web
	$(GRADLE) :shared:allTests
