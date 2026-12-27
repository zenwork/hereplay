plugins { id("com.android.application") }

android {
    namespace = "com.hereplay.app"
    compileSdk = 35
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
}
