package com.hereplay.session

import org.json.JSONArray
import org.json.JSONObject

internal class CounterGame : SessionGame {
    override val title = "Connection test"
    override val usesLobby = false
    override val initialScreens get() = screens()
    private var value = 0

    override suspend fun move(seat: Int, action: String): List<JSONObject>? {
        if (action != "increment" || value == Int.MAX_VALUE) return null
        value++
        return screens()
    }

    private fun screens() = List(10) { seat ->
        JSONObject().put("schema", 1).put("components", JSONArray()
            .put(JSONObject().put("type", "heading").put("text", title))
            .put(JSONObject().put("type", "text").put("text", "You are Player ${seat + 1}"))
            .put(JSONObject().put("type", "score").put("label", "Counter").put("value", value))
            .put(JSONObject().put("type", "button").put("label", "Add one").put("action", "increment")))
    }
}
