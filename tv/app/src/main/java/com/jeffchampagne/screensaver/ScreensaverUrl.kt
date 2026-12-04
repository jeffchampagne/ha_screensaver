package com.jeffchampagne.screensaver

import java.net.URI
import java.net.URISyntaxException

/**
 * Turns whatever was typed into an http(s) URL, or rejects it.
 * No host is assumed. A missing scheme becomes http, because the add-on page is served that way.
 */
object ScreensaverUrl {
    fun normalize(raw: String): String? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        val withScheme = if (trimmed.contains("://")) trimmed else "http://$trimmed"
        val uri = try {
            URI(withScheme)
        } catch (_: URISyntaxException) {
            return null
        }
        val scheme = uri.scheme?.lowercase() ?: return null
        if (scheme != "http" && scheme != "https") return null
        if (uri.host.isNullOrBlank()) return null
        if (uri.userInfo != null) return null
        return withScheme
    }
}
