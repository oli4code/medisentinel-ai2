import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  ShieldAlert,
  Sparkles,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { RecommendationStatus, RedistributionRecommendation } from '../../types/medisentinel';
import { canApproveRecommendations, canGenerateRecommendations } from '../../lib/permissions';
import { RecommendationStatusText } from '../common/StatusIndicator';

interface IntelligenceViewProps {
  onOpenFacility: (id: string) => void;
  onAskLisa: (prompt?: string, focusEntity?: string) => void;
}

export const IntelligenceView: React.FC<IntelligenceViewProps> = ({
  onOpenFacility,
  onAskLisa,
}) => {
  const {
    currentUser,
    recommendations,
    approvals,
    runIntelligenceEngine,
    reviewRecommendation,
    completeRecommendation,
  } = useMediSentinel();

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [running, setRunning] = useState(false);
  const [actionModal, setActionModal] = useState<{
    rec: RedistributionRecommendation;
    type: 'APPROVED' | 'REJECTED' | 'COMPLETED';
  } | null>(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filtered = useMemo(
    () =>
      recommendations.filter((r) => (statusFilter === 'ALL' ? true : r.status === statusFilter)),
    [recommendations, statusFilter]
  );

  const counts = useMemo(() => {
    const c = { ALL: recommendations.length, PENDING: 0, APPROVED: 0, REJECTED: 0, COMPLETED: 0 };
    recommendations.forEach((r) => {
      c[r.status] += 1;
    });
    return c;
  }, [recommendations]);

  const handleRunEngine = async () => {
    setRunning(true);
    try {
      await runIntelligenceEngine();
    } finally {
      setRunning(false);
    }
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionModal) return;
    setSubmitting(true);
    try {
      if (actionModal.type === 'COMPLETED') {
        await completeRecommendation(actionModal.rec.id, note);
      } else {
        await reviewRecommendation(actionModal.rec.id, actionModal.type, note);
      }
      setActionModal(null);
      setNote('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
            Redistribution Planning
          </p>
          <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] tracking-tight">
            Intelligence Engine
          </h1>
          <p className="text-xs text-[var(--ms-text-secondary)] mt-1 max-w-2xl">
            Matches non-expired excess stock against critical shortages using configurable operational reserves and geographic proximity. Recommendations always require authorized human approval.
          </p>
        </div>
        {canGenerateRecommendations(currentUser) && (
          <button
            type="button"
            onClick={handleRunEngine}
            disabled={running}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Cpu className={`w-4 h-4 ${running ? 'animate-pulse' : ''}`} />
            {running ? 'Analyzing Stock...' : 'Run Intelligence Analysis'}
          </button>
        )}
      </div>

      {/* Policy notice strip */}
      <div className="ms-glass rounded-2xl px-5 py-3.5 flex items-start gap-3 text-xs text-[var(--ms-text-secondary)] border border-cyan-500/25">
        <ShieldAlert className="w-4 h-4 text-cyan-600 dark:text-cyan-300 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[var(--ms-text-primary)]">Safety Controls Enforced:</strong> Expired batches and stock expiring within 30 days are automatically excluded. Donor facilities never fall below their operational reserve threshold. Stock quantities only change after an authorized administrator approves <em>and</em> marks the physical transfer completed.
        </p>
      </div>

      {/* Status Filter Tabs */}
      <div className="ms-glass-subtle inline-flex flex-wrap items-center gap-1 p-1 rounded-xl">
        {(
          [
            { id: 'ALL', label: `All (${counts.ALL})` },
            { id: 'PENDING', label: `Pending (${counts.PENDING})` },
            { id: 'APPROVED', label: `Approved (${counts.APPROVED})` },
            { id: 'COMPLETED', label: `Completed (${counts.COMPLETED})` },
            { id: 'REJECTED', label: `Rejected (${counts.REJECTED})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setStatusFilter(t.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              statusFilter === t.id
                ? 'bg-cyan-600/20 text-cyan-800 dark:text-cyan-200 border border-cyan-500/35'
                : 'border border-transparent text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Recommendations List */}
      {filtered.length === 0 ? (
        <div className="ms-glass rounded-2xl p-10 text-center text-xs text-[var(--ms-text-muted)]">
          No redistribution recommendations in this status. Click &ldquo;Run Intelligence Analysis&rdquo; to evaluate current inventory levels.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rec) => (
            <div key={rec.id} className="ms-glass rounded-2xl p-5">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pb-4 border-b border-[var(--ms-glass-edge)]">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--ms-text-muted)]">
                    <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-300">{rec.medicineCode}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[var(--ms-text-primary)]">{rec.priority} Priority</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{rec.distanceKm} km distance</span>
                    {rec.isSimulated && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-600 dark:text-amber-300">SIMULATED</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-base font-bold text-[var(--ms-text-primary)] mt-1">
                    Redistribute up to {rec.recommendedQty} {rec.unit} of {rec.medicineName}
                  </h2>
                </div>
                <RecommendationStatusText status={rec.status} />
              </div>

              {/* Transfer Path */}
              <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center py-4">
                <div className="md:col-span-5">
                  <p className="text-[11px] font-medium text-[var(--ms-text-muted)]">Source (Excess Stock)</p>
                  <button
                    type="button"
                    onClick={() => onOpenFacility(rec.sourceFacilityId)}
                    className="text-sm font-bold text-[var(--ms-text-primary)] hover:text-cyan-600 dark:hover:text-cyan-300 text-left mt-0.5"
                  >
                    {rec.sourceFacilityName}
                  </button>
                  <p className="text-xs text-[var(--ms-text-secondary)] mt-0.5">
                    {rec.sourceDistrict}, {rec.sourceProvince} · Available:{' '}
                    <span className="font-mono font-semibold tabular-nums text-[var(--ms-text-primary)]">{rec.sourceAvailableQty}</span>{' '}
                    (Max {rec.sourceMaxThreshold}, Reserve {rec.sourceReserveQty}) · Exp {rec.sourceExpiryDate}
                  </p>
                </div>

                <div className="md:col-span-1 flex md:justify-center">
                  <ArrowRight className="w-5 h-5 text-cyan-600 dark:text-cyan-300" />
                </div>

                <div className="md:col-span-5">
                  <p className="text-[11px] font-medium text-[var(--ms-text-muted)]">Recipient (Shortage / Low Stock)</p>
                  <button
                    type="button"
                    onClick={() => onOpenFacility(rec.targetFacilityId)}
                    className="text-sm font-bold text-[var(--ms-text-primary)] hover:text-cyan-600 dark:hover:text-cyan-300 text-left mt-0.5"
                  >
                    {rec.targetFacilityName}
                  </button>
                  <p className="text-xs text-[var(--ms-text-secondary)] mt-0.5">
                    {rec.targetDistrict}, {rec.targetProvince} · Available:{' '}
                    <span className="font-mono font-semibold tabular-nums text-red-600 dark:text-red-400">{rec.targetAvailableQty}</span>{' '}
                    (Min {rec.targetMinThreshold}, Crit {rec.targetCriticalThreshold})
                  </p>
                </div>
              </div>

              <p className="text-xs text-[var(--ms-text-secondary)] leading-relaxed pt-3 border-t border-[var(--ms-glass-edge)]">
                {rec.rationale}
              </p>

              {(rec.reviewedByName || rec.reviewNote) && (
                <p className="text-[11px] text-[var(--ms-text-muted)] mt-2">
                  Review: {rec.reviewedByName || 'Administrator'}
                  {rec.reviewedAt ? ` on ${new Date(rec.reviewedAt).toLocaleString()}` : ''}
                  {rec.reviewNote ? ` — "${rec.reviewNote}"` : ''}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 mt-4">
                <button
                  type="button"
                  onClick={() =>
                    onAskLisa(
                      `Explain why transferring ${rec.recommendedQty} ${rec.unit} of ${rec.medicineName} from ${rec.sourceFacilityName} to ${rec.targetFacilityName} (${rec.distanceKm} km) is safe and note any operational precautions.`,
                      `${rec.medicineName} Transfer`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-cyan-500/12 hover:bg-cyan-500/22 border border-cyan-500/30 text-cyan-800 dark:text-cyan-200 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Ask LISA to explain
                </button>

                {canApproveRecommendations(currentUser) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {rec.status === RecommendationStatus.PENDING && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setNote('');
                            setActionModal({ rec, type: 'REJECTED' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[var(--ms-text-primary)] ms-glass-subtle hover:border-red-500/40 rounded-xl"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNote('');
                            setActionModal({ rec, type: 'APPROVED' });
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve Transfer
                        </button>
                      </>
                    )}
                    {rec.status === RecommendationStatus.APPROVED && (
                      <button
                        type="button"
                        onClick={() => {
                          setNote('');
                          setActionModal({ rec, type: 'COMPLETED' });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-xl hover:bg-emerald-500"
                      >
                        <Truck className="w-3.5 h-3.5" /> Mark Transfer Completed
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Approval Audit Trail */}
      {approvals.length > 0 && (
        <div className="ms-glass rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--ms-glass-edge)]">
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">
              Approval Decision Ledger ({approvals.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-4 font-semibold">Action</th>
                  <th className="py-2.5 px-4 font-semibold">Authorized By</th>
                  <th className="py-2.5 px-4 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                {approvals.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-500/5">
                    <td className="py-2.5 px-4 font-mono text-[var(--ms-text-muted)] tabular-nums whitespace-nowrap">
                      {new Date(a.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-cyan-700 dark:text-cyan-300">{a.action}</td>
                    <td className="py-2.5 px-4 text-[var(--ms-text-primary)]">{a.actorName} ({a.actorRole})</td>
                    <td className="py-2.5 px-4 text-[var(--ms-text-secondary)]">{a.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4" role="dialog" aria-modal="true">
          <div className="ms-glass-strong rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--ms-glass-edge)] mb-4">
              <h3 className="text-base font-bold text-[var(--ms-text-primary)]">
                {actionModal.type === 'APPROVED'
                  ? 'Approve Redistribution Proposal'
                  : actionModal.type === 'REJECTED'
                  ? 'Reject Redistribution Proposal'
                  : 'Confirm Completed Stock Transfer'}
              </h3>
              <button type="button" onClick={() => setActionModal(null)} className="text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--ms-text-secondary)] leading-relaxed mb-4">
              {actionModal.type === 'COMPLETED'
                ? `This will deduct ${actionModal.rec.recommendedQty} ${actionModal.rec.unit} from ${actionModal.rec.sourceFacilityName} and credit ${actionModal.rec.targetFacilityName}, recording two immutable inventory transactions.`
                : `${actionModal.rec.recommendedQty} ${actionModal.rec.unit} of ${actionModal.rec.medicineName} (${actionModal.rec.sourceFacilityName} → ${actionModal.rec.targetFacilityName}).`}
            </p>
            <form onSubmit={handleConfirmAction} className="space-y-4">
              <label className="block">
                <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Authorization / Logistics Note</span>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional reference, transport vehicle, cold-chain check, or rejection reason..."
                  className="ms-input w-full px-3 py-2 text-xs rounded-xl"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setActionModal(null)} className="px-4 py-2 text-xs font-medium text-[var(--ms-text-primary)] ms-glass-subtle rounded-xl">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className={`px-4 py-2 text-xs font-semibold text-white rounded-xl disabled:opacity-60 ${
                    actionModal.type === 'REJECTED'
                      ? 'bg-red-600 hover:bg-red-500'
                      : actionModal.type === 'COMPLETED'
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-cyan-600 hover:bg-cyan-500'
                  }`}
                >
                  {submitting
                    ? 'Processing...'
                    : actionModal.type === 'APPROVED'
                    ? 'Confirm Approval'
                    : actionModal.type === 'REJECTED'
                    ? 'Confirm Rejection'
                    : 'Complete Transfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
