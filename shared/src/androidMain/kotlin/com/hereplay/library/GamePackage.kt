package com.hereplay.library

import okio.ByteString.Companion.decodeBase64
import okio.ByteString.Companion.toByteString
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.X509EncodedKeySpec

data class GameManifest(
    val gameId: String,
    val title: String,
    val edition: Int,
    val version: String,
    val minPlayers: Int,
    val maxPlayers: Int,
    val roundScopedActions: Boolean = false,
) {
    val ownershipKey: String get() = "$gameId:$edition"

    /** Compare integer components so 1.10.0 is newer than 1.9.0. */
    fun compareVersion(other: GameManifest): Int {
        val left = version.split('.').map(String::toInt)
        val right = other.version.split('.').map(String::toInt)
        return left.zip(right).firstOrNull { (a, b) -> a != b }?.let { (a, b) -> a.compareTo(b) } ?: 0
    }

    fun toJson(): JSONObject = JSONObject().put("gameId", gameId).put("title", title)
        .put("edition", edition).put("version", version).put("minPlayers", minPlayers).put("maxPlayers", maxPlayers)
}

class GamePackage internal constructor(
    val manifest: GameManifest,
    val module: String,
    val digest: String,
)

class PackageVerifier(publisher: String) {
    private val key = KeyFactory.getInstance("EC").generatePublic(
        X509EncodedKeySpec(requireNotNull(publisher.decodeBase64()).toByteArray())
    )

    fun read(stream: InputStream): ByteArray {
        val result = ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        while (true) {
            val length = stream.read(buffer)
            if (length < 0) break
            require(result.size() + length <= MAX_PACKAGE_BYTES) { "Game package exceeds the size limit." }
            result.write(buffer, 0, length)
        }
        return result.toByteArray()
    }

    fun verify(bytes: ByteArray): GamePackage {
        require(bytes.size in 1..MAX_PACKAGE_BYTES) { "Invalid game package size." }
        val envelope = JSONObject(bytes.toString(Charsets.UTF_8))
        require(envelope.keys().asSequence().toSet() == setOf("manifest", "signature", "module")) { "Invalid game package." }
        val signedManifest = envelope.decode("manifest")
        require(signedManifest.size in 1..4096) { "Invalid game manifest size." }
        val signature = envelope.decode("signature")
        require(signature.size in 1..256) { "Invalid publisher signature." }
        val verification = Signature.getInstance("SHA256withECDSA")
        verification.initVerify(key)
        verification.update(signedManifest)
        require(verification.verify(signature)) { "Game package signature could not be verified." }

        val manifest = JSONObject(signedManifest.toString(Charsets.UTF_8))
        require(manifest.int("format") == 1 && manifest.int("hostApi") == 1 &&
            manifest.int("screenSchema") == 1 && manifest.int("saveFormat") == 1 &&
            manifest.getString("entry") == "game.js") { "This package requires a different here-play runtime." }
        val gameId = manifest.getString("gameId")
        val title = manifest.getString("title")
        val version = manifest.getString("version")
        val edition = manifest.int("edition")
        val minPlayers = manifest.int("minPlayers")
        val maxPlayers = manifest.int("maxPlayers")
        val roundScoped = if (manifest.has("roundScopedActions")) {
            (manifest.get("roundScopedActions") as? Boolean)
                ?: throw IllegalArgumentException("Invalid game action policy.")
        } else false
        require(gameId.matches(ID) && title.length in 1..80 && title.isNotBlank() &&
            version.matches(VERSION) && edition == version.substringBefore('.').toInt() &&
            minPlayers in 1..10 && maxPlayers in minPlayers..10) { "Invalid game metadata." }

        val script = envelope.decode("module")
        require(script.size in 1..MAX_SCRIPT_BYTES && script.size == manifest.int("bytes")) { "Invalid game module size." }
        require(sha256(script) == manifest.getString("sha256")) { "Game module failed the integrity check." }
        val identity = GameManifest(gameId, title, edition, version, minPlayers, maxPlayers, roundScoped)
        return GamePackage(identity, script.toString(Charsets.UTF_8), sha256(signedManifest))
    }

    private fun JSONObject.decode(field: String): ByteArray =
        requireNotNull(getString(field).decodeBase64()) { "Invalid game package encoding." }.toByteArray()

    private fun JSONObject.int(field: String): Int = (get(field) as? Int)
        ?: throw IllegalArgumentException("Invalid game manifest field.")

    private fun sha256(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).toByteString().hex()

    private companion object {
        val ID = Regex("[a-z][a-z0-9-]{0,39}")
        val VERSION = Regex("[1-9][0-9]{0,3}\\.(0|[1-9][0-9]{0,3})\\.(0|[1-9][0-9]{0,3})")
        const val MAX_PACKAGE_BYTES = 192 * 1024
        const val MAX_SCRIPT_BYTES = 128 * 1024
    }
}
