package com.kids.quizgate

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class StudyModelTest {
    private fun primaryCandidates():List<JSONObject> = listOf("比较分类标准","选择求和条件","解释数量关系","判别安全方法","理解句子顺序","辨认因果关系","选择记录方式","检查单位使用","分析实验条件","总结应用方法").mapIndexed{i,t->JSONObject().put("capability","g"+(i%3+1)).put("stem",t+"，哪项合理？").put("options",JSONArray(listOf("按条件检查","随意猜测","忽略条件"))).put("answer","A").put("analysis","需要按已知条件逐项检查。").put("variant",JSONObject().put("stem",t+"，检查这一说法的方法是什么？").put("options",JSONArray(listOf("不再考虑条件","依据相关条件核对","总选最后一项"))).put("answer","B").put("analysis","使用相关条件核对，不能随意猜测。"))}
    private fun primaryBlind()=JSONArray((0 until 10).flatMap{i->listOf(JSONObject().put("index",i).put("part","main").put("answer","A").put("ambiguous",false),JSONObject().put("index",i).put("part","variant").put("answer","B").put("ambiguous",false))})
    private fun primaryReviews()=JSONArray((0 until 10).map{i->JSONObject().put("index",i).put("pass",true).put("inScope",true)})
    @Test fun sourceBoundPrimaryQuestionsRequireIndependentAndScopeChecks(){assertEquals(10,PrimaryQuestionPolicy.accept(primaryCandidates(),primaryBlind(),primaryReviews(),setOf("g1","g2","g3")).size)}
    @Test fun oneRejectedQuestionNeverLeaksIntoPublishedPool(){val r=primaryReviews();r.getJSONObject(0).put("pass",false);val accepted=PrimaryQuestionPolicy.accept(primaryCandidates(),primaryBlind(),r,setOf("g1","g2","g3"));assertEquals(9,accepted.size);assertTrue(accepted.none{it.getString("stem").startsWith("比较分类标准")})}
    @Test fun incompleteReviewRejectsWholePrimaryPublication(){try{PrimaryQuestionPolicy.accept(primaryCandidates(),JSONArray(),primaryReviews(),setOf("g1","g2","g3"));fail("Incomplete review accepted")}catch(_:IllegalArgumentException){}}
    @Test fun ambiguousPrimaryAnswersCannotSatisfyMinimumPool(){val b=primaryBlind();for(i in 0..5)b.getJSONObject(i).put("ambiguous",true);try{PrimaryQuestionPolicy.accept(primaryCandidates(),b,primaryReviews(),setOf("g1","g2","g3"));fail("Ambiguity accepted")}catch(_:IllegalArgumentException){}}
    @Test fun practicalCourseIsNotMasteredByOnlyWrittenEvidence(){val s=StudyModel.fresh();repeat(6){StudyModel.observe(s,"a",event(it,at=start+it*StudyModel.DAY))};val c=course("a").put("assessmentKind","knowledge-and-practice");val a=StudyModel.assess(s,listOf(c),start).getJSONObject(0);assertEquals("mastered",a.getString("knowledgeStatus"));assertNotEquals("mastered",a.getString("status"));assertTrue(a.getBoolean("practicalPending"))}
    @Test fun newlyPublishedCourseDoesNotWidenApprovedBook(){assertFalse(CurriculumScope.permitted("new","new-pack","book",setOf("old"),setOf("book"),setOf("old"),true));assertTrue(CurriculumScope.permitted("old","new-pack","book",setOf("old"),setOf("book"),setOf("old"),true))}
    @Test fun legacyBookOnlyAutomaticScopeDoesNotAdoptNewSemester(){assertFalse(CurriculumScope.permitted("new","pep-math-g2-s2-2026","lower",emptySet(),setOf("upper","lower"),null,true));assertTrue(CurriculumScope.permitted("old","pep-math-g2-s1-2025","upper",emptySet(),setOf("upper","lower"),null,true))}
    @Test fun legacySelectedCourseIsNotExpandedByAnOpenBook(){assertFalse(CurriculumScope.permitted("new","pack","book",setOf("old"),setOf("book"),null,true))}
    @Test fun freeLearningCanUseOtherOpenBookLessons(){assertTrue(CurriculumScope.permitted("new","pack","book",emptySet(),setOf("book"),null,false))}
    @Test fun approvalCannotReopenRemovedCourseAndBook(){assertFalse(CurriculumScope.permitted("old","pack","book",emptySet(),emptySet(),setOf("old"),true))}
    @Test fun modifiedQuestionCannotInheritReviewedCapabilityById(){val q=JSONObject().put("type","choice").put("stem","3×4=？").put("options",JSONArray(listOf("12","7","9"))).put("answer","A");val mapping=JSONObject().put("main",JSONArray(listOf("calculate"))).put("mainKey",QuestionRotation.key("choice","3×4=？",arrayOf("12","7","9"))).put("mainAnswer","A");assertEquals(1,LessonCoverage.capabilities(q,mapping,"main").length());q.put("stem","3×5=？");assertEquals(0,LessonCoverage.capabilities(q,mapping,"main").length());q.put("stem","3×4=？").put("answer","B");assertEquals(0,LessonCoverage.capabilities(q,mapping,"main").length());assertEquals(0,LessonCoverage.capabilities(q,null,"main").length())}
    @Test fun legacySuccessPreservedButCannotCertifyNewCapabilities(){val s=StudyModel.fresh();repeat(6){StudyModel.observe(s,"a",event(it,at=start+it*StudyModel.DAY))};val k=StudyModel.evidence(s,"a");assertEquals("mastered",StudyModel.status(k));assertEquals("consolidate",StudyModel.status(k,listOf("model","check")));assertEquals(6,k.getJSONArray("evidence").length())}
    @Test fun oneQuestionFormCannotProveEveryLessonGoal(){val s=StudyModel.fresh();repeat(6){StudyModel.observe(s,"a",event(it,at=start+it*StudyModel.DAY).put("capabilities",JSONArray(listOf("calculate"))))};assertEquals("consolidate",StudyModel.status(StudyModel.evidence(s,"a"),listOf("calculate","model")));StudyModel.observe(s,"a",event(6,at=start+7*StudyModel.DAY).put("capabilities",JSONArray(listOf("model"))));assertEquals("mastered",StudyModel.status(StudyModel.evidence(s,"a"),listOf("calculate","model")))}
    @Test fun wrongOrHelpedGoalEvidenceDoesNotCertifySkill(){val s=StudyModel.fresh();repeat(6){StudyModel.observe(s,"a",event(it,at=start+it*StudyModel.DAY).put("capabilities",JSONArray(listOf("calculate"))))};StudyModel.observe(s,"a",event(6,helped=true,at=start+7*StudyModel.DAY).put("capabilities",JSONArray(listOf("model"))));val c=course("a").put("requiredCapabilities",JSONArray(listOf("calculate","model")));val coverage=StudyModel.capabilityCoverage(StudyModel.evidence(s,"a"),c);assertEquals(0,coverage.getJSONObject(1).getInt("independentRight"));assertNotEquals("mastered",StudyModel.assess(s,listOf(c),start).getJSONObject(0).getString("status"))}
    private val start=1_800_000_000_000L
    private fun course(id:String)=JSONObject().put("id",id).put("title",id).put("kpIds",JSONArray(listOf(id)))
    private fun event(n:Int,right:Boolean=true,helped:Boolean=false,skip:Boolean=false,at:Long=start)=JSONObject().put("taskId","t$n").put("questionId","q$n").put("contentKey","c$n").put("at",at).put("right",right).put("helped",helped).put("skipped",skip)
    @Test fun unseenStartsWithDiagnostic(){val s=StudyModel.fresh();assertEquals("diagnostic",StudyModel.plan(s,listOf(course("a")),start).getJSONObject(0).getString("kind"));assertEquals("unknown",StudyModel.status(null))}
    @Test fun watchingDoesNotCountAsMastery(){val s=StudyModel.fresh();StudyModel.evidence(s,"a").put("videoSeconds",600);assertEquals("unknown",StudyModel.status(StudyModel.evidence(s,"a")))}
    @Test fun helpedAnswersNeverMastered(){val s=StudyModel.fresh();repeat(8){StudyModel.observe(s,"a",event(it,helped=true,at=start+it*StudyModel.DAY))};assertEquals("learn",StudyModel.status(StudyModel.evidence(s,"a")))}
    @Test fun independentSuccessNeedsDelayedEvidence(){val s=StudyModel.fresh();repeat(5){StudyModel.observe(s,"a",event(it))};assertEquals("consolidate",StudyModel.status(StudyModel.evidence(s,"a")));StudyModel.observe(s,"a",event(5,at=start+StudyModel.DAY));assertEquals("mastered",StudyModel.status(StudyModel.evidence(s,"a")))}
    @Test fun eventRetryDoesNotDuplicate(){val s=StudyModel.fresh();repeat(2){StudyModel.observe(s,"a",event(0))};assertEquals(1,StudyModel.evidence(s,"a").getJSONArray("evidence").length())}
    @Test fun skipIsNotIndependentCorrect(){val s=StudyModel.fresh();repeat(6){StudyModel.observe(s,"a",event(it,right=false,skip=true))};assertEquals("learn",StudyModel.status(StudyModel.evidence(s,"a")))}
    @Test fun delayedReviewIntervalsAdvanceAndReset(){val s=StudyModel.fresh();val results=listOf(event(1),event(2));var time=start;StudyModel.schedule(s,"a",results,time);val k=StudyModel.evidence(s,"a");assertEquals(time+StudyModel.DAY,k.getLong("nextReviewAt"));time=k.getLong("nextReviewAt");StudyModel.schedule(s,"a",results,time);assertEquals(time+3*StudyModel.DAY,k.getLong("nextReviewAt"));time=k.getLong("nextReviewAt");StudyModel.schedule(s,"a",results,time);assertEquals(time+7*StudyModel.DAY,k.getLong("nextReviewAt"));time=k.getLong("nextReviewAt");StudyModel.schedule(s,"a",listOf(event(3,false)),time);assertEquals(time+StudyModel.DAY,k.getLong("nextReviewAt"))}
    @Test fun weakPrerequisiteComesBeforeAdvancedReview(){val s=StudyModel.fresh().put("diagnosedAt",start);StudyModel.observe(s,"a",event(1,false));StudyModel.evidence(s,"b").put("nextReviewAt",start-1);assertEquals("a",StudyModel.plan(s,listOf(course("a"),course("b")),start).getJSONObject(0).getString("courseId"))}
    @Test fun scopeStatesDoNotShareEvidence(){val one=StudyModel.fresh();val two=StudyModel.fresh();StudyModel.observe(one,"a",event(1));assertEquals(0,two.getJSONObject("knowledge").length())}
    @Test fun newErrorsCanLowerMastery(){val s=StudyModel.fresh();repeat(5){StudyModel.observe(s,"a",event(it))};StudyModel.observe(s,"a",event(5,at=start+StudyModel.DAY));repeat(4){StudyModel.observe(s,"a",event(6+it,false,at=start+StudyModel.DAY))};assertNotEquals("mastered",StudyModel.status(StudyModel.evidence(s,"a")))}
    @Test fun errorsAfterLearningTriggerRelearning(){val s=StudyModel.fresh().put("diagnosedAt",start);StudyModel.evidence(s,"a").put("lastLearningAt",start).put("videoSeconds",80);repeat(3){StudyModel.observe(s,"a",event(it,false,at=start+1000))};assertEquals("both",StudyModel.plan(s,listOf(course("a")),start+2000).getJSONObject(0).getString("mode"))}

    private fun semester():List<JSONObject>{var n=0;return listOf(3,9,8,2,5,2,8,3).flatMapIndexed{group,count->List(count){val i=n++;course("lesson-$i").put("diagnosticGroup","group-$group").put("chapter","unit-$group").put("order",i)}}}
    @Test fun semesterDiagnosticsAreBoundedAndProgressThroughAllForty(){
        val s=StudyModel.fresh();val courses=semester();var sequence=0;var rounds=0
        while(StudyModel.diagnosticCourses(s,courses).isNotEmpty()){
            val plan=StudyModel.plan(s,courses,start);assertEquals("diagnostic",plan.getJSONObject(0).getString("kind"))
            val selected=StudyModel.diagnosticCourses(s,courses);assertTrue(selected.size in 1..3);assertEquals(1,selected.map{it.getString("diagnosticGroup")}.distinct().size)
            for(c in selected){val kp=c.getJSONArray("kpIds").getString(0);val events=List(2){event(sequence++)};events.forEach{StudyModel.observe(s,kp,it)};StudyModel.schedule(s,kp,events,start)}
            rounds++;assertTrue(rounds<41)
        }
        assertEquals(40,StudyModel.progress(s,courses,start).getInt("assessed"));assertEquals(0,StudyModel.progress(s,courses,start).getInt("mastered"));assertTrue(StudyModel.plan(s,courses,start).length()<=3)
    }
    @Test fun strugglingInEarlierSectionKeepsRemediationBeforeNextDiagnostic(){
        val s=StudyModel.fresh();val courses=semester();for((i,c)in courses.take(3).withIndex()){repeat(2){StudyModel.observe(s,c.getJSONArray("kpIds").getString(0),event(i*2+it,right=i>0))}}
        val plan=StudyModel.plan(s,courses,start);assertEquals("lesson-0",plan.getJSONObject(0).getString("courseId"));assertEquals("both",plan.getJSONObject(0).getString("mode"))
    }
    @Test fun repeatsOfSameContentCannotProveMastery(){val s=StudyModel.fresh();repeat(10){StudyModel.observe(s,"a",event(it,at=start+it*StudyModel.DAY).put("contentKey","same-content"))};assertNotEquals("mastered",StudyModel.status(StudyModel.evidence(s,"a")))}
    @Test fun wideningScopePreservesEvidenceWithoutDuplicatingIt(){
        val source=StudyModel.fresh();repeat(2){StudyModel.observe(source,"a",event(it))};StudyModel.evidence(source,"a").put("videoSeconds",80).put("lastLearningAt",start);val before=source.toString();val target=StudyModel.fresh()
        repeat(2){StudyModel.mergeEvidence(target,listOf(source),listOf(course("a"),course("b")))}
        assertEquals(2,StudyModel.evidence(target,"a").getJSONArray("evidence").length());assertEquals(80,StudyModel.evidence(target,"a").getInt("videoSeconds"));assertEquals("unknown",StudyModel.status(target.getJSONObject("knowledge").optJSONObject("b")));assertEquals(before,source.toString())
    }
    @Test fun importedOlderScopeDoesNotRollBackNewerWrongAnswers(){
        val source=StudyModel.fresh();StudyModel.observe(source,"a",event(0));val target=StudyModel.fresh();StudyModel.observe(target,"a",event(1,false,at=start+StudyModel.DAY));StudyModel.mergeEvidence(target,listOf(source),listOf(course("a")));assertEquals(2,StudyModel.evidence(target,"a").getJSONArray("evidence").length());assertEquals("learn",StudyModel.status(StudyModel.evidence(target,"a")))
    }
    @Test fun shortVideoTargetNeverRequiresLongerThanKnownDuration(){assertEquals(58,StudyModel.videoTarget(480,60.0));assertEquals(39,StudyModel.videoTarget(39,100.0));assertEquals(39,StudyModel.videoTarget(39,Double.NaN));assertEquals(39,StudyModel.videoTarget(39,0.0))}
    @Test fun reducedCorrectDiagnosticDoesNotDeclareDeficitOrMastery(){val s=StudyModel.fresh();StudyModel.observe(s,"a",event(0));assertEquals("consolidate",StudyModel.status(StudyModel.evidence(s,"a")));assertEquals(0,StudyModel.progress(s,listOf(course("a")),start).getInt("mastered"));StudyModel.observe(s,"b",event(1,helped=true));assertEquals("learn",StudyModel.status(StudyModel.evidence(s,"b")))}
    @Test fun readingDoesNotExposeAnswerOrDiagramResult(){
        val q=JSONObject().put("type","choice").put("stem","3×4等于多少？").put("options",JSONArray(listOf("7","12","14"))).put("answer","B").put("analysis","秘密解析").put("tip","秘密提示").put("visual",JSONObject().put("kind","clock").put("hour",8).put("minute",30))
        val text=QuestionReading.parts(q).joinToString("")
        assertTrue(text.contains("3乘4"));assertTrue(text.contains("选项B。12"));assertFalse(text.contains("秘密"));assertFalse(text.contains("8时30分"));assertFalse(text.contains("正确答案"))
    }
    @Test fun readingKeepsAllLongOptionsInBoundedParts(){
        val stem="读".repeat(900);val q=JSONObject().put("type","multi").put("stem",stem).put("options",JSONArray(listOf("甲".repeat(300),"乙".repeat(300))));val parts=QuestionReading.parts(q)
        assertTrue(parts.size>2);assertTrue(parts.all{it.length<=540});assertTrue(parts.joinToString("").contains(stem));assertTrue(parts.joinToString("").contains("乙".repeat(300)))
    }
    private fun previewCfg(enabled:Boolean=true)=JSONObject().put("gate",JSONObject().put("batchQuestions",6).put("learning",JSONObject().put("enabled",enabled).put("automatic",false).put("minutes",8).put("questions",3).put("defaultMode","both")))
    @Test fun homePreviewShowsRemainingQuestions(){
        val pending=JSONObject().put("idx",2).put("questionIds",JSONArray(listOf("a","b","c","d")));val p=HomeTaskSummary.of(previewCfg(false),pending,null)
        assertEquals("还有2题",p.amount);assertTrue(p.duration.startsWith("约"))
    }
    @Test fun homePreviewUsesRecommendedCourseAndBudget(){
        val study=JSONObject().put("plan",JSONArray().put(JSONObject().put("kind","lesson").put("title","认识时间").put("mode","both")));val p=HomeTaskSummary.of(previewCfg(),null,study)
        assertEquals("认识时间",p.title);assertEquals("学8分钟 · 练3题",p.amount);assertEquals("约11分钟",p.duration)
    }
    @Test fun homePreparationDoesNotClaimAReadyTask(){
        val cfg=previewCfg();cfg.getJSONObject("gate").getJSONObject("learning").put("automatic",true);val p=HomeTaskSummary.of(cfg,null,JSONObject().put("preparing",true))
        assertEquals("星芽正在备题",p.title);assertFalse(p.amount.contains("3题"))
    }
    @Test fun homeLearningUsesActualRemainingVideo(){
        val task=JSONObject().put("flow",JSONObject().put("stage","learning").put("mode","learn").put("targetSeconds",240).put("videoSeconds",125).put("course",JSONObject().put("title","课时甲")))
        val p=HomeTaskSummary.of(previewCfg(),task,null);assertEquals("课时甲",p.title);assertEquals("学习最多2分钟",p.amount)
    }
}
