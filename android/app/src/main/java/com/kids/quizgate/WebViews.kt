package com.kids.quizgate

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.view.ViewGroup
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.RenderProcessGoneDetail

@Volatile var useSoftwareWebView = false
private var lastRendererCrashAt = 0L

/**
 * 造一个「能读 assets 里的网页」的 WebView。
 *
 * ⚠️ 这里最要紧的是 allowFileAccess：
 *
 *   Android 11（API 30）起，`WebSettings.setAllowFileAccess` 的默认值变成了 **false**。
 *   我们所有网页都是用 `file:///android_asset/www/…` 加载的（gate.html / brain.html / js / data），
 *   不显式打开的话，**弹层就是一片空白，而且不报任何错**——
 *   现象是「弹出来了但没内容」，在电视上极难查，看起来像「弹不出来」。
 *
 *   allowFileAccessFromFileURLs 同理：页面里还会再加载同目录的 js/data 文件。
 *
 * 这个坑踩过一次，所以单独抽成一个工厂，三处（脑子 WebView、悬浮窗弹层、备用全屏页、
 * 屏保）全都从这里拿，免得以后又漏一处。
 */
@SuppressLint("SetJavaScriptEnabled")
fun makeAppWebView(ctx: Context, onLoadFailed: (String) -> Unit = {}): WebView {
    if(BuildConfig.APPLICATION_ID.endsWith(".logintest")) WebView.setWebContentsDebuggingEnabled(true)
    val w = object : WebView(ctx) {
        override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean =
            HoldKeyRouter.handle(context,this,event) || super.dispatchKeyEvent(event)
        override fun onWindowFocusChanged(hasFocus: Boolean) {
            super.onWindowFocusChanged(hasFocus)
            if(!hasFocus) HoldKeyRouter.suspend(this)
            else post { evaluateJavascript("window.KBTutor&&window.KBTutor.syncHold()",null) }
        }
    }
    val s: WebSettings = w.settings
    s.javaScriptEnabled = true
    s.domStorageEnabled = true
    s.mediaPlaybackRequiresUserGesture = false

    /* 读 assets 里的网页——必须显式开，Android 11+ 默认是关的 */
    s.allowFileAccess = true
    s.allowFileAccessFromFileURLs = true
    s.allowContentAccess = true

    /* ⚠️ 这两行是**弹层铺不满整屏的真正原因**（v5.6 修）。
     *
     *   Android WebView 默认 `useWideViewPort = false`：
     *   哪怕窗口是 1920×1080，页面里的 CSS 视口也被锁在 **980px** 左右
     *   （移动浏览器那套「默认视口」），而且页面会被整体放大。
     *
     *   后果：css/tv.css 里那些 `min-width: 1600px` 的宽屏规则
     *   （本来是「1920 的屏上让答题卡片铺满整块屏」）
     *   **从来没有生效过**——所以 1920 的电视上，
     *   答题卡片只占左上角约 1000×910，右半屏全是空的。
     *
     *   打开 useWideViewPort 之后，CSS 视口才会按设备真实宽度算，
     *   那些宽屏规则才会生效。
     *
     *   （用截屏抓到的真机画面确认的：弹层窗口本身已经是 1920×1080，
     *   卡片还是只有左上角一块——所以问题不在窗口，在视口。）
     */
    s.useWideViewPort = true
    s.loadWithOverviewMode = true

    w.setBackgroundColor(Color.parseColor("#F3EFE8"))
    if (ctx is GateActivity && (useSoftwareWebView || Prefs.app(ctx).getInt("webview_software_ver", 0) == BuildConfig.VERSION_CODE)) {
        useSoftwareWebView = true
        w.setLayerType(android.view.View.LAYER_TYPE_SOFTWARE, null)
    }
    w.addJavascriptInterface(WebBridge(hostFor(ctx)), "KBAndroid")

    w.webViewClient = object : WebViewClient() {
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            if (android.os.Build.VERSION.SDK_INT < 26) return false
            val now = System.currentTimeMillis()
            if (detail.didCrash()) {
                useSoftwareWebView = true
                Prefs.app(ctx).edit().putInt("webview_software_ver", BuildConfig.VERSION_CODE).apply()
                lastRendererCrashAt = now
            }
            val event = org.json.JSONObject().put("at", now)
                .put("pid", android.os.Process.myPid()).put("crashed", detail.didCrash())
                .put("priority", detail.rendererPriorityAtExit()).put("page", view.url ?: "")
                .put("softwareFallback", useSoftwareWebView)
            Prefs.app(ctx).edit().putString("last_renderer_exit", event.toString()).commit()
            android.util.Log.e("KBWebView", "渲染进程退出：$event")
            QuizRemote.detach(view)
            // 必须处理每个受影响 WebView，否则框架会终止整个宿主进程。
            when (ctx) {
                is GateService -> ctx.onRendererLost(view)
                is GateActivity -> ctx.onRendererLost(view)
                is android.app.Activity -> {
                    (view.parent as? ViewGroup)?.removeView(view)
                    view.destroy()
                    ctx.recreate()
                }
                is QuizDreamService -> { view.destroy(); ctx.finish() }
            }
            return true
        }

        override fun onReceivedError(
            view: WebView?,
            request: WebResourceRequest?,
            error: WebResourceError?
        ) {
            /* 只关心主文档失败：子资源（比如某个 js）失败不至于整个页面白屏 */
            if (request != null && !request.isForMainFrame) return
            val code = error?.errorCode ?: -1
            val desc = error?.description?.toString() ?: "未知错误"
            onLoadFailed("网页加载失败（$code $desc）")
        }
    }
    return w
}

/**
 * WebBridge 需要一个宿主（读写存储 + 收网页通知）。
 * 这里按 context 的类型挑一个：Service / Activity / DreamService 都实现了 WebHost。
 */
private fun hostFor(ctx: Context): WebHost = when (ctx) {
    is GateService -> ctx
    is GateActivity -> ctx
    is QuizDreamService -> ctx
    else -> throw IllegalArgumentException("未知的 WebView 宿主：${ctx.javaClass.name}")
}

/**
 * 一句人话 + 一个 TextView：网页没加载出来时，屏幕上别是一片空白。
 *
 * 电视上没日志可看，用户只能看到屏幕。
 * 「一片空白」和「这里写着字」差着十万八千里——后者能直接告诉他发生了什么。
 */
fun errorView(ctx: Context, message: String): android.widget.TextView {
    val tv = android.widget.TextView(ctx)
    tv.text = message
    tv.setTextColor(Color.parseColor("#A13F38"))
    tv.textSize = 18f
    tv.setPadding(48, 48, 48, 48)
    tv.setBackgroundColor(Color.parseColor("#F3EFE8"))
    tv.layoutParams = ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT
    )
    return tv
}
