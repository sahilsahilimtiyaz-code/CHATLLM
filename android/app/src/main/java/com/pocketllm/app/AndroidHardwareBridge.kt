package com.pocketllm.app

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.os.StatFs
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.webkit.JavascriptInterface
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale

class AndroidHardwareBridge(
    private val context: Context,
    private val onRequestSafPicker: () -> Unit,
    private var gpuRendererCache: String = "Adreno / Mali Vulkan"
) : TextToSpeech.OnInitListener {

    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var wakeLock: PowerManager.WakeLock? = null

    init {
        tts = TextToSpeech(context, this)
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            tts?.language = Locale.getDefault()
            ttsReady = true
        }
    }

    fun updateGpuRenderer(renderer: String) {
        if (renderer.isNotBlank()) {
            gpuRendererCache = renderer
        }
    }

    @JavascriptInterface
    fun getDeviceTelemetryJson(): String {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val memInfo = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        val totalRamMb = memInfo.totalMem / (1024L * 1024L)
        val freeRamMb = memInfo.availMem / (1024L * 1024L)
        val usedRamMb = (totalRamMb - freeRamMb).coerceAtLeast(0L)

        val statFs = StatFs(Environment.getDataDirectory().path)
        val storageFreeGb = statFs.availableBytes.toDouble() / (1024.0 * 1024.0 * 1024.0)

        val batteryIntent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val tempTenths = batteryIntent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 340) ?: 340
        val batteryTempC = tempTenths / 10.0

        val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        val thermalStatus = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            when (pm.currentThermalStatus) {
                PowerManager.THERMAL_STATUS_NONE,
                PowerManager.THERMAL_STATUS_LIGHT -> if (batteryTempC >= 39.0) "light" else "nominal"
                PowerManager.THERMAL_STATUS_MODERATE -> "moderate"
                else -> "severe"
            }
        } else {
            when {
                batteryTempC >= 45.0 -> "severe"
                batteryTempC >= 42.5 -> "moderate"
                batteryTempC >= 39.0 -> "light"
                else -> "nominal"
            }
        }

        val hasVulkan = context.packageManager.hasSystemFeature(PackageManager.FEATURE_VULKAN_HARDWARE_VERSION)
        val backends = JSONArray().apply {
            if (hasVulkan) put("vulkan")
            put("opencl")
            put("cpu")
        }

        val cpuCores = Runtime.getRuntime().availableProcessors().coerceAtLeast(4)
        val socName = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            "${Build.SOC_MANUFACTURER} ${Build.SOC_MODEL}".trim()
        } else {
            Build.HARDWARE
        }

        val gpuVendor = when {
            gpuRendererCache.contains("Adreno", ignoreCase = true) -> "Qualcomm"
            gpuRendererCache.contains("Mali", ignoreCase = true) -> "ARM"
            gpuRendererCache.contains("Xclipse", ignoreCase = true) -> "Samsung"
            else -> Build.MANUFACTURER
        }

        return JSONObject().apply {
            put("platform", "android")
            put("deviceModel", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
            put("socName", socName)
            put("cpuArch", Build.SUPPORTED_ABIS.firstOrNull() ?: "arm64-v8a")
            put("cpuCores", cpuCores)
            put("primeCores", (cpuCores / 2).coerceIn(2, 6))
            put("gpuVendor", gpuVendor)
            put("gpuRenderer", gpuRendererCache)
            put("supportedBackends", backends)
            put("totalRamMb", totalRamMb)
            put("freeRamMb", freeRamMb)
            put("usedRamMb", usedRamMb)
            put("storageFreeGb", String.format(Locale.US, "%.1f", storageFreeGb).toDouble())
            put("batteryTempC", batteryTempC)
            put("thermalStatus", thermalStatus)
            put("isAndroidBridge", true)
        }.toString()
    }

    @JavascriptInterface
    fun openGgufFilePicker() {
        onRequestSafPicker()
    }

    @JavascriptInterface
    fun triggerHaptic(strength: String) {
        val durationMs = when (strength) {
            "heavy" -> 32L
            "medium" -> 18L
            else -> 10L
        }
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createOneShot(durationMs, VibrationEffect.DEFAULT_AMPLITUDE))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(durationMs)
        }
    }

    @JavascriptInterface
    fun speakText(text: String) {
        if (ttsReady && text.isNotBlank()) {
            tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "pocketllm-tts")
        }
    }

    @JavascriptInterface
    fun stopSpeaking() {
        tts?.stop()
    }

    @JavascriptInterface
    fun startDownloadForegroundService(modelName: String, progressPct: Int) {
        val intent = Intent(context, DownloadForegroundService::class.java).apply {
            action = DownloadForegroundService.ACTION_START_OR_UPDATE
            putExtra(DownloadForegroundService.EXTRA_MODEL_NAME, modelName)
            putExtra(DownloadForegroundService.EXTRA_PROGRESS, progressPct)
        }
        ContextCompat.startForegroundService(context, intent)
    }

    @JavascriptInterface
    fun stopDownloadForegroundService() {
        try {
            context.stopService(Intent(context, DownloadForegroundService::class.java))
        } catch (_: Exception) {
            // Service may already be stopped or never started
        }
    }

    @Synchronized
    @JavascriptInterface
    fun requestWakeLock(acquire: Boolean) {
        try {
            if (acquire) {
                if (wakeLock == null) {
                    val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PocketLLM::InferenceWakeLock").apply {
                        setReferenceCounted(false)
                    }
                }
                if (wakeLock?.isHeld == false) {
                    wakeLock?.acquire(15 * 60 * 1000L)
                }
            } else if (wakeLock?.isHeld == true) {
                wakeLock?.release()
            }
        } catch (_: Exception) {
            // Ignore spurious wakelock state errors
        }
    }

    @JavascriptInterface
    fun getInternalModelsDir(): String {
        val dir = File(context.filesDir, "models")
        if (!dir.exists()) dir.mkdirs()
        return dir.absolutePath
    }

    fun release() {
        if (wakeLock?.isHeld == true) {
            wakeLock?.release()
        }
        tts?.shutdown()
    }
}
