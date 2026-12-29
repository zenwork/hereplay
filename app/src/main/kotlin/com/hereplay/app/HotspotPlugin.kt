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
import kotlinx.coroutines.withContext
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
                mutex.withLock {
                    check(coordinator == null) { "Close the current network first." }
                    val resume = call.getBoolean("resume") == true
                    check(resume == (server != null)) {
                        if (resume) "The game has ended." else "End the current hosting session first."
                    }

                    val selected = if (mode == "existing") {
                        val address = checkNotNull(call.getString("address"))
                        val name = checkNotNull(call.getString("interfaceName"))
                        NetworkAddress(name, address)
                    } else null
                    lateinit var current: HostingCoordinator
                    val network = if (selected != null) ExistingNetwork(selected)
                    else AndroidLocalNetwork(context) { scope.launch { loseNetwork(current) } }

                    val session = server ?: prepareGame(call)
                    server = session
                    current = HostingCoordinator(network, session.transport)
                    coordinator = current
                    try {
                        val details = withTimeout(20_000) { current.start() }
                        monitorNetwork(current, selected, details.network.address)
                        call.resolve(JSObject().put("ssid", details.network.ssid)
                            .put("passphrase", details.network.passphrase)
                            .put("invitation", session.invitation()).put("table", JSObject(session.hostState())))
                    } catch (failure: Throwable) {
                        coordinator = null
                        if (!resume) server = null
                        try {
                            withContext(NonCancellable) {
                                try { current.stop() } finally { if (!resume) session.stop() }
                            }
                        } catch (cleanup: Throwable) { failure.addSuppressed(cleanup) }
                        throw failure
                    }
                }
            } catch (error: TimeoutCancellationException) {
                call.reject("Hotspot startup timed out. Try again.")
            } catch (error: Exception) { call.reject(error.message ?: "Could not start hosting.") }
        }
    }
    private suspend fun prepareGame(call: PluginCall): SecureSessionServer {
        val gameId = checkNotNull(call.getString("gameId")) { "Select a game to host." }
        val edition = checkNotNull(call.getInt("edition"))
        val players = checkNotNull(call.getInt("players"))
        val library = bridge.getPlugin("GameLibrary").instance as GameLibraryPlugin
        val game = library.prepareHostedGame(gameId, edition, players)
        lateinit var session: SecureSessionServer
        session = SecureSessionServer(game) { state ->
            scope.launch { if (server === session) notifyListeners("table", JSObject(state)) }
        }
        return session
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
    @PluginMethod fun approve(call: PluginCall) {
        server?.approve(call.getString("code").orEmpty(), call.getBoolean("startWhenReady") == true)
        call.resolve()
    }
    @PluginMethod fun rejectGuest(call: PluginCall) { server?.reject(call.getString("code").orEmpty()); call.resolve() }
    private fun monitorNetwork(current: HostingCoordinator, selected: NetworkAddress?, address: String) {
        networkMonitor?.cancel()
        networkMonitor = scope.launch {
            while (isActive && coordinator === current) {
                delay(2000)
                val networks = try { WifiAddresses.list() } catch (_: Exception) { continue }
                val available = if (selected != null) selected in networks else networks.any { it.address == address }
                if (!available) {
                    loseNetwork(current)
                    break
                }
            }
        }
    }

    private suspend fun loseNetwork(current: HostingCoordinator) = mutex.withLock {
        if (coordinator !== current) return@withLock
        coordinator = null
        try { current.stop() } catch (_: Exception) { /* Still notify the host. */ }
        finally { notifyListeners("lost", JSObject()) }
    }

    private suspend fun stopHosting() = mutex.withLock {
        networkMonitor?.cancel()
        networkMonitor = null
        val current = coordinator
        val session = server
        coordinator = null
        server = null
        try { current?.stop() } finally { session?.stop() }
    }

    @PluginMethod fun stop(call: PluginCall) {
        scope.launch { try { stopHosting(); call.resolve() } catch (error: Exception) { call.reject(error.message ?: "Could not stop hosting.") } }
    }
    override fun handleOnDestroy() {
        scope.launch(NonCancellable) { try { stopHosting() } finally { scope.cancel() } }
    }
}
