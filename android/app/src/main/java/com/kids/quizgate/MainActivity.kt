package com.kids.quizgate

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter

/** 孩子的营地首页；管理操作仍须家长验证。 */
class MainActivity : Activity() {
    companion object { const val EXTRA_ASK_SCREEN = "ask_screen_shot" }
    private lateinit var adventure: AdventureHomeView
    private val buttons = mutableListOf<Button>()
    private val homeCourses by lazy { org.json.JSONObject(assets.open("www/data/courses.json").bufferedReader(Charsets.UTF_8).use{it.readText()}).getJSONArray("courses") }
    private var lastHomeFrame = ""
    private var previewStamp=""
    private var studyPreview:org.json.JSONObject?=null
    private val previewWorker=java.util.concurrent.Executors.newSingleThreadExecutor()
    private var previewGeneration=0
    private var previewAt=0L
    private val handler = Handler(Looper.getMainLooper())
    private val tick = object : Runnable { override fun run() { refresh(); handler.postDelayed(this, 2000) } }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        CrashCatcher.install(this); HttpHost.ensure(this)
        if (!Prefs.app(this).getBoolean("simple_home_migrated", false)) Prefs.app(this).edit()
            .putBoolean(Prefs.P_DIAG_OPEN, BuildConfig.DEBUG).putBoolean(Prefs.P_MORE_OPEN, false).putBoolean("simple_home_migrated", true).apply()
        val root = android.widget.FrameLayout(this)
        adventure = AdventureHomeView(this); root.addView(adventure, android.widget.FrameLayout.LayoutParams(-1,-1))
        val frames = listOf(intArrayOf(890,570,820,155),intArrayOf(800,785,320,82),intArrayOf(1150,785,320,82),intArrayOf(1500,785,320,82),intArrayOf(85,940,300,82),intArrayOf(1535,940,300,82))
        listOf("开始冒险", "我的成长", "我的奖励", "复习挑战", "返回电视", "家长入口").forEachIndexed { index, title ->
            val b = ForestUI.button(this, title, index == 0)
            if(index == 0) b.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX,72f*resources.displayMetrics.widthPixels/1920f)
            root.addView(b, android.widget.FrameLayout.LayoutParams(1,1)); buttons.add(b)
        }
        root.addOnLayoutChangeListener { _, l, t, r, b, _, _, _, _ ->
            val sx=(r-l)/1920f;val sy=(b-t)/1080f
            buttons.forEachIndexed { i, view -> val p=frames[i];val current=view.layoutParams as android.widget.FrameLayout.LayoutParams
                val w=(p[2]*sx).toInt();val h=(p[3]*sy).toInt();val x=(p[0]*sx).toInt();val y=(p[1]*sy).toInt()
                if(current.width!=w||current.height!=h||current.leftMargin!=x||current.topMargin!=y)view.layoutParams=android.widget.FrameLayout.LayoutParams(w,h).apply{leftMargin=x;topMargin=y}
            }
        }
        ForestUI.icon(buttons[1],android.R.drawable.ic_menu_sort_by_size)
        ForestUI.icon(buttons[2],android.R.drawable.btn_star_big_on)
        ForestUI.icon(buttons[3],android.R.drawable.ic_menu_compass)
        buttons[0].setOnClickListener { startAdventure() }
        for(i in 1..3)buttons[i].setOnClickListener { startActivity(Intent(this, ChildHubActivity::class.java).putExtra("page",arrayOf("growth","rewards","review")[i-1])) }
        buttons[4].setOnClickListener { returnToTV() }
        buttons[5].setOnClickListener { ParentGuard.clearNative(); ParentDialogs.verify(this) { startActivity(Intent(this, SetupActivity::class.java)) } }
        setContentView(root)
        buttons[0].requestFocus()
        adventure.loadArtwork(previewWorker)
        refresh()
        handler.post { DebugConnectionImport.consume(applicationContext) }
        if (intent.getBooleanExtra(EXTRA_ASK_SCREEN, false)) handler.post { openScreenRequest() }
    }
    override fun onResume() {
        super.onResume(); GateService.managementVisible = true; GateService.appInForeground = true; GateService.live?.setOurAppForeground(true)
        if (!GateService.running && Prefs.app(this).getBoolean(Prefs.P_ENABLED, false)) {
            val justBooted = android.os.SystemClock.elapsedRealtime() < 180000L
            NativeUI.startGate(this, if (justBooted) GateService.ACTION_BOOT else GateService.ACTION_START)
        }
        handler.post(tick)
    }
    override fun onPause() {
        handler.removeCallbacks(tick); super.onPause()
        GateService.managementVisible = false; GateService.appInForeground = false
        GateService.live?.setOurAppForeground(false); GateService.live?.ensurePendingActivityVisible()
    }
    private fun refresh() {
        adventure.snapshot = RewardStore.snapshot(Prefs.tv(this));adventure.activeChildId=FamilyStore.activeId(Prefs.tv(this))
        val pending = FamilyStore.ids(Prefs.tv(this)).any { FamilyStore.hasWork(Prefs.tv(this),it) }
        val startLabel=if(pending) "继续冒险" else "开始冒险";if(buttons[0].text.toString()!=startLabel)buttons[0].text=startLabel
        if(buttons[4].text.toString()!="返回电视")buttons[4].text="返回电视"
        buttons[4].visibility = if(pending) View.INVISIBLE else View.VISIBLE
        val id=FamilyStore.activeId(Prefs.tv(this));val cfg=Kv.readCfg(Prefs.tv(this),id);val profile=cfg.getJSONObject("profile")
        val task=Kv.readTv(Prefs.tv(this),id).getJSONObject("gateState").optJSONObject("pending")
        val learning=cfg.getJSONObject("gate").getJSONObject("learning")
        val selected=learning.optJSONArray("courseIds")
        val onlyCourse=if(selected?.length()==1)(0 until homeCourses.length()).map{homeCourses.getJSONObject(it)}.find{it.optString("id")==selected.optString(0)&&it.optInt("grade")==profile.optInt("grade")} else null
        val stamp=id+cfg.getJSONObject("profile").toString()+learning.toString()+task?.optJSONObject("flow")?.optString("id")+Prefs.tv(this).getString("adaptive_study_v1","").hashCode()
        val now=android.os.SystemClock.elapsedRealtime()
        if(stamp!=previewStamp||(studyPreview?.optBoolean("preparing")==true&&now-previewAt>15000)){if(stamp!=previewStamp)studyPreview=null;previewStamp=stamp;previewAt=now;val generation=++previewGeneration;if(learning.optBoolean("enabled")&&learning.optBoolean("automatic"))previewWorker.execute{val result=runCatching{AdaptiveStudy.summary(applicationContext,id,true)}.getOrNull();handler.post{if(!isDestroyed&&generation==previewGeneration){studyPreview=result;refresh()}}}}
        val preview=HomeTaskSummary.of(cfg,task,studyPreview,onlyCourse?.optString("title") ?: "")
        adventure.mission=preview.title
        val grade=listOf("","一","二","三","四","五","六").getOrElse(profile.optInt("grade")){""}
        adventure.scope=profile.getJSONArray("subjects").let{a -> (0 until a.length()).map{a.getString(it)}.joinToString(" · ")}+" · ${grade}年级"+when(profile.optInt("semester")){1->"上册";2->"下册";else->""}
        adventure.steps=preview.amount;adventure.duration=preview.duration
        adventure.notice=if(FamilyStore.viewing(Prefs.tv(this)).size>1) "共同观看 · 每个孩子的进度分别保存" else ""
        val frame=listOf(adventure.snapshot.toString(),adventure.activeChildId,adventure.mission,adventure.scope,adventure.steps,adventure.duration,adventure.notice).joinToString("\u0000")
        if(frame!=lastHomeFrame){lastHomeFrame=frame;adventure.contentDescription="成长冒险岛，${adventure.mission}，${adventure.scope}，${adventure.steps}，${adventure.duration}";adventure.invalidate()}
    }

    override fun onDestroy(){previewGeneration++;previewWorker.shutdownNow();super.onDestroy()}

    private fun startAdventure() {
        try {
            val id=FamilyStore.activeId(Prefs.tv(this))
            val sp=Prefs.tv(this)
            var task=Kv.readTv(sp,id).getJSONObject("gateState").optJSONObject("pending")
            if(task==null && !FamilyStore.hasWork(sp,id) && LearningTasks.enabled(this,id))task=LearningTasks.action(this,org.json.JSONObject().put("childId",id).put("action","prepare")).optJSONObject("task")
            val flow=task?.optJSONObject("flow")
            if(flow?.optString("stage")=="learning"&&flow.optJSONObject("course")?.has("webResource")==true)LearningVideoActivity.open(this,id,flow.getString("id"))else startActivity(Intent(this,GateActivity::class.java))
        }catch(e:Exception){android.widget.Toast.makeText(this,e.message ?: "暂时无法开始，请家长核对课程",android.widget.Toast.LENGTH_LONG).show()}
    }

    private fun returnToTV() {
        if (FamilyStore.ids(Prefs.tv(this)).any { FamilyStore.hasWork(Prefs.tv(this), it) }) {
            startActivity(Intent(this, GateActivity::class.java).putExtra(GateActivity.EXTRA_PLAY, true))
        } else if (HomeLauncherMode.openTelevisionHome(this)) {
            finish()
        } else android.widget.Toast.makeText(this, "暂时找不到电视桌面，请家长检查默认桌面设置", android.widget.Toast.LENGTH_LONG).show()
    }
    private fun showPairing() {
        val origin = DeviceHealth.origin(this)
        val content = NativeUI.column(this, 16)
        content.addView(NativeUI.text(this, "手机与电视连接同一网络，扫码后使用家长管理密码登录。可收藏链接，下次直接输入管理密码。", 17))
        if (!ParentGuard.configured(this)) content.addView(NativeUI.text(this, "首次使用：请家长连接后创建 6 位管理密码。", 16))
        if (origin.contains("127.0.0.1")) content.addView(NativeUI.text(this, "尚未连接局域网，请先连接电视网络。", 17))
        else {
            val loginUrl = origin + "/parent.html" + if (!ParentGuard.configured(this)) "?view=setup#pair=" + Prefs.token(this) else ""
            val matrix = QRCodeWriter().encode(loginUrl, BarcodeFormat.QR_CODE, 360, 360)
            val pixels = IntArray(360 * 360) { i -> if (matrix[i % 360, i / 360]) Color.BLACK else Color.WHITE }
            val bitmap = Bitmap.createBitmap(pixels, 360, 360, Bitmap.Config.RGB_565)
            content.addView(ImageView(this).apply { setImageBitmap(bitmap); contentDescription = "手机管理配对二维码" },
                LinearLayout.LayoutParams(NativeUI.dp(this, 180), NativeUI.dp(this, 180)).apply { gravity = Gravity.CENTER_HORIZONTAL })
            content.addView(NativeUI.text(this, "登录地址：" + origin + "/parent.html", 16))
            if (!ParentGuard.configured(this)) content.addView(NativeUI.text(this, "首次初始化请扫码，或在电视家长入口先设置管理密码。", 16))
        }
        AlertDialog.Builder(this).setTitle("手机管理").setView(content).setPositiveButton("完成", null).show()
    }
    override fun onBackPressed() { returnToTV() }
    private fun openScreenRequest() { ParentDialogs.verify(this) {
        startActivity(Intent(this, MaintenanceActivity::class.java).putExtra(MaintenanceActivity.EXTRA_ASK_SCREEN, true))
    } }
    override fun onNewIntent(intent: Intent?) { super.onNewIntent(intent); handler.post { DebugConnectionImport.consume(applicationContext) }; if (intent?.getBooleanExtra(EXTRA_ASK_SCREEN, false) == true) openScreenRequest() }
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN && event.keyCode in listOf(19, 20, 21, 22) && window.decorView.hasWindowFocus()) {
            val i=buttons.indexOf(currentFocus).coerceAtLeast(0)
            val target=when(event.keyCode){
                KeyEvent.KEYCODE_DPAD_DOWN->intArrayOf(2,4,4,5,0,0)[i]
                KeyEvent.KEYCODE_DPAD_UP->intArrayOf(4,0,0,0,1,3)[i]
                KeyEvent.KEYCODE_DPAD_LEFT->intArrayOf(0,3,1,2,5,4)[i]
                else->intArrayOf(0,2,3,1,5,4)[i]
            }
            buttons[if(buttons[target].visibility==View.VISIBLE)target else 0].requestFocus();return true
        }
        return super.dispatchKeyEvent(event)
    }
}

internal object NativeUI {
    fun dp(ctx: android.content.Context, n: Int) = (n * ctx.resources.displayMetrics.density).toInt()
    fun column(ctx: android.content.Context, padding: Int) = LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL; setPadding(dp(ctx, padding), dp(ctx, padding), dp(ctx, padding), dp(ctx, padding))
    }
    fun text(ctx: android.content.Context, value: String, size: Int) = TextView(ctx).apply {
        text = value; textSize = size.toFloat(); setTextColor(Color.rgb(30, 41, 59)); setPadding(0, dp(ctx, 7), 0, dp(ctx, 7))
    }
    fun button(ctx: android.content.Context, value: String) = Button(ctx).apply {
        text = value; textSize = 17f; isFocusable = true; isFocusableInTouchMode = true
        setBackgroundResource(R.drawable.btn_bg); setTextColor(Color.rgb(29, 78, 150)); minimumHeight = dp(ctx, 54)
    }
    fun startGate(activity: Activity, action: String = GateService.ACTION_START) {
        try {
            val i = Intent(activity, GateService::class.java).setAction(action)
            if (Build.VERSION.SDK_INT >= 26) activity.startForegroundService(i) else activity.startService(i)
        } catch (_: Exception) { android.widget.Toast.makeText(activity, "守护启动受限，请检查设备设置", android.widget.Toast.LENGTH_LONG).show() }
    }
}

internal object ParentDialogs {
    fun verify(activity: Activity, action: () -> Unit) {
        if (ParentGuard.nativeAllowed()) { action(); return }
        show(activity, false, action)
    }
    fun show(activity: Activity, change: Boolean, action: () -> Unit) {
        val create = !ParentGuard.configured(activity) || change
        val content = NativeUI.column(activity, 20)
        val account = EditText(activity).apply { hint = "家长账号"; setText(if (change) ParentGuard.nativeAccountName() else "家长"); isEnabled = !change; filters = arrayOf(android.text.InputFilter.LengthFilter(20)) }
        account.setSingleLine(true)
        account.imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_NEXT
        val names = if (create) emptyList() else ParentGuard.publicUsers(activity).let { list ->
            (0 until list.length()).map { list.getJSONObject(it) }.filter { it.optBoolean("enabled", true) }.map { it.getString("name") }
        }
        var selectedName = names.indexOf(ParentGuard.nativeAccountName()).coerceAtLeast(0)
        val picker = NativeUI.button(activity, if (names.isEmpty()) "选择家长" else "家长：${names[selectedName]} · 确认切换").apply { id = View.generateViewId() }
        if (names.isEmpty()) content.addView(account) else content.addView(picker)
        content.addView(NativeUI.text(activity, if (create) "设置 6 位数字密码，用于暂停守护和设备管理。请勿与连接口令混用。" else "请输入 6 位家长管理密码", 16))
        fun field(hint: String) = EditText(activity).apply { id = View.generateViewId(); setSingleLine(true); inputType = InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD; transformationMethod = android.text.method.PasswordTransformationMethod.getInstance(); this.hint = hint; filters = arrayOf(android.text.InputFilter.LengthFilter(6)); imeOptions = android.view.inputmethod.EditorInfo.IME_ACTION_DONE }
        val pin = field(if (create) "新的家长管理密码" else "家长管理密码"); content.addView(pin)
        picker.nextFocusDownId = pin.id; pin.nextFocusUpId = picker.id
        picker.setOnClickListener {
            AlertDialog.Builder(activity).setTitle("选择自己的家长账号").setSingleChoiceItems(names.toTypedArray(), selectedName) { choice, index ->
                selectedName = index; picker.text = "家长：${names[index]} · 确认切换"; pin.text.clear(); choice.dismiss(); pin.requestFocus()
            }.setNegativeButton("取消", null).show()
        }
        val confirmation = field("再次输入密码"); if (create) content.addView(confirmation)
        val message = NativeUI.text(activity, "", 15); content.addView(message)
        val dialog = AlertDialog.Builder(activity).setTitle(if (create) "设置家长密码" else "家长验证")
            .setView(content).setNegativeButton("取消", null).setPositiveButton("确认", null).create()
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                val value = pin.text.toString(); val repeated = confirmation.text.toString()
                val name = if (names.isEmpty()) account.text.toString() else names[selectedName]
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled = false; message.text = "正在验证…"
                picker.isEnabled = false; account.isEnabled = false; pin.isEnabled = false; confirmation.isEnabled = false
                Thread {
                    try {
                        if (create) { require(!change || ParentGuard.nativeAllowed()) { "家长验证已过期，请重新进入" }; ParentGuard.set(activity, value, repeated, change, name) }
                        else ParentGuard.check(activity, value, name)
                        require(!ParentGuard.nativeReadOnly()) { "只读家长请在手机查看记录，不能进入电视设置" }
                        ParentGuard.allowNative()
                        activity.runOnUiThread { dialog.dismiss(); action() }
                    } catch (e: Exception) { activity.runOnUiThread { message.text = e.message; pin.text.clear(); picker.isEnabled = true; account.isEnabled = !change; pin.isEnabled = true; confirmation.isEnabled = true; dialog.getButton(AlertDialog.BUTTON_POSITIVE).isEnabled = true; pin.requestFocus() } }
                }.start()
            }
        }
        dialog.show()
        dialog.window?.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN)
        if (names.isNotEmpty()) picker.requestFocus() else account.requestFocus()
        pin.nextFocusDownId = if (create) confirmation.id else dialog.getButton(AlertDialog.BUTTON_POSITIVE).id
        pin.setOnKeyListener { _, code, event ->
            when (code) {
                KeyEvent.KEYCODE_DPAD_DOWN -> { if (event.action == KeyEvent.ACTION_DOWN) { if (create) confirmation.requestFocus() else dialog.getButton(AlertDialog.BUTTON_POSITIVE).requestFocus() }; true }
                KeyEvent.KEYCODE_DPAD_UP -> { if (event.action == KeyEvent.ACTION_DOWN) { if (names.isNotEmpty()) picker.requestFocus() else account.requestFocus() }; true }
                else -> false
            }
        }
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).nextFocusUpId = if (create) confirmation.id else pin.id
        pin.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == android.view.inputmethod.EditorInfo.IME_ACTION_DONE) {
                if (create) confirmation.requestFocus() else dialog.getButton(AlertDialog.BUTTON_POSITIVE).performClick()
                true
            } else false
        }
    }
}

