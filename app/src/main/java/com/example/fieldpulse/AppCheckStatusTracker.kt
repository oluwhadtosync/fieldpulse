package com.example.fieldpulse

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

sealed class AppCheckState {
    object Checking : AppCheckState()
    object Verified : AppCheckState()
    data class Failed(val reason: String) : AppCheckState()
}

/**
 * Tracks observable App Check verification state and debug token across debug and release builds.
 */
object AppCheckStatusTracker {
    var state by mutableStateOf<AppCheckState>(AppCheckState.Checking)
    var debugSecretToken by mutableStateOf<String?>(null)
}
