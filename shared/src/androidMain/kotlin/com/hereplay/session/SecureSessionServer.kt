package com.hereplay.session

import com.hereplay.hosting.LocalServer
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.tls.HandshakeCertificates
import org.java_websocket.WebSocket
import org.java_websocket.drafts.Draft_6455
import org.java_websocket.exceptions.WebsocketNotConnectedException
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.server.DefaultSSLWebSocketServerFactory
import org.java_websocket.server.WebSocketServer
import org.json.JSONArray
import org.json.JSONObject
import java.net.InetSocketAddress
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

/** Each entry is the view assigned to that seat, starting with the host at index zero. */
interface SessionGame {
    val title: String
    val initialScreens: List<JSONObject>
    val usesLobby: Boolean
    suspend fun move(seat: Int, action: String): List<JSONObject>?
    suspend fun close() {}
}

fun seatMessage(title: String, player: Int, message: String): JSONObject = JSONObject()
    .put("schema", 1)
    .put("components", JSONArray()
        .put(JSONObject().put("type", "heading").put("text", title))
        .put(JSONObject().put("type", "text").put("text", "You are Player $player"))
        .put(JSONObject().put("type", "text").put("text", message)))

class CounterGame : SessionGame {
    override val title = "Connection test"
    override val usesLobby = false
    override val initialScreens get() = screens()
    private var value = 0

    override suspend fun move(seat: Int, action: String): List<JSONObject>? {
        if (action != "increment" || value == Int.MAX_VALUE) return null
        value++
        return screens()
    }

    private fun screens() = List(10) { seat ->
        JSONObject().put("schema", 1).put("components", JSONArray()
            .put(JSONObject().put("type", "heading").put("text", title))
            .put(JSONObject().put("type", "text").put("text", "You are Player ${seat + 1}"))
            .put(JSONObject().put("type", "score").put("label", "Counter").put("value", value))
            .put(JSONObject().put("type", "button").put("label", "Add one").put("action", "increment")))
    }
}

class SecureSessionServer(
    private val game: SessionGame,
    private val onChange: (String) -> Unit,
) : LocalServer {
    @Volatile private var server: Session? = null

    override suspend fun start(address: String): Int = withContext(Dispatchers.IO) {
        val session = Session(address, game, onChange)
        server = session
        session.start()
        session.ready.await()
        session.port
    }

    fun invitation(): String = checkNotNull(server).invitation()
    fun hostState(): String = checkNotNull(server).hostState()
    fun act(action: String, revision: Int) { server?.hostAction(action, revision) }
    fun begin() { checkNotNull(server).begin() }
    fun approve(code: String) { server?.approve(code) }
    fun reject(code: String) { server?.reject(code) }
    fun closeAdmission() { server?.closeAdmission() }

    override suspend fun stop(): Unit = withContext(Dispatchers.IO) {
        val active = server
        server = null
        try { active?.shutdown() } finally { game.close() }
    }

    private class Session(
        private val address: String,
        private val game: SessionGame,
        private val onChange: (String) -> Unit,
    ) : WebSocketServer(InetSocketAddress(address, 0), 2, listOf(Draft_6455(emptyList(), 4096))) {
        val ready = CompletableDeferred<Unit>()
        private val identity = sessionCertificate(address)
        private val sessionId = secret(12)
        private val invitationToken = secret()
        private val expires = System.nanoTime() + TimeUnit.MINUTES.toNanos(5)
        private val peers = mutableMapOf<WebSocket, String?>()
        private val seats = mutableMapOf<Int, Seat>()
        private val work = SupervisorJob()
        private val scope = CoroutineScope(work + Dispatchers.Default)
        private var screens = game.initialScreens.also { require(it.size in 2..10) }
        private val playerCount = screens.size
        private var accepting = true
        private var started = !game.usesLobby
        private var revision = 0
        private var moving = false
        private var failed = false
        private var stopped = false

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
            .put("accepting", accepting)
            .put("started", started)
            .put("pending", JSONArray(peers.values.filterNotNull()))
            .put("players", playerCount)
            .put("connected", 1 + connectedGuests())
            .put("screen", screenFor(0))
            .put("revision", revision)
            .toString()

        @Synchronized fun hostAction(action: String, atRevision: Int) {
            submit(0, action, atRevision)
        }

        @Synchronized fun begin() {
            check(game.usesLobby && !started && !stopped) { "The game has already started." }
            check(allPlayersConnected()) { "Approve every player before starting the game." }
            started = true
            accepting = false
            revise()
        }

        @Synchronized fun approve(code: String) {
            if (stopped || (game.usesLobby && started)) return
            val socket = peers.entries.firstOrNull { it.value == code }?.key ?: return
            if (!socket.isOpen) return
            val seat = (1 until playerCount).firstOrNull { it !in seats } ?: return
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
            if (stopped || failed || handshake.resourceDescriptor != "/session/$sessionId" || peers.size >= 16) socket.close(1008)
            else peers[socket] = null
        }

        @Synchronized override fun onClose(socket: WebSocket, code: Int, reason: String, remote: Boolean) {
            peers.remove(socket)
            val seat = seats.values.firstOrNull { it.socket === socket }
            seat?.socket = null
            if (seat != null && game.usesLobby && started) revise() else publish()
        }

        override fun onMessage(socket: WebSocket, data: ByteBuffer) { socket.close(1003) }

        @Synchronized override fun onMessage(socket: WebSocket, text: String) {
            if (stopped || failed || socket !in peers) return
            val message = try { JSONObject(text) } catch (_: Exception) { socket.close(1007); return }
            val currentSeat = seats.entries.firstOrNull { it.value.socket === socket }?.key
            when {
                currentSeat != null && message.optString("type") == "leave" -> {
                    // A seat from a live game stays reserved for that player.
                    if (!game.usesLobby || !started) seats.remove(currentSeat)
                    socket.close(1000)
                }
                currentSeat != null && message.optString("type") == "action" ->
                    submit(currentSeat, message.optString("action"), message.optInt("revision", -1), socket)
                currentSeat != null || peers[socket] != null || message.optString("type") != "join" ||
                    message.optInt("schema") != 1 -> socket.close(1008)
                message.has("credential") -> resume(socket, message.optString("credential"))
                else -> requestSeat(socket, message.optString("token"))
            }
        }

        // Admission and revision checks run under the same lock as seat assignment. Game
        // evaluation runs outside that lock. There is at most one action in flight.
        private fun submit(seat: Int, action: String, atRevision: Int, socket: WebSocket? = null) {
            if (stopped || failed) return
            if (moving || revision != atRevision || !started || (game.usesLobby && !allPlayersConnected()) ||
                !allowed(screens[seat], action)) {
                if (socket != null) sendScreen(socket, seat) else publish()
                return
            }
            moving = true
            scope.launch {
                try {
                    val updated = game.move(seat, action)
                    synchronized(this@Session) {
                        if (stopped) return@synchronized
                        moving = false
                        if (updated == null) {
                            if (socket != null) sendScreen(socket, seat) else publish()
                        } else {
                            check(updated.size == playerCount)
                            screens = updated
                            revise()
                        }
                    }
                } catch (_: TimeoutCancellationException) {
                    failGame()
                } catch (error: CancellationException) {
                    throw error
                } catch (_: Exception) {
                    failGame()
                }
            }
        }

        @Synchronized private fun failGame() {
            if (stopped) return
            moving = false
            failed = true
            accepting = false
            revise()
        }

        private fun allowed(screen: JSONObject, action: String): Boolean {
            if (action.isEmpty()) return false
            val components = screen.getJSONArray("components")
            return (0 until components.length()).any {
                val item = components.getJSONObject(it)
                item.optString("type") == "button" && item.optString("action") == action
            }
        }

        private fun resume(socket: WebSocket, credential: String) {
            val seat = seats.entries.firstOrNull { matches(it.value.credential, credential) }
            if (seat == null || seat.value.socket != null) {
                socket.close(1008)
                return
            }
            seat.value.socket = socket
            if (game.usesLobby && started) revise()
            else {
                sendScreen(socket, seat.key)
                publish()
            }
        }

        private fun requestSeat(socket: WebSocket, token: String) {
            if (!accepting || System.nanoTime() - expires >= 0 || !matches(invitationToken, token) ||
                seats.size + peers.values.count { it != null } >= playerCount - 1) {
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

        private fun connectedGuests() = seats.values.count { it.socket?.isOpen == true }
        private fun allPlayersConnected() = connectedGuests() == playerCount - 1

        private fun revise() {
            revision++
            seats.forEach { (seat, connection) -> connection.socket?.let { sendScreen(it, seat) } }
            publish()
        }

        private fun publish() { if (!stopped) onChange(hostState()) }

        private fun screenFor(seat: Int): JSONObject = when {
            failed -> seatMessage(game.title, seat + 1, "The game stopped. End this session and start a new game.")
            !started -> seatMessage(game.title, seat + 1, "Waiting for the host to start the game.")
            game.usesLobby && !allPlayersConnected() -> seatMessage(game.title, seat + 1, "Waiting for the other players to reconnect.")
            else -> screens[seat]
        }

        private fun sendScreen(socket: WebSocket, seat: Int) {
            reply(socket, JSONObject().put("type", "screen").put("revision", revision).put("screen", screenFor(seat)))
        }

        private fun reply(socket: WebSocket, message: JSONObject) {
            if (!socket.isOpen) return
            try { socket.send(message.toString()) } catch (_: WebsocketNotConnectedException) {}
        }

        suspend fun shutdown() {
            synchronized(this) { stopped = true }
            scope.cancel()
            work.join()
            stop(1000)
        }
    }
}
