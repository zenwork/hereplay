package com.hereplay.hosting

import android.content.Context
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/** Local-only hotspot. No network address is assumed. */
class AndroidLocalNetwork(context: Context, private val onLost: () -> Unit) : LocalNetwork {
    private val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
    private var reservation: WifiManager.LocalOnlyHotspotReservation? = null
    private var closing = false
    private var generation = 0

    override suspend fun start(): NetworkDetails {
        check(Build.VERSION.SDK_INT >= 26) { "Local-only hotspots require Android 8 or later." }
        closing = false
        val token = ++generation
        val before = addresses()
        val acquired = suspendCancellableCoroutine { continuation ->
            val callback = object : WifiManager.LocalOnlyHotspotCallback() {
                override fun onStarted(value: WifiManager.LocalOnlyHotspotReservation) {
                    if (token != generation || !continuation.isActive) { value.close(); return }
                    reservation = value
                    continuation.resume(value)
                }
                override fun onFailed(reason: Int) {
                    if (token != generation) return
                    if (continuation.isActive) continuation.resumeWithException(IllegalStateException("Hotspot could not start (Android error $reason)."))
                    else if (!closing) onLost()
                }
                override fun onStopped() {
                    if (token != generation) return
                    if (continuation.isActive) continuation.resumeWithException(IllegalStateException("Hotspot stopped before it was ready."))
                    else if (!closing) onLost()
                }
            }
            try { wifi.startLocalOnlyHotspot(callback, Handler(Looper.getMainLooper())) }
            catch (error: Exception) { if (continuation.isActive) continuation.resumeWithException(error) }
            continuation.invokeOnCancellation { reservation?.close(); reservation = null }
        }
        @Suppress("DEPRECATION")
        val ssid = if (Build.VERSION.SDK_INT >= 30) acquired.softApConfiguration?.ssid else acquired.wifiConfiguration?.SSID
        @Suppress("DEPRECATION")
        val passphrase = if (Build.VERSION.SDK_INT >= 30) acquired.softApConfiguration?.passphrase else acquired.wifiConfiguration?.preSharedKey
        check(!ssid.isNullOrBlank() && !passphrase.isNullOrBlank()) { "Android did not provide hotspot credentials." }
        val address = withContext(Dispatchers.IO) {
            var found: String? = null
            repeat(30) {
                if (found == null) {
                    val candidates = addresses() - before
                    if (candidates.size == 1) found = candidates.single()
                    if (found == null) delay(200)
                }
            }
            found
        }
        check(address != null) { "Could not identify a unique hotspot address on this phone." }
        fun unquoteLegacy(value: String): String =
            if (Build.VERSION.SDK_INT < 30 && value.length >= 2 && value.first() == '"' && value.last() == '"') value.substring(1, value.length - 1) else value
        return NetworkDetails(unquoteLegacy(ssid), unquoteLegacy(passphrase), address)
    }

    override suspend fun stop() {
        closing = true
        generation++
        reservation?.close()
        reservation = null
    }

    private fun addresses(): Set<String> = WifiAddresses.list().map { it.address }.toSet()
}
