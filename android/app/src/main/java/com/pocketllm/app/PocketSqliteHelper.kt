package com.pocketllm.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

class PocketSqliteHelper(context: Context) :
    SQLiteOpenHelper(context, "pocketllm.db", null, 1) {

    private var ftsEnabled = true

    override fun onConfigure(db: SQLiteDatabase) {
        super.onConfigure(db)
        db.setForeignKeyConstraintsEnabled(true)
        db.enableWriteAheadLogging()
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                folder TEXT NOT NULL DEFAULT 'General',
                pinned INTEGER NOT NULL DEFAULT 0,
                model_id TEXT,
                persona_id TEXT,
                system_prompt TEXT NOT NULL DEFAULT '',
                params_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                parent_id TEXT,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                thinking_content TEXT,
                thinking_ms INTEGER NOT NULL DEFAULT 0,
                attachments_json TEXT NOT NULL DEFAULT '[]',
                tokens_prompt INTEGER NOT NULL DEFAULT 0,
                tokens_generated INTEGER NOT NULL DEFAULT 0,
                tok_per_sec REAL NOT NULL DEFAULT 0,
                prefill_tok_per_sec REAL NOT NULL DEFAULT 0,
                ttft_ms INTEGER NOT NULL DEFAULT 0,
                model_name TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
            )
            """.trimIndent()
        )

        db.execSQL(
            "CREATE INDEX IF NOT EXISTS idx_messages_conv_parent ON messages(conversation_id, parent_id, created_at)"
        )

        try {
            db.execSQL(
                "CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(message_id UNINDEXED, conversation_id UNINDEXED, content)"
            )
            db.execSQL(
                "CREATE VIRTUAL TABLE IF NOT EXISTS conversations_fts USING fts5(conversation_id UNINDEXED, title)"
            )
        } catch (_: Exception) {
            try {
                db.execSQL(
                    "CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts4(message_id, conversation_id, content)"
                )
                db.execSQL(
                    "CREATE VIRTUAL TABLE IF NOT EXISTS conversations_fts USING fts4(conversation_id, title)"
                )
            } catch (_: Exception) {
                ftsEnabled = false
            }
        }

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS local_models (
                model_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                repo_id TEXT NOT NULL,
                author TEXT NOT NULL,
                parameters TEXT NOT NULL,
                tier INTEGER NOT NULL,
                tier_label TEXT NOT NULL,
                architecture TEXT NOT NULL,
                context_length INTEGER NOT NULL,
                layer_count INTEGER NOT NULL,
                supports_reasoning INTEGER NOT NULL DEFAULT 0,
                summary TEXT NOT NULL,
                capabilities_json TEXT NOT NULL,
                quant TEXT NOT NULL,
                filename TEXT NOT NULL,
                local_path TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                sha256 TEXT NOT NULL,
                verified_sha256 INTEGER NOT NULL DEFAULT 1,
                custom_import INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS downloads (
                id TEXT PRIMARY KEY,
                model_id TEXT NOT NULL,
                model_name TEXT NOT NULL,
                quant TEXT NOT NULL,
                filename TEXT NOT NULL,
                status TEXT NOT NULL,
                bytes_downloaded INTEGER NOT NULL DEFAULT 0,
                total_bytes INTEGER NOT NULL DEFAULT 0,
                speed_mbps REAL NOT NULL DEFAULT 0,
                eta_seconds REAL NOT NULL DEFAULT 0,
                sha256_verified INTEGER NOT NULL DEFAULT 0,
                error TEXT,
                updated_at TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS gpu_settings (
                id INTEGER PRIMARY KEY CHECK(id = 1),
                settings_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS personas (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                description TEXT NOT NULL,
                system_prompt TEXT NOT NULL,
                default_preset TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS benchmarks (
                id TEXT PRIMARY KEY,
                model_id TEXT NOT NULL,
                model_name TEXT NOT NULL,
                quant TEXT NOT NULL,
                backend TEXT NOT NULL,
                n_gpu_layers INTEGER NOT NULL,
                kv_cache_type TEXT NOT NULL,
                flash_attention INTEGER NOT NULL,
                prompt_tok_per_sec REAL NOT NULL,
                decode_tok_per_sec REAL NOT NULL,
                ttft_ms INTEGER NOT NULL,
                peak_ram_mb INTEGER NOT NULL,
                end_temp_c REAL NOT NULL,
                created_at TEXT NOT NULL
            )
            """.trimIndent()
        )

        seedDefaults(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    fun nowIso(): String {
        val df = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        df.timeZone = TimeZone.getTimeZone("UTC")
        return df.format(Date())
    }

    private fun seedDefaults(db: SQLiteDatabase) {
        val now = nowIso()
        val personas = listOf(
            arrayOf(
                "persona-general",
                "Pocket Assistant",
                "General",
                "Balanced offline assistant optimized for crisp mobile reading.",
                "You are PocketLLM, a concise, accurate offline AI running directly on Android.",
                "balanced"
            ),
            arrayOf(
                "persona-android-architect",
                "Android & NDK Engineer",
                "Engineering",
                "Specializes in Kotlin, JNI, Vulkan compute, and mobile memory budgets.",
                "You are a Principal Android Systems Engineer specializing in Kotlin, JNI, and llama.cpp.",
                "coder"
            ),
            arrayOf(
                "persona-deep-reasoner",
                "First-Principles Reasoner",
                "Reasoning",
                "Emits structured <think> chains before delivering verified conclusions.",
                "Think step by step inside <think>...</think> tags before giving your final answer.",
                "deep_think"
            )
        )
        for (p in personas) {
            val cv = ContentValues().apply {
                put("id", p[0])
                put("name", p[1])
                put("category", p[2])
                put("description", p[3])
                put("system_prompt", p[4])
                put("default_preset", p[5])
                put("created_at", now)
            }
            db.insertWithOnConflict("personas", null, cv, SQLiteDatabase.CONFLICT_IGNORE)
        }
    }

    fun getGpuSettings(defaultJson: JSONObject): JSONObject {
        readableDatabase.rawQuery("SELECT settings_json FROM gpu_settings WHERE id = 1", null).use { c ->
            if (c.moveToFirst()) {
                return JSONObject(c.getString(0))
            }
        }
        saveGpuSettings(defaultJson)
        return defaultJson
    }

    fun saveGpuSettings(settings: JSONObject): JSONObject {
        val cv = ContentValues().apply {
            put("id", 1)
            put("settings_json", settings.toString())
            put("updated_at", nowIso())
        }
        writableDatabase.insertWithOnConflict("gpu_settings", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
        return settings
    }

    fun listConversations(search: String?): JSONArray {
        val arr = JSONArray()
        val q = search?.trim().orEmpty()
        val sql: String
        val args: Array<String>?

        if (q.isNotEmpty() && ftsEnabled) {
            val tokens = q.replace(Regex("[^\\w\\s-]"), " ").trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
            if (tokens.isEmpty()) return arr
            val expr = tokens.joinToString(" AND ") { "\"$it\"*" }
            sql = """
                SELECT DISTINCT c.*,
                  (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
                  (SELECT substr(m.content, 1, 90) FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS snippet
                FROM conversations c
                WHERE c.id IN (
                  SELECT conversation_id FROM conversations_fts WHERE conversations_fts MATCH ?
                  UNION
                  SELECT conversation_id FROM messages_fts WHERE messages_fts MATCH ?
                )
                ORDER BY c.pinned DESC, c.updated_at DESC
            """.trimIndent()
            args = arrayOf(expr, expr)
        } else if (q.isNotEmpty()) {
            sql = """
                SELECT DISTINCT c.*,
                  (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
                  (SELECT substr(m.content, 1, 90) FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS snippet
                FROM conversations c
                LEFT JOIN messages m ON m.conversation_id = c.id
                WHERE c.title LIKE ? OR m.content LIKE ?
                ORDER BY c.pinned DESC, c.updated_at DESC
            """.trimIndent()
            args = arrayOf("%$q%", "%$q%")
        } else {
            sql = """
                SELECT c.*,
                  (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
                  (SELECT substr(m.content, 1, 90) FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS snippet
                FROM conversations c
                ORDER BY c.pinned DESC, c.updated_at DESC
            """.trimIndent()
            args = null
        }

        readableDatabase.rawQuery(sql, args).use { c ->
            while (c.moveToNext()) {
                arr.put(readConversationRow(c))
            }
        }
        return arr
    }

    fun getConversation(id: String): JSONObject? {
        readableDatabase.rawQuery("SELECT * FROM conversations WHERE id = ?", arrayOf(id)).use { c ->
            if (c.moveToFirst()) return readConversationRow(c)
        }
        return null
    }

    fun createConversation(
        title: String?,
        personaId: String?,
        systemPrompt: String?,
        params: JSONObject,
        modelId: String?
    ): JSONObject {
        val id = "conv-${UUID.randomUUID().toString().take(8)}"
        val now = nowIso()
        val safeTitle = title?.trim()?.ifEmpty { "New Offline Chat" } ?: "New Offline Chat"
        val prompt = systemPrompt ?: params.optString("systemPrompt", "")

        val cv = ContentValues().apply {
            put("id", id)
            put("title", safeTitle)
            put("folder", "General")
            put("pinned", 0)
            put("model_id", modelId)
            put("persona_id", personaId)
            put("system_prompt", prompt)
            put("params_json", params.toString())
            put("created_at", now)
            put("updated_at", now)
        }
        writableDatabase.insertOrThrow("conversations", null, cv)

        if (ftsEnabled) {
            try {
                writableDatabase.execSQL(
                    "INSERT INTO conversations_fts (conversation_id, title) VALUES (?, ?)",
                    arrayOf<Any>(id, safeTitle)
                )
            } catch (_: Exception) {
            }
        }
        return getConversation(id)!!
    }

    fun updateConversation(id: String, patch: JSONObject): JSONObject? {
        val existing = getConversation(id) ?: return null
        val title = if (patch.has("title")) patch.optString("title").trim().ifEmpty { existing.getString("title") } else existing.getString("title")
        val pinned = if (patch.has("pinned")) (if (patch.optBoolean("pinned")) 1 else 0) else (if (existing.optBoolean("pinned")) 1 else 0)
        val folder = if (patch.has("folder")) patch.optString("folder") else existing.optString("folder", "General")
        val systemPrompt = if (patch.has("systemPrompt")) patch.optString("systemPrompt") else existing.optString("systemPrompt", "")
        val paramsJson = if (patch.has("params")) patch.getJSONObject("params").toString() else existing.getJSONObject("params").toString()

        val cv = ContentValues().apply {
            put("title", title)
            put("pinned", pinned)
            put("folder", folder)
            put("system_prompt", systemPrompt)
            put("params_json", paramsJson)
            put("updated_at", nowIso())
        }
        writableDatabase.update("conversations", cv, "id = ?", arrayOf(id))

        if (patch.has("title") && ftsEnabled) {
            try {
                writableDatabase.execSQL("DELETE FROM conversations_fts WHERE conversation_id = ?", arrayOf<Any>(id))
                writableDatabase.execSQL("INSERT INTO conversations_fts (conversation_id, title) VALUES (?, ?)", arrayOf<Any>(id, title))
            } catch (_: Exception) {
            }
        }
        return getConversation(id)
    }

    fun deleteConversation(id: String) {
        if (ftsEnabled) {
            try {
                writableDatabase.execSQL("DELETE FROM messages_fts WHERE conversation_id = ?", arrayOf<Any>(id))
                writableDatabase.execSQL("DELETE FROM conversations_fts WHERE conversation_id = ?", arrayOf<Any>(id))
            } catch (_: Exception) {
            }
        }
        writableDatabase.delete("conversations", "id = ?", arrayOf(id))
    }

    fun insertMessage(msg: JSONObject): JSONObject {
        val id = msg.optString("id").ifEmpty { "msg-${UUID.randomUUID().toString().take(10)}" }
        val convId = msg.getString("conversationId")
        val parentId = if (msg.isNull("parentId")) null else msg.optString("parentId").ifEmpty { null }
        val now = msg.optString("createdAt").ifEmpty { nowIso() }

        val cv = ContentValues().apply {
            put("id", id)
            put("conversation_id", convId)
            put("parent_id", parentId)
            put("role", msg.getString("role"))
            put("content", msg.getString("content"))
            put("thinking_content", if (msg.isNull("thinkingContent")) null else msg.optString("thinkingContent"))
            put("thinking_ms", msg.optInt("thinkingMs", 0))
            put("attachments_json", msg.optJSONArray("attachments")?.toString() ?: "[]")
            put("tokens_prompt", msg.optInt("tokensPrompt", 0))
            put("tokens_generated", msg.optInt("tokensGenerated", 0))
            put("tok_per_sec", msg.optDouble("tokPerSec", 0.0))
            put("prefill_tok_per_sec", msg.optDouble("prefillTokPerSec", 0.0))
            put("ttft_ms", msg.optInt("ttftMs", 0))
            put("model_name", if (msg.isNull("modelName")) null else msg.optString("modelName"))
            put("created_at", now)
        }
        writableDatabase.insertOrThrow("messages", null, cv)

        if (ftsEnabled) {
            try {
                writableDatabase.execSQL(
                    "INSERT INTO messages_fts (message_id, conversation_id, content) VALUES (?, ?, ?)",
                    arrayOf<Any>(id, convId, msg.getString("content"))
                )
            } catch (_: Exception) {
            }
        }

        val convUpdate = ContentValues().apply { put("updated_at", now) }
        writableDatabase.update("conversations", convUpdate, "id = ?", arrayOf(convId))

        val siblingIds = JSONArray()
        var branchIndex = 0
        val sibSql = if (parentId == null) {
            "SELECT id FROM messages WHERE conversation_id = ? AND parent_id IS NULL ORDER BY created_at ASC"
        } else {
            "SELECT id FROM messages WHERE conversation_id = ? AND parent_id = ? ORDER BY created_at ASC"
        }
        val sibArgs = if (parentId == null) arrayOf(convId) else arrayOf(convId, parentId)
        readableDatabase.rawQuery(sibSql, sibArgs).use { c ->
            var idx = 0
            while (c.moveToNext()) {
                val sid = c.getString(0)
                if (sid == id) branchIndex = idx
                siblingIds.put(sid)
                idx++
            }
        }

        return JSONObject(msg.toString()).apply {
            put("id", id)
            put("parentId", parentId ?: JSONObject.NULL)
            put("createdAt", now)
            put("branchIndex", branchIndex)
            put("siblingCount", siblingIds.length().coerceAtLeast(1))
            put("siblingIds", siblingIds)
        }
    }

    fun getMessageById(id: String): JSONObject? {
        readableDatabase.rawQuery("SELECT * FROM messages WHERE id = ?", arrayOf(id)).use { c ->
            if (c.moveToFirst()) return readRawMessage(c)
        }
        return null
    }

    fun getConversationMessages(conversationId: String, branchSelection: JSONObject): JSONArray {
        val byParent = HashMap<String, MutableList<JSONObject>>()
        readableDatabase.rawQuery(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
            arrayOf(conversationId)
        ).use { c ->
            while (c.moveToNext()) {
                val m = readRawMessage(c)
                val parentKey = if (m.isNull("parentId")) "root" else m.optString("parentId", "root")
                byParent.getOrPut(parentKey) { mutableListOf() }.add(m)
            }
        }

        val result = JSONArray()
        var cursor = "root"
        while (true) {
            val siblings = byParent[cursor] ?: break
            if (siblings.isEmpty()) break
            val requested = if (branchSelection.has(cursor)) branchSelection.optInt(cursor, siblings.size - 1) else siblings.size - 1
            val idx = if (requested in siblings.indices) requested else siblings.size - 1
            val chosen = siblings[idx]
            val sibIds = JSONArray().apply { siblings.forEach { put(it.getString("id")) } }
            chosen.put("branchIndex", idx)
            chosen.put("siblingCount", siblings.size)
            chosen.put("siblingIds", sibIds)
            result.put(chosen)
            cursor = chosen.getString("id")
        }
        return result
    }

    fun forkConversation(sourceId: String, upToMessageId: String): JSONObject? {
        val src = getConversation(sourceId) ?: return null
        val thread = getConversationMessages(sourceId, JSONObject())
        val forked = createConversation(
            title = "${src.getString("title")} (Fork)",
            personaId = if (src.isNull("personaId")) null else src.optString("personaId"),
            systemPrompt = src.optString("systemPrompt"),
            params = src.getJSONObject("params"),
            modelId = if (src.isNull("modelId")) null else src.optString("modelId")
        )

        var prevId: String? = null
        for (i in 0 until thread.length()) {
            val m = thread.getJSONObject(i)
            val newMsg = JSONObject(m.toString()).apply {
                put("id", "msg-${UUID.randomUUID().toString().take(10)}")
                put("conversationId", forked.getString("id"))
                put("parentId", prevId ?: JSONObject.NULL)
            }
            val inserted = insertMessage(newMsg)
            prevId = inserted.getString("id")
            if (m.getString("id") == upToMessageId) break
        }
        return getConversation(forked.getString("id"))
    }

    fun saveLocalModel(model: JSONObject) {
        val cv = ContentValues().apply {
            put("model_id", model.getString("modelId"))
            put("name", model.getString("name"))
            put("repo_id", model.getString("repoId"))
            put("author", model.getString("author"))
            put("parameters", model.getString("parameters"))
            put("tier", model.getInt("tier"))
            put("tier_label", model.getString("tierLabel"))
            put("architecture", model.getString("architecture"))
            put("context_length", model.getInt("contextLength"))
            put("layer_count", model.getInt("layerCount"))
            put("supports_reasoning", if (model.optBoolean("supportsReasoning")) 1 else 0)
            put("summary", model.getString("summary"))
            put("capabilities_json", model.getJSONArray("capabilities").toString())
            put("quant", model.getString("quant"))
            put("filename", model.getString("filename"))
            put("local_path", model.getString("localPath"))
            put("size_bytes", model.getLong("sizeBytes"))
            put("sha256", model.getString("sha256"))
            put("verified_sha256", if (model.optBoolean("verifiedSha256", true)) 1 else 0)
            put("custom_import", if (model.optBoolean("customImport", false)) 1 else 0)
            put("created_at", nowIso())
        }
        writableDatabase.insertWithOnConflict("local_models", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun getLocalModelsMap(): Map<String, JSONObject> {
        val map = LinkedHashMap<String, JSONObject>()
        readableDatabase.rawQuery("SELECT * FROM local_models", null).use { c ->
            while (c.moveToNext()) {
                val obj = JSONObject().apply {
                    put("modelId", c.getString(c.getColumnIndexOrThrow("model_id")))
                    put("name", c.getString(c.getColumnIndexOrThrow("name")))
                    put("repoId", c.getString(c.getColumnIndexOrThrow("repo_id")))
                    put("author", c.getString(c.getColumnIndexOrThrow("author")))
                    put("parameters", c.getString(c.getColumnIndexOrThrow("parameters")))
                    put("tier", c.getInt(c.getColumnIndexOrThrow("tier")))
                    put("tierLabel", c.getString(c.getColumnIndexOrThrow("tier_label")))
                    put("architecture", c.getString(c.getColumnIndexOrThrow("architecture")))
                    put("contextLength", c.getInt(c.getColumnIndexOrThrow("context_length")))
                    put("layerCount", c.getInt(c.getColumnIndexOrThrow("layer_count")))
                    put("supportsReasoning", c.getInt(c.getColumnIndexOrThrow("supports_reasoning")) == 1)
                    put("summary", c.getString(c.getColumnIndexOrThrow("summary")))
                    put("capabilities", JSONArray(c.getString(c.getColumnIndexOrThrow("capabilities_json"))))
                    put("quant", c.getString(c.getColumnIndexOrThrow("quant")))
                    put("filename", c.getString(c.getColumnIndexOrThrow("filename")))
                    put("localPath", c.getString(c.getColumnIndexOrThrow("local_path")))
                    put("sizeBytes", c.getLong(c.getColumnIndexOrThrow("size_bytes")))
                    put("sha256", c.getString(c.getColumnIndexOrThrow("sha256")))
                    put("verifiedSha256", c.getInt(c.getColumnIndexOrThrow("verified_sha256")) == 1)
                    put("customImport", c.getInt(c.getColumnIndexOrThrow("custom_import")) == 1)
                }
                map[obj.getString("modelId")] = obj
            }
        }
        return map
    }

    fun deleteLocalModel(modelId: String, modelsDir: File) {
        val local = getLocalModelsMap()[modelId]
        if (local != null) {
            val file = File(local.getString("localPath")).canonicalFile
            if (file.path.startsWith(modelsDir.canonicalPath + File.separator) && file.exists()) {
                file.delete()
            }
        }
        writableDatabase.delete("local_models", "model_id = ?", arrayOf(modelId))
    }

    fun upsertDownload(task: JSONObject) {
        val cv = ContentValues().apply {
            put("id", task.getString("id"))
            put("model_id", task.getString("modelId"))
            put("model_name", task.getString("modelName"))
            put("quant", task.getString("quant"))
            put("filename", task.getString("filename"))
            put("status", task.getString("status"))
            put("bytes_downloaded", task.optLong("bytesDownloaded", 0))
            put("total_bytes", task.optLong("totalBytes", 0))
            put("speed_mbps", task.optDouble("speedMbps", 0.0))
            put("eta_seconds", task.optDouble("etaSeconds", 0.0))
            put("sha256_verified", if (task.optBoolean("sha256Verified", false)) 1 else 0)
            put("error", if (task.isNull("error")) null else task.optString("error"))
            put("updated_at", nowIso())
        }
        writableDatabase.insertWithOnConflict("downloads", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun listDownloads(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery("SELECT * FROM downloads ORDER BY updated_at DESC LIMIT 20", null).use { c ->
            while (c.moveToNext()) {
                arr.put(JSONObject().apply {
                    put("id", c.getString(c.getColumnIndexOrThrow("id")))
                    put("modelId", c.getString(c.getColumnIndexOrThrow("model_id")))
                    put("modelName", c.getString(c.getColumnIndexOrThrow("model_name")))
                    put("quant", c.getString(c.getColumnIndexOrThrow("quant")))
                    put("filename", c.getString(c.getColumnIndexOrThrow("filename")))
                    put("status", c.getString(c.getColumnIndexOrThrow("status")))
                    put("bytesDownloaded", c.getLong(c.getColumnIndexOrThrow("bytes_downloaded")))
                    put("totalBytes", c.getLong(c.getColumnIndexOrThrow("total_bytes")))
                    put("speedMbps", c.getDouble(c.getColumnIndexOrThrow("speed_mbps")))
                    put("etaSeconds", c.getDouble(c.getColumnIndexOrThrow("eta_seconds")))
                    put("sha256Verified", c.getInt(c.getColumnIndexOrThrow("sha256_verified")) == 1)
                    val err = c.getString(c.getColumnIndexOrThrow("error"))
                    if (err != null) put("error", err)
                })
            }
        }
        return arr
    }

    fun listPersonas(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery("SELECT * FROM personas ORDER BY created_at ASC", null).use { c ->
            while (c.moveToNext()) {
                arr.put(JSONObject().apply {
                    put("id", c.getString(c.getColumnIndexOrThrow("id")))
                    put("name", c.getString(c.getColumnIndexOrThrow("name")))
                    put("category", c.getString(c.getColumnIndexOrThrow("category")))
                    put("description", c.getString(c.getColumnIndexOrThrow("description")))
                    put("systemPrompt", c.getString(c.getColumnIndexOrThrow("system_prompt")))
                    put("defaultPreset", c.getString(c.getColumnIndexOrThrow("default_preset")))
                    put("createdAt", c.getString(c.getColumnIndexOrThrow("created_at")))
                })
            }
        }
        return arr
    }

    fun createPersona(input: JSONObject): JSONObject {
        val id = "persona-${UUID.randomUUID().toString().take(8)}"
        val now = nowIso()
        val cv = ContentValues().apply {
            put("id", id)
            put("name", input.getString("name"))
            put("category", input.optString("category", "Custom"))
            put("description", input.optString("description", ""))
            put("system_prompt", input.getString("systemPrompt"))
            put("default_preset", input.optString("defaultPreset", "balanced"))
            put("created_at", now)
        }
        writableDatabase.insertOrThrow("personas", null, cv)
        return JSONObject(input.toString()).apply {
            put("id", id)
            put("createdAt", now)
        }
    }

    fun deletePersona(id: String) {
        writableDatabase.delete("personas", "id = ?", arrayOf(id))
    }

    fun listBenchmarks(): JSONArray {
        val arr = JSONArray()
        readableDatabase.rawQuery("SELECT * FROM benchmarks ORDER BY created_at DESC LIMIT 30", null).use { c ->
            while (c.moveToNext()) {
                arr.put(JSONObject().apply {
                    put("id", c.getString(c.getColumnIndexOrThrow("id")))
                    put("modelId", c.getString(c.getColumnIndexOrThrow("model_id")))
                    put("modelName", c.getString(c.getColumnIndexOrThrow("model_name")))
                    put("quant", c.getString(c.getColumnIndexOrThrow("quant")))
                    put("backend", c.getString(c.getColumnIndexOrThrow("backend")))
                    put("nGpuLayers", c.getInt(c.getColumnIndexOrThrow("n_gpu_layers")))
                    put("kvCacheType", c.getString(c.getColumnIndexOrThrow("kv_cache_type")))
                    put("flashAttention", c.getInt(c.getColumnIndexOrThrow("flash_attention")) == 1)
                    put("promptTokPerSec", c.getDouble(c.getColumnIndexOrThrow("prompt_tok_per_sec")))
                    put("decodeTokPerSec", c.getDouble(c.getColumnIndexOrThrow("decode_tok_per_sec")))
                    put("ttftMs", c.getInt(c.getColumnIndexOrThrow("ttft_ms")))
                    put("peakRamMb", c.getInt(c.getColumnIndexOrThrow("peak_ram_mb")))
                    put("endTempC", c.getDouble(c.getColumnIndexOrThrow("end_temp_c")))
                    put("createdAt", c.getString(c.getColumnIndexOrThrow("created_at")))
                })
            }
        }
        return arr
    }

    fun insertBenchmark(b: JSONObject): JSONObject {
        val cv = ContentValues().apply {
            put("id", b.getString("id"))
            put("model_id", b.getString("modelId"))
            put("model_name", b.getString("modelName"))
            put("quant", b.getString("quant"))
            put("backend", b.getString("backend"))
            put("n_gpu_layers", b.getInt("nGpuLayers"))
            put("kv_cache_type", b.getString("kvCacheType"))
            put("flash_attention", if (b.getBoolean("flashAttention")) 1 else 0)
            put("prompt_tok_per_sec", b.getDouble("promptTokPerSec"))
            put("decode_tok_per_sec", b.getDouble("decodeTokPerSec"))
            put("ttft_ms", b.getInt("ttftMs"))
            put("peak_ram_mb", b.getInt("peakRamMb"))
            put("end_temp_c", b.getDouble("endTempC"))
            put("created_at", b.getString("createdAt"))
        }
        writableDatabase.insertOrThrow("benchmarks", null, cv)
        return b
    }

    private fun readConversationRow(c: android.database.Cursor): JSONObject {
        val obj = JSONObject().apply {
            put("id", c.getString(c.getColumnIndexOrThrow("id")))
            put("title", c.getString(c.getColumnIndexOrThrow("title")))
            put("folder", c.getString(c.getColumnIndexOrThrow("folder")))
            put("pinned", c.getInt(c.getColumnIndexOrThrow("pinned")) == 1)
            val mIdx = c.getColumnIndexOrThrow("model_id")
            put("modelId", if (c.isNull(mIdx)) JSONObject.NULL else c.getString(mIdx))
            val pIdx = c.getColumnIndexOrThrow("persona_id")
            put("personaId", if (c.isNull(pIdx)) JSONObject.NULL else c.getString(pIdx))
            put("systemPrompt", c.getString(c.getColumnIndexOrThrow("system_prompt")))
            put("params", JSONObject(c.getString(c.getColumnIndexOrThrow("params_json"))))
            put("createdAt", c.getString(c.getColumnIndexOrThrow("created_at")))
            put("updatedAt", c.getString(c.getColumnIndexOrThrow("updated_at")))
        }
        val mcIdx = c.getColumnIndex("message_count")
        if (mcIdx >= 0) obj.put("messageCount", c.getInt(mcIdx))
        val snIdx = c.getColumnIndex("snippet")
        if (snIdx >= 0 && !c.isNull(snIdx)) obj.put("snippet", c.getString(snIdx))
        return obj
    }

    private fun readRawMessage(c: android.database.Cursor): JSONObject {
        val pIdx = c.getColumnIndexOrThrow("parent_id")
        val tIdx = c.getColumnIndexOrThrow("thinking_content")
        val mnIdx = c.getColumnIndexOrThrow("model_name")
        return JSONObject().apply {
            put("id", c.getString(c.getColumnIndexOrThrow("id")))
            put("conversationId", c.getString(c.getColumnIndexOrThrow("conversation_id")))
            put("parentId", if (c.isNull(pIdx)) JSONObject.NULL else c.getString(pIdx))
            put("role", c.getString(c.getColumnIndexOrThrow("role")))
            put("content", c.getString(c.getColumnIndexOrThrow("content")))
            put("thinkingContent", if (c.isNull(tIdx)) JSONObject.NULL else c.getString(tIdx))
            put("thinkingMs", c.getInt(c.getColumnIndexOrThrow("thinking_ms")))
            put("attachments", JSONArray(c.getString(c.getColumnIndexOrThrow("attachments_json"))))
            put("tokensPrompt", c.getInt(c.getColumnIndexOrThrow("tokens_prompt")))
            put("tokensGenerated", c.getInt(c.getColumnIndexOrThrow("tokens_generated")))
            put("tokPerSec", c.getDouble(c.getColumnIndexOrThrow("tok_per_sec")))
            put("prefillTokPerSec", c.getDouble(c.getColumnIndexOrThrow("prefill_tok_per_sec")))
            put("ttftMs", c.getInt(c.getColumnIndexOrThrow("ttft_ms")))
            put("modelName", if (c.isNull(mnIdx)) JSONObject.NULL else c.getString(mnIdx))
            put("createdAt", c.getString(c.getColumnIndexOrThrow("created_at")))
            put("branchIndex", 0)
            put("siblingCount", 1)
            put("siblingIds", JSONArray().apply { put(c.getString(c.getColumnIndexOrThrow("id"))) })
        }
    }
}
