package com.jeffchampagne.screensaver

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ScreensaverUrlTest {
    @Test
    fun keepsAnHttpAddressAsTyped() {
        assertEquals(
            "http://example.test:8787/",
            ScreensaverUrl.normalize("  http://example.test:8787/  ")
        )
    }

    @Test
    fun keepsHttpsAndThePath() {
        assertEquals(
            "https://example.test/setup",
            ScreensaverUrl.normalize("https://example.test/setup")
        )
    }

    @Test
    fun addsHttpWhenTheSchemeWasLeftOff() {
        assertEquals(
            "http://example.test:8787/",
            ScreensaverUrl.normalize("example.test:8787/")
        )
    }

    @Test
    fun doesNotInventAHost() {
        assertNull(ScreensaverUrl.normalize(""))
        assertNull(ScreensaverUrl.normalize("   "))
        assertNull(ScreensaverUrl.normalize("http://"))
        assertNull(ScreensaverUrl.normalize("http:///missing-host"))
    }

    @Test
    fun rejectsOtherSchemesAndEmbeddedCredentials() {
        assertNull(ScreensaverUrl.normalize("ftp://example.test"))
        assertNull(ScreensaverUrl.normalize("javascript:alert(1)"))
        assertNull(ScreensaverUrl.normalize("file:///tmp/page.html"))
        assertNull(ScreensaverUrl.normalize("http://user:secret@example.test/"))
    }

    @Test
    fun keepsAQueryTheUserTyped() {
        assertEquals(
            "http://example.test:8787/?tablet=living-room",
            ScreensaverUrl.normalize("http://example.test:8787/?tablet=living-room")
        )
    }
}
