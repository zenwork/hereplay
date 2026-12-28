package com.hereplay.hosting

import java.net.Inet4Address
import java.net.NetworkInterface

/** A user-selected local Wi-Fi address. This does not manage the network or its credentials. */
data class NetworkAddress(val interfaceName: String, val address: String)

object WifiAddresses {
    fun list(): List<NetworkAddress> = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
        .filter { it.isUp && !it.isLoopback && (it.name.startsWith("wlan") || it.name.startsWith("ap") || it.name.startsWith("swlan")) }
        .flatMap { network ->
            network.inetAddresses.toList().filterIsInstance<Inet4Address>()
                .filter { it.isSiteLocalAddress }
                .mapNotNull { address -> address.hostAddress?.let { NetworkAddress(network.name, it) } }
        }
        .distinct()
        .sortedWith(compareBy(NetworkAddress::interfaceName, NetworkAddress::address))
}

class ExistingNetwork(
    private val selected: NetworkAddress,
    private val addresses: () -> List<NetworkAddress> = WifiAddresses::list,
) : LocalNetwork {
    override suspend fun start(): NetworkDetails {
        check(selected in addresses()) { "The selected Wi-Fi address is no longer available. Check your hotspot and refresh the list." }
        return NetworkDetails(ssid = "", passphrase = "", address = selected.address)
    }
    override suspend fun stop() = Unit
}
