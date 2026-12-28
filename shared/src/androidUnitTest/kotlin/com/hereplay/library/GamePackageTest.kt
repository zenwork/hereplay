package com.hereplay.library

import okio.ByteString.Companion.toByteString
import org.json.JSONObject
import java.security.KeyPairGenerator
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class GamePackageTest {
    private val publisher = KeyPairGenerator.getInstance("EC").apply {
        initialize(ECGenParameterSpec("secp256r1"))
    }.generateKeyPair()

    private val verifier = PackageVerifier(publisher.public.encoded.toByteString().base64())

    private fun envelope(version: String, edition: Int = 1, runtime: Int = 1): JSONObject {
        val module = "var HereplayPackage = {};".toByteArray()
        val hash = MessageDigest.getInstance("SHA-256").digest(module).toByteString().hex()
        val manifest = JSONObject().put("format", 1).put("gameId", "bank-or-roll").put("title", "Bank or roll")
            .put("edition", edition).put("version", version).put("hostApi", runtime).put("screenSchema", 1)
            .put("saveFormat", 1).put("minPlayers", 1).put("maxPlayers", 10)
            .put("entry", "game.js").put("bytes", module.size).put("sha256", hash)
            .toString().toByteArray()
        val signature = Signature.getInstance("SHA256withECDSA").run {
            initSign(publisher.private)
            update(manifest)
            sign()
        }
        return JSONObject().put("manifest", manifest.toByteString().base64())
            .put("signature", signature.toByteString().base64()).put("module", module.toByteString().base64())
    }

    private fun load(envelope: JSONObject) = verifier.verify(envelope.toString().toByteArray())

    @Test fun minorVersionsShareOwnershipAndSortNumerically() {
        val current = load(envelope("1.9.0"))
        val update = load(envelope("1.10.0"))
        assertEquals(current.manifest.ownershipKey, update.manifest.ownershipKey)
        assertTrue(update.manifest.compareVersion(current.manifest) > 0)
        assertEquals("bank-or-roll:2", load(envelope("2.0.0", 2)).manifest.ownershipKey)
    }

    @Test fun rejectsModifiedModulesAndManifests() {
        val damaged = envelope("1.0.0").put("module", "var HereplayPackagX = {};".toByteArray().toByteString().base64())
        assertFailsWith<IllegalArgumentException> { load(damaged) }

        val original = envelope("1.0.0")
        val replacement = envelope("1.1.0").getString("manifest")
        assertFailsWith<IllegalArgumentException> { load(original.put("manifest", replacement)) }
    }

    @Test fun rejectsIncompatibleAndMislabelledEditionsEvenWhenPublisherSignedThem() {
        assertFailsWith<IllegalArgumentException> { load(envelope("1.0.0", runtime = 2)) }
        assertFailsWith<IllegalArgumentException> { load(envelope("2.0.0")) }
    }
}
