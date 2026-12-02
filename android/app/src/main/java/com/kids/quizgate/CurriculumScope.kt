package com.kids.quizgate

/** Automatic plans use an approved snapshot; publishing a new pack cannot silently widen it. */
internal object CurriculumScope {
    fun permitted(id:String,curriculum:String,book:String,selected:Set<String>,books:Set<String>,approved:Set<String>?,automatic:Boolean):Boolean {
        val open=id in selected||book in books
        if(!automatic)return open
        if(approved!=null)return open&&id in approved
        // Pre-snapshot versions only had the accepted upper-semester curriculum.
        return if(selected.isNotEmpty())id in selected else open&&curriculum=="pep-math-g2-s1-2025"
    }
}
