import React from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import {
  AlertSeverity,
  FacilityMapStatus,
  RecommendationStatus,
  StockStatus,
} from '../../types/medisentinel';
import { FACILITY_MAP_META, STOCK_STATUS_META } from '../../lib/intelligence';

export const StockStatusText: React.FC<{ status: StockStatus }> = ({ status }) => {
  const meta = STOCK_STATUS_META[status];
  const darkColors: Record<StockStatus, string> = {
    [StockStatus.CRITICAL_SHORTAGE]: 'text-red-700 dark:text-red-400',
    [StockStatus.LOW_STOCK]: 'text-amber-700 dark:text-amber-300',
    [StockStatus.ADEQUATE]: 'text-emerald-700 dark:text-emerald-400',
    [StockStatus.EXCESS]: 'text-sky-700 dark:text-cyan-300',
    [StockStatus.EXPIRED]: 'text-red-900 dark:text-rose-300',
  };
  const Icon =
    status === StockStatus.CRITICAL_SHORTAGE
      ? AlertOctagon
      : status === StockStatus.LOW_STOCK
      ? AlertTriangle
      : status === StockStatus.ADEQUATE
      ? CheckCircle2
      : status === StockStatus.EXCESS
      ? ArrowUpCircle
      : XCircle;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${darkColors[status]}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
};

export const FacilityStatusText: React.FC<{ status: FacilityMapStatus }> = ({ status }) => {
  const meta = FACILITY_MAP_META[status];
  const darkColors: Record<FacilityMapStatus, string> = {
    [FacilityMapStatus.CRITICAL]: 'text-red-700 dark:text-red-400',
    [FacilityMapStatus.LOW]: 'text-orange-700 dark:text-amber-300',
    [FacilityMapStatus.ADEQUATE]: 'text-emerald-700 dark:text-emerald-400',
    [FacilityMapStatus.EXCESS]: 'text-sky-700 dark:text-cyan-300',
    [FacilityMapStatus.NO_REPORT]: 'text-slate-600 dark:text-slate-400',
  };
  const Icon =
    status === FacilityMapStatus.CRITICAL
      ? AlertOctagon
      : status === FacilityMapStatus.LOW
      ? AlertTriangle
      : status === FacilityMapStatus.ADEQUATE
      ? CheckCircle2
      : status === FacilityMapStatus.EXCESS
      ? ArrowUpCircle
      : Clock;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${darkColors[status]}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
};

export const SeverityText: React.FC<{ severity: AlertSeverity }> = ({ severity }) => {
  const map: Record<AlertSeverity, { label: string; cls: string }> = {
    [AlertSeverity.CRITICAL]: { label: 'Critical', cls: 'text-red-700 dark:text-red-400' },
    [AlertSeverity.HIGH]: { label: 'High', cls: 'text-orange-700 dark:text-amber-300' },
    [AlertSeverity.MEDIUM]: { label: 'Medium', cls: 'text-amber-700 dark:text-yellow-300' },
    [AlertSeverity.LOW]: { label: 'Low', cls: 'text-slate-600 dark:text-slate-400' },
  };
  const info = map[severity];
  return <span className={`text-xs font-semibold whitespace-nowrap ${info.cls}`}>{info.label}</span>;
};

export const RecommendationStatusText: React.FC<{ status: RecommendationStatus }> = ({ status }) => {
  const map: Record<RecommendationStatus, { label: string; cls: string }> = {
    [RecommendationStatus.PENDING]: { label: 'Pending Review', cls: 'text-amber-700 dark:text-amber-300' },
    [RecommendationStatus.APPROVED]: { label: 'Approved', cls: 'text-sky-700 dark:text-cyan-300' },
    [RecommendationStatus.REJECTED]: { label: 'Rejected', cls: 'text-slate-600 dark:text-slate-400' },
    [RecommendationStatus.COMPLETED]: { label: 'Completed', cls: 'text-emerald-700 dark:text-emerald-400' },
  };
  const info = map[status];
  return <span className={`text-xs font-semibold whitespace-nowrap ${info.cls}`}>{info.label}</span>;
};
