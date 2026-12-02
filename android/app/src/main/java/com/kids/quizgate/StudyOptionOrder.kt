package com.kids.quizgate

import org.json.JSONArray
import org.json.JSONObject
import kotlin.random.Random

/** Spread correct positions in a new study round and persist the displayed order with the question. */
internal object StudyOptionOrder {
    private val letterReference = Regex("(?<![A-Za-z0-9])[A-FＡ-Ｆ]{1,6}(?![A-Za-z0-9])|(?:选(?:择|项)?|第)\\s*[a-fａ-ｆ](?![A-Za-z])")
    private val positionReference = Regex("以上(?:都|均|皆|全|选项|各项)|上述(?:都|均|皆|全|各项)|(?:前|后|最先|最后)\\s*(?:[一二三四五六两1-6]+\\s*)?(?:个选项|项|个都)|^(?:以上|上述|前面|后面)(?:都|均|皆|全|的|正确|错误)")
    private val aggregateOption = Regex("^\\s*(?:以上|上述|前面|后面)")
    private val referenceFields = listOf("stem", "analysis", "tip")

    fun arrange(question: JSONObject, previous: List<JSONObject>, random: Random = Random.Default): JSONObject {
        val options = question.optJSONArray("options") ?: return question
        val correct = correctIndex(question, options.length()) ?: return question
        val labels = (0 until options.length()).map(options::getString)
        val text = referenceFields.map(question::optString) + labels
        // Reordering would change what a label or a positional reference means.
        if (labels.any { aggregateOption.containsMatchIn(it) } ||
            text.any { letterReference.containsMatchIn(it) || positionReference.containsMatchIn(it) }) return question

        val counts = IntArray(labels.size)
        var previousCorrect: Int? = null
        for (earlier in previous) {
            if (earlier.optJSONArray("options")?.length() != labels.size) continue
            val index = correctIndex(earlier, labels.size) ?: continue
            counts[index]++
            previousCorrect = index
        }
        val minimum = counts.min()
        val leastUsed = counts.indices.filter { counts[it] == minimum }
        val target = leastUsed.filterNot { it == previousCorrect }.ifEmpty { leastUsed }.random(random)
        val reordered = labels.filterIndexed { index, _ -> index != correct }.shuffled(random).toMutableList()
        reordered.add(target, labels[correct])
        return JSONObject(question.toString()).put("options", JSONArray(reordered)).put("answer", ('A' + target).toString())
    }

    private fun correctIndex(question: JSONObject, optionCount: Int): Int? {
        if (question.optString("type") != "choice" || optionCount !in 2..6) return null
        return question.optString("answer").singleOrNull()?.let { it - 'A' }?.takeIf { it in 0 until optionCount }
    }
}
