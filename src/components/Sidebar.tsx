import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bot,
  Cpu,
  HardDriveDownload,
  MessageSquarePlus,
  Palette,
  Pin,
  Search,
  Settings,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type { ActiveView, Conversation, HardwareProfile } from '../types';
import { formatMbToGb, groupConversationsByDate } from '../lib/hardwareRules';

interface SidebarProps {
  open: boolean;
  activeView: ActiveView;
  conversations: Conversation[];
  activeConversationId: string | null;
  searchQuery: string;
  hardware: HardwareProfile | null;
  activeThemeName: string;
  onClose: () => void;
  onSelectView: (view: ActiveView) => void;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onSearchChange: (q: string) => void;
  onTogglePin: (id: string, pinned: boolean) => void;
  onDeleteConversation: (id: string) => void;
  onOpenThemePicker: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  activeView,
  conversations,
  activeConversationId,
  searchQuery,
  hardware,
  activeThemeName,
  onClose,
  onSelectView,
  onSelectConversation,
  onNewChat,
  onSearchChange,
  onTogglePin,
  onDeleteConversation,
  onOpenThemePicker,
}) => {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!open || isDesktop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, isDesktop, onClose]);

  const grouped = groupConversationsByDate(conversations);

  const navItems: Array<{ id: ActiveView; label: string; icon: React.ReactNode }> = [
    { id: 'models', label: 'Model Hub (L1–L4)', icon: <HardDriveDownload className="w-4 h-4" /> },
    { id: 'gpu', label: 'GPU Studio', icon: <Cpu className="w-4 h-4" /> },
    { id: 'personas', label: 'System Personas', icon: <Bot className="w-4 h-4" /> },
    { id: 'benchmarks', label: 'Benchmarks', icon: <Activity className="w-4 h-4" /> },
    { id: 'android', label: 'Android & APK', icon: <Smartphone className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const usedRamPct = hardware
    ? Math.min(100, Math.max(4, Math.round((hardware.usedRamMb / Math.max(1, hardware.totalRamMb)) * 100)))
    : 0;

  const renderGroup = (label: string, items: Conversation[]) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-4">
        <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-500">{label}</div>
        <div className="space-y-0.5">
          {items.map((conv) => {
            const isSelected = activeView === 'chat' && conv.id === activeConversationId;
            return (
              <div
                key={conv.id}
                className={`group relative flex items-center gap-1 rounded-xl px-2 py-0.5 transition-colors ${
                  isSelected
                    ? 'bg-white/[0.085] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                    : 'text-slate-300 hover:bg-white/[0.045] hover:text-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    onSelectView('chat');
                  }}
                  className="tap-press flex-1 min-w-0 py-1.5 pl-1 text-left cursor-pointer"
                >
                  <div className="text-[13.5px] font-medium truncate leading-snug">
                    {conv.title}
                  </div>
                  {conv.snippet && (
                    <div className="text-[11.5px] text-slate-500 truncate mt-0.5">
                      {conv.snippet}
                    </div>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePin(conv.id, !conv.pinned)}
                  aria-label={conv.pinned ? `Unpin '${conv.title}'` : `Pin '${conv.title}'`}
                  className={`tap-press min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-opacity cursor-pointer ${
                    conv.pinned
                      ? 'text-cyan-400 opacity-100'
                      : 'text-slate-400 opacity-75 lg:opacity-0 lg:group-hover:opacity-100 hover:text-slate-200'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteConversation(conv.id)}
                  aria-label={`Delete '${conv.title}'`}
                  className="tap-press min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 opacity-75 lg:opacity-0 lg:group-hover:opacity-100 hover:text-rose-400 transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const sidebarInner = (
    <>
      {/* Top New Chat + Mobile Close */}
      <div className="p-3 flex items-center gap-2 border-b border-white/[0.06]">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onSelectView('chat');
          }}
          className="tap-press flex-1 min-h-[44px] flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-[var(--accent-fg)] font-semibold text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4" />
          New Chat
        </button>
        {!isDesktop && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation sidebar"
            className="tap-press min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* FTS5 Search Input */}
      <div className="p-3 pb-2">
        <label htmlFor="fts5-search" className="sr-only">
          Search offline conversations (SQLite FTS5)
        </label>
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 pointer-events-none" />
          <input
            id="fts5-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search offline chats..."
            className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-default)] focus:border-cyan-500/60 focus:outline-none text-sm text-slate-100 placeholder:text-slate-500 transition-colors"
          />
        </div>
      </div>

      {/* Quick Workspace Navigation with Sliding Active Pill */}
      <nav
        className="px-3 pb-2.5 space-y-0.5 border-b border-white/[0.06]"
        aria-label="Workspace modules"
      >
        {navItems.map((item) => {
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`tap-press relative w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap cursor-pointer ${
                active ? 'text-cyan-200' : 'text-slate-300 hover:text-white hover:bg-white/[0.04]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-nav-active"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-cyan-500/14 border border-cyan-500/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                />
              )}
              <span className="relative z-10 flex items-center gap-2.5">
                <span className={active ? 'text-cyan-300' : 'text-slate-400'}>{item.icon}</span>
                <span>{item.label}</span>
              </span>
            </button>
          );
        })}
      </nav>

      {/* Scrollable Date-Grouped History */}
      <div className="flex-1 overflow-y-auto smooth-scroll px-2.5 py-3">
        {conversations.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-slate-500">
            {searchQuery
              ? 'No matching messages in SQLite FTS5 index.'
              : 'No offline conversations yet.'}
          </div>
        ) : (
          <>
            {renderGroup('Pinned', grouped.pinned)}
            {renderGroup('Today', grouped.today)}
            {renderGroup('Previous 7 Days', grouped.previous7Days)}
            {renderGroup('Older', grouped.older)}
          </>
        )}
      </div>

      {/* Bottom Theme Switcher & Hardware Memory Summary */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-chrome)] pb-safe">
        <div className="px-3 pt-2.5 pb-1">
          <button
            type="button"
            onClick={onOpenThemePicker}
            className="tap-press w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2 text-slate-200 font-medium">
              <Palette className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span>Theme</span>
            </span>
            <span className="text-[11px] font-mono text-slate-400 truncate max-w-[120px]">
              {activeThemeName}
            </span>
          </button>
        </div>

        {hardware && (
          <div className="p-3 pt-2 text-xs text-slate-400">
            <div className="flex items-center justify-between font-medium text-slate-200">
              <span className="truncate">{hardware.deviceModel}</span>
              <span className="font-mono tabular-nums text-slate-400 shrink-0">
                {hardware.batteryTempC}°C
              </span>
            </div>
            <div className="mt-1.5 h-1 rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className="h-full rounded-full bg-cyan-400/75 transition-all duration-300"
                style={{ width: `${usedRamPct}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono tabular-nums text-[11px] text-slate-500">
              <span>
                {formatMbToGb(hardware.freeRamMb)} free / {formatMbToGb(hardware.totalRamMb)}
              </span>
              <span>{hardware.storageFreeGb} GB disk</span>
            </div>
          </div>
        )}
      </div>
    </>
  );

  if (isDesktop) {
    return (
      <AnimatePresence initial={false}>
        {open && (
          <motion.aside
            key="desktop-sidebar"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 284, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            aria-label="Conversation history and workspace navigation"
            className="shrink-0 overflow-hidden bg-[var(--bg-chrome)] border-r border-[var(--border-subtle)]"
          >
            <div className="w-[284px] h-full flex flex-col">{sidebarInner}</div>
          </motion.aside>
        )}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="mobile-sidebar-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            key="mobile-sidebar-sheet"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 420, damping: 38 }}
            aria-label="Conversation history and workspace navigation"
            className="fixed inset-y-0 left-0 z-50 w-[min(86vw,292px)] bg-[var(--bg-chrome)] border-r border-[var(--border-default)] shadow-2xl flex flex-col"
          >
            {sidebarInner}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
