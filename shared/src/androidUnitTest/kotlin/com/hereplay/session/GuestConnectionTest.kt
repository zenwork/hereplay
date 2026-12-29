package com.hereplay.session

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.tls.decodeCertificatePem
import okio.ByteString.Companion.decodeBase64
import org.json.JSONObject
import java.net.InetSocketAddress
import java.net.ServerSocket
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit.SECONDS
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFails
import kotlin.test.assertNull

class GuestConnectionTest {
    @Test fun invitationAcceptsLocalAddressAndRejectsPublicOrMalformedAddresses() {
        val cert = sessionCertificate("192.168.10.1").certificate
        assertEquals(listOf("1.3.6.1.5.5.7.3.1"), cert.extendedKeyUsage)
        val invitation = Invitation("192.168.10.1", 4174, secret(12), secret(), cert)
        assertEquals(invitation.encode(), Invitation.parse(invitation.encode()).encode())
        for (address in listOf("example.com", "8.8.8.8", "127.0.0.1", "192.168.01.1", "192.168.999.1")) {
            assertFails { Invitation.parse(invitation.encode().replaceFirst("192.168.10.1", address)) }
        }
    }

    @Test fun encryptedSeatRequiresApprovalAndReconnectKeepsItsIdentity() = runBlocking {
        val host = SecureSessionServer(CounterGame()) {}
        host.start("127.0.0.1")
        val invitation = testInvitation(host.invitation())
        val events = LinkedBlockingQueue<JSONObject>()
        val guest = GuestConnection(invitation, null) { events.add(JSONObject(it)) }
        val impostorCertificate = Invitation(invitation.address, invitation.port, invitation.session, invitation.token,
            sessionCertificate("127.0.0.1").certificate)
        val wrongKey = GuestConnection(impostorCertificate, null) { events.add(JSONObject(it)) }
        try {
            wrongKey.connect()
            assertEquals("disconnected", events.poll(5, SECONDS)?.getString("type"))
            assertEquals(0, JSONObject(host.hostState()).getJSONArray("pending").length())
            guest.connect()
            val request = checkNotNull(events.poll(5, SECONDS))
            assertEquals("pending", request.getString("type"))
            assertNull(events.poll(100, java.util.concurrent.TimeUnit.MILLISECONDS))
            host.approve(request.getString("code"))
            val first = checkNotNull(events.poll(5, SECONDS))
            assertEquals("screen", first.getString("type"))
            assertEquals("You are Player 2", first.getJSONObject("screen").getJSONArray("components").getJSONObject(1).getString("text"))
            guest.action("increment", first.getInt("revision"))
            assertEquals(1, events.poll(5, SECONDS)?.getInt("revision"))
            guest.suspendConnection()
            host.closeAdmission()
            // Let the server process the graceful close before the new socket starts.
            val deadline = System.nanoTime() + SECONDS.toNanos(3)
            var resumed: JSONObject? = null
            while (resumed == null && System.nanoTime() < deadline) {
                guest.connect()
                resumed = events.poll(1, SECONDS)?.takeIf { it.getString("type") == "screen" }
            }
            assertEquals(1, resumed?.getInt("revision"))
        } finally {
            wrongKey.leave()
            guest.leave()
            host.stop()
        }
    }
    @Test fun hostedGameOnlyAcceptsTheCurrentSeatsActionAndSendsOneView() = runBlocking {
        val game = object : SessionGame {
            override val title = "Test match"
            override val usesLobby = true
            private var active = 0
            override val initialScreens = views()

            private fun views() = List(2) { seat ->
                val screen = seatMessage(title, seat + 1, "Only seat $seat sees this")
                if (active == seat) screen.getJSONArray("components")
                    .put(JSONObject().put("type", "button").put("label", "Roll").put("action", "roll"))
                screen
            }

            override suspend fun move(seat: Int, action: String): List<JSONObject>? {
                check(seat == active && action == "roll")
                active = 1 - active
                return views()
            }
        }
        val host = SecureSessionServer(game) {}
        host.start("127.0.0.1")
        val invitation = testInvitation(host.invitation())
        val events = LinkedBlockingQueue<JSONObject>()
        val guest = GuestConnection(invitation, null) { events.add(JSONObject(it)) }
        fun awaitMessage() = checkNotNull(events.poll(5, SECONDS))
        try {
            assertFailsWith<IllegalStateException> { host.begin() }
            guest.connect()
            host.approve(awaitMessage().getString("code"))
            val lobby = awaitMessage()
            assertTrue(lobby.toString().contains("Waiting for the host"))
            assertFalse(lobby.toString().contains("Only seat"))
            host.begin()
            val first = awaitMessage()
            assertTrue(first.toString().contains("Only seat 1"))
            assertFalse(first.toString().contains("Only seat 0"))
            assertFalse(first.toString().contains("button"))

            guest.action("roll", first.getInt("revision"))
            assertEquals(first.getInt("revision"), awaitMessage().getInt("revision"))

            host.act("roll", first.getInt("revision"))
            val turn = awaitMessage()
            assertTrue(turn.toString().contains("button"))
            guest.action("roll", first.getInt("revision"))
            assertEquals(turn.getInt("revision"), awaitMessage().getInt("revision"))
            guest.action("roll", turn.getInt("revision"))
            val next = awaitMessage()
            assertEquals(turn.getInt("revision") + 1, next.getInt("revision"))
            assertFalse(next.toString().contains("button"))
            assertTrue(JSONObject(host.hostState()).getJSONObject("screen").toString().contains("button"))
        } finally {
            guest.leave()
            host.stop()
        }
    }

    @Test fun simultaneousChoicesSurviveOneInFlightMoveWithoutLeakingValues() = runBlocking {
        val inFlight = CompletableDeferred<Unit>()
        val continueMove = CompletableDeferred<Unit>()
        val game = object : SessionGame {
            override val title = "Private choice test"
            override val usesLobby = true
            override val roundScopedActions = true
            private val choices = arrayOfNulls<Int>(2)
            override val initialScreens = views()

            private fun views() = List(2) { seat ->
                val detail = if (choices.all { it != null }) {
                    "Reveal: ${choices.joinToString()}"
                } else if (choices[seat] == null) {
                    if (choices[1 - seat] == null) "Choose a card" else "The other player submitted"
                } else "Your choice is locked"
                val screen = seatMessage(title, seat + 1, detail)
                if (choices[seat] == null) screen.getJSONArray("components")
                    .put(JSONObject().put("type", "button").put("label", "Commit")
                        .put("action", if (seat == 0) "bid-1-3" else "bid-1-5"))
                screen
            }

            override suspend fun move(seat: Int, action: String): List<JSONObject>? {
                check(action == if (seat == 0) "bid-1-3" else "bid-1-5")
                check(choices[seat] == null)
                if (seat == 0) {
                    inFlight.complete(Unit)
                    continueMove.await()
                }
                choices[seat] = if (seat == 0) 3 else 5
                return views()
            }
        }
        val host = SecureSessionServer(game) {}
        host.start("127.0.0.1")
        val events = LinkedBlockingQueue<JSONObject>()
        val guest = GuestConnection(testInvitation(host.invitation()), null) { events.add(JSONObject(it)) }
        fun awaitMessage() = checkNotNull(events.poll(5, SECONDS))
        try {
            guest.connect()
            val code = awaitMessage().getString("code")
            host.approve("invalid", startWhenReady = true)
            assertFalse(JSONObject(host.hostState()).getBoolean("started"))
            host.approve(code, startWhenReady = true)
            val openingRevision = awaitMessage().getInt("revision")
            assertTrue(JSONObject(host.hostState()).getBoolean("started"))
            host.act("bid-1-3", openingRevision)
            withTimeout(5000) { inFlight.await() }
            guest.action("bid-1-5", openingRevision)
            // Whether this packet arrives before or after the first move completes,
            // it was offered at this revision to the guest in the same round.
            continueMove.complete(Unit)
            val waiting = awaitMessage().toString()
            assertTrue(waiting.contains("The other player submitted"))
            assertFalse(waiting.contains("Reveal:"))
            val revealed = awaitMessage()
            assertTrue(revealed.toString().contains("Reveal: 3, 5"))
            guest.action("bid-1-5", openingRevision)
            assertEquals(revealed.getInt("revision"), awaitMessage().getInt("revision"))
        } finally {
            continueMove.complete(Unit)
            guest.leave()
            host.stop()
        }
    }

    @Test fun networkLossPreservesTheMatchAndSeatsEvenWhenTheEndpointChanges() = runBlocking {
        var moves = 0
        var closes = 0
        val address = "127.0.0.1"
        val game = object : SessionGame {
            override val title = "Recovery test"
            override val usesLobby = true
            override val initialScreens = views()

            private fun views() = List(2) { seat ->
                seatMessage(title, seat + 1, "Moves played: $moves").also { screen ->
                    screen.getJSONArray("components").put(JSONObject()
                        .put("type", "button").put("label", "Play").put("action", "play"))
                }
            }

            override suspend fun move(seat: Int, action: String): List<JSONObject> {
                moves++
                return views()
            }

            override suspend fun close() { closes++ }
        }
        val host = SecureSessionServer(game) {}
        val port = host.transport.start(address)
        val original = testInvitation(host.invitation())
        val events = LinkedBlockingQueue<JSONObject>()
        val guest = GuestConnection(original, null) { events.add(JSONObject(it)) }
        fun awaitMessage() = checkNotNull(events.poll(5, SECONDS))
        try {
            guest.connect()
            host.approve(awaitMessage().getString("code"), startWhenReady = true)
            guest.action("play", awaitMessage().getInt("revision"))
            assertTrue(awaitMessage().toString().contains("Moves played: 1"))

            host.transport.stop()
            assertEquals("disconnected", awaitMessage().getString("type"))
            val paused = JSONObject(host.hostState())
            assertTrue(paused.getBoolean("started"))
            assertEquals(1, paused.getInt("connected"))
            assertFalse(paused.getJSONObject("screen").toString().contains("button"))
            assertEquals(0, closes)

            assertEquals(port, host.transport.start(address))
            guest.connect()
            assertTrue(awaitMessage().toString().contains("Moves played: 1"))

            host.transport.stop()
            assertEquals("disconnected", awaitMessage().getString("type"))
            ServerSocket().use { occupied ->
                occupied.reuseAddress = true
                occupied.bind(InetSocketAddress(address, port))
                assertTrue(host.transport.start(address) != port)
            }
            val updated = testInvitation(host.invitation())
            val unrelated = Invitation(updated.address, updated.port, updated.session, updated.token,
                sessionCertificate(address).certificate)
            assertFailsWith<IllegalStateException> { guest.reconnectAt(unrelated) }
            guest.reconnectAt(updated)
            val resumed = awaitMessage()
            assertEquals("screen", resumed.getString("type"))
            assertTrue(resumed.toString().contains("You are Player 2"))
            assertTrue(resumed.toString().contains("Moves played: 1"))
            guest.action("play", resumed.getInt("revision"))
            assertTrue(awaitMessage().toString().contains("Moves played: 2"))
        } finally {
            guest.leave()
            host.stop()
        }
        assertEquals(1, closes)
    }

    private fun testInvitation(encoded: String): Invitation {
        val fields = encoded.split(':')
        val pem = "-----BEGIN CERTIFICATE-----\n${checkNotNull(fields[6].decodeBase64()).base64()}\n-----END CERTIFICATE-----"
        return Invitation(fields[2], fields[3].toInt(), fields[4], fields[5], pem.decodeCertificatePem())
    }

}
