package com.kids.quizgate

import android.view.WindowManager
import org.junit.Assert.assertEquals
import org.junit.Test

class WatchStatusPolicyTest {
    @Test
    fun `answering hides countdown`() {
        assertEquals("answering", WatchStatus.hiddenReasonFor(answering = true, screenOn = true))
    }

    @Test
    fun `screen off hides countdown`() {
        assertEquals("screen_off", WatchStatus.hiddenReasonFor(answering = false, screenOn = false))
    }

    @Test
    fun `active screen does not pre-block countdown`() {
        assertEquals("", WatchStatus.hiddenReasonFor(answering = false, screenOn = true))
    }

    @Test
    fun `permission errors map to missing overlay permission`() {
        assertEquals("missing_overlay_permission", WatchStatus.failureReasonFor(SecurityException("denied")))
        assertEquals("missing_overlay_permission", WatchStatus.failureReasonFor(WindowManager.BadTokenException("bad token")))
    }

    @Test
    fun `other window errors map to add_view_failed`() {
        assertEquals("add_view_failed", WatchStatus.failureReasonFor(IllegalStateException("wm failed")))
    }

    @Test
    fun `gate path prioritizes fullscreen before overlay when overlay permission is missing`() {
        val order = GateService.buildGatePathOrder(
            hasOverlay = false,
            returningToActivity = false,
            preferOverlay = false,
            mode = Prefs.MODE_OVERLAY,
            last = Prefs.MODE_OVERLAY
        )
        assertEquals(listOf(Prefs.MODE_FS, Prefs.MODE_ACTIVITY, Prefs.MODE_OVERLAY), order)
    }

    @Test
    fun `gate path prioritizes overlay when overlay permission is granted`() {
        val order = GateService.buildGatePathOrder(
            hasOverlay = true,
            returningToActivity = false,
            preferOverlay = true,
            mode = Prefs.MODE_OVERLAY,
            last = Prefs.MODE_FS
        )
        assertEquals(listOf(Prefs.MODE_OVERLAY, Prefs.MODE_FS, Prefs.MODE_ACTIVITY), order)
    }
}
