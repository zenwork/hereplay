package com.hereplay.session

import kotlinx.coroutines.runBlocking
import okhttp3.tls.decodeCertificatePem
import okio.ByteString.Companion.decodeBase64
import org.json.JSONObject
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
        val host = SecureCounterServer {}
        host.start("127.0.0.1")
        val fields = host.invitation().split(':')
        val cert = ("-----BEGIN CERTIFICATE-----\n${checkNotNull(fields[6].decodeBase64()).base64()}\n-----END CERTIFICATE-----").decodeCertificatePem()
        val invitation = Invitation(fields[2], fields[3].toInt(), fields[4], fields[5], cert)
        val events = LinkedBlockingQueue<JSONObject>()
        val guest = GuestConnection(invitation, null) { events.add(JSONObject(it)) }
        val impostorCertificate = Invitation(fields[2], fields[3].toInt(), fields[4], fields[5],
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
}
