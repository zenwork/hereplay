package com.hereplay.hosting

import android.content.Context
import fi.iki.elonen.NanoHTTPD
import fi.iki.elonen.NanoWSD
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException

/** Synthetic counter only. It does not serve the host UI, game rules or private data. */
class CounterServer(private val context: Context, private val onCounter: (Int) -> Unit) : LocalServer {
    private var server: WebServer? = null
    override suspend fun start(address: String): Int = withContext(Dispatchers.IO) {
        val html = context.assets.open("public/hotspot/index.html").bufferedReader().use { it.readText() }
        val created = WebServer(address, html, onCounter)
        server = created
        created.start(0, false)
        created.listeningPort
    }
    fun increment() { server?.increment() }
    override suspend fun stop() = withContext(Dispatchers.IO) { server?.shutdown(); server = null }

    internal class WebServer(address: String, private val html: String, private val onCounter: (Int) -> Unit) : NanoWSD(address, 0) {
        private val sockets = mutableSetOf<WebSocket>()
        private var counter = 0
        @Synchronized fun increment() { counter++; broadcast() }
        @Synchronized private fun broadcast() {
            onCounter(counter)
            sockets.toList().forEach { try { it.send(counter.toString()) } catch (_: IOException) { sockets.remove(it) } }
        }
        @Synchronized private fun add(socket: WebSocket) { sockets.add(socket); try { socket.send(counter.toString()) } catch (_: IOException) { sockets.remove(socket) } }
        @Synchronized private fun remove(socket: WebSocket) { sockets.remove(socket) }
        fun shutdown() {
            val open = synchronized(this) { sockets.toList().also { sockets.clear() } }
            open.forEach { try { it.close(WebSocketFrame.CloseCode.NormalClosure, "Session ended", false) } catch (_: IOException) {} }
            stop()
        }
        override fun serve(session: IHTTPSession): Response {
            if (isWebsocketRequested(session) && session.uri != "/counter") return newFixedLengthResponse(Response.Status.NOT_FOUND, MIME_PLAINTEXT, "Not found")
            return super.serve(session)
        }
        override fun serveHttp(session: IHTTPSession): Response = if (session.method == Method.GET && session.uri == "/") {
            newFixedLengthResponse(Response.Status.OK, "text/html; charset=utf-8", html).also { it.addHeader("Cache-Control", "no-store") }
        } else newFixedLengthResponse(Response.Status.NOT_FOUND, MIME_PLAINTEXT, "Not found")
        override fun openWebSocket(handshake: IHTTPSession): WebSocket = object : WebSocket(handshake) {
            override fun onOpen() = add(this)
            override fun onClose(code: WebSocketFrame.CloseCode?, reason: String?, initiatedByRemote: Boolean) = remove(this)
            override fun onMessage(message: WebSocketFrame) { if (message.textPayload == "increment") increment() }
            override fun onPong(pong: WebSocketFrame?) = Unit
            override fun onException(exception: IOException?) = remove(this)
        }
    }
}
