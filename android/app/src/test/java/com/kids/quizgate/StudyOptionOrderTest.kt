package com.kids.quizgate

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import kotlin.random.Random

class StudyOptionOrderTest {
    private fun question(stem: String = "选出得数", options: List<String> = listOf("12", "9", "8", "7"), answer: String = "A") =
        JSONObject().put("type", "choice").put("id", "q").put("stem", stem)
            .put("options", JSONArray(options)).put("answer", answer).put("analysis", "三乘四等于十二")

    @Test fun tenQuestionsWithTheSameSourceAnswerUseEveryPositionAndKeepTheirCorrectText() {
        val round = mutableListOf<JSONObject>()
        val original = question()
        val random = Random(42)
        repeat(10) { round += StudyOptionOrder.arrange(original, round, random) }
        val keys = round.map { it.getString("answer").single() }
        assertEquals(setOf('A', 'B', 'C', 'D'), keys.toSet())
        assertTrue(keys.groupingBy { it }.eachCount().values.all { it in 2..3 })
        assertTrue(keys.zipWithNext().all { (first, second) -> first != second })
        for (snapshot in round) {
            val position = snapshot.getString("answer").single() - 'A'
            assertEquals("12", snapshot.getJSONArray("options").getString(position))
            assertEquals(original.getString("id"), snapshot.getString("id"))
            assertTrue(QuestionReading.parts(snapshot).joinToString("").contains("选项${'A' + position}。12"))
        }
        assertEquals("A", original.getString("answer"))
        assertEquals("12", original.getJSONArray("options").getString(0))
    }

    @Test fun questionsThatReferToLabelsOrPositionsKeepTheirOrder() {
        val position = question(options = listOf("12", "9", "8", "以上都正确"))
        val explanation = question().put("analysis", "所以选A")
        val label = question(stem = "哪个选项解释了 A、B 两种说法？")
        val multi = question(answer = "AB").put("type", "multi")
        for (original in listOf(position, explanation, label, multi)) {
            assertSame(original, StudyOptionOrder.arrange(original, emptyList(), Random(42)))
        }
    }

    @Test fun originalCorrectPositionDoesNotMatterAndCountsAreSeparateForEachOptionLength() {
        val earlier = question(answer = "D")
        val original = question(options = listOf("9", "12"), answer = "B")
        val first = StudyOptionOrder.arrange(original, listOf(earlier), Random(42))
        val second = StudyOptionOrder.arrange(original, listOf(earlier, first), Random(42))
        assertNotEquals(first.getString("answer"), second.getString("answer"))
        for (snapshot in listOf(first, second)) {
            assertEquals("12", snapshot.getJSONArray("options").getString(snapshot.getString("answer").single() - 'A'))
        }
    }
}
