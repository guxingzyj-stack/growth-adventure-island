package com.kids.quizgate

import android.content.Context
import org.json.JSONObject

/** Only bundled public directory IDs can be opened; arbitrary URLs are not accepted. */
object OfficialCatalog {
    @Volatile private var catalog: Map<String, JSONObject>? = null
    fun trimMemory(){catalog=null}
    fun book(ctx: Context, id: String): JSONObject {
        val all = catalog ?: synchronized(this) {
            catalog ?: ctx.assets.open("www/data/official-catalog.json").bufferedReader(Charsets.UTF_8).use {
                val rows = JSONObject(it.readText()).getJSONArray("books")
                (0 until rows.length()).associate { n -> val item=rows.getJSONObject(n); item.getString("id") to item }
            }.also { catalog=it }
        }
        return all[id] ?: throw IllegalArgumentException("此教材不在官方课程目录中")
    }
}
