package com.kids.quizgate

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.os.SystemClock
import android.view.KeyEvent
import android.view.Gravity
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.TextView
import org.json.JSONObject
import org.json.JSONTokener

/** 课程只呈现视频表面；官网认证与参考资料在独立模式打开，不注入管理桥。 */
@SuppressLint("SetJavaScriptEnabled")
class LearningVideoActivity : Activity() {
    companion object {
        @Volatile var visible = false
        @Volatile private var foreground:LearningVideoActivity?=null
        private val openPages=mutableSetOf<LearningVideoActivity>()
        fun hasOpenPages()=openPages.isNotEmpty()
        private fun launch(ctx: Context, intent: Intent) {
            Handler(Looper.getMainLooper()).post {
                LearningTasks.pauseReading(); visible = true; GateService.live?.hideLearningOverlay()
                try { ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                catch (_: Exception) { visible = false; GateService.live?.onWebNotify("trigger", "{}") }
            }
        }
        fun open(ctx: Context, childId: String, taskId: String) {
            val f = LearningTasks.snapshot(ctx, childId).getJSONObject("task").getJSONObject("flow")
            require(f.getString("id") == taskId && f.getString("stage") == "learning" && f.getJSONObject("course").has("webResource")) { "本课没有可打开的网页课程" }
            launch(ctx, Intent(ctx, LearningVideoActivity::class.java).putExtra("childId", childId).putExtra("taskId", taskId))
        }
        fun login(ctx: Context) = launch(ctx, Intent(ctx, LearningVideoActivity::class.java).putExtra("loginOnly", true))
        fun resource(ctx:Context,sourceId:String){LearningSources.source(ctx,sourceId);launch(ctx,Intent(ctx,LearningVideoActivity::class.java).putExtra("loginOnly",true).putExtra("resourceSourceId",sourceId))}
        fun openCatalog(ctx: Context, bookId: String) {
            OfficialCatalog.book(ctx, bookId)
            launch(ctx, Intent(ctx, OfficialLessonsActivity::class.java).putExtra("bookId", bookId))
        }
        fun previewLesson(ctx: Context, bookId: String, activityId: String, chapterId: String) {
            OfficialCatalog.book(ctx, bookId)
            require(listOf(activityId,chapterId).all { Regex("[0-9a-fA-F-]{36}").matches(it) })
            launch(ctx,Intent(ctx,LearningVideoActivity::class.java).putExtra("loginOnly",true).putExtra("catalogBookId",bookId).putExtra("catalogActivityId",activityId).putExtra("catalogChapterId",chapterId))
        }
    }
    private val handler = Handler(Looper.getMainLooper())
    private var courseWeb:WebView?=null
    private val web:WebView get()=checkNotNull(courseWeb)
    private lateinit var status: TextView
    private lateinit var play: Button
    private lateinit var browse: Button
    private lateinit var more: Button
    private var extraRow:LinearLayout?=null
    private var mainControls=listOf<Button>()
    private var extraControls=listOf<Button>()
    private lateinit var scan: Button
    private var controls = listOf<Button>()
    private var childId = ""; private var taskId = ""; private var loginOnly = false
    private var pageFinished = false; private var desiredPlaying = false; private var pendingPlay: Boolean? = null
    private var previousTime = 0L; private var previousPosition = -1.0
    private var pageUrl = ""; private var originalUrl = ""; private var viewing = false
    private var browseRequested = false
    private var diagnostics = false
    private var scanAfterLoad = false
    private var qrState = "unknown"
    private var qrBusy = false
    private var qrRefreshes = 0
    private var qrLastRefresh = 0L
    private var qrConfirmConsumed = false
    private val qrScript by lazy { assets.open("www/js/course-login-qr.js").bufferedReader(Charsets.UTF_8).use { it.readText() } }
    private var restorePosition = 0.0; private var restored = false
    private var purePlayer=false
    private lateinit var playerCover:LinearLayout
    private lateinit var playerBusy:ProgressBar
    private lateinit var playerBar:LinearLayout
    private lateinit var playerHint:TextView
    private lateinit var playerTime:TextView
    private lateinit var playerBackStep:Button
    private lateinit var playerForwardStep:Button
    private lateinit var playerExit:Button
    private var seekGeneration=0L
    private var seekUntil=0L
    private lateinit var playerLogin:Button
    private lateinit var playerAuthControl:Button
    private lateinit var playerRetry:Button
    private lateinit var playerLeave:Button
    private lateinit var playerFrame:FrameLayout
    private var nativePlayer:CourseNativePlayer?=null
    private var nativeAttempted=false
    private var nativeProbe=false
    private var webReleased=false
    private val mediaHeaders=java.util.concurrent.ConcurrentHashMap<String,Map<String,String>>()
    private val popupViews=mutableSetOf<WebView>()
    private var lastVideo=JSONObject()
    private var pageEpoch=0L
    private var lastRetryAt=0L
    private var retryAttempts=0
    private val reconnectCourse = Runnable {
        if (foreground === this && !isFinishing && nativePlayer == null && courseWeb != null &&
            playerCover.visibility == View.VISIBLE && Uri.parse(pageUrl).host != "auth.smartedu.cn" &&
            !lastVideo.optBoolean("loginRequired")) reloadCourseForRetry()
    }
    private var restorePending=false
    private var lastPlaying=false
    private var playerKeyConsumed=false
    private var coverKeyTarget:View?=null
    private var hadAuthPage=false
    private var loadingAt=0L
    private var pageLoadFailed=false
    private val playerScript by lazy{assets.open("www/js/course-player.js").bufferedReader(Charsets.UTF_8).use{it.readText()}}
    private val hidePlayerBar=Runnable{if(purePlayer&&lastPlaying)playerBar.visibility=View.GONE}
    private fun playerDiagnostic(event:String,data:JSONObject){if(diagnostics)runCatching{java.io.File(filesDir,"course-player-controls.jsonl").appendText(data.put("event",event).toString()+"\n")}}
    private val poll = object : Runnable { override fun run() {
        // Loading feedback must still advance when the remote page's JavaScript is busy.
        if(foreground===this@LearningVideoActivity&&purePlayer&&::playerCover.isInitialized&&playerCover.visibility==View.VISIBLE)updatePlayer(lastVideo)
        sample(); handler.postDelayed(this, 1500)
    } }
    override fun onCreate(state: Bundle?) {
        super.onCreate(state); applyFullscreen()
        // Private activity; this temporary switch requires an authorized same-UID/ADB launch.
        diagnostics = BuildConfig.DEBUG && intent.getBooleanExtra("courseDiagnostic", false)
        if (diagnostics) WebView.setWebContentsDebuggingEnabled(true)
        loginOnly = intent.getBooleanExtra("loginOnly", false)
        childId = intent.getStringExtra("childId") ?: ""; taskId = intent.getStringExtra("taskId") ?: ""
        var title = "智慧中小学 · 电视登录"
        val resource=intent.getStringExtra("resourceSourceId")?.let{runCatching{LearningSources.source(this,it)}.getOrNull()}
        if(intent.hasExtra("resourceSourceId")&&resource==null){finish();return}
        val catalogBook = intent.getStringExtra("catalogBookId")?.let { runCatching { OfficialCatalog.book(this, it) }.getOrNull() }
        if (intent.hasExtra("catalogBookId") && catalogBook == null) { finish(); return }
        if (loginOnly) { originalUrl = catalogBook?.getString("url") ?: CourseWebPolicy.FIRST_LESSON; if(catalogBook != null) title="官方选课 · " + catalogBook.getString("title") } else {
            val f = try { LearningTasks.snapshot(this, childId).getJSONObject("task").getJSONObject("flow") } catch (_: Exception) { finish(); return }
            if (f.optString("id") != taskId || f.optString("stage") != "learning") { finish(); return }
            val course = f.getJSONObject("course")
            if (!CourseWebPolicy.matchesLesson(course)) {
                android.widget.Toast.makeText(this, "视频与本课不一致，请返回重选课程", android.widget.Toast.LENGTH_LONG).show()
                finish()
                return
            }
            val source = course.getJSONObject("webResource")
            originalUrl = source.getString("url"); title = source.getString("source") + " · " + source.getString("title")
            restorePosition = f.optDouble("videoPosition", 0.0)
        }
        if(catalogBook!=null && intent.hasExtra("catalogActivityId")) {
            val activityId=intent.getStringExtra("catalogActivityId") ?: "";val chapterId=intent.getStringExtra("catalogChapterId") ?: ""
            if(!listOf(activityId,chapterId).all { Regex("[0-9a-fA-F-]{36}").matches(it) }){finish();return}
            originalUrl=Uri.parse("https://basic.smartedu.cn/syncClassroom/classActivity").buildUpon().appendQueryParameter("activityId",activityId).appendQueryParameter("chapterId",chapterId).appendQueryParameter("teachingmaterialId",catalogBook.getString("id")).appendQueryParameter("fromPrepare","0").build().toString()
        }
        if(resource!=null){originalUrl=resource.getString("url");title="参考资料 · "+resource.getString("name")}
        purePlayer=resource==null&&(!loginOnly||intent.hasExtra("catalogActivityId"))
        val original = Uri.parse(originalUrl)
        if (!CourseWebPolicy.official(original) && !LearningSources.allowed(original) && !(original.scheme == "https" && original.host == "www.tjyun.com")) { finish(); return }
        openPages.add(this)
        // A double launch or another lesson replaces the old player, rather than stacking decoders/views.
        if(purePlayer)openPages.toList().filter{it!==this&&it.purePlayer}.forEach{it.finish()}
        GateActivity.releaseForCourse();GateService.live?.refreshCourseMemory()
        visible = true; HttpHost.ensure(this)
        if (!GateService.running && Prefs.app(this).getBoolean(Prefs.P_ENABLED, false)) NativeUI.startGate(this)
        val root = NativeUI.column(this, 8); root.setBackgroundColor(Color.rgb(243, 239, 232))
        root.addView(NativeUI.text(this, title, 16).apply { setPadding(0, 0, 0, 0) })
        val row = LinearLayout(this)
        more=NativeUI.button(this,"更多选项")
        play = NativeUI.button(this, "播放 / 暂停"); browse = NativeUI.button(this, "网页登录 / 操作")
        val login = NativeUI.button(this, "官网登录")
        val register = NativeUI.button(this, "官网注册"); scan = NativeUI.button(this, "扫码登录")
        val lesson = NativeUI.button(this, if(catalogBook != null) "返回目录" else "返回本课"); val back = NativeUI.button(this, if (loginOnly) "返回应用" else "返回学习")
        val compact=CourseWebPolicy.official(original)&&(!loginOnly||intent.hasExtra("catalogActivityId"))
        mainControls=if(resource!=null)listOf(lesson,back) else if(compact)listOf(play,more,back) else if(CourseWebPolicy.official(original))listOf(login,register,scan,browse,lesson,back) else listOf(play,browse,lesson,back)
        if(resource!=null)lesson.text="重新加载"
        extraControls=if(compact)listOf(login,register,scan,browse,lesson) else emptyList()
        controls=mainControls
        for(button in mainControls+extraControls){button.id=View.generateViewId();button.minimumHeight=NativeUI.dp(this,34);button.textSize=15f}
        mainControls.forEach{row.addView(it,LinearLayout.LayoutParams(0,-2,1f))};root.addView(row)
        if(compact){extraRow=LinearLayout(this).also{r->extraControls.forEach{r.addView(it,LinearLayout.LayoutParams(0,-2,1f))};r.visibility=View.GONE;root.addView(r)};more.setOnClickListener{val expanded=extraRow?.visibility!=View.VISIBLE;extraRow?.visibility=if(expanded)View.VISIBLE else View.GONE;controls=if(expanded)mainControls+extraControls else mainControls;more.text=if(expanded)"收起选项" else "更多选项"}}
        status = NativeUI.text(this, "正在打开官网。方向键选择网页控件，菜单键回工具栏；登录由官网处理。", 13).apply { setPadding(0, 0, 0, 0) }; root.addView(status)
        courseWeb = WebView(this); web.keepScreenOn = true; web.isFocusable = true; web.isFocusableInTouchMode = true; web.nextFocusUpId = if(compact)more.id else browse.id
        web.settings.apply {
            javaScriptEnabled = true; domStorageEnabled = true; allowFileAccess = false; allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false; setSupportMultipleWindows(true); mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW; useWideViewPort = true; loadWithOverviewMode = true; saveFormData = false
        }
        web.settings.userAgentString = web.settings.userAgentString.replace("Android", "Television").replace("Linux", "Windows NT 10.0").replace("Mobile", "")
        val chromeVersion = Regex("Chrome/(\\d+)").find(web.settings.userAgentString)?.groupValues?.get(1)?.toIntOrNull() ?: 0
        val legacyScript = chromeVersion in 1..79
        CookieManager.getInstance().apply { setAcceptCookie(true); setAcceptThirdPartyCookies(web, true) }
        web.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, result: Message): Boolean {
                if (!isUserGesture||webReleased||isFinishing) return false
                val popup = WebView(this@LearningVideoActivity)
                popupViews.add(popup)
                handler.postDelayed({if(popupViews.remove(popup))popup.destroy()},5000)
                popup.settings.apply { allowFileAccess = false; allowContentAccess = false; javaScriptEnabled = false }
                popup.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean {
                        if (CourseWebPolicy.allowed(request.url, original)) web.loadUrl(request.url.toString())
                        else status.text = "已拦截非课程官网的新窗口。"
                        handler.post { popupViews.remove(popup);popup.destroy() }; return true
                    }
                }
                (result.obj as WebView.WebViewTransport).webView = popup; result.sendToTarget(); return true
            }
            override fun onConsoleMessage(message: android.webkit.ConsoleMessage): Boolean {
                if (BuildConfig.APPLICATION_ID.endsWith(".logintest") && message.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR)
                    java.io.File(filesDir, "course-errors.jsonl").appendText(JSONObject().put("line", message.lineNumber()).put("message", message.message().take(240)).toString() + "\n")
                // Third-party SDKs may log session data. Do not forward page console output to logcat.
                return true
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): android.webkit.WebResourceResponse? {
                if(request.url.scheme=="https"&&(request.url.path?.endsWith(".m3u8")==true||request.url.host=="ndvideo-key.ykt.eduyun.cn")){if(mediaHeaders.size>=8)mediaHeaders.clear();mediaHeaders[request.url.toString()]=request.requestHeaders.toMap()}
                // Owned local media fixture, exclusively in the isolated QA application. No production switch.
                if(BuildConfig.APPLICATION_ID.endsWith(".logintest") && intent.getBooleanExtra("testCoursePlayer",false) && request.isForMainFrame && request.url.toString()==originalUrl){
                    val fixture=java.io.File(filesDir,"owned-course-player.html")
                    if(fixture.isFile && fixture.length()<=2*1024*1024)return android.webkit.WebResourceResponse("text/html","UTF-8",fixture.inputStream())
                }
                return CourseScriptLoader.intercept(request, legacyScript,this@LearningVideoActivity.applicationContext)
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame) return false
                val ok = CourseWebPolicy.allowed(request.url, original)
                if (!ok) status.text = "仅支持当前课程官网及其官方登录页，已拦截其他跳转。"
                return !ok
            }
            override fun onPageStarted(view: WebView, value: String, icon: android.graphics.Bitmap?) {
                if(webReleased||isFinishing)return
                pageEpoch++;restorePending=false;lastVideo=JSONObject();pageLoadFailed=false;nativeAttempted=false
                if(Uri.parse(value).host=="auth.smartedu.cn")hadAuthPage=true
                if(purePlayer){loadingAt=SystemClock.elapsedRealtime();showPlayerCover("正在加载教学视频…",false)}
                if(Uri.parse(value).host=="auth.smartedu.cn"&&extraRow!=null){extraRow?.visibility=View.VISIBLE;controls=mainControls+extraControls;more.text="收起选项"}
                pageFinished = false; pageUrl = value; viewing = false; previousTime = 0L; previousPosition = -1.0; qrState = "unknown"
            }
            override fun onPageCommitVisible(view: WebView, value: String) {
                if(webReleased||isFinishing)return
                pageFinished = true; pageUrl = value; compatibility()
                status.text = "官网原页 · 直接在电视登录或注册。菜单键回工具栏；登录等待不计学习时间。"
            }
            override fun onPageFinished(view: WebView, value: String) {
                if(webReleased||isFinishing)return
                pageFinished = true; pageUrl = value; viewing = false
                status.text = if (CourseWebPolicy.official(original)) "首次在电视官网登录或注册；会话有效时后续课程可继续使用。菜单键回工具栏。" else "按确认播放；可随时返回学习。"
                if(!purePlayer){if (CourseWebPolicy.official(original)||resource!=null) web.requestFocus() else play.requestFocus()}
                CookieManager.getInstance().flush()
                compatibility()
                if (scanAfterLoad) showScan()
                if(loginOnly&&intent.getBooleanExtra("returnToPlayer",false)&&hadAuthPage&&eligible()){setResult(RESULT_OK);finish()}
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) { if (!webReleased&&!isFinishing&&request.isForMainFrame) {pageLoadFailed=true;status.text = "官网暂时未能打开，可点“返回本课”重试，或返回学习。";if(purePlayer)showPlayerCover("视频暂未加载成功，可重试播放。",false,true)} }
            override fun onReceivedHttpError(view:WebView,request:WebResourceRequest,response:android.webkit.WebResourceResponse){if(!webReleased&&!isFinishing&&request.isForMainFrame&&response.statusCode>=400){pageLoadFailed=true;if(purePlayer)showPlayerCover("课程连接失败，可重试播放。",false,true)}}
        }
        root.addView(web, LinearLayout.LayoutParams(-1, 0, 1f)); setContentView(root)
        play.setOnClickListener { desiredPlaying = !desiredPlaying; if (desiredPlaying) browseRequested = false; pendingPlay = desiredPlaying; applyPlay() }
        browse.setOnClickListener { browseRequested = true; viewing = false; setViewing(false); status.text = "网页原样显示。方向键选输入框，确认键打开电视键盘；菜单键回工具栏。"; web.requestFocus() }
        login.setOnClickListener { scanAfterLoad = false; web.loadUrl(CourseWebPolicy.loginUrl(originalUrl)) }
        register.setOnClickListener { scanAfterLoad = false; web.loadUrl(CourseWebPolicy.registerUrl(originalUrl)) }
        scan.setOnClickListener {
            scanAfterLoad = true
            if (Uri.parse(web.url ?: "").host == "auth.smartedu.cn") showScan()
            else web.loadUrl(CourseWebPolicy.loginUrl(originalUrl))
        }
        lesson.setOnClickListener { if(catalogBook != null && intent.hasExtra("catalogActivityId")) finish() else { restored = false; web.loadUrl(originalUrl) } }; back.setOnClickListener { finish() }
        if(purePlayer)configurePlayer(root,back)
        web.loadUrl(if (loginOnly && catalogBook == null && resource==null) CourseWebPolicy.loginUrl(originalUrl) else originalUrl)
    }
    private fun configurePlayer(old:LinearLayout,back:Button){
        old.removeView(web);(play.parent as? android.view.ViewGroup)?.removeView(play);(back.parent as? android.view.ViewGroup)?.removeView(back)
        val frame=FrameLayout(this).apply{setBackgroundColor(Color.BLACK);keepScreenOn=true};playerFrame=frame
        // The native cover masks the page while keeping Chromium's media renderer active.
        frame.addView(web,FrameLayout.LayoutParams(-1,-1));web.alpha=1f;web.isFocusable=false
        playerBar=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;gravity=Gravity.CENTER;setPadding(20,8,20,12);setBackgroundColor(0xdd000000.toInt())}
        playerTime=NativeUI.text(this,"",16).apply{gravity=Gravity.CENTER;setTextColor(Color.WHITE);setPadding(0,0,0,8)}
        val row=LinearLayout(this).apply{gravity=Gravity.CENTER}
        back.text=if(loginOnly)"返回课程" else "返回学习"
        playerExit=back
        playerBackStep=ForestUI.button(this,"后退 10 秒").apply{isEnabled=false;setOnClickListener{seekPlayer(-10)}}
        playerForwardStep=ForestUI.button(this,"快进 10 秒").apply{isEnabled=false;setOnClickListener{seekPlayer(10)}}
        playerAuthControl=NativeUI.button(this,"课程登录").apply{visibility=View.GONE;setOnClickListener{openPlayerLogin()}}
        for(button in listOf(playerBackStep,play,playerForwardStep,playerAuthControl,back)){
            ForestUI.restyle(button);row.addView(button,LinearLayout.LayoutParams(0,NativeUI.dp(this,52),1f).apply{setMargins(8,0,8,0)})
        }
        playerBar.addView(playerTime,LinearLayout.LayoutParams(-1,-2));playerBar.addView(row,LinearLayout.LayoutParams(minOf(resources.displayMetrics.widthPixels-40,NativeUI.dp(this,820)),-2))
        frame.addView(playerBar,FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM))
        playerCover=NativeUI.column(this,32).apply{gravity=Gravity.CENTER;setBackgroundColor(ForestUI.cream)}
        val sprite=android.widget.ImageView(this);assets.open("www/assets/adventure/guide-spirit-xingya-v1.png").use{sprite.setImageBitmap(android.graphics.BitmapFactory.decodeStream(it,null,android.graphics.BitmapFactory.Options().apply{inSampleSize=4}))};playerCover.addView(sprite,LinearLayout.LayoutParams(NativeUI.dp(this,90),NativeUI.dp(this,100)).apply{gravity=Gravity.CENTER_HORIZONTAL})
        val statusCard=NativeUI.column(this,20).apply{gravity=Gravity.CENTER;background=android.graphics.drawable.GradientDrawable().apply{setColor(0xfffffcf1.toInt());cornerRadius=NativeUI.dp(this@LearningVideoActivity,22).toFloat();setStroke(NativeUI.dp(this@LearningVideoActivity,2),0xffdfd2b4.toInt())}}
        playerBusy=ProgressBar(this).apply{isIndeterminate=true}
        statusCard.addView(playerBusy,LinearLayout.LayoutParams(NativeUI.dp(this,32),NativeUI.dp(this,32)).apply{gravity=Gravity.CENTER_HORIZONTAL;bottomMargin=NativeUI.dp(this@LearningVideoActivity,8)})
        playerHint=NativeUI.text(this,"正在加载教学视频…",22).apply{setTextColor(ForestUI.ink);gravity=Gravity.CENTER;isFocusable=true;isFocusableInTouchMode=true};statusCard.addView(playerHint)
        playerLogin=ForestUI.button(this,"课程登录").apply{setOnClickListener{openPlayerLogin()}}
        playerRetry=ForestUI.button(this,"重试播放").apply{visibility=View.GONE;setOnClickListener{retryPlayer()}}
        playerLeave=ForestUI.button(this,if(loginOnly)"返回课程" else "返回学习").apply{setOnClickListener{finish()}}
        val actions=LinearLayout(this).apply{gravity=Gravity.CENTER;setPadding(0,16,0,0)}
        val cardWidth=(resources.displayMetrics.widthPixels*.62f).toInt()
        val actionWidth=minOf(NativeUI.dp(this,132),(cardWidth-NativeUI.dp(this,40)-32)/2).coerceAtLeast(1)
        for(button in listOf(playerLogin,playerRetry,playerLeave)){actions.addView(button,LinearLayout.LayoutParams(actionWidth,NativeUI.dp(this,52)).apply{setMargins(8,0,8,0)})}
        statusCard.addView(actions,LinearLayout.LayoutParams(-2,-2).apply{gravity=Gravity.CENTER_HORIZONTAL})
        playerCover.addView(statusCard,LinearLayout.LayoutParams(cardWidth,-2))
        frame.addView(playerCover,FrameLayout.LayoutParams(-1,-1));controls=listOf(play,back);setContentView(frame)
        loadingAt=SystemClock.elapsedRealtime();playerLogin.visibility=View.GONE;playerBar.visibility=View.GONE;playerHint.requestFocus()
    }
    private fun showPlayerCover(message:String,login:Boolean,retry:Boolean=false){
        if(!purePlayer||!::playerCover.isInitialized)return
        val opening=playerCover.visibility!=View.VISIBLE
        if(opening)loadingAt=SystemClock.elapsedRealtime()
        playerCover.visibility=View.VISIBLE
        if(opening)playerHint.requestFocus()
        if((!retry&&playerRetry.hasFocus())||(!login&&playerLogin.hasFocus()))playerHint.requestFocus()
        playerRetry.visibility=if(retry&&!login)View.VISIBLE else View.GONE
        playerBusy.visibility=if(login||(retry&&!message.contains("等待较久")))View.GONE else View.VISIBLE
        playerBar.visibility=View.GONE;playerHint.text=message;playerLogin.visibility=if(login)View.VISIBLE else View.GONE
    }
    private fun retryPlayer(){
        val now = SystemClock.elapsedRealtime()
        if (lastRetryAt != 0L && now - lastRetryAt < 2000L) return
        if (Uri.parse(pageUrl).host == "auth.smartedu.cn" || lastVideo.optBoolean("loginRequired")) {
            showPlayerCover("请先登录课程平台，再继续观看。", true)
            return
        }
        handler.removeCallbacks(reconnectCourse)
        val failed = pageLoadFailed || lastVideo.optBoolean("error")
        lastRetryAt = now
        retryAttempts++
        pageLoadFailed = false
        nativePlayer?.let { player ->
            val state = player.state()
            if (state.optInt("errorExtra") in listOf(401, 403)) { recreate(); return }
            if (state.optBoolean("error") && retryAttempts >= 2) {
                intent.putExtra("webCourseCompatibility", true)
                recreate()
                return
            }
            lastVideo = JSONObject()
            previousTime = 0L
            previousPosition = -1.0
            player.retry()
            showPlayerCover("正在重新连接视频…", false)
            return
        }
        if (webReleased) { recreate(); return }
        if (!failed && retryAttempts == 1 && eligible() && lastVideo.optBoolean("found")) {
            // Give the official player a brief chance to recover its existing media session.
            // If its JavaScript never replies or the video stays stuck, reload the course.
            val epoch = pageEpoch
            showPlayerCover("正在重新连接视频…", false)
            handler.postDelayed(reconnectCourse, 5000L)
            web.evaluateJavascript("JSON.stringify(("+playerScript+")({action:'retry'}))") { raw ->
                if (epoch == pageEpoch && foreground === this && !isFinishing) {
                    runCatching { JSONObject(JSONTokener(raw).nextValue() as? String ?: "{}") }
                        .getOrNull()?.let { updatePlayer(it) }
                }
            }
            return
        }
        reloadCourseForRetry()
    }

    private fun reloadCourseForRetry() {
        if (!loginOnly) runCatching {
            val flow = LearningTasks.taskSnapshot(this, childId).optJSONObject("task")?.optJSONObject("flow")
                ?: return@runCatching
            if (flow.optString("id") == taskId)
                restorePosition = flow.optDouble("videoPosition", restorePosition)
        }
        pageEpoch++
        pageFinished = false
        pageLoadFailed = false
        restored = false
        restorePending = false
        lastVideo = JSONObject()
        previousTime = 0L
        previousPosition = -1.0
        showPlayerCover("正在重新连接课程…", false)
        web.stopLoading()
        web.loadUrl(originalUrl)
    }
    private fun openPlayerLogin(){startActivityForResult(Intent(this,LearningVideoActivity::class.java).putExtra("loginOnly",true).putExtra("returnToPlayer",true),701)}
    private fun showPlayerControls(showLogin:Boolean=false){val auth=showLogin&&CourseWebPolicy.official(Uri.parse(originalUrl));playerAuthControl.visibility=if(auth)View.VISIBLE else View.GONE;controls=listOf(playerBackStep,play,playerForwardStep,playerAuthControl,playerExit).filter{it.visibility==View.VISIBLE};playerBar.visibility=View.VISIBLE;handler.removeCallbacks(hidePlayerBar);if(lastPlaying)handler.postDelayed(hidePlayerBar,3000)}
    private fun seekPlayer(seconds:Int):Boolean{
        if(playerCover.visibility==View.VISIBLE||!lastVideo.optBoolean("seekable"))return false
        seekGeneration++;seekUntil=SystemClock.elapsedRealtime()+6000;previousTime=0;previousPosition=-1.0
        nativePlayer?.seek(seconds) ?: courseWeb?.evaluateJavascript("("+playerScript+")({action:'seek',seconds:"+seconds+"})",null)
        showPlayerControls(playerAuthControl.visibility==View.VISIBLE)
        return true
    }
    private fun updatePlayer(d:JSONObject){
        // Seeking can briefly drop the WebView below HAVE_CURRENT_DATA; keep the controls and focus in place.
        if(SystemClock.elapsedRealtime()<seekUntil&&!pageLoadFailed&&d.optBoolean("found")&&!d.optBoolean("error")&&
            (!d.optBoolean("ready")||d.optBoolean("seeking")))return
        seekUntil=0L
        lastVideo=d
        if(pageLoadFailed||d.optBoolean("error")||!d.optBoolean("found")||!d.optBoolean("isolated")||!d.optBoolean("ready")){
            val needsLogin=Uri.parse(pageUrl).host=="auth.smartedu.cn"||d.optBoolean("loginRequired")
            val retrying = retryAttempts > 0
            val since = if (retrying) lastRetryAt else loadingAt
            val elapsed = ((SystemClock.elapsedRealtime() - since) / 1000).coerceAtLeast(0)
            val failed = pageLoadFailed || d.optBoolean("error")
            val slow = elapsed >= if (retrying) 15 else 45
            val message = when {
                needsLogin -> "请家长登录课程平台，再继续观看。"
                failed -> "视频暂时无法播放，可重试播放。"
                else -> {
                    val status = if (retrying) "正在重新连接" else if (d.optBoolean("found")) "正在缓冲视频" else "正在连接课程"
                    "$status · ${elapsed}秒" + if (slow) "\n等待较久，可重试播放。" else ""
                }
            }
            if (needsLogin) handler.removeCallbacks(reconnectCourse)
            showPlayerCover(message, needsLogin, failed || slow)
            return
        }
        handler.removeCallbacks(reconnectCourse)
        retryAttempts = 0
        val first=playerCover.visibility==View.VISIBLE;playerCover.visibility=View.GONE;courseWeb?.alpha=1f
        val seekable=d.optBoolean("seekable");playerBackStep.isEnabled=seekable;playerForwardStep.isEnabled=seekable
        val wasPlaying=lastPlaying;lastPlaying=d.optBoolean("playing");if(pendingPlay==null)desiredPlaying=lastPlaying
        fun clock(n:Int)="${n/60}:${(n%60).toString().padStart(2,'0')}"
        playerTime.text="  ${clock(d.optDouble("position").toInt())} / ${clock(d.optDouble("duration").toInt())}"
        play.text=if(d.optBoolean("ended"))"重新播放" else if(lastPlaying)"暂停" else "播放"
        if(!loginOnly&&!lastPlaying)runCatching{
            val f=Kv.readTv(Prefs.tv(this),childId).getJSONObject("gateState").optJSONObject("pending")?.optJSONObject("flow")
            if(f?.optString("id")==taskId){
                val watched=f.optInt("videoSeconds");val target=f.optInt("targetSeconds")
                playerTime.text=if(f.optString("mode")=="both")"${playerTime.text} · 已看 ${clock(watched)} · 返回可练习"
                    else "${playerTime.text} · 已看 ${clock(watched)} / ${clock(target)}${if(watched>=target)" · 可以完成学习" else ""}"
            }
        }

        if(first||(!lastPlaying&&(wasPlaying||playerBar.visibility!=View.VISIBLE))){showPlayerControls();if(first)play.requestFocus()}
        if(lastPlaying&&!wasPlaying){handler.removeCallbacks(hidePlayerBar);handler.postDelayed(hidePlayerBar,3000)}
    }
    @Deprecated("Android activity callback")
    override fun onActivityResult(requestCode:Int,resultCode:Int,data:Intent?){super.onActivityResult(requestCode,resultCode,data);if(requestCode==701){if(webReleased){recreate();return};restored=false;loadingAt=SystemClock.elapsedRealtime();web.loadUrl(originalUrl)}}
    private fun compatibility() {
        web.evaluateJavascript("(function(){if(!Array.prototype.at)Object.defineProperty(Array.prototype,'at',{value:function(n){n=Math.trunc(n)||0;if(n<0)n+=this.length;return this[n];},configurable:true,writable:true});})()", null)
    }
    private fun showScan() {
        val current = Uri.parse(web.url ?: "")
        if (current.host != "auth.smartedu.cn" || current.path?.contains("login") != true) return
        updateQr(manual = true, switchMode = true)
    }
    private fun updateQr(manual: Boolean = false, switchMode: Boolean = false) {
        val current = Uri.parse(web.url ?: "")
        if (qrBusy || current.host != "auth.smartedu.cn" || current.path?.contains("login") != true) return
        val now = SystemClock.elapsedRealtime()
        val mayRefresh = now - qrLastRefresh >= (if (manual) 1500L else 15000L) && (manual || qrRefreshes < 5)
        qrBusy = true
        val options = JSONObject().put("switchMode", switchMode).put("refreshExpired", mayRefresh)
        web.evaluateJavascript("(" + qrScript + ")(" + options.toString() + ")") { raw ->
            qrBusy = false
            if (webReleased || !visible || !hasWindowFocus() || Uri.parse(web.url ?: "").host != "auth.smartedu.cn") return@evaluateJavascript
            val state = try { JSONTokener(raw).nextValue() as? String ?: "unavailable" } catch (_: Exception) { "unavailable" }
            qrState = state
            if (state == "refreshed") { qrLastRefresh = SystemClock.elapsedRealtime(); qrRefreshes = if (manual) 0 else qrRefreshes + 1 }
            when (state) {
                "waiting", "refreshed" -> { scanAfterLoad = false; scan.text = "刷新二维码"; status.text = if (state == "refreshed") "正在获取新二维码…过期会自动更新，菜单键也可选择“刷新二维码”。" else "使用智慧教育或智慧中小学App扫码。过期自动更新，扫描成功后等待手机确认。" }
                "pending" -> { scanAfterLoad = false; scan.text = "等待手机确认"; status.text = "扫描成功，请在手机端确认登录；当前会话会保留。" }
                "expired" -> { scan.text = "刷新二维码"; status.text = if (now - qrLastRefresh < 15000L) "正在重新获取二维码，请稍等。" else "二维码已过期，按确认键或上方“刷新二维码”继续。" }
                "password" -> scan.text = "扫码登录"
                else -> if (manual) status.text = "官网扫码入口尚未就绪，请稍后再试；也可选择官网登录或官网注册。"
            }
            if (manual && state != "unavailable") web.requestFocus()
            if (BuildConfig.APPLICATION_ID.endsWith(".logintest")) java.io.File(filesDir, "course-qr-state.json").writeText(JSONObject().put("state", state).put("automaticRefreshes", qrRefreshes).put("manual", manual).toString())
        }
    }
    private fun releaseWeb(){
        val old=courseWeb ?: return
        webReleased=true;pageEpoch++;nativeProbe=false
        CookieManager.getInstance().flush()
        popupViews.toList().forEach{runCatching{it.destroy()}};popupViews.clear()
        courseWeb=null
        runCatching{old.stopLoading();old.webChromeClient=null;old.webViewClient=WebViewClient();(old.parent as? android.view.ViewGroup)?.removeView(old);old.removeAllViews();old.destroy()}
        mediaHeaders.clear()
    }
    private fun tryNativePlayer(){
        if(!purePlayer||nativeAttempted||nativeProbe||webReleased||intent.getBooleanExtra("webCourseCompatibility",false)||!eligible())return
        nativeProbe=true;val epoch=pageEpoch
        val code="(function(){var v=document.querySelector('video[data-adventure-video]')||document.querySelector('video');if(!v)return null;var s=v.currentSrc||v.src||'',key='',keyUri='';var all=window.videojs&&window.videojs.getPlayers&&window.videojs.getPlayers();if(all)Object.keys(all).some(function(k){var p=all[k];if(!p||!p.el||!p.el().contains(v))return false;var x=p.currentSource&&p.currentSource();if(x&&x.src)s=x.src;var h=p.tech_&&p.tech_.hls;if(h&&h.key instanceof ArrayBuffer&&h.key.byteLength===16){var m=h.playlists&&h.playlists.media(),uris=[];(m&&m.segments||[]).forEach(function(t){if(t.key){var u=t.key.resolvedUri||new URL(t.key.uri,m.resolvedUri||s).href;if(uris.indexOf(u)<0)uris.push(u);}});if(uris.length===1){keyUri=uris[0];var b=new Uint8Array(h.key),text='';for(var i=0;i<b.length;i++)text+=String.fromCharCode(b[i]);key=btoa(text);}}return true;});return JSON.stringify({src:s,position:v.currentTime,sessionKey:key,sessionKeyUri:keyUri});})()"
        web.evaluateJavascript(code){raw->
            nativeProbe=false;if(epoch!=pageEpoch||isFinishing||foreground!==this)return@evaluateJavascript
            runCatching{
                val value=JSONTokener(raw).nextValue() as? String ?: return@runCatching
                val d=JSONObject(value);var uri=Uri.parse(d.optString("src"))
                val owned=BuildConfig.APPLICATION_ID.endsWith(".logintest")&&intent.getBooleanExtra("testNativeCourse",false)
                if(owned){uri=Uri.parse("http://127.0.0.1:19300/owned-video.mp4")}
                else if(uri.scheme!="https"||uri.userInfo!=null||uri.port !in listOf(-1,443)||!(uri.host ?: "").endsWith(".ykt.cbern.com.cn")||!(uri.path?.let{it.endsWith(".m3u8")||it.endsWith(".mp4")} ?: false))return@runCatching
                val headers=mutableMapOf("User-Agent" to web.settings.userAgentString,"Referer" to originalUrl)
                mediaHeaders[uri.toString()]?.forEach{(key,value)->if(key.lowercase() in listOf("authorization","cookie","referer","origin","user-agent","x-nd-auth"))headers[key]=value}
                CookieManager.getInstance().getCookie(uri.toString())?.let{headers["Cookie"]=it}
                val position=if(!loginOnly&&!restored)restorePosition else d.optDouble("position",0.0)
                val authorisedRequests=mediaHeaders.toMap()
                val keyUri=Uri.parse(d.optString("sessionKeyUri"))
                val sessionKey=if(keyUri.scheme=="https"&&keyUri.host=="ndvideo-key.ykt.eduyun.cn"&&keyUri.userInfo==null&&keyUri.port in listOf(-1,443))runCatching{android.util.Base64.decode(d.optString("sessionKey"),android.util.Base64.DEFAULT)}.getOrNull()?.takeIf{it.size==16}else null
                // If the official SDK cannot hand over its current private session, keep its own player.
                if(!owned&&uri.host?.contains("-ndr-private.")==true&&uri.path?.endsWith(".m3u8")==true&&sessionKey==null){if(lastVideo.optBoolean("ready"))nativeAttempted=true;return@runCatching}
                nativeAttempted=true
                previousTime=0;previousPosition=-1.0;loadingAt=SystemClock.elapsedRealtime()
                showPlayerCover("正在准备视频…",false)
                // The URL came from this authenticated player. Release its page before opening a decoder.
                releaseWeb()
                nativePlayer=CourseNativePlayer(this,playerFrame,uri,headers,authorisedRequests,if(sessionKey!=null)keyUri else null,sessionKey,position,{
                    releaseWeb();restored=true;previousTime=0;previousPosition=-1.0
                    nativePlayer?.let{updatePlayer(it.state())}
                    playerDiagnostic("native-first-frame",JSONObject().put("webReleased",webReleased).put("openCoursePages",openPages.count{it.purePlayer}))
                },{
                    playerDiagnostic("native-error",nativePlayer?.state() ?: JSONObject())
                    if(webReleased){nativePlayer?.let{updatePlayer(it.state())}}
                    else{nativePlayer?.dispose();nativePlayer=null;web.evaluateJavascript("(function(){var v=document.querySelector('video');if(v)v.play();})()",null);showPlayerCover("正在继续准备视频…",false)}
                })
            }.onFailure{if(webReleased){pageLoadFailed=true;showPlayerCover("视频暂未准备成功，可重试播放。",false,true)}}
        }
    }
    private fun sampleNative(){
        val player=nativePlayer ?: return
        val d=player.state();val now=SystemClock.elapsedRealtime();val position=d.optDouble("position")
        updatePlayer(d)
        if(!loginOnly&&hasWindowFocus()&&d.optBoolean("ready")&&!d.optBoolean("seeking")&&playerCover.visibility!=View.VISIBLE){
            val elapsed=if(previousTime==0L)0L else now-previousTime;val advance=position-previousPosition
            val seconds=if(d.optBoolean("playing")&&previousPosition>=0&&advance>0&&advance<=elapsed/1000.0+2&&elapsed in 1..6000)minOf(advance,elapsed/1000.0)else 0.0
            LearningTasks.videoProgress(this,childId,taskId,position,seconds,d.optDouble("duration"))
            previousTime=now;previousPosition=position
        }else{previousTime=0;previousPosition=-1.0}
        if(BuildConfig.APPLICATION_ID.endsWith(".logintest"))java.io.File(filesDir,"course-native-state.json").writeText(d.put("webReleased",webReleased).toString())
    }
    private fun eligible(): Boolean = try { if(webReleased)nativePlayer!=null else CourseWebPolicy.sameLesson(Uri.parse(web.url ?: pageUrl), Uri.parse(originalUrl)) } catch (_: Exception) { false }
    private fun applyPlay() {
        if(purePlayer)playerDiagnostic("play-command",JSONObject().put("eligible",eligible()).put("desired",pendingPlay))
        if (!eligible()) { status.text = "请先完成官网登录，再点“返回本课”。登录、注册页面不计学习时长。"; return }
        val desired = pendingPlay ?: return
        nativePlayer?.let{if(desired)it.play() else it.pause();pendingPlay=null;updatePlayer(it.state());return}
        if(purePlayer){val epoch=pageEpoch;web.evaluateJavascript("JSON.stringify(("+playerScript+")({action:'"+(if(desired)"play" else "pause")+"'}))"){raw->if(epoch==pageEpoch&&!isFinishing)runCatching{val d=JSONObject(JSONTokener(raw).nextValue() as? String ?: "{}");if(d.optBoolean("found"))pendingPlay=null;updatePlayer(d)}};return}
        web.evaluateJavascript("(function(){var v=document.querySelector('video');if(!v)return false;" + (if (desired) "v.muted=false;v.play();" else "v.pause();") + "return true;})()") {
            if (it == "true") pendingPlay = null else { status.text = "先在官网点课程视频；如提示登录，请完成官网登录。"; web.requestFocus() }
        }
    }
    private fun setViewing(enabled: Boolean) {
        if(purePlayer)return
        // 官网实际播放后才放大播放器，登录和注册页面始终原样显示。
        val code = if (enabled) "var v=document.querySelector('video');if(!v||v.paused)return;var p=v.closest('.video-js')||v.parentElement;p.setAttribute('data-kb-course-player','1');var s=document.createElement('style');s.id='kb-course-view';s.textContent='[data-kb-course-player]{position:fixed!important;top:0!important;left:0!important;width:100vw!important;height:100vh!important;z-index:100!important;background:black!important}[data-kb-course-player] video{width:100%!important;height:100%!important;object-fit:contain!important}';document.head.appendChild(s);" else "var s=document.getElementById('kb-course-view');if(s)s.remove();"
        web.evaluateJavascript("(function(){" + code + "})()", null)
    }
    private fun sample() {
        if(foreground!==this||isFinishing)return
        if(nativePlayer!=null){sampleNative();return}
        if(webReleased)return
        tryNativePlayer()
        if(diagnostics&&purePlayer)playerDiagnostic("readiness",JSONObject().put("documentFinished",pageFinished).put("focus",hasWindowFocus()).put("currentLesson",eligible()).put("callbackLesson",runCatching{CourseWebPolicy.sameLesson(Uri.parse(pageUrl),Uri.parse(originalUrl))}.getOrDefault(false)))
        // A SPA or a slow ancillary resource can keep the page load open after its video is ready.
        if(!pageFinished&&!purePlayer)return
        updateQr()
        val credit = !loginOnly && eligible() && hasWindowFocus()
        val epoch=pageEpoch;val seek=seekGeneration
        val expression=if(purePlayer){if(eligible())"JSON.stringify(("+playerScript+")({action:'sample'}))" else "JSON.stringify({found:false})"}else "JSON.stringify((function(){var v=document.querySelector('video');return v?{found:true,position:v.currentTime,playing:!v.paused&&!v.ended&&!v.seeking&&v.readyState>=3,error:!!v.error,duration:isFinite(v.duration)?v.duration:0}:{found:false};})())"
        web.evaluateJavascript(expression) { raw ->
            if (foreground!==this || epoch!=pageEpoch || seek!=seekGeneration || isFinishing) return@evaluateJavascript
            try {
                val d = JSONObject(JSONTokener(raw).nextValue() as? String ?: "{}"); val position = d.optDouble("position", 0.0); val now = SystemClock.elapsedRealtime()
                if(purePlayer)updatePlayer(d)
                if (BuildConfig.APPLICATION_ID.endsWith(".logintest")) java.io.File(filesDir, "course-page-state.json").writeText(JSONObject().put("host", Uri.parse(pageUrl).host).put("path", Uri.parse(pageUrl).path).put("video", d).put("loginOnly", loginOnly).toString())
                if (credit && eligible() && d.optBoolean("found") && !d.optBoolean("seeking") && position.isFinite() && (!purePlayer || (d.optBoolean("ready")&&d.optBoolean("isolated")&&playerCover.visibility!=View.VISIBLE))) {
                    if (pendingPlay != null) applyPlay()
                    if (!restored && !restorePending && restorePosition > 0 &&
                        d.optBoolean("ready") && d.optBoolean("seekable") && d.optDouble("duration", 0.0) > 0) {
                        val target=minOf(restorePosition,(d.getDouble("duration")-1).coerceAtLeast(0.0));restorePending=true
                        web.evaluateJavascript("(function(){var v=document.querySelector('video[data-adventure-video]')||document.querySelector('video');if(!v||v.readyState<2||!v.seekable.length||v.seekable.end(v.seekable.length-1)<"+target+")return false;if(Math.abs(v.currentTime-"+target+")>2)v.currentTime="+target+";return true;})()"){result->if(epoch==pageEpoch){restorePending=false;if(result=="true")restored=true}}
                    }
                    // Do not replace the last saved position with the page's initial position while seeking back.
                    if (restorePending) {
                        previousTime = 0L
                        previousPosition = -1.0
                        return@evaluateJavascript
                    }
                    val elapsed = if (previousTime == 0L) 0L else now - previousTime; val advance = position - previousPosition
                    if (d.optBoolean("playing") && previousPosition >= 0 && advance > 0 && advance <= elapsed / 1000.0 + 2 && elapsed in 1..6000) LearningTasks.videoProgress(this, childId, taskId, position, minOf(advance, elapsed / 1000.0),d.optDouble("duration"))
                    else LearningTasks.videoProgress(this, childId, taskId, position, 0.0,d.optDouble("duration"))
                    previousPosition = position; previousTime = now
                    if (d.optBoolean("playing") && !viewing && !browseRequested) { viewing = true; setViewing(true) }
                    status.text = when { d.optBoolean("error") -> "官网视频暂不可播放，可返回网页核对登录。"; d.optBoolean("playing") -> "正在播放 · ${position.toInt()}秒 · 仅累计本课实际播放时间"; else -> "课程已暂停 · ${position.toInt()}秒" }
                } else {
                    previousTime = 0L; previousPosition = -1.0
                    if (loginOnly && eligible() && d.optBoolean("found")) {
                        if(pendingPlay != null) applyPlay()
                        if(d.optBoolean("playing") && intent.hasExtra("catalogActivityId") && !viewing && !browseRequested){viewing=true;setViewing(true)}
                        status.text = when {
                        d.optBoolean("error") -> "官网视频暂不可播放，可返回网页核对登录。"
                        d.optBoolean("playing") -> "正在播放 · ${position.toInt()}秒 · 浏览模式不累计任务积分"
                        else -> "课程已暂停 · ${position.toInt()}秒 · 可在官网页面播放"
                    }
                    }
                }
            } catch (_: Exception) { status.text = "任务已变化，请返回学习。" }
        }
    }
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if(purePlayer)playerDiagnostic("key",JSONObject().put("key",event.keyCode).put("action",event.action).put("controlsVisible",::playerBar.isInitialized&&playerBar.visibility==View.VISIBLE).put("focusInControls",currentFocus in controls).put("focusClass",currentFocus?.javaClass?.simpleName ?: "none"))
        if(purePlayer&&event.keyCode in listOf(KeyEvent.KEYCODE_MEDIA_FAST_FORWARD,KeyEvent.KEYCODE_MEDIA_REWIND)){
            if(event.action==KeyEvent.ACTION_DOWN&&::playerCover.isInitialized)seekPlayer(if(event.keyCode==KeyEvent.KEYCODE_MEDIA_FAST_FORWARD)30 else -30)
            return true
        }
        if(purePlayer&&::playerCover.isInitialized&&playerCover.visibility==View.VISIBLE){
            val choices=listOf(playerHint,playerLogin,playerRetry,playerLeave).filter{it.isShown}
            if(event.keyCode in listOf(KeyEvent.KEYCODE_DPAD_UP,KeyEvent.KEYCODE_DPAD_DOWN,KeyEvent.KEYCODE_DPAD_LEFT,KeyEvent.KEYCODE_DPAD_RIGHT)){
                if(event.action==KeyEvent.ACTION_DOWN){val i=choices.indexOf(currentFocus).coerceAtLeast(0);val delta=if(event.keyCode==KeyEvent.KEYCODE_DPAD_UP||event.keyCode==KeyEvent.KEYCODE_DPAD_LEFT)-1 else 1;choices[(i+delta).coerceIn(0,choices.lastIndex)].requestFocus()};return true
            }
            if(event.keyCode in listOf(KeyEvent.KEYCODE_DPAD_CENTER,KeyEvent.KEYCODE_ENTER)){
                if(event.action==KeyEvent.ACTION_DOWN&&event.repeatCount==0)coverKeyTarget=currentFocus
                if(event.action==KeyEvent.ACTION_UP){val target=coverKeyTarget;coverKeyTarget=null;if(target is Button&&target===currentFocus&&target in choices&&target.isShown)target.performClick()};return true
            }
        }
        if(purePlayer&&::playerCover.isInitialized&&playerCover.visibility!=View.VISIBLE){
            if(playerKeyConsumed&&event.keyCode in listOf(KeyEvent.KEYCODE_DPAD_CENTER,KeyEvent.KEYCODE_ENTER)){if(event.action==KeyEvent.ACTION_UP)playerKeyConsumed=false;return true}
            if(event.action==KeyEvent.ACTION_DOWN){
                if(event.keyCode in listOf(KeyEvent.KEYCODE_DPAD_CENTER,KeyEvent.KEYCODE_ENTER)&&(playerBar.visibility!=View.VISIBLE||currentFocus !in controls)){playerKeyConsumed=true;desiredPlaying=!lastPlaying;pendingPlay=desiredPlaying;applyPlay();showPlayerControls();play.requestFocus();return true}
                if(event.keyCode==KeyEvent.KEYCODE_MENU){showPlayerControls(true);play.requestFocus();return true}
                if(event.keyCode in listOf(19,20,21,22)){
                    if(playerBar.visibility!=View.VISIBLE||currentFocus !in controls){
                        val step=when(event.keyCode){21->if(seekPlayer(-10))playerBackStep else play;22->if(seekPlayer(10))playerForwardStep else play;else->play}
                        showPlayerControls(playerAuthControl.visibility==View.VISIBLE);step.requestFocus()
                    }else{
                        showPlayerControls(playerAuthControl.visibility==View.VISIBLE)
                        val enabled=controls.filter{it.isEnabled};val i=enabled.indexOf(currentFocus);val delta=if(event.keyCode in listOf(19,21))-1 else 1
                        enabled[if(i<0)enabled.indexOf(play).coerceAtLeast(0) else (i+delta+enabled.size)%enabled.size].requestFocus()
                    };return true
                }
            }
        }
        if (event.keyCode in listOf(KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER)) {
            if (qrConfirmConsumed && event.action == KeyEvent.ACTION_UP) { qrConfirmConsumed = false; return true }
            if (event.action == KeyEvent.ACTION_DOWN && (qrConfirmConsumed || (qrState == "expired" && courseWeb?.hasFocus()==true))) {
                if (!qrConfirmConsumed && event.repeatCount == 0) updateQr(manual = true, switchMode = true)
                qrConfirmConsumed = true; return true
            }
        }
        if (event.action == KeyEvent.ACTION_DOWN && event.keyCode == KeyEvent.KEYCODE_MENU) { (if(more.parent!=null)more else browse).requestFocus(); return true }
        if (event.action == KeyEvent.ACTION_DOWN && currentFocus in controls && event.keyCode in listOf(19, 20, 21, 22)) {
            if (event.keyCode == 20) web.requestFocus() else { val i = controls.indexOf(currentFocus); val delta = if (event.keyCode == 21 || event.keyCode == 19) -1 else 1; controls[(i + delta + controls.size) % controls.size].requestFocus() }; return true
        }
        return super.dispatchKeyEvent(event)
    }
    override fun onBackPressed() { if(!purePlayer&&courseWeb!=null && web.hasFocus() && web.canGoBack()) web.goBack() else finish() }
    override fun onResume() { super.onResume(); if (courseWeb==null&&nativePlayer==null) return; foreground=this;visible = true; nativePlayer?.resume();GateService.live?.setOurAppForeground(true); handler.post(poll) }
    override fun onPause() {
        if(foreground===this){foreground=null;visible=false};handler.removeCallbacks(poll); previousTime = 0L; previousPosition = -1.0; desiredPlaying = false; pendingPlay = null; qrConfirmConsumed = false;playerKeyConsumed=false;coverKeyTarget=null
        nativePlayer?.suspend()
        if (courseWeb!=null) web.evaluateJavascript("(function(){var v=document.querySelector('video[data-adventure-video]')||document.querySelector('video');if(v)v.pause();})()", null)
        CookieManager.getInstance().flush(); GateService.live?.setOurAppForeground(false); super.onPause()
    }
    override fun onStop() { super.onStop(); if (!isFinishing) GateService.live?.ensurePendingActivityVisible() }
    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null); CookieManager.getInstance().flush()
        if (diagnostics && (foreground==null||foreground?.diagnostics!=true)) WebView.setWebContentsDebuggingEnabled(false)
        nativePlayer?.dispose();nativePlayer=null;releaseWeb();openPages.remove(this)
        GateService.live?.refreshCourseMemory()
        if(foreground===this){foreground=null;visible=false};super.onDestroy()
        if (foreground==null&&FamilyStore.ids(Prefs.tv(this)).any { FamilyStore.hasWork(Prefs.tv(this), it) }) GateService.live?.ensurePendingActivityVisible()
    }
}
