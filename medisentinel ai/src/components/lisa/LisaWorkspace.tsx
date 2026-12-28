import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  Database,
  FileBarChart2,
  Map as MapIcon,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { AppRoute } from '../../types/medisentinel';
import {
  buildLisaContextSnapshot,
  fetchLisaStatus,
  LisaChatTurn,
  LisaStatus,
  sendLisaMessage,
} from '../../lib/lisaClient';
import { LisaMarkdown } from './LisaMarkdown';

interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  model?: string;
}

interface ConversationThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: ConversationMessage[];
}

const STORAGE_KEY = 'medisentinel_lisa_threads_v2';

const SUGGESTED_PROMPTS = [
  {
    title: 'National medicine status',
    prompt: 'Provide a concise briefing of national medicine availability across Rwanda based strictly on current records.',
  },
  {
    title: 'Critical shortages',
    prompt: 'Which facilities currently face critical medicine shortages or stock-outs, and what essential medicines are affected?',
  },
  {
    title: 'Excess inventory',
    prompt: 'Identify facilities holding excess medicine stock and note any batches expiring soon.',
  },
  {
    title: 'Redistribution opportunities',
    prompt: 'Summarize the highest-priority redistribution recommendations, including donor reserves, target deficits, and distances.',
  },
  {
    title: 'District performance',
    prompt: 'Compare district-level reporting health, critical shortages, and excess capacity in a compact summary table.',
  },
  {
    title: 'Generate executive report',
    prompt: 'Draft an executive ministerial briefing memo covering key stock risks, open alerts, and recommended actions.',
  },
];

function loadThreads(): ConversationThread[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveThreads(threads: ConversationThread[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(threads.slice(0, 25)));
  } catch {
    // Ignore storage quota issues
  }
}

function createEmptyThread(): ConversationThread {
  return {
    id: `lisa_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'New intelligence brief',
    updatedAt: new Date().toISOString(),
    messages: [],
  };
}

interface LisaWorkspaceProps {
  onNavigate: (route: AppRoute) => void;
  initialPrompt?: string | null;
  focusEntity?: string | null;
  onClearInitialPrompt?: () => void;
}

export const LisaWorkspace: React.FC<LisaWorkspaceProps> = ({
  onNavigate,
  initialPrompt,
  focusEntity,
  onClearInitialPrompt,
}) => {
  const { facilities, medicines, inventory, alerts, recommendations, currentUser } = useMediSentinel();
  const [threads, setThreads] = useState<ConversationThread[]>(() => {
    const stored = loadThreads();
    return stored.length > 0 ? stored : [createEmptyThread()];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const stored = loadThreads();
    return stored.length > 0 ? stored[0].id : '';
  });
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<LisaStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const handledPromptRef = useRef<string | null>(null);

  const snapshot = useMemo(
    () => buildLisaContextSnapshot({ facilities, medicines, inventory, alerts, recommendations }),
    [facilities, medicines, inventory, alerts, recommendations]
  );

  useEffect(() => {
    if (!activeThreadId && threads.length > 0) {
      setActiveThreadId(threads[0].id);
    }
  }, [activeThreadId, threads]);

  useEffect(() => {
    saveThreads(threads);
  }, [threads]);

  const checkStatus = async () => {
    setStatusLoading(true);
    const s = await fetchLisaStatus();
    setStatus(s);
    setStatusLoading(false);
  };

  useEffect(() => {
    checkStatus();
  }, []);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeThread?.messages.length, sending]);

  const handleNewChat = () => {
    const next = createEmptyThread();
    setThreads((prev) => [next, ...prev]);
    setActiveThreadId(next.id);
    setError(null);
  };

  const handleDeleteThread = (id: string) => {
    setThreads((prev) => {
      const remaining = prev.filter((t) => t.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptyThread();
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === id) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  };

  const sendMessage = async (textOverride?: string, targetThreadId?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || sending) return;
    setError(null);

    const threadId = targetThreadId || activeThread?.id;
    if (!threadId) return;

    const currentThread = threads.find((t) => t.id === threadId);
    const history: LisaChatTurn[] = (currentThread?.messages || []).slice(-14).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const userMsg: ConversationMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              title: t.messages.length === 0 ? trimmed.slice(0, 44) : t.title,
              updatedAt: userMsg.timestamp,
              messages: [...t.messages, userMsg],
            }
          : t
      )
    );
    if (!textOverride) setInput('');
    setSending(true);

    try {
      const result = await sendLisaMessage({
        message: trimmed,
        history,
        contextSummary: snapshot.summaryText,
        activeView: 'LISA AI Workspace',
        focusEntity: focusEntity || undefined,
        userRole: currentUser?.role,
        userName: currentUser?.displayName,
        containsSimulated: snapshot.metrics.containsSimulated,
      });

      const assistantMsg: ConversationMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: result.reply,
        timestamp: result.timestamp,
        model: result.model,
      };

      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? { ...t, updatedAt: assistantMsg.timestamp, messages: [...t.messages, assistantMsg] }
            : t
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach LISA backend service.');
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && initialPrompt !== handledPromptRef.current) {
      handledPromptRef.current = initialPrompt;
      const fresh = createEmptyThread();
      setThreads((prev) => [fresh, ...prev]);
      setActiveThreadId(fresh.id);
      setInput('');
      setTimeout(() => {
        sendMessage(initialPrompt, fresh.id);
        onClearInitialPrompt?.();
      }, 60);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
            Logistics Intelligence & Strategic Assistant
          </p>
          <h1 className="text-xl font-bold text-[var(--ms-text-primary)] tracking-tight">
            LISA AI Workspace
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="ms-glass-subtle px-3 py-1.5 rounded-lg inline-flex items-center gap-2 text-[var(--ms-text-secondary)]">
            <span
              className={`w-2 h-2 rounded-full ${
                statusLoading
                  ? 'bg-slate-400 animate-pulse'
                  : status?.configured
                  ? 'bg-emerald-500'
                  : 'bg-amber-500'
              }`}
            />
            {statusLoading
              ? 'Checking AI service…'
              : status?.configured
              ? `Connected · ${status.model}`
              : 'API key not configured'}
          </span>
          <button
            type="button"
            onClick={checkStatus}
            className="ms-glass-subtle p-1.5 rounded-lg text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)] transition-colors"
            title="Refresh AI service status"
            aria-label="Refresh AI service status"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 3-Column Glassmorphic AI Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 min-h-[calc(100vh-12.5rem)]">
        {/* Left: Conversation History */}
        <aside className="xl:col-span-3 ms-glass rounded-2xl p-3 flex flex-col max-h-[340px] xl:max-h-[calc(100vh-12.5rem)]">
          <button
            type="button"
            onClick={handleNewChat}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white transition-colors mb-3"
          >
            <MessageSquarePlus className="w-4 h-4" />
            New Briefing
          </button>

          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ms-text-muted)] px-2 mb-2">
            Saved Sessions
          </p>

          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {threads.map((t) => {
              const isActive = activeThread?.id === t.id;
              return (
                <div
                  key={t.id}
                  className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-cyan-500/15 border border-cyan-500/35 text-[var(--ms-text-primary)] font-medium'
                      : 'border border-transparent text-[var(--ms-text-secondary)] hover:bg-slate-500/10'
                  }`}
                  onClick={() => {
                    setActiveThreadId(t.id);
                    setError(null);
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate">{t.title}</p>
                    <p className="text-[10px] text-[var(--ms-text-muted)] tabular-nums">
                      {t.messages.length} msg · {t.updatedAt.slice(5, 10)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteThread(t.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--ms-text-muted)] hover:text-red-500 transition-opacity"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center: Main Chat Surface */}
        <section className="xl:col-span-6 ms-glass rounded-2xl flex flex-col overflow-hidden min-h-[520px] xl:max-h-[calc(100vh-12.5rem)]">
          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {!activeThread || activeThread.messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center py-6">
                <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center mb-4">
                  <Sparkles className="w-6 h-6 text-cyan-600 dark:text-cyan-300" />
                </div>
                <h2 className="text-lg font-bold text-[var(--ms-text-primary)] mb-1">
                  Ask LISA about Rwanda&apos;s healthcare supply
                </h2>
                <p className="text-xs text-[var(--ms-text-secondary)] max-w-md mb-5 leading-relaxed">
                  LISA analyzes live inventory records, shortage alerts, district reporting status, and redistribution opportunities strictly from your workspace database.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {SUGGESTED_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => sendMessage(item.prompt)}
                      className="text-left ms-glass-subtle hover:border-cyan-500/45 rounded-xl p-3 transition-all group"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-semibold text-[var(--ms-text-primary)]">
                          {item.title}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300 opacity-60 group-hover:translate-x-0.5 group-hover:opacity-100 transition-all" />
                      </div>
                      <p className="text-[11px] text-[var(--ms-text-muted)] line-clamp-2">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeThread.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'bg-[#0B1E3B] dark:bg-cyan-600/25 border border-[#0B1E3B] dark:border-cyan-400/35 text-white'
                        : 'ms-glass-subtle border-[var(--ms-glass-edge)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 mb-1">
                      <span
                        className={`text-[10px] font-semibold uppercase tracking-wider ${
                          msg.role === 'user'
                            ? 'text-cyan-200'
                            : 'text-cyan-700 dark:text-cyan-300'
                        }`}
                      >
                        {msg.role === 'user' ? currentUser?.displayName?.split(' ')[0] || 'You' : 'LISA AI'}
                      </span>
                      <span
                        className={`text-[10px] tabular-nums ${
                          msg.role === 'user' ? 'text-slate-300' : 'text-[var(--ms-text-muted)]'
                        }`}
                      >
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    {msg.role === 'user' ? (
                      <p className="text-[13px] leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      <LisaMarkdown text={msg.text} />
                    )}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="ms-glass-subtle rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs text-[var(--ms-text-secondary)]">
                  <div className="w-4 h-4 border-2 border-cyan-500/30 border-t-cyan-500 rounded-full animate-spin" />
                  Analyzing current workspace records with Gemini…
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold mb-0.5">AI request unavailable</p>
                  <p className="leading-relaxed">{error}</p>
                </div>
              </div>
            )}
          </div>

          {/* Floating Glass Composer */}
          <div className="p-3 sm:p-4 border-t border-[var(--ms-glass-edge)] bg-white/30 dark:bg-slate-950/30">
            {focusEntity && (
              <p className="text-[11px] text-cyan-700 dark:text-cyan-300 mb-2 truncate">
                Context focus: <span className="font-semibold">{focusEntity}</span>
              </p>
            )}
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={2}
                placeholder="Ask LISA about shortages, excess stock, districts, or redistribution plans…"
                className="ms-input flex-1 rounded-xl px-3.5 py-2.5 text-xs resize-none leading-relaxed"
                disabled={sending}
              />
              <button
                type="button"
                onClick={() => sendMessage()}
                disabled={sending || !input.trim()}
                className="h-11 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-45 text-white inline-flex items-center gap-1.5 text-xs font-semibold transition-colors shrink-0"
                aria-label="Send message to LISA"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
            <p className="text-[10px] text-[var(--ms-text-muted)] mt-1.5">
              Press Enter to send · Shift+Enter for new line. Responses are grounded in your active database snapshot.
            </p>
          </div>
        </section>

        {/* Right: Live Context Snapshot Panel */}
        <aside className="xl:col-span-3 ms-glass rounded-2xl p-4 flex flex-col gap-4 xl:max-h-[calc(100vh-12.5rem)] overflow-y-auto">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Database className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ms-text-primary)]">
                Live Context Grounding
              </h3>
            </div>
            <p className="text-[11px] text-[var(--ms-text-muted)] leading-relaxed">
              Every query automatically passes a verified summary of authorized records so LISA never fabricates metrics.
            </p>
          </div>

          {snapshot.metrics.containsSimulated && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Active dataset contains <strong>SIMULATED</strong> demonstration records. LISA will label analyses accordingly.
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {[
              { label: 'Facilities', value: snapshot.metrics.facilities },
              { label: 'Reporting', value: snapshot.metrics.reporting },
              { label: 'Critical Items', value: snapshot.metrics.criticalItems, tone: 'text-red-600 dark:text-red-400' },
              { label: 'Excess Items', value: snapshot.metrics.excessItems, tone: 'text-blue-600 dark:text-blue-400' },
              { label: 'Expired Lots', value: snapshot.metrics.expiredItems, tone: 'text-amber-600 dark:text-amber-400' },
              { label: 'Open Alerts', value: snapshot.metrics.openAlerts },
            ].map((stat) => (
              <div key={stat.label} className="ms-glass-subtle rounded-xl p-2.5">
                <p className="text-[10px] text-[var(--ms-text-muted)]">{stat.label}</p>
                <p className={`text-lg font-bold tabular-nums ${stat.tone || 'text-[var(--ms-text-primary)]'}`}>
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[var(--ms-glass-edge)]">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ms-text-muted)] mb-1">
              Related Workspaces
            </p>
            {[
              { route: 'map' as AppRoute, label: 'Open Live Map', icon: MapIcon },
              { route: 'intelligence' as AppRoute, label: 'Review Recommendations', icon: Cpu },
              { route: 'reports' as AppRoute, label: 'Export PDF / CSV Reports', icon: FileBarChart2 },
            ].map((link) => {
              const Icon = link.icon;
              return (
                <button
                  key={link.route}
                  type="button"
                  onClick={() => onNavigate(link.route)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium ms-glass-subtle hover:border-cyan-500/40 text-[var(--ms-text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
                    {link.label}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--ms-text-muted)]" />
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
};
