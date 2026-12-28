package com.hereplay.session

import com.hereplay.hosting.LocalServer
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.tls.HandshakeCertificates
import org.java_websocket.WebSocket
import org.java_websocket.drafts.Draft_6455
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.server.DefaultSSLWebSocketServerFactory
import org.java_websocket.server.WebSocketServer
import org.json.JSONArray
import org.json.JSONObject
import java.net.InetSocketAddress
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

class SecureCounterServer(private val onChange: (String) -> Unit) : LocalServer {
    @Volatile private var server: Session? = null

    override suspend fun start(address: String): Int = withContext(Dispatchers.IO) {
        val session = Session(address, onChange)
        server = session
        session.start()
        session.ready.await()
        session.port
    }

    fun invitation(): String = checkNotNull(server).invitation()
    fun hostState(): String = checkNotNull(server).hostState()
    fun increment() { server?.increment() }
    fun approve(code: String) { server?.approve(code) }
    fun reject(code: String) { server?.reject(code) }
    fun closeAdmission() { server?.closeAdmission() }

    override suspend fun stop(): Unit = withContext(Dispatchers.IO) {
        val current = server
        server = null
        current?.stop(1000)
    }

    private class Session(private val address: String, private val onChange: (String) -> Unit) :
        WebSocketServer(InetSocketAddress(address, 0), 2, listOf(Draft_6455(emptyList(), 4096))) {
        val ready = CompletableDeferred<Unit>()
        private val identity = sessionCertificate(address)
        private val sessionId = secret(12)
        private val invitationToken = secret()
        private val expires = System.nanoTime() + TimeUnit.MINUTES.toNanos(5)
        private val peers = mutableMapOf<WebSocket, String?>()
        private val seats = mutableMapOf<Int, Seat>()
        private var accepting = true
        private var counter = 0
        private var revision = 0

        private data class Seat(val credential: String, var socket: WebSocket?)

        init {
            val tls = HandshakeCertificates.Builder().heldCertificate(identity).build().sslContext()
            setWebSocketFactory(DefaultSSLWebSocketServerFactory(tls))
            setDaemon(true)
            maxPendingConnections = 16
            connectionLostTimeout = 8
        }

        override fun onStart() { ready.complete(Unit) }
        override fun onError(socket: WebSocket?, error: Exception) {
            if (!ready.isCompleted) ready.completeExceptionally(error)
            socket?.close(1011)
        }

        fun invitation() = Invitation(address, port, sessionId, invitationToken, identity.certificate).encode()

        @Synchronized fun hostState(): String = JSONObject()
            .put("value", counter)
            .put("accepting", accepting)
            .put("pending", JSONArray(peers.values.filterNotNull()))
            .toString()

        @Synchronized fun increment() {
            if (counter == Int.MAX_VALUE) return
            counter++
            revision++
            seats.forEach { (seat, connection) -> connection.socket?.let { sendScreen(it, seat) } }
            publish()
        }

        @Synchronized fun approve(code: String) {
            val socket = peers.entries.firstOrNull { it.value == code }?.key ?: return
            val seat = (2..10).firstOrNull { it !in seats } ?: return
            val connection = Seat(secret(), socket)
            seats[seat] = connection
            peers[socket] = null
            reply(socket, JSONObject().put("type", "approved").put("credential", connection.credential))
            sendScreen(socket, seat)
            publish()
        }

        @Synchronized fun reject(code: String) {
            val socket = peers.entries.firstOrNull { it.value == code }?.key ?: return
            peers[socket] = null
            socket.close(1008)
            publish()
        }

        @Synchronized fun closeAdmission() {
            accepting = false
            publish()
        }

        @Synchronized override fun onOpen(socket: WebSocket, handshake: ClientHandshake) {
            if (handshake.resourceDescriptor != "/session/$sessionId" || peers.size >= 16) socket.close(1008)
            else peers[socket] = null
        }

        @Synchronized override fun onClose(socket: WebSocket, code: Int, reason: String, remote: Boolean) {
            peers.remove(socket)
            seats.values.filter { it.socket === socket }.forEach { it.socket = null }
            publish()
        }

        override fun onMessage(socket: WebSocket, data: ByteBuffer) { socket.close(1003) }

        @Synchronized override fun onMessage(socket: WebSocket, text: String) {
            if (socket !in peers) return
            val message = try { JSONObject(text) } catch (_: Exception) { socket.close(1007); return }
            val currentSeat = seats.entries.firstOrNull { it.value.socket === socket }?.key
            when {
                currentSeat != null && message.optString("type") == "leave" -> {
                    seats.remove(currentSeat)
                    socket.close(1000)
                }
                currentSeat != null && message.optString("type") == "action" -> {
                    if (message.optString("action") == "increment" && message.optInt("revision", -1) == revision) increment()
                    else sendScreen(socket, currentSeat)
                }
                currentSeat != null || peers[socket] != null || message.optString("type") != "join" ||
                    message.optInt("schema") != 1 -> socket.close(1008)
                message.has("credential") -> resume(socket, message.optString("credential"))
                else -> requestSeat(socket, message.optString("token"))
            }
        }

        private fun resume(socket: WebSocket, credential: String) {
            val seat = seats.entries.firstOrNull { matches(it.value.credential, credential) }
            if (seat == null || seat.value.socket != null) {
                socket.close(1008)
                return
            }
            seat.value.socket = socket
            sendScreen(socket, seat.key)
        }

        private fun requestSeat(socket: WebSocket, token: String) {
            if (!accepting || System.nanoTime() - expires >= 0 || !matches(invitationToken, token) ||
                seats.size + peers.values.count { it != null } >= 9) {
                socket.close(1008)
                return
            }
            val code = generateSequence { secret(3) }.first { it !in peers.values }
            peers[socket] = code
            reply(socket, JSONObject().put("type", "pending").put("code", code))
            publish()
        }

        private fun matches(expected: String, supplied: String) =
            MessageDigest.isEqual(expected.toByteArray(), supplied.toByteArray())

        private fun publish() = onChange(hostState())

        private fun sendScreen(socket: WebSocket, seat: Int) {
            val components = JSONArray()
                .put(JSONObject().put("type", "heading").put("text", "Connection test"))
                .put(JSONObject().put("type", "text").put("text", "You are Player $seat"))
                .put(JSONObject().put("type", "score").put("label", "Counter").put("value", counter))
                .put(JSONObject().put("type", "button").put("label", "Add one").put("action", "increment"))
            reply(socket, JSONObject().put("type", "screen").put("revision", revision)
                .put("screen", JSONObject().put("schema", 1).put("components", components)))
        }

        private fun reply(socket: WebSocket, message: JSONObject) {
            if (!socket.isOpen) return
            try { socket.send(message.toString()) } catch (_: org.java_websocket.exceptions.WebsocketNotConnectedException) {}
        }
    }
}
