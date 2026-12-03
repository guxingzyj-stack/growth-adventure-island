package com.kids.quizgate

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.text.SpannableString
import android.text.Spanned
import android.text.style.RelativeSizeSpan
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import org.json.JSONArray
import org.json.JSONObject

/** TV parent actions stay short; phone handles detailed curricula, bank and account forms. */
class SetupActivity : Activity() {
    private val ink=Color.rgb(32,65,54)
    private var focused="phone"
    private val controls=linkedMapOf<String,Button>()
    private lateinit var guardOverview: TextView
    private var guardStartingUntil = 0L
    private val handler = Handler(Looper.getMainLooper())
    private val guardRefresh = object : Runnable {
        override fun run() {
            refreshGuardOverview()
            handler.postDelayed(this, 1500L)
        }
    }
    private fun dp(n:Int)=NativeUI.dp(this,n)
    override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState);applyFullscreen()}
    override fun onResume(){super.onResume();if(!ParentGuard.nativeManager()){finish();return};GateService.managementVisible=true;GateService.appInForeground=true;GateService.live?.setOurAppForeground(true);render();handler.postDelayed(guardRefresh,1500L)}
    override fun onPause(){handler.removeCallbacks(guardRefresh);super.onPause();GateService.managementVisible=false;GateService.appInForeground=false;GateService.live?.setOurAppForeground(false);GateService.live?.ensurePendingActivityVisible()}
    override fun onDestroy(){if(isFinishing)ParentGuard.clearNative();super.onDestroy()}
    override fun onWindowFocusChanged(hasFocus:Boolean){super.onWindowFocusChanged(hasFocus);if(hasFocus)applyFullscreen()}
    private fun allowed(action:()->Unit){if(ParentGuard.nativeManager())action()else{android.widget.Toast.makeText(this,"家长验证已过期，请重新进入",android.widget.Toast.LENGTH_LONG).show();finish()}}
    private fun shape(color:Int,stroke:Int=Color.rgb(218,225,207),width:Int=1)=GradientDrawable().apply{setColor(color);cornerRadius=dp(14).toFloat();setStroke(dp(width),stroke)}
    private fun text(value:String,size:Int=16)=NativeUI.text(this,value,size).apply{setTextColor(ink);setPadding(0,dp(3),0,dp(3))}
    private fun button(key:String,title:String,detail:String="",action:()->Unit):Button{
        val label=if(detail.isEmpty())title else "$title\n$detail"
        return Button(this).apply{
            id=View.generateViewId();text=SpannableString(label).apply{if(detail.isNotEmpty())setSpan(RelativeSizeSpan(.68f),title.length+1,label.length,Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)}
            textSize=20f;isAllCaps=false;setTextColor(ink);gravity=Gravity.CENTER_VERTICAL or Gravity.START;setPadding(dp(16),dp(10),dp(16),dp(10));typeface=Typeface.DEFAULT_BOLD
            isFocusable=true;isFocusableInTouchMode=true;minimumHeight=dp(54);stateListAnimator=null
            background=StateListDrawable().apply{addState(intArrayOf(android.R.attr.state_focused),shape(Color.rgb(232,240,218),Color.rgb(215,140,33),3));addState(intArrayOf(android.R.attr.state_pressed),shape(Color.rgb(223,234,209)));addState(intArrayOf(),shape(Color.WHITE))}
            setOnFocusChangeListener{_,has->if(has)focused=key};setOnClickListener{allowed(action)};controls[key]=this
        }
    }
    private fun open(intent:Intent){try{startActivity(intent)}catch(_:Exception){AlertDialog.Builder(this).setTitle("请在系统设置中查看").setMessage("这台电视没有提供此快捷入口。请在系统的应用管理中查看权限、后台运行或自启动设置。").setPositiveButton("知道了",null).show()}}
    private fun render(){
        controls.clear()
        val viewers=FamilyStore.viewing(Prefs.tv(this)).map{FamilyStore.child(Prefs.tv(this),it).getString("name")}.joinToString("、")
        val root=NativeUI.column(this,24).apply{setBackgroundColor(Color.rgb(242,244,234))}
        val header=LinearLayout(this).apply{orientation=LinearLayout.HORIZONTAL;gravity=Gravity.CENTER_VERTICAL}
        val heading=NativeUI.column(this,0);heading.addView(text("成长冒险岛  /  家庭管理",14));heading.addView(text("家长中心",28).apply{typeface=Typeface.DEFAULT_BOLD})
        header.addView(heading,LinearLayout.LayoutParams(0,-2,1f));root.addView(header)
        guardOverview = text("", 17).apply {
            background = shape(Color.rgb(226,235,213))
            setPadding(dp(16),dp(9),dp(16),dp(9))
        }
        root.addView(guardOverview)
        root.addView(text("当前观看：$viewers  ·  学习规则和账号可用手机管理",15),LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=dp(12)})
        val body=LinearLayout(this).apply{orientation=LinearLayout.HORIZONTAL};val left=NativeUI.column(this,0)
        fun row(first:Button,second:Button){val line=LinearLayout(this).apply{orientation=LinearLayout.HORIZONTAL};line.addView(first,LinearLayout.LayoutParams(0,dp(102),1f).apply{marginEnd=dp(12)});line.addView(second,LinearLayout.LayoutParams(0,dp(102),1f));left.addView(line,LinearLayout.LayoutParams(-1,-2).apply{bottomMargin=dp(12)})}
        row(button("phone","手机管理","孩子、规则、题库和奖励"){showPhone()},button("viewers","本次观看","$viewers · 共${FamilyStore.viewing(Prefs.tv(this)).size}位孩子"){showViewers(FamilyStore.snapshot(this))})
        row(button("guard","开启守护"){toggleGuard(Prefs.app(this).getBoolean(Prefs.P_ENABLED,false) && GateService.running)},button("device","设备检查","倒计时显示、后台与开机恢复"){showDevice()})
        val summary=NativeUI.column(this,14).apply{background=shape(Color.rgb(232,238,220))};summary.addView(text("日常设置，用手机更方便",17).apply{typeface=Typeface.DEFAULT_BOLD});summary.addView(text("查看学习计划、调整观看节奏、管理不同年龄的孩子，也能处理奖励兑换。",15));left.addView(summary)
        body.addView(left,LinearLayout.LayoutParams(0,-2,1.7f).apply{marginEnd=dp(18)})
        val right=NativeUI.column(this,14).apply{background=shape(Color.WHITE);gravity=Gravity.CENTER_HORIZONTAL};right.addView(text("扫码进入家长端",20).apply{typeface=Typeface.DEFAULT_BOLD})
        addQr(right,146);right.addView(text("用自己的家长账号和密码登录",14));right.addView(text(DeviceHealth.origin(this)+"/parent.html",13).apply{gravity=Gravity.CENTER;setTextIsSelectable(false)});body.addView(right,LinearLayout.LayoutParams(0,-2,1f));root.addView(body)
        val footer=LinearLayout(this).apply{orientation=LinearLayout.HORIZONTAL}
        listOf(button("login","课程平台登录"){LearningVideoActivity.login(this)},button("account","我的管理密码"){ParentDialogs.show(this,true){render()}},button("exit","完成并退出"){finish()}).forEachIndexed{i,b->b.textSize=16f;footer.addView(b,LinearLayout.LayoutParams(0,dp(52),1f).apply{if(i>0)marginStart=dp(12)})};root.addView(footer,LinearLayout.LayoutParams(-1,-2).apply{topMargin=dp(14)})
        root.addView(text("${ParentGuard.nativeAccountName()} · ${if(ParentGuard.nativeOwner())"主管理员" else "共同家长"}    |    ${Build.MANUFACTURER} ${Build.MODEL} · 版本 ${BuildConfig.VERSION_NAME}",12))
        setContentView(ScrollView(this).apply{isFillViewport=true;isFocusable=false;descendantFocusability=android.view.ViewGroup.FOCUS_AFTER_DESCENDANTS;addView(root)})
        fun wire(key:String,left:String,right:String,up:String,down:String){controls[key]?.apply{nextFocusLeftId=controls.getValue(left).id;nextFocusRightId=controls.getValue(right).id;nextFocusUpId=controls.getValue(up).id;nextFocusDownId=controls.getValue(down).id}}
        wire("phone","viewers","viewers","login","guard");wire("viewers","phone","phone","exit","device");wire("guard","device","device","phone","login");wire("device","guard","guard","viewers","exit")
        wire("login","exit","account","guard","phone");wire("account","login","exit","guard","phone");wire("exit","account","login","device","viewers")
        refreshGuardOverview()
        (controls[focused]?:controls["phone"])?.requestFocus()
    }

    private fun refreshGuardOverview() {
        val state = ParentSettings.guardStatus(this)
        val enabled = state.getBoolean("enabled")
        val running = state.getBoolean("running")
        if (!enabled || running) guardStartingUntil = 0L
        val starting = android.os.SystemClock.uptimeMillis() < guardStartingUntil
        val seconds = (state.getInt("intervalMinutes") * 60 + state.getInt("bonusSeconds") - state.getInt("accumulatedSec")).coerceAtLeast(0)
        val remaining = String.format(java.util.Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60)
        val summary = when {
            starting -> "正在启动守护"
            !enabled -> "守护已暂停"
            !running -> "守护暂未启动，可选择重新启动"
            state.optString("phase") in setOf("answering", "learning") -> "守护已开启 · 有学习任务待完成"
            else -> "守护已开启 · 剩余 $remaining · 仅在守护时段累计观看时间"
        }
        val display = if (state.getBoolean("countdownOverlayAllowed")) summary else "$summary\n看片倒计时需要在「设备检查」开启悬浮窗权限。"
        if (guardOverview.text.toString() != display) guardOverview.text = display
        controls["guard"]?.apply {
            isEnabled = !starting
            val title = when {
                starting -> "正在启动"
                enabled && running -> "暂停守护"
                enabled -> "重新启动守护"
                else -> "开启守护"
            }
            if (text.toString() != title) text = title
        }
    }
    private fun addQr(root:LinearLayout,size:Int){val origin=DeviceHealth.origin(this);if(origin.contains("127.0.0.1")){root.addView(text("请先连接家庭网络",17));return};val uri=origin+"/parent.html";val matrix=QRCodeWriter().encode(uri,BarcodeFormat.QR_CODE,384,384);val pixels=IntArray(384*384){i->if(matrix[i%384,i/384])Color.BLACK else Color.WHITE};val bitmap=Bitmap.createBitmap(pixels,384,384,Bitmap.Config.RGB_565);root.addView(ImageView(this).apply{setImageBitmap(bitmap);contentDescription="家长端登录二维码"},LinearLayout.LayoutParams(dp(size),dp(size)).apply{gravity=Gravity.CENTER_HORIZONTAL;topMargin=dp(8);bottomMargin=dp(8)})}
    private fun showPhone(){val content=NativeUI.column(this,18);content.addView(text("手机和电视连接同一网络，扫码后输入家长管理密码。收藏链接，下次可以直接打开。",17));addQr(content,200);content.addView(text(DeviceHealth.origin(this)+"/parent.html",15));AlertDialog.Builder(this).setTitle("手机管理").setView(content).setPositiveButton("完成",null).show()}
    private fun showViewers(family:JSONObject){
        val children=family.getJSONArray("children");val options=(0 until children.length()).map{children.getJSONObject(it)}.filter{!it.optBoolean("archived")&&it.optBoolean("enabled",true)}
        val viewing=FamilyStore.viewing(Prefs.tv(this));val selected=BooleanArray(options.size){options[it].getString("id") in viewing}
        val dialog=AlertDialog.Builder(this).setTitle("本次谁在看电视").setMultiChoiceItems(options.map{it.getString("name")+" · "+it.getInt("grade")+"年级"}.toTypedArray(),selected){_,which,checked->selected[which]=checked}.setNegativeButton("取消",null).setPositiveButton("保存观看组合",null).create()
        dialog.setOnShowListener{dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener{allowed{try{FamilyStore.update(this,JSONObject().put("action","viewing").put("expectedRevision",family.getInt("revision")).put("childIds",JSONArray(options.filterIndexed{i,_->selected[i]}.map{it.getString("id")})),ParentGuard.nativeOwner());FamilyStore.audit(this,JSONObject().put("name",ParentGuard.nativeAccountName()),"电视调整本次观看","");dialog.dismiss();render()}catch(e:Exception){android.widget.Toast.makeText(this,e.message,android.widget.Toast.LENGTH_LONG).show()}}}};dialog.show()
    }
    private fun toggleGuard(enabled: Boolean) {
        AlertDialog.Builder(this).setTitle(if (enabled) "暂停守护？" else "开启守护？")
            .setMessage(if (enabled) "暂停期间保留学习进度，停止观看计时。" else "离开设置后，电视按已保存的守护时段计时。")
            .setNegativeButton("取消", null)
            .setPositiveButton("确认") { _, _ -> allowed {
                Prefs.app(this).edit().putBoolean(Prefs.P_ENABLED, !enabled).apply()
                if (enabled) {
                    stopService(Intent(this, GateService::class.java))
                } else {
                    guardStartingUntil = android.os.SystemClock.uptimeMillis() + 5000L
                    NativeUI.startGate(this)
                }
                refreshGuardOverview()
            } }.show()
    }
    private fun showDevice(){
        val root=NativeUI.column(this,18);val health=DeviceHealth.snapshot(this);val owner=ParentGuard.nativeOwner();val policy=BoxBackground.snapshot(this);val power=getSystemService(POWER_SERVICE)as PowerManager
        fun item(title:String,state:String,action:(()->Unit)?=null){root.addView(text("$title  ·  $state",17));if(owner&&action!=null)root.addView(button("device-"+title,"去设置$title"){action()}.apply{textSize=15f},LinearLayout.LayoutParams(-1,dp(48)).apply{bottomMargin=dp(8)})}
        val countdownAllowed = WatchStatus.canShow(this)
        item("悬浮窗权限",if(countdownAllowed)"可显示看片倒计时" else "看片倒计时需要允许显示在其他应用上层",if(!countdownAllowed){{open(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:$packageName")))}}else null)
        val notifications=Build.VERSION.SDK_INT<33||checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED
        item("守护通知",if(notifications)"可用" else "未允许",if(!notifications){{requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS),51)}}else null)
        item("后台运行",if(policy.optBoolean("backgroundAllowed")||power.isIgnoringBatteryOptimizations(packageName))"系统已允许" else "请核对电视系统",if(!policy.optBoolean("backgroundAllowed")&&!power.isIgnoringBatteryOptimizations(packageName)){{open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:$packageName")))}}else null)
        item("开机恢复辅助",if(WatchAccessibilityService.running)"已开启" else "未开启（可选）",if(!WatchAccessibilityService.running){{WatchAccessibilityService.openSettings(this)}}else null)
        val bootResult = Prefs.app(this).getString(Prefs.P_BOOT_RESULT, "").orEmpty()
        if (bootResult.isNotBlank()) item("上次开机恢复", bootResult)
        item("课程与题目组件",if(health.optBoolean("webViewAvailable"))"可用" else "需要更新系统组件")
        root.addView(text("系统授权返回后会重新检查；首次安装到新电视，请实测到时出题和重启恢复。",14))
        if(owner)root.addView(button("maintenance","高级维护工具"){startActivity(Intent(this,MaintenanceActivity::class.java))}.apply{textSize=15f})
        AlertDialog.Builder(this).setTitle("设备检查").setView(ScrollView(this).apply{addView(root)}).setPositiveButton("完成",null).show()
    }
}
