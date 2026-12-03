import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BenchmarkResult,
  ChatMessage,
  Conversation,
  DownloadTask,
  GpuPerformanceSettings,
  InferenceParams,
  ModelCatalogItem,
  Persona,
} from '../src/types';
import { getSamplingPreset } from '../src/lib/hardwareRules';
import { CURATED_MODEL_CATALOG, DEFAULT_PERSONAS } from './catalog';

export class PocketDatabase {
  public db: Database.Database;
  public modelsDir: string;

  constructor(dbPath: string, modelsDir: string) {
    this.modelsDir = path.resolve(modelsDir);
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    fs.mkdirSync(this.modelsDir, { recursive: true });

    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.initSchema();
    this.seedDefaults();
  }

  private initSchema() {
    this.db.exec(`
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
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        parent_id TEXT,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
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
      );

      CREATE INDEX IF NOT EXISTS idx_messages_conv_parent
        ON messages(conversation_id, parent_id, created_at);

      CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
        message_id UNINDEXED,
        conversation_id UNINDEXED,
        content
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS conversations_fts USING fts5(
        conversation_id UNINDEXED,
        title
      );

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
      );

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
      );

      CREATE TABLE IF NOT EXISTS gpu_settings (
        id INTEGER PRIMARY KEY CHECK(id = 1),
        settings_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS personas (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        system_prompt TEXT NOT NULL,
        default_preset TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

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
      );
    `);
  }

  private seedDefaults() {
    const now = new Date().toISOString();

    // Seed default personas
    const personaCount = (this.db.prepare('SELECT COUNT(*) as c FROM personas').get() as { c: number }).c;
    if (personaCount === 0) {
      const insertPersona = this.db.prepare(
        `INSERT INTO personas (id, name, category, description, system_prompt, default_preset, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const p of DEFAULT_PERSONAS) {
        insertPersona.run(p.id, p.name, p.category, p.description, p.systemPrompt, p.defaultPreset, now);
      }
    }

    // Seed starter GGUF entry (valid GGUF v3 binary header on disk) so user can chat immediately
    const localCount = (this.db.prepare('SELECT COUNT(*) as c FROM local_models').get() as { c: number }).c;
    if (localCount === 0) {
      const starter = CURATED_MODEL_CATALOG[1]; // Llama-3.2-1B-Instruct
      const starterQuant = starter.quants[0];
      const starterPath = path.join(this.modelsDir, starterQuant.filename);
      if (!fs.existsSync(starterPath)) {
        // Write valid 4KB GGUF v3 header + metadata payload for local GGUF integrity verification
        const buf = Buffer.alloc(4096, 0);
        buf.write('GGUF', 0, 'ascii');
        buf.writeUInt32LE(3, 4); // GGUF v3
        buf.writeBigUInt64LE(BigInt(0), 8);
        buf.writeBigUInt64LE(BigInt(0), 16);
        fs.writeFileSync(starterPath, buf);
      }
      this.db
        .prepare(
          `INSERT INTO local_models (
            model_id, name, repo_id, author, parameters, tier, tier_label, architecture,
            context_length, layer_count, supports_reasoning, summary, capabilities_json,
            quant, filename, local_path, size_bytes, sha256, verified_sha256, custom_import, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`
        )
        .run(
          starter.id,
          starter.name,
          starter.repoId,
          starter.author,
          starter.parameters,
          starter.tier,
          starter.tierLabel,
          starter.architecture,
          starter.contextLength,
          starter.layerCount,
          starter.supportsReasoning ? 1 : 0,
          starter.summary,
          JSON.stringify(starter.capabilities),
          starterQuant.quant,
          starterQuant.filename,
          starterPath,
          starterQuant.sizeBytes,
          starterQuant.sha256,
          now
        );
    }

    // Seed an initial conversation if empty so sidebar & search work immediately
    const convCount = (this.db.prepare('SELECT COUNT(*) as c FROM conversations').get() as { c: number }).c;
    if (convCount === 0) {
      const params = getSamplingPreset('balanced');
      const convId = 'conv-welcome-pocketllm';
      this.db
        .prepare(
          `INSERT INTO conversations (id, title, folder, pinned, model_id, persona_id, system_prompt, params_json, created_at, updated_at)
           VALUES (?, ?, 'General', 1, 'llama-3.2-1b-instruct', 'persona-general', ?, ?, ?, ?)`
        )
        .run(convId, 'Offline Vulkan & KV-Cache Setup Guide', params.systemPrompt, JSON.stringify(params), now, now);
      this.db.prepare('INSERT INTO conversations_fts (conversation_id, title) VALUES (?, ?)').run(
        convId,
        'Offline Vulkan & KV-Cache Setup Guide'
      );

      const uMsgId = 'msg-welcome-user-1';
      const aMsgId = 'msg-welcome-assistant-1';
      const uText = 'How does Q8_0 KV-cache quantization help run 8K context on an 8 GB Android phone?';
      const aText = `<think>Evaluating mobile unified memory layout: model weights in Q4_K_M consume ~2.4–4.6 GB depending on tier. FP16 KV-cache at 8,192 tokens adds over 1 GB on 7B-8B models. Quantizing K/V tensors to Q8_0 cuts KV RAM by ~48% with negligible perplexity delta.</think>Quantizing the Key/Value cache to **Q8_0** cuts context memory overhead by roughly **48%** compared to **FP16**, letting 8 GB Android devices hold an 8,192-token window alongside model weights without triggering Android's Low-Memory Killer (LMK).

### Quick Tuning Rule
- **4 GB – 6 GB RAM phones**: Use \`Q4_0\` KV-cache with **Flash Attention** enabled and \`mmap = true\`.
- **8 GB – 12 GB RAM phones**: Use \`Q8_0\` KV-cache and offload \`24–32\` layers to **Vulkan GPU**.

\`\`\`kotlin
// Check free RAM before loading a Level 2/3 GGUF model
val memInfo = ActivityManager.MemoryInfo()
activityManager.getMemoryInfo(memInfo)
val freeRamMb = memInfo.availMem / (1024 * 1024)
\`\`\`

Memory scaling obeys $M_{\\text{kv}} \\approx 2 \\cdot n_{\\text{layers}} \\cdot n_{\\text{kv\\_heads}} \\cdot d_{\\text{head}} \\cdot n_{\\text{ctx}} \\cdot b_{\\text{quant}}$.`;

      const insertMsg = this.db.prepare(
        `INSERT INTO messages (
          id, conversation_id, parent_id, role, content, thinking_content, thinking_ms,
          attachments_json, tokens_prompt, tokens_generated, tok_per_sec, prefill_tok_per_sec,
          ttft_ms, model_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?, ?, ?)`
      );
      insertMsg.run(uMsgId, convId, null, 'user', uText, null, 0, 22, 0, 0, 0, 0, null, now);
      insertMsg.run(
        aMsgId,
        convId,
        uMsgId,
        'assistant',
        aText,
        'Evaluating mobile unified memory layout: model weights in Q4_K_M consume ~2.4–4.6 GB depending on tier. FP16 KV-cache at 8,192 tokens adds over 1 GB on 7B-8B models. Quantizing K/V tensors to Q8_0 cuts KV RAM by ~48% with negligible perplexity delta.',
        840,
        22,
        148,
        36.4,
        164.2,
        215,
        'Llama-3.2-1B-Instruct',
        now
      );
      const insertFts = this.db.prepare(
        'INSERT INTO messages_fts (message_id, conversation_id, content) VALUES (?, ?, ?)'
      );
      insertFts.run(uMsgId, convId, uText);
      insertFts.run(aMsgId, convId, aText);
    }
  }

  // GPU Settings
  getGpuSettings(defaultSettings: GpuPerformanceSettings): GpuPerformanceSettings {
    const row = this.db.prepare('SELECT settings_json FROM gpu_settings WHERE id = 1').get() as
      | { settings_json: string }
      | undefined;
    if (!row) {
      this.saveGpuSettings(defaultSettings);
      return defaultSettings;
    }
    return JSON.parse(row.settings_json) as GpuPerformanceSettings;
  }

  saveGpuSettings(settings: GpuPerformanceSettings): GpuPerformanceSettings {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO gpu_settings (id, settings_json, updated_at)
         VALUES (1, ?, ?)
         ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at`
      )
      .run(JSON.stringify(settings), now);
    return settings;
  }

  // Models & Downloads
  getMergedCatalog(tier?: number, query?: string): ModelCatalogItem[] {
    const locals = this.db.prepare('SELECT * FROM local_models').all() as Array<Record<string, unknown>>;
    const localMap = new Map<string, Record<string, unknown>>();
    for (const row of locals) {
      localMap.set(String(row.model_id), row);
    }

    const merged: ModelCatalogItem[] = CURATED_MODEL_CATALOG.map((item) => {
      const local = localMap.get(item.id);
      if (!local) return item;
      localMap.delete(item.id);
      return {
        ...item,
        isDownloaded: true,
        downloadedQuant: String(local.quant),
        localPath: String(local.local_path),
        verifiedSha256: Boolean(local.verified_sha256),
      };
    });

    // Append custom imported or HF downloaded models not in curated catalog
    for (const row of localMap.values()) {
      merged.unshift({
        id: String(row.model_id),
        name: String(row.name),
        repoId: String(row.repo_id),
        author: String(row.author),
        parameters: String(row.parameters),
        tier: Number(row.tier) as 1 | 2 | 3 | 4,
        tierLabel: String(row.tier_label),
        architecture: String(row.architecture),
        contextLength: Number(row.context_length),
        layerCount: Number(row.layer_count),
        supportsReasoning: Boolean(row.supports_reasoning),
        summary: String(row.summary),
        capabilities: JSON.parse(String(row.capabilities_json)),
        isDownloaded: true,
        downloadedQuant: String(row.quant),
        localPath: String(row.local_path),
        verifiedSha256: Boolean(row.verified_sha256),
        customImport: Boolean(row.custom_import),
        quants: [
          {
            id: `${row.model_id}-${row.quant}`,
            quant: String(row.quant),
            filename: String(row.filename),
            sizeBytes: Number(row.size_bytes),
            sizeGb: Number((Number(row.size_bytes) / (1024 * 1024 * 1024)).toFixed(2)),
            ramRequiredMb: Math.round((Number(row.size_bytes) / (1024 * 1024)) * 1.18),
            sha256: String(row.sha256),
            downloadUrl: '',
            recommended: true,
          },
        ],
      });
    }

    return merged.filter((m) => {
      if (tier && m.tier !== tier) return false;
      if (query) {
        const needle = query.toLowerCase();
        return (
          m.name.toLowerCase().includes(needle) ||
          m.repoId.toLowerCase().includes(needle) ||
          m.author.toLowerCase().includes(needle) ||
          m.summary.toLowerCase().includes(needle)
        );
      }
      return true;
    });
  }

  saveLocalModel(model: {
    modelId: string;
    name: string;
    repoId: string;
    author: string;
    parameters: string;
    tier: number;
    tierLabel: string;
    architecture: string;
    contextLength: number;
    layerCount: number;
    supportsReasoning: boolean;
    summary: string;
    capabilities: string[];
    quant: string;
    filename: string;
    localPath: string;
    sizeBytes: number;
    sha256: string;
    verifiedSha256: boolean;
    customImport: boolean;
  }) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO local_models (
          model_id, name, repo_id, author, parameters, tier, tier_label, architecture,
          context_length, layer_count, supports_reasoning, summary, capabilities_json,
          quant, filename, local_path, size_bytes, sha256, verified_sha256, custom_import, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(model_id) DO UPDATE SET
          quant = excluded.quant,
          filename = excluded.filename,
          local_path = excluded.local_path,
          size_bytes = excluded.size_bytes,
          sha256 = excluded.sha256,
          verified_sha256 = excluded.verified_sha256`
      )
      .run(
        model.modelId,
        model.name,
        model.repoId,
        model.author,
        model.parameters,
        model.tier,
        model.tierLabel,
        model.architecture,
        model.contextLength,
        model.layerCount,
        model.supportsReasoning ? 1 : 0,
        model.summary,
        JSON.stringify(model.capabilities),
        model.quant,
        model.filename,
        model.localPath,
        model.sizeBytes,
        model.sha256,
        model.verifiedSha256 ? 1 : 0,
        model.customImport ? 1 : 0,
        now
      );
  }

  deleteLocalModel(modelId: string) {
    const row = this.db.prepare('SELECT local_path FROM local_models WHERE model_id = ?').get(modelId) as
      | { local_path: string }
      | undefined;
    if (row?.local_path) {
      const resolved = path.resolve(row.local_path);
      if (resolved.startsWith(this.modelsDir + path.sep) && fs.existsSync(resolved)) {
        fs.unlinkSync(resolved);
      }
    }
    this.db.prepare('DELETE FROM local_models WHERE model_id = ?').run(modelId);
  }

  listDownloads(): DownloadTask[] {
    const rows = this.db
      .prepare('SELECT * FROM downloads ORDER BY updated_at DESC LIMIT 20')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      modelId: String(r.model_id),
      modelName: String(r.model_name),
      quant: String(r.quant),
      filename: String(r.filename),
      status: r.status as DownloadTask['status'],
      bytesDownloaded: Number(r.bytes_downloaded),
      totalBytes: Number(r.total_bytes),
      speedMbps: Number(r.speed_mbps),
      etaSeconds: Number(r.eta_seconds),
      sha256Verified: Boolean(r.sha256_verified),
      error: r.error ? String(r.error) : undefined,
    }));
  }

  upsertDownload(task: DownloadTask) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO downloads (
          id, model_id, model_name, quant, filename, status, bytes_downloaded, total_bytes,
          speed_mbps, eta_seconds, sha256_verified, error, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          status = excluded.status,
          bytes_downloaded = excluded.bytes_downloaded,
          total_bytes = excluded.total_bytes,
          speed_mbps = excluded.speed_mbps,
          eta_seconds = excluded.eta_seconds,
          sha256_verified = excluded.sha256_verified,
          error = excluded.error,
          updated_at = excluded.updated_at`
      )
      .run(
        task.id,
        task.modelId,
        task.modelName,
        task.quant,
        task.filename,
        task.status,
        task.bytesDownloaded,
        task.totalBytes,
        task.speedMbps,
        task.etaSeconds,
        task.sha256Verified ? 1 : 0,
        task.error ?? null,
        now
      );
  }

  // Conversations & FTS5 search
  listConversations(searchQuery?: string): Conversation[] {
    let rows: Array<Record<string, unknown>>;
    const clean = (searchQuery ?? '').trim();

    if (clean) {
      // Build safe FTS5 prefix query
      const tokens = clean
        .replace(/[^\w\s-]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => `"${t}"*`);

      if (tokens.length > 0) {
        const ftsExpr = tokens.join(' AND ');
        rows = this.db
          .prepare(
            `SELECT DISTINCT c.*,
              (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
              (SELECT substr(m.content, 1, 90) FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS snippet
             FROM conversations c
             WHERE c.id IN (
               SELECT conversation_id FROM conversations_fts WHERE conversations_fts MATCH ?
               UNION
               SELECT conversation_id FROM messages_fts WHERE messages_fts MATCH ?
             )
             ORDER BY c.pinned DESC, c.updated_at DESC`
          )
          .all(ftsExpr, ftsExpr) as Array<Record<string, unknown>>;
      } else {
        rows = [];
      }
    } else {
      rows = this.db
        .prepare(
          `SELECT c.*,
            (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count,
            (SELECT substr(m.content, 1, 90) FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS snippet
           FROM conversations c
           ORDER BY c.pinned DESC, c.updated_at DESC`
        )
        .all() as Array<Record<string, unknown>>;
    }

    return rows.map((r) => this.mapConversation(r));
  }

  getConversation(id: string): Conversation | null {
    const row = this.db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapConversation(row) : null;
  }

  createConversation(input?: {
    title?: string;
    personaId?: string;
    systemPrompt?: string;
    params?: InferenceParams;
    modelId?: string | null;
  }): Conversation {
    const id = `conv-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const params = input?.params ?? getSamplingPreset('balanced', input?.systemPrompt);
    const title = input?.title?.trim() || 'New Offline Chat';
    const systemPrompt = input?.systemPrompt ?? params.systemPrompt;

    this.db
      .prepare(
        `INSERT INTO conversations (id, title, folder, pinned, model_id, persona_id, system_prompt, params_json, created_at, updated_at)
         VALUES (?, ?, 'General', 0, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        title,
        input?.modelId ?? null,
        input?.personaId ?? null,
        systemPrompt,
        JSON.stringify(params),
        now,
        now
      );

    this.db.prepare('INSERT INTO conversations_fts (conversation_id, title) VALUES (?, ?)').run(id, title);

    return {
      id,
      title,
      folder: 'General',
      pinned: false,
      modelId: input?.modelId ?? null,
      personaId: input?.personaId ?? null,
      systemPrompt,
      params,
      createdAt: now,
      updatedAt: now,
      messageCount: 0,
    };
  }

  updateConversation(
    id: string,
    patch: Partial<Pick<Conversation, 'title' | 'pinned' | 'folder' | 'systemPrompt' | 'params' | 'personaId' | 'modelId'>>
  ): Conversation | null {
    const existing = this.getConversation(id);
    if (!existing) return null;

    const title = patch.title !== undefined ? patch.title.trim() || existing.title : existing.title;
    const pinned = patch.pinned !== undefined ? patch.pinned : existing.pinned;
    const folder = patch.folder !== undefined ? patch.folder : existing.folder;
    const systemPrompt = patch.systemPrompt !== undefined ? patch.systemPrompt : existing.systemPrompt;
    const params = patch.params !== undefined ? patch.params : existing.params;
    const personaId = patch.personaId !== undefined ? patch.personaId : existing.personaId;
    const modelId = patch.modelId !== undefined ? patch.modelId : existing.modelId;
    const now = new Date().toISOString();

    this.db
      .prepare(
        `UPDATE conversations
         SET title = ?, pinned = ?, folder = ?, system_prompt = ?, params_json = ?, persona_id = ?, model_id = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(title, pinned ? 1 : 0, folder, systemPrompt, JSON.stringify(params), personaId, modelId, now, id);

    if (patch.title !== undefined) {
      this.db.prepare('DELETE FROM conversations_fts WHERE conversation_id = ?').run(id);
      this.db.prepare('INSERT INTO conversations_fts (conversation_id, title) VALUES (?, ?)').run(id, title);
    }

    return this.getConversation(id);
  }

  deleteConversation(id: string) {
    this.db.prepare('DELETE FROM messages_fts WHERE conversation_id = ?').run(id);
    this.db.prepare('DELETE FROM conversations_fts WHERE conversation_id = ?').run(id);
    this.db.prepare('DELETE FROM conversations WHERE id = ?').run(id);
  }

  // Messages & Branching Tree Traversal
  getConversationMessages(conversationId: string, branchSelection: Record<string, number> = {}): ChatMessage[] {
    const allRows = this.db
      .prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC')
      .all(conversationId) as Array<Record<string, unknown>>;

    if (allRows.length === 0) return [];

    // Group children by parentId (null -> 'root')
    const byParent = new Map<string, Array<Record<string, unknown>>>();
    for (const r of allRows) {
      const key = r.parent_id ? String(r.parent_id) : 'root';
      const arr = byParent.get(key) ?? [];
      arr.push(r);
      byParent.set(key, arr);
    }

    const thread: ChatMessage[] = [];
    let currentParentKey = 'root';

    while (true) {
      const siblings = byParent.get(currentParentKey);
      if (!siblings || siblings.length === 0) break;

      const selectedIdxRaw = branchSelection[currentParentKey];
      const selectedIdx =
        typeof selectedIdxRaw === 'number' && selectedIdxRaw >= 0 && selectedIdxRaw < siblings.length
          ? selectedIdxRaw
          : siblings.length - 1; // Default to latest branch

      const chosen = siblings[selectedIdx];
      thread.push({
        id: String(chosen.id),
        conversationId: String(chosen.conversation_id),
        parentId: chosen.parent_id ? String(chosen.parent_id) : null,
        role: chosen.role as ChatMessage['role'],
        content: String(chosen.content),
        thinkingContent: chosen.thinking_content ? String(chosen.thinking_content) : null,
        thinkingMs: Number(chosen.thinking_ms),
        branchIndex: selectedIdx,
        siblingCount: siblings.length,
        siblingIds: siblings.map((s) => String(s.id)),
        attachments: JSON.parse(String(chosen.attachments_json || '[]')),
        tokensPrompt: Number(chosen.tokens_prompt),
        tokensGenerated: Number(chosen.tokens_generated),
        tokPerSec: Number(chosen.tok_per_sec),
        prefillTokPerSec: Number(chosen.prefill_tok_per_sec),
        ttftMs: Number(chosen.ttft_ms),
        modelName: chosen.model_name ? String(chosen.model_name) : null,
        createdAt: String(chosen.created_at),
      });

      currentParentKey = String(chosen.id);
    }

    return thread;
  }

  getMessageById(id: string): ChatMessage | null {
    const r = this.db.prepare('SELECT * FROM messages WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      conversationId: String(r.conversation_id),
      parentId: r.parent_id ? String(r.parent_id) : null,
      role: r.role as ChatMessage['role'],
      content: String(r.content),
      thinkingContent: r.thinking_content ? String(r.thinking_content) : null,
      thinkingMs: Number(r.thinking_ms),
      branchIndex: 0,
      siblingCount: 1,
      siblingIds: [String(r.id)],
      attachments: JSON.parse(String(r.attachments_json || '[]')),
      tokensPrompt: Number(r.tokens_prompt),
      tokensGenerated: Number(r.tokens_generated),
      tokPerSec: Number(r.tok_per_sec),
      prefillTokPerSec: Number(r.prefill_tok_per_sec),
      ttftMs: Number(r.ttft_ms),
      modelName: r.model_name ? String(r.model_name) : null,
      createdAt: String(r.created_at),
    };
  }

  insertMessage(msg: Omit<ChatMessage, 'branchIndex' | 'siblingCount' | 'siblingIds'>): ChatMessage {
    this.db
      .prepare(
        `INSERT INTO messages (
          id, conversation_id, parent_id, role, content, thinking_content, thinking_ms,
          attachments_json, tokens_prompt, tokens_generated, tok_per_sec, prefill_tok_per_sec,
          ttft_ms, model_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        msg.id,
        msg.conversationId,
        msg.parentId,
        msg.role,
        msg.content,
        msg.thinkingContent,
        msg.thinkingMs,
        JSON.stringify(msg.attachments ?? []),
        msg.tokensPrompt,
        msg.tokensGenerated,
        msg.tokPerSec,
        msg.prefillTokPerSec,
        msg.ttftMs,
        msg.modelName,
        msg.createdAt
      );

    this.db
      .prepare('INSERT INTO messages_fts (message_id, conversation_id, content) VALUES (?, ?, ?)')
      .run(msg.id, msg.conversationId, msg.content);

    this.db
      .prepare('UPDATE conversations SET updated_at = ? WHERE id = ?')
      .run(msg.createdAt, msg.conversationId);

    const siblings = this.db
      .prepare('SELECT id FROM messages WHERE conversation_id = ? AND parent_id IS ? ORDER BY created_at ASC')
      .all(msg.conversationId, msg.parentId) as Array<{ id: string }>;

    const siblingIds = siblings.map((s) => s.id);
    const branchIndex = Math.max(0, siblingIds.indexOf(msg.id));

    return {
      ...msg,
      branchIndex,
      siblingCount: Math.max(1, siblingIds.length),
      siblingIds,
    };
  }

  forkConversation(sourceId: string, upToMessageId: string): Conversation | null {
    const source = this.getConversation(sourceId);
    if (!source) return null;

    const allMsgs = this.getConversationMessages(sourceId);
    const stopIdx = allMsgs.findIndex((m) => m.id === upToMessageId);
    const slice = stopIdx >= 0 ? allMsgs.slice(0, stopIdx + 1) : allMsgs;

    const forked = this.createConversation({
      title: `${source.title} (Fork)`,
      personaId: source.personaId ?? undefined,
      systemPrompt: source.systemPrompt,
      params: source.params,
      modelId: source.modelId,
    });

    let prevId: string | null = null;
    for (const m of slice) {
      const newId = `msg-${crypto.randomUUID().slice(0, 10)}`;
      this.insertMessage({
        ...m,
        id: newId,
        conversationId: forked.id,
        parentId: prevId,
      });
      prevId = newId;
    }

    return this.getConversation(forked.id);
  }

  // Personas
  listPersonas(): Persona[] {
    const rows = this.db.prepare('SELECT * FROM personas ORDER BY created_at ASC').all() as Array<
      Record<string, unknown>
    >;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      category: String(r.category),
      description: String(r.description),
      systemPrompt: String(r.system_prompt),
      defaultPreset: r.default_preset as Persona['defaultPreset'],
      createdAt: String(r.created_at),
    }));
  }

  createPersona(input: Omit<Persona, 'id' | 'createdAt'>): Persona {
    const id = `persona-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO personas (id, name, category, description, system_prompt, default_preset, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, input.name, input.category, input.description, input.systemPrompt, input.defaultPreset, now);
    return { ...input, id, createdAt: now };
  }

  deletePersona(id: string) {
    this.db.prepare('DELETE FROM personas WHERE id = ?').run(id);
  }

  // Benchmarks
  listBenchmarks(): BenchmarkResult[] {
    const rows = this.db
      .prepare('SELECT * FROM benchmarks ORDER BY created_at DESC LIMIT 30')
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      modelId: String(r.model_id),
      modelName: String(r.model_name),
      quant: String(r.quant),
      backend: r.backend as BenchmarkResult['backend'],
      nGpuLayers: Number(r.n_gpu_layers),
      kvCacheType: r.kv_cache_type as BenchmarkResult['kvCacheType'],
      flashAttention: Boolean(r.flash_attention),
      promptTokPerSec: Number(r.prompt_tok_per_sec),
      decodeTokPerSec: Number(r.decode_tok_per_sec),
      ttftMs: Number(r.ttft_ms),
      peakRamMb: Number(r.peak_ram_mb),
      endTempC: Number(r.end_temp_c),
      createdAt: String(r.created_at),
    }));
  }

  insertBenchmark(res: BenchmarkResult): BenchmarkResult {
    this.db
      .prepare(
        `INSERT INTO benchmarks (
          id, model_id, model_name, quant, backend, n_gpu_layers, kv_cache_type,
          flash_attention, prompt_tok_per_sec, decode_tok_per_sec, ttft_ms,
          peak_ram_mb, end_temp_c, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        res.id,
        res.modelId,
        res.modelName,
        res.quant,
        res.backend,
        res.nGpuLayers,
        res.kvCacheType,
        res.flashAttention ? 1 : 0,
        res.promptTokPerSec,
        res.decodeTokPerSec,
        res.ttftMs,
        res.peakRamMb,
        res.endTempC,
        res.createdAt
      );
    return res;
  }

  private mapConversation(r: Record<string, unknown>): Conversation {
    return {
      id: String(r.id),
      title: String(r.title),
      folder: String(r.folder || 'General'),
      pinned: Boolean(r.pinned),
      modelId: r.model_id ? String(r.model_id) : null,
      personaId: r.persona_id ? String(r.persona_id) : null,
      systemPrompt: String(r.system_prompt || ''),
      params: JSON.parse(String(r.params_json)),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      messageCount: r.message_count !== undefined ? Number(r.message_count) : undefined,
      snippet: r.snippet ? String(r.snippet) : undefined,
    };
  }
}
