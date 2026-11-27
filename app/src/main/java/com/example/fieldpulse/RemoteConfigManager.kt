package com.example.fieldpulse

import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.google.firebase.remoteconfig.FirebaseRemoteConfig
import com.google.firebase.remoteconfig.FirebaseRemoteConfigSettings

/**
 * Firebase Remote Config manager for dynamic cloud AI model synchronization.
 * Keys: cloud_model_synthesis, cloud_model_intake.
 * Defaults: "gemini-3.8-flash" for synthesis, "gemini-3.5-flash-lite" for intake/fallback.
 * Offline and first-launch always work with in-app defaults immediately without blocking.
 */
object RemoteConfigManager {
    private const val TAG = "RemoteConfigManager"

    const val KEY_CLOUD_MODEL_SYNTHESIS = "cloud_model_synthesis"
    const val KEY_CLOUD_MODEL_INTAKE = "cloud_model_intake"

    const val DEFAULT_MODEL_SYNTHESIS = "gemini-3.8-flash"
    const val DEFAULT_MODEL_INTAKE = "gemini-3.5-flash-lite"

    var cloudModelSynthesis by mutableStateOf(DEFAULT_MODEL_SYNTHESIS)
        private set

    var cloudModelIntake by mutableStateOf(DEFAULT_MODEL_INTAKE)
        private set

    var isSynchronized by mutableStateOf(false)
        private set

    fun initialize() {
        try {
            val remoteConfig = FirebaseRemoteConfig.getInstance()
            val configSettings = FirebaseRemoteConfigSettings.Builder()
                .setMinimumFetchIntervalInSeconds(3600L) // 1 hour minimum fetch interval
                .build()
            remoteConfig.setConfigSettingsAsync(configSettings)

            val defaults = mapOf<String, Any>(
                KEY_CLOUD_MODEL_SYNTHESIS to DEFAULT_MODEL_SYNTHESIS,
                KEY_CLOUD_MODEL_INTAKE to DEFAULT_MODEL_INTAKE
            )
            remoteConfig.setDefaultsAsync(defaults)

            // Immediately load active / cached values (or defaults on first launch / offline)
            updateValues(remoteConfig)

            // Fetch and activate on startup
            remoteConfig.fetchAndActivate()
                .addOnCompleteListener { task ->
                    if (task.isSuccessful) {
                        isSynchronized = true
                        Log.i(TAG, "Firebase Remote Config fetchAndActivate succeeded (activated=${task.result})")
                    } else {
                        Log.w(TAG, "Firebase Remote Config fetch failed/offline, using active/default config: ${task.exception?.message}")
                    }
                    updateValues(remoteConfig)
                }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to initialize Firebase Remote Config", e)
        }
    }

    private fun updateValues(remoteConfig: FirebaseRemoteConfig) {
        val synthesis = remoteConfig.getString(KEY_CLOUD_MODEL_SYNTHESIS).trim()
        val intake = remoteConfig.getString(KEY_CLOUD_MODEL_INTAKE).trim()

        if (synthesis.isNotEmpty()) {
            cloudModelSynthesis = synthesis
        }
        if (intake.isNotEmpty()) {
            cloudModelIntake = intake
        }
        Log.i(TAG, "Active cloud models from Remote Config: synthesis=$cloudModelSynthesis, intake=$cloudModelIntake")
    }
}
