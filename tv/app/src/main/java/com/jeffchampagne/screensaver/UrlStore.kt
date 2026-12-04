package com.jeffchampagne.screensaver

import android.content.Context

object UrlStore {
    private const val PREFS = "screensaver"
    private const val KEY = "url"

    fun get(context: Context): String? {
        val value = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY, null)
            ?.trim()
        return value?.takeIf { it.isNotEmpty() }
    }

    fun save(context: Context, url: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY, url)
            .apply()
    }
}
