package com.kids.quizgate

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Handler
import android.os.HandlerThread
import android.util.DisplayMetrics
import android.view.WindowManager
import java.io.ByteArrayOutputStream

/** 仅在系统授权的当前会话内截屏；按需取帧，避免和视频争抢内存。 */
object ScreenShot {
    @Volatile var jpeg: ByteArray? = null
        private set
    @Volatile var active = false
        private set
    @Volatile var lastError = ""
        private set
    @Volatile var frameAt = 0L
        private set
    private var projection: MediaProjection? = null
    private var reader: ImageReader? = null
    private var display: android.hardware.display.VirtualDisplay? = null
    private var thread: HandlerThread? = null
    private var bitmap: Bitmap? = null
    private var imageWidth = 0
    private var encodedFrame = 0L
    private val output = ByteArrayOutputStream()

    @Synchronized
    fun start(ctx: Context, resultCode: Int, data: Intent?) {
        stop()
        if (data == null) { lastError = "没有拿到系统截屏授权"; return }
        try {
            val manager = ctx.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val mp = manager.getMediaProjection(resultCode, data)
                ?: throw IllegalStateException("系统没有授予截屏权限")
            projection = mp
            val worker = HandlerThread("kb-screen-capture").apply { start() }
            thread = worker
            val handler = Handler(worker.looper)
            mp.registerCallback(object : MediaProjection.Callback() {
                override fun onStop() { synchronized(this@ScreenShot) { if (projection === mp) stop() } }
            }, handler)
            val metrics = DisplayMetrics()
            @Suppress("DEPRECATION")
            (ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay.getRealMetrics(metrics)
            // 720p 已足够辨认题目；不再每秒分配多张 1080p Bitmap。
            val ratio = minOf(1.0, 1280.0 / metrics.widthPixels)
            val width = (metrics.widthPixels * ratio).toInt().coerceAtLeast(1)
            val height = (metrics.heightPixels * ratio).toInt().coerceAtLeast(1)
            val r = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
            reader = r
            r.setOnImageAvailableListener({ capture(it, width) }, handler)
            display = mp.createVirtualDisplay(
                "kb-screen", width, height, metrics.densityDpi,
                android.hardware.display.DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                r.surface, null, handler
            )
            active = true
            lastError = ""
        } catch (e: Exception) {
            stop()
            lastError = e.toString()
        }
    }

    /** 采集线程保留最新位图，HTTP 客户端取图时才压缩。静止画面也能返回最新状态。 */
    @Synchronized
    fun latest(): ByteArray? {
        val bmp = bitmap ?: return null
        if (encodedFrame == frameAt) return jpeg
        val cropped = if (bmp.width == imageWidth) bmp
            else Bitmap.createBitmap(bmp, 0, 0, imageWidth, bmp.height)
        try {
            output.reset()
            cropped.compress(Bitmap.CompressFormat.JPEG, 75, output)
            jpeg = output.toByteArray()
            encodedFrame = frameAt
        } finally { if (cropped !== bmp) cropped.recycle() }
        return jpeg
    }

    @Synchronized
    private fun capture(source: ImageReader, width: Int) {
        if (reader !== source) return
        val image = try { source.acquireLatestImage() } catch (_: Exception) { null } ?: return
        try {
            if (!active) return
            val plane = image.planes[0]
            val paddedWidth = plane.rowStride / plane.pixelStride
            var reusable = bitmap
            if (reusable == null || reusable.width != paddedWidth || reusable.height != image.height) {
                reusable?.recycle()
                reusable = Bitmap.createBitmap(paddedWidth, image.height, Bitmap.Config.ARGB_8888)
                bitmap = reusable
            }
            plane.buffer.rewind()
            reusable.copyPixelsFromBuffer(plane.buffer)
            imageWidth = width
            frameAt = System.currentTimeMillis()
        } catch (e: Exception) { lastError = e.toString() }
        finally { image.close() }
    }

    @Synchronized
    fun stop() {
        active = false
        val oldProjection = projection
        projection = null
        reader?.setOnImageAvailableListener(null, null)
        display?.release()
        display = null
        reader?.close()
        reader = null
        try { oldProjection?.stop() } catch (_: Exception) { }
        thread?.quitSafely()
        thread = null
        bitmap?.recycle()
        bitmap = null
        output.reset()
        jpeg = null
        frameAt = 0
        encodedFrame = 0
    }

    fun requestPermission(ctx: Context, activity: android.app.Activity, requestCode: Int) {
        val m = ctx.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        try { activity.startActivityForResult(m.createScreenCaptureIntent(), requestCode) }
        catch (e: Exception) { lastError = e.toString() }
    }
}
