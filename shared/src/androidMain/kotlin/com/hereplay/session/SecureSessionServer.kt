package com.hereplay.session

import com.hereplay.hosting.LocalServer
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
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
    val roundScopedActions: Boolean get() = false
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
        private val moves = Channel<Move>(playerCount)
        private val pendingSeats = mutableSetOf<Int>()
        private var offers = List(playerCount) { emptyMap<String, Int>() }
        private var accepting = true
        private var started = !game.usesLobby
        private var revision = 0
        private var failed = false
        private var stopped = false

        private data class Seat(val credential: String, var socket: WebSocket?)
        private data class Move(val seat: Int, val action: String, val revision: Int, val socket: WebSocket?)

        init {
            val tls = HandshakeCertificates.Builder().heldCertificate(identity).build().sslContext()
            setWebSocketFactory(DefaultSSLWebSocketServerFactory(tls))
            setDaemon(true)
            maxPendingConnections = 16
            connectionLostTimeout = 8
            updateOffers()
            scope.launch { for (move in moves) process(move) }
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

        // The bounded queue holds at most one move per seat. Recheck each move when it reaches the game.
        private fun submit(seat: Int, action: String, atRevision: Int, socket: WebSocket? = null) {
            val move = Move(seat, action, atRevision, socket)
            if (!canApply(move) || seat in pendingSeats || (!game.roundScopedActions && pendingSeats.isNotEmpty())) {
                refreshPlayer(move)
                return
            }
            pendingSeats.add(seat)
            if (moves.trySend(move).isFailure) {
                pendingSeats.remove(seat)
                refreshPlayer(move)
            }
        }

        private suspend fun process(move: Move) {
            synchronized(this) {
                if (!canApply(move)) {
                    pendingSeats.remove(move.seat)
                    refreshPlayer(move)
                    return
                }
            }
            try {
                val updated = game.move(move.seat, move.action)
                synchronized(this) {
                    pendingSeats.remove(move.seat)
                    if (stopped) return
                    if (updated == null) refreshPlayer(move)
                    else {
                        check(updated.size == playerCount)
                        screens = updated
                        revise()
                    }
                }
            } catch (_: TimeoutCancellationException) {
                failGame(move.seat)
            } catch (error: CancellationException) {
                throw error
            } catch (_: Exception) {
                failGame(move.seat)
            }
        }

        private fun canApply(move: Move): Boolean {
            if (stopped || failed || !started || (game.usesLobby && !allPlayersConnected()) ||
                move.revision > revision || !assigned(move)) return false
            val firstOffered = offers[move.seat][move.action] ?: return false
            return move.revision >= if (game.roundScopedActions) firstOffered else revision
        }

        private fun assigned(move: Move): Boolean =
            if (move.socket == null) move.seat == 0 else seats[move.seat]?.socket === move.socket && move.socket.isOpen

        private fun refreshPlayer(move: Move) {
            if (stopped || !assigned(move)) return
            if (move.socket == null) publish() else sendScreen(move.socket, move.seat)
        }

        @Synchronized private fun failGame(seat: Int) {
            pendingSeats.remove(seat)
            if (stopped) return
            failed = true
            accepting = false
            revise()
        }

        private fun updateOffers() {
            if (failed || !started || (game.usesLobby && !allPlayersConnected())) {
                offers = List(playerCount) { emptyMap() }
                return
            }
            offers = screens.mapIndexed { seat, screen ->
                val previous = offers[seat]
                val components = screen.getJSONArray("components")
                buildMap {
                    for (index in 0 until components.length()) {
                        val item = components.getJSONObject(index)
                        if (item.optString("type") == "button") {
                            val action = item.getString("action")
                            put(action, previous[action] ?: revision)
                        }
                    }
                }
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
            updateOffers()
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
            moves.cancel()
            scope.cancel()
            work.join()
            stop(1000)
        }
    }
}
