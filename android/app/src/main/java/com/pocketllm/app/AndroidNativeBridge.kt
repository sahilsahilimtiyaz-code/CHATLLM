package com.pocketllm.app

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.util.Locale
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.max
import kotlin.math.roundToInt

class AndroidNativeBridge(
    private val context: Context,
    private val db: PocketSqliteHelper,
    private val hardwareBridge: AndroidHardwareBridge,
    private val downloadManager: GgufDownloadManager,
    private val webViewProvider: () -> WebView?
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val mainHandler = Handler(Looper.getMainLooper())
    private val loadedModelRef = AtomicReference<JSONObject?>(null)
    private val hfSearchCache = ConcurrentHashMap<String, JSONObject>()

    @Volatile
    private var activeLoadJob: Job? = null

    @Volatile
    private var activeChatJob: Job? = null

    private fun getHardwareJson(): JSONObject {
        val hw = JSONObject(hardwareBridge.getDeviceTelemetryJson())
        hw.put(
            "llamaBackendMode",
            if (LlamaNative.nativeIsAvailable()) "native_llama_cpp" else "local_simulator"
        )
        return hw
    }

    private fun computeAutoOptimizedGpuSettings(hw: JSONObject, totalLayers: Int = 32): JSONObject {
        val totalRamMb = hw.optLong("totalRamMb", 8192L)
        val backends = hw.optJSONArray("supportedBackends") ?: JSONArray().put("cpu")
        var hasVulkan = false
        var hasOpenCl = false
        for (i in 0 until backends.length()) {
            when (backends.optString(i)) {
                "vulkan" -> hasVulkan = true
                "opencl" -> hasOpenCl = true
            }
        }
        val backend = when {
            totalRamMb < 4500L -> "cpu"
            hasVulkan -> "vulkan"
            hasOpenCl -> "opencl"
            else -> "cpu"
        }
        val nGpuLayers = when {
            backend == "cpu" -> 0
            totalRamMb >= 12000L -> totalLayers
            totalRamMb >= 7500L -> (totalLayers * 0.78).roundToInt()
            totalRamMb >= 5500L -> (totalLayers * 0.50).roundToInt()
            else -> (totalLayers * 0.25).roundToInt()
        }
        val flashAttention = totalRamMb >= 5500L && backend != "cpu"
        val kvType = when {
            !flashAttention -> "FP16"
            totalRamMb >= 12000L -> "FP16"
            totalRamMb >= 6000L -> "Q8_0"
            else -> "Q4_0"
        }
        val nCtx = when {
            totalRamMb >= 12000L -> 8192
            else -> 4096
        }
        val nBatch = when {
            totalRamMb >= 12000L -> 1024
            totalRamMb >= 7500L -> 512
            else -> 256
        }
        val primeCores = hw.optInt("primeCores", 4).coerceIn(2, 8)
        return JSONObject().apply {
            put("autoOptimize", true)
            put("backend", backend)
            put("nGpuLayers", nGpuLayers)
            put("flashAttention", flashAttention)
            put("kvCacheType", kvType)
            put("useMmap", true)
            put("useMlock", false)
            put("nThreads", primeCores)
            put("nBatch", nBatch)
            put("nCtx", nCtx)
            put("thermalGuardEnabled", true)
            put("thermalLimitC", 43.0)
        }
    }

    private fun estimateUnifiedRamMb(
        modelSizeMb: Int,
        tier: Int,
        nCtx: Int,
        kvCacheType: String,
        flashAttention: Boolean,
        useMmap: Boolean
    ): Int {
        val mmapWeightRatio = if (useMmap) 0.78 else 1.0
        val baseWeights = (modelSizeMb * mmapWeightRatio).roundToInt()
        val kvPer1kMb = when (tier) {
            1 -> 28
            2 -> 56
            3 -> 112
            else -> 185
        }
        val kvPrecisionFactor = when (kvCacheType) {
            "FP16" -> 1.0
            "Q8_0" -> 0.55
            else -> 0.34
        }
        val flashFactor = if (flashAttention) 0.75 else 1.0
        val kvMb = ((nCtx / 1024.0) * kvPer1kMb * kvPrecisionFactor * flashFactor).roundToInt()
        val computeMb = if (tier >= 3) 260 else 150
        return baseWeights + kvMb + computeMb
    }

    private fun getMergedModels(tierFilter: Int? = null, query: String? = null): JSONArray {
        val curated = GgufCatalog.getCuratedCatalog()
        val localMap = db.getLocalModelsMap()
        val merged = mutableListOf<JSONObject>()
        val seenIds = HashSet<String>()

        for (i in 0 until curated.length()) {
            val base = JSONObject(curated.getJSONObject(i).toString())
            val id = base.getString("id")
            seenIds.add(id)
            val local = localMap[id]
            if (local != null) {
                val path = local.optString("localPath", "")
                val exists = path.isNotEmpty() && File(path).exists()
                base.put("isDownloaded", exists)
                base.put("downloadedQuant", if (exists) local.optString("quant") else JSONObject.NULL)
                base.put("localPath", if (exists) path else JSONObject.NULL)
                base.put("verifiedSha256", local.optBoolean("verifiedSha256", true))
                base.put("customImport", local.optBoolean("customImport", false))
            } else {
                base.put("isDownloaded", false)
            }
            merged.add(base)
        }

        // Append custom imported or HF-downloaded models stored in SQLite
        for ((id, local) in localMap) {
            if (seenIds.contains(id)) continue
            val path = local.optString("localPath", "")
            val exists = path.isNotEmpty() && File(path).exists()
            if (!exists) continue
            val sizeBytes = local.optLong("sizeBytes", File(path).length())
            val sizeGb = String.format(Locale.US, "%.2f", sizeBytes / (1024.0 * 1024.0 * 1024.0)).toDouble()
            val quant = local.optString("quant", "Q4_K_M")
            val filename = local.optString("filename", File(path).name)
            val obj = JSONObject().apply {
                put("id", id)
                put("name", local.getString("name"))
                put("repoId", local.getString("repoId"))
                put("author", local.getString("author"))
                put("parameters", local.getString("parameters"))
                put("tier", local.getInt("tier"))
                put("tierLabel", local.getString("tierLabel"))
                put("architecture", local.getString("architecture"))
                put("contextLength", local.getInt("contextLength"))
                put("layerCount", local.getInt("layerCount"))
                put("supportsReasoning", local.optBoolean("supportsReasoning", false))
                put("summary", local.getString("summary"))
                put("capabilities", local.getJSONArray("capabilities"))
                put("isDownloaded", true)
                put("downloadedQuant", quant)
                put("localPath", path)
                put("verifiedSha256", local.optBoolean("verifiedSha256", true))
                put("customImport", local.optBoolean("customImport", true))
                put("quants", JSONArray().apply {
                    put(JSONObject().apply {
                        put("id", "$id-$quant")
                        put("quant", quant)
                        put("filename", filename)
                        put("sizeBytes", sizeBytes)
                        put("sizeGb", sizeGb)
                        put("ramRequiredMb", (sizeBytes / (1024L * 1024L) * 1.18).roundToInt())
                        put("sha256", local.optString("sha256", "local"))
                        put("downloadUrl", "")
                        put("recommended", true)
                    })
                })
            }
            merged.add(obj)
        }

        val needle = query?.trim()?.lowercase().orEmpty()
        val out = JSONArray()
        for (item in merged) {
            if (tierFilter != null && tierFilter > 0 && item.optInt("tier") != tierFilter) continue
            if (needle.isNotEmpty()) {
                val hay = "${item.optString("name")} ${item.optString("repoId")} ${item.optString("summary")}".lowercase()
                if (!hay.contains(needle)) continue
            }
            out.put(item)
        }
        return out
    }

    private fun findModelCatalogItem(modelId: String): JSONObject? {
        val merged = getMergedModels()
        for (i in 0 until merged.length()) {
            val item = merged.getJSONObject(i)
            if (item.getString("id") == modelId) return item
        }
        return hfSearchCache[modelId]
    }

    private fun defaultInferenceParams(): JSONObject {
        return JSONObject().apply {
            put("systemPrompt", "You are PocketLLM, a concise, accurate, offline-first local AI running directly on Android.")
            put("temperature", 0.7)
            put("topP", 0.9)
            put("topK", 40)
            put("minP", 0.05)
            put("repeatPenalty", 1.1)
            put("contextLength", 8192)
            put("seed", -1)
            put("preset", "balanced")
        }
    }

    private fun emitEvent(eventName: String, payload: JSONObject) {
        val js = "window.__onAndroidNativeEvent && window.__onAndroidNativeEvent(${JSONObject.quote(eventName)}, $payload);"
        mainHandler.post {
            webViewProvider()?.evaluateJavascript(js, null)
        }
    }

    fun registerSafImportedGguf(
        displayName: String,
        localFile: File,
        sha256: String,
        ggufVersion: Int
    ): JSONObject {
        val baseName = localFile.name.replace(Regex("\\.gguf$", RegexOption.IGNORE_CASE), "")
        val quantMatch = Regex("(IQ[2-4]_[A-Z]+|Q[2-8]_[0K]_[A-Z]|Q[48]_0|F16)", RegexOption.IGNORE_CASE).find(baseName)
        val quant = quantMatch?.value?.uppercase(Locale.US) ?: "Q4_K_M"
        val sizeBytes = localFile.length()
        val sizeGb = sizeBytes.toDouble() / (1024.0 * 1024.0 * 1024.0)
        val tier = when {
            sizeGb > 6.5 -> 4
            sizeGb > 3.6 -> 3
            sizeGb > 1.4 -> 2
            else -> 1
        }
        val tierLabel = when (tier) {
            4 -> "Level 4 · Ultra Workstation"
            3 -> "Level 3 · Pro Flagship"
            2 -> "Level 2 · Balanced Daily Driver"
            else -> "Level 1 · Ultra-Light Edge"
        }
        val modelId = "custom-${baseName.lowercase(Locale.US).replace(Regex("[^a-z0-9]+"), "-")}"
        val cleanTitle = baseName.replace(Regex("-(Q\\d.*|IQ\\d.*|F16)$", RegexOption.IGNORE_CASE), "")
        val record = JSONObject().apply {
            put("modelId", modelId)
            put("name", cleanTitle.ifBlank { baseName })
            put("repoId", "local/imported-gguf")
            put("author", "Device Storage")
            put("parameters", when (tier) { 4 -> "14B"; 3 -> "7B"; 2 -> "3B"; else -> "1.5B" })
            put("tier", tier)
            put("tierLabel", tierLabel)
            put("architecture", if (baseName.lowercase(Locale.US).contains("qwen")) "qwen2" else "llama")
            put("contextLength", 8192)
            put("layerCount", when (tier) { 4 -> 48; 3 -> 32; else -> 26 })
            put("supportsReasoning", baseName.lowercase(Locale.US).let { it.contains("r1") || it.contains("think") })
            put("summary", "Imported directly from Android storage (GGUF v$ggufVersion verified).")
            put("capabilities", JSONArray().apply {
                put("Local SAF Import")
                put("GGUF v$ggufVersion")
                put("Offline Ready")
            })
            put("quant", quant)
            put("filename", localFile.name)
            put("localPath", localFile.absolutePath)
            put("sizeBytes", sizeBytes)
            put("sha256", sha256)
            put("verifiedSha256", true)
            put("customImport", true)
        }
        db.saveLocalModel(record)
        return findModelCatalogItem(modelId) ?: record
    }

    @JavascriptInterface
    fun call(method: String, payloadJson: String?): String {
        return try {
            val payload = if (payloadJson.isNullOrBlank()) JSONObject() else JSONObject(payloadJson)
            val data: Any = when (method) {
                "hardware.get" -> getHardwareJson()

                "gpu.get" -> {
                    val hw = getHardwareJson()
                    val layers = loadedModelRef.get()?.optInt("totalLayers", 32) ?: 32
                    db.getGpuSettings(computeAutoOptimizedGpuSettings(hw, layers))
                }

                "gpu.save" -> {
                    val hw = getHardwareJson()
                    val layers = loadedModelRef.get()?.optInt("totalLayers", 32) ?: 32
                    val next = if (payload.optBoolean("autoOptimize", false)) {
                        computeAutoOptimizedGpuSettings(hw, layers)
                    } else {
                        payload
                    }
                    db.saveGpuSettings(next)
                }

                "models.list" -> {
                    val tier = if (payload.has("tier") && !payload.isNull("tier")) payload.optInt("tier") else null
                    val q = if (payload.has("q") && !payload.isNull("q")) payload.optString("q") else null
                    JSONObject().apply {
                        put("models", getMergedModels(tier, q))
                        put("loadedModel", loadedModelRef.get() ?: JSONObject.NULL)
                        put("downloads", db.listDownloads())
                    }
                }

                "models.hfSearch" -> {
                    val res = GgufCatalog.searchHuggingFace(payload.optString("q", ""))
                    val items = res.optJSONArray("results") ?: JSONArray()
                    for (i in 0 until items.length()) {
                        val item = items.getJSONObject(i)
                        hfSearchCache[item.getString("id")] = item
                    }
                    res
                }

                "models.downloadStart" -> {
                    val modelId = payload.getString("modelId")
                    val quant = payload.getString("quant")
                    val overrideOom = payload.optBoolean("overrideOom", false)
                    val model = findModelCatalogItem(modelId)
                        ?: throw IllegalArgumentException("Model \"$modelId\" not found.")
                    val quants = model.getJSONArray("quants")
                    var quantObj = quants.getJSONObject(0)
                    for (i in 0 until quants.length()) {
                        val q = quants.getJSONObject(i)
                        if (q.getString("quant") == quant) {
                            quantObj = q
                            break
                        }
                    }
                    val hw = getHardwareJson()
                    val freeStorageGb = hw.optDouble("storageFreeGb", 0.0)
                    val requiredGb = quantObj.optLong("sizeBytes", 0L).toDouble() / (1024.0 * 1024.0 * 1024.0)
                    if (freeStorageGb < requiredGb + 0.4) {
                        throw IllegalStateException("Insufficient storage: needs ${String.format(Locale.US, "%.2f", requiredGb)} GB, only $freeStorageGb GB free.")
                    }
                    val freeRamMb = hw.optLong("freeRamMb", 4096L)
                    val estRamMb = quantObj.optInt("ramRequiredMb", 1024)
                    if (estRamMb > freeRamMb * 0.9 && !overrideOom) {
                        throw IllegalStateException("Memory safety guard: ${model.getString("name")} (${quantObj.getString("quant")}) risks an Android OOM crash on $freeRamMb MB free RAM.")
                    }
                    downloadManager.startDownload(model, quantObj)
                }

                "models.downloadControl" -> {
                    downloadManager.controlDownload(
                        payload.getString("downloadId"),
                        payload.getString("action"),
                        modelLookup = { id -> findModelCatalogItem(id) }
                    )
                }

                "models.deleteLocal" -> {
                    val modelId = payload.getString("modelId")
                    if (loadedModelRef.get()?.optString("modelId") == modelId) {
                        LlamaNative.nativeAbort()
                        LlamaNative.nativeUnloadModel()
                        loadedModelRef.set(null)
                    }
                    db.deleteLocalModel(modelId, downloadManager.modelsDir)
                    JSONObject().put("ok", true)
                }

                "models.unload" -> {
                    val freed = loadedModelRef.get()?.optInt("ramFootprintMb", 0) ?: 0
                    LlamaNative.nativeAbort()
                    LlamaNative.nativeUnloadModel()
                    loadedModelRef.set(null)
                    JSONObject().put("ok", true).put("freedMb", freed)
                }

                "conversations.list" -> {
                    val q = if (payload.has("q") && !payload.isNull("q")) payload.optString("q") else null
                    JSONObject().put("conversations", db.listConversations(q))
                }

                "conversations.create" -> {
                    val title = if (payload.has("title") && !payload.isNull("title")) payload.optString("title") else null
                    val personaId = if (payload.has("personaId") && !payload.isNull("personaId")) payload.optString("personaId") else null
                    val sys = if (payload.has("systemPrompt") && !payload.isNull("systemPrompt")) payload.optString("systemPrompt") else null
                    val params = if (payload.has("params") && !payload.isNull("params")) payload.getJSONObject("params") else defaultInferenceParams()
                    db.createConversation(title, personaId, sys, params, loadedModelRef.get()?.optString("modelId"))
                }

                "conversations.update" -> {
                    val id = payload.getString("id")
                    val patch = payload.getJSONObject("patch")
                    db.updateConversation(id, patch)
                        ?: throw IllegalArgumentException("Conversation not found")
                }

                "conversations.delete" -> {
                    db.deleteConversation(payload.getString("id"))
                    JSONObject().put("ok", true)
                }

                "conversations.messages" -> {
                    val convId = payload.getString("conversationId")
                    val conv = db.getConversation(convId) ?: throw IllegalArgumentException("Conversation not found")
                    val branches = if (payload.has("branchSelection") && !payload.isNull("branchSelection")) {
                        payload.getJSONObject("branchSelection")
                    } else {
                        JSONObject()
                    }
                    JSONObject().apply {
                        put("conversation", conv)
                        put("messages", db.getConversationMessages(convId, branches))
                    }
                }

                "conversations.fork" -> {
                    val convId = payload.getString("conversationId")
                    val upTo = payload.optString("upToMessageId", "")
                    db.forkConversation(convId, upTo)
                        ?: throw IllegalArgumentException("Source conversation not found")
                }

                "conversations.export" -> {
                    val convId = payload.getString("conversationId")
                    val conv = db.getConversation(convId) ?: throw IllegalArgumentException("Conversation not found")
                    val msgs = db.getConversationMessages(convId, JSONObject())
                    val format = if (payload.optString("format") == "json") "json" else "markdown"
                    val slug = conv.getString("title").lowercase(Locale.US)
                        .replace(Regex("[^a-z0-9]+"), "-")
                        .trim('-')
                        .ifEmpty { "chat" }
                    if (format == "json") {
                        JSONObject().apply {
                            put("filename", "$slug.json")
                            put("mimeType", "application/json")
                            put("content", JSONObject().apply {
                                put("conversation", conv)
                                put("messages", msgs)
                            }.toString(2))
                        }
                    } else {
                        val sb = StringBuilder()
                        sb.append("# ").append(conv.getString("title")).append("\n\n")
                        sb.append("- Exported: ").append(db.nowIso()).append("\n")
                        sb.append("- System Prompt: ").append(conv.optString("systemPrompt")).append("\n\n")
                        for (i in 0 until msgs.length()) {
                            val m = msgs.getJSONObject(i)
                            val roleLabel = if (m.getString("role") == "user") {
                                "User"
                            } else {
                                "Assistant (${m.optString("modelName", "Local GGUF")})"
                            }
                            sb.append("## ").append(roleLabel).append("\n\n")
                            val think = if (!m.isNull("thinkingContent")) m.optString("thinkingContent") else ""
                            if (think.isNotEmpty()) {
                                sb.append("<details><summary>Reasoning (${m.optInt("thinkingMs")}ms)</summary>\n\n")
                                sb.append(think).append("\n\n</details>\n\n")
                            }
                            sb.append(m.getString("content")).append("\n\n")
                        }
                        JSONObject().apply {
                            put("filename", "$slug.md")
                            put("mimeType", "text/markdown")
                            put("content", sb.toString())
                        }
                    }
                }

                "personas.list" -> JSONObject().put("personas", db.listPersonas())

                "personas.create" -> db.createPersona(payload)

                "personas.delete" -> {
                    db.deletePersona(payload.getString("id"))
                    JSONObject().put("ok", true)
                }

                "benchmarks.list" -> JSONObject().put("benchmarks", db.listBenchmarks())

                "benchmarks.run" -> runNativeBenchmark()

                else -> throw IllegalArgumentException("Unsupported native method: $method")
            }

            JSONObject().apply {
                put("ok", true)
                put("data", data)
            }.toString()
        } catch (e: Exception) {
            JSONObject().apply {
                put("ok", false)
                put("error", e.message ?: "Native bridge call failed")
            }.toString()
        }
    }

    @JavascriptInterface
    fun startLoadModel(requestId: String, modelId: String, quant: String, overrideOom: Boolean) {
        activeLoadJob?.cancel()
        activeLoadJob = scope.launch {
            try {
                if (!LlamaNative.nativeIsAvailable()) {
                    throw IllegalStateException("Native llama.cpp library (libpocketllama.so) was not compiled into this build.")
                }

                val model = findModelCatalogItem(modelId)
                    ?: throw IllegalArgumentException("Model \"$modelId\" not found.")
                val localPath = if (model.isNull("localPath")) "" else model.optString("localPath", "")
                if (!model.optBoolean("isDownloaded", false) || localPath.isEmpty()) {
                    throw IllegalStateException("Model \"${model.getString("name")}\" is not downloaded yet.")
                }

                val resolvedFile = File(localPath).canonicalFile
                val modelsRoot = downloadManager.modelsDir.canonicalPath + File.separator
                if (!resolvedFile.path.startsWith(modelsRoot) || !resolvedFile.exists()) {
                    throw IllegalStateException("GGUF file missing from internal Android storage.")
                }
                if (!downloadManager.isValidGgufHeader(resolvedFile)) {
                    throw IllegalStateException("Corrupted GGUF file: invalid magic header.")
                }

                val quants = model.getJSONArray("quants")
                var quantObj = quants.getJSONObject(0)
                for (i in 0 until quants.length()) {
                    val q = quants.getJSONObject(i)
                    if (q.getString("quant") == quant) {
                        quantObj = q
                        break
                    }
                }

                val hw = getHardwareJson()
                val layerCount = model.optInt("layerCount", 32)
                val gpu = db.getGpuSettings(computeAutoOptimizedGpuSettings(hw, layerCount))
                val sizeMb = (resolvedFile.length() / (1024L * 1024L)).toInt().coerceAtLeast(1)
                val estRamMb = estimateUnifiedRamMb(
                    modelSizeMb = sizeMb,
                    tier = model.optInt("tier", 1),
                    nCtx = gpu.optInt("nCtx", 4096),
                    kvCacheType = gpu.optString("kvCacheType", "Q8_0"),
                    flashAttention = gpu.optBoolean("flashAttention", true),
                    useMmap = gpu.optBoolean("useMmap", true)
                )
                val freeRamMb = hw.optLong("freeRamMb", 4096L)
                if (estRamMb > freeRamMb * 0.92 && !overrideOom) {
                    throw IllegalStateException(
                        "OOM Safety Lock: ${model.getString("name")} (${quantObj.getString("quant")}) requires ~$estRamMb MB while $freeRamMb MB RAM is free. Confirm OOM override to load anyway."
                    )
                }

                val backend = gpu.optString("backend", "vulkan")
                val nGpuLayers = if (backend == "cpu") 0 else gpu.optInt("nGpuLayers", layerCount).coerceIn(0, layerCount)
                val nCtx = gpu.optInt("nCtx", 4096)
                val nBatch = gpu.optInt("nBatch", 512)
                val nThreads = gpu.optInt("nThreads", 4)
                val flashAttn = gpu.optBoolean("flashAttention", true)
                val kvType = gpu.optString("kvCacheType", "Q8_0")
                val useMmap = gpu.optBoolean("useMmap", true)
                val useMlock = gpu.optBoolean("useMlock", false)

                fun buildStage(stage: String, pct: Int, status: String, actualLayers: Int = layerCount): JSONObject {
                    return JSONObject().apply {
                        put("requestId", requestId)
                        put("modelId", model.getString("id"))
                        put("name", model.getString("name"))
                        put("tier", model.getInt("tier"))
                        put("quant", quantObj.getString("quant"))
                        put("parameters", model.getString("parameters"))
                        put("backend", backend)
                        put("nGpuLayers", nGpuLayers.coerceAtMost(actualLayers))
                        put("totalLayers", actualLayers)
                        put("contextLength", nCtx)
                        put("ramFootprintMb", estRamMb)
                        put("supportsReasoning", model.optBoolean("supportsReasoning", false))
                        put("status", status)
                        put("stage", stage)
                        put("progressPct", pct)
                        put("localPath", resolvedFile.absolutePath)
                    }
                }

                emitEvent("model_load", buildStage("Mapping GGUF tensors ($kvType KV, $nCtx ctx)", 30, "loading"))

                emitEvent(
                    "model_load",
                    buildStage(
                        if (backend == "cpu") "Initializing $nThreads ARM64 CPU threads"
                        else "Offloading $nGpuLayers/$layerCount layers to ${backend.uppercase(Locale.US)}",
                        68,
                        "loading"
                    )
                )

                val loadedLayers = LlamaNative.nativeLoadModel(
                    modelPath = resolvedFile.absolutePath,
                    nGpuLayers = nGpuLayers,
                    nCtx = nCtx,
                    nBatch = nBatch,
                    nThreads = nThreads,
                    flashAttn = flashAttn,
                    kvType = kvType,
                    useMmap = useMmap,
                    useMlock = useMlock
                )

                if (loadedLayers < 0) {
                    val nativeReason = try {
                        LlamaNative.nativeGetLastError().trim()
                    } catch (_: Exception) {
                        ""
                    }
                    val suffix = if (nativeReason.isNotEmpty()) " — $nativeReason" else ""
                    throw IllegalStateException("llama.cpp nativeLoadModel failed with code $loadedLayers$suffix (check free RAM or GGUF compatibility).")
                }

                val readyState = buildStage("Ready", 100, "ready", loadedLayers.coerceAtLeast(1))
                loadedModelRef.set(readyState)
                emitEvent("model_load", readyState)
            } catch (e: Exception) {
                emitEvent(
                    "model_load_error",
                    JSONObject().apply {
                        put("requestId", requestId)
                        put("error", e.message ?: "Failed to load GGUF model")
                    }
                )
            }
        }
    }

    @JavascriptInterface
    fun startChatStream(requestId: String, payloadJson: String) {
        activeChatJob?.cancel()
        activeChatJob = scope.launch {
            hardwareBridge.requestWakeLock(true)
            try {
                val loaded = loadedModelRef.get()
                    ?: throw IllegalStateException("No GGUF model is loaded in memory. Load a model from the header switcher or Model Hub first.")
                if (!LlamaNative.nativeIsAvailable()) {
                    throw IllegalStateException("Native llama.cpp inference engine is not linked in this APK.")
                }

                val payload = JSONObject(payloadJson)
                val convId = payload.getString("conversationId")
                val conv = db.getConversation(convId)
                    ?: throw IllegalArgumentException("Conversation not found.")

                val params = if (payload.has("params") && !payload.isNull("params")) {
                    payload.getJSONObject("params")
                } else {
                    conv.getJSONObject("params")
                }
                db.updateConversation(
                    convId,
                    JSONObject().apply {
                        put("systemPrompt", params.optString("systemPrompt", ""))
                        put("params", params)
                    }
                )

                val rawContent = payload.optString("content", "").trim()
                val attachments = payload.optJSONArray("attachments") ?: JSONArray()
                val parentId = if (payload.isNull("parentId")) null else payload.optString("parentId").ifEmpty { null }
                val regenerateId = if (payload.isNull("regenerateFromMessageId")) null else payload.optString("regenerateFromMessageId").ifEmpty { null }
                val editId = if (payload.isNull("editMessageId")) null else payload.optString("editMessageId").ifEmpty { null }

                var promptText = rawContent
                var assistantParentId = parentId
                var updatedTitle: String? = null

                if (regenerateId != null) {
                    val target = db.getMessageById(regenerateId)
                        ?: throw IllegalArgumentException("Target message for regeneration not found.")
                    if (target.getString("role") == "assistant" && !target.isNull("parentId")) {
                        val pId = target.getString("parentId")
                        val parentUser = db.getMessageById(pId)
                        promptText = parentUser?.optString("content", "") ?: promptText
                        assistantParentId = pId
                    } else {
                        promptText = target.getString("content")
                        assistantParentId = target.getString("id")
                    }
                } else if (editId != null) {
                    val target = db.getMessageById(editId)
                        ?: throw IllegalArgumentException("Target message for editing not found.")
                    val editedMsg = db.insertMessage(JSONObject().apply {
                        put("id", "msg-${UUID.randomUUID().toString().take(10)}")
                        put("conversationId", convId)
                        put("parentId", if (target.isNull("parentId")) JSONObject.NULL else target.getString("parentId"))
                        put("role", "user")
                        put("content", promptText)
                        put("thinkingContent", JSONObject.NULL)
                        put("thinkingMs", 0)
                        put("attachments", attachments)
                        put("tokensPrompt", max(4, promptText.length / 4))
                        put("tokensGenerated", 0)
                        put("tokPerSec", 0.0)
                        put("prefillTokPerSec", 0.0)
                        put("ttftMs", 0)
                        put("modelName", JSONObject.NULL)
                    })
                    assistantParentId = editedMsg.getString("id")
                    emitEvent(
                        "chat_user_message",
                        JSONObject().put("requestId", requestId).put("message", editedMsg)
                    )
                } else {
                    if (promptText.isEmpty() && attachments.length() == 0) {
                        throw IllegalArgumentException("Message content or attachment is required.")
                    }
                    val userMsg = db.insertMessage(JSONObject().apply {
                        put("id", "msg-${UUID.randomUUID().toString().take(10)}")
                        put("conversationId", convId)
                        put("parentId", parentId ?: JSONObject.NULL)
                        put("role", "user")
                        put("content", promptText)
                        put("thinkingContent", JSONObject.NULL)
                        put("thinkingMs", 0)
                        put("attachments", attachments)
                        put("tokensPrompt", max(4, promptText.length / 4))
                        put("tokensGenerated", 0)
                        put("tokPerSec", 0.0)
                        put("prefillTokPerSec", 0.0)
                        put("ttftMs", 0)
                        put("modelName", JSONObject.NULL)
                    })
                    assistantParentId = userMsg.getString("id")

                    if (conv.getString("title") == "New Offline Chat" && promptText.isNotEmpty()) {
                        updatedTitle = if (promptText.length > 52) "${promptText.take(52)}..." else promptText
                        db.updateConversation(convId, JSONObject().put("title", updatedTitle))
                    }

                    emitEvent(
                        "chat_user_message",
                        JSONObject().put("requestId", requestId).put("message", userMsg)
                    )
                }

                // Assemble prompt roles & contents from history up to assistantParentId
                val thread = db.getConversationMessages(convId, JSONObject())
                val rolesList = mutableListOf<String>()
                val contentsList = mutableListOf<String>()
                val sysPrompt = params.optString("systemPrompt", "").trim()
                if (sysPrompt.isNotEmpty()) {
                    rolesList.add("system")
                    contentsList.add(sysPrompt)
                }
                val startIdx = max(0, thread.length() - 12)
                for (i in startIdx until thread.length()) {
                    val m = thread.getJSONObject(i)
                    val role = m.getString("role")
                    var body = m.getString("content")
                    if (m.getString("id") == assistantParentId && attachments.length() > 0) {
                        val attText = StringBuilder()
                        for (j in 0 until attachments.length()) {
                            val a = attachments.getJSONObject(j)
                            attText.append("\n\n[Attached ").append(a.optString("name")).append("]\n")
                            attText.append(a.optString("content").take(3000))
                        }
                        body += attText.toString()
                    }
                    rolesList.add(role)
                    contentsList.add(body)
                }
                if (rolesList.isEmpty() || rolesList.last() != "user") {
                    rolesList.add("user")
                    contentsList.add(promptText)
                }

                var formattedPrompt = LlamaNative.nativeApplyChatTemplate(
                    rolesList.toTypedArray(),
                    contentsList.toTypedArray()
                )
                if (formattedPrompt.isBlank()) {
                    val sb = StringBuilder()
                    for (i in rolesList.indices) {
                        sb.append("<|im_start|>").append(rolesList[i]).append("\n")
                            .append(contentsList[i]).append("<|im_end|>\n")
                    }
                    sb.append("<|im_start|>assistant\n")
                    formattedPrompt = sb.toString()
                }

                val hw = getHardwareJson()
                val gpu = db.getGpuSettings(computeAutoOptimizedGpuSettings(hw, loaded.optInt("totalLayers", 32)))
                val thermalGuard = gpu.optBoolean("thermalGuardEnabled", true)
                val thermalLimit = gpu.optDouble("thermalLimitC", 43.0)

                val fullText = StringBuilder()
                var lastDecodeTok = 0.0
                var lastPrefillTok = 0.0
                var lastTtftMs = 0
                var lastGenCount = 0
                val estPromptTokens = max(8, formattedPrompt.length / 4)
                val streamStartMs = System.currentTimeMillis()
                var lastTempSampleMs = 0L
                var cachedTempC = hw.optDouble("batteryTempC", 36.0)

                val promptTokensActual = LlamaNative.nativeGenerateStream(
                    prompt = formattedPrompt,
                    temperature = params.optDouble("temperature", 0.7).toFloat(),
                    topP = params.optDouble("topP", 0.9).toFloat(),
                    topK = params.optInt("topK", 40),
                    minP = params.optDouble("minP", 0.05).toFloat(),
                    repeatPenalty = params.optDouble("repeatPenalty", 1.1).toFloat(),
                    seed = params.optInt("seed", -1),
                    maxTokens = minOf(2048, loaded.optInt("contextLength", 4096) / 2),
                    callback = object : LlamaNative.TokenCallback {
                        override fun onToken(
                            piece: String,
                            decodeTokPerSec: Float,
                            prefillTokPerSec: Float,
                            ttftMs: Int,
                            tokensGenerated: Int
                        ) {
                            fullText.append(piece)
                            lastDecodeTok = String.format(Locale.US, "%.1f", decodeTokPerSec).toDouble()
                            lastPrefillTok = String.format(Locale.US, "%.1f", prefillTokPerSec).toDouble()
                            lastTtftMs = ttftMs
                            lastGenCount = tokensGenerated

                            val nowMs = System.currentTimeMillis()
                            if (nowMs - lastTempSampleMs >= 500L) {
                                lastTempSampleMs = nowMs
                                cachedTempC = getHardwareJson().optDouble("batteryTempC", cachedTempC)
                            }
                            val tempC = cachedTempC
                            val evt = JSONObject().apply {
                                put("requestId", requestId)
                                put("token", piece)
                                put("decodeTokPerSec", lastDecodeTok)
                                put("prefillTokPerSec", lastPrefillTok)
                                put("ttftMs", ttftMs)
                                put("tokensGenerated", tokensGenerated)
                                put("tokensPrompt", estPromptTokens)
                                put("deviceTempC", tempC)
                                if (thermalGuard && tempC >= thermalLimit) {
                                    put(
                                        "thermalWarning",
                                        "Thermal guard active (${tempC}°C >= ${thermalLimit}°C): reduce GPU layers or pause briefly to cool SoC."
                                    )
                                }
                            }
                            emitEvent("chat_token", evt)
                        }
                    }
                )

                if (promptTokensActual == -1) {
                    loadedModelRef.set(null)
                    throw IllegalStateException("No GGUF model is loaded in memory. Load a downloaded model first.")
                }
                if (promptTokensActual < 0) {
                    throw IllegalStateException("llama.cpp generation failed with code $promptTokensActual")
                }

                val textStr = fullText.toString()
                val thinkMatch = Regex("<think>([\\s\\S]*?)</think>").find(textStr)
                val thinkingContent = thinkMatch?.groupValues?.get(1)?.trim()
                val thinkingMs = if (thinkingContent != null) {
                    ((System.currentTimeMillis() - streamStartMs) * 0.4).toInt().coerceIn(50, 4000)
                } else {
                    0
                }

                val assistantMsg = db.insertMessage(JSONObject().apply {
                    put("id", "msg-${UUID.randomUUID().toString().take(10)}")
                    put("conversationId", convId)
                    put("parentId", assistantParentId ?: JSONObject.NULL)
                    put("role", "assistant")
                    put("content", textStr.ifEmpty { "[Generation stopped by user]" })
                    put("thinkingContent", thinkingContent ?: JSONObject.NULL)
                    put("thinkingMs", thinkingMs)
                    put("attachments", JSONArray())
                    put("tokensPrompt", if (promptTokensActual > 0) promptTokensActual else estPromptTokens)
                    put("tokensGenerated", lastGenCount)
                    put("tokPerSec", lastDecodeTok)
                    put("prefillTokPerSec", lastPrefillTok)
                    put("ttftMs", lastTtftMs)
                    put("modelName", loaded.getString("name"))
                })

                val completePayload = JSONObject().apply {
                    put("requestId", requestId)
                    put("assistantMessage", assistantMsg)
                    if (updatedTitle != null) put("conversationTitle", updatedTitle)
                }
                emitEvent("chat_complete", completePayload)
            } catch (e: Exception) {
                emitEvent(
                    "chat_error",
                    JSONObject().apply {
                        put("requestId", requestId)
                        put("error", e.message ?: "Inference failed")
                    }
                )
            } finally {
                hardwareBridge.requestWakeLock(false)
            }
        }
    }

    @JavascriptInterface
    fun abortChatStream() {
        LlamaNative.nativeAbort()
    }

    private fun runNativeBenchmark(): JSONObject {
        val loaded = loadedModelRef.get()
            ?: throw IllegalStateException("Load a model before running an on-device benchmark.")
        if (!LlamaNative.nativeIsAvailable()) {
            throw IllegalStateException("Native llama.cpp library is required for on-device benchmarking.")
        }

        val hw = getHardwareJson()
        val gpu = db.getGpuSettings(computeAutoOptimizedGpuSettings(hw, loaded.optInt("totalLayers", 32)))
        val benchPrompt = LlamaNative.nativeApplyChatTemplate(
            arrayOf("system", "user"),
            arrayOf(
                "You are a concise benchmark assistant.",
                "List the prime numbers between 2 and 100 and briefly explain the Sieve of Eratosthenes."
            )
        ).ifBlank {
            "<|im_start|>user\nExplain the Sieve of Eratosthenes concisely.<|im_end|>\n<|im_start|>assistant\n"
        }

        var decodeTok = 0.0
        var prefillTok = 0.0
        var ttft = 0

        val resCode = LlamaNative.nativeGenerateStream(
            prompt = benchPrompt,
            temperature = 0.0f,
            topP = 1.0f,
            topK = 1,
            minP = 0.0f,
            repeatPenalty = 1.0f,
            seed = 42,
            maxTokens = 64,
            callback = object : LlamaNative.TokenCallback {
                override fun onToken(
                    piece: String,
                    decodeTokPerSec: Float,
                    prefillTokPerSec: Float,
                    ttftMs: Int,
                    tokensGenerated: Int
                ) {
                    decodeTok = String.format(Locale.US, "%.1f", decodeTokPerSec).toDouble()
                    prefillTok = String.format(Locale.US, "%.1f", prefillTokPerSec).toDouble()
                    ttft = ttftMs
                }
            }
        )
        if (resCode < 0) {
            throw IllegalStateException("Benchmark generation failed ($resCode)")
        }

        val endTemp = getHardwareJson().optDouble("batteryTempC", 37.0)
        val bench = JSONObject().apply {
            put("id", "bench-${UUID.randomUUID().toString().take(8)}")
            put("modelId", loaded.getString("modelId"))
            put("modelName", loaded.getString("name"))
            put("quant", loaded.getString("quant"))
            put("backend", gpu.optString("backend", "vulkan"))
            put("nGpuLayers", loaded.optInt("nGpuLayers", 0))
            put("kvCacheType", gpu.optString("kvCacheType", "Q8_0"))
            put("flashAttention", gpu.optBoolean("flashAttention", true))
            put("promptTokPerSec", prefillTok)
            put("decodeTokPerSec", decodeTok)
            put("ttftMs", ttft)
            put("peakRamMb", loaded.optInt("ramFootprintMb", 0))
            put("endTempC", endTemp)
            put("createdAt", db.nowIso())
        }
        return db.insertBenchmark(bench)
    }

    fun handleSystemTrimUnload() {
        LlamaNative.nativeAbort()
        LlamaNative.nativeUnloadModel()
        loadedModelRef.set(null)
    }

    fun release() {
        LlamaNative.nativeAbort()
        LlamaNative.nativeUnloadModel()
        loadedModelRef.set(null)
        scope.cancel()
    }
}
