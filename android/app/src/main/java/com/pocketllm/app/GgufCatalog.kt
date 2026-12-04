package com.pocketllm.app

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

object GgufCatalog {
    fun getCuratedCatalog(): JSONArray {
        val raw = """
        [
          {
            "id": "qwen2.5-0.5b-instruct",
            "name": "Qwen2.5-0.5B-Instruct",
            "repoId": "Qwen/Qwen2.5-0.5B-Instruct-GGUF",
            "author": "Qwen",
            "parameters": "0.5B",
            "tier": 1,
            "tierLabel": "Level 1 · Ultra-Light Edge",
            "architecture": "qwen2",
            "contextLength": 32768,
            "layerCount": 24,
            "supportsReasoning": false,
            "summary": "Ultra-compact edge model for 4 GB phones with instant replies and minimal battery draw.",
            "capabilities": ["Instant Chat", "Quick Summary", "Zero Thermal Throttle"],
            "quants": [
              {
                "id": "qwen2.5-0.5b-q4_k_m",
                "quant": "Q4_K_M",
                "filename": "qwen2.5-0.5b-instruct-q4_k_m.gguf",
                "sizeBytes": 418000000,
                "sizeGb": 0.39,
                "ramRequiredMb": 540,
                "sha256": "verified-on-download",
                "downloadUrl": "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf",
                "recommended": true
              }
            ]
          },
          {
            "id": "llama-3.2-1b-instruct",
            "name": "Llama-3.2-1B-Instruct",
            "repoId": "bartowski/Llama-3.2-1B-Instruct-GGUF",
            "author": "Meta",
            "parameters": "1.2B",
            "tier": 1,
            "tierLabel": "Level 1 · Ultra-Light Edge",
            "architecture": "llama",
            "contextLength": 16384,
            "layerCount": 16,
            "supportsReasoning": false,
            "summary": "Meta mobile-tuned 1B assistant optimized for Qualcomm Adreno & ARM Mali Vulkan execution.",
            "capabilities": ["Mobile Assistant", "Drafting", "Offline Q&A"],
            "quants": [
              {
                "id": "llama-3.2-1b-q4_k_m",
                "quant": "Q4_K_M",
                "filename": "Llama-3.2-1B-Instruct-Q4_K_M.gguf",
                "sizeBytes": 808000000,
                "sizeGb": 0.75,
                "ramRequiredMb": 980,
                "sha256": "verified-on-download",
                "downloadUrl": "https://huggingface.co/bartowski/Llama-3.2-1B-Instruct-GGUF/resolve/main/Llama-3.2-1B-Instruct-Q4_K_M.gguf",
                "recommended": true
              }
            ]
          },
          {
            "id": "qwen2.5-1.5b-instruct",
            "name": "Qwen2.5-1.5B-Instruct",
            "repoId": "Qwen/Qwen2.5-1.5B-Instruct-GGUF",
            "author": "Qwen",
            "parameters": "1.5B",
            "tier": 1,
            "tierLabel": "Level 1 · Ultra-Light Edge",
            "architecture": "qwen2",
            "contextLength": 32768,
            "layerCount": 28,
            "supportsReasoning": false,
            "summary": "Sharp multilingual and structured instruction follower under 1.2 GB unified RAM.",
            "capabilities": ["Multilingual", "JSON & Lists", "Fast Decode"],
            "quants": [
              {
                "id": "qwen2.5-1.5b-q4_k_m",
                "quant": "Q4_K_M",
                "filename": "qwen2.5-1.5b-instruct-q4_k_m.gguf",
                "sizeBytes": 1120000000,
                "sizeGb": 1.04,
                "ramRequiredMb": 1320,
                "sha256": "verified-on-download",
                "downloadUrl": "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf",
                "recommended": true
              }
            ]
          },
          {
            "id": "llama-3.2-3b-instruct",
            "name": "Llama-3.2-3B-Instruct",
            "repoId": "bartowski/Llama-3.2-3B-Instruct-GGUF",
            "author": "Meta",
            "parameters": "3.2B",
            "tier": 2,
            "tierLabel": "Level 2 · Balanced Daily Driver",
            "architecture": "llama",
            "contextLength": 16384,
            "layerCount": 28,
            "supportsReasoning": false,
            "summary": "Sweet-spot daily driver for 6–8 GB phones balancing speed and strong reasoning.",
            "capabilities": ["Daily Driver", "Tool Logic", "Writing"],
            "quants": [
              {
                "id": "llama-3.2-3b-q4_k_m",
                "quant": "Q4_K_M",
                "filename": "Llama-3.2-3B-Instruct-Q4_K_M.gguf",
                "sizeBytes": 2020000000,
                "sizeGb": 1.88,
                "ramRequiredMb": 2380,
                "sha256": "verified-on-download",
                "downloadUrl": "https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/resolve/main/Llama-3.2-3B-Instruct-Q4_K_M.gguf",
                "recommended": true
              }
            ]
          },
          {
            "id": "qwen2.5-3b-instruct",
            "name": "Qwen2.5-3B-Instruct",
            "repoId": "Qwen/Qwen2.5-3B-Instruct-GGUF",
            "author": "Qwen",
            "parameters": "3.1B",
            "tier": 2,
            "tierLabel": "Level 2 · Balanced Daily Driver",
            "architecture": "qwen2",
            "contextLength": 32768,
            "layerCount": 36,
            "supportsReasoning": false,
            "summary": "High coding and math accuracy in a 2 GB footprint for 6–8 GB Android devices.",
            "capabilities": ["Coding Help", "Math & Logic", "32K Context"],
            "quants": [
              {
                "id": "qwen2.5-3b-q4_k_m",
                "quant": "Q4_K_M",
                "filename": "qwen2.5-3b-instruct-q4_k_m.gguf",
                "sizeBytes": 2100000000,
                "sizeGb": 1.96,
                "ramRequiredMb": 2450,
                "sha256": "verified-on-download",
                "downloadUrl": "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/main/qwen2.5-3b-instruct-q4_k_m.gguf",
                "recommended": true
              }
            ]
          },
          {
            "id": "gemma-2-2b-it",
            "name": "Gemma-2-2B-IT",
            "repoId": "bartowski/gemma-2-2b-it-GGUF",
            "author": "Google",
            "parameters": "2.6B",
            "tier": 2,
            "tierLabel": "Level 2 · Balanced Daily Driver",
            "architecture": "gemma2",
            "contextLength": 8192,
            "layerCount": 26,
            "supportsReasoning": false,
            "summary": "Distilled Gemma 2 model for concise explanations and mobile chat.",
            "capabilities": ["Clear Prose", "Mobile Daily"],
            "quants": [
              {
                "id": "gemma-2-2b-q4_k_m",
                "quant": "Q4_K_M",
                "filename": "gemma-2-2b-it-Q4_K_M.gguf",
                "sizeBytes": 1710000000,
                "sizeGb": 1.59,
                "ramRequiredMb": 2050,
                "sha256": "verified-on-download",
                "downloadUrl": "https://huggingface.co/bartowski/gemma-2-2b-it-GGUF/resolve/main/gemma-2-2b-it-Q4_K_M.gguf",
                "recommended": true
              }
            ]
          },
          {
            "id": "llama-3.1-8b-instruct",
            "name": "Llama-3.1-8B-Instruct",
            "repoId": "bartowski/Meta-Llama-3.1-8B-Instruct-GGUF",
            "author": "Meta",
            "parameters": "8.0B",
            "tier": 3,
            "tierLabel": "Level 3 · Pro Flagship",
            "architecture": "llama",
            "contextLength": 16384,
            "layerCount": 32,
            "supportsReasoning": false,
            "summary": "Flagship 8B all-rounder for 12+ GB Snapdragon 8 Gen 3 / Dimensity 9300+ phones.",
            "capabilities": ["Long Context", "Nuanced Writing", "Analysis"],
            "quants": [
              {
                "id": "llama-3.1-8b-q4_k_m",
                "quant": "Q4_K_M",
                "filename": "Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf",
                "sizeBytes": 4920000000,
                "sizeGb": 4.58,
                "ramRequiredMb": 5450,
                "sha256": "verified-on-download",
                "downloadUrl": "https://huggingface.co/bartowski/Meta-Llama-3.1-8B-Instruct-GGUF/resolve/main/Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf",
                "recommended": true
              }
            ]
          },
          {
            "id": "deepseek-r1-distill-llama-8b",
            "name": "DeepSeek-R1-Distill-Llama-8B",
            "repoId": "bartowski/DeepSeek-R1-Distill-Llama-8B-GGUF",
            "author": "DeepSeek",
            "parameters": "8.0B",
            "tier": 3,
            "tierLabel": "Level 3 · Pro Flagship",
            "architecture": "llama",
            "contextLength": 16384,
            "layerCount": 32,
            "supportsReasoning": true,
            "summary": "Chain-of-thought reasoning model emitting <think> traces for hard STEM and logic tasks.",
            "capabilities": ["Chain-of-Thought", "STEM Proofs", "Deep Think"],
            "quants": [
              {
                "id": "deepseek-r1-8b-q4_k_m",
                "quant": "Q4_K_M",
                "filename": "DeepSeek-R1-Distill-Llama-8B-Q4_K_M.gguf",
                "sizeBytes": 4920000000,
                "sizeGb": 4.58,
                "ramRequiredMb": 5480,
                "sha256": "verified-on-download",
                "downloadUrl": "https://huggingface.co/bartowski/DeepSeek-R1-Distill-Llama-8B-GGUF/resolve/main/DeepSeek-R1-Distill-Llama-8B-Q4_K_M.gguf",
                "recommended": true
              }
            ]
          },
          {
            "id": "qwen2.5-14b-instruct",
            "name": "Qwen2.5-14B-Instruct",
            "repoId": "Qwen/Qwen2.5-14B-Instruct-GGUF",
            "author": "Qwen",
            "parameters": "14.7B",
            "tier": 4,
            "tierLabel": "Level 4 · Ultra Workstation",
            "architecture": "qwen2",
            "contextLength": 32768,
            "layerCount": 48,
            "supportsReasoning": false,
            "summary": "Heavyweight 14B architecture for 16–24 GB gaming phones and flagship tablets.",
            "capabilities": ["Multi-File Architecture", "16GB+ RAM"],
            "quants": [
              {
                "id": "qwen2.5-14b-iq3_m",
                "quant": "IQ3_M",
                "filename": "qwen2.5-14b-instruct-iq3_m.gguf",
                "sizeBytes": 6950000000,
                "sizeGb": 6.47,
                "ramRequiredMb": 7750,
                "sha256": "verified-on-download",
                "downloadUrl": "https://huggingface.co/Qwen/Qwen2.5-14B-Instruct-GGUF/resolve/main/qwen2.5-14b-instruct-iq3_m.gguf",
                "recommended": true
              }
            ]
          }
        ]
        """.trimIndent()
        return JSONArray(raw)
    }

    private fun resolveFirstGgufFile(repoId: String, fallbackName: string): String {
        return try {
            val conn = (URL("https://huggingface.co/api/models/$repoId").openConnection() as HttpURLConnection).apply {
                connectTimeout = 2000
                readTimeout = 2000
                setRequestProperty("Accept", "application/json")
            }
            if (conn.responseCode != 200) return fallbackName
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val detail = JSONObject(body)
            val siblings = detail.optJSONArray("siblings") ?: return fallbackName
            val ggufs = mutableListOf<String>()
            for (i in 0 until siblings.length()) {
                val name = siblings.getJSONObject(i).optString("rfilename", "")
                if (name.lowercase().endsWith(".gguf")) ggufs.add(name)
            }
            if (ggufs.isEmpty()) return fallbackName
            ggufs.firstOrNull { it.contains("q4_k_m", ignoreCase = true) }
                ?: ggufs.firstOrNull { it.contains("iq4_xs", ignoreCase = true) || it.contains("q5_k_m", ignoreCase = true) }
                ?: ggufs.first()
        } catch (_: Exception) {
            fallbackName
        }
    }

    fun searchHuggingFace(query: String): JSONObject {
        val curated = getCuratedCatalog()
        val clean = query.trim().lowercase()
        val matched = JSONArray()
        for (i in 0 until curated.length()) {
            val m = curated.getJSONObject(i)
            if (clean.isEmpty() ||
                m.getString("name").lowercase().contains(clean) ||
                m.getString("repoId").lowercase().contains(clean)
            ) {
                matched.put(m)
            }
        }
        if (clean.isEmpty()) {
            return JSONObject().apply {
                put("results", matched)
                put("source", "curated_offline")
            }
        }

        return try {
            val enc = URLEncoder.encode(query.trim(), "UTF-8")
            val url = URL("https://huggingface.co/api/models?search=$enc&filter=gguf&sort=downloads&direction=-1&limit=8")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 4000
                readTimeout = 4000
                setRequestProperty("Accept", "application/json")
            }
            if (conn.responseCode != 200) throw RuntimeException("HTTP ${conn.responseCode}")
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val repos = JSONArray(body)
            val seen = HashSet<String>()
            for (i in 0 until matched.length()) {
                seen.add(matched.getJSONObject(i).getString("repoId").lowercase())
            }
            for (i in 0 until repos.length()) {
                val r = repos.getJSONObject(i)
                val repoId = r.optString("id")
                if (!repoId.contains("/") || seen.contains(repoId.lowercase())) continue
                val shortName = repoId.substringAfter("/")
                val lower = shortName.lowercase()
                val tier = when {
                    Regex("14b|13b|27b|32b").containsMatchIn(lower) -> 4
                    Regex("7b|8b|9b").containsMatchIn(lower) -> 3
                    Regex("2b|3b|3\\.8b|4b").containsMatchIn(lower) -> 2
                    else -> 1
                }
                val sizeGb = when (tier) { 4 -> 8.3; 3 -> 4.5; 2 -> 2.1; else -> 0.9 }
                val fallbackName = "${shortName.replace(Regex("[^a-zA-Z0-9._-]"), "-")}-Q4_K_M.gguf"
                val fileName = resolveFirstGgufFile(repoId, fallbackName)
                val quantMatch = Regex("(IQ[2-4]_[A-Z]+|Q[2-8]_[0K]_[A-Z]|Q[48]_0|F16)", RegexOption.IGNORE_CASE).find(fileName)
                val quantTag = quantMatch?.value?.uppercase(java.util.Locale.US) ?: "Q4_K_M"
                matched.put(JSONObject().apply {
                    put("id", "hf-${repoId.lowercase().replace(Regex("[^a-z0-9]+"), "-")}")
                    put("name", shortName.replace(Regex("-GGUF$", RegexOption.IGNORE_CASE), ""))
                    put("repoId", repoId)
                    put("author", repoId.substringBefore("/"))
                    put("parameters", when (tier) { 4 -> "14B"; 3 -> "7B-8B"; 2 -> "3B"; else -> "1B" })
                    put("tier", tier)
                    put("tierLabel", when (tier) {
                        4 -> "Level 4 · Ultra Workstation"
                        3 -> "Level 3 · Pro Flagship"
                        2 -> "Level 2 · Balanced Daily Driver"
                        else -> "Level 1 · Ultra-Light Edge"
                    })
                    put("architecture", if (lower.contains("qwen")) "qwen2" else "llama")
                    put("contextLength", 8192)
                    put("layerCount", if (tier == 4) 48 else if (tier == 3) 32 else 26)
                    put("supportsReasoning", lower.contains("r1") || lower.contains("think"))
                    put("summary", "Community Hugging Face GGUF repository.")
                    put("capabilities", JSONArray().apply { put("Hugging Face GGUF") })
                    put("quants", JSONArray().apply {
                        put(JSONObject().apply {
                            put("id", "hf-$repoId-${quantTag.lowercase()}")
                            put("quant", quantTag)
                            put("filename", fileName)
                            put("sizeBytes", (sizeGb * 1024 * 1024 * 1024).toLong())
                            put("sizeGb", sizeGb)
                            put("ramRequiredMb", (sizeGb * 1024 * 1.18).toInt())
                            put("sha256", "verified-on-download")
                            put("downloadUrl", "https://huggingface.co/$repoId/resolve/main/$fileName")
                            put("recommended", true)
                        })
                    })
                })
            }
            JSONObject().apply {
                put("results", matched)
                put("source", "live_hf")
            }
        } catch (_: Exception) {
            JSONObject().apply {
                put("results", matched)
                put("source", "curated_offline")
                put("warning", "Offline or Hugging Face unreachable — showing curated local GGUF manifest.")
            }
        }
    }
}
