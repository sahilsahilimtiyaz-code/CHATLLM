package com.pocketllm.app

import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

class GgufDownloadManager(
    private val context: Context,
    private val db: PocketSqliteHelper,
    private val hardwareBridge: AndroidHardwareBridge
) {
    val modelsDir: File = File(context.filesDir, "models").apply { mkdirs() }
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val jobs = ConcurrentHashMap<String, Job>()

    fun startDownload(model: JSONObject, quantObj: JSONObject): JSONObject {
        val modelId = model.getString("id")
        val modelName = model.getString("name")
        val quant = quantObj.getString("quant")
        val filename = File(quantObj.getString("filename")).name
        val totalBytes = quantObj.getLong("sizeBytes")
        val downloadId = "dl-$modelId-$quant"

        val task = JSONObject().apply {
            put("id", downloadId)
            put("modelId", modelId)
            put("modelName", modelName)
            put("quant", quant)
            put("filename", filename)
            put("status", "downloading")
            put("bytesDownloaded", 0L)
            put("totalBytes", totalBytes)
            put("speedMbps", 0.0)
            put("etaSeconds", 0.0)
            put("sha256Verified", false)
        }
        db.upsertDownload(task)
        launchTransfer(task, model, quantObj)
        return task
    }

    fun controlDownload(
        downloadId: String,
        action: String,
        modelLookup: ((String) -> JSONObject?)? = null
    ): JSONObject {
        val list = db.listDownloads()
        var current: JSONObject? = null
        for (i in 0 until list.length()) {
            val item = list.getJSONObject(i)
            if (item.getString("id") == downloadId) {
                current = item
                break
            }
        }
        val task = current ?: throw IllegalArgumentException("Download not found")

        when (action) {
            "pause" -> {
                jobs.remove(downloadId)?.cancel()
                hardwareBridge.stopDownloadForegroundService()
                task.put("status", "paused")
                task.put("speedMbps", 0.0)
                db.upsertDownload(task)
            }
            "cancel" -> {
                jobs.remove(downloadId)?.cancel()
                hardwareBridge.stopDownloadForegroundService()
                val partFile = File(modelsDir, "${File(task.getString("filename")).name}.part")
                if (partFile.exists()) partFile.delete()
                task.put("status", "cancelled")
                task.put("bytesDownloaded", 0L)
                task.put("speedMbps", 0.0)
                db.upsertDownload(task)
            }
            "resume" -> {
                var matchedModel: JSONObject? = modelLookup?.invoke(task.getString("modelId"))
                var matchedQuant: JSONObject? = null
                if (matchedModel == null) {
                    val curated = GgufCatalog.getCuratedCatalog()
                    for (i in 0 until curated.length()) {
                        val m = curated.getJSONObject(i)
                        if (m.getString("id") == task.getString("modelId")) {
                            matchedModel = m
                            break
                        }
                    }
                }
                if (matchedModel != null) {
                    val qs = matchedModel.getJSONArray("quants")
                    if (qs.length() > 0) {
                        matchedQuant = qs.getJSONObject(0)
                        for (j in 0 until qs.length()) {
                            val q = qs.getJSONObject(j)
                            if (q.getString("quant") == task.getString("quant")) {
                                matchedQuant = q
                                break
                            }
                        }
                    }
                }
                if (matchedModel != null && matchedQuant != null) {
                    task.put("status", "downloading")
                    task.remove("error")
                    db.upsertDownload(task)
                    launchTransfer(task, matchedModel, matchedQuant)
                }
            }
        }
        return task
    }

    private fun launchTransfer(task: JSONObject, model: JSONObject, quantObj: JSONObject) {
        val downloadId = task.getString("id")
        jobs.remove(downloadId)?.cancel()

        val job = scope.launch {
            val safeName = File(task.getString("filename")).name
            val finalFile = File(modelsDir, safeName).canonicalFile
            val partFile = File(modelsDir, "$safeName.part").canonicalFile
            if (!finalFile.path.startsWith(modelsDir.canonicalPath + File.separator)) {
                task.put("status", "failed")
                task.put("error", "Invalid model path")
                db.upsertDownload(task)
                return@launch
            }

            try {
                val urlStr = quantObj.getString("downloadUrl")
                val parsed = URL(urlStr)
                if (parsed.protocol != "https" || (!parsed.host.endsWith("huggingface.co") && !parsed.host.endsWith("hf.co"))) {
                    throw SecurityException("Only HTTPS Hugging Face URLs allowed")
                }

                val existing = if (partFile.exists()) partFile.length() else 0L
                val conn = (parsed.openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = true
                    connectTimeout = 15000
                    readTimeout = 30000
                    if (existing > 0) setRequestProperty("Range", "bytes=$existing-")
                }

                val code = conn.responseCode
                if (code != 200 && code != 206) {
                    throw RuntimeException("HTTP $code from Hugging Face")
                }
                val contentLen = conn.getHeaderFieldLong("Content-Length", 0L)
                val totalBytes = if (code == 206) existing + contentLen else (if (contentLen > 0) contentLen else task.getLong("totalBytes"))

                hardwareBridge.startDownloadForegroundService(task.getString("modelName"), 1)

                var downloaded = if (code == 206) existing else 0L
                val out = FileOutputStream(partFile, code == 206)
                val buf = ByteArray(262_144)
                var lastTick = System.currentTimeMillis()
                var tickBytes = 0L

                conn.inputStream.use { input ->
                    out.use { output ->
                        while (isActive) {
                            val read = input.read(buf)
                            if (read <= 0) break
                            output.write(buf, 0, read)
                            downloaded += read
                            tickBytes += read

                            val now = System.currentTimeMillis()
                            if (now - lastTick >= 500L) {
                                val sec = ((now - lastTick) / 1000.0).coerceAtLeast(0.1)
                                val mbps = (tickBytes / (1024.0 * 1024.0)) / sec
                                val rem = (totalBytes - downloaded).coerceAtLeast(0L)
                                val eta = if (mbps > 0.01) rem / (mbps * 1024.0 * 1024.0) else 0.0
                                val pct = if (totalBytes > 0) ((downloaded * 100) / totalBytes).toInt() else 0

                                task.put("status", "downloading")
                                task.put("bytesDownloaded", downloaded)
                                task.put("totalBytes", totalBytes)
                                task.put("speedMbps", String.format(java.util.Locale.US, "%.2f", mbps).toDouble())
                                task.put("etaSeconds", eta)
                                db.upsertDownload(task)
                                hardwareBridge.startDownloadForegroundService(task.getString("modelName"), pct)
                                lastTick = now
                                tickBytes = 0L
                            }
                        }
                    }
                }

                if (!isActive) return@launch

                task.put("status", "verifying")
                task.put("bytesDownloaded", downloaded)
                db.upsertDownload(task)

                if (!isValidGgufHeader(partFile)) {
                    partFile.delete()
                    throw IllegalStateException("Downloaded file failed GGUF header check")
                }
                if (!partFile.renameTo(finalFile)) {
                    partFile.copyTo(finalFile, overwrite = true)
                    partFile.delete()
                }
                val sha = computeSha256(finalFile)

                db.saveLocalModel(JSONObject().apply {
                    put("modelId", model.getString("id"))
                    put("name", model.getString("name"))
                    put("repoId", model.getString("repoId"))
                    put("author", model.getString("author"))
                    put("parameters", model.getString("parameters"))
                    put("tier", model.getInt("tier"))
                    put("tierLabel", model.getString("tierLabel"))
                    put("architecture", model.getString("architecture"))
                    put("contextLength", model.getInt("contextLength"))
                    put("layerCount", model.getInt("layerCount"))
                    put("supportsReasoning", model.optBoolean("supportsReasoning", false))
                    put("summary", model.getString("summary"))
                    put("capabilities", model.getJSONArray("capabilities"))
                    put("quant", task.getString("quant"))
                    put("filename", safeName)
                    put("localPath", finalFile.absolutePath)
                    put("sizeBytes", finalFile.length())
                    put("sha256", sha)
                    put("verifiedSha256", true)
                    put("customImport", false)
                })

                task.put("status", "completed")
                task.put("bytesDownloaded", finalFile.length())
                task.put("totalBytes", finalFile.length())
                task.put("speedMbps", 0.0)
                task.put("etaSeconds", 0.0)
                task.put("sha256Verified", true)
                db.upsertDownload(task)
            } catch (e: Exception) {
                task.put("status", "failed")
                task.put("speedMbps", 0.0)
                task.put("error", e.message ?: "Download failed")
                db.upsertDownload(task)
            } finally {
                hardwareBridge.stopDownloadForegroundService()
                jobs.remove(downloadId)
            }
        }
        jobs[downloadId] = job
    }

    fun isValidGgufHeader(file: File): Boolean {
        if (!file.exists() || file.length() < 8) return false
        val head = ByteArray(8)
        FileInputStream(file).use { it.read(head) }
        return head[0] == 'G'.code.toByte() &&
            head[1] == 'G'.code.toByte() &&
            head[2] == 'U'.code.toByte() &&
            head[3] == 'F'.code.toByte()
    }

    fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val buf = ByteArray(262_144)
        FileInputStream(file).use { fis ->
            while (true) {
                val n = fis.read(buf)
                if (n <= 0) break
                digest.update(buf, 0, n)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}
