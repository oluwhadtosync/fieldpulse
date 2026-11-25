# Building this app on this phone

This project is built inside Ubuntu (PRoot) on an Android phone with an
arm64 CPU, for Android 16 (API 36). Desktop defaults do not work here;
follow these rules.

- **Build with `./build.sh`.** It runs Gradle 8.14.3 from ~/android-kit and
  retries failed downloads. Never use ./gradlew, a different Gradle, or
  Android Studio commands. Run it after every change and fix every error
  until it prints BUILD OK.
- **Keep these versions:** Android Gradle Plugin 8.13.2, Kotlin 2.2.20,
  compileSdk 36, targetSdk 36, buildToolsVersion 36.0.0, Java 17, Compose
  BOM 2026.06.01. Keep minSdk 26 so the app runs on older phones too. Do not
  upgrade AGP to 9 or Gradle to 9, and do not add libraries that need
  compileSdk 37 or newer, or alpha/beta Compose: the phone's aapt2 is built
  from Android 16. Skip any skill or advice that requires newer versions.
  (A project made before Compose BOM 2026.06.01 may still use 2025.09.01;
  move it to 2026.06.01 when you need the adaptive APIs below.)
- **Navigation 3:** use androidx.navigation3 1.1.7 (1.2 and newer need
  Android 17).
- **Adaptive layouts work here:** Grid, FlexBox and MediaQuery (experimental:
  opt in where the compiler asks), NavigationSuiteScaffold and window size
  classes. Not list-detail with Navigation 3: its library
  (androidx.compose.material3.adaptive:adaptive-navigation3) needs Android 17.
- **Styles works here in Compose 1.11's earlier form** (experimental: opt in
  with androidx.compose.foundation.style.ExperimentalFoundationStyleApi).
  The styles skill is written for Compose 1.12 on Android 17: ignore its
  compileSdk 37 and 1.12 requirements, and keep to these differences —
  StyleScope's functions (background, border, contentPadding, shape, …) are
  built in, so don't import them from androidx.compose.foundation.style;
  colorFilter and textMotion don't exist yet.
- **Keep gradle.properties as it is** — it points Gradle at the kit's aapt2
  and sets memory limits suited to a phone.
- **Kotlin compiler plugins** (e.g. serialization) take the same version as
  the Compose compiler plugin, 2.2.20.
- **UI:** Jetpack Compose with Material 3, a single activity. Keep code in
  the package com.example.fieldpulse.
- **Two builds.** `./build.sh` makes the preview (debug: app id ending in
  .preview), at app/build/outputs/apk/debug/app-debug.apk; the person opens it
  on this phone with the app's View button. There is no emulator or adb here.
  The final APK comes from the app's Build APK button (release, shrunk by R8
  where enabled, signed with the person's own key, saved in apk/). Don't build
  release yourself unless asked to fix it, don't add signing settings, and
  keep the buildTypes settings in app/build.gradle.kts.
- **R8 and reflection:** R8 removes what it can't see being used, including
  what is reached only by reflection — and that breaks the final app when it
  runs, not when it builds (the preview, unshrunk, still works). If you use
  reflection-based libraries (Gson, Moshi's reflection adapter, Class.forName,
  getIdentifier…), add -keep rules to app/proguard-rules.pro, or prefer
  kotlinx.serialization.
- **Previews:** give each main screen a top-level @Preview @Composable function
  with no parameters (e.g. TipScreenPreview). The View button's “One screen
  only” lists them, so the person can look at a screen on its own.
- Builds are slow on a phone (about a minute or more each). Don't run clean
  builds or tests unless asked.
