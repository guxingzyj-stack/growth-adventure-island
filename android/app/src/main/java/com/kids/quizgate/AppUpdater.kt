package com.kids.quizgate

import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * 电视端在线更新：支持手机直传 APK 或从 HTTPS/HTTP 更新地址下载清单与安装包。
 */
object AppUpdater {
    private const val TAG = "KBUpdater"
    private const val PREF_SAVED_URL = "update_saved_url"
    private const val MAX_APK_BYTES = 64L * 1024 * 1024

    data class ManifestDecision(
        val ok: Boolean,
        val hasUpdate: Boolean,
        val versionCode: Int,
        val versionName: String,
        val apkUrl: String,
        val sha256: String,
        val notes: String,
        val error: String = ""
    )

    private val client = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    private val worker = Executors.newSingleThreadExecutor()

    @Volatile private var state: String = "idle"
    @Volatile private var targetVersion: String = ""
    @Volatile private var targetCode: Int = 0
    @Volatile private var progress: Int = 0
    @Volatile private var notes: String = ""
    @Volatile private var sha256: String = ""
    @Volatile private var message: String = ""
    @Volatile private var busy: Boolean = false

    fun status(ctx: Context): JSONObject {
        val readyFile = ApkFileProvider.apkFile(ctx)
        val canInstall = PermissionNavigator.canInstallPackages(ctx)
        return JSONObject()
            .put("ok", true)
            .put("state", state)
            .put("busy", busy)
            .put("currentVersion", BuildConfig.VERSION_NAME)
            .put("currentCode", BuildConfig.VERSION_CODE)
            .put("targetVersion", targetVersion)
            .put("targetCode", targetCode)
            .put("progress", progress)
            .put("notes", notes)
            .put("sha256", sha256)
            .put("canInstall", canInstall)
            .put("hasReadyApk", readyFile.exists() && readyFile.length() > 0L)
            .put("savedUrl", Prefs.app(ctx).getString(PREF_SAVED_URL, "") ?: "")
            .put("message", message)
    }

    fun checkAndDownload(ctx: Context, rawUrl: String, autoInstall: Boolean = true): JSONObject {
        val url = rawUrl.trim()
        if (!url.startsWith("http://", ignoreCase = true) && !url.startsWith("https://", ignoreCase = true)) {
            return JSONObject().put("ok", false).put("error", "更新地址必须以 http:// 或 https:// 开头")
        }
        if (busy) {
            return status(ctx).put("ok", false).put("error", "正在下载或准备更新，请稍候")
        }
        val app = ctx.applicationContext
        Prefs.app(app).edit().putString(PREF_SAVED_URL, url).apply()
        busy = true
        state = "checking"
        progress = 0
        message = "正在检查更新..."
        worker.submit {
            try {
                runCheckAndDownload(app, url, autoInstall)
            } catch (e: Exception) {
                Log.w(TAG, "在线更新失败", e)
                state = "error"
                message = "更新失败：${e.message ?: e.javaClass.simpleName}"
            } finally {
                busy = false
            }
        }
        return status(app)
    }

    private fun runCheckAndDownload(ctx: Context, url: String, autoInstall: Boolean) {
        if (url.substringBefore('?').lowercase(Locale.ROOT).endsWith(".apk")) {
            targetVersion = ""
            targetCode = 0
            notes = ""
            downloadApk(ctx, url, "", autoInstall)
            return
        }
        val req = Request.Builder().url(url).get().build()
        client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) {
                state = "error"
                message = "检查更新失败（HTTP ${resp.code}）"
                return
            }
            val ct = (resp.header("Content-Type") ?: "").lowercase(Locale.ROOT)
            if (ct.contains("android.package-archive") || ct.contains("octet-stream")) {
                val body = resp.body ?: throw IllegalStateException("空响应")
                saveStreamAsApk(ctx, body.byteStream(), body.contentLength(), "", autoInstall)
                return
            }
            val raw = resp.body?.string() ?: ""
            val decision = parseManifest(raw, BuildConfig.VERSION_CODE)
            if (!decision.ok) {
                state = "error"
                message = decision.error
                return
            }
            targetVersion = decision.versionName
            targetCode = decision.versionCode
            notes = decision.notes
            if (!decision.hasUpdate) {
                state = "idle"
                progress = 100
                message = "当前已是最新版本（${BuildConfig.VERSION_NAME}）"
                return
            }
            downloadApk(ctx, decision.apkUrl, decision.sha256, autoInstall)
        }
    }

    private fun downloadApk(ctx: Context, apkUrl: String, expectedSha: String, autoInstall: Boolean) {
        if (!apkUrl.startsWith("http://", ignoreCase = true) && !apkUrl.startsWith("https://", ignoreCase = true)) {
            state = "error"
            message = "安装包地址无效"
            return
        }
        state = "downloading"
        progress = 0
        message = "正在下载安装包..."
        val req = Request.Builder().url(apkUrl).get().build()
        client.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) {
                state = "error"
                message = "下载安装包失败（HTTP ${resp.code}）"
                return
            }
            val body = resp.body ?: throw IllegalStateException("安装包内容为空")
            saveStreamAsApk(ctx, body.byteStream(), body.contentLength(), expectedSha, autoInstall)
        }
    }

    fun receiveUpload(
        ctx: Context,
        input: InputStream,
        contentLength: Long,
        expectedSha256: String = ""
    ): JSONObject {
        if (busy) {
            return JSONObject().put("ok", false).put("error", "电视正在处理上一个更新包，请稍候")
        }
        if (contentLength <= 0L || contentLength > MAX_APK_BYTES) {
            return JSONObject().put("ok", false).put("error", "安装包大小无效或超过 64 MB")
        }
        busy = true
        state = "downloading"
        progress = 0
        targetVersion = ""
        targetCode = 0
        notes = "手机本地上传"
        message = "正在接收手机上传的安装包..."
        return try {
            saveStreamAsApk(ctx.applicationContext, input, contentLength, expectedSha256, autoInstall = true)
            status(ctx)
        } catch (e: Exception) {
            Log.w(TAG, "接收上传失败", e)
            state = "error"
            message = "接收安装包失败：${e.message ?: e.javaClass.simpleName}"
            status(ctx).put("ok", false).put("error", message)
        } finally {
            busy = false
        }
    }

    private fun saveStreamAsApk(
        ctx: Context,
        input: InputStream,
        totalBytes: Long,
        expectedSha256: String,
        autoInstall: Boolean
    ) {
        val target = ApkFileProvider.apkFile(ctx)
        target.parentFile?.mkdirs()
        val part = File(target.parentFile, "update.apk.part")
        if (part.exists()) part.delete()

        val digest = MessageDigest.getInstance("SHA-256")
        val header = ByteArray(4)
        var headerLen = 0

        FileOutputStream(part).use { out ->
            copyExact(input, out, totalBytes, MAX_APK_BYTES) { chunk, read, written ->
                if (headerLen < header.size) {
                    val copy = minOf(read, header.size - headerLen)
                    System.arraycopy(chunk, 0, header, headerLen, copy)
                    headerLen += copy
                }
                digest.update(chunk, 0, read)
                if (totalBytes > 0L) {
                    progress = ((written * 100L) / totalBytes).toInt().coerceIn(0, 99)
                }
            }
        }

        if (headerLen < 2 || !isApkMagic(header)) {
            part.delete()
            throw IllegalStateException("上传或下载的文件不是有效的 APK 安装包")
        }

        val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
        val expected = expectedSha256.trim().lowercase(Locale.ROOT)
        if (expected.isNotEmpty() && actualSha != expected) {
            part.delete()
            throw IllegalStateException("安装包校验和不一致，已丢弃")
        }

        if (target.exists()) target.delete()
        if (!part.renameTo(target)) {
            part.copyTo(target, overwrite = true)
            part.delete()
        }
        sha256 = actualSha
        progress = 100
        state = "ready"
        message = "安装包已就绪，准备在电视弹出安装确认"
        if (autoInstall) {
            installReadyApk(ctx)
        }
    }

    fun installReadyApk(ctx: Context): JSONObject {
        val file = ApkFileProvider.apkFile(ctx)
        if (!file.exists() || file.length() <= 0L) {
            state = "error"
            message = "没有找到待安装的新版本安装包"
            return status(ctx).put("ok", false).put("error", message)
        }
        if (!PermissionNavigator.canInstallPackages(ctx)) {
            state = "need_permission"
            message = "请在电视上开启「允许安装未知应用」权限，开启后再点一次安装"
            PermissionNavigator.openInstallUnknownApps(ctx)
            return status(ctx).put("ok", false).put("needPermission", true).put("error", message)
        }
        return try {
            val uri = ApkFileProvider.uriFor(ctx)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            ctx.startActivity(intent)
            state = "installing"
            message = "已在电视弹出安装界面，请用遥控器点「安装 / 更新」"
            status(ctx)
        } catch (e: Exception) {
            Log.w(TAG, "拉起系统安装器失败", e)
            state = "error"
            message = "无法打开系统安装界面：${e.message ?: e.javaClass.simpleName}"
            status(ctx).put("ok", false).put("error", message)
        }
    }

    internal fun isApkMagic(bytes: ByteArray): Boolean =
        bytes.size >= 2 && bytes[0] == 0x50.toByte() && bytes[1] == 0x4B.toByte()

    internal fun copyExact(
        input: InputStream,
        out: java.io.OutputStream,
        totalBytes: Long,
        maxBytes: Long,
        onChunk: (ByteArray, Int, Long) -> Unit = { _, _, _ -> }
    ): Long {
        val buf = ByteArray(32 * 1024)
        var written = 0L
        while (totalBytes <= 0L || written < totalBytes) {
            val toRead = if (totalBytes > 0L) {
                minOf(buf.size.toLong(), totalBytes - written).toInt()
            } else {
                buf.size
            }
            val read = input.read(buf, 0, toRead)
            if (read <= 0) break
            written += read
            if (written > maxBytes) {
                throw IllegalStateException("安装包超过 ${maxBytes / (1024 * 1024)} MB 上限")
            }
            out.write(buf, 0, read)
            onChunk(buf, read, written)
        }
        if (totalBytes > 0L && written < totalBytes) {
            throw IllegalStateException("安装包传输中断（仅收到 $written / $totalBytes 字节）")
        }
        return written
    }

    internal fun parseManifest(raw: String, currentCode: Int): ManifestDecision {
        val obj = try {
            JSONObject(raw)
        } catch (_: Exception) {
            return ManifestDecision(
                ok = false, hasUpdate = false, versionCode = 0, versionName = "",
                apkUrl = "", sha256 = "", notes = "", error = "更新清单格式不正确（需要 JSON）"
            )
        }
        if (obj.optBoolean("disabled", false)) {
            return ManifestDecision(
                ok = false, hasUpdate = false,
                versionCode = obj.optInt("versionCode", 0),
                versionName = obj.optString("versionName", ""),
                apkUrl = "", sha256 = "", notes = obj.optString("notes", ""),
                error = "该版本已暂停发布"
            )
        }
        val code = obj.optInt("versionCode", 0)
        val name = obj.optString("versionName", "")
        val apkUrl = obj.optString("apkUrl", "").trim()
        val sha = obj.optString("sha256", "").trim()
        val notes = obj.optString("notes", "").trim()
        if (code <= 0 || apkUrl.isEmpty()) {
            return ManifestDecision(
                ok = false, hasUpdate = false, versionCode = code, versionName = name,
                apkUrl = apkUrl, sha256 = sha, notes = notes, error = "更新清单缺少 versionCode 或 apkUrl"
            )
        }
        return ManifestDecision(
            ok = true,
            hasUpdate = code > currentCode,
            versionCode = code,
            versionName = name,
            apkUrl = apkUrl,
            sha256 = sha,
            notes = notes
        )
    }
}
