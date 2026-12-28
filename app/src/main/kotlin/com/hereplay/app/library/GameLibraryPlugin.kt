package com.hereplay.app.library

import android.content.Intent
import android.os.Build
import android.provider.DocumentsContract
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.hereplay.app.BuildConfig
import com.hereplay.library.GamePackage
import com.hereplay.session.SessionGame
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.security.SecureRandom

@CapacitorPlugin(name = "GameLibrary")
class GameLibraryPlugin : Plugin() {
    private data class Selected(val bytes: ByteArray, val game: GamePackage)

    private val mutex = Mutex()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val store by lazy { GameStore(context, BuildConfig.GAME_PUBLISHER) }
    private val enabled get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        BuildConfig.DEBUG && BuildConfig.GAME_PUBLISHER.isNotBlank()
    private var selected: Selected? = null
    private var match: GameRuntime? = null
    private var hosted: GameRuntime? = null

    @PluginMethod fun list(call: PluginCall) = request(call) {
        val games = JSArray()
        if (enabled) for (entry in store.installed()) games.put(entry.manifest.toJson())
        JSObject().put("enabled", enabled).put("games", games)
    }

    @PluginMethod fun pick(call: PluginCall) {
        if (!enabled) {
            call.reject("Game import is available in signed test builds.")
            return
        }
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            putExtra(DocumentsContract.EXTRA_INITIAL_URI,
                DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Download"))
        }
        startActivityForResult(call, intent, "fileSelected")
    }

    @ActivityCallback fun fileSelected(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        request(call) {
            selected = null
            val uri = result.data?.data ?: return@request JSObject()
            val bytes = checkNotNull(context.contentResolver.openInputStream(uri)) { "Could not open the game package." }
                .use(store::read)
            val game = store.verify(bytes)
            selected = Selected(bytes, game)
            val manifest = game.manifest
            JSObject().put("game", manifest.toJson()).put("owned", store.owns(manifest.ownershipKey))
        }
    }

    @PluginMethod fun discard(call: PluginCall) = request(call) {
        selected = null
        JSObject()
    }

    @PluginMethod fun install(call: PluginCall) = request(call) {
        check(enabled)
        check(match == null && hosted == null) { "Close the current game before installing a package." }
        val pending = checkNotNull(selected) { "Choose a game package first." }
        val manifest = pending.game.manifest
        val grant = call.getBoolean("grantTestOwnership") == true
        check(grant || store.owns(manifest.ownershipKey)) { "Own this edition before installing it." }
        GameRuntime.start(context.applicationContext, pending.game, manifest.minPlayers, 1).use {
            // Validate the module and its starting screens before replacing any installed version.
        }
        if (!store.owns(manifest.ownershipKey)) store.grantTestOwnership(manifest.ownershipKey)
        store.install(pending.bytes, pending.game)
        selected = null
        JSObject()
    }

    @PluginMethod fun play(call: PluginCall) = request(call) {
        check(enabled)
        check(hosted == null) { "End the hosted game before starting local play." }
        val gameId = call.getString("gameId")
        val edition = call.getInt("edition")
        val players = checkNotNull(call.getInt("players"))
        val game = checkNotNull(store.installed().firstOrNull {
            it.manifest.gameId == gameId && it.manifest.edition == edition
        }) { "This edition is not ready offline." }
        match?.close()
        match = null
        val seed = SecureRandom().nextInt().toLong() and 0xffffffffL
        val runtime = GameRuntime.start(context.applicationContext, game, players, seed)
        match = runtime
        JSObject().put("game", game.manifest.toJson())
    }

    internal suspend fun prepareHostedGame(gameId: String, edition: Int, players: Int): SessionGame =
        withContext(Dispatchers.IO) {
            mutex.withLock {
                check(enabled) { "Hosting installed games requires a playtest build." }
                require(players >= 2) { "Choose at least two players." }
                check(match == null && hosted == null) { "Close the current game before hosting." }
                val game = checkNotNull(store.installed().firstOrNull {
                    it.manifest.gameId == gameId && it.manifest.edition == edition
                }) { "This edition is not ready offline." }
                val seed = SecureRandom().nextInt().toLong() and 0xffffffffL
                val runtime = GameRuntime.start(context.applicationContext, game, players, seed)
                try {
                    val screens = runtime.views()
                    hosted = runtime
                    object : SessionGame {
                        override val title = game.manifest.title
                        override val initialScreens = screens
                        override val usesLobby = true
                        override val roundScopedActions = game.manifest.roundScopedActions

                        override suspend fun move(seat: Int, action: String): List<JSONObject>? =
                            if (runtime.apply(seat, action)) runtime.views() else null

                        override suspend fun close() = mutex.withLock {
                            if (hosted === runtime) {
                                hosted = null
                                runtime.close()
                            }
                        }
                    }
                } catch (failure: Throwable) {
                    runtime.close()
                    throw failure
                }
            }
        }

    @PluginMethod fun screen(call: PluginCall) = request(call) {
        val runtime = checkNotNull(match) { "Start a game first." }
        JSObject().put("screen", runtime.screen(checkNotNull(call.getInt("seat"))))
    }

    @PluginMethod fun act(call: PluginCall) = request(call) {
        val runtime = checkNotNull(match) { "Start a game first." }
        JSObject().put("screen", runtime.act(checkNotNull(call.getInt("seat")), call.getString("action").orEmpty()))
    }

    @PluginMethod fun stop(call: PluginCall) = request(call) {
        match?.close()
        match = null
        JSObject()
    }

    override fun handleOnDestroy() {
        scope.launch {
            mutex.withLock { match?.close(); match = null; selected = null }
        }
    }

    private fun request(call: PluginCall, block: suspend () -> JSObject) {
        scope.launch {
            try { call.resolve(mutex.withLock { block() }) }
            catch (_: TimeoutCancellationException) { call.reject("The game runtime did not respond in time.") }
            catch (failure: CancellationException) { throw failure }
            catch (failure: Exception) {
                val detail = when (failure) {
                    is IllegalArgumentException, is IllegalStateException -> failure.message
                    else -> null
                }
                call.reject(detail ?: "Could not open or run this game package.")
            }
        }
    }
}
