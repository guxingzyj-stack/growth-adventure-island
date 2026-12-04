package com.kids.quizgate

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import android.system.Os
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
import java.util.concurrent.atomic.AtomicBoolean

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
    @Volatile private var targetCode: Long = 0
    @Volatile private var progress: Int = 0
    @Volatile private var notes: String = ""
    @Volatile private var sha256: String = ""
    @Volatile private var message: String = ""
    private val busy = AtomicBoolean(false)
    private var readyAvailable: Boolean? = null

    internal data class ApkIdentity(val packageName: String, val code: Long, val signers: Set<String>)

    internal fun requireUpgrade(installed: ApkIdentity, next: ApkIdentity, manifestCode: Int? = null) {
        require(next.packageName == installed.packageName) { "安装包的应用与当前电视应用不同" }
        require(next.code > installed.code) { "安装包版本必须高于电视当前版本" }
        require(next.signers.isNotEmpty() && next.signers == installed.signers) { "安装包签名与当前电视应用不一致" }
        require(manifestCode == null || next.code == manifestCode.toLong()) { "安装包版本号与更新清单不一致" }
    }

    @Suppress("DEPRECATION")
    private fun PackageInfo.identity(): ApkIdentity {
        val modern = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
        val certificates = if (modern) signingInfo?.apkContentsSigners else signatures
        val code = if (modern) longVersionCode else versionCode.toLong()
        return ApkIdentity(packageName, code, certificates.orEmpty().map { it.toCharsString() }.toSet())
    }

    @Suppress("DEPRECATION")
    private fun verifyArchive(ctx: Context, file: File, manifestCode: Int? = null): PackageInfo {
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) PackageManager.GET_SIGNING_CERTIFICATES
                    else PackageManager.GET_SIGNATURES
        val pm = ctx.packageManager
        val archive = requireNotNull(pm.getPackageArchiveInfo(file.absolutePath, flags)) { "无法读取或验证 APK 安装包" }
        requireUpgrade(pm.getPackageInfo(ctx.packageName, flags).identity(), archive.identity(), manifestCode)
        return archive
    }

    // After an application update the process restarts. An equal-version archive is no longer ready.
    @Synchronized private fun hasReadyApk(ctx: Context): Boolean {
        val file = ApkFileProvider.apkFile(ctx)
        if (!file.isFile) return false
        return readyAvailable ?: runCatching { verifyArchive(ctx, file) }.isSuccess.also { readyAvailable = it }
    }

    fun status(ctx: Context): JSONObject {
        val canInstall = PermissionNavigator.canInstallPackages(ctx)
        return JSONObject()
            .put("ok", true)
            .put("state", state)
            .put("busy", busy.get())
            .put("currentVersion", BuildConfig.VERSION_NAME)
            .put("currentCode", BuildConfig.VERSION_CODE)
            .put("targetVersion", targetVersion)
            .put("targetCode", targetCode)
            .put("progress", progress)
            .put("notes", notes)
            .put("sha256", sha256)
            .put("canInstall", canInstall)
            .put("hasReadyApk", hasReadyApk(ctx))
            .put("savedUrl", Prefs.app(ctx).getString(PREF_SAVED_URL, "") ?: "")
            .put("message", message)
    }

    fun checkAndDownload(ctx: Context, rawUrl: String, autoInstall: Boolean = true): JSONObject {
        val url = rawUrl.trim()
        if (!url.startsWith("http://", ignoreCase = true) && !url.startsWith("https://", ignoreCase = true)) {
            return JSONObject().put("ok", false).put("error", "更新地址必须以 http:// 或 https:// 开头")
        }
        if (!busy.compareAndSet(false, true)) {
            return status(ctx).put("ok", false).put("error", "正在下载或准备更新，请稍候")
        }
        val app = ctx.applicationContext
        Prefs.app(app).edit().putString(PREF_SAVED_URL, url).apply()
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
                busy.set(false)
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
            targetCode = decision.versionCode.toLong()
            notes = decision.notes
            if (!decision.hasUpdate) {
                state = "idle"
                progress = 100
                message = "当前已是最新版本（${BuildConfig.VERSION_NAME}）"
                return
            }
            downloadApk(ctx, decision.apkUrl, decision.sha256, autoInstall, decision.versionCode)
        }
    }

    private fun downloadApk(ctx: Context, apkUrl: String, expectedSha: String, autoInstall: Boolean, manifestCode: Int? = null) {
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
            saveStreamAsApk(ctx, body.byteStream(), body.contentLength(), expectedSha, autoInstall, manifestCode)
        }
    }

    fun receiveUpload(
        ctx: Context,
        input: InputStream,
        contentLength: Long,
        expectedSha256: String = ""
    ): JSONObject {
        if (contentLength <= 0L || contentLength > MAX_APK_BYTES) {
            return JSONObject().put("ok", false).put("error", "安装包大小无效或超过 64 MB")
        }
        if (!busy.compareAndSet(false, true)) {
            return JSONObject().put("ok", false).put("error", "电视正在处理上一个更新包，请稍候")
        }
        state = "downloading"
        progress = 0
        targetVersion = ""
        targetCode = 0
        notes = "手机本地上传"
        message = "正在接收手机上传的安装包..."
        return try {
            saveStreamAsApk(ctx.applicationContext, input, contentLength, expectedSha256, autoInstall = true).put("busy", false)
        } catch (e: Exception) {
            Log.w(TAG, "接收上传失败", e)
            state = "error"
            message = "接收安装包失败：${e.message ?: e.javaClass.simpleName}"
            status(ctx).put("ok", false).put("error", message).put("busy", false)
        } finally {
            busy.set(false)
        }
    }

    private fun saveStreamAsApk(
        ctx: Context,
        input: InputStream,
        totalBytes: Long,
        expectedSha256: String,
        autoInstall: Boolean,
        manifestCode: Int? = null
    ): JSONObject {
        val target = ApkFileProvider.apkFile(ctx)
        target.parentFile?.mkdirs()
        // The platform archive parser on older TVs expects the .apk suffix.
        val part = File.createTempFile("incoming-", ".apk", target.parentFile)
        try {
            val digest = MessageDigest.getInstance("SHA-256")
            FileOutputStream(part).use { out ->
                copyExact(input, out, totalBytes, MAX_APK_BYTES) { chunk, read, written ->
                    digest.update(chunk, 0, read)
                    if (totalBytes > 0L) progress = ((written * 100L) / totalBytes).toInt().coerceIn(0, 99)
                }
            }
            val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
            val expected = expectedSha256.trim().lowercase(Locale.ROOT)
            require(expected.isEmpty() || actualSha == expected) { "安装包校验和不一致，已丢弃" }
            val archive = verifyArchive(ctx, part, manifestCode)
            synchronized(this) {
                // Same-directory rename atomically replaces the previous verified package.
                Os.rename(part.absolutePath, target.absolutePath)
                readyAvailable = true
            }
            sha256 = actualSha
            targetVersion = archive.versionName.orEmpty()
            targetCode = archive.identity().code
            progress = 100
            state = "ready"
            message = "安装包已校验，可以在电视上确认安装"
            return if (autoInstall) openInstaller(ctx) else status(ctx)
        } finally {
            part.delete()
        }
    }

    fun installReadyApk(ctx: Context): JSONObject {
        if (!busy.compareAndSet(false, true)) return status(ctx).put("ok", false).put("error", "请等更新包处理完成后再安装")
        return try {
            val file = ApkFileProvider.apkFile(ctx)
            require(file.isFile) { "没有找到待安装的新版本安装包" }
            verifyArchive(ctx, file)
            openInstaller(ctx).put("busy", false)
        } catch (e: Exception) {
            synchronized(this) { readyAvailable = false }
            state = "error"
            message = e.message ?: "无法验证待安装的更新包"
            status(ctx).put("ok", false).put("error", message).put("busy", false)
        } finally {
            busy.set(false)
        }
    }

    private fun openInstaller(ctx: Context): JSONObject {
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
