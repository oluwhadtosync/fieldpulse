package com.example.fieldpulse

import android.content.Context
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory

/**
 * Debug/Preview build App Check initializer using DebugAppCheckProviderFactory.
 * Requests an App Check token on startup so the debug secret is immediately logged
 * and tracked for on-screen registration in the Firebase Console.
 */
object AppCheckInitializer {
    private const val TAG = "FieldPulseAppCheck"

    fun initialize(context: Context) {
        try {
            val appCheck = FirebaseAppCheck.getInstance()
            appCheck.installAppCheckProviderFactory(DebugAppCheckProviderFactory.getInstance())
            Log.i(TAG, "Debug App Check provider installed.")

            refreshStoredDebugSecret(context)
            checkToken(context)
        } catch (e: Exception) {
            Log.e(TAG, "Failed to install Debug App Check provider", e)
            AppCheckStatusTracker.state = AppCheckState.Failed(e.localizedMessage ?: "Provider install failed")
        }
    }

    fun checkToken(context: Context) {
        AppCheckStatusTracker.state = AppCheckState.Checking
        try {
            val appCheck = FirebaseAppCheck.getInstance()
            appCheck.getAppCheckToken(false)
                .addOnSuccessListener { token ->
                    Log.i(TAG, "App Check debug token active (expires in ${token.expireTimeMillis - System.currentTimeMillis()}ms).")
                    refreshStoredDebugSecret(context)
                    AppCheckStatusTracker.state = AppCheckState.Verified
                }
                .addOnFailureListener { e ->
                    Log.w(TAG, "App Check token exchange pending console debug-secret registration: ${e.message}")
                    refreshStoredDebugSecret(context)
                    val reason = e.localizedMessage ?: "Debug token not registered in Firebase Console"
                    AppCheckStatusTracker.state = AppCheckState.Failed(reason)
                }
        } catch (e: Exception) {
            refreshStoredDebugSecret(context)
            AppCheckStatusTracker.state = AppCheckState.Failed(e.localizedMessage ?: "Token exchange failed")
        }
    }

    fun refreshStoredDebugSecret(context: Context) {
        try {
            val persistenceKey = FirebaseApp.getInstance().persistenceKey
            val prefsName = "com.google.firebase.appcheck.debug.store.$persistenceKey"
            val secret = context.getSharedPreferences(prefsName, Context.MODE_PRIVATE)
                .getString("com.google.firebase.appcheck.debug.DEBUG_SECRET", null)
            if (!secret.isNullOrBlank()) {
                AppCheckStatusTracker.debugSecretToken = secret
                Log.i(TAG, "Register this App Check Debug Secret in Firebase Console: $secret")
            }
        } catch (_: Exception) {}
    }
}
