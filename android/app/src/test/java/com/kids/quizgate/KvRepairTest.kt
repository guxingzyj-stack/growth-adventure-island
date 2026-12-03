package com.kids.quizgate

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class KvRepairTest {
    @Test
    fun `canonicalCfg heals corrupted question-mark subjects and empty types`() {
        val raw = JSONObject().put(
            "profile",
            JSONObject()
                .put("grade", 4)
                .put("semester", 1)
                .put("subjects", JSONArray(listOf("??", "??")))
                .put("types", JSONArray())
        )
        val healed = Kv.canonicalCfg(raw)
        val profile = healed.getJSONObject("profile")
        assertEquals(4, profile.getInt("grade"))
        assertEquals(1, profile.getInt("semester"))
        assertEquals(listOf("语文", "数学", "英语"), jsonArrayToList(profile.getJSONArray("subjects")))
        assertEquals(listOf("choice", "multi", "short"), jsonArrayToList(profile.getJSONArray("types")))
    }

    @Test
    fun `canonicalCfg keeps valid subjects while filtering invalid entries`() {
        val raw = JSONObject().put(
            "profile",
            JSONObject()
                .put("subjects", JSONArray(listOf("数学", "??", "数学", "英语")))
                .put("types", JSONArray(listOf("choice", "unknown", "multi")))
        )
        val healed = Kv.canonicalCfg(raw)
        val profile = healed.getJSONObject("profile")
        assertEquals(listOf("数学", "英语"), jsonArrayToList(profile.getJSONArray("subjects")))
        assertEquals(listOf("choice", "multi"), jsonArrayToList(profile.getJSONArray("types")))
    }

    @Test
    fun `canonicalTv restores missing top-level structures`() {
        val tv = Kv.canonicalTv(JSONObject())
        assertTrue(tv.has("gateState"))
        assertTrue(tv.has("daily"))
        assertTrue(tv.has("progress"))
        assertEquals(0, tv.getJSONObject("gateState").getInt("accumulatedSec"))
    }

    private fun jsonArrayToList(arr: JSONArray): List<String> =
        (0 until arr.length()).map { arr.getString(it) }
}
