package com.kids.quizgate

import android.view.KeyEvent
import android.webkit.WebView

/** Back closes an owned child panel. The question page still prevents leaving an unfinished task. */
internal object ChildNavigation {
    fun back(view:WebView,keyCode:Int,event:KeyEvent):Boolean {
        if(keyCode!=KeyEvent.KEYCODE_BACK)return false
        if(event.action==KeyEvent.ACTION_UP)view.evaluateJavascript("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))",null)
        return true
    }
}
