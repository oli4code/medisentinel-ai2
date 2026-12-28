import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Edit2,
  Eye,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { Facility, FacilityCategory, FacilityStatus } from '../../types/medisentinel';
import { classifyStockStatus, deriveFacilityMapStatus } from '../../lib/intelligence';
import { canCreateFacility, canDeleteFacility, canEditFacility } from '../../lib/permissions';
import { PROVINCE_DISTRICTS, RWANDA_PROVINCES } from '../../lib/rwanda';
import { facilitySchema } from '../../lib/validation';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { FacilityStatusText, StockStatusText } from '../common/StatusIndicator';

interface FacilitiesViewProps {
  selectedFacilityId: string | null;
  onSelectFacility: (id: string | null) => void;
  onNavigateInventory: (facilityId: string) => void;
  onAskLisa: (prompt?: string, focusEntity?: string) => void;
}

export const FacilitiesView: React.FC<FacilitiesViewProps> = ({
  selectedFacilityId,
  onSelectFacility,
  onNavigateInventory,
  onAskLisa,
}) => {
  const {
    currentUser,
    facilities,
    inventory,
    transactions,
    alerts,
    saveFacility,
    deleteFacility,
    pushToast,
  } = useMediSentinel();

  const [search, setSearch] = useState('');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [editingFacility, setEditingFacility] = useState<Facility | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Facility | null>(null);
  const [deleting, setDeleting] = useState(false);

  const invByFacility = useMemo(() => {
    const map = new Map<string, typeof inventory>();
    for (const item of inventory) {
      const list = map.get(item.facilityId) || [];
      list.push(item);
      map.set(item.facilityId, list);
    }
    return map;
  }, [inventory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return facilities.filter((f) => {
      if (provinceFilter && f.province !== provinceFilter) return false;
      if (categoryFilter && f.category !== categoryFilter) return false;
      if (statusFilter && f.status !== statusFilter) return false;
      if (q) {
        const hay = `${f.code} ${f.name} ${f.district} ${f.province} ${f.sector} ${f.contactName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [categoryFilter, facilities, provinceFilter, search, statusFilter]);

  const selectedFacility = useMemo(
    () => (selectedFacilityId ? facilities.find((f) => f.id === selectedFacilityId) || null : null),
    [facilities, selectedFacilityId]
  );

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteFacility(deleteTarget.id);
      if (selectedFacilityId === deleteTarget.id) onSelectFacility(null);
      setDeleteTarget(null);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  if (selectedFacility) {
    const facInv = invByFacility.get(selectedFacility.id) || [];
    const mapStatus = deriveFacilityMapStatus(selectedFacility, facInv);
    const facTx = transactions.filter((t) => t.facilityId === selectedFacility.id).slice(0, 12);
    const facAlerts = alerts.filter((a) => a.facilityId === selectedFacility.id);

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectFacility(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ms-text-primary)] hover:text-cyan-600 dark:hover:text-cyan-300 self-start"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Facilities
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onAskLisa(
                  `Provide a medicine readiness and risk brief for ${selectedFacility.name} (${selectedFacility.district}), including shortages, excess stock, and recommended transfers.`,
                  selectedFacility.name
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-800 dark:text-cyan-200 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ask LISA about this facility
            </button>
            {canEditFacility(currentUser, selectedFacility) && (
              <button
                type="button"
                onClick={() => {
                  setEditingFacility(selectedFacility);
                  setShowForm(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--ms-text-primary)] ms-glass-subtle hover:border-cyan-500/40 rounded-xl"
              >
                <Edit2 className="w-3.5 h-3.5" />
                Edit Facility
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateInventory(selectedFacility.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 transition-colors"
            >
              Manage Inventory
            </button>
          </div>
        </div>

        {/* Profile Header Card */}
        <div className="ms-glass rounded-2xl p-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div>
              <p className="text-xs font-mono text-[var(--ms-text-muted)]">
                {selectedFacility.code} · {selectedFacility.category}
                {selectedFacility.isSimulated ? ' · SIMULATED' : ''}
              </p>
              <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] mt-1">
                {selectedFacility.name}
              </h1>
              <p className="text-xs text-[var(--ms-text-secondary)] mt-1">
                {selectedFacility.sector} Sector, {selectedFacility.district} District, {selectedFacility.province}
              </p>
            </div>
            <div className="flex flex-col items-start md:items-end gap-1.5">
              <FacilityStatusText status={mapStatus} />
              <span className="text-xs text-[var(--ms-text-muted)]">
                Administrative Status:{' '}
                <strong className="text-[var(--ms-text-primary)]">{selectedFacility.status}</strong>
              </span>
              <span className="text-xs text-[var(--ms-text-muted)] tabular-nums">
                Last Report: {selectedFacility.lastReportAt ? new Date(selectedFacility.lastReportAt).toLocaleString() : 'Never'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6 pt-5 border-t border-[var(--ms-glass-edge)] text-xs">
            <div className="flex items-start gap-2 text-[var(--ms-text-secondary)]">
              <MapPin className="w-4 h-4 text-cyan-600 dark:text-cyan-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-[var(--ms-text-muted)]">GPS &amp; Address</p>
                <p className="font-mono tabular-nums text-[var(--ms-text-primary)] mt-0.5">
                  {selectedFacility.latitude.toFixed(4)}, {selectedFacility.longitude.toFixed(4)}
                </p>
                {selectedFacility.address && <p>{selectedFacility.address}</p>}
              </div>
            </div>
            <div className="flex items-start gap-2 text-[var(--ms-text-secondary)]">
              <Phone className="w-4 h-4 text-cyan-600 dark:text-cyan-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-[var(--ms-text-muted)]">Phone</p>
                <p className="font-mono tabular-nums text-[var(--ms-text-primary)] mt-0.5">
                  {selectedFacility.phone || 'Not recorded'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2 text-[var(--ms-text-secondary)]">
              <Mail className="w-4 h-4 text-cyan-600 dark:text-cyan-300 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[var(--ms-text-muted)]">Email</p>
                <p className="truncate text-[var(--ms-text-primary)] mt-0.5">
                  {selectedFacility.email || 'Not recorded'}
                </p>
              </div>
            </div>
            <div>
              <p className="text-[var(--ms-text-muted)]">Responsible Contact</p>
              <p className="text-[var(--ms-text-primary)] font-semibold mt-0.5">
                {selectedFacility.contactName || 'Not assigned'}
              </p>
            </div>
          </div>
        </div>

        {/* Facility Inventory */}
        <div className="ms-glass rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--ms-glass-edge)] flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">
              Monitored Medicine Stock ({facInv.length})
            </h2>
          </div>
          {facInv.length === 0 ? (
            <p className="p-6 text-xs text-[var(--ms-text-muted)]">
              No medicine inventory records reported for this facility yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Medicine</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Available</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Crit / Min / Max</th>
                    <th className="py-2.5 px-4 font-semibold">Expiry</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                  {facInv.map((item) => {
                    const st = classifyStockStatus(item.quantity, item.criticalThreshold, item.minThreshold, item.maxThreshold, item.expiryDate);
                    return (
                      <tr key={item.id} className="hover:bg-slate-500/5">
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-[var(--ms-text-primary)]">{item.medicineName}</div>
                          <div className="text-[11px] font-mono text-[var(--ms-text-muted)]">
                            {item.medicineCode} · Batch {item.batchNumber || 'N/A'}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-[var(--ms-text-primary)]">
                          {item.quantity} <span className="text-[var(--ms-text-muted)] font-normal">{item.unit}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-[var(--ms-text-secondary)] tabular-nums">
                          {item.criticalThreshold} / {item.minThreshold} / {item.maxThreshold}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[var(--ms-text-secondary)] tabular-nums">
                          {item.expiryDate}
                        </td>
                        <td className="py-2.5 px-4">
                          <StockStatusText status={st} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Alerts & Reporting History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="ms-glass rounded-2xl p-5">
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)] mb-3">
              Facility Alerts ({facAlerts.length})
            </h2>
            {facAlerts.length === 0 ? (
              <p className="text-xs text-[var(--ms-text-muted)]">No alerts associated with this facility.</p>
            ) : (
              <ul className="divide-y divide-[var(--ms-glass-edge)] text-xs">
                {facAlerts.slice(0, 8).map((a) => (
                  <li key={a.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--ms-text-primary)]">{a.title}</span>
                      <span className="text-[var(--ms-text-muted)]">{a.status}</span>
                    </div>
                    <p className="text-[var(--ms-text-secondary)] mt-0.5 leading-relaxed">{a.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="ms-glass rounded-2xl p-5">
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)] mb-3">
              Recent Inventory Transactions ({facTx.length})
            </h2>
            {facTx.length === 0 ? (
              <p className="text-xs text-[var(--ms-text-muted)]">No stock transactions logged yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--ms-glass-edge)] text-xs">
                {facTx.map((t) => (
                  <li key={t.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[var(--ms-text-primary)]">
                        {t.medicineName} · {t.type.replace(/_/g, ' ')}
                      </p>
                      <p className="text-[var(--ms-text-secondary)] mt-0.5">{t.reason}</p>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums shrink-0 ${
                        t.delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {t.delta >= 0 ? `+${t.delta}` : t.delta}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {showForm && (
          <FacilityFormModal
            initial={editingFacility}
            onClose={() => {
              setShowForm(false);
              setEditingFacility(null);
            }}
            onSave={async (data) => {
              await saveFacility({ ...data, id: editingFacility?.id });
              setShowForm(false);
              setEditingFacility(null);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
            National Registry
          </p>
          <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] tracking-tight">
            Healthcare Facilities
          </h1>
          <p className="text-xs text-[var(--ms-text-secondary)] mt-1">
            Register, monitor, and manage hospitals, health centres, clinics, and pharmacies across Rwanda.
          </p>
        </div>
        {canCreateFacility(currentUser) && (
          <button
            type="button"
            onClick={() => {
              setEditingFacility(null);
              setShowForm(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            Register Facility
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="ms-glass rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--ms-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, ID, district, contact..."
            className="ms-input w-full pl-9 pr-3 py-2 text-xs rounded-xl"
          />
        </div>
        <select value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
          <option value="">All Provinces</option>
          {RWANDA_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
          <option value="">All Facility Types</option>
          {Object.values(FacilityCategory).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
          <option value="">All Statuses</option>
          <option value={FacilityStatus.ACTIVE}>Active</option>
          <option value={FacilityStatus.INACTIVE}>Inactive</option>
        </select>
      </div>

      {/* Table */}
      <div className="ms-glass rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-xs text-[var(--ms-text-muted)]">No healthcare facilities match your filters.</p>
            {canCreateFacility(currentUser) && facilities.length === 0 && (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-cyan-600 rounded-xl"
              >
                <Plus className="w-3.5 h-3.5" /> Register First Facility
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                <tr>
                  <th className="py-3 px-4 font-semibold">Facility</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Location</th>
                  <th className="py-3 px-4 font-semibold text-right">Items</th>
                  <th className="py-3 px-4 font-semibold">Stock Condition</th>
                  <th className="py-3 px-4 font-semibold">Last Report</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                {filtered.map((f) => {
                  const facInv = invByFacility.get(f.id) || [];
                  const mapStatus = deriveFacilityMapStatus(f, facInv);
                  return (
                    <tr key={f.id} className="hover:bg-slate-500/5 transition-colors">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => onSelectFacility(f.id)}
                          className="font-semibold text-[var(--ms-text-primary)] hover:text-cyan-600 dark:hover:text-cyan-300 text-left"
                        >
                          {f.name}
                        </button>
                        <div className="text-[11px] font-mono text-[var(--ms-text-muted)]">
                          {f.code}
                          {f.isSimulated ? ' · SIMULATED' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[var(--ms-text-secondary)] whitespace-nowrap">{f.category}</td>
                      <td className="py-3 px-4 text-[var(--ms-text-secondary)]">
                        <div className="text-[var(--ms-text-primary)]">{f.district}</div>
                        <div className="text-[var(--ms-text-muted)]">{f.province}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--ms-text-primary)]">
                        {facInv.length}
                      </td>
                      <td className="py-3 px-4">
                        <FacilityStatusText status={mapStatus} />
                      </td>
                      <td className="py-3 px-4 font-mono text-[var(--ms-text-muted)] tabular-nums whitespace-nowrap">
                        {f.lastReportAt ? new Date(f.lastReportAt).toLocaleDateString() : 'Never'}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onSelectFacility(f.id)}
                            className="p-1.5 text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)] rounded-lg"
                            title="View profile"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {canEditFacility(currentUser, f) && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFacility(f);
                                setShowForm(true);
                              }}
                              className="p-1.5 text-[var(--ms-text-muted)] hover:text-cyan-600 dark:hover:text-cyan-300 rounded-lg"
                              title="Edit facility"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {canDeleteFacility(currentUser, f) && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(f)}
                              className="p-1.5 text-[var(--ms-text-muted)] hover:text-red-500 rounded-lg"
                              title="Delete facility"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <FacilityFormModal
          initial={editingFacility}
          onClose={() => {
            setShowForm(false);
            setEditingFacility(null);
          }}
          onSave={async (data) => {
            await saveFacility({ ...data, id: editingFacility?.id });
            setShowForm(false);
            setEditingFacility(null);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Healthcare Facility"
        description={`Are you sure you want to permanently remove "${deleteTarget?.name}" (${deleteTarget?.code})? This action cannot be undone.`}
        confirmLabel="Delete Facility"
        destructive
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

interface FacilityFormProps {
  initial: Facility | null;
  onClose: () => void;
  onSave: (data: Omit<Facility, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'isSimulated'>) => Promise<void>;
}

const FacilityFormModal: React.FC<FacilityFormProps> = ({ initial, onClose, onSave }) => {
  const [form, setForm] = useState({
    code: initial?.code || '',
    name: initial?.name || '',
    category: initial?.category || FacilityCategory.HEALTH_CENTRE,
    province: initial?.province || 'Kigali City',
    district: initial?.district || 'Gasabo',
    sector: initial?.sector || '',
    address: initial?.address || '',
    latitude: initial?.latitude?.toString() || '-1.9441',
    longitude: initial?.longitude?.toString() || '30.0619',
    phone: initial?.phone || '',
    email: initial?.email || '',
    contactName: initial?.contactName || '',
    status: initial?.status || FacilityStatus.ACTIVE,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const districts = PROVINCE_DISTRICTS[form.province] || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = facilitySchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check the form values.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        ...parsed.data,
        address: parsed.data.address || undefined,
        phone: parsed.data.phone || undefined,
        email: parsed.data.email || undefined,
        contactName: parsed.data.contactName || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save facility.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto" role="dialog" aria-modal="true">
      <div className="ms-glass-strong rounded-2xl w-full max-w-2xl p-6 shadow-2xl my-8">
        <div className="flex items-center justify-between pb-4 border-b border-[var(--ms-glass-edge)] mb-5">
          <h2 className="text-base font-bold text-[var(--ms-text-primary)]">
            {initial ? 'Edit Healthcare Facility' : 'Register Healthcare Facility'}
          </h2>
          <button type="button" onClick={onClose} className="text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)] p-1 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/35 rounded-xl text-xs text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Facility ID / Code *">
              <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="RW-KIG-020" className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Facility Name *">
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Remera Health Centre" className="ms-input w-full px-3 py-2 text-xs rounded-xl" />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Category *">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as FacilityCategory })} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
                {Object.values(FacilityCategory).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Province *">
              <select
                value={form.province}
                onChange={(e) => {
                  const nextProv = e.target.value;
                  setForm({ ...form, province: nextProv, district: PROVINCE_DISTRICTS[nextProv]?.[0] || '' });
                }}
                className="ms-input w-full px-3 py-2 text-xs rounded-xl"
              >
                {RWANDA_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
            <Field label="District *">
              <select value={form.district} onChange={(e) => setForm({ ...form, district: e.target.value })} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
                {districts.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Sector *">
              <input required value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} placeholder="Remera" className="ms-input w-full px-3 py-2 text-xs rounded-xl" />
            </Field>
            <Field label="Latitude (GPS) *">
              <input required type="number" step="any" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
            </Field>
            <Field label="Longitude (GPS) *">
              <input required type="number" step="any" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
            </Field>
          </div>

          <Field label="Physical Address">
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="KG 11 Ave, Kigali" className="ms-input w-full px-3 py-2 text-xs rounded-xl" />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Responsible Contact">
              <input value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} placeholder="Dr. / Nurse Name" className="ms-input w-full px-3 py-2 text-xs rounded-xl" />
            </Field>
            <Field label="Phone Number">
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+250 788 000 000" className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
            </Field>
            <Field label="Email">
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="facility@moh.gov.rw" className="ms-input w-full px-3 py-2 text-xs rounded-xl" />
            </Field>
          </div>

          <Field label="Facility Status">
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as FacilityStatus })} className="ms-input w-full sm:w-48 px-3 py-2 text-xs rounded-xl">
              <option value={FacilityStatus.ACTIVE}>Active</option>
              <option value={FacilityStatus.INACTIVE}>Inactive</option>
            </select>
          </Field>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--ms-glass-edge)]">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-[var(--ms-text-primary)] ms-glass-subtle rounded-xl">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 disabled:opacity-60">
              {saving ? 'Saving...' : initial ? 'Save Changes' : 'Register Facility'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block">
    <span className="block text-[11px] font-medium text-[var(--ms-text-muted)] mb-1">{label}</span>
    {children}
  </label>
);
