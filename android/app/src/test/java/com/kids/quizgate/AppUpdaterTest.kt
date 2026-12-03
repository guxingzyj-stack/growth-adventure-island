package com.kids.quizgate

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AppUpdaterTest {
    @Test
    fun `parseManifest detects newer release`() {
        val raw = """
            {
              "versionCode": 144,
              "versionName": "5.60.1",
              "apkUrl": "https://example.com/growth-5.60.1.apk",
              "sha256": "abc123",
              "notes": "稳定性修复"
            }
        """.trimIndent()
        val d = AppUpdater.parseManifest(raw, 143)
        assertTrue(d.ok)
        assertTrue(d.hasUpdate)
        assertEquals(144, d.versionCode)
        assertEquals("5.60.1", d.versionName)
        assertEquals("https://example.com/growth-5.60.1.apk", d.apkUrl)
    }

    @Test
    fun `parseManifest marks up to date when version is not newer`() {
        val raw = """{"versionCode":143,"versionName":"5.60.0","apkUrl":"https://example.com/app.apk"}"""
        val d = AppUpdater.parseManifest(raw, 143)
        assertTrue(d.ok)
        assertFalse(d.hasUpdate)
    }

    @Test
    fun `parseManifest rejects disabled rollout`() {
        val raw = """{"versionCode":150,"versionName":"5.61.0","apkUrl":"https://example.com/app.apk","disabled":true}"""
        val d = AppUpdater.parseManifest(raw, 143)
        assertFalse(d.ok)
        assertEquals("该版本已暂停发布", d.error)
    }

    @Test
    fun `parseManifest rejects malformed or incomplete manifest`() {
        assertFalse(AppUpdater.parseManifest("not-json", 143).ok)
        assertFalse(AppUpdater.parseManifest("""{"versionCode":150}""", 143).ok)
    }

    @Test
    fun `isApkMagic validates zip header bytes`() {
        assertTrue(AppUpdater.isApkMagic(byteArrayOf(0x50, 0x4B, 0x03, 0x04)))
        assertFalse(AppUpdater.isApkMagic(byteArrayOf(0x7B, 0x22)))
        assertFalse(AppUpdater.isApkMagic(byteArrayOf(0x50)))
    }
}
