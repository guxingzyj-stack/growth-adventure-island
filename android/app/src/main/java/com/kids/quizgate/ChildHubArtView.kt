package com.kids.quizgate

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.view.View

/** One static page illustration at a time. Values, focus and actions stay native. */
internal class ChildHubArtView(ctx:Context):View(ctx){
    private val paint=Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private var bitmap:Bitmap?=null
    private var page=""
    fun show(key:String){
        if(page==key&&bitmap!=null)return
        page=key
        bitmap=runCatching{context.assets.open("www/assets/adventure/hub-$key-v1.webp").use{BitmapFactory.decodeStream(it,null,BitmapFactory.Options().apply{inPreferredConfig=Bitmap.Config.RGB_565;inSampleSize=if(resources.displayMetrics.widthPixels<=1280)2 else 1})}}.getOrNull()
        invalidate()
    }
    override fun onDraw(canvas:Canvas){super.onDraw(canvas);canvas.drawColor(ForestUI.cream);bitmap?.let{canvas.drawBitmap(it,null,RectF(0f,0f,width.toFloat(),height.toFloat()),paint)}}
    override fun onAttachedToWindow(){super.onAttachedToWindow();if(page.isNotEmpty()&&bitmap==null)show(page)}
    override fun onDetachedFromWindow(){bitmap=null;super.onDetachedFromWindow()}
}
