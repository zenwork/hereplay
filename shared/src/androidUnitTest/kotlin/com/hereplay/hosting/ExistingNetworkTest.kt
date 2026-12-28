package com.hereplay.hosting

import kotlinx.coroutines.test.runTest
import org.junit.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class ExistingNetworkTest {
    @Test fun `uses the selected address and does not manage the user's network`() = runTest {
        val selected = NetworkAddress("ap0", "192.168.43.1")
        var lookups = 0
        val network = ExistingNetwork(selected) { lookups++; listOf(selected) }
        val details = network.start()
        assertEquals(selected.address, details.address)
        assertEquals("", details.ssid)
        assertEquals("", details.passphrase)
        network.stop()
        assertEquals(1, lookups)
    }
    @Test fun `rejects a stale or unlisted address`() = runTest {
        val network = ExistingNetwork(NetworkAddress("ap0", "192.168.43.1")) { emptyList() }
        assertFailsWith<IllegalStateException> { network.start() }
    }
}
