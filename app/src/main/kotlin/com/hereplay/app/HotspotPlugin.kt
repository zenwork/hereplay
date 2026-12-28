package com.hereplay.app

import android.Manifest
import android.os.Build
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.PermissionState
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.hereplay.app.library.GameLibraryPlugin
import com.hereplay.hosting.AndroidLocalNetwork
import com.hereplay.hosting.ExistingNetwork
import com.hereplay.hosting.HostingCoordinator
import com.hereplay.hosting.NetworkAddress
import com.hereplay.hosting.WifiAddresses
import com.hereplay.session.CounterGame
import com.hereplay.session.SecureSessionServer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeout

@CapacitorPlugin(name = "HotspotPilot", permissions = [
    Permission(alias = "nearby", strings = [Manifest.permission.NEARBY_WIFI_DEVICES]),
    Permission(alias = "location", strings = [Manifest.permission.ACCESS_FINE_LOCATION])
])
class HotspotPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val mutex = Mutex()
    private var coordinator: HostingCoordinator? = null
    private var networkMonitor: Job? = null
    @Volatile private var server: SecureSessionServer? = null
    private val permission: String get() = if (Build.VERSION.SDK_INT >= 33) "nearby" else "location"

    @PluginMethod fun listNetworks(call: PluginCall) {
        try {
            val networks = JSArray()
            WifiAddresses.list().forEach { networks.put(JSObject().put("interfaceName", it.interfaceName).put("address", it.address)) }
            call.resolve(JSObject().put("networks", networks))
        } catch (error: Exception) { call.reject("Could not list local Wi-Fi addresses: ${error.message}") }
    }
    @PluginMethod fun start(call: PluginCall) {
        val mode = call.getString("mode", "existing")
        if (mode != "existing" && mode != "offline") { call.reject("Unknown connection mode."); return }
        if (mode == "offline") {
            if (Build.VERSION.SDK_INT < 26) { call.reject("App-created hotspots require Android 8 or later."); return }
            if (getPermissionState(permission) != PermissionState.GRANTED) {
                requestPermissionForAlias(permission, call, "permissionResult")
                return
            }
        }
        startHosting(call, mode)
    }
    @PermissionCallback fun permissionResult(call: PluginCall) {
        if (getPermissionState(permission) != PermissionState.GRANTED) call.reject("Wi-Fi permission was denied. Enable it in Android app settings to retry. Local play is still available.")
        else startHosting(call, "offline")
    }
    private fun startHosting(call: PluginCall, mode: String) {
        scope.launch {
            try {
                val details = mutex.withLock {
                    check(coordinator == null) { "End the current hosting session first." }
                    val address = call.getString("address")
                    val interfaceName = call.getString("interfaceName")
                    lateinit var current: HostingCoordinator
                    val network = if (mode == "existing") {
                        check(!address.isNullOrBlank() && !interfaceName.isNullOrBlank()) { "Select the hotspot's local address first." }
                        ExistingNetwork(NetworkAddress(interfaceName, address))
                    } else AndroidLocalNetwork(context) {
                        scope.launch {
                            mutex.withLock {
                                if (coordinator === current) {
                                    try { current.stop() } catch (_: Exception) { /* Still notify the UI. */ } finally {
                                        coordinator = null
                                        server = null
                                        notifyListeners("lost", JSObject())
                                    }
                                }
                            }
                        }
                    }
                    val gameId = call.getString("gameId")
                    val game = if (gameId == null) CounterGame() else {
                        val library = bridge.getPlugin("GameLibrary").instance as GameLibraryPlugin
                        val edition = checkNotNull(call.getInt("edition"))
                        val players = checkNotNull(call.getInt("players"))
                        library.prepareHostedGame(gameId, edition, players)
                    }
                    lateinit var session: SecureSessionServer
                    session = SecureSessionServer(game) { state ->
                        scope.launch { if (server === session) notifyListeners("table", JSObject(state)) }
                    }
                    server = session
                    current = HostingCoordinator(network, session)
                    coordinator = current
                    try {
                        val result = withTimeout(20_000) { current.start() }
                        if (mode == "existing") monitorNetwork(current, NetworkAddress(interfaceName!!, address!!))
                        result
                    }
                    catch (error: Throwable) { coordinator = null; server = null; throw error }
                }
                val session = checkNotNull(server) { "The Wi-Fi connection stopped." }
                call.resolve(JSObject().put("ssid", details.network.ssid).put("passphrase", details.network.passphrase)
                    .put("invitation", session.invitation()).put("table", JSObject(session.hostState())))
            } catch (error: TimeoutCancellationException) {
                call.reject("Hotspot startup timed out. Try again.")
            } catch (error: Exception) { call.reject(error.message ?: "Could not start hosting.") }
        }
    }
    @PluginMethod fun act(call: PluginCall) {
        server?.act(call.getString("action").orEmpty(), call.getInt("revision") ?: -1)
        call.resolve()
    }
    @PluginMethod fun begin(call: PluginCall) {
        try {
            checkNotNull(server) { "Open a lobby first." }.begin()
            call.resolve()
        } catch (error: IllegalStateException) { call.reject(error.message ?: "Could not start the game.") }
    }
    @PluginMethod fun approve(call: PluginCall) { server?.approve(call.getString("code").orEmpty()); call.resolve() }
    @PluginMethod fun rejectGuest(call: PluginCall) { server?.reject(call.getString("code").orEmpty()); call.resolve() }
    @PluginMethod fun closeAdmission(call: PluginCall) { server?.closeAdmission(); call.resolve() }
    private fun monitorNetwork(current: HostingCoordinator, address: NetworkAddress) {
        networkMonitor?.cancel()
        networkMonitor = scope.launch {
            while (isActive) {
                delay(2000)
                val available = try { address in WifiAddresses.list() } catch (_: Exception) { false }
                if (!available) {
                    mutex.withLock {
                        if (coordinator === current) {
                            try { current.stop() } catch (_: Exception) { /* Still notify the UI. */ } finally {
                                coordinator = null
                                server = null
                                notifyListeners("lost", JSObject())
                            }
                        }
                    }
                    break
                }
            }
        }
    }
    private suspend fun stopHosting() = mutex.withLock {
        networkMonitor?.cancel()
        networkMonitor = null
        val current = coordinator
        try { current?.stop() } finally { coordinator = null; server = null }
    }
    @PluginMethod fun stop(call: PluginCall) {
        scope.launch { try { stopHosting(); call.resolve() } catch (error: Exception) { call.reject(error.message ?: "Could not stop hosting.") } }
    }
    override fun handleOnDestroy() {
        scope.launch(NonCancellable) { try { stopHosting() } finally { scope.cancel() } }
    }
}
