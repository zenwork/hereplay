package com.hereplay.hosting

import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** One hotspot and one server belong to a hosting session. */
data class NetworkDetails(val ssid: String, val passphrase: String, val address: String)
data class HostingDetails(val network: NetworkDetails, val port: Int)

interface LocalNetwork {
    /** Start a local network and return its actual reachable IPv4 address. */
    suspend fun start(): NetworkDetails
    /** Release any acquired or partially acquired resources. Must be safe to repeat. */
    suspend fun stop()
}

interface LocalServer {
    /** Bind only to the supplied network address and return the listening port. */
    suspend fun start(address: String): Int
    /** Close connections and release any partially acquired resources. Safe to repeat. */
    suspend fun stop()
}

/** Serializes lifecycle operations and cleans up in reverse order on failure. */
class HostingCoordinator(private val network: LocalNetwork, private val server: LocalServer) {
    private val mutex = Mutex()
    private var active: HostingDetails? = null

    suspend fun start(): HostingDetails = mutex.withLock {
        active?.let { return@withLock it }
        try {
            val details = network.start()
            val port = server.start(details.address)
            HostingDetails(details, port).also { active = it }
        } catch (failure: Throwable) {
            // Cleanup must still run when a startup coroutine has been cancelled.
            kotlinx.coroutines.withContext(kotlinx.coroutines.NonCancellable) {
                try { server.stop() } catch (cleanup: Throwable) { failure.addSuppressed(cleanup) }
                try { network.stop() } catch (cleanup: Throwable) { failure.addSuppressed(cleanup) }
            }
            throw failure
        }
    }

    suspend fun stop() = mutex.withLock {
        active = null
        kotlinx.coroutines.withContext(kotlinx.coroutines.NonCancellable) {
            var failure: Throwable? = null
            try { server.stop() } catch (error: Throwable) { failure = error }
            try { network.stop() } catch (error: Throwable) {
                if (failure == null) failure = error else failure.addSuppressed(error)
            }
            failure?.let { throw it }
        }
    }
}
