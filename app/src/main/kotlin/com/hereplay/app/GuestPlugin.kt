package com.hereplay.app

import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.hereplay.session.GuestConnection
import com.journeyapps.barcodescanner.ScanIntentResult
import com.journeyapps.barcodescanner.ScanOptions
import java.net.InetAddress
import javax.net.SocketFactory

@CapacitorPlugin(name = "GuestSession")
class GuestPlugin : Plugin() {
    private var client: GuestConnection? = null
    private var generation = 0

    @PluginMethod fun scan(call: PluginCall) {
        val options = ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE)
            .setPrompt("Scan the host's here-play invitation").setBeepEnabled(false)
        startActivityForResult(call, options.createScanIntent(context), "scanResult")
    }

    @ActivityCallback fun scanResult(call: PluginCall?, result: ActivityResult) {
        val invitation = ScanIntentResult.parseActivityResult(result.resultCode, result.data).contents
        if (invitation == null) call?.resolve()
        else call?.resolve(JSObject().put("invitation", invitation))
    }

    @PluginMethod fun join(call: PluginCall) = onMain {
        try {
            clear()
            val request = generation
            client = GuestConnection(call.getString("invitation").orEmpty(), ::wifiSocket) { event ->
                onMain { if (request == generation) notifyListeners("guest", JSObject(event)) }
            }
            client?.connect()
            call.resolve()
        } catch (error: IllegalStateException) {
            clear()
            call.reject(error.message ?: "Connect to the host’s Wi-Fi hotspot.")
        } catch (_: Exception) {
            clear()
            call.reject("Invalid or expired here-play invitation.")
        }
    }

    @PluginMethod fun reconnect(call: PluginCall) = onMain {
        val connection = client
        if (connection == null) call.reject("Scan a new invitation.")
        else try {
            val updated = call.getString("invitation")
            if (updated == null) connection.connect() else connection.reconnectAt(updated)
            call.resolve()
        } catch (error: Exception) {
            call.reject(error.message ?: "Connect to the host’s Wi-Fi hotspot.")
        }
    }

    @PluginMethod fun action(call: PluginCall) = onMain {
        val id = call.getString("action").orEmpty()
        val revision = call.getInt("revision") ?: -1
        if (client?.action(id, revision) == true) call.resolve()
        else call.reject("Reconnect to the host.")
    }

    @PluginMethod fun leave(call: PluginCall) = onMain { clear(); call.resolve() }

    override fun handleOnPause() {
        val connection = client ?: return
        connection.suspendConnection()
        notifyListeners("guest", JSObject().put("type", "disconnected").put("message", "Reconnect to see your seat."))
    }

    override fun handleOnDestroy() = clear()

    @Suppress("DEPRECATION")
    private fun wifiSocket(address: String): SocketFactory {
        val manager = context.getSystemService(ConnectivityManager::class.java)
        val destination = InetAddress.getByName(address)
        val wifi = manager.allNetworks.firstOrNull { network ->
            manager.getNetworkCapabilities(network)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true &&
                manager.getLinkProperties(network)?.routes?.any { !it.isDefaultRoute && it.matches(destination) } == true
        }
        return checkNotNull(wifi) { "Join the host’s Wi-Fi hotspot and try again." }.socketFactory
    }

    private fun onMain(action: () -> Unit) { activity.runOnUiThread(action) }

    private fun clear() {
        generation++
        client?.leave()
        client = null
    }
}
