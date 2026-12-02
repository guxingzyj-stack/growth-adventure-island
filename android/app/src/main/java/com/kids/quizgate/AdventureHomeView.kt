package com.kids.quizgate

import android.content.Context
import android.graphics.*
import android.view.View
import org.json.JSONObject
import java.util.concurrent.Executor

/** 首页静态插画只解码一次；身份与成长信息保持真实动态文字。 */
class AdventureHomeView(ctx: Context) : View(ctx) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private fun asset(name: String, sample: Int = 1) = runCatching {
        context.assets.open("www/assets/adventure/$name").use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
    }.getOrNull()
    private var background: Bitmap? = null
    private var logo: Bitmap? = null
    private var spirit: Bitmap? = null

    fun loadArtwork(worker: Executor) {
        worker.execute {
            val home = asset("forest-home.webp")
            val mark = asset("forest-logo.webp")
            val guide = asset("guide-spirit-xingya-v1.png", 2)
            post {
                if (!isAttachedToWindow) return@post
                background = home
                logo = mark
                spirit = guide
                invalidate()
            }
        }
    }
    var snapshot: JSONObject? = null
    var activeChildId = ""
    var mission = "准备好，一起出发"
    var scope = "选择适合你的学习任务"
    var steps = "看视频  →  做练习"
    var duration = ""
    var notice = ""
    private fun text(c: Canvas, value: String, x: Float, y: Float, size: Float, max: Float, bold: Boolean = false, center: Boolean = false) {
        paint.color = ForestUI.ink; paint.textSize = size
        paint.typeface = if(bold)ForestUI.titleFont(context) else Typeface.create("sans-serif",Typeface.NORMAL)
        paint.isFakeBoldText = false
        paint.textAlign = if (center) Paint.Align.CENTER else Paint.Align.LEFT
        while (paint.measureText(value) > max && paint.textSize > size * .66f) paint.textSize -= 1f
        val shown = android.text.TextUtils.ellipsize(value, android.text.TextPaint(paint), max, android.text.TextUtils.TruncateAt.END).toString()
        c.drawText(shown, x, y, paint)
    }
    override fun onDraw(c: Canvas) {
        super.onDraw(c); c.save(); c.scale(width / 1920f, height / 1080f); c.drawColor(ForestUI.cream)
        paint.color = Color.WHITE
        background?.let { c.drawBitmap(it, null, RectF(0f, 0f, 1920f, 1080f), paint) }
        logo?.let { c.drawBitmap(it, null, RectF(82f, 48f, 570f, 207f), paint) }
            ?: text(c, "成长冒险岛", 100f, 140f, 66f, 550f, true)
        spirit?.let { c.drawBitmap(it, null, RectF(35f, 215f, 805f, 985f), paint) }
        val children = snapshot?.optJSONArray("children")
        val active = activeChildId
        val child = children?.let { a -> (0 until a.length()).map { a.getJSONObject(it) }.find { it.optString("id") == active } }
        if (child != null) {
            text(c, child.optString("name") + " · Lv." + child.optInt("level"), 1010f, 106f, 39f, 500f, true)
            text(c, "积分 ${child.optInt("coins")}", 1550f, 106f, 39f, 270f, true)
            paint.color = Color.rgb(221, 214, 193); c.drawRoundRect(RectF(1010f, 127f, 1485f, 144f), 9f, 9f, paint)
            val ratio = (child.optDouble("levelXp") / child.optInt("nextXp", 30).coerceAtLeast(1)).coerceIn(0.0, 1.0).toFloat()
            if (ratio > 0) { paint.color = ForestUI.gold; c.drawRoundRect(RectF(1010f, 127f, 1010f + 475 * ratio, 144f), 9f, 9f, paint) }
        }
        text(c, "今天的冒险", 1290f, 245f, 55f, 990f, true, true)
        text(c, mission, 1290f, 357f, 96f, 1040f, true, true)
        text(c, scope, 1290f, 435f, 38f, 990f, true, true)
        text(c, steps, 1290f, 492f, 43f, 990f, false, true)
        text(c, duration, 1290f, 540f, 29f, 990f, false, true)
        if (notice.isNotBlank()) text(c, notice, 1290f, 887f, 26f, 980f, false, true)
        c.restore()
    }
}
