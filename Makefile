.PHONY: help setup web web-build android-build android android-sdk android-avd emulator ios ios-check test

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

help:
	@printf '%s\n' \
	  'make setup          Install web dependencies' \
	  'make web            Start the web development server' \
	  'make web-build      Type-check and build the web project' \
	  'make android-build  Build the Android debug APK' \
	  'make android        Install and start on a connected Android device' \
	  'make android-sdk    Install SDK packages (licenses prompted interactively)' \
	  'make android-avd    Create the Hereplay emulator' \
	  'make emulator       Start the Hereplay emulator' \
	  'make ios            Build and launch the iOS placeholder in Simulator' \
	  'make ios-check      Compile the shared iOS simulator library' \
	  'make test           Run shared Kotlin tests'

setup:
	npm ci --prefix web

web:
	npm run dev --prefix web

web-build:
	npm run build --prefix web

android-build:
	$(GRADLE) :app:assembleDebug

android:
	$(GRADLE) :app:installDebug
	"$(ADB)" shell am start -n com.hereplay.app/.MainActivity

android-sdk:
	JAVA_HOME="$(GRADLE_JAVA_HOME)" "$(SDKMANAGER)" --licenses
	JAVA_HOME="$(GRADLE_JAVA_HOME)" "$(SDKMANAGER)" "platform-tools" "platforms;android-35" "build-tools;35.0.0" "emulator" "$(ANDROID_IMAGE)"

android-avd:
	JAVA_HOME="$(GRADLE_JAVA_HOME)" "$(AVDMANAGER)" create avd -n "$(AVD_NAME)" -k "$(ANDROID_IMAGE)" -d pixel_2

emulator:
	"$(EMULATOR)" -avd "$(AVD_NAME)"

ios:
	./scripts/ios-simulator.sh

ios-check:
	$(GRADLE) :shared:compileKotlinIosSimulatorArm64

test:
	$(GRADLE) :shared:allTests
