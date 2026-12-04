import React, { useState } from 'react';
import { Bot, MessageSquarePlus, Plus, Trash2 } from 'lucide-react';
import type { Persona, SamplingPresetKey } from '../types';

interface PersonasViewProps {
  personas: Persona[];
  onCreatePersona: (payload: Omit<Persona, 'id' | 'createdAt'>) => Promise<void>;
  onDeletePersona: (id: string) => Promise<void>;
  onStartChatWithPersona: (persona: Persona) => void;
}

export const PersonasView: React.FC<PersonasViewProps> = ({
  personas,
  onCreatePersona,
  onDeletePersona,
  onStartChatWithPersona,
}) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Custom');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [defaultPreset, setDefaultPreset] = useState<SamplingPresetKey>('balanced');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !systemPrompt.trim()) {
      setError('Persona name and system prompt are required.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onCreatePersona({
        name: name.trim(),
        category: category.trim() || 'Custom',
        description: description.trim() || 'Offline custom system persona.',
        systemPrompt: systemPrompt.trim(),
        defaultPreset,
      });
      setName('');
      setDescription('');
      setSystemPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save persona.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    setDeletingId(id);
    try {
      await onDeletePersona(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete persona.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto overflow-x-hidden smooth-scroll px-4 sm:px-8 py-5 sm:py-6 pb-safe">
      <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6 min-w-0">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Offline System Personas
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-400">
            Save reusable system prompts and sampling presets in local SQLite storage.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
          {/* Create Persona Form */}
          <form onSubmit={handleSubmit} className="rounded-2xl studio-surface p-5 space-y-4 h-fit">
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-cyan-400" />
              New System Persona
            </h2>

            {error && (
              <div
                role="alert"
                className="px-3 py-2 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs text-rose-200"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="persona-name" className="block text-xs font-medium text-slate-300 mb-1">
                Persona Name
              </label>
              <input
                id="persona-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Vulkan Shader Tuner"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] focus:border-cyan-500/60 focus:outline-none text-xs text-white transition-colors"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="persona-cat" className="block text-xs font-medium text-slate-300 mb-1">
                  Category
                </label>
                <input
                  id="persona-cat"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] focus:border-cyan-500/60 focus:outline-none text-xs text-white transition-colors"
                />
              </div>
              <div>
                <label
                  htmlFor="persona-preset"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Sampling Preset
                </label>
                <select
                  id="persona-preset"
                  value={defaultPreset}
                  onChange={(e) => setDefaultPreset(e.target.value as SamplingPresetKey)}
                  className="w-full min-h-[42px] px-2.5 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] text-xs text-white"
                >
                  <option value="fast">Fast</option>
                  <option value="balanced">Balanced</option>
                  <option value="deep_think">Deep Think</option>
                  <option value="coder">Coder</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="persona-desc" className="block text-xs font-medium text-slate-300 mb-1">
                Short Description
              </label>
              <input
                id="persona-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Concise summary of this persona..."
                className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] focus:border-cyan-500/60 focus:outline-none text-xs text-white transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="persona-prompt"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                System Prompt
              </label>
              <textarea
                id="persona-prompt"
                rows={4}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="You are an expert..."
                className="w-full rounded-xl bg-[var(--bg-inset)] border border-[var(--border-default)] focus:border-cyan-500/60 focus:outline-none p-3 text-xs text-white resize-y transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="tap-press w-full min-h-[44px] rounded-xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Save Persona'}
            </button>
          </form>

          {/* Persona Cards List */}
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 h-fit">
            {personas.map((persona) => (
              <article
                key={persona.id}
                className="rounded-2xl studio-surface p-5 flex flex-col justify-between gap-4 hover:border-white/[0.13] transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400 font-mono">
                    <span>
                      {persona.category} · {persona.defaultPreset}
                    </span>
                    <Bot className="w-4 h-4 text-cyan-400" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-white">
                    {persona.name}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{persona.description}</p>
                  <p className="text-[11px] font-mono text-slate-500 line-clamp-3 pt-2 border-t border-white/[0.06]">
                    {persona.systemPrompt}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-white/[0.06]">
                  <button
                    type="button"
                    disabled={deletingId === persona.id}
                    onClick={() => void handleDelete(persona.id)}
                    aria-label={`Delete persona ${persona.name}`}
                    className="tap-press min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartChatWithPersona(persona)}
                    className="tap-press min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-cyan-400 hover:text-[var(--accent-fg)] text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    Use in Chat
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
