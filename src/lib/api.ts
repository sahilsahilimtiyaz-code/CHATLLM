import type {
  BenchmarkResult,
  ChatMessage,
  Conversation,
  DownloadTask,
  GpuPerformanceSettings,
  HardwareProfile,
  InferenceParams,
  LoadedModelState,
  MessageAttachment,
  ModelCatalogItem,
  Persona,
} from '../types';

interface NativeAndroidBridge {
  call: (method: string, payloadJson: string) => string;
  startLoadModel: (requestId: string, modelId: string, quant: string, overrideOom: boolean) => void;
  startChatStream: (requestId: string, payloadJson: string) => void;
  abortChatStream: () => void;
}

type NativeEventListener = (eventName: string, payload: Record<string, unknown>) => void;

declare global {
  interface Window {
    AndroidNativeBridge?: NativeAndroidBridge;
    __onAndroidNativeEvent?: (eventName: string, payload: Record<string, unknown>) => void;
  }
}

const nativeListeners = new Map<string, NativeEventListener>();

function ensureNativeEventRouter() {
  if (typeof window === 'undefined') return;
  if (!window.__onAndroidNativeEvent) {
    window.__onAndroidNativeEvent = (eventName, payload) => {
      const requestId = typeof payload?.requestId === 'string' ? payload.requestId : '';
      if (!requestId) return;
      const listener = nativeListeners.get(requestId);
      if (listener) {
        listener(eventName, payload);
      }
    };
  }
}

export function isNativeAndroidRuntime(): boolean {
  return typeof window !== 'undefined' && Boolean(window.AndroidNativeBridge);
}

function callNativeBridge<T>(method: string, payload: Record<string, unknown> = {}): T {
  const bridge = window.AndroidNativeBridge;
  if (!bridge) {
    throw new Error('AndroidNativeBridge is unavailable');
  }
  const raw = bridge.call(method, JSON.stringify(payload));
  const parsed = JSON.parse(raw) as { ok: boolean; data?: T; error?: string };
  if (!parsed.ok) {
    throw new Error(parsed.error || `Native bridge call failed (${method})`);
  }
  return parsed.data as T;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore non-JSON error
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Hardware & Telemetry
  getHardwareProfile: async (): Promise<HardwareProfile> => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<HardwareProfile>('hardware.get');
    }
    return requestJson<HardwareProfile>('/api/hardware');
  },

  // GPU & Performance Settings
  getGpuSettings: async (): Promise<GpuPerformanceSettings> => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<GpuPerformanceSettings>('gpu.get');
    }
    return requestJson<GpuPerformanceSettings>('/api/settings/gpu');
  },

  saveGpuSettings: async (settings: GpuPerformanceSettings): Promise<GpuPerformanceSettings> => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<GpuPerformanceSettings>('gpu.save', settings as unknown as Record<string, unknown>);
    }
    return requestJson<GpuPerformanceSettings>('/api/settings/gpu', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  // Models & Downloads
  getModels: async (tier?: number, query?: string) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{
        models: ModelCatalogItem[];
        loadedModel: LoadedModelState | null;
        downloads: DownloadTask[];
      }>('models.list', { tier: tier ?? null, q: query ?? null });
    }
    const params = new URLSearchParams();
    if (tier) params.set('tier', String(tier));
    if (query) params.set('q', query);
    const qs = params.toString();
    return requestJson<{
      models: ModelCatalogItem[];
      loadedModel: LoadedModelState | null;
      downloads: DownloadTask[];
    }>(`/api/models${qs ? `?${qs}` : ''}`);
  },

  searchHuggingFace: async (query: string) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{
        results: ModelCatalogItem[];
        source: 'live_hf' | 'curated_offline';
        warning?: string;
      }>('models.hfSearch', { q: query });
    }
    return requestJson<{ results: ModelCatalogItem[]; source: 'live_hf' | 'curated_offline'; warning?: string }>(
      `/api/models/hf-search?q=${encodeURIComponent(query)}`
    );
  },

  startDownload: async (modelId: string, quant: string, overrideOom = false) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<DownloadTask>('models.downloadStart', { modelId, quant, overrideOom });
    }
    return requestJson<DownloadTask>('/api/models/download', {
      method: 'POST',
      body: JSON.stringify({ modelId, quant, overrideOom }),
    });
  },

  controlDownload: async (downloadId: string, action: 'pause' | 'resume' | 'cancel') => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<DownloadTask>('models.downloadControl', { downloadId, action });
    }
    return requestJson<DownloadTask>(`/api/models/download/${encodeURIComponent(downloadId)}/${action}`, {
      method: 'POST',
    });
  },

  importLocalGguf: async (payload: {
    filename: string;
    sizeBytes: number;
    headerBase64: string;
    sha256: string;
    parameters?: string;
    tier?: number;
  }) => {
    if (isNativeAndroidRuntime()) {
      throw new Error('Use the Android file picker button to select a .gguf model from device storage.');
    }
    return requestJson<{ model: ModelCatalogItem; ggufVersion: number }>('/api/models/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteDownloadedModel: async (modelId: string) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{ ok: boolean }>('models.deleteLocal', { modelId });
    }
    return requestJson<{ ok: boolean }>(`/api/models/${encodeURIComponent(modelId)}/local`, {
      method: 'DELETE',
    });
  },

  loadModel: (
    modelId: string,
    quant: string,
    overrideOom: boolean,
    onStage: (state: LoadedModelState) => void
  ): Promise<LoadedModelState> => {
    if (isNativeAndroidRuntime()) {
      ensureNativeEventRouter();
      const requestId = `load-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      return new Promise((resolve, reject) => {
        nativeListeners.set(requestId, (eventName, payload) => {
          if (eventName === 'model_load') {
            const state = payload as unknown as LoadedModelState;
            onStage(state);
            if (state.status === 'ready') {
              nativeListeners.delete(requestId);
              resolve(state);
            }
          } else if (eventName === 'model_load_error') {
            nativeListeners.delete(requestId);
            reject(new Error(String(payload.error || 'Failed to load model')));
          }
        });
        window.AndroidNativeBridge!.startLoadModel(requestId, modelId, quant, overrideOom);
      });
    }

    return new Promise((resolve, reject) => {
      fetch('/api/models/load', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelId, quant, overrideOom }),
      })
        .then(async (res) => {
          if (!res.ok) {
            const err = await res.json().catch(() => ({ error: 'Failed to load model' }));
            throw new Error(err.error || 'Failed to load model');
          }
          const reader = res.body?.getReader();
          if (!reader) throw new Error('Stream unavailable');
          const decoder = new TextDecoder();
          let buffer = '';
          let lastState: LoadedModelState | null = null;

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              if (!line.startsWith('data: ')) continue;
              const payload = line.slice(6).trim();
              if (!payload || payload === '[DONE]') continue;
              const parsed = JSON.parse(payload);
              if (parsed.error) {
                throw new Error(parsed.error);
              }
              lastState = parsed as LoadedModelState;
              onStage(lastState);
            }
          }
          if (!lastState) throw new Error('Model failed to report ready state');
          resolve(lastState);
        })
        .catch(reject);
    });
  },

  unloadModel: async () => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{ ok: boolean; freedMb: number }>('models.unload');
    }
    return requestJson<{ ok: boolean; freedMb: number }>('/api/models/unload', {
      method: 'POST',
    });
  },

  // Conversations & FTS5 Search
  getConversations: async (search?: string) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{ conversations: Conversation[] }>('conversations.list', {
        q: search ?? null,
      });
    }
    return requestJson<{ conversations: Conversation[] }>(
      `/api/conversations${search ? `?q=${encodeURIComponent(search)}` : ''}`
    );
  },

  createConversation: async (payload?: {
    title?: string;
    personaId?: string;
    systemPrompt?: string;
    params?: InferenceParams;
  }) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<Conversation>(
        'conversations.create',
        (payload ?? {}) as unknown as Record<string, unknown>
      );
    }
    return requestJson<Conversation>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  },

  updateConversation: async (
    id: string,
    patch: Partial<Pick<Conversation, 'title' | 'pinned' | 'folder' | 'systemPrompt' | 'params' | 'personaId'>>
  ) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<Conversation>('conversations.update', { id, patch });
    }
    return requestJson<Conversation>(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteConversation: async (id: string) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{ ok: boolean }>('conversations.delete', { id });
    }
    return requestJson<{ ok: boolean }>(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getMessages: async (conversationId: string, branchSelection?: Record<string, number>) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{ messages: ChatMessage[]; conversation: Conversation }>(
        'conversations.messages',
        { conversationId, branchSelection: branchSelection ?? null }
      );
    }
    const qs = branchSelection ? `?branches=${encodeURIComponent(JSON.stringify(branchSelection))}` : '';
    return requestJson<{ messages: ChatMessage[]; conversation: Conversation }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages${qs}`
    );
  },

  forkConversation: async (conversationId: string, upToMessageId: string) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<Conversation>('conversations.fork', { conversationId, upToMessageId });
    }
    return requestJson<Conversation>(`/api/conversations/${encodeURIComponent(conversationId)}/fork`, {
      method: 'POST',
      body: JSON.stringify({ upToMessageId }),
    });
  },

  exportConversation: async (conversationId: string, format: 'markdown' | 'json') => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{ filename: string; content: string; mimeType: string }>(
        'conversations.export',
        { conversationId, format }
      );
    }
    return requestJson<{ filename: string; content: string; mimeType: string }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/export?format=${format}`
    );
  },

  // Streaming Chat Generation with AbortController
  streamChat: async (
    payload: {
      conversationId: string;
      content: string;
      parentId?: string | null;
      regenerateFromMessageId?: string | null;
      editMessageId?: string | null;
      attachments?: MessageAttachment[];
      params: InferenceParams;
    },
    signal: AbortSignal,
    callbacks: {
      onUserMessage?: (msg: ChatMessage) => void;
      onToken: (event: {
        token: string;
        decodeTokPerSec: number;
        prefillTokPerSec: number;
        ttftMs: number;
        tokensGenerated: number;
        tokensPrompt: number;
        deviceTempC: number;
        thermalWarning?: string;
      }) => void;
      onComplete: (event: { assistantMessage: ChatMessage; conversationTitle?: string }) => void;
    }
  ): Promise<void> => {
    if (isNativeAndroidRuntime()) {
      ensureNativeEventRouter();
      if (signal.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      const requestId = `chat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      return new Promise<void>((resolve, reject) => {
        let abortTimer: ReturnType<typeof setTimeout> | null = null;
        const cleanup = () => {
          signal.removeEventListener('abort', onAbort);
          nativeListeners.delete(requestId);
          if (abortTimer) clearTimeout(abortTimer);
        };
        const onAbort = () => {
          window.AndroidNativeBridge?.abortChatStream();
          abortTimer = setTimeout(() => {
            cleanup();
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          }, 1500);
        };
        signal.addEventListener('abort', onAbort, { once: true });

        nativeListeners.set(requestId, (eventName, data) => {
          if (eventName === 'chat_user_message' && callbacks.onUserMessage) {
            callbacks.onUserMessage(data.message as ChatMessage);
          } else if (eventName === 'chat_token') {
            callbacks.onToken(
              data as unknown as {
                token: string;
                decodeTokPerSec: number;
                prefillTokPerSec: number;
                ttftMs: number;
                tokensGenerated: number;
                tokensPrompt: number;
                deviceTempC: number;
                thermalWarning?: string;
              }
            );
          } else if (eventName === 'chat_complete') {
            cleanup();
            callbacks.onComplete(
              data as unknown as { assistantMessage: ChatMessage; conversationTitle?: string }
            );
            resolve();
          } else if (eventName === 'chat_error') {
            cleanup();
            reject(new Error(String(data.error || 'Inference error')));
          }
        });

        window.AndroidNativeBridge!.startChatStream(requestId, JSON.stringify(payload));
      });
    }

    const res = await fetch('/api/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Generation failed' }));
      throw new Error(err.error || 'Generation failed');
    }

    const reader = res.body?.getReader();
    if (!reader) throw new Error('Streaming response body unavailable');
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6).trim();
        if (!data || data === '[DONE]') continue;
        const parsed = JSON.parse(data);
        if (parsed.type === 'user_message' && callbacks.onUserMessage) {
          callbacks.onUserMessage(parsed.message);
        } else if (parsed.type === 'token') {
          callbacks.onToken(parsed);
        } else if (parsed.type === 'complete') {
          callbacks.onComplete(parsed);
        } else if (parsed.type === 'error') {
          throw new Error(parsed.error || 'Stream error');
        }
      }
    }
  },

  // Personas
  getPersonas: async () => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{ personas: Persona[] }>('personas.list');
    }
    return requestJson<{ personas: Persona[] }>('/api/personas');
  },

  createPersona: async (payload: Omit<Persona, 'id' | 'createdAt'>) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<Persona>('personas.create', payload as unknown as Record<string, unknown>);
    }
    return requestJson<Persona>('/api/personas', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deletePersona: async (id: string) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{ ok: boolean }>('personas.delete', { id });
    }
    return requestJson<{ ok: boolean }>(`/api/personas/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // Benchmarks
  getBenchmarks: async () => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<{ benchmarks: BenchmarkResult[] }>('benchmarks.list');
    }
    return requestJson<{ benchmarks: BenchmarkResult[] }>('/api/benchmarks');
  },

  runBenchmark: async (payload: { promptTokens?: number; generateTokens?: number }) => {
    if (isNativeAndroidRuntime()) {
      return callNativeBridge<BenchmarkResult>('benchmarks.run', payload);
    }
    return requestJson<BenchmarkResult>('/api/benchmarks/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
