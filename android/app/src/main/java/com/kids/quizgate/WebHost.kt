package com.kids.quizgate

import android.content.SharedPreferences

/**
 * 网页（WebView）宿主需要满足的两件事。
 *
 * 为什么抽出来：
 *   网页那边是通过 `window.KBAndroid` 跟原生说话，而这层桥（WebBridge）
 *   现在有两个宿主了：
 *     · GateService  —— 常驻的「脑子」，跑 brain.html，负责计时和触发弹题
 *     · GateActivity —— 备用弹层（电视不给悬浮窗权限时用），跑 gate.html
 *   两个都要「读写同一份存储 + 收到网页通知」，所以把这两件事抽成一个接口，
 *   桥就不用关心自己挂在谁身上了。
 */
interface WebHost {

    /** 和网页共享的那份存储（和网页的三个 key 一一对应） */
    val prefs: SharedPreferences

    /** 网页通知原生：trigger / finish / empty / log / close */
    fun onWebNotify(type: String, payloadJson: String)
}
