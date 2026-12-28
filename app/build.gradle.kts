plugins { id("com.android.application"); kotlin("android") }

val testPublisherKey = rootProject.layout.projectDirectory.file(".hereplay-test/publisher.spki").asFile
val testPublisher = if (testPublisherKey.isFile) testPublisherKey.readText().trim() else ""

android {
    namespace = "com.hereplay.app"
    compileSdk = 35
    buildFeatures { buildConfig = true }
    buildTypes {
        debug { buildConfigField("String", "GAME_PUBLISHER", "\"$testPublisher\"") }
        release { buildConfigField("String", "GAME_PUBLISHER", "\"\"") }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
    defaultConfig {
        applicationId = "com.hereplay.app"
        minSdk = 24
        targetSdk = 35
        versionCode = providers.gradleProperty("appVersionCode").orElse("1").get().toInt()
        versionName = providers.gradleProperty("appVersionName").orElse("0.1.0").get()
    }
}

dependencies {
    implementation(project(":shared"))
    implementation(project(":capacitor-android"))
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.javascriptengine:javascriptengine:1.0.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-guava:1.10.2")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
}
