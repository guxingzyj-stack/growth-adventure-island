package com.kids.quizgate

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertThrows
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
    fun `only newer updates with matching package and full current signer set pass`() {
        val installed = AppUpdater.ApkIdentity("com.kids.quizgate", 136, setOf("signer A", "signer B"))
        val upgrade = installed.copy(code = 157, signers = setOf("signer B", "signer A"))
        AppUpdater.requireUpgrade(installed, upgrade)
        AppUpdater.requireUpgrade(installed, upgrade, manifestCode = 157)
        val invalid = listOf(upgrade.copy(packageName = "com.kids.quizgate.logintest"),
            upgrade.copy(code = 136), upgrade.copy(code = 135), upgrade.copy(signers = emptySet()),
            upgrade.copy(signers = setOf("different")), upgrade.copy(signers = setOf("signer A")))
        invalid.forEach { assertThrows(IllegalArgumentException::class.java) { AppUpdater.requireUpgrade(installed, it) } }
        assertThrows(IllegalArgumentException::class.java) { AppUpdater.requireUpgrade(installed, upgrade, manifestCode = 158) }
    }

    @Test
    fun `copyExact stops at contentLength without waiting for EOF`() {
        val payload = byteArrayOf(0x50, 0x4B, 0x03, 0x04, 0x05, 0x06)
        var pos = 0
        val keepAliveStream = object : java.io.InputStream() {
            override fun read(): Int {
                if (pos >= payload.size) throw AssertionError("Must not read past contentLength")
                return payload[pos++].toInt() and 0xFF
            }

            override fun read(b: ByteArray, off: Int, len: Int): Int {
                if (pos >= payload.size) throw AssertionError("Must not block/read past contentLength")
                val n = minOf(len, payload.size - pos)
                System.arraycopy(payload, pos, b, off, n)
                pos += n
                return n
            }
        }
        val out = java.io.ByteArrayOutputStream()
        val copied = AppUpdater.copyExact(keepAliveStream, out, payload.size.toLong(), 1024L)
        assertEquals(payload.size.toLong(), copied)
        assertEquals(payload.toList(), out.toByteArray().toList())
    }
}
