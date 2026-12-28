import React, { useMemo, useState } from 'react';
import { ArrowDownUp, Plus, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { InventoryRecord, Medicine, StockStatus } from '../../types/medisentinel';
import { classifyStockStatus, daysUntilDate, STOCK_STATUS_META } from '../../lib/intelligence';
import { canEditThresholds, canManageInventory, canManageMedicines } from '../../lib/permissions';
import { MEDICINE_CATEGORIES } from '../../lib/rwanda';
import { inventoryCreateSchema, medicineSchema, stockMovementSchema } from '../../lib/validation';
import { StockStatusText } from '../common/StatusIndicator';

interface InventoryViewProps {
  initialFacilityFilter?: string;
  onAskLisa: (prompt?: string, focusEntity?: string) => void;
}

type InventoryTab = 'stock' | 'history' | 'catalogue';

export const InventoryView: React.FC<InventoryViewProps> = ({
  initialFacilityFilter = '',
  onAskLisa,
}) => {
  const {
    currentUser,
    facilities,
    medicines,
    inventory,
    transactions,
    addInventoryRecord,
    updateInventoryStock,
    updateInventoryThresholds,
    saveMedicine,
  } = useMediSentinel();

  const [tab, setTab] = useState<InventoryTab>('stock');
  const [search, setSearch] = useState('');
  const [facilityFilter, setFacilityFilter] = useState(initialFacilityFilter);
  const [statusFilter, setStatusFilter] = useState('');

  const [showAddStock, setShowAddStock] = useState(false);
  const [moveTarget, setMoveTarget] = useState<InventoryRecord | null>(null);
  const [thresholdTarget, setThresholdTarget] = useState<InventoryRecord | null>(null);
  const [showMedicineForm, setShowMedicineForm] = useState(false);
  const [editingMedicine, setEditingMedicine] = useState<Medicine | null>(null);

  const enrichedInventory = useMemo(
    () =>
      inventory.map((rec) => ({
        ...rec,
        liveStatus: classifyStockStatus(rec.quantity, rec.criticalThreshold, rec.minThreshold, rec.maxThreshold, rec.expiryDate),
        daysToExpiry: daysUntilDate(rec.expiryDate),
      })),
    [inventory]
  );

  const filteredStock = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedInventory.filter((item) => {
      if (facilityFilter && item.facilityId !== facilityFilter) return false;
      if (statusFilter && item.liveStatus !== statusFilter) return false;
      if (q) {
        const hay = `${item.medicineName} ${item.medicineCode} ${item.facilityName} ${item.district} ${item.batchNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedInventory, facilityFilter, search, statusFilter]);

  const filteredHistory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (facilityFilter && t.facilityId !== facilityFilter) return false;
      if (q) {
        const hay = `${t.medicineName} ${t.medicineCode} ${t.facilityName} ${t.reason} ${t.referenceCode || ''} ${t.performedByName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [facilityFilter, search, transactions]);

  const filteredMedicines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (!q) return true;
      return `${m.code} ${m.name} ${m.category} ${m.genericName || ''}`.toLowerCase().includes(q);
    });
  }, [medicines, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
            Supply Ledger
          </p>
          <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] tracking-tight">
            Medicine Inventory
          </h1>
          <p className="text-xs text-[var(--ms-text-secondary)] mt-1">
            Monitor quantities, configurable stock thresholds, expiry dates, and full transaction audit history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() =>
              onAskLisa(
                'Analyze our medicine inventory for critical shortages, expired batches, and medicines expiring soon. Recommend priority actions.',
                'Medicine Inventory'
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-800 dark:text-cyan-200 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" /> Ask LISA about shortages
          </button>
          {tab === 'catalogue' && canManageMedicines(currentUser) && (
            <button
              type="button"
              onClick={() => {
                setEditingMedicine(null);
                setShowMedicineForm(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Medicine
            </button>
          )}
          {tab !== 'catalogue' && canManageInventory(currentUser) && (
            <button
              type="button"
              onClick={() => setShowAddStock(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Add Inventory Record
            </button>
          )}
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="ms-glass-subtle inline-flex flex-wrap items-center gap-1 p-1 rounded-xl">
        {(
          [
            { id: 'stock', label: `Stock Records (${inventory.length})` },
            { id: 'history', label: `Transaction History (${transactions.length})` },
            { id: 'catalogue', label: `Medicine Catalogue (${medicines.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-cyan-600/20 text-cyan-800 dark:text-cyan-200 border border-cyan-500/35'
                : 'border border-transparent text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="ms-glass rounded-2xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--ms-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === 'catalogue'
                ? 'Search medicine code, name, category...'
                : 'Search medicine, facility, batch, reference...'
            }
            className="ms-input w-full pl-9 pr-3 py-2 text-xs rounded-xl"
          />
        </div>
        {tab !== 'catalogue' && (
          <select value={facilityFilter} onChange={(e) => setFacilityFilter(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
            <option value="">All Facilities</option>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.district})
              </option>
            ))}
          </select>
        )}
        {tab === 'stock' && (
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
            <option value="">All Stock Classifications</option>
            {Object.values(StockStatus).map((st) => (
              <option key={st} value={st}>
                {STOCK_STATUS_META[st].label}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tab Content */}
      {tab === 'stock' && (
        <div className="ms-glass rounded-2xl overflow-hidden">
          {filteredStock.length === 0 ? (
            <p className="p-8 text-xs text-[var(--ms-text-muted)] text-center">No inventory records match your filters.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Medicine</th>
                    <th className="py-3 px-4 font-semibold">Facility</th>
                    <th className="py-3 px-4 font-semibold text-right">Available</th>
                    <th className="py-3 px-4 font-semibold text-right">Crit / Min / Max</th>
                    <th className="py-3 px-4 font-semibold">Expiry</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                  {filteredStock.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-500/5">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--ms-text-primary)]">{item.medicineName}</div>
                        <div className="text-[11px] font-mono text-[var(--ms-text-muted)]">
                          {item.medicineCode} · Batch {item.batchNumber || 'N/A'}
                          {item.isSimulated ? ' · SIM' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[var(--ms-text-secondary)]">
                        <div className="font-medium text-[var(--ms-text-primary)]">{item.facilityName}</div>
                        <div className="text-[var(--ms-text-muted)]">{item.district}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[var(--ms-text-primary)]">
                        {item.quantity} <span className="font-normal text-[var(--ms-text-muted)]">{item.unit}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[var(--ms-text-secondary)] tabular-nums whitespace-nowrap">
                        {item.criticalThreshold} / {item.minThreshold} / {item.maxThreshold}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                        <div
                          className={
                            item.daysToExpiry < 0
                              ? 'text-red-600 dark:text-red-400 font-semibold'
                              : item.daysToExpiry <= 60
                              ? 'text-amber-600 dark:text-amber-300 font-semibold'
                              : 'text-[var(--ms-text-secondary)]'
                          }
                        >
                          {item.expiryDate}
                        </div>
                        <div className="text-[11px] text-[var(--ms-text-muted)]">
                          {item.daysToExpiry < 0 ? `${Math.abs(item.daysToExpiry)}d overdue` : `${item.daysToExpiry}d left`}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StockStatusText status={item.liveStatus} />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {canManageInventory(currentUser, item.facilityId, item.district) && (
                            <button
                              type="button"
                              onClick={() => setMoveTarget(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[var(--ms-text-primary)] ms-glass-subtle hover:border-cyan-500/40 rounded-lg whitespace-nowrap"
                              title="Record incoming/outgoing stock"
                            >
                              <ArrowDownUp className="w-3 h-3" /> Update
                            </button>
                          )}
                          {canEditThresholds(currentUser, item.district) && (
                            <button
                              type="button"
                              onClick={() => setThresholdTarget(item)}
                              className="p-1.5 text-[var(--ms-text-muted)] hover:text-cyan-600 dark:hover:text-cyan-300 rounded-lg"
                              title="Configure stock thresholds"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="ms-glass rounded-2xl overflow-hidden">
          {filteredHistory.length === 0 ? (
            <p className="p-8 text-xs text-[var(--ms-text-muted)] text-center">No inventory transactions recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                    <th className="py-3 px-4 font-semibold">Type</th>
                    <th className="py-3 px-4 font-semibold">Medicine &amp; Facility</th>
                    <th className="py-3 px-4 font-semibold text-right">Prev → New (Delta)</th>
                    <th className="py-3 px-4 font-semibold">Reason / Actor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                  {filteredHistory.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-500/5">
                      <td className="py-3 px-4 font-mono text-[var(--ms-text-muted)] tabular-nums whitespace-nowrap">
                        {new Date(t.timestamp).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-semibold text-cyan-700 dark:text-cyan-300 whitespace-nowrap">
                        {t.type.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--ms-text-primary)]">{t.medicineName}</div>
                        <div className="text-[var(--ms-text-muted)]">{t.facilityName}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <span className="text-[var(--ms-text-muted)]">{t.previousQuantity}</span> →{' '}
                        <span className="font-semibold text-[var(--ms-text-primary)]">{t.newQuantity}</span>{' '}
                        <span
                          className={
                            t.delta >= 0
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-red-600 dark:text-red-400 font-semibold'
                          }
                        >
                          ({t.delta >= 0 ? `+${t.delta}` : t.delta})
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[var(--ms-text-secondary)] max-w-sm">
                        <div className="text-[var(--ms-text-primary)]">{t.reason}</div>
                        <div className="text-[var(--ms-text-muted)] mt-0.5">
                          {t.performedByName || t.performedBy}
                          {t.referenceCode ? ` · Ref: ${t.referenceCode}` : ''}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'catalogue' && (
        <div className="ms-glass rounded-2xl overflow-hidden">
          {filteredMedicines.length === 0 ? (
            <p className="p-8 text-xs text-[var(--ms-text-muted)] text-center">No medicines in catalogue.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Code</th>
                    <th className="py-3 px-4 font-semibold">Medicine Name</th>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th className="py-3 px-4 font-semibold">Unit</th>
                    <th className="py-3 px-4 font-semibold text-right">Default Crit / Min / Max</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                  {filteredMedicines.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-500/5">
                      <td className="py-3 px-4 font-mono font-semibold text-cyan-700 dark:text-cyan-300">{m.code}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[var(--ms-text-primary)]">{m.name}</div>
                        {m.genericName && <div className="text-[var(--ms-text-muted)]">{m.genericName}</div>}
                      </td>
                      <td className="py-3 px-4 text-[var(--ms-text-secondary)]">{m.category}</td>
                      <td className="py-3 px-4 text-[var(--ms-text-secondary)]">{m.unit}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[var(--ms-text-secondary)]">
                        {m.defaultCriticalThreshold} / {m.defaultMinThreshold} / {m.defaultMaxThreshold}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {canManageMedicines(currentUser) && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMedicine(m);
                              setShowMedicineForm(true);
                            }}
                            className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {showAddStock && (
        <AddInventoryModal
          facilities={facilities}
          medicines={medicines}
          defaultFacilityId={facilityFilter}
          onClose={() => setShowAddStock(false)}
          onSubmit={async (payload) => {
            await addInventoryRecord(payload);
            setShowAddStock(false);
          }}
        />
      )}

      {moveTarget && (
        <StockMovementModal
          record={moveTarget}
          onClose={() => setMoveTarget(null)}
          onSubmit={async (payload) => {
            await updateInventoryStock({ inventoryId: moveTarget.id, ...payload });
            setMoveTarget(null);
          }}
        />
      )}

      {thresholdTarget && (
        <ThresholdsModal
          record={thresholdTarget}
          onClose={() => setThresholdTarget(null)}
          onSubmit={async (c, mi, ma) => {
            await updateInventoryThresholds(thresholdTarget.id, c, mi, ma);
            setThresholdTarget(null);
          }}
        />
      )}

      {showMedicineForm && (
        <MedicineFormModal
          initial={editingMedicine}
          onClose={() => {
            setShowMedicineForm(false);
            setEditingMedicine(null);
          }}
          onSubmit={async (data) => {
            await saveMedicine({ ...data, id: editingMedicine?.id });
            setShowMedicineForm(false);
            setEditingMedicine(null);
          }}
        />
      )}
    </div>
  );
};

// --------- Modals ---------
const AddInventoryModal: React.FC<{
  facilities: ReturnType<typeof useMediSentinel>['facilities'];
  medicines: Medicine[];
  defaultFacilityId: string;
  onClose: () => void;
  onSubmit: (d: {
    facilityId: string;
    medicineId: string;
    quantity: number;
    criticalThreshold: number;
    minThreshold: number;
    maxThreshold: number;
    expiryDate: string;
    batchNumber?: string;
  }) => Promise<void>;
}> = ({ facilities, medicines, defaultFacilityId, onClose, onSubmit }) => {
  const initialMed = medicines[0];
  const [form, setForm] = useState({
    facilityId: defaultFacilityId || facilities[0]?.id || '',
    medicineId: initialMed?.id || '',
    quantity: '100',
    criticalThreshold: String(initialMed?.defaultCriticalThreshold ?? 25),
    minThreshold: String(initialMed?.defaultMinThreshold ?? 80),
    maxThreshold: String(initialMed?.defaultMaxThreshold ?? 200),
    expiryDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
    batchNumber: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleMedChange = (medId: string) => {
    const m = medicines.find((x) => x.id === medId);
    setForm((prev) => ({
      ...prev,
      medicineId: medId,
      criticalThreshold: String(m?.defaultCriticalThreshold ?? prev.criticalThreshold),
      minThreshold: String(m?.defaultMinThreshold ?? prev.minThreshold),
      maxThreshold: String(m?.defaultMaxThreshold ?? prev.maxThreshold),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = inventoryCreateSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your inputs.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ ...parsed.data, batchNumber: parsed.data.batchNumber || undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save inventory.');
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Add Inventory Record" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="p-3 bg-red-500/10 border border-red-500/35 text-xs text-red-600 dark:text-red-300 rounded-xl">{error}</div>}
        <label className="block">
          <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Facility *</span>
          <select value={form.facilityId} onChange={(e) => setForm({ ...form, facilityId: e.target.value })} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
            {facilities.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.district})</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Medicine *</span>
          <select value={form.medicineId} onChange={(e) => handleMedChange(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
            {medicines.map((m) => <option key={m.id} value={m.id}>{m.code} — {m.name} ({m.unit})</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <NumInput label="Quantity *" value={form.quantity} onChange={(v) => setForm({ ...form, quantity: v })} />
          <NumInput label="Critical *" value={form.criticalThreshold} onChange={(v) => setForm({ ...form, criticalThreshold: v })} />
          <NumInput label="Minimum *" value={form.minThreshold} onChange={(v) => setForm({ ...form, minThreshold: v })} />
          <NumInput label="Maximum *" value={form.maxThreshold} onChange={(v) => setForm({ ...form, maxThreshold: v })} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Expiry Date *</span>
            <input type="date" required value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Batch Number</span>
            <input value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} placeholder="AMX-26Z1" className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
          </label>
        </div>
        <ModalActions onClose={onClose} saving={saving} label="Save Inventory Record" />
      </form>
    </ModalShell>
  );
};

const StockMovementModal: React.FC<{
  record: InventoryRecord;
  onClose: () => void;
  onSubmit: (d: {
    mode: 'INCOMING' | 'OUTGOING' | 'ADJUSTMENT';
    amount: number;
    reason: string;
    referenceCode?: string;
    expiryDate?: string;
    batchNumber?: string;
  }) => Promise<void>;
}> = ({ record, onClose, onSubmit }) => {
  const [mode, setMode] = useState<'INCOMING' | 'OUTGOING' | 'ADJUSTMENT'>('INCOMING');
  const [amount, setAmount] = useState('50');
  const [reason, setReason] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [expiryDate, setExpiryDate] = useState(record.expiryDate);
  const [batchNumber, setBatchNumber] = useState(record.batchNumber || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const previewNew =
    mode === 'INCOMING'
      ? record.quantity + Number(amount || 0)
      : mode === 'OUTGOING'
      ? Math.max(0, record.quantity - Number(amount || 0))
      : Math.max(0, Number(amount || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = stockMovementSchema.safeParse({ mode, amount, reason, referenceCode, expiryDate, batchNumber });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your inputs.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ ...parsed.data, referenceCode: parsed.data.referenceCode || undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update stock.');
      setSaving(false);
    }
  };

  return (
    <ModalShell title={`Update Stock · ${record.medicineName}`} onClose={onClose}>
      <p className="text-xs text-[var(--ms-text-secondary)] mb-4">
        {record.facilityName} · Current quantity:{' '}
        <span className="font-mono font-semibold text-[var(--ms-text-primary)]">{record.quantity} {record.unit}</span>
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="p-3 bg-red-500/10 border border-red-500/35 text-xs text-red-600 dark:text-red-300 rounded-xl">{error}</div>}
        <div className="grid grid-cols-3 gap-2">
          {(['INCOMING', 'OUTGOING', 'ADJUSTMENT'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`py-2 px-2 text-xs font-semibold rounded-xl border transition-colors ${
                mode === m
                  ? 'bg-cyan-600 text-white border-cyan-500'
                  : 'ms-glass-subtle text-[var(--ms-text-secondary)] border-[var(--ms-glass-edge)]'
              }`}
            >
              {m === 'INCOMING' ? 'Incoming (+)' : m === 'OUTGOING' ? 'Outgoing (−)' : 'Set Exact'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <NumInput label={mode === 'ADJUSTMENT' ? 'New Exact Quantity *' : 'Quantity Delta *'} value={amount} onChange={setAmount} />
          <div className="ms-glass-subtle rounded-xl px-3 py-2 flex flex-col justify-center">
            <span className="text-[11px] text-[var(--ms-text-muted)]">Projected Stock</span>
            <span className="font-mono text-base font-bold text-cyan-700 dark:text-cyan-300 tabular-nums">
              {previewNew} {record.unit}
            </span>
          </div>
        </div>

        <label className="block">
          <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Audit Reason *</span>
          <input required value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g., Central medical store delivery or dispensing tally" className="ms-input w-full px-3 py-2 text-xs rounded-xl" />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Reference Code</span>
            <input value={referenceCode} onChange={(e) => setReferenceCode(e.target.value)} placeholder="RMS-2026-01" className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Batch Number</span>
            <input value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Expiry Date</span>
            <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
          </label>
        </div>

        <ModalActions onClose={onClose} saving={saving} label="Record Stock Movement" />
      </form>
    </ModalShell>
  );
};

const ThresholdsModal: React.FC<{
  record: InventoryRecord;
  onClose: () => void;
  onSubmit: (c: number, mi: number, ma: number) => Promise<void>;
}> = ({ record, onClose, onSubmit }) => {
  const [crit, setCrit] = useState(String(record.criticalThreshold));
  const [min, setMin] = useState(String(record.minThreshold));
  const [max, setMax] = useState(String(record.maxThreshold));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = Number(crit);
    const mi = Number(min);
    const ma = Number(max);
    if (c < 0 || mi < c || ma < mi) {
      setError('Thresholds must satisfy: 0 <= Critical <= Minimum <= Maximum.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit(c, mi, ma);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save thresholds.');
      setSaving(false);
    }
  };

  return (
    <ModalShell title="Configure Stock Thresholds" onClose={onClose}>
      <p className="text-xs text-[var(--ms-text-secondary)] mb-4">
        {record.medicineName} at {record.facilityName}
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="p-3 bg-red-500/10 border border-red-500/35 text-xs text-red-600 dark:text-red-300 rounded-xl">{error}</div>}
        <div className="grid grid-cols-3 gap-3">
          <NumInput label="Critical *" value={crit} onChange={setCrit} />
          <NumInput label="Minimum *" value={min} onChange={setMin} />
          <NumInput label="Maximum *" value={max} onChange={setMax} />
        </div>
        <ModalActions onClose={onClose} saving={saving} label="Save Thresholds" />
      </form>
    </ModalShell>
  );
};

const MedicineFormModal: React.FC<{
  initial: Medicine | null;
  onClose: () => void;
  onSubmit: (data: Omit<Medicine, 'id' | 'createdAt' | 'updatedAt' | 'isSimulated'>) => Promise<void>;
}> = ({ initial, onClose, onSubmit }) => {
  const [form, setForm] = useState({
    code: initial?.code || '',
    name: initial?.name || '',
    genericName: initial?.genericName || '',
    category: initial?.category || MEDICINE_CATEGORIES[0],
    unit: initial?.unit || 'packs',
    defaultCriticalThreshold: String(initial?.defaultCriticalThreshold ?? 30),
    defaultMinThreshold: String(initial?.defaultMinThreshold ?? 80),
    defaultMaxThreshold: String(initial?.defaultMaxThreshold ?? 200),
    isEssential: initial?.isEssential ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = medicineSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Check your inputs.');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ ...parsed.data, genericName: parsed.data.genericName || undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save medicine.');
      setSaving(false);
    }
  };

  return (
    <ModalShell title={initial ? 'Edit Medicine' : 'Add Medicine to Catalogue'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="p-3 bg-red-500/10 border border-red-500/35 text-xs text-red-600 dark:text-red-300 rounded-xl">{error}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Medicine Code *</span>
            <input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="AMX-500" className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono" />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Medicine Name *</span>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Amoxicillin 500mg Capsules" className="ms-input w-full px-3 py-2 text-xs rounded-xl" />
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Category *</span>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
              {MEDICINE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Unit *</span>
            <input required value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="packs / vials / boxes" className="ms-input w-full px-3 py-2 text-xs rounded-xl" />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Generic Name</span>
            <input value={form.genericName} onChange={(e) => setForm({ ...form, genericName: e.target.value })} className="ms-input w-full px-3 py-2 text-xs rounded-xl" />
          </label>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <NumInput label="Default Critical *" value={form.defaultCriticalThreshold} onChange={(v) => setForm({ ...form, defaultCriticalThreshold: v })} />
          <NumInput label="Default Min *" value={form.defaultMinThreshold} onChange={(v) => setForm({ ...form, defaultMinThreshold: v })} />
          <NumInput label="Default Max *" value={form.defaultMaxThreshold} onChange={(v) => setForm({ ...form, defaultMaxThreshold: v })} />
        </div>
        <ModalActions onClose={onClose} saving={saving} label={initial ? 'Save Changes' : 'Add Medicine'} />
      </form>
    </ModalShell>
  );
};

const ModalShell: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto" role="dialog" aria-modal="true">
    <div className="ms-glass-strong rounded-2xl w-full max-w-xl p-6 shadow-2xl my-8">
      <div className="flex items-center justify-between pb-3 border-b border-[var(--ms-glass-edge)] mb-4">
        <h2 className="text-base font-bold text-[var(--ms-text-primary)]">{title}</h2>
        <button type="button" onClick={onClose} className="text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)] p-1 rounded-lg">
          <X className="w-4 h-4" />
        </button>
      </div>
      {children}
    </div>
  </div>
);

const NumInput: React.FC<{ label: string; value: string; onChange: (v: string) => void }> = ({ label, value, onChange }) => (
  <label className="block">
    <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">{label}</span>
    <input required type="number" min="0" value={value} onChange={(e) => onChange(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl font-mono tabular-nums" />
  </label>
);

const ModalActions: React.FC<{ onClose: () => void; saving: boolean; label: string }> = ({ onClose, saving, label }) => (
  <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--ms-glass-edge)]">
    <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-medium text-[var(--ms-text-primary)] ms-glass-subtle rounded-xl">
      Cancel
    </button>
    <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 disabled:opacity-60">
      {saving ? 'Saving...' : label}
    </button>
  </div>
);
