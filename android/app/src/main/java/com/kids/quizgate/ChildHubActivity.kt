package com.kids.quizgate

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.concurrent.Executors

/** 孩子只查看自己的成长/兑换状态、申请奖励或发起复习，不能修改家长规则。 */
class ChildHubActivity : Activity() {
    private lateinit var root: LinearLayout
    private lateinit var art:ChildHubArtView
    private lateinit var content: LinearLayout
    private var childId=""
    private var page="growth"
    private var detail=""
    private lateinit var back:Button
    private var rewards=JSONObject()
    private val worker=Executors.newSingleThreadExecutor()
    private val tabs=mutableListOf<Button>()
    private var renderEpoch=0
    private data class BadgeArt(val asset:String,val note:String,val color:Int)
    private val badgeArt=mapOf(
        "启程徽章" to BadgeArt("first-steps","完成第一次冒险",0xfffff1cd.toInt()),
        "复习达人" to BadgeArt("review-master","完成一次复习",0xffeaf4dc.toInt()),
        "坚持之星" to BadgeArt("streak-star","连续 3 天获得成长星",0xffe9eef9.toInt())
    )
    private val badgeImages=mutableMapOf<String,android.graphics.Bitmap?>()
    private fun px(v: Int)=(v*resources.displayMetrics.widthPixels/1920f).toInt()
    private fun text(value:String,size:Int=34,bold:Boolean=false)=TextView(this).apply{
        text=value;setTextSize(TypedValue.COMPLEX_UNIT_PX,px(size).toFloat());setTextColor(ForestUI.ink)
        if(bold)typeface=ForestUI.titleFont(this@ChildHubActivity);includeFontPadding=false;setPadding(0,px(6),0,px(6))
    }
    private fun action(value:String,primary:Boolean=false,run:()->Unit)=ForestUI.button(this,value,primary).apply{
        layoutParams=LinearLayout.LayoutParams(-1,-2).apply{setMargins(0,px(8),0,px(8))};minimumHeight=px(78);setOnClickListener{run()}
    }
    private fun readable(value:String,size:Int=32)=text(value,size).apply{isFocusable=true;isFocusableInTouchMode=true;setPadding(px(12),px(12),px(12),px(12));setOnFocusChangeListener{_,focused->setBackgroundColor(if(focused)Color.rgb(255,239,184) else ForestUI.cream)}}
    private fun rows(a:JSONArray?)=if(a==null) emptyList() else (0 until a.length()).map{a.getJSONObject(it)}
    private fun child()=rows(rewards.optJSONArray("children")).find{it.optString("id")==childId} ?: JSONObject()
    private fun panel()=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(px(28),px(20),px(28),px(20));background=android.graphics.drawable.GradientDrawable().apply{setColor(0xfffffdf5.toInt());cornerRadius=px(25).toFloat();setStroke(px(2).coerceAtLeast(1),0xffded4bb.toInt())}}
    private fun pill(value:String,fill:Int,ink:Int)=text(value,28,true).apply{
        gravity=Gravity.CENTER;setTextColor(ink);setPadding(px(16),px(8),px(16),px(8));background=android.graphics.drawable.GradientDrawable().apply{setColor(fill);cornerRadius=px(28).toFloat()}
    }
    private fun line(vararg views:View,height:Int)=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL;views.forEach{addView(it,LinearLayout.LayoutParams(0,px(height),1f).apply{setMargins(px(8),px(8),px(8),px(8))})}}
    private fun metric(kind:String,value:String,label:String)=panel().apply{val h=LinearLayout(this@ChildHubActivity).apply{gravity=Gravity.CENTER_VERTICAL};h.addView(HubGlyphView(this@ChildHubActivity,kind),LinearLayout.LayoutParams(px(65),px(65)));h.addView(text(value,48,true).apply{setPadding(0,0,0,0)},LinearLayout.LayoutParams(0,-1,1f).apply{marginStart=px(18)});addView(h,LinearLayout.LayoutParams(-1,px(80)));addView(text(label,28).apply{setPadding(0,0,0,0)},LinearLayout.LayoutParams(-1,px(48)))}
    private fun empty(title:String,note:String)=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL;val image=ImageView(this@ChildHubActivity);assets.open("www/assets/adventure/guide-spirit-xingya-v1.png").use{image.setImageBitmap(android.graphics.BitmapFactory.decodeStream(it,null,android.graphics.BitmapFactory.Options().apply{inSampleSize=2}))};addView(image,LinearLayout.LayoutParams(px(230),px(230)));addView(LinearLayout(this@ChildHubActivity).apply{orientation=LinearLayout.VERTICAL;addView(text(title,44,true));addView(text(note,30))},LinearLayout.LayoutParams(0,-2,1f).apply{marginStart=px(35)})}
    private fun show(next:String){detail=next;render();back.requestFocus()}
    private fun badgeCard(name:String)=panel().apply{
        gravity=Gravity.CENTER;val spec=badgeArt[name]
        val bitmap=spec?.let{badgeImages.getOrPut(it.asset){runCatching{
            assets.open("www/assets/adventure/badges/${it.asset}-v1.webp").use{stream->android.graphics.BitmapFactory.decodeStream(stream)}
        }.getOrNull()}}
        if(spec!=null)(background as android.graphics.drawable.GradientDrawable).setColor(spec.color)
        val size=px(176)
        val emblem=if(bitmap==null)HubGlyphView(this@ChildHubActivity,"star") else ImageView(this@ChildHubActivity).apply{
            scaleType=ImageView.ScaleType.FIT_CENTER;setImageBitmap(bitmap);importantForAccessibility=View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        addView(emblem,LinearLayout.LayoutParams(size,size))
        addView(text(name,34,true).apply{gravity=Gravity.CENTER},LinearLayout.LayoutParams(-1,-2))
        if(spec!=null)addView(text(spec.note,24).apply{gravity=Gravity.CENTER},LinearLayout.LayoutParams(-1,-2))
    }
    override fun onCreate(state:Bundle?){
        super.onCreate(state);CrashCatcher.install(this)
        childId=FamilyStore.activeId(Prefs.tv(this));page=state?.getString("page") ?: intent.getStringExtra("page") ?: "growth"
        if(page !in listOf("growth","rewards","review"))page="growth"
        window.decorView.systemUiVisibility=View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        root=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(px(80),px(32),px(80),px(40))}
        val head=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL;setPadding(px(20),0,px(20),0);background=android.graphics.drawable.GradientDrawable().apply{setColor(0xeefFF9ec.toInt());cornerRadius=px(25).toFloat()}}
        head.addView(text("成长冒险岛 · "+FamilyStore.child(Prefs.tv(this),childId).optString("name"),38,true),LinearLayout.LayoutParams(0,-2,1f))
        head.addView(text("方向键选择 · 确认打开",26));root.addView(head,LinearLayout.LayoutParams(-1,px(76)))
        val nav=LinearLayout(this);listOf("我的成长","我的奖励","复习挑战").forEachIndexed{i,title->val key=listOf("growth","rewards","review")[i];val b=ForestUI.button(this,title).apply{setOnClickListener{page=key;detail="";render()}};nav.addView(b,LinearLayout.LayoutParams(0,px(78),1f).apply{setMargins(px(6),0,px(6),0)});tabs.add(b)};root.addView(nav)
        val scroll=ScrollView(this);content=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(px(10),px(20),px(10),px(20))};scroll.addView(content)
        val body=LinearLayout(this);body.addView(View(this),LinearLayout.LayoutParams(px(680),-1));body.addView(scroll,LinearLayout.LayoutParams(0,-1,1f));root.addView(body,LinearLayout.LayoutParams(-1,0,1f))
        val footer=LinearLayout(this);back=action("返回营地"){if(detail.isEmpty())finish()else show("")};footer.addView(back,LinearLayout.LayoutParams(px(280),px(80)).apply{marginEnd=px(24)});footer.addView(action("刷新"){render()},LinearLayout.LayoutParams(px(200),px(80)));root.addView(footer)
        art=ChildHubArtView(this);val frame=FrameLayout(this);frame.addView(art,FrameLayout.LayoutParams(-1,-1));frame.addView(root,FrameLayout.LayoutParams(-1,-1));setContentView(frame);render();tabs[listOf("growth","rewards","review").indexOf(page)].requestFocus()
    }
    override fun onSaveInstanceState(out:Bundle){out.putString("page",page);super.onSaveInstanceState(out)}
    private fun render(){
        if(isFinishing||isDestroyed)return
        renderEpoch++
        art.show(page)
        rewards=RewardStore.snapshot(Prefs.tv(this));content.removeAllViews()
        back.text=if(detail.isEmpty())"返回营地" else "返回上一页"
        tabs.forEachIndexed{i,b->b.isSelected=page==listOf("growth","rewards","review")[i];b.background=ForestUI.button(this,b.text.toString(),b.isSelected).background}
        when(page){"rewards"->renderRewards();"review"->renderReview();else->renderGrowth()}
    }
    private fun renderGrowth(){
        val c=child()
        if(detail=="rank"){
            content.addView(text("本周坚持榜",44,true))
            val rank=rows(rewards.optJSONArray("children")).filter{!it.optBoolean("archived")&&it.optBoolean("enabled")}.sortedByDescending{it.optInt("activeDays")}
            rank.forEachIndexed{i,r->var n=i;while(n>0&&rank[n-1].optInt("activeDays")==r.optInt("activeDays"))n--;val row=panel();val h=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL};h.addView(pill("${n+1}",0xffffe4a3.toInt(),0xff754b0c.toInt()),LinearLayout.LayoutParams(-2,-2).apply{marginEnd=px(18)});h.addView(text(r.optString("name"),36,true),LinearLayout.LayoutParams(0,-2,1f));h.addView(text("本周学习 ${r.optInt("activeDays")} 天",30));row.addView(h)
                val dots=LinearLayout(this);repeat(7){j->dots.addView(View(this).apply{background=android.graphics.drawable.GradientDrawable().apply{shape=android.graphics.drawable.GradientDrawable.OVAL;setColor(if(j<r.optInt("activeDays"))0xff548460.toInt()else 0xffe5dfcc.toInt())}},LinearLayout.LayoutParams(px(23),px(23)).apply{setMargins(0,px(6),px(13),0)})};row.addView(dots);content.addView(row,LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=px(12)})};return
        }
        if(detail=="badges"){
            content.addView(text("我的徽章",44,true));val a=c.optJSONArray("badges");val badges=if(a==null)emptyList()else(0 until a.length()).map{a.getString(it)}
            if(badges.isEmpty())content.addView(empty("第一枚徽章，等你来拿","认真学、坚持练，一点点积累。"))
            badges.chunked(3).forEach{group->
                val cards:List<View> = group.map(::badgeCard)+List(3-group.size){View(this)}
                content.addView(line(*cards.toTypedArray(),height=320))
            };return
        }
        val next=c.optInt("nextXp",30).coerceAtLeast(1);val xp=c.optInt("levelXp").coerceIn(0,next)
        val hero=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL;setPadding(px(28),px(12),px(28),px(12));background=panel().background}
        hero.addView(HubGlyphView(this,"level","Lv.${c.optInt("level")}",xp.toFloat()/next),LinearLayout.LayoutParams(px(225),px(225)))
        hero.addView(LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;addView(text(c.optString("title"),48,true));addView(text("再得 ${next-xp} 经验就升级",36));addView(text("$xp / $next 经验",26))},LinearLayout.LayoutParams(0,-2,1f).apply{marginStart=px(50)});content.addView(hero)
        content.addView(line(metric("coin","${c.optInt("coins")}","可用积分"),metric("star","${c.optInt("stars")}","本周成长星"),metric("time","${c.optInt("streak")}","连续学习 · 天"),height=180))
        content.addView(line(action("我的徽章"){show("badges")},action("本周坚持榜"){show("rank")},height=80))
    }
    private val statuses=mapOf("pending" to "等家长同意","approved" to "已同意 · 待使用","applied" to "本轮可用","used" to "已使用","fulfilled" to "已兑现","rejected" to "未同意","cancelled" to "已取消")
    private fun renderRewards(){
        val c=child();val requests=rows(rewards.optJSONArray("requests")).filter{it.optString("childId")==childId}
        if(detail=="requests"){
            content.addView(text("我的申请",44,true));if(requests.isEmpty())content.addView(empty("还没有申请","去看看喜欢的奖励吧。"))
            requests.asReversed().take(30).forEach{r->
                val p=panel();val status=r.optString("status");val h=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL}
                val colors=when(status){"pending"->0xffffedc4.toInt() to 0xff724810.toInt();"approved","applied","used","fulfilled"->0xffe6efdc.toInt() to 0xff285d41.toInt();else->0xffece9df.toInt() to 0xff48554a.toInt()}
                h.addView(text(r.optString("title"),34,true),LinearLayout.LayoutParams(0,-2,1f));h.addView(pill(statuses[status]?:"等待更新",colors.first,colors.second));p.addView(h)
                val at=SimpleDateFormat("MM-dd HH:mm",Locale.CHINA).format(java.util.Date(r.optLong("at")));p.addView(text(at,26));content.addView(p,LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=px(12)})
            };return
        }
        val heading=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL};heading.addView(text("我的积分  ${c.optInt("coins")}",46,true),LinearLayout.LayoutParams(0,-2,1f));heading.addView(action("我的申请"){show("requests")},LinearLayout.LayoutParams(px(280),px(78)));content.addView(heading)
        val catalog=rows(rewards.optJSONArray("catalog")).filter{it.optBoolean("enabled")};if(catalog.isEmpty())content.addView(empty("奖励还没准备好","先攒积分，请家长添加奖励。"))
        catalog.chunked(3).forEach{group->val row=LinearLayout(this);group.forEach{r->
            val existing=requests.firstOrNull{it.optString("rewardId")==r.optString("id")&&it.optString("status") in listOf("pending","approved","applied")};val enough=c.optInt("coins")>=r.optInt("cost")
            val state=if(existing!=null)statuses[existing.optString("status")]?:"等待更新" else if(enough)"可以申请" else "还差 ${r.optInt("cost")-c.optInt("coins")} 分"
            val card=panel().apply{id=View.generateViewId();isFocusable=enough&&existing==null;isFocusableInTouchMode=isFocusable;isClickable=isFocusable;isEnabled=isFocusable;background=ForestUI.button(this@ChildHubActivity,"",false).background
                addView(HubGlyphView(this@ChildHubActivity,if(r.optString("type")=="time")"time" else "gift"),LinearLayout.LayoutParams(px(60),px(60)))
                addView(text(r.optString("title"),30,true).apply{maxLines=2;ellipsize=android.text.TextUtils.TruncateAt.END},LinearLayout.LayoutParams(-1,px(112)))
                addView(text("${r.optInt("cost")} 积分",40,true).apply{setPadding(0,0,0,0)},LinearLayout.LayoutParams(-1,px(60)));addView(text(state,26).apply{setPadding(0,0,0,0)},LinearLayout.LayoutParams(-1,px(42)));contentDescription=r.optString("title")+"，${r.optInt("cost")}积分，"+state;setOnClickListener{if(enough&&existing==null)confirmReward(r)}
            };row.addView(card,LinearLayout.LayoutParams(0,px(325),1f).apply{setMargins(px(8),px(8),px(8),px(8))})
        };repeat(3-group.size){row.addView(View(this),LinearLayout.LayoutParams(0,1,1f))};content.addView(row)}
        content.addView(text("家长同意后扣积分；观看奖励下一轮使用。",26))
    }
    private fun confirmReward(r:JSONObject){
        val box=panel();box.gravity=Gravity.CENTER;box.addView(HubGlyphView(this,if(r.optString("type")=="time")"time" else "gift"),LinearLayout.LayoutParams(px(90),px(90)));box.addView(text(r.optString("title"),38,true).apply{gravity=Gravity.CENTER});box.addView(text("${r.optInt("cost")} 积分",48,true).apply{gravity=Gravity.CENTER});box.addView(text("家长同意后扣积分。",28).apply{gravity=Gravity.CENTER})
        val dialog=AlertDialog.Builder(this).setView(box).setNegativeButton("再想想",null).setPositiveButton("请家长同意"){_,_->try{RewardStore.request(Prefs.tv(this),childId,r.getString("id"));detail="requests";render();back.requestFocus()}catch(e:Exception){Toast.makeText(this,e.message,Toast.LENGTH_LONG).show();render()}}.create();dialog.setOnShowListener{listOf(AlertDialog.BUTTON_POSITIVE,AlertDialog.BUTTON_NEGATIVE).forEach{key->val b=dialog.getButton(key);ForestUI.restyle(b);b.minimumHeight=px(72);b.setPadding(px(24),0,px(24),0)};dialog.getButton(AlertDialog.BUTTON_NEGATIVE).requestFocus()};dialog.show()
    }
    private fun renderReview(){
        val epoch=renderEpoch;content.addView(empty("星芽正在整理","马上看看哪些内容可以再练练。"))
        worker.execute{try{
            val sp=Prefs.tv(this);val data=BankStore.catalog(this);val p=Kv.readCfg(sp,childId).getJSONObject("profile");val progress=Kv.readTv(sp,childId).getJSONObject("progress")
            fun contains(a:JSONArray?,v:String)=a!=null&&(0 until a.length()).any{a.optString(it)==v}
            val pool=rows(data.getJSONArray("questions")).filter{q->!contains(data.optJSONArray("disabled"),q.optString("id"))&&q.optInt("grade")==p.optInt("grade")&&(p.optInt("semester")==0||q.optInt("semester")==p.optInt("semester"))&&contains(p.optJSONArray("subjects"),q.optString("subject"))&&contains(p.optJSONArray("types"),q.optString("type"))&&(p.getJSONArray("unitIds").length()==0||contains(p.optJSONArray("unitIds"),q.optString("unitId")))}
            val practiced=pool.filter{(progress.optJSONObject(it.optString("id"))?.optInt("seen",0)?:0)>0}
            val wrong=practiced.filter{val s=progress.getJSONObject(it.getString("id"));s.optInt("wrong")>0&&s.optDouble("right")/s.optInt("seen").coerceAtLeast(1)<.8}
            val topics=wrong.groupBy{it.optString("unitId")}.map{(unit,questions)->(data.optJSONObject("units")?.optJSONObject(unit)?.optString("name")?.takeIf{it.isNotBlank()}?:questions.first().optString("subject","练习")) to questions.size}
            val batch=Kv.readCfg(sp,childId).getJSONObject("gate").optInt("batchQuestions",3)
            runOnUiThread{if(!isDestroyed&&!isFinishing&&page=="review"&&epoch==renderEpoch){
                content.removeAllViews();val pending=FamilyStore.ids(sp).any{FamilyStore.hasWork(sp,it)}
                if(practiced.isEmpty())content.addView(empty("先完成一次练习吧","练过的内容，会在这里等你复习。"))else{
                    content.addView(line(metric("book","${practiced.size}","已练过 · 题"),metric("star","${wrong.size}","再巩固 · 题"),height=175));content.addView(text(if(wrong.isEmpty())"复习一下，记得更牢" else "这次重点练",38,true))
                    if(topics.isEmpty())content.addView(text("从练过的内容里选题。",30))else topics.take(3).forEach{(title,count)->val row=panel();val h=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL};h.addView(text(title,32,true),LinearLayout.LayoutParams(0,-2,1f));h.addView(text("$count 题",30));row.addView(h);content.addView(row,LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=px(8)})}
                    if(topics.size>3)content.addView(text("还有 ${topics.size-3} 项，会陆续安排。",26))
                }
                content.addView(action(if(pending)"继续当前任务" else "开始复习",true){startReview()}.apply{isEnabled=pending||practiced.isNotEmpty()});content.addView(text(if(pending)"先完成进行中的任务。" else if(practiced.isNotEmpty())"一轮最多 $batch 题" else "",26))
            }}
        }catch(_:Exception){runOnUiThread{if(!isDestroyed&&page=="review"&&epoch==renderEpoch){content.removeAllViews();content.addView(empty("暂时没读到记录","点下方“刷新”再试一次。"))}}}}
    }
    private fun startReview(){try{
        synchronized(Kv){
            val sp=Prefs.tv(this);val f=FamilyStore.child(sp,childId);require(f.optBoolean("enabled",true)&&!f.optBoolean("archived")){"请家长确认孩子身份"}
            if(!FamilyStore.ids(sp).any{FamilyStore.hasWork(sp,it)}){val cfg=Kv.readCfg(sp,childId);val at=System.currentTimeMillis();cfg.getJSONObject("signal").put("forceAt",at).put("reviewAt",at);check(sp.edit().putString(FamilyStore.key(childId,Prefs.CFG_KEY),cfg.toString()).commit())}
        }
        startActivity(Intent(this,GateActivity::class.java));finish()
    }catch(e:Exception){Toast.makeText(this,e.message,Toast.LENGTH_LONG).show()}}
    override fun onResume(){super.onResume();GateService.managementVisible=true;GateService.appInForeground=true;GateService.live?.setOurAppForeground(true)}
    override fun onPause(){GateService.managementVisible=false;GateService.appInForeground=false;GateService.live?.setOurAppForeground(false);super.onPause()}
    override fun onDestroy(){worker.shutdownNow();super.onDestroy()}
    @Deprecated("Android back") override fun onBackPressed(){if(detail.isNotEmpty())show("")else super.onBackPressed()}
}
