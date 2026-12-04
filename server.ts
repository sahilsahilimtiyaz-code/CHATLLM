import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type { InferenceParams, MessageAttachment } from './src/types';
import { getSamplingPreset } from './src/lib/hardwareRules';
import { searchHuggingFaceGguf } from './server/catalog';
import { PocketDatabase } from './server/db';
import { setBridgeHardwareOverride } from './server/hardware';
import { GGUFModelManager } from './server/inference';

dotenv.config();

function resolveServerPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  if (process.env.DEFAULT_APP_PORT) {
    const defaultPort = Number(process.env.DEFAULT_APP_PORT);
    if (Number.isFinite(defaultPort) && defaultPort > 0) return defaultPort;
  }
  if (process.env.PORT && process.env.PORT !== process.env.NGINX_PORT) {
    const envPort = Number(process.env.PORT);
    if (Number.isFinite(envPort) && envPort > 0) return envPort;
  }
  return 3000;
}

const PORT = resolveServerPort();
const DB_PATH = process.env.POCKETLLM_DB_PATH || './data/pocketllm.db';
const MODELS_DIR = process.env.POCKETLLM_MODELS_DIR || './data/models';

const db = new PocketDatabase(DB_PATH, MODELS_DIR);
const manager = new GGUFModelManager(db);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Hardware profile & native Android bridge telemetry sync
  app.get('/api/hardware', (_req, res) => {
    res.json(manager.getHardwareProfile());
  });

  app.post('/api/hardware/android-bridge', (req, res) => {
    const body = req.body ?? {};
    if (typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid hardware telemetry payload' });
      return;
    }
    setBridgeHardwareOverride({
      ...body,
      platform: 'android',
      isAndroidBridge: true,
    });
    res.json(manager.getHardwareProfile());
  });

  // GPU & Performance Studio settings
  app.get('/api/settings/gpu', (_req, res) => {
    res.json(manager.getGpuSettings());
  });

  app.put('/api/settings/gpu', (req, res) => {
    try {
      const saved = manager.saveGpuSettings(req.body);
      res.json(saved);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid GPU settings' });
    }
  });

  // Model Hub & Download Manager
  app.get('/api/models', (req, res) => {
    const tier = req.query.tier ? Number(req.query.tier) : undefined;
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({
      models: db.getMergedCatalog(tier, query),
      loadedModel: manager.getLoadedModel(),
      downloads: db.listDownloads(),
    });
  });

  app.get('/api/models/hf-search', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q : '';
    const result = await searchHuggingFaceGguf(query);
    res.json(result);
  });

  app.post('/api/models/download', (req, res) => {
    try {
      const { modelId, quant, overrideOom } = req.body ?? {};
      if (!modelId || !quant) {
        res.status(400).json({ error: 'modelId and quant are required.' });
        return;
      }
      const task = manager.startDownload(String(modelId), String(quant), Boolean(overrideOom));
      res.json(task);
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Download start failed' });
    }
  });

  app.post('/api/models/download/:id/:action', (req, res) => {
    try {
      const { id, action } = req.params;
      if (action !== 'pause' && action !== 'resume' && action !== 'cancel') {
        res.status(400).json({ error: 'Unsupported download action' });
        return;
      }
      const task = manager.controlDownload(id, action);
      res.json(task);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Action failed' });
    }
  });

  app.post('/api/models/import', (req, res) => {
    try {
      const result = manager.importLocalGguf(req.body ?? {});
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Import failed' });
    }
  });

  app.delete('/api/models/:id/local', (req, res) => {
    const modelId = req.params.id;
    if (manager.getLoadedModel()?.modelId === modelId) {
      manager.unloadModel();
    }
    db.deleteLocalModel(modelId);
    res.json({ ok: true });
  });

  app.post('/api/models/load', async (req, res) => {
    const { modelId, quant, overrideOom } = req.body ?? {};
    if (!modelId || !quant) {
      res.status(400).json({ error: 'modelId and quant are required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    try {
      await manager.loadModel(String(modelId), String(quant), Boolean(overrideOom), (stageState) => {
        res.write(`data: ${JSON.stringify(stageState)}\n\n`);
      });
      res.write('data: [DONE]\n\n');
      res.end();
    } catch (err) {
      res.write(
        `data: ${JSON.stringify({ error: err instanceof Error ? err.message : 'Failed to load model' })}\n\n`
      );
      res.end();
    }
  });

  app.post('/api/models/unload', (_req, res) => {
    const result = manager.unloadModel();
    res.json({ ok: true, freedMb: result.freedMb });
  });

  // Conversations & FTS5 search
  app.get('/api/conversations', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    res.json({ conversations: db.listConversations(q) });
  });

  app.post('/api/conversations', (req, res) => {
    const { title, personaId, systemPrompt, params } = req.body ?? {};
    const conv = db.createConversation({
      title,
      personaId,
      systemPrompt,
      params,
      modelId: manager.getLoadedModel()?.modelId ?? null,
    });
    res.json(conv);
  });

  app.patch('/api/conversations/:id', (req, res) => {
    const updated = db.updateConversation(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/conversations/:id', (req, res) => {
    db.deleteConversation(req.params.id);
    res.json({ ok: true });
  });

  app.get('/api/conversations/:id/messages', (req, res) => {
    const conv = db.getConversation(req.params.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    let branches: Record<string, number> = {};
    if (typeof req.query.branches === 'string') {
      try {
        branches = JSON.parse(req.query.branches);
      } catch {
        branches = {};
      }
    }
    res.json({
      conversation: conv,
      messages: db.getConversationMessages(req.params.id, branches),
    });
  });

  app.post('/api/conversations/:id/fork', (req, res) => {
    const { upToMessageId } = req.body ?? {};
    const forked = db.forkConversation(req.params.id, String(upToMessageId || ''));
    if (!forked) {
      res.status(404).json({ error: 'Source conversation not found' });
      return;
    }
    res.json(forked);
  });

  app.get('/api/conversations/:id/export', (req, res) => {
    const conv = db.getConversation(req.params.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    const messages = db.getConversationMessages(req.params.id);
    const format = req.query.format === 'json' ? 'json' : 'markdown';
    const slug = conv.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chat';

    if (format === 'json') {
      res.json({
        filename: `${slug}.json`,
        mimeType: 'application/json',
        content: JSON.stringify({ conversation: conv, messages }, null, 2),
      });
      return;
    }

    const mdLines = [
      `# ${conv.title}`,
      ``,
      `- Exported: ${new Date().toISOString()}`,
      `- System Prompt: ${conv.systemPrompt}`,
      ``,
      ...messages.flatMap((m) => [
        `## ${m.role === 'user' ? 'User' : `Assistant (${m.modelName || 'Local GGUF'})`}`,
        ``,
        m.thinkingContent ? `<details><summary>Reasoning (${m.thinkingMs}ms)</summary>\n\n${m.thinkingContent}\n\n</details>\n` : '',
        m.content,
        ``,
      ]),
    ].filter(Boolean);

    res.json({
      filename: `${slug}.md`,
      mimeType: 'text/markdown',
      content: mdLines.join('\n'),
    });
  });

  // Streaming Chat Inference Endpoint with Branching & Native Abort
  app.post('/api/chat/stream', async (req, res) => {
    const {
      conversationId,
      content,
      parentId,
      regenerateFromMessageId,
      editMessageId,
      attachments = [],
      params,
    } = req.body ?? {};

    if (!conversationId) {
      res.status(400).json({ error: 'conversationId is required.' });
      return;
    }

    const conv = db.getConversation(String(conversationId));
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const inferenceParams: InferenceParams = params ?? conv.params ?? getSamplingPreset('balanced');
    db.updateConversation(conv.id, {
      systemPrompt: inferenceParams.systemPrompt,
      params: inferenceParams,
      modelId: manager.getLoadedModel()?.modelId ?? conv.modelId,
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      let promptText = String(content ?? '').trim();
      let assistantParentId: string | null = parentId ?? null;
      let updatedTitle: string | undefined;

      if (regenerateFromMessageId) {
        const target = db.getMessageById(String(regenerateFromMessageId));
        if (!target) throw new Error('Target message for regeneration not found.');
        if (target.role === 'assistant' && target.parentId) {
          const parentUserMsg = db.getMessageById(target.parentId);
          promptText = parentUserMsg?.content ?? promptText;
          assistantParentId = target.parentId;
        } else {
          promptText = target.content;
          assistantParentId = target.id;
        }
      } else if (editMessageId) {
        const target = db.getMessageById(String(editMessageId));
        if (!target) throw new Error('Target message for editing not found.');
        const now = new Date().toISOString();
        const editedUserMsg = db.insertMessage({
          id: `msg-${crypto.randomUUID().slice(0, 10)}`,
          conversationId: conv.id,
          parentId: target.parentId,
          role: 'user',
          content: promptText,
          thinkingContent: null,
          thinkingMs: 0,
          attachments: attachments as MessageAttachment[],
          tokensPrompt: Math.max(4, Math.round(promptText.length / 4)),
          tokensGenerated: 0,
          tokPerSec: 0,
          prefillTokPerSec: 0,
          ttftMs: 0,
          modelName: null,
          createdAt: now,
        });
        assistantParentId = editedUserMsg.id;
        res.write(`data: ${JSON.stringify({ type: 'user_message', message: editedUserMsg })}\n\n`);
      } else {
        if (!promptText && (!attachments || attachments.length === 0)) {
          throw new Error('Message content or attachment is required.');
        }
        const now = new Date().toISOString();
        const userMsg = db.insertMessage({
          id: `msg-${crypto.randomUUID().slice(0, 10)}`,
          conversationId: conv.id,
          parentId: parentId ?? null,
          role: 'user',
          content: promptText,
          thinkingContent: null,
          thinkingMs: 0,
          attachments: attachments as MessageAttachment[],
          tokensPrompt: Math.max(4, Math.round(promptText.length / 4)),
          tokensGenerated: 0,
          tokPerSec: 0,
          prefillTokPerSec: 0,
          ttftMs: 0,
          modelName: null,
          createdAt: now,
        });
        assistantParentId = userMsg.id;

        if (conv.title === 'New Offline Chat' && promptText) {
          updatedTitle = promptText.slice(0, 52) + (promptText.length > 52 ? '...' : '');
          db.updateConversation(conv.id, { title: updatedTitle });
        }

        res.write(`data: ${JSON.stringify({ type: 'user_message', message: userMsg })}\n\n`);
      }

      const history = db.getConversationMessages(conv.id);
      const streamStart = Date.now();
      const result = await manager.streamInference({
        conversationId: conv.id,
        history,
        userPrompt: promptText,
        attachments: attachments as MessageAttachment[],
        params: inferenceParams,
        signal: abortController.signal,
        onToken: (evt) => {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: 'token', ...evt })}\n\n`);
          }
        },
      });

      const thinkMatch = result.fullText.match(/<think>([\s\S]*?)<\/think>/);
      const thinkingContent = thinkMatch ? thinkMatch[1].trim() : null;
      const thinkingMs = thinkingContent ? Math.min(2800, Math.round((Date.now() - streamStart) * 0.45)) : 0;

      const assistantMsg = db.insertMessage({
        id: `msg-${crypto.randomUUID().slice(0, 10)}`,
        conversationId: conv.id,
        parentId: assistantParentId,
        role: 'assistant',
        content: result.fullText || '[Generation stopped by user]',
        thinkingContent,
        thinkingMs,
        attachments: [],
        tokensPrompt: result.tokensPrompt,
        tokensGenerated: result.tokensGenerated,
        tokPerSec: result.decodeTokPerSec,
        prefillTokPerSec: result.prefillTokPerSec,
        ttftMs: result.ttftMs,
        modelName: manager.getLoadedModel()?.name ?? 'Local GGUF',
        createdAt: new Date().toISOString(),
      });

      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            type: 'complete',
            assistantMessage: assistantMsg,
            conversationTitle: updatedTitle,
          })}\n\n`
        );
        res.write('data: [DONE]\n\n');
        res.end();
      }
    } catch (err) {
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            type: 'error',
            error: err instanceof Error ? err.message : 'Inference error',
          })}\n\n`
        );
        res.end();
      }
    }
  });

  // Personas
  app.get('/api/personas', (_req, res) => {
    res.json({ personas: db.listPersonas() });
  });

  app.post('/api/personas', (req, res) => {
    const { name, category, description, systemPrompt, defaultPreset } = req.body ?? {};
    if (!name || !systemPrompt) {
      res.status(400).json({ error: 'Persona name and systemPrompt are required.' });
      return;
    }
    const created = db.createPersona({
      name: String(name).trim(),
      category: String(category || 'Custom').trim(),
      description: String(description || '').trim(),
      systemPrompt: String(systemPrompt).trim(),
      defaultPreset: defaultPreset || 'balanced',
    });
    res.json(created);
  });

  app.delete('/api/personas/:id', (req, res) => {
    db.deletePersona(req.params.id);
    res.json({ ok: true });
  });

  // Hardware Benchmarks
  app.get('/api/benchmarks', (_req, res) => {
    res.json({ benchmarks: db.listBenchmarks() });
  });

  app.post('/api/benchmarks/run', (req, res) => {
    try {
      const { promptTokens, generateTokens } = req.body ?? {};
      const result = manager.runBenchmark(
        Number(promptTokens) || 512,
        Number(generateTokens) || 128
      );
      res.json(result);
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Benchmark failed' });
    }
  });

  // Mount Vite middleware in dev or static dist/ in production
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`PocketLLM server listening on http://0.0.0.0:${PORT}`);
    });
  } else {
    const vitePromise = createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use((req, res, next) => {
      vitePromise
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`PocketLLM server listening on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer();
