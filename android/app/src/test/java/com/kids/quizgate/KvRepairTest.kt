package com.kids.quizgate

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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

    @Test
    fun `resetting today's timer preserves existing task and learning history`() {
        val tv = Kv.defaultTv()
        val pending = JSONObject().put("questionIds", JSONArray(listOf("q1")))
        tv.getJSONObject("gateState").put("pending", pending).put("accumulatedSec", 60).put("pendingDue", true)
        tv.getJSONObject("daily").put("2026-12-03", JSONObject().put("watchSeconds", 90))
            .put("2026-12-04", JSONObject().put("watchSeconds", 60))
        tv.getJSONObject("progress").put("q1", JSONObject().put("wrong", 1))

        val result = Kv.resetToday(tv, "2026-12-04", 12345L)
        val gate = result.getJSONObject("gateState")
        assertEquals(pending.toString(), gate.getJSONObject("pending").toString())
        assertTrue(gate.getBoolean("pendingDue"))
        assertEquals(0, gate.getInt("accumulatedSec"))
        assertEquals(12345L, gate.getLong("lastTickAt"))
        assertFalse(result.getJSONObject("daily").has("2026-12-04"))
        assertTrue(result.getJSONObject("daily").has("2026-12-03"))
        assertEquals(tv.getJSONObject("progress").toString(), result.getJSONObject("progress").toString())
    }

    private fun jsonArrayToList(arr: JSONArray): List<String> =
        (0 until arr.length()).map { arr.getString(it) }
}
