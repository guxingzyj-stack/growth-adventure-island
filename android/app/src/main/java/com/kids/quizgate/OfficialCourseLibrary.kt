package com.kids.quizgate

import android.content.Context
import android.net.Uri
import android.util.AtomicFile
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.TimeUnit

/** Public course metadata, persisted separately from family settings and the base bank. */
object OfficialCourseLibrary {
    private val client=OkHttpClient.Builder().connectTimeout(10,TimeUnit.SECONDS).readTimeout(20,TimeUnit.SECONDS).callTimeout(30,TimeUnit.SECONDS).followRedirects(false).build()
    private val locks=java.util.concurrent.ConcurrentHashMap<String,Any>()
    private val memory=java.util.concurrent.ConcurrentHashMap<String,JSONArray>()
    fun trimMemory(){memory.clear();client.dispatcher.executorService.execute{runCatching{client.connectionPool.evictAll()}}}
    private fun file(ctx:Context,id:String)=AtomicFile(File(ctx.filesDir,"official-courses/$id.json").apply { parentFile?.mkdirs() })
    private val practiceMetadata=listOf("curriculumId","moduleId","moduleOrder","order","diagnosticGroup","kpIds","unitIds","objectives","questionIds","requiredCapabilities","capabilityLabels","questionCapabilities","alignment","referenceStatus","primarySource","concepts","bounds","sourceDigest","sourceEvidence","assessmentKind","preparation")
    private fun linkPractice(ctx:Context,bookId:String,courses:JSONArray):JSONArray {
        val matched = JSONArray()
        for(n in 0 until courses.length()){
            val course=courses.getJSONObject(n);val id=course.getString("id");val chapter=course.optString("chapterId");val activity=course.optString("activityId")
            // Old catalog caches may contain metadata inherited by chapter only. Rebuild it by full lesson ID.
            if(course.has("pairedCourseId")){
                course.remove("pairedCourseId");practiceMetadata.forEach{course.remove(it)}
                course.put("objectives",JSONArray(listOf("学习："+course.getString("title"))))
                    .put("kpIds",JSONArray(listOf("official:$chapter"))).put("unitIds",JSONArray()).put("questionIds",JSONArray())
            }
            if(bookId!=course.optString("bookId")||id!="official:$bookId:$activity:$chapter")continue
            if (!CourseWebPolicy.matchesLesson(course)) continue
            matched.put(course)
            val paired=PrimaryCourses.find(ctx,id,course.optInt("grade")) ?: LearningTasks.linkedCourse(ctx,id) ?: continue
            if (!CourseWebPolicy.matchesLesson(paired)) continue
            for(key in practiceMetadata)if(paired.has(key))course.put(key,paired.get(key))
            course.put("pairedCourseId",paired.getString("id"))
        }
        return matched
    }
    private fun read(url:String,bookId:String,quick:Boolean=false):String {
        val u=Uri.parse(url)
        require(u.scheme=="https"&&Regex("bdcs-file-[123]\\.ykt\\.cbern\\.com\\.cn").matches(u.host ?: "")&&u.userInfo==null&&u.port in listOf(-1,443)&&u.query==null)
        require(u.path=="/zxx_secondary/ndrv2/national_lesson/trees/$bookId.json"||Regex("/zxx_secondary/ndrs/national_lesson/teachingmaterials/$bookId/resources/(parts|part_[0-9]+)\\.json").matches(u.path ?: ""))
        return (if(quick)client.newBuilder().callTimeout(4,TimeUnit.SECONDS).build() else client).newCall(Request.Builder().url(url).build()).execute().use { r -> require(r.isSuccessful){"官方课时目录暂不可用"};val out=ByteArrayOutputStream();r.body!!.byteStream().use { s -> val b=ByteArray(8192);while(true){val n=s.read(b);if(n<0)break;require(out.size()+n<=8*1024*1024);out.write(b,0,n)} };out.toString("UTF-8") }
    }
    fun cached(ctx:Context,bookId:String):JSONArray? {
        OfficialCatalog.book(ctx,bookId)
        memory[bookId]?.let{return it}
        return runCatching { linkPractice(ctx,bookId,JSONObject(String(file(ctx,bookId).readFully(),Charsets.UTF_8)).getJSONArray("courses")).also{memory[bookId]=it} }.getOrNull()
    }
    fun load(ctx:Context,bookId:String,refresh:Boolean=false):JSONArray = synchronized(locks.getOrPut(bookId){Any()}) {
        val book=OfficialCatalog.book(ctx,bookId)
        if(!refresh)cached(ctx,bookId)?.let{return@synchronized it}
        val base="https://bdcs-file-2.ykt.cbern.com.cn/zxx_secondary"
        val chapters=linkedMapOf<String,String>()
        fun walk(rows:JSONArray){for(i in 0 until rows.length()){val n=rows.getJSONObject(i);if(n.optJSONObject("custom_properties")?.optBoolean("hidden")==true)continue;chapters[n.getString("id")]=n.getString("title");n.optJSONArray("child_nodes")?.let{walk(it)}}}
        walk(JSONArray(read("$base/ndrv2/national_lesson/trees/$bookId.json",bookId)))
        val parts=JSONArray(read("$base/ndrs/national_lesson/teachingmaterials/$bookId/resources/parts.json",bookId));require(parts.length()<=32)
        val found=linkedMapOf<String,JSONObject>()
        for(i in 0 until parts.length()){
            val rows=JSONArray(read(parts.getString(i),bookId))
            for(n in 0 until rows.length()){
                val r=rows.getJSONObject(n);if(r.optString("status")!="ONLINE"||r.optString("resource_type_code")!="national_lesson")continue
                val books=r.optJSONArray("teachmeterial_ids") ?: continue;if((0 until books.length()).none{books.optString(it)==bookId})continue
                val paths=r.optJSONArray("chapter_paths") ?: continue
                val chapter=(0 until paths.length()).map{paths.getString(it).substringAfterLast('/')}.firstOrNull{it in chapters} ?: continue
                val activity=r.getString("id");if(!Regex("[a-fA-F0-9-]{36}").matches(activity))continue
                val id="official:$bookId:$activity:$chapter";val title=r.getString("title")
                val url=Uri.parse("https://basic.smartedu.cn/syncClassroom/classActivity").buildUpon().appendQueryParameter("activityId",activity).appendQueryParameter("chapterId",chapter).appendQueryParameter("teachingmaterialId",bookId).appendQueryParameter("fromPrepare","0").build().toString()
                val semester=when(book.getString("volume")){"上册"->1;"下册"->2;else->0}
                found[id]=JSONObject().put("id",id).put("bookId",bookId).put("activityId",activity).put("chapterId",chapter).put("title",title).put("grade",book.getInt("grade")).put("semester",semester).put("subject",book.getString("subject")).put("publisher",book.getString("publisher")).put("edition",book.getString("title")).put("chapter",chapters[chapter]).put("format","video").put("videoOnly",true)
                    .put("sourceName","国家中小学智慧教育平台").put("objectives",JSONArray(listOf("学习：$title"))).put("kpIds",JSONArray(listOf("official:$chapter"))).put("unitIds",JSONArray()).put("questionIds",JSONArray())
                    .put("webResource",JSONObject().put("title",title).put("source","国家中小学智慧教育平台").put("url",url).put("primary",true).put("requiresLogin",true))
            }
        }
        val result=JSONObject().put("bookId",bookId).put("updatedAt",System.currentTimeMillis()).put("courses",linkPractice(ctx,bookId,JSONArray(found.values)));memory[bookId]=result.getJSONArray("courses");if(memory.size>16)memory.keys.firstOrNull{it!=bookId}?.let{memory.remove(it)};val f=file(ctx,bookId);val stream=f.startWrite();try{stream.write(result.toString().toByteArray(Charsets.UTF_8));f.finishWrite(stream)}catch(e:Exception){f.failWrite(stream);throw e};result.getJSONArray("courses")
    }
    /** Unit names are public tree metadata. A short timeout falls back to the already cached lessons. */
    fun units(ctx:Context,bookId:String):Map<String,String>{
        OfficialCatalog.book(ctx,bookId)
        val cache=java.io.File(ctx.filesDir,"official-units/$bookId.json")
        val saved=runCatching{JSONObject(cache.readText())}.getOrNull()
        if(saved!=null)return saved.keys().asSequence().associateWith{saved.getString(it)}
        val tree=JSONArray(read("https://bdcs-file-2.ykt.cbern.com.cn/zxx_secondary/ndrv2/national_lesson/trees/$bookId.json",bookId,true));val names=linkedMapOf<String,String>()
        fun walk(nodes:JSONArray,unit:String){for(n in 0 until nodes.length()){val row=nodes.getJSONObject(n);if(row.optJSONObject("custom_properties")?.optBoolean("hidden")==true)continue;val title=unit.ifBlank{row.getString("title")};names[row.getString("id")]=title;row.optJSONArray("child_nodes")?.let{walk(it,title)}}}
        walk(tree,"");cache.parentFile?.mkdirs();val file=AtomicFile(cache);val stream=file.startWrite();try{stream.write(JSONObject(names as Map<*,*>).toString().toByteArray(Charsets.UTF_8));file.finishWrite(stream)}catch(e:Exception){file.failWrite(stream);throw e};return names
    }
    fun bookIds(cfg:JSONObject):List<String>{val a=cfg.getJSONObject("gate").optJSONObject("learning")?.optJSONArray("bookIds") ?: JSONArray();return (0 until a.length()).map{a.getString(it)}}
    fun fits(book:JSONObject,profile:JSONObject):Boolean {val grades=book.getJSONArray("applicableGrades");val grade=profile.getInt("grade");val s=profile.getInt("semester");val volume=book.getString("volume");return (grades.length()==0||(0 until grades.length()).any{grades.getInt(it)==grade})&&(s==0||volume!in listOf("上册","下册")||volume==(if(s==1)"上册" else "下册"))}
    fun allowedBooks(ctx:Context,id:String):JSONArray {val cfg=Kv.readCfg(Prefs.tv(ctx),id);return JSONArray(bookIds(cfg).mapNotNull{runCatching{OfficialCatalog.book(ctx,it)}.getOrNull()}.filter{fits(it,cfg.getJSONObject("profile"))})}
    fun course(ctx:Context,courseId:String):JSONObject {
        val match=Regex("^official:([a-fA-F0-9-]{36}):([a-fA-F0-9-]{36}):([a-fA-F0-9-]{36})$").matchEntire(courseId) ?: throw IllegalArgumentException("课程编号无效")
        val rows=cached(ctx,match.groupValues[1]) ?: throw IllegalArgumentException("请先打开该教材的课时目录")
        return (0 until rows.length()).map{rows.getJSONObject(it)}.firstOrNull{it.getString("id")==courseId}?.let{JSONObject(it.toString())} ?: throw IllegalArgumentException("该课时不在已核对的官方目录中")
    }
    fun allowedCourse(ctx:Context,id:String,courseId:String):JSONObject {
        val c=course(ctx,courseId);val cfg=Kv.readCfg(Prefs.tv(ctx),id);val b=OfficialCatalog.book(ctx,c.getString("bookId"))
        require(c.getString("bookId") in bookIds(cfg)&&fits(b,cfg.getJSONObject("profile"))){"此教材不在家长给当前孩子开放的范围内"}
        return c.put("grade",cfg.getJSONObject("profile").getInt("grade"))
    }
}
