package com.example.fieldpulse

import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.example.fieldpulse.data.HybridTriageAI
import com.google.firebase.ai.ondevice.DownloadStatus
import com.google.firebase.ai.ondevice.FirebaseAIOnDevice
import com.google.firebase.ai.ondevice.OnDeviceModelStatus
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

enum class NanoStatus {
    AVAILABLE,
    DOWNLOADABLE,
    DOWNLOADING,
    UNAVAILABLE,
    CHECKING
}

/**
 * Single source of truth for Gemini Nano on-device model status across TriageScreen,
 * EngineConfigScreen, and background checks.
 * Uses FirebaseAIOnDevice.checkStatus() and FirebaseAIOnDevice.download() from
 * firebase-ai-ondevice, with fallback to an ONLY_ON_DEVICE generateContent ping.
 */
object OnDeviceStatusTracker {
    private const val TAG = "OnDeviceStatusTracker"
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())

    var status by mutableStateOf(NanoStatus.CHECKING)
    var downloadProgressText by mutableStateOf<String?>(null)
    var statusDetails by mutableStateOf<String?>(null)
    var isDownloading by mutableStateOf(false)
    private var downloadJob: Job? = null

    fun checkStatus(customScope: CoroutineScope? = null) {
        val launchScope = customScope ?: scope
        launchScope.launch {
            status = NanoStatus.CHECKING
            downloadProgressText = null
            try {
                val modelStatus = withContext(Dispatchers.IO) {
                    FirebaseAIOnDevice.checkStatus()
                }
                status = when (modelStatus) {
                    OnDeviceModelStatus.AVAILABLE -> NanoStatus.AVAILABLE
                    OnDeviceModelStatus.DOWNLOADABLE -> NanoStatus.DOWNLOADABLE
                    OnDeviceModelStatus.DOWNLOADING -> NanoStatus.DOWNLOADING
                    OnDeviceModelStatus.UNAVAILABLE -> NanoStatus.UNAVAILABLE
                    else -> NanoStatus.UNAVAILABLE
                }
                statusDetails = when (status) {
                    NanoStatus.AVAILABLE ->
                        "Gemini Nano is active and ready on-device via Firebase AI Logic with zero network dependency."
                    NanoStatus.DOWNLOADABLE ->
                        "On-device Gemini Nano model weights are available to download on this device."
                    NanoStatus.DOWNLOADING ->
                        "Model weights are currently downloading."
                    NanoStatus.UNAVAILABLE ->
                        "On-device Gemini Nano is not available on this hardware. Firebase AI Logic routes via Cloud ${RemoteConfigManager.cloudModelIntake} when online, or deterministic rule fallback when offline."
                    NanoStatus.CHECKING ->
                        "Checking on-device model status..."
                }
                Log.i(TAG, "FirebaseAIOnDevice status: $status ($modelStatus)")
            } catch (e: Throwable) {
                Log.w(TAG, "FirebaseAIOnDevice.checkStatus() failed, falling back to ONLY_ON_DEVICE ping: ${e.message}")
                // Fall back to one tiny ONLY_ON_DEVICE generateContent call with a 3-second timeout
                val pingSuccess = withContext(Dispatchers.IO) {
                    try {
                        withTimeoutOrNull(3000L) {
                            HybridTriageAI.shared.pingOnDevice()
                        } == true
                    } catch (_: Throwable) {
                        false
                    }
                }
                if (pingSuccess) {
                    status = NanoStatus.AVAILABLE
                    statusDetails = "Gemini Nano is active and verified via on-device test ping."
                } else {
                    status = NanoStatus.UNAVAILABLE
                    statusDetails = "On-device Gemini Nano is not available on this hardware. Firebase AI Logic routes via Cloud ${RemoteConfigManager.cloudModelIntake} when online, or deterministic rule fallback when offline."
                }
                Log.i(TAG, "Fallback ping on-device result: status=$status")
            }
        }
    }

    fun startDownload(customScope: CoroutineScope? = null) {
        if (isDownloading) return
        val launchScope = customScope ?: scope
        isDownloading = true
        status = NanoStatus.DOWNLOADING
        downloadProgressText = "Starting download..."
        downloadJob = launchScope.launch {
            try {
                FirebaseAIOnDevice.download()
                    .catch { e ->
                        Log.e(TAG, "Model download error", e)
                        isDownloading = false
                        downloadProgressText = "Download failed: ${e.localizedMessage ?: "Unknown error"}"
                        checkStatus(launchScope)
                    }
                    .collect { downloadStatus ->
                        when (downloadStatus) {
                            is DownloadStatus.DownloadStarted -> {
                                val mb = downloadStatus.bytesToDownload / (1024 * 1024)
                                downloadProgressText = if (mb > 0) "Download started ($mb MB total)..." else "Download started..."
                                Log.i(TAG, "Download started: ${downloadStatus.bytesToDownload} bytes")
                            }
                            is DownloadStatus.DownloadInProgress -> {
                                val mb = downloadStatus.totalBytesDownloaded / (1024 * 1024)
                                downloadProgressText = "Downloading weights... $mb MB"
                            }
                            is DownloadStatus.DownloadCompleted -> {
                                downloadProgressText = "Download complete!"
                                isDownloading = false
                                Log.i(TAG, "Download completed successfully.")
                                checkStatus(launchScope)
                            }
                            is DownloadStatus.DownloadFailed -> {
                                val err = "Download failed"
                                downloadProgressText = err
                                isDownloading = false
                                Log.e(TAG, "Download failed: $downloadStatus")
                                checkStatus(launchScope)
                            }
                            else -> {}
                        }
                    }
            } catch (e: Throwable) {
                Log.e(TAG, "Exception during model download", e)
                downloadProgressText = "Download failed: ${e.localizedMessage ?: "Error"}"
                isDownloading = false
                checkStatus(launchScope)
            }
        }
    }
}
