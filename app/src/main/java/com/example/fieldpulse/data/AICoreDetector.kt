package com.example.fieldpulse.data

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build

data class AICoreStatus(
    val isPackageInstalled: Boolean,
    val aicoreVersion: String?,
    val isHardwareSupported: Boolean,
    val deviceModel: String,
    val androidVersion: Int,
    val summary: String,
    val developerInstructions: String?
)

object AICoreDetector {
    private const val AICORE_PACKAGE = "com.google.android.aicore"

    fun checkStatus(context: Context): AICoreStatus {
        val pm = context.packageManager
        var isInstalled = false
        var version: String? = null

        try {
            val pkgInfo = pm.getPackageInfo(AICORE_PACKAGE, 0)
            isInstalled = true
            version = pkgInfo.versionName ?: "Active"
        } catch (e: PackageManager.NameNotFoundException) {
            isInstalled = false
        }

        val model = "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}"
        val sdk = Build.VERSION.SDK_INT

        val lowerModel = model.lowercase()
        val isPixelSupported = lowerModel.contains("pixel 8") || lowerModel.contains("pixel 9") || lowerModel.contains("pixel 10")
        val isSamsungSupported = lowerModel.contains("sm-s92") || lowerModel.contains("s24") || lowerModel.contains("s25") || lowerModel.contains("z fold6") || lowerModel.contains("z flip6")
        val isHardwareSupported = isPixelSupported || isSamsungSupported || isInstalled

        val summary = when {
            isInstalled && isHardwareSupported ->
                "AICore is active ($version). Real Gemini Nano runs natively on your phone's NPU with 0ms network latency."
            isInstalled && !isHardwareSupported ->
                "Google AICore is installed ($version). Enable 'AICore Settings' in Developer Options to force Gemini Nano download."
            isHardwareSupported && !isInstalled ->
                "Your device ($model) supports Gemini Nano, but the Google Play AICore system service is not updated yet."
            else ->
                "Device ($model) does not bundle Android AICore. Running local on-device triage rules + Cloud Gemini 1.5 Flash fallback."
        }

        val instructions = if (!isInstalled || !isHardwareSupported) {
            "How to test real Gemini Nano:\n" +
            "1. Requires supported hardware (Google Pixel 8/9/10, Samsung Galaxy S24/S25).\n" +
            "2. Go to phone Settings -> About Phone -> tap 'Build Number' 7 times to enable Developer Options.\n" +
            "3. Go to System -> Developer Options -> AICore Settings -> toggle 'Enable AICore / Force Gemini Nano'.\n" +
            "4. Keep phone on Wi-Fi while Google Play updates the ~2.4GB model in the background."
        } else null

        return AICoreStatus(
            isPackageInstalled = isInstalled,
            aicoreVersion = version,
            isHardwareSupported = isHardwareSupported,
            deviceModel = model,
            androidVersion = sdk,
            summary = summary,
            developerInstructions = instructions
        )
    }
}
