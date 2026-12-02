package com.kids.quizgate

import org.json.JSONObject

/** Read only the visible problem. Never include the key, analysis, tips or diagram answers. */
internal object QuestionReading {
    fun parts(q:JSONObject):List<String>{
        require(q.optString("type")!="learning"){"请在题目页使用读题"}
        val lines=mutableListOf(q.getString("stem"))
        if(q.has("visual"))lines.add("请结合画面中的图示。")
        q.optJSONArray("options")?.let{a->for(i in 0 until a.length())lines.add("选项${'A'+i}。${a.getString(i)}")}
        val text=lines.joinToString("。\n").replace("×","乘").replace("÷","除以").replace("≤","小于或等于").replace("≥","大于或等于")
        require(text.length in 1..6000){"题目太长，请分段阅读"}
        return text.chunked(320)
    }
}
