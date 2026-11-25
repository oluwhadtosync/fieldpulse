plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Apply Google Services only when google-services.json is present
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}
val secretsFile = file("/root/.secrets/GEMINI_API_KEY")
val geminiKey = if (secretsFile.exists()) secretsFile.readText().trim() else "NONE"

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
        buildConfigField("String", "GEMINI_API_KEY", "\"$geminiKey\"")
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
    kotlinOptions { jvmTarget = "17" }
    buildFeatures {
        compose = true
        buildConfig = true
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

    // Firebase & Google Sign-In
    implementation(platform("com.google.firebase:firebase-bom:33.10.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("com.google.firebase:firebase-vertexai")
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
}
