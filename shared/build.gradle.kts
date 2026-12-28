plugins {
    kotlin("multiplatform")
    id("com.android.library")
}

kotlin {
    androidTarget()
    iosArm64()
    iosSimulatorArm64()
    sourceSets {
        commonMain.dependencies { implementation("org.jetbrains.kotlinx:kotlinx-coroutines-core:1.10.2") }
        androidMain.dependencies {
            implementation("org.nanohttpd:nanohttpd-websocket:2.3.1")
            implementation("org.java-websocket:Java-WebSocket:1.6.0")
            implementation("com.squareup.okhttp3:okhttp:4.12.0")
            implementation("com.squareup.okhttp3:okhttp-tls:4.12.0")
            implementation("org.bouncycastle:bcpkix-jdk15to18:1.87")
        }
        androidUnitTest.dependencies {
            implementation("com.squareup.okhttp3:okhttp:4.12.0")
            implementation("org.json:json:20250517")
        }
        commonTest.dependencies { implementation(kotlin("test")); implementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.10.2") }
    }
}

android {
    namespace = "com.hereplay.shared"
    compileSdk = 35
    defaultConfig { minSdk = 24 }
}
