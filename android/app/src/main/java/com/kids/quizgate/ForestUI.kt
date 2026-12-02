package com.kids.quizgate

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.util.TypedValue
import android.view.View
import android.widget.Button

/** 森林营地配色和可见的遥控焦点。仅原生控件，没有常驻网页。 */
internal object ForestUI {
    private var boldTypeface: Typeface? = null
    fun titleFont(ctx: Context): Typeface = boldTypeface ?: runCatching { Typeface.createFromAsset(ctx.assets,"www/assets/fonts/adventure-bold.ttf") }.getOrDefault(Typeface.DEFAULT_BOLD).also{boldTypeface=it}
    val ink = Color.rgb(18, 61, 60)
    val cream = Color.rgb(255, 249, 236)
    val gold = Color.rgb(236, 157, 23)
    fun button(ctx: Context, title: String, primary: Boolean = false): Button = Button(ctx).apply {
        id = View.generateViewId(); text = title; isAllCaps = false; isFocusable = true; isFocusableInTouchMode = true
        typeface = titleFont(ctx); setTextColor(ink)
        paint.isFakeBoldText = false
        includeFontPadding = false;gravity = android.view.Gravity.CENTER
        setPadding(12, 0, 12, 0); minWidth = 0; minimumWidth = 0; minHeight = 0; minimumHeight = 0
        val scale = ctx.resources.displayMetrics.widthPixels / 1920f
        fun shape(fill: Int, stroke: Int, width: Int) = GradientDrawable().apply {
            setColor(fill); cornerRadius = (if(primary) 80 else 40) * scale; setStroke((width * scale).toInt().coerceAtLeast(1), stroke)
        }
        background = StateListDrawable().apply {
            addState(intArrayOf(-android.R.attr.state_enabled), shape(Color.rgb(235, 232, 219), Color.rgb(212, 207, 189), 2))
            val focused=if(primary)android.graphics.drawable.LayerDrawable(arrayOf(shape(Color.WHITE,gold,8),shape(Color.rgb(255,174,24),Color.WHITE,5))).apply{val inset=(10*scale).toInt();setLayerInset(1,inset,inset,inset,inset)} else shape(Color.rgb(255,239,184),gold,8)
            addState(intArrayOf(android.R.attr.state_focused), focused)
            addState(intArrayOf(android.R.attr.state_pressed), shape(Color.rgb(255, 222, 137), gold, 6))
            addState(intArrayOf(), shape(if(primary) Color.rgb(255, 185, 51) else cream, if(primary) gold else Color.rgb(213, 202, 176), 2))
        }
        setTextColor(ColorStateList(arrayOf(intArrayOf(-android.R.attr.state_enabled), intArrayOf()), intArrayOf(Color.rgb(128, 136, 127), ink)))
        minimumHeight = (74 * scale).toInt()
        setTextSize(TypedValue.COMPLEX_UNIT_PX, 37 * scale)
    }
    fun restyle(value:Button){val template=button(value.context,value.text.toString());value.background=template.background;value.backgroundTintList=null;value.setTextColor(template.textColors);value.typeface=titleFont(value.context);value.isAllCaps=false;value.includeFontPadding=false;value.gravity=android.view.Gravity.CENTER;value.setPadding(12,0,12,0);value.minWidth=0;value.minimumWidth=0;value.minHeight=0;value.minimumHeight=0;value.setTextSize(TypedValue.COMPLEX_UNIT_PX,32f*value.resources.displayMetrics.widthPixels/1920f)}
    fun icon(button: Button, resource: Int, size: Int = 40) {
        button.context.getDrawable(resource)?.mutate()?.let { d ->
            d.setTint(ink); val px=(size * button.resources.displayMetrics.widthPixels / 1920f).toInt();d.setBounds(0,0,px,px)
            button.setCompoundDrawables(d,null,null,null);button.compoundDrawablePadding=(12*button.resources.displayMetrics.widthPixels/1920f).toInt()
        }
    }
}
