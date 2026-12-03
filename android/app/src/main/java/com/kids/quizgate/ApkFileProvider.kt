package com.kids.quizgate

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException

/**
 * 零依赖 APK 文件共享 Provider，仅暴露唯一安全路径：
 * content://${BuildConfig.APPLICATION_ID}.updateprovider/apk/update.apk
 */
class ApkFileProvider : ContentProvider() {

    override fun onCreate(): Boolean = true

    override fun getType(uri: Uri): String? =
        if (matchesApkUri(uri)) APK_MIME else null

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?
    ): Cursor? {
        if (!matchesApkUri(uri)) return null
        val ctx = context ?: return null
        val file = apkFile(ctx)
        val cols = projection ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        val cursor = MatrixCursor(cols, 1)
        val row = cols.map { col ->
            when (col) {
                OpenableColumns.DISPLAY_NAME -> APK_FILE_NAME
                OpenableColumns.SIZE -> if (file.exists()) file.length() else 0L
                else -> null
            }
        }.toTypedArray()
        cursor.addRow(row)
        return cursor
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        if (!matchesApkUri(uri)) throw FileNotFoundException("Unsupported URI: $uri")
        if (mode != "r") throw SecurityException("Read-only provider")
        val ctx = context ?: throw FileNotFoundException("Missing context")
        val file = apkFile(ctx)
        if (!file.exists()) throw FileNotFoundException("Update APK not found")
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(
        uri: Uri,
        values: ContentValues?,
        selection: String?,
        selectionArgs: Array<out String>?
    ): Int = 0

    private fun matchesApkUri(uri: Uri): Boolean {
        val ctx = context ?: return false
        return uri.authority == authority(ctx) && uri.path == APK_URI_PATH
    }

    companion object {
        private const val APK_MIME = "application/vnd.android.package-archive"
        private const val APK_URI_PATH = "/apk/update.apk"
        private const val APK_FILE_NAME = "update.apk"

        fun authority(ctx: Context): String = "${ctx.packageName}.updateprovider"

        fun uriFor(ctx: Context): Uri = Uri.Builder()
            .scheme("content")
            .authority(authority(ctx))
            .path(APK_URI_PATH)
            .build()

        fun apkFile(ctx: Context): File = File(File(ctx.filesDir, "updates"), APK_FILE_NAME)
    }
}
