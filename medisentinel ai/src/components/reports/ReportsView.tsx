import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileText, Sparkles } from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { useTheme } from '../../context/ThemeContext';
import { StockStatus } from '../../types/medisentinel';
import { classifyStockStatus, daysUntilDate, EXPIRING_SOON_DAYS } from '../../lib/intelligence';
import { canExportReports } from '../../lib/permissions';
import { ALL_DISTRICTS, PROVINCE_DISTRICTS, RWANDA_PROVINCES } from '../../lib/rwanda';
import { exportToCsv, exportToPdf } from '../../lib/exporters';

type ReportType =
  | 'national_availability'
  | 'district_healthcare'
  | 'facility_inventory'
  | 'shortages'
  | 'excess'
  | 'expiry'
  | 'redistribution';

const REPORT_OPTIONS: { id: ReportType; label: string; desc: string }[] = [
  { id: 'national_availability', label: 'National Medicine Availability', desc: 'Aggregated stock counts and statuses across all facilities.' },
  { id: 'district_healthcare', label: 'District Healthcare Summary', desc: 'Facility counts, shortages, and excess grouped by district.' },
  { id: 'facility_inventory', label: 'Facility Inventory Detail', desc: 'Complete medicine quantities, thresholds, and batches per facility.' },
  { id: 'shortages', label: 'Medicine Shortage Report', desc: 'All critical shortage, stock-out, and low-stock items.' },
  { id: 'excess', label: 'Excess Inventory Report', desc: 'Stock exceeding maximum thresholds eligible for redistribution.' },
  { id: 'expiry', label: 'Expiry & Near-Expiry Report', desc: `Expired stock and batches expiring within ${EXPIRING_SOON_DAYS} days.` },
  { id: 'redistribution', label: 'Redistribution Report', desc: 'History and status of all Intelligence Engine recommendations.' },
];

interface ReportsViewProps {
  onAskLisa: (prompt?: string, focusEntity?: string) => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ onAskLisa }) => {
  const { currentUser, facilities, inventory, recommendations, reports, recordReport, pushToast } = useMediSentinel();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [reportType, setReportType] = useState<ReportType>('national_availability');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');

  const availableDistricts = useMemo(
    () => (provinceFilter && PROVINCE_DISTRICTS[provinceFilter] ? PROVINCE_DISTRICTS[provinceFilter] : ALL_DISTRICTS),
    [provinceFilter]
  );

  const inDateRange = (iso?: string) => {
    if (!iso) return true;
    const d = iso.slice(0, 10);
    if (dateStart && d < dateStart) return false;
    if (dateEnd && d > dateEnd) return false;
    return true;
  };

  const reportData = useMemo<{
    title: string;
    headers: string[];
    rows: (string | number)[][];
    chartData: { label: string; count: number }[];
    containsSimulated: boolean;
  }>(() => {
    const invFiltered = inventory.filter((i) => {
      if (provinceFilter && i.province !== provinceFilter) return false;
      if (districtFilter && i.district !== districtFilter) return false;
      if (!inDateRange(i.lastUpdatedAt)) return false;
      return true;
    });

    const facFiltered = facilities.filter((f) => {
      if (provinceFilter && f.province !== provinceFilter) return false;
      if (districtFilter && f.district !== districtFilter) return false;
      return true;
    });

    const recFiltered = recommendations.filter((r) => {
      if (provinceFilter && r.sourceProvince !== provinceFilter && r.targetProvince !== provinceFilter) return false;
      if (districtFilter && r.sourceDistrict !== districtFilter && r.targetDistrict !== districtFilter) return false;
      if (!inDateRange(r.createdAt)) return false;
      return true;
    });

    const classify = (i: (typeof inventory)[number]) =>
      classifyStockStatus(i.quantity, i.criticalThreshold, i.minThreshold, i.maxThreshold, i.expiryDate);

    if (reportType === 'national_availability') {
      const grouped = new Map<string, { code: string; name: string; unit: string; total: number; crit: number; low: number; adeq: number; excess: number }>();
      for (const i of invFiltered) {
        const key = i.medicineId;
        const curr = grouped.get(key) || { code: i.medicineCode || '', name: i.medicineName || '', unit: i.unit || 'units', total: 0, crit: 0, low: 0, adeq: 0, excess: 0 };
        curr.total += i.quantity;
        const st = classify(i);
        if (st === StockStatus.CRITICAL_SHORTAGE || st === StockStatus.EXPIRED) curr.crit += 1;
        else if (st === StockStatus.LOW_STOCK) curr.low += 1;
        else if (st === StockStatus.EXCESS) curr.excess += 1;
        else curr.adeq += 1;
        grouped.set(key, curr);
      }
      const list = Array.from(grouped.values());
      return {
        title: 'National Medicine Availability Report',
        headers: ['Code', 'Medicine', 'Unit', 'Total Qty', 'Critical/Exp', 'Low', 'Adequate', 'Excess'],
        rows: list.map((g) => [g.code, g.name, g.unit, g.total, g.crit, g.low, g.adeq, g.excess]),
        chartData: list.slice(0, 10).map((g) => ({ label: g.code || g.name.slice(0, 8), count: g.total })),
        containsSimulated: invFiltered.some((i) => i.isSimulated),
      };
    }

    if (reportType === 'district_healthcare') {
      const grouped = new Map<string, { district: string; province: string; facilities: number; items: number; shortages: number; excess: number }>();
      for (const f of facFiltered) {
        const curr = grouped.get(f.district) || { district: f.district, province: f.province, facilities: 0, items: 0, shortages: 0, excess: 0 };
        curr.facilities += 1;
        grouped.set(f.district, curr);
      }
      for (const i of invFiltered) {
        const d = i.district || 'Unknown';
        const curr = grouped.get(d) || { district: d, province: i.province || '', facilities: 0, items: 0, shortages: 0, excess: 0 };
        curr.items += 1;
        const st = classify(i);
        if (st === StockStatus.CRITICAL_SHORTAGE || st === StockStatus.LOW_STOCK || st === StockStatus.EXPIRED) curr.shortages += 1;
        if (st === StockStatus.EXCESS) curr.excess += 1;
        grouped.set(d, curr);
      }
      const list = Array.from(grouped.values()).sort((a, b) => a.district.localeCompare(b.district));
      return {
        title: 'District Healthcare Summary Report',
        headers: ['District', 'Province', 'Facilities', 'Monitored Items', 'Shortages/Low', 'Excess'],
        rows: list.map((g) => [g.district, g.province, g.facilities, g.items, g.shortages, g.excess]),
        chartData: list.map((g) => ({ label: g.district, count: g.items })),
        containsSimulated: facFiltered.some((f) => f.isSimulated),
      };
    }

    if (reportType === 'shortages') {
      const list = invFiltered.filter((i) => {
        const st = classify(i);
        return st === StockStatus.CRITICAL_SHORTAGE || st === StockStatus.LOW_STOCK;
      });
      return {
        title: 'Medicine Shortage Report',
        headers: ['Code', 'Medicine', 'Facility', 'District', 'Available', 'Critical', 'Minimum', 'Status'],
        rows: list.map((i) => [i.medicineCode || '', i.medicineName || '', i.facilityName || '', i.district || '', i.quantity, i.criticalThreshold, i.minThreshold, classify(i)]),
        chartData: list.slice(0, 10).map((i) => ({ label: `${i.medicineCode} (${(i.district || '').slice(0, 5)})`, count: i.quantity })),
        containsSimulated: list.some((i) => i.isSimulated),
      };
    }

    if (reportType === 'excess') {
      const list = invFiltered.filter((i) => classify(i) === StockStatus.EXCESS);
      return {
        title: 'Excess Inventory Report',
        headers: ['Code', 'Medicine', 'Facility', 'District', 'Available', 'Max Threshold', 'Surplus', 'Expiry'],
        rows: list.map((i) => [i.medicineCode || '', i.medicineName || '', i.facilityName || '', i.district || '', i.quantity, i.maxThreshold, i.quantity - i.maxThreshold, i.expiryDate]),
        chartData: list.slice(0, 10).map((i) => ({ label: `${i.medicineCode} (${(i.district || '').slice(0, 5)})`, count: Math.max(0, i.quantity - i.maxThreshold) })),
        containsSimulated: list.some((i) => i.isSimulated),
      };
    }

    if (reportType === 'expiry') {
      const list = invFiltered.filter((i) => daysUntilDate(i.expiryDate) <= EXPIRING_SOON_DAYS);
      return {
        title: 'Expiry & Near-Expiry Report',
        headers: ['Code', 'Medicine', 'Facility', 'Batch', 'Quantity', 'Expiry Date', 'Days Left', 'Status'],
        rows: list.map((i) => {
          const d = daysUntilDate(i.expiryDate);
          return [i.medicineCode || '', i.medicineName || '', i.facilityName || '', i.batchNumber || 'N/A', i.quantity, i.expiryDate, d, d < 0 ? 'EXPIRED' : 'EXPIRING_SOON'];
        }),
        chartData: list.slice(0, 10).map((i) => ({ label: i.medicineCode || 'MED', count: i.quantity })),
        containsSimulated: list.some((i) => i.isSimulated),
      };
    }

    if (reportType === 'redistribution') {
      return {
        title: 'Redistribution Recommendations Report',
        headers: ['Medicine', 'Source', 'Recipient', 'Qty', 'Distance (km)', 'Priority', 'Status', 'Created'],
        rows: recFiltered.map((r) => [r.medicineName || '', r.sourceFacilityName || '', r.targetFacilityName || '', r.recommendedQty, r.distanceKm, r.priority, r.status, r.createdAt.slice(0, 10)]),
        chartData: [
          { label: 'Pending', count: recFiltered.filter((r) => r.status === 'PENDING').length },
          { label: 'Approved', count: recFiltered.filter((r) => r.status === 'APPROVED').length },
          { label: 'Completed', count: recFiltered.filter((r) => r.status === 'COMPLETED').length },
          { label: 'Rejected', count: recFiltered.filter((r) => r.status === 'REJECTED').length },
        ],
        containsSimulated: recFiltered.some((r) => r.isSimulated),
      };
    }

    return {
      title: 'Facility Inventory Detail Report',
      headers: ['Facility', 'District', 'Code', 'Medicine', 'Qty', 'Unit', 'Expiry', 'Status'],
      rows: invFiltered.map((i) => [i.facilityName || '', i.district || '', i.medicineCode || '', i.medicineName || '', i.quantity, i.unit || '', i.expiryDate, classify(i)]),
      chartData: invFiltered.slice(0, 10).map((i) => ({ label: `${i.medicineCode} (${(i.district || '').slice(0, 5)})`, count: i.quantity })),
      containsSimulated: invFiltered.some((i) => i.isSimulated),
    };
  }, [dateEnd, dateStart, districtFilter, facilities, inventory, provinceFilter, recommendations, reportType]);

  const handleExportCsv = async () => {
    const fname = `medisentinel-${reportType}-${new Date().toISOString().slice(0, 10)}.csv`;
    exportToCsv(fname, reportData.headers, reportData.rows);
    await recordReport({
      title: reportData.title,
      reportType,
      dateRangeStart: dateStart || undefined,
      dateRangeEnd: dateEnd || undefined,
      provinceFilter: provinceFilter || undefined,
      districtFilter: districtFilter || undefined,
      format: 'CSV',
      recordCount: reportData.rows.length,
      summaryText: `${reportData.rows.length} rows exported.`,
    });
    pushToast('success', `Exported ${fname}.`);
  };

  const handleExportPdf = async () => {
    const fname = `medisentinel-${reportType}-${new Date().toISOString().slice(0, 10)}.pdf`;
    exportToPdf({
      title: reportData.title,
      subtitle: `${provinceFilter || 'All Provinces'} · ${districtFilter || 'All Districts'}`,
      filename: fname,
      headers: reportData.headers,
      rows: reportData.rows,
      generatedBy: currentUser?.displayName || 'Administrator',
      containsSimulated: reportData.containsSimulated,
      summaryLines: [`Total Records: ${reportData.rows.length}${dateStart || dateEnd ? ` · Date Range: ${dateStart || 'Start'} to ${dateEnd || 'Present'}` : ''}`],
    });
    await recordReport({
      title: reportData.title,
      reportType,
      dateRangeStart: dateStart || undefined,
      dateRangeEnd: dateEnd || undefined,
      provinceFilter: provinceFilter || undefined,
      districtFilter: districtFilter || undefined,
      format: 'PDF',
      recordCount: reportData.rows.length,
      summaryText: `${reportData.rows.length} rows exported.`,
    });
    pushToast('success', `Generated PDF report ${fname}.`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
            Analytics &amp; Exports
          </p>
          <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] tracking-tight">
            Reports &amp; Analytics
          </h1>
          <p className="text-xs text-[var(--ms-text-secondary)] mt-1">
            Generate official national, district, shortage, excess, expiry, and redistribution reports from live stored records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() =>
              onAskLisa(
                `Draft an executive summary for the "${reportData.title}" covering ${provinceFilter || 'all provinces'} and ${districtFilter || 'all districts'}. Highlight risks and concrete next steps.`,
                reportData.title
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-800 dark:text-cyan-200 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" /> Draft Summary with LISA
          </button>
          {canExportReports(currentUser) && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[var(--ms-text-primary)] ms-glass-subtle hover:border-cyan-500/40 rounded-xl whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1E3B] dark:bg-cyan-600 rounded-xl hover:bg-[#163059] dark:hover:bg-cyan-500 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" /> Export PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* Report Configuration */}
      <div className="ms-glass rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <label className="block lg:col-span-2">
          <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Report Type</span>
          <select value={reportType} onChange={(e) => setReportType(e.target.value as ReportType)} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
            {REPORT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">Province</span>
          <select
            value={provinceFilter}
            onChange={(e) => {
              setProvinceFilter(e.target.value);
              setDistrictFilter('');
            }}
            className="ms-input w-full px-3 py-2 text-xs rounded-xl"
          >
            <option value="">All Provinces</option>
            {RWANDA_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">District</span>
          <select value={districtFilter} onChange={(e) => setDistrictFilter(e.target.value)} className="ms-input w-full px-3 py-2 text-xs rounded-xl">
            <option value="">All Districts</option>
            {availableDistricts.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">From</span>
            <input type="date" value={dateStart} onChange={(e) => setDateStart(e.target.value)} className="ms-input w-full px-2 py-2 text-xs rounded-xl font-mono" />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-[var(--ms-text-muted)] block mb-1">To</span>
            <input type="date" value={dateEnd} onChange={(e) => setDateEnd(e.target.value)} className="ms-input w-full px-2 py-2 text-xs rounded-xl font-mono" />
          </label>
        </div>
      </div>

      {/* Visual Chart */}
      <div className="ms-glass rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">{reportData.title}</h2>
            <p className="text-xs text-[var(--ms-text-muted)] mt-0.5">
              {reportData.rows.length} record{reportData.rows.length === 1 ? '' : 's'} included
              {reportData.containsSimulated ? ' · Includes SIMULATED demonstration records' : ''}
            </p>
          </div>
        </div>
        {reportData.chartData.length > 0 && (
          <div className="h-[220px] mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reportData.chartData} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? 'rgba(148,163,184,0.14)' : 'rgba(15,23,42,0.08)'} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    background: isDark ? '#0a162b' : '#ffffff',
                    borderColor: isDark ? 'rgba(148,163,184,0.25)' : '#cbd5e1',
                    color: isDark ? '#f1f5f9' : '#0b1e3b',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" fill={isDark ? '#22d3ee' : '#0891b2'} radius={[5, 5, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Preview Table */}
      <div className="ms-glass rounded-2xl overflow-hidden">
        {reportData.rows.length === 0 ? (
          <p className="p-8 text-center text-xs text-[var(--ms-text-muted)]">No records match this report filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                <tr>
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-2.5 px-4 font-semibold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-500/5">
                    {row.map((cell, ci) => (
                      <td key={ci} className="py-2.5 px-4 text-[var(--ms-text-primary)] whitespace-nowrap font-mono tabular-nums">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Export History */}
      {reports.length > 0 && (
        <div className="ms-glass rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--ms-glass-edge)]">
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">Exported Report Log ({reports.length})</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-500/10 border-b border-[var(--ms-glass-edge)] text-[var(--ms-text-muted)] text-left">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Generated</th>
                  <th className="py-2.5 px-4 font-semibold">Report Title</th>
                  <th className="py-2.5 px-4 font-semibold">Format</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Records</th>
                  <th className="py-2.5 px-4 font-semibold">Prepared By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ms-glass-edge)]">
                {reports.slice(0, 15).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-500/5">
                    <td className="py-2.5 px-4 font-mono text-[var(--ms-text-muted)] tabular-nums whitespace-nowrap">
                      {new Date(r.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-[var(--ms-text-primary)]">{r.title}</td>
                    <td className="py-2.5 px-4 font-mono text-cyan-700 dark:text-cyan-300">{r.format}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[var(--ms-text-primary)]">{r.recordCount}</td>
                    <td className="py-2.5 px-4 text-[var(--ms-text-secondary)]">{r.generatedByName || r.generatedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
