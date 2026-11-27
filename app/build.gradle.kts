plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// Apply Google Services only when google-services.json is present
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "com.example.fieldpulse"
    compileSdk = 36
    buildToolsVersion = "36.0.0"
    defaultConfig {
        applicationId = "com.example.fieldpulse"
        minSdk = 26
        targetSdk = 36
        versionCode = 2
        versionName = "1.0.1"
        manifestPlaceholders["appLabel"] = "FieldPulse AI"
    }
    buildTypes {
        // Previews (the app's View button) install beside the final app,
        // never over it.
        debug {
            applicationIdSuffix = ".preview"
            manifestPlaceholders["appLabel"] = "FieldPulse AI (preview)"
        }
        // The final APK (the app's Build APK button): shrunk and optimised.
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    // Lint's release check downloads and runs a lot; too heavy for a phone.
    lint { checkReleaseBuilds = false }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
        // Required because firebase-auth:25.0.0 (firebase-auth-api) and
        // com.google.mlkit:genai-schema:1.0.0-alpha2 (transitive dependency of firebase-ai-ondevice)
        // are compiled with Kotlin metadata binary version 2.4.0, which causes Kotlin 2.2.20 compiler
        // to fail with "Module was compiled with an incompatible version of Kotlin (metadata 2.4.0, expected 2.2.0)".
        freeCompilerArgs += listOf("-Xskip-metadata-version-check")
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

configurations.all {
    resolutionStrategy {
        force(
            "org.jetbrains.kotlin:kotlin-stdlib:2.2.20",
            "org.jetbrains.kotlin:kotlin-stdlib-jdk7:2.2.20",
            "org.jetbrains.kotlin:kotlin-stdlib-jdk8:2.2.20",
            "org.jetbrains.kotlin:kotlin-stdlib-common:2.2.20"
        )
    }
}
dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.06.01"))
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    // Lets View show one screen on its own (debug builds only).
    debugImplementation("androidx.compose.ui:ui-tooling")

    // Firebase BoM, AI Logic (Hybrid On-Device + Cloud), App Check, Auth, Firestore, Remote Config
    implementation(platform("com.google.firebase:firebase-bom:35.2.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("com.google.firebase:firebase-config")
    implementation("com.google.firebase:firebase-ai")
    implementation("com.google.firebase:firebase-ai-ondevice:16.0.0-beta08")
    implementation("com.google.firebase:firebase-appcheck-playintegrity")
    debugImplementation("com.google.firebase:firebase-appcheck-debug")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.8.1")
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
}
