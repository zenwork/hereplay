package com.hereplay.session

import okhttp3.CertificatePinner
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okhttp3.tls.HandshakeCertificates
import org.json.JSONObject
import java.net.Proxy
import java.util.concurrent.TimeUnit
import javax.net.SocketFactory

/** A client exists only for one scanned invitation. Its trust anchor never leaves this client. */
class GuestConnection internal constructor(
    private val invitation: Invitation,
    private val socketFactory: ((String) -> SocketFactory)?,
    private val onEvent: (String) -> Unit,
) {
    constructor(raw: String, socketFactory: (String) -> SocketFactory, onEvent: (String) -> Unit) :
        this(Invitation.parse(raw.trim()), socketFactory, onEvent)
    private val trust = HandshakeCertificates.Builder().addTrustedCertificate(invitation.certificate).build()
    private val client = OkHttpClient.Builder()
        .sslSocketFactory(trust.sslSocketFactory(), trust.trustManager)
        .certificatePinner(CertificatePinner.Builder()
            .add(invitation.address, CertificatePinner.pin(invitation.certificate)).build())
        .proxy(Proxy.NO_PROXY)
        .followRedirects(false)
        .followSslRedirects(false)
        .connectTimeout(5, TimeUnit.SECONDS)
        .pingInterval(5, TimeUnit.SECONDS)
        .build()
    private var socket: WebSocket? = null
    private var credential: String? = null

    @Synchronized fun connect() {
        if (socket != null) return
        val networkClient = socketFactory?.let { client.newBuilder().socketFactory(it(invitation.address)).build() } ?: client
        socket = networkClient.newWebSocket(Request.Builder().url(invitation.url).build(), listener)
    }

    @Synchronized fun action(id: String, revision: Int): Boolean =
        socket?.send(JSONObject().put("type", "action").put("action", id).put("revision", revision).toString()) == true

    @Synchronized fun suspendConnection() {
        val current = socket
        socket = null
        current?.close(1000, "Leaving view")
    }

    @Synchronized fun leave() {
        socket?.send(JSONObject().put("type", "leave").toString())
        suspendConnection()
        credential = null
        client.connectionPool.evictAll()
        client.dispatcher.executorService.shutdown()
    }

    private val listener = object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) = synchronized(this@GuestConnection) {
            if (socket !== webSocket) return@synchronized
            val join = JSONObject().put("type", "join").put("schema", 1)
            credential?.let { join.put("credential", it) } ?: join.put("token", invitation.token)
            webSocket.send(join.toString())
            Unit
        }

        override fun onMessage(webSocket: WebSocket, text: String) = synchronized(this@GuestConnection) {
            if (socket !== webSocket) return@synchronized
            val message = try { JSONObject(text) } catch (_: Exception) { null }
            if (text.length > 32768 || message == null) {
                webSocket.close(1007, "Invalid data")
                return@synchronized
            }
            when (message.optString("type")) {
                "approved" -> credential = message.optString("credential")
                "pending", "screen" -> onEvent(text)
            }
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
            webSocket.close(1000, null)
        }

        override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
            disconnected(webSocket, if (code == 1008) "The host declined or closed the invitation." else "Disconnected from the host.")
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
            disconnected(webSocket, "Could not connect and verify the host. Check the hotspot and invitation.")
        }
    }

    @Synchronized private fun disconnected(connection: WebSocket, message: String) {
        if (socket !== connection) return
        socket = null
        onEvent(JSONObject().put("type", "disconnected").put("message", message).toString())
    }
}
