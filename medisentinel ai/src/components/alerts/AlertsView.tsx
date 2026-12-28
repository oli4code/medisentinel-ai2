import React, { useMemo, useState } from 'react';
import { Check, ExternalLink, Search, Sparkles } from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { AlertSeverity, AlertStatus } from '../../types/medisentinel';
import { canResolveAlert } from '../../lib/permissions';
import { SeverityText } from '../common/StatusIndicator';

interface AlertsViewProps {
  onOpenFacility: (id: string) => void;
  onAskLisa: (prompt?: string, focusEntity?: string) => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ onOpenFacility, onAskLisa }) => {
  const { currentUser, alerts, resolveAlert } = useMediSentinel();
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>(AlertStatus.OPEN);
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return alerts.filter((a) => {
      if (statusFilter && a.status !== statusFilter) return false;
      if (severityFilter && a.severity !== severityFilter) return false;
      if (q) {
        const hay = `${a.title} ${a.message} ${a.facilityName || ''} ${a.district || ''} ${a.medicineName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [alerts, search, severityFilter, statusFilter]);

  const counts = useMemo(() => {
    const open = alerts.filter((a) => a.status === AlertStatus.OPEN);
    return {
      open: open.length,
      critical: open.filter((a) => a.severity === AlertSeverity.CRITICAL).length,
      high: open.filter((a) => a.severity === AlertSeverity.HIGH).length,
      resolved: alerts.filter((a) => a.status === AlertStatus.RESOLVED).length,
    };
  }, [alerts]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
            Monitoring &amp; Response
          </p>
          <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] tracking-tight">
            Alerts &amp; Notifications
          </h1>
          <p className="text-xs text-[var(--ms-text-secondary)] mt-1">
            {counts.open} open alerts ({counts.critical} critical, {counts.high} high) · {counts.resolved} resolved.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            onAskLisa(
              'Prioritize all open critical and high alerts and recommend the fastest mitigation steps.',
              'Alerts Center'
            )
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-800 dark:text-cyan-200 transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Triage with LISA
        </button>
      </div>

      <div className="ms-glass rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--ms-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search alert title, facility, medicine..."
            className="ms-input w-full pl-9 pr-3 py-2 text-xs rounded-xl"
          />
        </div>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="ms-input w-full px-3 py-2 text-xs rounded-xl"
        >
          <option value="">All Severities</option>
          {Object.values(AlertSeverity).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <div className="ms-glass-subtle inline-flex items-center gap-1 p-1 rounded-xl">
          {[
            { id: AlertStatus.OPEN, label: `Open (${counts.open})` },
            { id: AlertStatus.RESOLVED, label: `Resolved (${counts.resolved})` },
            { id: '', label: 'All' },
          ].map((t) => (
            <button
              key={t.id || 'all'}
              type="button"
              onClick={() => setStatusFilter(t.id)}
              className={`flex-1 py-1 px-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === t.id
                  ? 'bg-cyan-600/20 text-cyan-800 dark:text-cyan-200 border border-cyan-500/35'
                  : 'border border-transparent text-[var(--ms-text-secondary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ms-glass rounded-2xl divide-y divide-[var(--ms-glass-edge)] overflow-hidden">
        {filtered.length === 0 ? (
          <p className="p-10 text-center text-xs text-[var(--ms-text-muted)]">
            No alerts match the current filter.
          </p>
        ) : (
          filtered.map((a) => (
            <div
              key={a.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 hover:bg-slate-500/5 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <SeverityText severity={a.severity} />
                  <span aria-hidden="true" className="text-[var(--ms-text-muted)]">·</span>
                  <span className="text-[var(--ms-text-secondary)]">{a.type.replace(/_/g, ' ')}</span>
                  <span aria-hidden="true" className="text-[var(--ms-text-muted)]">·</span>
                  <span className="font-mono text-[var(--ms-text-muted)] tabular-nums">
                    {new Date(a.createdAt).toLocaleString()}
                  </span>
                  {a.isSimulated && (
                    <>
                      <span aria-hidden="true" className="text-[var(--ms-text-muted)]">·</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-300">SIMULATED</span>
                    </>
                  )}
                </div>
                <h2 className="text-sm font-bold text-[var(--ms-text-primary)] mt-1">{a.title}</h2>
                <p className="text-xs text-[var(--ms-text-secondary)] mt-1 leading-relaxed">{a.message}</p>
                {a.status === AlertStatus.RESOLVED && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1.5">
                    Resolved by {a.resolvedByName || 'Administrator'}
                    {a.resolvedAt ? ` on ${new Date(a.resolvedAt).toLocaleString()}` : ''}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenFacility(a.facilityId)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[var(--ms-text-primary)] ms-glass-subtle hover:border-cyan-500/40 rounded-xl whitespace-nowrap"
                >
                  Facility <ExternalLink className="w-3 h-3" />
                </button>
                {a.status === AlertStatus.OPEN && canResolveAlert(currentUser, a.district) && (
                  <button
                    type="button"
                    onClick={() => resolveAlert(a.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-xl whitespace-nowrap transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" /> Resolve
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
