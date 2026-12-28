import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, RefreshCw, Sparkles } from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { useTheme } from '../../context/ThemeContext';
import {
  AlertSeverity,
  AlertStatus,
  AppRoute,
  FacilityMapStatus,
  RecommendationStatus,
  StockStatus,
} from '../../types/medisentinel';
import {
  classifyStockStatus,
  daysSinceDate,
  deriveFacilityMapStatus,
  FACILITY_MAP_META,
  REPORT_OVERDUE_DAYS,
} from '../../lib/intelligence';
import { RWANDA_PROVINCES } from '../../lib/rwanda';
import { RecommendationStatusText, SeverityText } from '../common/StatusIndicator';

interface DashboardViewProps {
  onNavigate: (route: AppRoute) => void;
  onSelectFacility: (facilityId: string) => void;
  onAskLisa: (prompt?: string, focusEntity?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onSelectFacility,
  onAskLisa,
}) => {
  const {
    facilities,
    inventory,
    alerts,
    recommendations,
    transactions,
    auditLogs,
    refreshData,
    loadingData,
  } = useMediSentinel();
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const chartColors = {
    grid: isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)',
    tick: isDark ? '#94a3b8' : '#475569',
    tooltipBg: isDark ? '#0a162b' : '#ffffff',
    tooltipBorder: isDark ? 'rgba(148, 163, 184, 0.25)' : '#cbd5e1',
    tooltipText: isDark ? '#f1f5f9' : '#0b1e3b',
  };

  const stats = useMemo(() => {
    const invByFacility = new Map<string, typeof inventory>();
    for (const item of inventory) {
      const list = invByFacility.get(item.facilityId) || [];
      list.push(item);
      invByFacility.set(item.facilityId, list);
    }

    let reporting = 0;
    let shortage = 0;
    let adequate = 0;
    let excess = 0;
    let lowOnly = 0;
    let noReport = 0;

    for (const f of facilities) {
      const fInv = invByFacility.get(f.id) || [];
      if (f.lastReportAt && daysSinceDate(f.lastReportAt) <= REPORT_OVERDUE_DAYS && fInv.length > 0) {
        reporting += 1;
      }
      const st = deriveFacilityMapStatus(f, fInv);
      if (st === FacilityMapStatus.CRITICAL) shortage += 1;
      else if (st === FacilityMapStatus.LOW) lowOnly += 1;
      else if (st === FacilityMapStatus.ADEQUATE) adequate += 1;
      else if (st === FacilityMapStatus.EXCESS) excess += 1;
      else noReport += 1;
    }

    const openAlerts = alerts.filter((a) => a.status === AlertStatus.OPEN);
    const criticalAlerts = openAlerts.filter((a) => a.severity === AlertSeverity.CRITICAL);

    return {
      totalFacilities: facilities.length,
      reporting,
      shortage,
      lowOnly,
      adequate,
      excess,
      noReport,
      totalInventoryItems: inventory.length,
      criticalAlertsCount: criticalAlerts.length,
      openAlertsCount: openAlerts.length,
    };
  }, [alerts, facilities, inventory]);

  const stockBreakdownData = useMemo(() => {
    const counts = {
      [StockStatus.CRITICAL_SHORTAGE]: 0,
      [StockStatus.LOW_STOCK]: 0,
      [StockStatus.ADEQUATE]: 0,
      [StockStatus.EXCESS]: 0,
      [StockStatus.EXPIRED]: 0,
    };
    for (const item of inventory) {
      const st = classifyStockStatus(
        item.quantity,
        item.criticalThreshold,
        item.minThreshold,
        item.maxThreshold,
        item.expiryDate
      );
      counts[st] += 1;
    }
    return [
      { name: 'Critical', count: counts[StockStatus.CRITICAL_SHORTAGE], fill: '#EF4444' },
      { name: 'Low Stock', count: counts[StockStatus.LOW_STOCK], fill: '#F97316' },
      { name: 'Adequate', count: counts[StockStatus.ADEQUATE], fill: '#22C55E' },
      { name: 'Excess', count: counts[StockStatus.EXCESS], fill: '#0EA5E9' },
      { name: 'Expired', count: counts[StockStatus.EXPIRED], fill: '#991B1B' },
    ];
  }, [inventory]);

  const facilityStatusData = useMemo(
    () =>
      [
        { name: 'Critical', value: stats.shortage, color: FACILITY_MAP_META.CRITICAL.hex },
        { name: 'Low Stock', value: stats.lowOnly, color: FACILITY_MAP_META.LOW.hex },
        { name: 'Adequate', value: stats.adequate, color: FACILITY_MAP_META.ADEQUATE.hex },
        { name: 'Excess', value: stats.excess, color: FACILITY_MAP_META.EXCESS.hex },
        { name: 'No Report', value: stats.noReport, color: FACILITY_MAP_META.NO_REPORT.hex },
      ].filter((d) => d.value > 0),
    [stats]
  );

  const regionalData = useMemo(() => {
    return RWANDA_PROVINCES.map((province) => {
      const shortName = province.replace(' Province', '').replace(' City', '');
      const provInv = inventory.filter((i) => i.province === province);
      let critOrLow = 0;
      let adequateCount = 0;
      let excessCount = 0;
      for (const item of provInv) {
        const st = classifyStockStatus(
          item.quantity,
          item.criticalThreshold,
          item.minThreshold,
          item.maxThreshold,
          item.expiryDate
        );
        if (st === StockStatus.CRITICAL_SHORTAGE || st === StockStatus.LOW_STOCK || st === StockStatus.EXPIRED)
          critOrLow += 1;
        else if (st === StockStatus.EXCESS) excessCount += 1;
        else adequateCount += 1;
      }
      return {
        region: shortName,
        'Shortage / Low': critOrLow,
        Adequate: adequateCount,
        Excess: excessCount,
      };
    });
  }, [inventory]);

  const criticalAlertList = useMemo(
    () =>
      alerts
        .filter((a) => a.status === AlertStatus.OPEN && (a.severity === AlertSeverity.CRITICAL || a.severity === AlertSeverity.HIGH))
        .slice(0, 5),
    [alerts]
  );

  const latestRecs = useMemo(
    () =>
      recommendations
        .filter((r) => r.status === RecommendationStatus.PENDING || r.status === RecommendationStatus.APPROVED)
        .slice(0, 4),
    [recommendations]
  );

  const recentActivity = useMemo(() => {
    const combined = [
      ...transactions.slice(0, 5).map((t) => ({
        id: t.id,
        label: `${t.type.replace(/_/g, ' ')}: ${t.medicineName || 'Medicine'}`,
        detail: `${t.facilityName || ''} · ${t.delta >= 0 ? '+' : ''}${t.delta} units`,
        time: t.timestamp,
      })),
      ...auditLogs.slice(0, 4).map((l) => ({
        id: l.id,
        label: l.action.replace(/_/g, ' '),
        detail: `${l.entityName || l.entityType} · ${l.actorName}`,
        time: l.timestamp,
      })),
    ];
    return combined.sort((a, b) => b.time.localeCompare(a.time)).slice(0, 6);
  }, [auditLogs, transactions]);

  const kpiCards = [
    {
      label: 'Registered Facilities',
      value: stats.totalFacilities,
      sub: `${stats.reporting} reporting`,
      colorClass: 'text-[var(--ms-text-primary)]',
    },
    {
      label: 'Reporting Inventory',
      value: stats.reporting,
      sub: `of ${stats.totalFacilities} active`,
      colorClass: 'text-cyan-600 dark:text-cyan-300',
    },
    {
      label: 'Critical Shortages',
      value: stats.shortage,
      sub: `${stats.lowOnly} low stock`,
      colorClass: 'text-red-600 dark:text-red-400',
    },
    {
      label: 'Adequate Stock',
      value: stats.adequate,
      sub: 'within range',
      colorClass: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Excess Stock',
      value: stats.excess,
      sub: 'redistribution eligible',
      colorClass: 'text-sky-600 dark:text-sky-400',
    },
    {
      label: 'Monitored Items',
      value: stats.totalInventoryItems,
      sub: 'facility-medicine lots',
      colorClass: 'text-[var(--ms-text-primary)]',
    },
    {
      label: 'Critical Alerts',
      value: stats.criticalAlertsCount,
      sub: `${stats.openAlertsCount} total open`,
      colorClass: 'text-rose-600 dark:text-rose-400',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
            Command Center
          </p>
          <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] tracking-tight">
            National Resource Overview
          </h1>
          <p className="text-xs text-[var(--ms-text-secondary)] mt-1">
            Live metrics calculated directly from registered healthcare facilities and inventory records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={refreshData}
            disabled={loadingData}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium ms-glass-subtle hover:border-cyan-500/40 text-[var(--ms-text-primary)] rounded-xl transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-cyan-600 hover:bg-cyan-500 rounded-xl transition-colors whitespace-nowrap"
          >
            Open Live Map
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {kpiCards.map((k) => (
          <div
            key={k.label}
            className="ms-glass rounded-2xl px-4 py-3.5 flex flex-col justify-between"
          >
            <span className="text-[11px] font-medium text-[var(--ms-text-secondary)] leading-snug">
              {k.label}
            </span>
            <span className={`mt-2 text-2xl font-bold tabular-nums font-mono ${k.colorClass}`}>
              {k.value}
            </span>
            <span className="mt-1 text-[10px] text-[var(--ms-text-muted)]">{k.sub}</span>
          </div>
        ))}
      </div>

      {/* LISA Intelligence Banner Card */}
      <div className="ms-glass rounded-2xl p-4 sm:p-5 border border-cyan-500/25 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-cyan-600 dark:text-cyan-300" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">
              LISA Intelligence Insights
            </h2>
            <p className="text-xs text-[var(--ms-text-secondary)] mt-0.5 leading-relaxed">
              Ask LISA to brief leadership on Rwanda&apos;s {stats.shortage} shortage facilities, {stats.excess} excess-stock donors, and {stats.openAlertsCount} open alerts.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            'Summarize today’s national medicine risk',
            'Rank top redistribution opportunities',
            'Draft ministerial briefing memo',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onAskLisa(prompt, 'National Dashboard')}
              className="px-3 py-1.5 rounded-xl text-xs font-medium ms-glass-subtle hover:border-cyan-500/45 text-[var(--ms-text-primary)] transition-colors whitespace-nowrap"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 ms-glass rounded-2xl p-5">
          <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">Medicine Availability</h2>
          <p className="text-xs text-[var(--ms-text-muted)] mt-0.5 mb-4">
            Inventory records by automatic classification
          </p>
          {inventory.length === 0 ? (
            <EmptyChartState label="No inventory records yet." />
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockBreakdownData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: chartColors.tick }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chartColors.tick }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      background: chartColors.tooltipBg,
                      borderColor: chartColors.tooltipBorder,
                      color: chartColors.tooltipText,
                      fontSize: 12,
                    }}
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)' }}
                  />
                  <Bar dataKey="count" radius={[5, 5, 0, 0]} maxBarSize={38}>
                    {stockBreakdownData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-3 ms-glass rounded-2xl p-5">
          <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">Facility Status</h2>
          <p className="text-xs text-[var(--ms-text-muted)] mt-0.5 mb-4">Share of registered facilities</p>
          {facilityStatusData.length === 0 ? (
            <EmptyChartState label="No facilities registered." />
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={facilityStatusData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="46%"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {facilityStatusData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      background: chartColors.tooltipBg,
                      borderColor: chartColors.tooltipBorder,
                      color: chartColors.tooltipText,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, color: chartColors.tick }} iconType="circle" />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 ms-glass rounded-2xl p-5">
          <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">Regional Resource Distribution</h2>
          <p className="text-xs text-[var(--ms-text-muted)] mt-0.5 mb-4">
            Stock condition across Rwanda&apos;s five provinces
          </p>
          {inventory.length === 0 ? (
            <EmptyChartState label="No regional inventory data." />
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionalData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} vertical={false} />
                  <XAxis dataKey="region" tick={{ fontSize: 11, fill: chartColors.tick }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chartColors.tick }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      background: chartColors.tooltipBg,
                      borderColor: chartColors.tooltipBorder,
                      color: chartColors.tooltipText,
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, color: chartColors.tick }} iconType="circle" />
                  <Bar dataKey="Shortage / Low" stackId="a" fill="#EF4444" maxBarSize={34} />
                  <Bar dataKey="Adequate" stackId="a" fill="#22C55E" maxBarSize={34} />
                  <Bar dataKey="Excess" stackId="a" fill="#0EA5E9" radius={[5, 5, 0, 0]} maxBarSize={34} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Operational Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 ms-glass rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">Priority Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline whitespace-nowrap"
            >
              View all ({stats.openAlertsCount})
            </button>
          </div>
          {criticalAlertList.length === 0 ? (
            <p className="text-xs text-[var(--ms-text-muted)] py-8 text-center">No open critical or high alerts.</p>
          ) : (
            <ul className="divide-y divide-[var(--ms-glass-edge)]">
              {criticalAlertList.map((a) => (
                <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <SeverityText severity={a.severity} />
                    <span className="text-[11px] text-[var(--ms-text-muted)] tabular-nums">
                      {new Date(a.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[var(--ms-text-primary)] mt-1">{a.title}</p>
                  <button
                    type="button"
                    onClick={() => onSelectFacility(a.facilityId)}
                    className="text-[11px] text-cyan-700 dark:text-cyan-300 hover:underline mt-0.5 text-left"
                  >
                    {a.facilityName} · {a.district}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-4 ms-glass rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">Latest Recommendations</h2>
            <button
              type="button"
              onClick={() => onNavigate('intelligence')}
              className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline whitespace-nowrap"
            >
              Open engine
            </button>
          </div>
          {latestRecs.length === 0 ? (
            <p className="text-xs text-[var(--ms-text-muted)] py-8 text-center">
              No pending redistribution recommendations.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--ms-glass-edge)]">
              {latestRecs.map((r) => (
                <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-medium text-[var(--ms-text-muted)]">
                      {r.medicineCode || 'MED'}
                    </span>
                    <RecommendationStatusText status={r.status} />
                  </div>
                  <p className="text-xs font-semibold text-[var(--ms-text-primary)] mt-1">
                    {r.recommendedQty} {r.unit} {r.medicineName}
                  </p>
                  <p className="text-[11px] text-[var(--ms-text-muted)] mt-0.5 leading-relaxed">
                    {r.sourceFacilityName} → {r.targetFacilityName} · {r.distanceKm} km
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-4 ms-glass rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">Recent Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 hover:underline whitespace-nowrap"
            >
              Inventory ledger
            </button>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-xs text-[var(--ms-text-muted)] py-8 text-center">No recorded activity yet.</p>
          ) : (
            <ul className="divide-y divide-[var(--ms-glass-edge)]">
              {recentActivity.map((act) => (
                <li key={act.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--ms-text-primary)] truncate">{act.label}</p>
                    <span className="text-[11px] text-[var(--ms-text-muted)] whitespace-nowrap tabular-nums">
                      {new Date(act.time).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ms-text-muted)] mt-0.5 truncate">{act.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

const EmptyChartState: React.FC<{ label: string }> = ({ label }) => (
  <div className="h-[240px] flex items-center justify-center text-xs text-[var(--ms-text-muted)] border border-dashed border-[var(--ms-glass-edge)] rounded-xl">
    {label}
  </div>
);
