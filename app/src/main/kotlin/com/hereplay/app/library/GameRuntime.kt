package com.hereplay.app.library

import android.content.Context
import android.os.Build
import androidx.javascriptengine.IsolateStartupParameters
import androidx.javascriptengine.JavaScriptIsolate
import androidx.javascriptengine.JavaScriptSandbox
import com.hereplay.library.GamePackage
import kotlinx.coroutines.guava.await
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject

/** One game executes in a WebView-provided isolated process without any app callbacks. */
internal class GameRuntime private constructor(
    private val sandbox: JavaScriptSandbox,
    private val isolate: JavaScriptIsolate,
    val players: Int,
) : AutoCloseable {
    private var closed = false
    suspend fun screen(seat: Int): JSONObject {
        require(seat in 0 until players)
        val screen = JSONObject(evaluate("JSON.stringify(hereplayMatch.screen($seat))"))
        validateScreen(screen)
        return screen
    }

    suspend fun views(): List<JSONObject> = List(players) { screen(it) }

    suspend fun act(seat: Int, action: String): JSONObject {
        apply(seat, action)
        return screen(seat)
    }

    suspend fun apply(seat: Int, action: String): Boolean {
        val before = screen(seat)
        val components = before.getJSONArray("components")
        require((0 until components.length()).any { index ->
            val component = components.getJSONObject(index)
            component.getString("type") == "button" && component.getString("action") == action
        }) { "Choose an action offered on your screen." }
        val accepted = evaluate("String(hereplayMatch.act($seat, ${JSONObject.quote(action)}))")
        check(accepted == "true" || accepted == "false") { "Invalid game action response." }
        return accepted == "true"
    }

    private suspend fun evaluate(code: String): String = try {
        withTimeout(1500) { isolate.evaluateJavaScriptAsync(code).await() }
    } catch (failure: Exception) {
        close()
        throw failure
    }

    override fun close() {
        if (closed) return
        closed = true
        try { isolate.close() } finally { sandbox.close() }
    }

    companion object {
        suspend fun start(context: Context, game: GamePackage, players: Int, seed: Long): GameRuntime {
            check(Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) { "Game packages require Android 8 or later." }
            require(players in game.manifest.minPlayers..game.manifest.maxPlayers)
            require(seed in 0..0xffffffffL)
            check(JavaScriptSandbox.isSupported()) { "Update Android System WebView to run game packages." }
            val sandbox = withTimeout(8000) { JavaScriptSandbox.createConnectedInstanceAsync(context).await() }
            try {
                check(sandbox.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_ISOLATE_MAX_HEAP_SIZE) &&
                    sandbox.isFeatureSupported(JavaScriptSandbox.JS_FEATURE_ISOLATE_TERMINATION)) {
                    "This WebView version cannot enforce the game runtime limits."
                }
                val settings = IsolateStartupParameters()
                settings.setMaxHeapSizeBytes(16L * 1024 * 1024)
                settings.setMaxEvaluationReturnSizeBytes(32768)
                val isolate = sandbox.createIsolate(settings)
                return GameRuntime(sandbox, isolate, players).also { runtime ->
                    val setup = runtime.evaluate(
                        game.module + "\n" +
                            "const hereplayGame = HereplayPackage.default;" +
                            "const hereplayMatch = hereplayGame.start($players, $seed);" +
                            "JSON.stringify([hereplayGame.id, hereplayGame.title, hereplayGame.minPlayers, " +
                            "hereplayGame.maxPlayers, hereplayGame.roundScopedActions === true]);"
                    )
                    val manifest = game.manifest
                    val reported = JSONArray(setup)
                    require(reported.length() == 5 && reported.opt(0) == manifest.gameId &&
                        reported.opt(1) == manifest.title && reported.opt(2) == manifest.minPlayers &&
                        reported.opt(3) == manifest.maxPlayers && reported.opt(4) == manifest.roundScopedActions) {
                        "Game module metadata does not match its signed manifest."
                    }
                    for (seat in 0 until players) runtime.screen(seat)
                }
            } catch (failure: Exception) {
                sandbox.close()
                throw failure
            }
        }

        private fun validateScreen(screen: JSONObject) {
            fun validText(component: JSONObject, key: String): Boolean =
                ((component.opt(key) as? String)?.length ?: 0) in 1..200

            require(screen.keys().asSequence().toSet() == setOf("schema", "components") && screen.opt("schema") == 1)
            val components = screen.getJSONArray("components")
            require(components.length() in 1..64)
            for (index in 0 until components.length()) {
                val component = components.getJSONObject(index)
                val keys = component.keys().asSequence().toSet()
                val valid = when (component.getString("type")) {
                    "heading", "text" -> keys == setOf("type", "text") && validText(component, "text")
                    "die" -> keys == setOf("type", "value") && ((component.opt("value") as? Int) ?: 0) in 1..6
                    "score" -> keys == setOf("type", "label", "value") && validText(component, "label") &&
                        (component.opt("value") is Int ||
                            ((component.opt("value") as? Long) ?: Long.MAX_VALUE) in -9007199254740991L..9007199254740991L)
                    "button" -> keys == setOf("type", "label", "action") && validText(component, "label") &&
                        (component.opt("action") as? String)?.matches(Regex("[a-z0-9-]{1,48}")) == true
                    else -> false
                }
                require(valid) { "The game returned an unsupported screen." }
            }
        }
    }
}
