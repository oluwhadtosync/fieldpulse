package com.example.fieldpulse.data

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build

data class AICoreStatus(
    val isPackageInstalled: Boolean,
    val aicoreVersion: String?,
    val deviceModel: String,
    val androidVersion: Int
)

/**
 * Provides hardware device information and checks if Android AICore system package is present.
 * Model availability, download state, and execution readiness are governed by OnDeviceStatusTracker
 * using FirebaseAIOnDevice.
 */
object AICoreDetector {
    private const val AICORE_PACKAGE = "com.google.android.aicore"

    fun getDeviceInfo(context: Context): AICoreStatus {
        val pm = context.packageManager
        var isInstalled = false
        var version: String? = null

        try {
            val pkgInfo = pm.getPackageInfo(AICORE_PACKAGE, 0)
            isInstalled = true
            version = pkgInfo.versionName ?: "Active"
        } catch (_: PackageManager.NameNotFoundException) {
            isInstalled = false
        }

        val model = "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}"
        val sdk = Build.VERSION.SDK_INT

        return AICoreStatus(
            isPackageInstalled = isInstalled,
            aicoreVersion = version,
            deviceModel = model,
            androidVersion = sdk
        )
    }
}
