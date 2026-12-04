import React from 'react';
import {
  Activity,
  Bot,
  Cpu,
  HardDriveDownload,
  MessageSquarePlus,
  Pin,
  Search,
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
  onClose: () => void;
  onSelectView: (view: ActiveView) => void;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onSearchChange: (q: string) => void;
  onTogglePin: (id: string, pinned: boolean) => void;
  onDeleteConversation: (id: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  activeView,
  conversations,
  activeConversationId,
  searchQuery,
  hardware,
  onClose,
  onSelectView,
  onSelectConversation,
  onNewChat,
  onSearchChange,
  onTogglePin,
  onDeleteConversation,
}) => {
  const grouped = groupConversationsByDate(conversations);

  const navItems: Array<{ id: ActiveView; label: string; icon: React.ReactNode }> = [
    { id: 'models', label: 'Model Hub (L1–L4)', icon: <HardDriveDownload className="w-4 h-4" /> },
    { id: 'gpu', label: 'GPU Studio', icon: <Cpu className="w-4 h-4" /> },
    { id: 'personas', label: 'System Personas', icon: <Bot className="w-4 h-4" /> },
    { id: 'benchmarks', label: 'Benchmarks', icon: <Activity className="w-4 h-4" /> },
    { id: 'android', label: 'Android & APK', icon: <Smartphone className="w-4 h-4" /> },
  ];

  const renderGroup = (label: string, items: Conversation[]) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-4">
        <div className="px-2.5 pb-1.5 text-xs font-medium text-slate-500">{label}</div>
        <div className="space-y-0.5">
          {items.map((conv) => {
            const isSelected = activeView === 'chat' && conv.id === activeConversationId;
            return (
              <div
                key={conv.id}
                className={`group flex items-center gap-1 rounded-xl px-2 py-1 transition-colors ${
                  isSelected
                    ? 'bg-white/[0.08] text-white'
                    : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectConversation(conv.id);
                    onSelectView('chat');
                  }}
                  className="flex-1 min-w-0 py-1.5 text-left cursor-pointer"
                >
                  <div className="text-sm font-medium truncate">{conv.title}</div>
                  {conv.snippet && (
                    <div className="text-xs text-slate-500 truncate mt-0.5">{conv.snippet}</div>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onTogglePin(conv.id, !conv.pinned)}
                  aria-label={conv.pinned ? `Unpin '${conv.title}'` : `Pin '${conv.title}'`}
                  className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-opacity cursor-pointer ${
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
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 opacity-75 lg:opacity-0 lg:group-hover:opacity-100 hover:text-rose-400 transition-opacity cursor-pointer"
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

  return (
    <>
      {/* Mobile Scrim */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Conversation history and workspace navigation"
        className={`fixed inset-y-0 left-0 z-50 w-[min(86vw,288px)] bg-[#0C0E15] border-r border-white/[0.08] flex flex-col transition-transform duration-200 ease-out lg:static lg:z-auto ${
          open ? 'translate-x-0' : '-translate-x-full lg:hidden'
        }`}
      >
        {/* Top New Chat + Mobile Close */}
        <div className="p-3 flex items-center gap-2 border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onSelectView('chat');
            }}
            className="flex-1 min-h-[44px] flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-[#05080D] font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" />
            New Chat
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation sidebar"
            className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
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
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl bg-[#12151E] border border-white/[0.08] focus:border-cyan-500/60 focus:outline-none text-sm text-slate-100 placeholder:text-slate-500"
            />
          </div>
        </div>

        {/* Quick Workspace Navigation */}
        <nav className="px-3 pb-2 space-y-0.5 border-b border-white/[0.06]" aria-label="Workspace modules">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`w-full min-h-[40px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Date-Grouped History */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3">
          {conversations.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              {searchQuery ? 'No matching messages in SQLite FTS5 index.' : 'No offline conversations yet.'}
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

        {/* Bottom Hardware Memory Summary */}
        {hardware && (
          <div className="p-3 pb-safe border-t border-white/[0.06] bg-[#090A0F]/70 text-xs text-slate-400">
            <div className="flex items-center justify-between font-medium text-slate-300">
              <span className="truncate">{hardware.deviceModel}</span>
              <span className="font-mono tabular-nums text-slate-400 shrink-0">
                {hardware.batteryTempC}°C
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between font-mono tabular-nums text-[11px] text-slate-500">
              <span>
                {formatMbToGb(hardware.freeRamMb)} free / {formatMbToGb(hardware.totalRamMb)}
              </span>
              <span>{hardware.storageFreeGb} GB disk</span>
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
