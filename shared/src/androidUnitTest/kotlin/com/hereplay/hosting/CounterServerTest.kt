package com.hereplay.hosting

import fi.iki.elonen.NanoHTTPD
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.junit.Test
import java.net.URL
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class CounterServerTest {
    @Test fun `serves only the counter page and broadcasts increments to both clients`() {
        val server = CounterServer.WebServer("127.0.0.1", "test page") {}
        server.start(0, false)
        val client = OkHttpClient()
        try {
            val base = "http://127.0.0.1:${server.listeningPort}"
            assertEquals("test page", URL("$base/").readText())
            val missing = URL("$base/assets/index.js").openConnection() as java.net.HttpURLConnection
            assertEquals(404, missing.responseCode)
            fun connect(): Pair<WebSocket, LinkedBlockingQueue<String>> {
                val messages = LinkedBlockingQueue<String>()
                val socket = client.newWebSocket(Request.Builder().url("$base/counter").build(), object : WebSocketListener() {
                    override fun onMessage(webSocket: WebSocket, text: String) { messages.offer(text) }
                })
                return socket to messages
            }
            val (first, one) = connect(); val (second, two) = connect()
            assertEquals("0", one.poll(5, TimeUnit.SECONDS)); assertEquals("0", two.poll(5, TimeUnit.SECONDS))
            assertTrue(first.send("increment"))
            assertEquals("1", one.poll(5, TimeUnit.SECONDS)); assertEquals("1", two.poll(5, TimeUnit.SECONDS))
            server.increment()
            assertEquals("2", one.poll(5, TimeUnit.SECONDS)); assertEquals("2", two.poll(5, TimeUnit.SECONDS))
            second.cancel()
            val (rejoined, current) = connect()
            assertEquals("2", current.poll(5, TimeUnit.SECONDS))
            rejoined.cancel()
            first.cancel()
        } finally {
            server.shutdown()
            client.dispatcher.executorService.shutdown()
            client.connectionPool.evictAll()
        }
    }
}
