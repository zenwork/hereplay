plugins { id("com.android.application") }

android {
    namespace = "com.hereplay.app"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.hereplay.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
    }
}

dependencies { implementation(project(":shared")) }
