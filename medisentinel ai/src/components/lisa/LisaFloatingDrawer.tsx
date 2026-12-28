import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Maximize2, Send, Sparkles, X } from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import {
  buildLisaContextSnapshot,
  fetchLisaStatus,
  LisaChatTurn,
  sendLisaMessage,
} from '../../lib/lisaClient';
import { LisaMarkdown } from './LisaMarkdown';

interface DrawerMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface LisaFloatingDrawerProps {
  isOpen: boolean;
  onToggle: (open: boolean) => void;
  activeViewLabel: string;
  focusEntity?: string | null;
  pendingPrompt?: string | null;
  onClearPendingPrompt?: () => void;
  onOpenFullWorkspace: (prompt?: string) => void;
}

export const LisaFloatingDrawer: React.FC<LisaFloatingDrawerProps> = ({
  isOpen,
  onToggle,
  activeViewLabel,
  focusEntity,
  pendingPrompt,
  onClearPendingPrompt,
  onOpenFullWorkspace,
}) => {
  const { facilities, medicines, inventory, alerts, recommendations, currentUser } = useMediSentinel();
  const [messages, setMessages] = useState<DrawerMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const handledPrompt = useRef<string | null>(null);

  const snapshot = useMemo(
    () => buildLisaContextSnapshot({ facilities, medicines, inventory, alerts, recommendations }),
    [facilities, medicines, inventory, alerts, recommendations]
  );

  useEffect(() => {
    if (isOpen && configured === null) {
      fetchLisaStatus().then((s) => setConfigured(s.configured));
    }
  }, [isOpen, configured]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, sending, isOpen]);

  const sendQuick = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || sending) return;
    setError(null);

    const history: LisaChatTurn[] = messages.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const userMsg: DrawerMessage = {
      id: `du_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput('');
    setSending(true);

    try {
      const res = await sendLisaMessage({
        message: trimmed,
        history,
        contextSummary: snapshot.summaryText,
        activeView: activeViewLabel,
        focusEntity: focusEntity || undefined,
        userRole: currentUser?.role,
        userName: currentUser?.displayName,
        containsSimulated: snapshot.metrics.containsSimulated,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `da_${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          timestamp: res.timestamp,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach LISA backend service.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (isOpen && pendingPrompt && pendingPrompt !== handledPrompt.current) {
      handledPrompt.current = pendingPrompt;
      sendQuick(pendingPrompt);
      onClearPendingPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, pendingPrompt]);

  return (
    <>
      {/* Floating Trigger Button */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => onToggle(true)}
          className="fixed bottom-5 right-5 z-40 h-12 px-4 rounded-full bg-[#0B1E3B] dark:bg-cyan-600 hover:bg-[#163059] dark:hover:bg-cyan-500 text-white shadow-xl border border-cyan-400/35 flex items-center gap-2 text-xs font-semibold transition-all hover:scale-[1.03] no-print"
          aria-label="Open LISA AI assistant"
        >
          <Sparkles className="w-4 h-4 text-cyan-300 dark:text-white" />
          <span>Ask LISA</span>
        </button>
      )}

      {/* Slide-Over Glass Drawer */}
      {isOpen && (
        <div
          className="fixed bottom-4 right-4 z-50 w-[min(420px,calc(100vw-2rem))] h-[min(600px,calc(100vh-5rem))] ms-glass-strong rounded-2xl flex flex-col overflow-hidden no-print"
          role="dialog"
          aria-label="LISA AI assistant drawer"
        >
          <div className="px-4 py-3 border-b border-[var(--ms-glass-edge)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--ms-text-primary)] leading-tight truncate">
                  LISA Assistant
                </p>
                <p className="text-[10px] text-[var(--ms-text-muted)] truncate">
                  {focusEntity ? `Focused: ${focusEntity}` : `Viewing: ${activeViewLabel}`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onToggle(false);
                  onOpenFullWorkspace();
                }}
                className="p-1.5 rounded-lg text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)] hover:bg-slate-500/10"
                title="Expand to full workspace"
                aria-label="Expand LISA to full workspace"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onToggle(false)}
                className="p-1.5 rounded-lg text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)] hover:bg-slate-500/10"
                aria-label="Close LISA drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {configured === false && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                Gemini API key is not configured on the server yet. LISA requires <code className="font-mono">GEMINI_API_KEY</code> to answer.
              </div>
            )}

            {messages.length === 0 && (
              <div className="space-y-2 py-2">
                <p className="text-xs text-[var(--ms-text-secondary)]">
                  Ask about current stock levels, shortages, or redistribution opportunities on this screen:
                </p>
                {[
                  `Summarize key risks visible from ${activeViewLabel}`,
                  'Which essential medicines are critically low right now?',
                  'What is the highest-priority redistribution transfer?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendQuick(q)}
                    className="w-full text-left ms-glass-subtle hover:border-cyan-500/40 rounded-xl px-3 py-2 text-[11px] text-[var(--ms-text-primary)] transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[92%] rounded-2xl px-3 py-2 ${
                    m.role === 'user'
                      ? 'bg-[#0B1E3B] dark:bg-cyan-600/30 text-white text-xs'
                      : 'ms-glass-subtle'
                  }`}
                >
                  {m.role === 'user' ? (
                    <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>
                  ) : (
                    <LisaMarkdown text={m.text} />
                  )}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-2 text-[11px] text-[var(--ms-text-muted)] px-1">
                <div className="w-3.5 h-3.5 border-2 border-cyan-500/30 border-t-cyan-500 rounded-full animate-spin" />
                LISA is analyzing live records…
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2 text-[11px] text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="p-3 border-t border-[var(--ms-glass-edge)] flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendQuick();
                }
              }}
              rows={2}
              placeholder="Ask LISA anything about your data…"
              className="ms-input flex-1 rounded-xl px-3 py-2 text-xs resize-none"
              disabled={sending}
            />
            <button
              type="button"
              onClick={() => sendQuick()}
              disabled={sending || !input.trim()}
              className="h-10 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-white shrink-0"
              aria-label="Send quick message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
