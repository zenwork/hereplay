package com.hereplay.app.library

import android.content.Context
import android.util.AtomicFile
import com.hereplay.library.GamePackage
import com.hereplay.library.PackageVerifier
import java.io.File

/** Install immutable versions. A fully written and verified file can become the current version. */
internal class GameStore(context: Context, publisher: String) {
    private val library = File(context.filesDir, "game-library")
    private val ownership = context.getSharedPreferences("test-game-ownership", Context.MODE_PRIVATE)
    private val verifier = PackageVerifier(publisher)

    fun read(stream: java.io.InputStream) = verifier.read(stream)

    fun verify(bytes: ByteArray) = verifier.verify(bytes)

    fun owns(ownershipKey: String): Boolean = ownership.getBoolean(ownershipKey, false)

    fun grantTestOwnership(ownershipKey: String) {
        check(ownership.edit().putBoolean(ownershipKey, true).commit()) { "Could not record test ownership." }
    }

    fun install(bytes: ByteArray, game: GamePackage) {
        check(owns(game.manifest.ownershipKey)) { "Own this edition before installing it." }
        val directory = File(library, game.manifest.ownershipKey.replace(':', '@'))
        check(directory.isDirectory || directory.mkdirs()) { "Could not create the game library." }
        val target = AtomicFile(File(directory, "${game.manifest.version}.hereplay"))
        val previous = load(target)
        if (previous != null) {
            check(previous.digest == game.digest) { "This version already exists. Publish a new version for changes." }
            return
        }
        val stream = target.startWrite()
        try {
            stream.write(bytes)
            target.finishWrite(stream)
        } catch (failure: Exception) {
            target.failWrite(stream)
            throw failure
        }
        check(load(target)?.digest == game.digest) { "Could not verify the installed package." }
    }

    fun installed(): List<GamePackage> = library.listFiles().orEmpty().filter(File::isDirectory).mapNotNull { directory ->
        directory.listFiles().orEmpty().filter { it.isFile && it.extension == "hereplay" }
            .mapNotNull { file -> load(AtomicFile(file))?.takeIf { it.manifest.version == file.nameWithoutExtension } }
            .filter { directory.name == it.manifest.ownershipKey.replace(':', '@') && owns(it.manifest.ownershipKey) }
            .maxWithOrNull { a, b -> a.manifest.compareVersion(b.manifest) }
    }.sortedWith(compareBy({ it.manifest.title }, { it.manifest.edition }))

    private fun load(file: AtomicFile): GamePackage? = try {
        file.openRead().use { verify(read(it)) }
    } catch (_: Exception) {
        null
    }
}
