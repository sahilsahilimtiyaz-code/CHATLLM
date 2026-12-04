package com.pocketllm.app

import android.annotation.SuppressLint
import android.content.ComponentCallbacks2
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.GLES20
import android.os.Bundle
import android.provider.OpenableColumns
import android.util.Base64
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.URLConnection
import java.security.MessageDigest
import java.util.Locale

class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private lateinit var db: PocketSqliteHelper
    private lateinit var bridge: AndroidHardwareBridge
    private lateinit var downloadManager: GgufDownloadManager
    private lateinit var nativeBridge: AndroidNativeBridge

    private val safGgufLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri: Uri? ->
        if (uri != null) {
            handlePickedGgufUri(uri)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val obsidianBg = Color.parseColor("#07080D")
        @Suppress("DEPRECATION")
        window.statusBarColor = obsidianBg
        @Suppress("DEPRECATION")
        window.navigationBarColor = obsidianBg
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        val renderer = probeGlRenderer()
        db = PocketSqliteHelper(this)
        bridge = AndroidHardwareBridge(
            context = this,
            onRequestSafPicker = {
                runOnUiThread {
                    safGgufLauncher.launch(arrayOf("*/*"))
                }
            },
            gpuRendererCache = renderer
        )
        downloadManager = GgufDownloadManager(this, db, bridge)
        nativeBridge = AndroidNativeBridge(
            context = this,
            db = db,
            hardwareBridge = bridge,
            downloadManager = downloadManager,
            webViewProvider = { if (::webView.isInitialized) webView else null }
        )

        val wwwPathHandler = WebViewAssetLoader.PathHandler { rawPath ->
            val clean = rawPath.trimStart('/').takeIf { !it.contains("..") } ?: return@PathHandler null
            val targetPath = if (clean.isEmpty()) "www/index.html" else "www/$clean"
            try {
                val stream = assets.open(targetPath)
                WebResourceResponse(guessMimeType(targetPath), "UTF-8", stream)
            } catch (_: Exception) {
                if (!clean.contains('.')) {
                    try {
                        WebResourceResponse("text/html", "UTF-8", assets.open("www/index.html"))
                    } catch (_: Exception) {
                        null
                    }
                } else {
                    null
                }
            }
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", wwwPathHandler)
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(obsidianBg)
            overScrollMode = android.view.View.OVER_SCROLL_NEVER
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = false
            settings.allowFileAccess = false
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            addJavascriptInterface(bridge, "AndroidHardwareBridge")
            addJavascriptInterface(nativeBridge, "AndroidNativeBridge")

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val uri = request.url ?: return false
                    val host = uri.host?.lowercase(Locale.US).orEmpty()
                    val isInternal = host == "appassets.androidplatform.net" ||
                        host == "127.0.0.1" ||
                        host == "localhost"
                    if (!isInternal && (uri.scheme == "https" || uri.scheme == "http")) {
                        return try {
                            startActivity(Intent(Intent.ACTION_VIEW, uri))
                            true
                        } catch (_: Exception) {
                            false
                        }
                    }
                    return false
                }
            }
        }

        val rootContainer = FrameLayout(this).apply {
            setBackgroundColor(obsidianBg)
            addView(
                webView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            )
        }

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime()
            )
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
            WindowInsetsCompat.CONSUMED
        }

        setContentView(rootContainer)
        ViewCompat.requestApplyInsets(rootContainer)
        val hasBundledIndex = try {
            assets.open("www/index.html").close()
            true
        } catch (_: Exception) {
            false
        }

        if (hasBundledIndex) {
            webView.loadUrl("https://appassets.androidplatform.net/index.html")
        } else {
            webView.loadUrl("http://127.0.0.1:3000")
        }
    }

    private fun guessMimeType(path: String): String {
        val lower = path.lowercase(Locale.US)
        return when {
            lower.endsWith(".html") -> "text/html"
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
            lower.endsWith(".css") -> "text/css"
            lower.endsWith(".json") -> "application/json"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".woff2") -> "font/woff2"
            lower.endsWith(".woff") -> "font/woff"
            lower.endsWith(".ttf") -> "font/ttf"
            lower.endsWith(".wasm") -> "application/wasm"
            else -> URLConnection.guessContentTypeFromName(lower) ?: "application/octet-stream"
        }
    }

    private fun handlePickedGgufUri(uri: Uri) {
        try {
            contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } catch (_: SecurityException) {
            // Best-effort persistable permission
        }

        Thread {
            try {
                var displayName = "imported-model.gguf"
                var fileSize = 0L
                contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                        val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
                        if (nameIdx >= 0) displayName = cursor.getString(nameIdx) ?: displayName
                        if (sizeIdx >= 0) fileSize = cursor.getLong(sizeIdx)
                    }
                }

                val safeName = File(displayName).name
                    .replace(Regex("[^a-zA-Z0-9._-]"), "_")
                    .let { if (it.lowercase(Locale.US).endsWith(".gguf")) it else "$it.gguf" }

                val destFile = File(downloadManager.modelsDir, safeName).canonicalFile
                if (!destFile.path.startsWith(downloadManager.modelsDir.canonicalPath + File.separator)) {
                    throw SecurityException("Invalid destination filename")
                }

                val header = ByteArray(16)
                var headerRead = 0
                val digest = MessageDigest.getInstance("SHA-256")

                contentResolver.openInputStream(uri)?.use { input ->
                    val firstChunk = ByteArray(16)
                    headerRead = input.read(firstChunk)
                    if (headerRead < 8 ||
                        firstChunk[0] != 'G'.code.toByte() ||
                        firstChunk[1] != 'G'.code.toByte() ||
                        firstChunk[2] != 'U'.code.toByte() ||
                        firstChunk[3] != 'F'.code.toByte()
                    ) {
                        throw IllegalArgumentException("Selected file does not start with valid GGUF magic bytes.")
                    }
                    System.arraycopy(firstChunk, 0, header, 0, headerRead)

                    val tmpFile = File(downloadManager.modelsDir, "$safeName.import.part").canonicalFile
                    FileOutputStream(tmpFile).use { out ->
                        out.write(firstChunk, 0, headerRead)
                        digest.update(firstChunk, 0, headerRead)
                        val buf = ByteArray(262_144)
                        while (true) {
                            val n = input.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            digest.update(buf, 0, n)
                        }
                    }
                    if (!tmpFile.renameTo(destFile)) {
                        tmpFile.copyTo(destFile, overwrite = true)
                        tmpFile.delete()
                    }
                } ?: throw IllegalStateException("Unable to open selected file stream")

                val version = (header[4].toInt() and 0xFF) or
                    ((header[5].toInt() and 0xFF) shl 8) or
                    ((header[6].toInt() and 0xFF) shl 16) or
                    ((header[7].toInt() and 0xFF) shl 24)

                val sha256 = digest.digest().joinToString("") { "%02x".format(it) }
                nativeBridge.registerSafImportedGguf(
                    displayName = safeName,
                    localFile = destFile,
                    sha256 = sha256,
                    ggufVersion = version.coerceIn(1, 3)
                )

                val payload = JSONObject().apply {
                    put("name", safeName)
                    put("uri", uri.toString())
                    put("sizeBytes", destFile.length().coerceAtLeast(fileSize))
                    put("headerBase64", Base64.encodeToString(header.copyOf(headerRead), Base64.NO_WRAP))
                    put("sha256", sha256)
                    put("alreadyImported", true)
                }

                webView.post {
                    webView.evaluateJavascript(
                        "window.__onAndroidGgufPicked && window.__onAndroidGgufPicked($payload);",
                        null
                    )
                }
            } catch (e: Exception) {
                val errPayload = JSONObject().apply {
                    put("error", e.message ?: "Failed to import GGUF file")
                }
                webView.post {
                    webView.evaluateJavascript(
                        "window.__onAndroidGgufPicked && window.__onAndroidGgufPicked($errPayload);",
                        null
                    )
                }
            }
        }.start()
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        // TRIM_MEMORY_UI_HIDDEN (20) fires whenever switching apps or opening file picker;
        // only evict resident GGUF weights on genuine critical memory pressure.
        val isCriticalMemoryPressure =
            level == ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL ||
                level >= ComponentCallbacks2.TRIM_MEMORY_COMPLETE
        if (isCriticalMemoryPressure) {
            nativeBridge.handleSystemTrimUnload()
            webView.post {
                webView.evaluateJavascript(
                    "window.__onAndroidTrimMemory && window.__onAndroidTrimMemory($level);",
                    null
                )
            }
        }
    }

    private fun probeGlRenderer(): String {
        return try {
            val display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
            val version = IntArray(2)
            EGL14.eglInitialize(display, version, 0, version, 1)
            val configAttr = intArrayOf(
                EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
                EGL14.EGL_NONE
            )
            val configs = arrayOfNulls<EGLConfig>(1)
            val numConfigs = IntArray(1)
            EGL14.eglChooseConfig(display, configAttr, 0, configs, 0, 1, numConfigs, 0)
            val ctxAttr = intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE)
            val ctx = EGL14.eglCreateContext(display, configs[0], EGL14.EGL_NO_CONTEXT, ctxAttr, 0)
            val surfAttr = intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE)
            val surface = EGL14.eglCreatePbufferSurface(display, configs[0], surfAttr, 0)
            EGL14.eglMakeCurrent(display, surface, surface, ctx)
            val renderer = GLES20.glGetString(GLES20.GL_RENDERER) ?: "Android GPU"
            EGL14.eglDestroySurface(display, surface)
            EGL14.eglDestroyContext(display, ctx)
            EGL14.eglTerminate(display)
            renderer
        } catch (_: Exception) {
            "Adreno / Mali Vulkan"
        }
    }

    override fun onDestroy() {
        nativeBridge.release()
        bridge.release()
        webView.destroy()
        db.close()
        super.onDestroy()
    }
}
