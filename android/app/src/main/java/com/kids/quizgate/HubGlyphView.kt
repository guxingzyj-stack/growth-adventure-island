package com.kids.quizgate

import android.content.Context
import android.graphics.*
import android.view.View
import kotlin.math.cos
import kotlin.math.sin

/** Small static vectors, with no WebView or bitmap cache. */
internal class HubGlyphView(ctx:Context,private val kind:String,private val value:String="",private val fraction:Float=0f):View(ctx){
    private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
    override fun onDraw(c:Canvas){
        super.onDraw(c);val scale=minOf(width,height)/100f;c.save();c.translate((width-100*scale)/2,(height-100*scale)/2);c.scale(scale,scale)
        paint.color=ForestUI.ink;paint.strokeWidth=5f;paint.style=Paint.Style.STROKE;paint.strokeCap=Paint.Cap.ROUND
        when(kind){
            "level"->{paint.color=0xffe5dfc9.toInt();paint.strokeWidth=8f;c.drawCircle(50f,50f,43f,paint);paint.color=ForestUI.gold;c.drawArc(RectF(7f,7f,93f,93f),-90f,360*fraction.coerceIn(0f,1f),false,paint);paint.style=Paint.Style.FILL;paint.color=ForestUI.ink;paint.typeface=ForestUI.titleFont(context);paint.textAlign=Paint.Align.CENTER;paint.textSize=23f;c.drawText(value,50f,58f,paint)}
            "coin"->{paint.color=ForestUI.gold;c.drawCircle(50f,50f,35f,paint);c.drawCircle(50f,50f,26f,paint);c.drawLine(50f,32f,50f,68f,paint);c.drawLine(37f,44f,63f,44f,paint);c.drawLine(37f,55f,63f,55f,paint)}
            "time"->{c.drawCircle(50f,50f,36f,paint);c.drawLine(50f,25f,50f,50f,paint);c.drawLine(50f,50f,69f,60f,paint)}
            "book"->{c.drawRoundRect(17f,19f,83f,80f,7f,7f,paint);c.drawLine(50f,20f,50f,80f,paint);c.drawLine(27f,34f,40f,34f,paint);c.drawLine(60f,34f,73f,34f,paint)}
            "gift"->{c.drawRoundRect(20f,43f,80f,82f,4f,4f,paint);c.drawRect(15f,31f,85f,46f,paint);c.drawLine(50f,31f,50f,82f,paint);c.drawOval(RectF(29f,12f,50f,31f),paint);c.drawOval(RectF(50f,12f,71f,31f),paint)}
            else->{val p=Path();for(i in 0..9){val a=(-90+i*36)*Math.PI/180;val r=if(i%2==0)38 else 18;val x=50+cos(a).toFloat()*r;val y=50+sin(a).toFloat()*r;if(i==0)p.moveTo(x,y)else p.lineTo(x,y)};p.close();paint.color=ForestUI.gold;paint.style=Paint.Style.FILL;c.drawPath(p,paint)}
        };c.restore()
    }
}
