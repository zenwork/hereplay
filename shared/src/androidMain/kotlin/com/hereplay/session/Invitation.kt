package com.hereplay.session

import okhttp3.tls.HeldCertificate
import okhttp3.tls.decodeCertificatePem
import okio.ByteString.Companion.decodeBase64
import okio.ByteString.Companion.toByteString
import java.security.SecureRandom
import java.security.cert.X509Certificate

internal fun secret(size: Int = 24): String =
    ByteArray(size).also(SecureRandom()::nextBytes).toByteString().base64Url()

internal class Invitation(
    val address: String,
    val port: Int,
    val session: String,
    val token: String,
    val certificate: X509Certificate,
) {
    val url get() = "wss://$address:$port/session/$session"
    fun encode() = "hereplay:1:$address:$port:$session:$token:${certificate.encoded.toByteString().base64Url()}"

    companion object {
        fun parse(text: String): Invitation {
            require(text.length <= 2048) { "Invitation is too long." }
            val parts = text.split(':')
            require(parts.size == 7 && parts[0] == "hereplay" && parts[1] == "1") { "Unsupported invitation." }
            val address = parts[2]
            val port = parts[3].toIntOrNull()
            require(isLocal(address) && port != null && port in 1..65535) { "Invalid local address." }
            val session = parts[4]
            val token = parts[5]
            require(session.matches(Regex("[A-Za-z0-9_-]{16}")) && token.matches(Regex("[A-Za-z0-9_-]{32}"))) {
                "Invalid invitation."
            }
            val der = requireNotNull(parts[6].decodeBase64()) { "Invalid host certificate." }
            val pem = "-----BEGIN CERTIFICATE-----\n${der.base64()}\n-----END CERTIFICATE-----"
            val certificate = pem.decodeCertificatePem()
            certificate.checkValidity()
            return Invitation(address, port, session, token, certificate)
        }

        private fun isLocal(address: String): Boolean {
            val octets = address.split('.')
            if (octets.size != 4) return false
            val ip = octets.map { value ->
                val number = value.toIntOrNull() ?: return false
                if (number !in 0..255 || number.toString() != value) return false
                number
            }
            return ip[0] == 10 || (ip[0] == 172 && ip[1] in 16..31) ||
                (ip[0] == 192 && ip[1] == 168)
        }
    }
}

internal fun sessionCertificate(address: String): HeldCertificate = HeldCertificate.Builder()
    .ecdsa256()
    .commonName("Hereplay Session")
    .addSubjectAlternativeName(address)
    .duration(1, java.util.concurrent.TimeUnit.DAYS)
    .build()
