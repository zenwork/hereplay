package com.hereplay.hosting

import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class HostingCoordinatorTest {
    private class Network(private val events: MutableList<String>) : LocalNetwork {
        var fail = false
        override suspend fun start(): NetworkDetails {
            events += "network.start"
            if (fail) error("permission denied")
            return NetworkDetails("test", "password", "192.168.50.1")
        }
        override suspend fun stop() { events += "network.stop" }
    }
    private class Server(private val events: MutableList<String>) : LocalServer {
        var fail = false
        override suspend fun start(address: String): Int {
            events += "server.start:$address"
            if (fail) error("bind failed")
            return 8080
        }
        override suspend fun stop() { events += "server.stop" }
    }
    @Test fun `starts once and stops server before network`() = runTest {
        val events = mutableListOf<String>(); val network = Network(events); val server = Server(events)
        val host = HostingCoordinator(network, server)
        assertEquals(8080, host.start().port)
        host.start(); host.stop()
        assertEquals(listOf("network.start", "server.start:192.168.50.1", "server.stop", "network.stop"), events)
    }
    @Test fun `permission denial cleans up and permits retry`() = runTest {
        val events = mutableListOf<String>(); val network = Network(events); val server = Server(events)
        val host = HostingCoordinator(network, server); network.fail = true
        assertFailsWith<IllegalStateException> { host.start() }
        network.fail = false; host.start(); host.stop()
        assertEquals(listOf("network.start", "server.stop", "network.stop", "network.start", "server.start:192.168.50.1", "server.stop", "network.stop"), events)
    }
    @Test fun `server failure releases hotspot and allows retry`() = runTest {
        val events = mutableListOf<String>(); val network = Network(events); val server = Server(events)
        val host = HostingCoordinator(network, server); server.fail = true
        assertFailsWith<IllegalStateException> { host.start() }
        server.fail = false; host.start(); host.stop()
        assertEquals(listOf("network.start", "server.start:192.168.50.1", "server.stop", "network.stop", "network.start", "server.start:192.168.50.1", "server.stop", "network.stop"), events)
    }
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    @Test fun `cancelling a pending network start releases partial resources`() = runTest {
        val events = mutableListOf<String>()
        val pending = CompletableDeferred<NetworkDetails>()
        val network = object : LocalNetwork {
            override suspend fun start(): NetworkDetails { events += "network.start"; return pending.await() }
            override suspend fun stop() { events += "network.stop" }
        }
        val host = HostingCoordinator(network, Server(events))
        val job = launch { host.start() }
        runCurrent()
        job.cancelAndJoin()
        assertEquals(listOf("network.start", "server.stop", "network.stop"), events)
    }
    @Test fun `network is released even if server shutdown fails`() = runTest {
        val events = mutableListOf<String>()
        val server = object : LocalServer {
            override suspend fun start(address: String): Int = 8080
            override suspend fun stop() { events += "server.stop"; error("shutdown failed") }
        }
        val host = HostingCoordinator(Network(events), server)
        host.start()
        assertFailsWith<IllegalStateException> { host.stop() }
        assertEquals(listOf("network.start", "server.stop", "network.stop"), events)
    }
}
