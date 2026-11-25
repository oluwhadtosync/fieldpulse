package com.example.fieldpulse.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext

object ConnectivityMonitor {
    fun isDeviceOnline(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
        val activeNetwork = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(activeNetwork) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    @Composable
    fun rememberIsOnline(): State<Boolean> {
        val context = LocalContext.current
        val cm = remember(context) {
            context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        }
        val state = remember { mutableStateOf(isDeviceOnline(context)) }

        DisposableEffect(cm) {
            val manager = cm ?: return@DisposableEffect onDispose {}
            val callback = object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    state.value = isDeviceOnline(context)
                }

                override fun onLost(network: Network) {
                    state.value = isDeviceOnline(context)
                }

                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                    state.value = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                        caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                }
            }
            try {
                manager.registerDefaultNetworkCallback(callback)
            } catch (_: Exception) {
                try {
                    val req = NetworkRequest.Builder()
                        .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                        .build()
                    manager.registerNetworkCallback(req, callback)
                } catch (_: Exception) {
                }
            }
            onDispose {
                try {
                    manager.unregisterNetworkCallback(callback)
                } catch (_: Exception) {
                }
            }
        }
        return state
    }
}
