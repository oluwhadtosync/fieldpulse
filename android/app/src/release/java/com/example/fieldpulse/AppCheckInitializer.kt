package com.example.fieldpulse

import android.content.Context
import android.util.Log
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory

/**
 * Release build App Check initializer using PlayIntegrityAppCheckProviderFactory.
 */
object AppCheckInitializer {
    private const val TAG = "FieldPulseAppCheck"

    fun initialize(context: Context) {
        try {
            FirebaseAppCheck.getInstance()
                .installAppCheckProviderFactory(PlayIntegrityAppCheckProviderFactory.getInstance())
            Log.i(TAG, "Play Integrity App Check provider installed.")
            checkToken(context)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to install Play Integrity App Check provider", e)
            AppCheckStatusTracker.state = AppCheckState.Failed(e.localizedMessage ?: "Provider install failed")
        }
    }

    fun checkToken(context: Context) {
        AppCheckStatusTracker.state = AppCheckState.Checking
        try {
            FirebaseAppCheck.getInstance().getAppCheckToken(false)
                .addOnSuccessListener {
                    AppCheckStatusTracker.state = AppCheckState.Verified
                }
                .addOnFailureListener { e ->
                    AppCheckStatusTracker.state = AppCheckState.Failed(e.localizedMessage ?: "Play Integrity token exchange failed")
                }
        } catch (e: Exception) {
            AppCheckStatusTracker.state = AppCheckState.Failed(e.localizedMessage ?: "Token exchange failed")
        }
    }
}
