package com.example.fieldpulse

import android.app.Application
import com.google.firebase.FirebaseApp

/**
 * Application entry point ensuring Firebase and App Check are initialized
 * before any Activity, AI, or Firestore call executes.
 */
class FieldPulseApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        FirebaseApp.initializeApp(this)
        AppCheckInitializer.initialize(this)
        RemoteConfigManager.initialize()
        OnDeviceStatusTracker.checkStatus()
        if (BuildConfig.DEBUG) {
            com.example.fieldpulse.data.TriageEngine.runSelfChecks()
        }
    }
}
