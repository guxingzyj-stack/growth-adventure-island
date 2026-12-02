package com.kids.quizgate

import android.app.Activity
import android.app.AlertDialog
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.widget.*
import org.json.JSONObject
import java.util.concurrent.Executors

/** Only approved public metadata is cached. Media and authentication remain with the official service. */
class OfficialLessonsActivity : Activity() {
    private val worker=Executors.newSingleThreadExecutor()
    private lateinit var root:LinearLayout
    private var childId="";private var taskId="";private var mode="learn"
    private var subject="";private var bookId="";private var title="";private var chapter=""
    private var page=0;private var epoch=0
    private var lessons=listOf<JSONObject>()
    private fun px(v:Int)=(v*resources.displayMetrics.widthPixels/1920f).toInt()
    private fun heading(value:String,subtitle:String=""){
        root.removeAllViews()
        if(childId.isBlank()){
            root.addView(NativeUI.text(this,value,24).apply{setTextColor(ForestUI.ink);typeface=ForestUI.titleFont(this@OfficialLessonsActivity)})
            if(subtitle.isNotBlank())root.addView(NativeUI.text(this,subtitle,16).apply{setTextColor(ForestUI.ink)})
            return
        }
        val head=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL}
        head.background=GradientDrawable().apply{setColor(0xfffffcf2.toInt());cornerRadius=px(24).toFloat();setStroke(px(2).coerceAtLeast(1),0xffd9cfb4.toInt())}
        head.addView(NativeUI.text(this,value,24).apply{setTextColor(ForestUI.ink);typeface=ForestUI.titleFont(this@OfficialLessonsActivity);setPadding(px(24),px(14),px(24),px(8))})
        if(subtitle.isNotBlank())head.addView(NativeUI.text(this,subtitle,16).apply{setTextColor(ForestUI.ink);setPadding(px(24),0,px(24),px(14))})
        root.addView(head,LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=px(14)})
    }
    private fun grid(items:List<Pair<String,()->Unit>>){
        val scroll=ScrollView(this);val list=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL};scroll.addView(list);root.addView(scroll,LinearLayout.LayoutParams(-1,0,1f))
        val buttons=mutableListOf<Button>()
        items.chunked(2).forEach{row->val line=LinearLayout(this);row.forEach{item->val b=ForestUI.button(this,item.first).apply{gravity=Gravity.CENTER_VERTICAL or Gravity.LEFT;setPadding(px(24),px(10),px(24),px(10));setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX,px(32).toFloat());setOnClickListener{item.second()}};line.addView(b,LinearLayout.LayoutParams(0,px(142),1f).apply{setMargins(px(8),px(8),px(8),px(8))});buttons.add(b)};if(row.size==1)line.addView(android.view.View(this),LinearLayout.LayoutParams(0,1,1f));list.addView(line)}
        buttons.forEachIndexed{i,b->b.nextFocusLeftId=buttons[if(i%2==1)i-1 else i].id;b.nextFocusRightId=buttons[if(i%2==0&&i+1<buttons.size)i+1 else i].id;if(i>=2)b.nextFocusUpId=buttons[i-2].id;if(i+2<buttons.size)b.nextFocusDownId=buttons[i+2].id}
        buttons.firstOrNull()?.requestFocus()
    }
    private fun footer(back:()->Unit,previous:(()->Unit)?=null,next:(()->Unit)?=null){val bar=LinearLayout(this).apply{gravity=Gravity.CENTER_VERTICAL};root.addView(bar,LinearLayout.LayoutParams(-1,px(96)))
        fun add(label:String,enabled:Boolean=true,action:()->Unit){bar.addView(ForestUI.button(this,label).apply{isEnabled=enabled;setOnClickListener{action()}},LinearLayout.LayoutParams(px(240),px(78)).apply{setMargins(px(8),0,px(8),0)})}
        if(previous!=null||next!=null){add("上一页",page>0){previous?.invoke()};add("下一页",next!=null){next?.invoke()}}
        add("返回",true,back)
    }
    override fun onCreate(state:Bundle?){super.onCreate(state)
        childId=intent.getStringExtra("childId") ?: "";taskId=intent.getStringExtra("taskId") ?: "";mode=intent.getStringExtra("mode") ?: "learn";bookId=intent.getStringExtra("bookId") ?: ""
        if(childId.isNotBlank()){val valid=runCatching{val f=LearningTasks.snapshot(this,childId).getJSONObject("task").getJSONObject("flow");f.getString("id")==taskId&&f.getString("stage")=="choose"&&FamilyStore.activeId(Prefs.tv(this))==childId}.getOrDefault(false);if(!valid){finish();return}}
        root=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(px(if(childId.isBlank())100 else 760),px(48),px(85),px(40));keepScreenOn=true}
        if(childId.isBlank()){root.setBackgroundColor(ForestUI.cream);setContentView(root)}else{
            val pageFrame=FrameLayout(this)
            pageFrame.addView(ChildHubArtView(this).apply{show("journey")},FrameLayout.LayoutParams(-1,-1))
            pageFrame.addView(root,FrameLayout.LayoutParams(-1,-1));setContentView(pageFrame)
        }
        if(bookId.isBlank())renderBooks()else{val book=runCatching{OfficialCatalog.book(this,bookId)}.getOrNull() ?: run{finish();return};if(childId.isNotBlank()&&!books().any{it.getString("id")==bookId}){finish();return};title=book.getString("title");load()}
    }
    private fun books():List<JSONObject>{val a=OfficialCourseLibrary.allowedBooks(this,childId);return (0 until a.length()).map{a.getJSONObject(it)}}
    private fun renderBooks(){if(childId.isBlank()){finish();return};epoch++;val all=books();val subjects=all.map{it.optString("subject")}.distinct();if(subject.isBlank()&&subjects.size==1)subject=subjects[0]
        if(subject.isBlank()&&subjects.size>1){heading("选学科","方向键选择 · 确认打开");grid(subjects.map{s->s to {subject=s;renderBooks()}});footer({finish()});return}
        heading("选教材",subject)
        val filtered=all.filter{subject.isBlank()||it.optString("subject")==subject}
        if(filtered.isEmpty())root.addView(NativeUI.text(this,"还没添加教材，请家长帮忙。",18))
        grid(filtered.map{b->b.getString("title") to {bookId=b.getString("id");title=b.getString("title");chapter="";page=0;load()}})
        footer({if(subjects.size>1){subject="";renderBooks()}else finish()})
    }
    private fun load(){val current=++epoch;heading(title,"正在打开目录…");footer({bookId="";renderBooks()})
        worker.execute{try{val loaded=OfficialCourseLibrary.load(this,bookId);val units=runCatching{OfficialCourseLibrary.units(this,bookId)}.getOrDefault(emptyMap());val bank=BankStore.catalog(this);val profile=if(childId.isNotBlank())Kv.readCfg(Prefs.tv(this),childId).getJSONObject("profile") else null
            val result=(0 until loaded.length()).map{n->val c=JSONObject(loaded.getJSONObject(n).toString());units[c.optString("chapterId")]?.let{c.put("unitTitle",it)};if(profile!=null)c.put("grade",profile.getInt("grade")).put("availableQuestions",CoursePracticeStore.pool(this,c,bank,profile).size);c}
            runOnUiThread{if(!isDestroyed&&current==epoch){lessons=result;renderChapters()}}
        }catch(_:Exception){runOnUiThread{if(!isDestroyed&&current==epoch){heading(title,"目录没打开");root.addView(ForestUI.button(this,"再试一次").apply{setOnClickListener{load()}});footer({bookId="";renderBooks()})}}}}
    }
    private fun group(row:JSONObject)=row.optString("unitTitle",row.optString("chapter","本册课程"))
    private fun hasGroups()=lessons.groupBy{group(it)}.let{it.size>1&&it.size<lessons.size}
    private fun renderChapters(){val groups=lessons.groupBy{group(it)};if(!hasGroups()){chapter="";renderLessons();return}
        heading(title,"${if(childId.isBlank())"选择单元" else "选单元"} · ${lessons.size} 课")
        grid(groups.map{(name,rows)->"$name\n${rows.size}课" to {chapter=name;page=0;renderLessons()}});footer({bookId="";renderBooks()})
    }
    private fun modes(){if(childId.isBlank())return;val settings=LearningTasks.snapshot(this,childId).getJSONObject("settings").getJSONArray("modes");val bar=LinearLayout(this);root.addView(bar)
        for(i in 0 until settings.length()){val m=settings.getString(i);bar.addView(ForestUI.button(this,mapOf("learn" to "只学习","practice" to "只练习","both" to "先学后练")[m] ?: m,m==mode).apply{isSelected=m==mode;setOnClickListener{mode=m;renderLessons()}},LinearLayout.LayoutParams(px(255),px(76)).apply{setMargins(px(6),0,px(6),px(10))})}
    }
    private fun renderLessons(){val rows=lessons.filter{chapter.isBlank()||group(it)==chapter};val history=if(childId.isBlank())null else Kv.readTv(Prefs.tv(this),childId).optJSONArray("courseHistory")
        val done=if(history==null)emptySet()else (0 until history.length()).map{history.getJSONObject(it).optString("courseId")}.toSet()
        heading(chapter.ifBlank{title},"${rows.size}课 · 第${page+1}/${((rows.size+5)/6).coerceAtLeast(1)}页");modes()
        grid(rows.drop(page*6).take(6).map{r->val status=if(r.getString("id") in done)"已学过" else "待学习";val practice=if(childId.isBlank())"浏览课程" else if(r.optInt("availableQuestions")==0)"仅学习视频" else "配套${r.optInt("availableQuestions")}题";"${r.getString("title")}\n$status · $practice" to {choose(r)}})
        footer({if(hasGroups()){chapter="";renderChapters()}else{bookId="";renderBooks()}},{if(page>0){page--;renderLessons()}},if((page+1)*6<rows.size)({page++;renderLessons()})else null)
    }
    private fun choose(row:JSONObject){
        fun begin(selected:String){try{if(childId.isBlank()){LearningVideoActivity.previewLesson(this,bookId,row.getString("activityId"),row.getString("chapterId"));return}
            val reply=LearningTasks.action(this,JSONObject().put("childId",childId).put("taskId",taskId).put("action","choose").put("courseId",row.getString("id")).put("mode",selected));if(selected=="learn"&&reply.getJSONObject("task").getJSONObject("flow").getString("stage")=="learning")LearningVideoActivity.open(this,childId,taskId);else GateService.live?.onWebNotify("trigger","{}");finish()
        }catch(e:Exception){Toast.makeText(this,e.message ?: "暂不能开始本课",Toast.LENGTH_LONG).show()}}
        if(childId.isNotBlank()&&mode!="learn"&&row.optInt("availableQuestions")==0){val a=LearningTasks.snapshot(this,childId).getJSONObject("settings").getJSONArray("modes");val canLearn=(0 until a.length()).any{a.getString(it)=="learn"};val dialog=AlertDialog.Builder(this).setTitle("本课暂时只有视频").setMessage(if(canLearn)"可以先学习视频，配套练习由家长补充后开放。" else "请换一课，或请家长开放只学习模式。").setNegativeButton("换一课",null);if(canLearn)dialog.setPositiveButton("只学习"){_,_->begin("learn")};dialog.show()}else begin(mode)
    }
    override fun onBackPressed(){if(childId.isBlank()){finish();return};when{bookId.isBlank()->{subject="";renderBooks();if(books().map{it.optString("subject")}.distinct().size<=1)finish()};chapter.isNotBlank()&&hasGroups()->{chapter="";renderChapters()};else->{bookId="";renderBooks()}}}
    override fun onResume(){super.onResume();LearningVideoActivity.visible=true;GateService.live?.setOurAppForeground(true)}
    override fun onPause(){LearningVideoActivity.visible=false;GateService.live?.setOurAppForeground(false);super.onPause()}
    override fun onDestroy(){epoch++;worker.shutdownNow();super.onDestroy()}
}
