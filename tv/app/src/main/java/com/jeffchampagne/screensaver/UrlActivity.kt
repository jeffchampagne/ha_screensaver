package com.jeffchampagne.screensaver

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.EditText
import android.widget.TextView

/**
 * Asks for the screensaver page address and stores it on the device.
 * This is not a second viewer. The dream loads that same page.
 */
class UrlActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_url)
        val field = findViewById<EditText>(R.id.url)
        val status = findViewById<TextView>(R.id.status)
        val save = findViewById<Button>(R.id.save)
        val systemSettings = findViewById<Button>(R.id.system_settings)

        if (savedInstanceState == null) {
            field.setText(UrlStore.get(this).orEmpty())
        }
        field.requestFocus()

        val saveUrl = {
            val normalized = ScreensaverUrl.normalize(field.text?.toString().orEmpty())
            if (normalized == null) {
                status.setText(R.string.url_invalid)
            } else {
                UrlStore.save(this, normalized)
                field.setText(normalized)
                field.setSelection(normalized.length)
                status.setText(R.string.url_saved)
            }
        }
        save.setOnClickListener { saveUrl() }
        field.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_DONE) {
                saveUrl()
                true
            } else {
                false
            }
        }
        systemSettings.setOnClickListener {
            try {
                startActivity(Intent(Settings.ACTION_DREAM_SETTINGS))
            } catch (_: ActivityNotFoundException) {
                status.setText(R.string.no_screensaver_list)
            }
        }
    }
}
