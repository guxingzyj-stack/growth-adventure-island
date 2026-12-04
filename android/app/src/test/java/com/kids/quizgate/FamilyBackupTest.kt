package com.kids.quizgate

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class FamilyBackupTest {
    private fun fixture(): Pair<JSONObject, MutableMap<String, JSONObject>> {
        val family = JSONObject().put("viewingIds", JSONArray(listOf("child-2")))
            .put("children", JSONArray(listOf("child-1", "child-2").map { id ->
                JSONObject().put("id", id).put("name", "伙伴$id").put("username", id)
                    .put("enabled", true).put("archived", false).put("pin", "PRIVATE")
            }))
        val settings = Kv.defaultCfg()
        settings.getJSONObject("gate").put("intervalMinutes", 45).put("bootQuiz", false)
        settings.getJSONObject("gate").getJSONObject("learning").put("apiKey", "PRIVATE")
        val tv = Kv.defaultTv()
        tv.getJSONObject("gateState").put("pending", JSONObject().put("id", "PRIVATE"))
        tv.getJSONObject("daily").put("2026-12-04", JSONObject().put("right", 3))
        val values = mutableMapOf(
            FamilyStore.key("child-2", Prefs.CFG_KEY) to settings,
            FamilyStore.key("child-2", Prefs.TV_KEY) to tv,
            FamilyStore.key("child-2", Prefs.APP_KEY) to JSONObject().put("wrong", JSONObject().put("q1", JSONObject().put("count", 1)))
                .put("ownerSession", "PRIVATE")
        )
        return family to values
    }

    private fun portable(): JSONObject {
        val (family, settings) = fixture()
        return FamilyBackup.portableData(family, JSONObject().put("revision", 3)
            .put("questions", JSONArray()).put("disabled", JSONArray(listOf("q1")))) { key ->
            require(key in setOf(AdaptiveStudy.KEY, RewardStore.KEY) || listOf("child-1","child-2").any { id ->
                listOf(Prefs.CFG_KEY, Prefs.TV_KEY, Prefs.APP_KEY).any { FamilyStore.key(id, it) == key }
            })
            settings[key]
        }
    }

    @Test fun roundTripPreservesViewingRulesWrongAnswersAndCompletedRecords() {
        val data = portable()
        val file = FamilyBackup.envelope(data, "5.64.0", 1000L)
        val restored = FamilyBackup.unpack(JSONObject(file.toString()))
        FamilyBackup.validateFamily(restored)
        assertEquals("child-2", restored.getJSONArray("viewingIds").getString(0))
        assertTrue(restored.getJSONArray("children").getJSONObject(0).getJSONObject("records").getJSONObject("daily").length() == 0)
        val second = restored.getJSONArray("children").getJSONObject(1)
        assertEquals(45, second.getJSONObject("rules").getJSONObject("gate").getInt("intervalMinutes"))
        assertEquals(1, second.getJSONObject("exercise").getJSONObject("wrong").getJSONObject("q1").getInt("count"))
        assertEquals(3, second.getJSONObject("records").getJSONObject("daily").getJSONObject("2026-12-04").getInt("right"))
        assertEquals("q1", restored.getJSONObject("bank").getJSONArray("disabled").getString(0))
        assertFalse(file.toString().contains("PRIVATE"))
        assertFalse(second.getJSONObject("rules").getJSONObject("gate").has("bootQuiz"))
    }

    @Test fun corruptContentOrUnknownSchemaIsRejected() {
        val file = FamilyBackup.envelope(portable(), "5.64.0", 1000L)
        assertThrows(IllegalArgumentException::class.java) { FamilyBackup.unpack(JSONObject(file.toString()).put("content", "{}")) }
        assertThrows(IllegalArgumentException::class.java) { FamilyBackup.unpack(file.put("schema", 99)) }
    }

    @Test fun invalidChildrenAndRulesAreRejected() {
        val data = portable()
        assertThrows(IllegalArgumentException::class.java) {
            FamilyBackup.validateFamily(JSONObject(data.toString()).put("viewingIds", JSONArray(listOf("unknown"))))
        }
        data.getJSONArray("children").getJSONObject(1).getJSONObject("rules").getJSONObject("gate").put("intervalMinutes", -4)
        assertThrows(IllegalArgumentException::class.java) { FamilyBackup.validateFamily(data) }
        data.getJSONArray("children").getJSONObject(1).put("id", FamilyStore.FIRST)
        assertThrows(IllegalArgumentException::class.java) { FamilyBackup.validateFamily(data) }
    }
}
