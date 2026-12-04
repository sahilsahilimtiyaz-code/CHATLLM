import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Cpu,
  GitBranch,
  HardDriveDownload,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  GpuPerformanceSettings,
  HardwareProfile,
  InferenceParams,
  LoadedModelState,
  MessageAttachment,
  ModelCatalogItem,
  SamplingPresetKey,
  TelemetrySnapshot,
} from '../types';
import {
  formatBytes,
  formatMbToGb,
  isModelReady,
  pickAutoLoadCandidate,
  recommendTierForHardware,
  resolvePreferredQuant,
  splitThinkingContent,
} from '../lib/hardwareRules';
import { renderSafeMarkdown } from '../lib/markdown';
import { speakViaNativeHook, stopNativeSpeech, triggerHapticFeedback } from '../lib/androidBridge';

interface ChatCanvasProps {
  conversationId: string | null;
  messages: ChatMessage[];
  streamingText: string;
  isStreaming: boolean;
  loadedModel: LoadedModelState | null;
  downloadedModels: ModelCatalogItem[];
  hardware: HardwareProfile | null;
  gpuSettings: GpuPerformanceSettings | null;
  telemetry: TelemetrySnapshot;
  thermalWarning: string | null;
  params: InferenceParams;
  errorBanner: string | null;
  hasPendingMessage: boolean;
  onDismissError: () => void;
  onSendMessage: (text: string, attachments: MessageAttachment[]) => void;
  onStopGeneration: () => void;
  onRegenerate: (assistantMessageId: string) => void;
  onEditMessage: (messageId: string, newText: string, attachments: MessageAttachment[]) => void;
  onSwitchBranch: (parentKey: string, nextIndex: number) => void;
  onForkConversation: (upToMessageId: string) => void;
  onSelectPreset: (preset: SamplingPresetKey) => void;
  onOpenModelHub: () => void;
  onQuickLoadStarter: () => void;
  onLoadDownloadedModel: (modelId: string, quant?: string) => Promise<void>;
  onRetryWithModel: (modelId: string, quant: string) => Promise<void>;
}

const STARTER_PROMPTS = [
  {
    title: 'Android Vulkan Offloading',
    prompt:
      'Write a Kotlin helper to inspect free Android RAM and configure Vulkan GPU layer offloading safely.',
  },
  {
    title: 'KV-Cache Math',
    prompt:
      'Explain the memory formula for Q8_0 vs FP16 KV-cache quantization at 8K context length.',
  },
  {
    title: 'Offline SQLite FTS5',
    prompt:
      'Show a Python SQLite3 FTS5 snippet for searching local chat history completely offline.',
  },
  {
    title: 'Debug Memory Budget',
    prompt:
      'Why does mmap lower initial RAM spikes when loading quantized GGUF weights on flash storage?',
  },
];

const AssistantEmblem: React.FC<{ active?: boolean; size?: 'sm' | 'md' }> = ({
  active = false,
  size = 'sm',
}) => (
  <span
    className={`${
      size === 'md' ? 'w-9 h-9 rounded-xl' : 'w-6 h-6 rounded-lg'
    } overflow-hidden border flex items-center justify-center shrink-0 bg-[var(--bg-canvas)] transition-all ${
      active
        ? 'border-cyan-400/45 shadow-[0_0_14px_-3px_rgba(var(--accent-rgb),0.5)]'
        : 'border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
    }`}
    aria-hidden="true"
  >
    <img
      src="/assets/aistudio/1796384405765_4ee70815.png"
      alt=""
      className="w-full h-full object-cover scale-[1.08]"
    />
  </span>
);

interface ChatMessageItemProps {
  msg: ChatMessage;
  isStreaming: boolean;
  isEditing: boolean;
  editDraft: string;
  isThinkOpen: boolean;
  isCopied: boolean;
  isSpeaking: boolean;
  onStartEdit: (id: string, content: string) => void;
  onEditDraftChange: (value: string) => void;
  onCancelEdit: () => void;
  onCommitEdit: (id: string, newText: string, attachments: MessageAttachment[]) => void;
  onSwitchBranch: (parentKey: string, nextIndex: number) => void;
  onToggleThink: (id: string) => void;
  onCopy: (id: string, text: string) => void;
  onRegenerate: (id: string) => void;
  onFork: (id: string) => void;
  onSpeak: (id: string, text: string) => void;
}

const ChatMessageItem = memo<ChatMessageItemProps>(
  ({
    msg,
    isStreaming,
    isEditing,
    editDraft,
    isThinkOpen,
    isCopied,
    isSpeaking,
    onStartEdit,
    onEditDraftChange,
    onCancelEdit,
    onCommitEdit,
    onSwitchBranch,
    onToggleThink,
    onCopy,
    onRegenerate,
    onFork,
    onSpeak,
  }) => {
    const parts = useMemo(() => splitThinkingContent(msg.content), [msg.content]);
    const answerText = parts.answer || msg.content;
    const renderedHtml = useMemo(
      () => (msg.role === 'assistant' ? renderSafeMarkdown(answerText) : ''),
      [msg.role, answerText]
    );

    const parentKey = msg.parentId ?? 'root';

    if (msg.role === 'user') {
      return (
        <motion.div
          layout="position"
          initial={{ opacity: 0, y: 8, scale: 0.988 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-end gap-1.5"
        >
          <div className="w-full max-w-[88%] sm:max-w-[76%] rounded-2xl rounded-tr-md bg-[var(--bg-elevated)] border border-[var(--border-default)] shadow-[inset_0_1px_0_var(--specular-edge)] px-4 py-3 text-sm text-slate-100">
            {isEditing ? (
              <div className="space-y-2.5">
                <label htmlFor={`edit-${msg.id}`} className="sr-only">
                  Edit prompt message
                </label>
                <textarea
                  id={`edit-${msg.id}`}
                  value={editDraft}
                  onChange={(e) => onEditDraftChange(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] p-2.5 text-sm text-white focus:outline-none focus:border-cyan-500/60"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="tap-press min-h-[36px] px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/[0.06] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (editDraft.trim()) {
                        onCommitEdit(msg.id, editDraft.trim(), msg.attachments);
                      }
                    }}
                    className="tap-press min-h-[36px] px-3.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                  >
                    Save &amp; Branch
                  </button>
                </div>
              </div>
            ) : (
              <>
                {msg.attachments.length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-1.5 text-xs text-cyan-300 font-mono">
                    {msg.attachments.map((att, i) => (
                      <span key={`${att.name}-${i}`} className="inline-flex items-center gap-1">
                        <Paperclip className="w-3 h-3" />
                        {att.name} ({formatBytes(att.sizeBytes)})
                      </span>
                    ))}
                  </div>
                )}
                <div className="whitespace-pre-wrap leading-relaxed break-words">{msg.content}</div>
              </>
            )}
          </div>

          {/* User Branch Switcher & Edit */}
          <div className="flex items-center gap-2 text-xs text-slate-500">
            {msg.siblingCount > 1 && (
              <div className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-400">
                <button
                  type="button"
                  disabled={msg.branchIndex === 0}
                  onClick={() => onSwitchBranch(parentKey, msg.branchIndex - 1)}
                  aria-label="Previous prompt branch"
                  className="tap-press p-1.5 hover:text-white disabled:opacity-30 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span>
                  {msg.branchIndex + 1}/{msg.siblingCount}
                </span>
                <button
                  type="button"
                  disabled={msg.branchIndex >= msg.siblingCount - 1}
                  onClick={() => onSwitchBranch(parentKey, msg.branchIndex + 1)}
                  aria-label="Next prompt branch"
                  className="tap-press p-1.5 hover:text-white disabled:opacity-30 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {!isEditing && !isStreaming && (
              <button
                type="button"
                onClick={() => onStartEdit(msg.id, msg.content)}
                className="tap-press inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:text-slate-200 hover:bg-white/[0.04] cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                Edit
              </button>
            )}
          </div>
        </motion.div>
      );
    }

    const thinkingBody = msg.thinkingContent || parts.thinking;

    return (
      <motion.article
        layout="position"
        initial={{ opacity: 0, y: 10, scale: 0.994 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-2.5 min-w-0"
      >
        {/* Crisp Assistant Header */}
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <AssistantEmblem />
          <span className="font-medium text-slate-200 truncate">
            {msg.modelName || 'Local GGUF'}
          </span>
          {msg.tokPerSec > 0 && (
            <span className="font-mono tabular-nums text-[11px] text-slate-500">
              · {msg.tokPerSec} tok/s
            </span>
          )}
        </div>

        <div className="pl-0 sm:pl-8 space-y-2.5 min-w-0">
          {thinkingBody && (
            <div className="rounded-xl studio-surface overflow-hidden">
              <button
                type="button"
                aria-expanded={isThinkOpen}
                onClick={() => onToggleThink(msg.id)}
                className="tap-press w-full min-h-[40px] px-3.5 py-2 flex items-center justify-between text-xs font-medium text-slate-300 hover:bg-white/[0.03] cursor-pointer"
              >
                <span className="font-mono tabular-nums text-slate-300">
                  Reasoning trace ·{' '}
                  {msg.thinkingMs ? `${(msg.thinkingMs / 1000).toFixed(2)}s` : 'verified'}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                    isThinkOpen ? 'rotate-180 text-cyan-300' : ''
                  }`}
                />
              </button>
              <AnimatePresence initial={false}>
                {isThinkOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="px-3.5 pb-3 pt-2 border-t border-white/[0.06] text-xs text-slate-400 whitespace-pre-wrap leading-relaxed font-mono">
                      {thinkingBody}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <div
            className="markdown-body"
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />

          {/* Unboxed Metadata & Action Controls */}
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div className="font-mono tabular-nums flex flex-wrap items-center gap-1.5 text-[11px]">
              {msg.ttftMs > 0 && <span>{msg.ttftMs}ms TTFT</span>}
              {msg.ttftMs > 0 && msg.tokensGenerated > 0 && <span aria-hidden="true">·</span>}
              {msg.tokensGenerated > 0 && <span>{msg.tokensGenerated} tok</span>}
            </div>

            <div className="flex items-center gap-0.5 sm:gap-1">
              {msg.siblingCount > 1 && (
                <div className="inline-flex items-center gap-1 mr-1 font-mono tabular-nums text-slate-300">
                  <button
                    type="button"
                    disabled={msg.branchIndex === 0}
                    onClick={() => onSwitchBranch(parentKey, msg.branchIndex - 1)}
                    aria-label="Previous response branch"
                    className="tap-press p-1.5 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span>
                    {msg.branchIndex + 1}/{msg.siblingCount}
                  </span>
                  <button
                    type="button"
                    disabled={msg.branchIndex >= msg.siblingCount - 1}
                    onClick={() => onSwitchBranch(parentKey, msg.branchIndex + 1)}
                    aria-label="Next response branch"
                    className="tap-press p-1.5 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onCopy(msg.id, answerText)}
                aria-label="Copy response markdown"
                className="tap-press min-h-[38px] px-2 py-1 rounded-lg inline-flex items-center gap-1 hover:text-slate-200 hover:bg-white/[0.05] cursor-pointer"
              >
                {isCopied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">{isCopied ? 'Copied' : 'Copy'}</span>
              </button>

              {!isStreaming && (
                <button
                  type="button"
                  onClick={() => onRegenerate(msg.id)}
                  aria-label="Regenerate response"
                  className="tap-press min-h-[38px] px-2 py-1 rounded-lg inline-flex items-center gap-1 hover:text-slate-200 hover:bg-white/[0.05] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Regenerate</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onFork(msg.id)}
                aria-label="Fork conversation from this message"
                className="tap-press min-h-[38px] px-2 py-1 rounded-lg inline-flex items-center gap-1 hover:text-slate-200 hover:bg-white/[0.05] cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Fork</span>
              </button>

              <button
                type="button"
                onClick={() => onSpeak(msg.id, answerText)}
                aria-label={isSpeaking ? 'Stop native speech' : 'Speak response'}
                className={`tap-press min-h-[38px] px-2 py-1 rounded-lg inline-flex items-center gap-1 hover:bg-white/[0.05] cursor-pointer ${
                  isSpeaking ? 'text-cyan-400' : 'hover:text-slate-200'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </motion.article>
    );
  }
);
ChatMessageItem.displayName = 'ChatMessageItem';

export const ChatCanvas: React.FC<ChatCanvasProps> = ({
  conversationId,
  messages,
  streamingText,
  isStreaming,
  loadedModel,
  downloadedModels,
  hardware,
  gpuSettings,
  telemetry,
  thermalWarning,
  params,
  errorBanner,
  hasPendingMessage,
  onDismissError,
  onSendMessage,
  onStopGeneration,
  onRegenerate,
  onEditMessage,
  onSwitchBranch,
  onForkConversation,
  onSelectPreset,
  onOpenModelHub,
  onQuickLoadStarter,
  onLoadDownloadedModel,
  onRetryWithModel,
}) => {
  const [composerText, setComposerText] = useState('');
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [attachNotice, setAttachNotice] = useState<string | null>(null);
  const [telemetryExpanded, setTelemetryExpanded] = useState(false);
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [isScrolledDown, setIsScrolledDown] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [openThinkIds, setOpenThinkIds] = useState<Record<string, boolean>>({});
  const [loadingTargetId, setLoadingTargetId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRafRef = useRef<number | null>(null);

  const modelReady = isModelReady(loadedModel);
  const modelLoading = loadedModel?.status === 'loading';

  const quickCandidate = useMemo(
    () => pickAutoLoadCandidate(downloadedModels, hardware?.freeRamMb ?? 4096, gpuSettings),
    [downloadedModels, hardware?.freeRamMb, gpuSettings]
  );

  // Reset scroll lock & editing state when switching conversations
  useEffect(() => {
    setUserScrolledUp(false);
    setEditingMsgId(null);
    setEditDraft('');
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
      setIsScrolledDown(el.scrollTop > 12);
    }
  }, [conversationId]);

  // Smooth rAF-paced auto-scroll that respects manual user scroll-up
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || userScrolledUp) return;
    if (scrollRafRef.current) {
      window.cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = window.requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
      setIsScrolledDown(el.scrollTop > 12);
      scrollRafRef.current = null;
    });
    return () => {
      if (scrollRafRef.current) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [messages.length, streamingText, userScrolledUp]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setUserScrolledUp(distanceFromBottom > 96);
    setIsScrolledDown(el.scrollTop > 12);
  };

  const jumpToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    setUserScrolledUp(false);
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  };

  const handleMarkdownClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-copy-code]');
    if (!target) return;
    const encoded = target.getAttribute('data-copy-code') || '';
    try {
      const codeText = decodeURIComponent(encoded);
      await navigator.clipboard.writeText(codeText);
      const original = target.textContent;
      target.textContent = 'Copied';
      setTimeout(() => {
        target.textContent = original || 'Copy code';
      }, 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const added: MessageAttachment[] = [];
    for (const file of files) {
      if (file.size > 2 * 1024 * 1024) {
        setAttachNotice(`"${file.name}" exceeds the 2 MB inline context injection limit.`);
        continue;
      }
      let textContent = '';
      if (file.name.toLowerCase().endsWith('.pdf')) {
        const buf = await file.arrayBuffer();
        const raw = new TextDecoder('latin1').decode(buf);
        const matches = raw.match(/\(([^()]{4,})\)/g) ?? [];
        textContent =
          matches
            .map((m) => m.slice(1, -1).replace(/\\[nrt]/g, ' '))
            .join(' ')
            .slice(0, 6000) || '[PDF binary attached — minimal extractable plain text streams]';
      } else {
        textContent = (await file.text()).slice(0, 12000);
      }

      added.push({
        name: file.name,
        type: file.type || 'text/plain',
        sizeBytes: file.size,
        content: textContent,
      });
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added]);
      setAttachNotice(null);
    }
  };

  const handleSubmit = () => {
    const trimmed = composerText.trim();
    if ((!trimmed && attachments.length === 0) || isStreaming) return;
    triggerHapticFeedback('light');
    setUserScrolledUp(false);
    onSendMessage(trimmed, attachments);
    setComposerText('');
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleCopyMessage = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore
    }
  }, []);

  const handleSpeakMessage = useCallback(
    (id: string, text: string) => {
      if (speakingId === id) {
        stopNativeSpeech();
        setSpeakingId(null);
        return;
      }
      const res = speakViaNativeHook(text);
      if (res.started) {
        setSpeakingId(id);
      } else {
        setAttachNotice(
          'Native Android Text-to-Speech hook activates inside the Android APK container.'
        );
      }
    },
    [speakingId]
  );

  const handleToggleThink = useCallback((id: string) => {
    setOpenThinkIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleStartEdit = useCallback((id: string, content: string) => {
    setEditingMsgId(id);
    setEditDraft(content);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingMsgId(null);
  }, []);

  const handleCommitEdit = useCallback(
    (id: string, newText: string, msgAttachments: MessageAttachment[]) => {
      onEditMessage(id, newText, msgAttachments);
      setEditingMsgId(null);
    },
    [onEditMessage]
  );

  const triggerInlineLoad = async (model: ModelCatalogItem) => {
    const quant = resolvePreferredQuant(model);
    setLoadingTargetId(model.id);
    try {
      if (hasPendingMessage) {
        await onRetryWithModel(model.id, quant);
      } else {
        await onLoadDownloadedModel(model.id, quant);
      }
    } finally {
      setLoadingTargetId(null);
    }
  };

  const streamingParts = useMemo(() => splitThinkingContent(streamingText), [streamingText]);
  const streamingAnswerHtml = useMemo(
    () => (streamingParts.answer ? renderSafeMarkdown(streamingParts.answer) : ''),
    [streamingParts.answer]
  );

  const recommendedTier = hardware ? recommendTierForHardware(hardware) : 2;
  const presets: Array<{ key: SamplingPresetKey; label: string }> = [
    { key: 'fast', label: 'Fast' },
    { key: 'balanced', label: 'Balanced' },
    { key: 'deep_think', label: 'Deep Think' },
    { key: 'coder', label: 'Coder' },
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 w-full overflow-x-hidden relative">
      {/* Error / Thermal Banners */}
      <AnimatePresence>
        {(errorBanner || thermalWarning) && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="px-3 sm:px-6 pt-2.5 space-y-2 shrink-0 z-10"
          >
            {errorBanner && (
              <div
                role="alert"
                className="max-w-3xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-200"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed break-words">{errorBanner}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!modelReady && quickCandidate && (
                    <button
                      type="button"
                      disabled={Boolean(loadingTargetId) || modelLoading}
                      onClick={() => void triggerInlineLoad(quickCandidate.model)}
                      className="tap-press min-h-[36px] px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      {loadingTargetId === quickCandidate.model.id || modelLoading
                        ? 'Loading...'
                        : hasPendingMessage
                          ? `Load ${quickCandidate.model.name} & Send`
                          : `Load ${quickCandidate.model.name}`}
                    </button>
                  )}
                  {!modelReady && (
                    <button
                      type="button"
                      onClick={onOpenModelHub}
                      className="tap-press min-h-[36px] px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                    >
                      Model Hub
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onDismissError}
                    aria-label="Dismiss error alert"
                    className="tap-press min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-rose-300 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            {thermalWarning && (
              <div className="max-w-3xl mx-auto flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="break-words">{thermalWarning}</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Scroll-Depth Hairline Vignette */}
      <div
        aria-hidden="true"
        style={{ background: 'linear-gradient(to bottom, var(--bg-canvas), transparent)' }}
        className={`pointer-events-none absolute inset-x-0 top-0 h-6 z-10 transition-opacity duration-200 ${
          isScrolledDown ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Center Scrollable Conversation Viewport */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        onClick={handleMarkdownClick}
        className="flex-1 overflow-y-auto overflow-x-hidden smooth-scroll px-3 sm:px-6 py-4 sm:py-6"
      >
        {messages.length === 0 && !isStreaming ? (
          <div className="max-w-2xl mx-auto pt-2 sm:pt-8 pb-6 space-y-5">
            {/* Smart Empty State Surface */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="rounded-2xl studio-surface p-4 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <AssistantEmblem active={modelReady} size="md" />
                    <h1 className="font-display text-lg sm:text-2xl font-semibold text-white tracking-tight">
                      Offline Local AI Ready
                    </h1>
                  </div>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {modelLoading && loadedModel
                      ? `Loading ${loadedModel.name} (${loadedModel.quant}) — ${loadedModel.stage} (${loadedModel.progressPct ?? 0}%)...`
                      : modelReady && loadedModel
                        ? `${loadedModel.name} (${loadedModel.quant}) is active in ${loadedModel.backend.toUpperCase()} memory.`
                        : downloadedModels.length > 0
                          ? 'Downloaded models are stored offline. Tap Load Model beside one below, or send a prompt to auto-load.'
                          : 'No GGUF model is downloaded yet. Load the starter model or browse the Level 1–4 Hub.'}
                  </p>
                </div>

                {modelReady ? (
                  <button
                    type="button"
                    onClick={onOpenModelHub}
                    className="tap-press min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <HardDriveDownload className="w-3.5 h-3.5" />
                    Switch Model
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={modelLoading}
                      onClick={onQuickLoadStarter}
                      className="tap-press min-h-[44px] px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] text-xs font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                    >
                      {modelLoading
                        ? 'Loading...'
                        : downloadedModels.length > 0
                          ? 'Quick Load Best'
                          : 'Load Starter Model'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenModelHub}
                      className="tap-press min-h-[44px] px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer"
                    >
                      Model Hub
                    </button>
                  </div>
                )}
              </div>

              {/* Downloaded Models Quick-Load List (Hairline-Divided, No Nested Cards) */}
              {!modelReady && downloadedModels.length > 0 && (
                <div className="pt-3 border-t border-white/[0.06]">
                  <div className="text-xs font-medium text-slate-400 mb-2">
                    Downloaded on device · {downloadedModels.length}
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {downloadedModels.slice(0, 3).map((model) => {
                      const quant = resolvePreferredQuant(model);
                      const isLoadingThis =
                        loadingTargetId === model.id ||
                        (modelLoading && loadedModel?.modelId === model.id);
                      return (
                        <div
                          key={`empty-dl-${model.id}`}
                          className="flex items-center justify-between gap-2.5 py-2.5 first:pt-1 last:pb-0"
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-medium text-white truncate">
                              {model.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                              Level {model.tier} · {model.parameters} · {quant}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isLoadingThis || modelLoading}
                            onClick={() => void triggerInlineLoad(model)}
                            className="tap-press min-h-[40px] px-3.5 py-1.5 rounded-xl bg-cyan-500/14 hover:bg-cyan-400 hover:text-[var(--accent-fg)] border border-cyan-500/30 text-cyan-300 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                          >
                            {isLoadingThis ? 'Loading...' : 'Load Model'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-slate-400 font-mono tabular-nums">
                <span>Hardware Tier · Level {recommendedTier}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {hardware
                    ? `${formatMbToGb(hardware.freeRamMb)} / ${formatMbToGb(hardware.totalRamMb)} RAM`
                    : 'Probing RAM'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {(gpuSettings?.backend ?? 'vulkan').toUpperCase()} ·{' '}
                  {gpuSettings?.kvCacheType ?? 'Q8_0'} KV
                </span>
              </div>
            </motion.div>

            {/* Quick-Start Capability Prompts */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STARTER_PROMPTS.map((item, idx) => (
                <motion.button
                  key={item.title}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.22,
                    delay: 0.04 + idx * 0.035,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  onClick={() => {
                    if (!isStreaming) {
                      onSendMessage(item.prompt, []);
                    }
                  }}
                  className="group text-left rounded-2xl studio-surface-interactive p-4 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-white">{item.title}</span>
                    <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all duration-150 shrink-0" />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {item.prompt}
                  </p>
                </motion.button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-6 sm:space-y-7 pb-6">
            {messages.map((msg) => (
              <ChatMessageItem
                key={msg.id}
                msg={msg}
                isStreaming={isStreaming}
                isEditing={editingMsgId === msg.id}
                editDraft={editingMsgId === msg.id ? editDraft : ''}
                isThinkOpen={openThinkIds[msg.id] ?? false}
                isCopied={copiedId === msg.id}
                isSpeaking={speakingId === msg.id}
                onStartEdit={handleStartEdit}
                onEditDraftChange={setEditDraft}
                onCancelEdit={handleCancelEdit}
                onCommitEdit={handleCommitEdit}
                onSwitchBranch={onSwitchBranch}
                onToggleThink={handleToggleThink}
                onCopy={handleCopyMessage}
                onRegenerate={onRegenerate}
                onFork={onForkConversation}
                onSpeak={handleSpeakMessage}
              />
            ))}

            {/* Live Streaming Assistant Reply with GPU-composited Animations */}
            {isStreaming && (
              <motion.article
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-2.5 min-w-0"
                aria-live="polite"
              >
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <AssistantEmblem active />
                  <span className="font-medium text-cyan-200 truncate">
                    {loadedModel?.name || 'Local GGUF'}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">
                    ·{' '}
                    {telemetry.decodeTokPerSec > 0
                      ? `${telemetry.decodeTokPerSec.toFixed(1)} tok/s`
                      : 'prefilling'}
                  </span>
                </div>

                <div className="pl-0 sm:pl-8 space-y-2.5 min-w-0">
                  {(streamingParts.thinking || streamingParts.isThinkingOpen) && (
                    <div className="rounded-xl studio-surface border-cyan-500/25 overflow-hidden relative">
                      {streamingParts.isThinkingOpen && (
                        <div className="h-[2px] w-full overflow-hidden bg-white/[0.04]">
                          <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-cyan-400 to-transparent thinking-sweep" />
                        </div>
                      )}
                      <div className="px-3.5 py-2 flex items-center justify-between text-xs font-mono text-cyan-300">
                        <span>
                          {streamingParts.isThinkingOpen
                            ? 'Synthesizing reasoning trace...'
                            : 'Reasoning trace complete'}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {telemetry.decodeTokPerSec > 0
                            ? `${telemetry.decodeTokPerSec.toFixed(1)} tok/s`
                            : 'active'}
                        </span>
                      </div>
                      {streamingParts.thinking && (
                        <div className="px-3.5 pb-3 text-xs text-slate-400 whitespace-pre-wrap leading-relaxed font-mono">
                          {streamingParts.thinking}
                        </div>
                      )}
                    </div>
                  )}

                  {streamingAnswerHtml ? (
                    <div className="relative">
                      <div
                        className="markdown-body"
                        dangerouslySetInnerHTML={{ __html: streamingAnswerHtml }}
                      />
                      <div className="mt-1.5 flex items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                        <span className="stream-caret" aria-hidden="true" />
                        <span>
                          Generating · {telemetry.decodeTokPerSec.toFixed(1)} tok/s
                        </span>
                      </div>
                    </div>
                  ) : (
                    !streamingParts.isThinkingOpen && (
                      <div className="inline-flex items-center gap-3 px-3.5 py-2.5 rounded-xl studio-surface">
                        <div className="flex items-end gap-1 h-4" aria-hidden="true">
                          <span
                            className="w-1 h-4 rounded-full bg-cyan-400 prefill-wave-bar"
                            style={{ animationDelay: '0ms' }}
                          />
                          <span
                            className="w-1 h-4 rounded-full bg-cyan-300 prefill-wave-bar"
                            style={{ animationDelay: '130ms' }}
                          />
                          <span
                            className="w-1 h-4 rounded-full bg-cyan-400 prefill-wave-bar"
                            style={{ animationDelay: '260ms' }}
                          />
                          <span
                            className="w-1 h-4 rounded-full bg-emerald-400 prefill-wave-bar"
                            style={{ animationDelay: '390ms' }}
                          />
                        </div>
                        <span className="text-xs font-mono text-slate-300 tabular-nums">
                          Prefilling prompt KV-cache ({telemetry.ttftMs || '...'}ms)...
                        </span>
                      </div>
                    )
                  )}
                </div>
              </motion.article>
            )}
          </div>
        )}
      </div>

      {/* Floating Jump to Bottom with Spring Pop-in */}
      <AnimatePresence>
        {userScrolledUp && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            onClick={jumpToBottom}
            aria-label="Jump to bottom of conversation"
            className="tap-press absolute right-3 sm:right-5 bottom-32 z-20 min-h-[40px] px-3.5 py-2 rounded-full bg-[var(--bg-elevated)] backdrop-blur-xl border border-[var(--border-strong)] text-xs font-medium text-white shadow-[0_14px_34px_-10px_rgba(0,0,0,0.45)] flex items-center gap-1.5 hover:bg-[var(--bg-surface)] cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5 text-cyan-300" />
            <span>{isStreaming ? 'New reply' : 'Jump to bottom'}</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Bottom Composer & Compact Live Telemetry HUD */}
      <div className="shrink-0 px-3 sm:px-6 pb-2 sm:pb-safe pt-1.5 studio-chrome-glass backdrop-blur-xl border-t border-[var(--border-subtle)]">
        <div className="max-w-3xl mx-auto space-y-1.5">
          {/* Single-Row Telemetry & Sliding Preset Strip */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 text-xs min-w-0">
            <button
              type="button"
              onClick={() => setTelemetryExpanded((v) => !v)}
              aria-expanded={telemetryExpanded}
              className="tap-press min-h-[28px] inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-[var(--border-default)] text-[11px] sm:text-xs text-slate-300 font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Cpu className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-cyan-400 shrink-0" />
              <span>{telemetry.decodeTokPerSec.toFixed(1)} tok/s</span>
              <span className="hidden sm:inline text-slate-500">·</span>
              <span className="hidden sm:inline">
                {telemetry.contextUsed.toLocaleString()}/{telemetry.contextMax.toLocaleString()} ctx
              </span>
              <span className="hidden sm:inline text-slate-500">·</span>
              <span className="hidden sm:inline">{telemetry.deviceTempC}°C</span>
              {telemetryExpanded ? (
                <ChevronDown className="w-3 h-3 shrink-0" />
              ) : (
                <ChevronUp className="w-3 h-3 shrink-0" />
              )}
            </button>

            <div className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar min-w-0">
              {presets.map((p) => {
                const active = params.preset === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => onSelectPreset(p.key)}
                    className={`tap-press relative min-h-[28px] px-2 sm:px-2.5 py-0.5 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      active ? 'text-cyan-200' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="chat-preset-pill"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                        className="absolute inset-0 rounded-lg bg-cyan-500/15 border border-cyan-500/25"
                      />
                    )}
                    <span className="relative z-10">{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence initial={false}>
            {telemetryExpanded && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-2.5 rounded-xl studio-surface text-[11px] font-mono tabular-nums">
                  <div>
                    <div className="text-slate-500">Decode</div>
                    <div className="text-slate-100 font-medium">{telemetry.decodeTokPerSec} tok/s</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Prefill</div>
                    <div className="text-slate-100 font-medium">
                      {telemetry.prefillTokPerSec} tok/s
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">TTFT</div>
                    <div className="text-slate-100 font-medium">{telemetry.ttftMs} ms</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Context</div>
                    <div className="text-slate-100 font-medium">
                      {telemetry.contextUsed}/{telemetry.contextMax}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Active RAM</div>
                    <div className="text-slate-100 font-medium">
                      {formatMbToGb(telemetry.activeRamMb)} / {formatMbToGb(telemetry.totalRamMb)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Thermal</div>
                    <div
                      className={`font-medium ${
                        telemetry.deviceTempC >= 43 ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {telemetry.deviceTempC}°C ({telemetry.thermalStatus})
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {attachNotice && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg studio-surface text-xs text-slate-300">
              <span className="break-words">{attachNotice}</span>
              <button
                type="button"
                onClick={() => setAttachNotice(null)}
                className="tap-press text-slate-400 hover:text-white shrink-0 cursor-pointer"
                aria-label="Dismiss attachment notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att, idx) => (
                <div
                  key={`${att.name}-${idx}`}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-default)] text-xs text-slate-200 font-mono"
                >
                  <Paperclip className="w-3 h-3 text-cyan-400" />
                  <span className="truncate max-w-[160px]">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Remove attachment ${att.name}`}
                    className="tap-press text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Main Input Capsule */}
          <div className="flex items-end gap-1.5 sm:gap-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-default)] focus-within:border-cyan-500/55 shadow-[0_8px_24px_-14px_rgba(0,0,0,0.4),inset_0_1px_0_var(--specular-edge)] p-1.5 sm:p-2 min-w-0 transition-colors">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.py,.js,.ts,.tsx,.md,.json,.csv,.pdf,.kt"
              onChange={handleAttachFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach local file context"
              title="Attach local .txt, .py, .js, .md, or .pdf context"
              className="tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] shrink-0 cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>

            <label htmlFor="chat-composer" className="sr-only">
              Message offline local AI
            </label>
            <textarea
              id="chat-composer"
              ref={textareaRef}
              rows={1}
              value={composerText}
              onChange={(e) => {
                setComposerText(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                modelReady && loadedModel
                  ? `Message ${loadedModel.name}...`
                  : downloadedModels.length > 0
                    ? 'Type a prompt (auto-loads model)...'
                    : 'Load a GGUF model to chat...'
              }
              className="flex-1 min-w-0 bg-transparent py-2.5 px-1 text-sm text-white placeholder:text-slate-500 placeholder:truncate focus:outline-none resize-none max-h-[140px]"
            />

            {isStreaming ? (
              <button
                key="stop-btn"
                type="button"
                onClick={onStopGeneration}
                aria-label="Stop generation"
                className="tap-press min-h-[44px] min-w-[44px] px-3 flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span className="hidden sm:inline">Stop</span>
              </button>
            ) : (
              <button
                key="send-btn"
                type="button"
                onClick={handleSubmit}
                disabled={!composerText.trim() && attachments.length === 0}
                aria-label="Send message"
                className="tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:bg-white/[0.06] disabled:text-slate-500 text-[var(--accent-fg)] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] disabled:shadow-none shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
