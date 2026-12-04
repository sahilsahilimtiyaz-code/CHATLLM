import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type {
  ActiveView,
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
  SamplingPresetKey,
  TelemetrySnapshot,
} from './types';
import { api, isNativeAndroidRuntime } from './lib/api';
import { getNativeAndroidTelemetry } from './lib/androidBridge';
import {
  getSamplingPreset,
  isModelReady,
  pickAutoLoadCandidate,
  resolvePreferredQuant,
} from './lib/hardwareRules';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { ChatCanvas } from './components/ChatCanvas';
import { InferenceDrawer } from './components/InferenceDrawer';
import { ModelHubView } from './components/ModelHubView';
import { GpuStudioView } from './components/GpuStudioView';
import { PersonasView } from './components/PersonasView';
import { BenchmarksView } from './components/BenchmarksView';
import { AndroidExportView } from './components/AndroidExportView';
import { SettingsView } from './components/SettingsView';
import { ThemePickerModal } from './components/ThemePickerModal';
import { AppLaunchSplash } from './components/AppLaunchSplash';
import {
  applyThemeToDocument,
  loadStoredTheme,
  resolveThemeTokens,
  saveStoredTheme,
  type StoredThemePreference,
} from './lib/themes';

interface ToastNotice {
  id: number;
  tone: 'success' | 'info' | 'error';
  message: string;
}

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    let wasDesktop = window.innerWidth >= 1024;
    const onResize = () => {
      const isDesktop = window.innerWidth >= 1024;
      if (wasDesktop && !isDesktop) {
        setSidebarOpen(false);
      } else if (!wasDesktop && isDesktop) {
        setSidebarOpen(true);
      }
      wasDesktop = isDesktop;
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [themePref, setThemePref] = useState<StoredThemePreference>(() => loadStoredTheme());
  const [activeView, setActiveView] = useState<ActiveView>('chat');
  const [appReady, setAppReady] = useState(false);
  const [showLaunchSplash, setShowLaunchSplash] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1';
  });

  const resolvedTheme = useMemo(() => resolveThemeTokens(themePref), [themePref]);
  const handleSplashComplete = useCallback(() => setShowLaunchSplash(false), []);

  useEffect(() => {
    applyThemeToDocument(themePref);
    saveStoredTheme(themePref);
  }, [themePref]);

  const [hardware, setHardware] = useState<HardwareProfile | null>(null);
  const [gpuSettings, setGpuSettings] = useState<GpuPerformanceSettings | null>(null);
  const [models, setModels] = useState<ModelCatalogItem[]>([]);
  const [downloads, setDownloads] = useState<DownloadTask[]>([]);
  const [loadedModel, setLoadedModel] = useState<LoadedModelState | null>(null);
  const [hfSource, setHfSource] = useState<'live_hf' | 'curated_offline'>('curated_offline');
  const [hfWarning, setHfWarning] = useState<string | undefined>(undefined);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [branchSelection, setBranchSelection] = useState<Record<string, number>>({});
  const [params, setParams] = useState<InferenceParams>(() => getSamplingPreset('balanced'));

  const [personas, setPersonas] = useState<Persona[]>([]);
  const [benchmarks, setBenchmarks] = useState<BenchmarkResult[]>([]);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [thermalWarning, setThermalWarning] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const [liveStats, setLiveStats] = useState({
    decodeTokPerSec: 0,
    prefillTokPerSec: 0,
    ttftMs: 0,
    tokensGenerated: 0,
    tokensPrompt: 0,
    deviceTempC: 35.4,
  });

  const streamAbortRef = useRef<AbortController | null>(null);
  const activeSearchQueryRef = useRef('');
  const pendingMessageRef = useRef<{ text: string; attachments: MessageAttachment[] } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [hasPendingMessage, setHasPendingMessage] = useState(false);

  const showToast = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), tone, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const refreshModelsAndHardware = useCallback(async (preserveSearchResults = false) => {
    const [hw, modelData, gpu] = await Promise.all([
      api.getHardwareProfile(),
      api.getModels(),
      api.getGpuSettings(),
    ]);
    setHardware(hw);
    if (!preserveSearchResults || !activeSearchQueryRef.current.trim()) {
      setModels(modelData.models);
    }
    setDownloads(modelData.downloads);
    setLoadedModel(modelData.loadedModel);
    setGpuSettings(gpu);
    setLiveStats((prev) => ({ ...prev, deviceTempC: hw.batteryTempC }));
    return modelData;
  }, []);

  const refreshConversations = useCallback(async (q?: string) => {
    const res = await api.getConversations(q);
    setConversations(res.conversations);
    return res.conversations;
  }, []);

  const loadConversationMessages = useCallback(
    async (convId: string, branches: Record<string, number> = {}) => {
      const res = await api.getMessages(convId, branches);
      setMessages(res.messages);
      setParams(res.conversation.params);
      if (res.messages.length > 0) {
        const lastAssistant = [...res.messages].reverse().find((m) => m.role === 'assistant');
        if (lastAssistant) {
          setLiveStats((prev) => ({
            ...prev,
            decodeTokPerSec: lastAssistant.tokPerSec || prev.decodeTokPerSec,
            prefillTokPerSec: lastAssistant.prefillTokPerSec || prev.prefillTokPerSec,
            ttftMs: lastAssistant.ttftMs || prev.ttftMs,
          }));
        }
      }
    },
    []
  );

  // Initial bootstrap from SQLite3 + Android Bridge
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const nativeHw = getNativeAndroidTelemetry();
        if (nativeHw && !isNativeAndroidRuntime()) {
          await fetch('/api/hardware/android-bridge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nativeHw),
          });
        }

        const [hw, gpu, modelData, convData, personaData, benchData] = await Promise.all([
          api.getHardwareProfile(),
          api.getGpuSettings(),
          api.getModels(),
          api.getConversations(),
          api.getPersonas(),
          api.getBenchmarks(),
        ]);

        if (!active) return;
        setHardware(hw);
        setGpuSettings(gpu);
        setModels(modelData.models);
        setDownloads(modelData.downloads);
        setLoadedModel(modelData.loadedModel);
        setConversations(convData.conversations);
        setPersonas(personaData.personas);
        setBenchmarks(benchData.benchmarks);
        setLiveStats((prev) => ({ ...prev, deviceTempC: hw.batteryTempC }));

        if (convData.conversations.length > 0) {
          const first = convData.conversations[0];
          setActiveConversationId(first.id);
          await loadConversationMessages(first.id);
        }
      } catch (err) {
        if (active) {
          setErrorBanner(err instanceof Error ? err.message : 'Failed to initialize PocketLLM');
        }
      } finally {
        if (active) {
          setAppReady(true);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [loadConversationMessages]);

  // Android WebView native callbacks (SAF GGUF file picked & onTrimMemory LMK guard)
  useEffect(() => {
    window.__onAndroidGgufPicked = async (payload) => {
      const p = payload as unknown as {
        name?: string;
        sizeBytes?: number;
        headerBase64?: string;
        sha256?: string;
        alreadyImported?: boolean;
        error?: string;
      };
      if (p.error) {
        setErrorBanner(p.error);
        showToast(p.error, 'error');
        return;
      }
      if (p.alreadyImported) {
        await refreshModelsAndHardware();
        showToast('GGUF model imported and ready to load.', 'success');
        return;
      }
      if (!p.headerBase64 || !p.name || !p.sizeBytes) return;
      try {
        await api.importLocalGguf({
          filename: p.name,
          sizeBytes: p.sizeBytes,
          headerBase64: p.headerBase64,
          sha256: p.sha256 || 'android-saf',
        });
        await refreshModelsAndHardware();
        showToast(`Imported ${p.name}`, 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to import GGUF via SAF';
        setErrorBanner(msg);
        showToast(msg, 'error');
      }
    };

    window.__onAndroidTrimMemory = async () => {
      streamAbortRef.current?.abort();
      await api.unloadModel().catch(() => {});
      await refreshModelsAndHardware();
      setThermalWarning('Low Android system memory signal received — model unloaded to prevent OOM.');
      showToast('Model unloaded to protect device memory.', 'info');
    };

    return () => {
      delete window.__onAndroidGgufPicked;
      delete window.__onAndroidTrimMemory;
    };
  }, [refreshModelsAndHardware, showToast]);

  // Poll downloads while any transfer is active (preserve active search results until done)
  const hasActiveDownloads = downloads.some(
    (d) => d.status === 'downloading' || d.status === 'verifying'
  );
  useEffect(() => {
    if (!hasActiveDownloads) return;
    const timer = setInterval(() => {
      void refreshModelsAndHardware(true);
    }, 600);
    return () => clearInterval(timer);
  }, [hasActiveDownloads, refreshModelsAndHardware]);

  // Debounced FTS5 search
  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshConversations(searchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery, refreshConversations]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  const downloadedModels = useMemo(
    () => models.filter((m) => m.isDownloaded),
    [models]
  );

  const telemetry: TelemetrySnapshot = useMemo(() => {
    const totalTokensUsed = messages.reduce(
      (sum, m) => sum + (m.tokensPrompt || 0) + (m.tokensGenerated || 0),
      0
    );
    return {
      decodeTokPerSec: liveStats.decodeTokPerSec,
      prefillTokPerSec: liveStats.prefillTokPerSec,
      ttftMs: liveStats.ttftMs,
      contextUsed: totalTokensUsed + liveStats.tokensGenerated,
      contextMax: loadedModel?.contextLength ?? gpuSettings?.nCtx ?? params.contextLength,
      activeRamMb: loadedModel?.ramFootprintMb ?? hardware?.usedRamMb ?? 0,
      totalRamMb: hardware?.totalRamMb ?? 8192,
      deviceTempC: liveStats.deviceTempC,
      thermalStatus: hardware?.thermalStatus ?? 'nominal',
      isGenerating: isStreaming,
    };
  }, [messages, liveStats, loadedModel, gpuSettings, params.contextLength, hardware, isStreaming]);

  // Handlers
  const handleSelectConversation = async (id: string) => {
    setActiveConversationId(id);
    setBranchSelection({});
    await loadConversationMessages(id, {});
    if (window.innerWidth < 1024) setSidebarOpen(false);
  };

  const handleNewChat = async () => {
    const conv = await api.createConversation({
      params: getSamplingPreset(params.preset),
    });
    setConversations((prev) => [conv, ...prev]);
    setActiveConversationId(conv.id);
    setBranchSelection({});
    setMessages([]);
    setParams(conv.params);
    if (window.innerWidth < 1024) setSidebarOpen(false);
  };

  const handleTogglePin = async (id: string, pinned: boolean) => {
    await api.updateConversation(id, { pinned });
    await refreshConversations(searchQuery);
  };

  const handleDeleteConversation = async (id: string) => {
    await api.deleteConversation(id);
    const updated = await refreshConversations(searchQuery);
    if (activeConversationId === id) {
      if (updated.length > 0) {
        setActiveConversationId(updated[0].id);
        await loadConversationMessages(updated[0].id);
      } else {
        setActiveConversationId(null);
        setMessages([]);
      }
    }
    showToast('Conversation removed.', 'info');
  };

  const runStream = async (requestPayload: {
    conversationId: string;
    content: string;
    parentId?: string | null;
    regenerateFromMessageId?: string | null;
    editMessageId?: string | null;
    attachments?: MessageAttachment[];
  }) => {
    setErrorBanner(null);
    setThermalWarning(null);
    setIsStreaming(true);
    setStreamingText('');

    const controller = new AbortController();
    streamAbortRef.current = controller;

    try {
      await api.streamChat(
        { ...requestPayload, params },
        controller.signal,
        {
          onUserMessage: (userMsg) => {
            if (requestPayload.editMessageId) {
              const parentKey = userMsg.parentId ?? 'root';
              setBranchSelection((prev) => ({ ...prev, [parentKey]: userMsg.branchIndex }));
              setMessages((prev) => {
                const idx = prev.findIndex((m) => m.id === requestPayload.editMessageId);
                return idx >= 0 ? [...prev.slice(0, idx), userMsg] : [...prev, userMsg];
              });
            } else {
              setMessages((prev) => [...prev, userMsg]);
            }
          },
          onToken: (evt) => {
            setStreamingText((prev) => prev + evt.token);
            setLiveStats({
              decodeTokPerSec: evt.decodeTokPerSec,
              prefillTokPerSec: evt.prefillTokPerSec,
              ttftMs: evt.ttftMs,
              tokensGenerated: evt.tokensGenerated,
              tokensPrompt: evt.tokensPrompt,
              deviceTempC: evt.deviceTempC,
            });
            if (evt.thermalWarning) {
              setThermalWarning(evt.thermalWarning);
            }
          },
          onComplete: async ({ assistantMessage, conversationTitle }) => {
            const parentKey = assistantMessage.parentId ?? 'root';
            const nextBranches = {
              ...branchSelection,
              [parentKey]: assistantMessage.branchIndex,
            };
            setMessages((prev) => {
              const existingIdx = prev.findIndex((m) => m.id === assistantMessage.id);
              if (existingIdx >= 0) {
                const copy = [...prev];
                copy[existingIdx] = assistantMessage;
                return copy;
              }
              return [...prev, assistantMessage];
            });
            setBranchSelection(nextBranches);
            setStreamingText('');
            setIsStreaming(false);
            await loadConversationMessages(requestPayload.conversationId, nextBranches);
            if (conversationTitle) {
              await refreshConversations(searchQuery);
            }
            const hw = await api.getHardwareProfile();
            setHardware(hw);
          },
        }
      );
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setStreamingText('');
        setIsStreaming(false);
        await loadConversationMessages(requestPayload.conversationId, branchSelection);
        return;
      }
      setErrorBanner(err instanceof Error ? err.message : 'Streaming failed');
    } finally {
      setIsStreaming(false);
      setStreamingText('');
      streamAbortRef.current = null;
    }
  };

  const handleLoadModel = async (
    modelId: string,
    quant: string,
    overrideOom = false
  ): Promise<{ ok: boolean; error?: string }> => {
    setErrorBanner(null);
    try {
      await api.loadModel(modelId, quant, overrideOom, (stageState) => {
        setLoadedModel(stageState);
      });
      const updated = await refreshModelsAndHardware(Boolean(activeSearchQueryRef.current.trim()));
      const activeName = updated.loadedModel?.name ?? modelId;
      showToast(`${activeName} (${quant}) loaded in RAM`, 'success');
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load model.';
      setErrorBanner(message);
      showToast(message, 'error');
      await refreshModelsAndHardware(Boolean(activeSearchQueryRef.current.trim())).catch(() => {});
      return { ok: false, error: message };
    }
  };

  const handleOpenChat = () => {
    setActiveView('chat');
    if (window.innerWidth < 1024) setSidebarOpen(false);
  };

  const handleLoadAndChat = async (
    modelId: string,
    quant: string,
    overrideOom = false
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await handleLoadModel(modelId, quant, overrideOom);
    if (res.ok) {
      handleOpenChat();
    }
    return res;
  };

  const handleSendMessage = async (text: string, attachments: MessageAttachment[]) => {
    let convId = activeConversationId;
    if (!convId) {
      const created = await api.createConversation({ params });
      convId = created.id;
      setConversations((prev) => [created, ...prev]);
      setActiveConversationId(convId);
    }

    // If user downloaded a model but hasn't loaded it into RAM yet, auto-load a safe candidate
    if (!isModelReady(loadedModel)) {
      const candidate = pickAutoLoadCandidate(models, hardware?.freeRamMb ?? 4096, gpuSettings);
      if (candidate && !candidate.requiresOverride) {
        const loaded = await handleLoadModel(candidate.model.id, candidate.quant, false);
        if (!loaded.ok) {
          pendingMessageRef.current = { text, attachments };
          setHasPendingMessage(true);
          return;
        }
      } else {
        pendingMessageRef.current = { text, attachments };
        setHasPendingMessage(true);
        setErrorBanner(
          candidate
            ? `No GGUF model is loaded in RAM. Load ${candidate.model.name} (${candidate.quant}) below or choose a model from Model Hub.`
            : 'No GGUF model is loaded or downloaded yet. Download or import a .gguf file in Model Hub.'
        );
        return;
      }
    }

    pendingMessageRef.current = null;
    setHasPendingMessage(false);
    const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : null;
    await runStream({
      conversationId: convId,
      content: text,
      parentId: lastMessageId,
      attachments,
    });
  };

  const handleStopGeneration = () => {
    streamAbortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleRegenerate = async (assistantMessageId: string) => {
    if (!activeConversationId) return;
    await runStream({
      conversationId: activeConversationId,
      content: '',
      regenerateFromMessageId: assistantMessageId,
    });
  };

  const handleEditMessage = async (
    messageId: string,
    newText: string,
    attachments: MessageAttachment[]
  ) => {
    if (!activeConversationId) return;
    await runStream({
      conversationId: activeConversationId,
      content: newText,
      editMessageId: messageId,
      attachments,
    });
  };

  const handleSwitchBranch = async (parentKey: string, nextIndex: number) => {
    if (!activeConversationId) return;
    const next = { ...branchSelection, [parentKey]: nextIndex };
    setBranchSelection(next);
    await loadConversationMessages(activeConversationId, next);
  };

  const handleForkConversation = async (upToMessageId: string) => {
    if (!activeConversationId) return;
    const forked = await api.forkConversation(activeConversationId, upToMessageId);
    await refreshConversations(searchQuery);
    setActiveConversationId(forked.id);
    setBranchSelection({});
    await loadConversationMessages(forked.id, {});
    showToast('Forked into a new conversation.', 'success');
  };

  const handleSelectPreset = (preset: SamplingPresetKey) => {
    const nextParams = getSamplingPreset(preset, params.systemPrompt);
    setParams(nextParams);
    if (activeConversationId) {
      void api.updateConversation(activeConversationId, { params: nextParams });
    }
  };

  const handleParamsChange = (nextParams: InferenceParams) => {
    setParams(nextParams);
    if (activeConversationId) {
      void api.updateConversation(activeConversationId, {
        params: nextParams,
        systemPrompt: nextParams.systemPrompt,
      });
    }
  };

  const handleExport = async (format: 'markdown' | 'json') => {
    if (!activeConversationId) return;
    const data = await api.exportConversation(activeConversationId, format);
    const blob = new Blob([data.content], { type: data.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = data.filename;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${format.toUpperCase()} transcript.`, 'success');
  };

  const handleUnloadModel = async () => {
    await api.unloadModel();
    setLoadedModel(null);
    await refreshModelsAndHardware(Boolean(activeSearchQueryRef.current.trim()));
    showToast('Model unloaded from RAM.', 'info');
  };

  const handleQuickLoadStarter = async () => {
    const candidate = pickAutoLoadCandidate(models, hardware?.freeRamMb ?? 4096, gpuSettings);
    if (!candidate) {
      setActiveView('models');
      return;
    }
    const res = await handleLoadModel(
      candidate.model.id,
      candidate.quant,
      candidate.requiresOverride
    );
    if (res.ok && pendingMessageRef.current) {
      const pending = pendingMessageRef.current;
      pendingMessageRef.current = null;
      setHasPendingMessage(false);
      await handleSendMessage(pending.text, pending.attachments);
    }
  };

  const handleRetryWithModel = async (modelId: string, quant: string) => {
    const res = await handleLoadModel(modelId, quant, false);
    if (res.ok && pendingMessageRef.current) {
      const pending = pendingMessageRef.current;
      pendingMessageRef.current = null;
      setHasPendingMessage(false);
      let convId = activeConversationId;
      if (!convId) {
        const created = await api.createConversation({ params });
        convId = created.id;
        setConversations((prev) => [created, ...prev]);
        setActiveConversationId(convId);
      }
      const lastMessageId = messages.length > 0 ? messages[messages.length - 1].id : null;
      await runStream({
        conversationId: convId,
        content: pending.text,
        parentId: lastMessageId,
        attachments: pending.attachments,
      });
    }
  };

  const handleSearchModels = async (query: string) => {
    activeSearchQueryRef.current = query;
    const res = await api.searchHuggingFace(query);
    setHfSource(res.source);
    setHfWarning(res.warning);
    if (!query.trim()) {
      const fresh = await api.getModels();
      setModels(fresh.models);
    } else {
      setModels(res.results);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        animate={
          showLaunchSplash
            ? { scale: 0.985, opacity: 0.92 }
            : { scale: 1, opacity: 1 }
        }
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="h-dvh w-full flex overflow-hidden studio-canvas text-[var(--text-primary)]"
      >
        <Sidebar
          open={sidebarOpen}
          activeView={activeView}
          conversations={conversations}
          activeConversationId={activeConversationId}
          searchQuery={searchQuery}
          hardware={hardware}
          activeThemeName={resolvedTheme.name}
          onClose={() => setSidebarOpen(false)}
          onSelectView={(v) => {
            setActiveView(v);
            if (window.innerWidth < 1024) setSidebarOpen(false);
          }}
          onSelectConversation={handleSelectConversation}
          onNewChat={handleNewChat}
          onSearchChange={setSearchQuery}
          onTogglePin={handleTogglePin}
          onDeleteConversation={handleDeleteConversation}
          onOpenThemePicker={() => {
            setThemePickerOpen(true);
            if (window.innerWidth < 1024) setSidebarOpen(false);
          }}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          <TopBar
            loadedModel={loadedModel}
            downloadedModels={downloadedModels}
            activeThemeName={resolvedTheme.name}
            onToggleSidebar={() => setSidebarOpen((v) => !v)}
            onToggleRightDrawer={() => setRightDrawerOpen((v) => !v)}
            onOpenThemePicker={() => setThemePickerOpen(true)}
            onOpenModelHub={() => setActiveView('models')}
            onSelectModel={(id, quant) => void handleLoadModel(id, quant, false)}
            onUnloadModel={() => void handleUnloadModel()}
            rightDrawerOpen={rightDrawerOpen}
          />

          {/* Subtle Global Toast */}
          <div className="pointer-events-none fixed inset-x-0 top-[60px] sm:top-[64px] z-50 flex justify-center px-3">
            <AnimatePresence>
              {toast && (
                <motion.div
                  key={toast.id}
                  initial={{ opacity: 0, y: -10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  role="status"
                  aria-live="polite"
                  className={`pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium shadow-2xl backdrop-blur-xl max-w-md bg-[var(--bg-surface)] ${
                    toast.tone === 'success'
                      ? 'border-emerald-500/35 text-emerald-300'
                      : toast.tone === 'error'
                        ? 'border-rose-500/40 text-rose-300'
                        : 'border-[var(--border-default)] text-slate-200'
                  }`}
                >
                  {toast.tone === 'success' && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  )}
                  {toast.tone === 'error' && (
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  )}
                  {toast.tone === 'info' && (
                    <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  )}
                  <span className="truncate">{toast.message}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <main className="flex-1 flex min-h-0 min-w-0 overflow-hidden relative">
            <AnimatePresence mode="wait" initial={false}>
              {activeView === 'chat' && (
                <motion.div
                  key="chat"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex min-h-0 min-w-0"
                >
                  <ChatCanvas
                    conversationId={activeConversationId}
                    messages={messages}
                    streamingText={streamingText}
                    isStreaming={isStreaming}
                    loadedModel={loadedModel}
                    downloadedModels={downloadedModels}
                    hardware={hardware}
                    gpuSettings={gpuSettings}
                    telemetry={telemetry}
                    thermalWarning={thermalWarning}
                    params={params}
                    errorBanner={errorBanner}
                    hasPendingMessage={hasPendingMessage}
                    onDismissError={() => {
                      setErrorBanner(null);
                      pendingMessageRef.current = null;
                      setHasPendingMessage(false);
                    }}
                    onSendMessage={handleSendMessage}
                    onStopGeneration={handleStopGeneration}
                    onRegenerate={handleRegenerate}
                    onEditMessage={handleEditMessage}
                    onSwitchBranch={handleSwitchBranch}
                    onForkConversation={handleForkConversation}
                    onSelectPreset={handleSelectPreset}
                    onOpenModelHub={() => setActiveView('models')}
                    onQuickLoadStarter={() => void handleQuickLoadStarter()}
                    onLoadDownloadedModel={async (id, quant) => {
                      await handleLoadModel(
                        id,
                        quant ||
                          resolvePreferredQuant(
                            downloadedModels.find((m) => m.id === id) ?? downloadedModels[0]
                          ),
                        false
                      );
                    }}
                    onRetryWithModel={handleRetryWithModel}
                  />
                </motion.div>
              )}

              {activeView === 'models' && (
                <motion.div
                  key="models"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex min-h-0 min-w-0"
                >
                  <ModelHubView
                    models={models}
                    downloads={downloads}
                    loadedModel={loadedModel}
                    hardware={hardware}
                    gpuSettings={gpuSettings}
                    hfSource={hfSource}
                    hfWarning={hfWarning}
                    onSearchModels={(q) => void handleSearchModels(q)}
                    onStartDownload={async (id, q, ov) => {
                      await api.startDownload(id, q, ov);
                      await refreshModelsAndHardware(Boolean(activeSearchQueryRef.current.trim()));
                      showToast(`Started download (${q}).`, 'info');
                    }}
                    onControlDownload={async (id, act) => {
                      await api.controlDownload(id, act);
                      await refreshModelsAndHardware(Boolean(activeSearchQueryRef.current.trim()));
                    }}
                    onLoadModel={async (id, q, ov) => handleLoadModel(id, q, ov)}
                    onLoadAndChat={handleLoadAndChat}
                    onOpenChat={handleOpenChat}
                    onUnloadModel={handleUnloadModel}
                    onDeleteModel={async (id) => {
                      await api.deleteDownloadedModel(id);
                      await refreshModelsAndHardware(Boolean(activeSearchQueryRef.current.trim()));
                      showToast('Removed model weights from storage.', 'info');
                    }}
                    onImportLocalGguf={async (payload) => {
                      await api.importLocalGguf(payload);
                      await refreshModelsAndHardware(Boolean(activeSearchQueryRef.current.trim()));
                      showToast(`Imported ${payload.filename}`, 'success');
                    }}
                  />
                </motion.div>
              )}

              {activeView === 'gpu' && gpuSettings && (
                <motion.div
                  key="gpu"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex min-h-0 min-w-0"
                >
                  <GpuStudioView
                    settings={gpuSettings}
                    hardware={hardware}
                    loadedModel={loadedModel}
                    onSaveSettings={async (next) => {
                      const saved = await api.saveGpuSettings(next);
                      setGpuSettings(saved);
                      await refreshModelsAndHardware();
                      showToast('GPU runtime configuration applied.', 'success');
                    }}
                  />
                </motion.div>
              )}

              {activeView === 'personas' && (
                <motion.div
                  key="personas"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex min-h-0 min-w-0"
                >
                  <PersonasView
                    personas={personas}
                    onCreatePersona={async (payload) => {
                      const created = await api.createPersona(payload);
                      setPersonas((prev) => [...prev, created]);
                      showToast(`Saved persona "${created.name}".`, 'success');
                    }}
                    onDeletePersona={async (id) => {
                      await api.deletePersona(id);
                      setPersonas((prev) => prev.filter((p) => p.id !== id));
                      showToast('Deleted persona.', 'info');
                    }}
                    onStartChatWithPersona={async (persona) => {
                      const nextParams = getSamplingPreset(
                        persona.defaultPreset,
                        persona.systemPrompt
                      );
                      const conv = await api.createConversation({
                        title: `${persona.name} Chat`,
                        personaId: persona.id,
                        systemPrompt: persona.systemPrompt,
                        params: nextParams,
                      });
                      setConversations((prev) => [conv, ...prev]);
                      setActiveConversationId(conv.id);
                      setMessages([]);
                      setParams(nextParams);
                      setActiveView('chat');
                    }}
                  />
                </motion.div>
              )}

              {activeView === 'benchmarks' && (
                <motion.div
                  key="benchmarks"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex min-h-0 min-w-0"
                >
                  <BenchmarksView
                    benchmarks={benchmarks}
                    loadedModel={loadedModel}
                    gpuSettings={gpuSettings}
                    onRunBenchmark={async () => {
                      const res = await api.runBenchmark({ promptTokens: 512, generateTokens: 128 });
                      setBenchmarks((prev) => [res, ...prev]);
                      await refreshModelsAndHardware();
                      showToast(
                        `Benchmark complete: ${res.decodeTokPerSec.toFixed(1)} tok/s`,
                        'success'
                      );
                    }}
                  />
                </motion.div>
              )}

              {activeView === 'android' && (
                <motion.div
                  key="android"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex min-h-0 min-w-0"
                >
                  <AndroidExportView
                    hardware={hardware}
                    onSimulateDeviceProfile={async (profile) => {
                      if (!isNativeAndroidRuntime()) {
                        await fetch('/api/hardware/android-bridge', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify(profile),
                        });
                      }
                      await refreshModelsAndHardware();
                      showToast(`Switched profile to ${profile.deviceModel}`, 'success');
                    }}
                  />
                </motion.div>
              )}

              {activeView === 'settings' && (
                <motion.div
                  key="settings"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="flex-1 flex min-h-0 min-w-0"
                >
                  <SettingsView
                    themePref={themePref}
                    activeThemeName={resolvedTheme.name}
                    hardware={hardware}
                    gpuSettings={gpuSettings}
                    downloadedCount={downloadedModels.length}
                    onChangeTheme={setThemePref}
                    onOpenThemePicker={() => setThemePickerOpen(true)}
                    onReplayLaunch={() => setShowLaunchSplash(true)}
                    onNavigate={(view) => setActiveView(view)}
                    onNotify={showToast}
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <InferenceDrawer
              open={rightDrawerOpen}
              conversation={activeConversation}
              params={params}
              onClose={() => setRightDrawerOpen(false)}
              onChangeParams={handleParamsChange}
              onExport={(fmt) => void handleExport(fmt)}
            />
          </main>
        </div>

        <ThemePickerModal
          open={themePickerOpen}
          preference={themePref}
          onChangePreference={setThemePref}
          onClose={() => setThemePickerOpen(false)}
        />
      </motion.div>

      <AppLaunchSplash
        visible={showLaunchSplash}
        ready={appReady}
        onComplete={handleSplashComplete}
      />
    </MotionConfig>
  );
}
