package com.jeffchampagne.screensaver

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.service.dreams.DreamService
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.SslErrorHandler
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import android.net.http.SslError

/**
 * System screensaver. It loads the address saved on the device, full screen, with no browser chrome.
 * The system is the only thing that starts a dream. This app does not draw its own clock or photos.
 */
class ScreensaverDream : DreamService() {
    private val handler = Handler(Looper.getMainLooper())
    private var page: WebView? = null
    private var status: TextView? = null
    private var retry: Runnable? = null

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        isFullscreen = true
        isScreenBright = true
        isInteractive = false

        val url = UrlStore.get(this)
        if (url.isNullOrBlank()) {
            setContentView(R.layout.dream_message)
            return
        }

        val web = try {
            WebView(this)
        } catch (_: Throwable) {
            setContentView(R.layout.dream_message)
            findViewById<TextView>(R.id.message).setText(R.string.webview_missing)
            return
        }
        configure(web)
        page = web

        val root = FrameLayout(this)
        root.setBackgroundColor(Color.BLACK)
        root.addView(
            web,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        val message = TextView(this).apply {
            setText(R.string.page_unavailable)
            setTextColor(Color.parseColor("#F4F1EA"))
            textSize = 24f
            gravity = Gravity.CENTER
            setPadding(dp(48), dp(48), dp(48), dp(48))
            setBackgroundColor(Color.BLACK)
            visibility = View.GONE
        }
        status = message
        root.addView(
            message,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        )
        setContentView(root)
        web.loadUrl(url)
    }

    override fun onDreamingStarted() {
        super.onDreamingStarted()
        page?.onResume()
    }

    override fun onDreamingStopped() {
        page?.onPause()
        super.onDreamingStopped()
    }

    override fun onDetachedFromWindow() {
        cancelRetry()
        status = null
        page?.let { web ->
            web.stopLoading()
            web.webChromeClient = null
            web.webViewClient = WebViewClient()
            (web.parent as? ViewGroup)?.removeView(web)
            web.destroy()
        }
        page = null
        super.onDetachedFromWindow()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configure(web: WebView) {
        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
        web.setBackgroundColor(Color.BLACK)
        web.isVerticalScrollBarEnabled = false
        web.isHorizontalScrollBarEnabled = false
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isFocusable = false
        web.isFocusableInTouchMode = false
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            useWideViewPort = true
            loadWithOverviewMode = false
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            loadsImagesAutomatically = true
            textZoom = 100
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            allowFileAccess = false
            allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
            ) {
                @Suppress("DEPRECATION")
                forceDark = WebSettings.FORCE_DARK_OFF
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                isAlgorithmicDarkeningAllowed = false
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val scheme = request.url.scheme?.lowercase()
                return scheme != "http" && scheme != "https"
            }

            override fun onPageCommitVisible(view: WebView, url: String) {
                status?.visibility = View.GONE
                cancelRetry()
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: android.webkit.WebResourceError
            ) {
                if (request.isForMainFrame) showUnavailable()
            }

            override fun onReceivedHttpError(
                view: WebView,
                request: WebResourceRequest,
                errorResponse: WebResourceResponse
            ) {
                if (request.isForMainFrame && errorResponse.statusCode >= 400) showUnavailable()
            }

            override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
                handler.cancel()
                showUnavailable()
            }
        }
    }

    private fun showUnavailable() {
        status?.visibility = View.VISIBLE
        if (retry != null) return
        val again = Runnable {
            retry = null
            page?.reload()
        }
        retry = again
        handler.postDelayed(again, RETRY_MS)
    }

    private fun cancelRetry() {
        retry?.let { handler.removeCallbacks(it) }
        retry = null
    }

    private fun dp(value: Int): Int {
        return (value * resources.displayMetrics.density).toInt()
    }

    companion object {
        private const val RETRY_MS = 15_000L
    }
}
