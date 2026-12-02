package com.kids.quizgate

import org.json.JSONObject
import kotlin.math.ceil

/** Honest preview only; opening the home screen never creates or completes a task. */
internal object HomeTaskSummary {
    data class Preview(val title:String,val amount:String,val duration:String)
    fun of(cfg:JSONObject,pending:JSONObject?,study:JSONObject?,courseTitle:String=""):Preview{
        val learning=cfg.getJSONObject("gate").getJSONObject("learning");val flow=pending?.optJSONObject("flow")
        val count=pending?.optJSONArray("questionIds")?.length() ?: 0
        fun quiz(title:String,n:Int,remaining:Boolean=false):Preview=Preview(title,(if(remaining)"还有" else "练")+"${n.coerceAtLeast(0)}题","约${maxOf(1,ceil(n*0.75).toInt())}分钟 · 可慢慢想")
        if(count>0&&(flow==null||flow.optString("stage") in listOf("practice","studyQuiz")))return quiz(if(flow?.optBoolean("diagnostic")==true)"起点小测试" else flow?.optJSONObject("course")?.optString("title")?.takeIf{it.isNotBlank()} ?: "动脑小挑战",count-(pending?.optInt("idx") ?: 0),true)
        if(!learning.optBoolean("enabled"))return quiz("动脑小挑战",cfg.getJSONObject("gate").optInt("batchQuestions",3))
        val plan=study?.optJSONArray("plan")?.optJSONObject(0)
        if(flow?.optString("stage")=="studyIntro"||plan?.optString("kind")=="diagnostic"){
            val min=study?.optInt("diagnosticMin",2)?.coerceAtLeast(1) ?: 2;val max=study?.optInt("diagnosticMax",9)?.coerceAtLeast(min) ?: 9
            return Preview("起点小测试",if(min==max)"试${min}题" else "试${min}—${max}题","约${maxOf(1,ceil(min*.75).toInt())}—${maxOf(1,ceil(max*.75).toInt())}分钟")
        }
        if(learning.optBoolean("automatic")&&plan==null&&flow?.optJSONObject("course")==null){
            return Preview(if(study?.optBoolean("preparing")==true)"星芽正在备题" else if(study?.optString("preparationError")?.isNotBlank()==true)"请家长检查配题" else "探索今天的任务","按表现安排，进度会保存","准备好后就能开始")
        }
        val title=flow?.optJSONObject("course")?.optString("title")?.takeIf{it.isNotBlank()} ?: plan?.optString("title")?.takeIf{it.isNotBlank()} ?: courseTitle.ifBlank{"选择今天的课程"}
        val mode=flow?.optString("mode")?.takeIf{it.isNotBlank()} ?: plan?.optString("mode")?.takeIf{it.isNotBlank()} ?: learning.optString("defaultMode","both")
        val minutes=if(flow?.optString("stage")=="learning")ceil((flow.optInt("targetSeconds")-flow.optDouble("videoSeconds")).coerceAtLeast(0.0)/60).toInt() else learning.optInt("minutes",8)
        val n=learning.optInt("questions",3)
        return when(mode){"practice"->quiz(title,n);"learn"->Preview(title,"学习最多${minutes}分钟","只学习视频");else->Preview(title,"学${minutes}分钟 · 练${n}题","约${minutes+maxOf(1,ceil(n*.75).toInt())}分钟")}
    }
}
