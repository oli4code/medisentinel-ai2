import {
  AlertRecord,
  AlertStatus,
  Facility,
  FacilityMapStatus,
  InventoryRecord,
  Medicine,
  RedistributionRecommendation,
  StockStatus,
} from '../types/medisentinel';
import { classifyStockStatus, daysSinceDate, daysUntilDate, deriveFacilityMapStatus, EXPIRING_SOON_DAYS, REPORT_OVERDUE_DAYS } from './intelligence';

export interface LisaChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface LisaStatus {
  configured: boolean;
  model: string;
  assistant: string;
}

export interface LisaContextData {
  facilities: Facility[];
  medicines: Medicine[];
  inventory: InventoryRecord[];
  alerts: AlertRecord[];
  recommendations: RedistributionRecommendation[];
}

/**
 * Builds a compact, verified database context snapshot authorized for LISA to reason over.
 * Strictly serializes real database records — never invents data.
 */
export function buildLisaContextSnapshot(data: LisaContextData): {
  summaryText: string;
  metrics: {
    facilities: number;
    reporting: number;
    criticalFacilities: number;
    lowFacilities: number;
    adequateFacilities: number;
    excessFacilities: number;
    overdueFacilities: number;
    criticalItems: number;
    excessItems: number;
    expiredItems: number;
    expiringSoonItems: number;
    openAlerts: number;
    pendingRecs: number;
    containsSimulated: boolean;
  };
} {
  const { facilities, medicines, inventory, alerts, recommendations } = data;
  const invByFac = new Map<string, InventoryRecord[]>();
  inventory.forEach((i) => {
    const arr = invByFac.get(i.facilityId) || [];
    arr.push(i);
    invByFac.set(i.facilityId, arr);
  });

  let reporting = 0;
  let criticalFacilities = 0;
  let lowFacilities = 0;
  let adequateFacilities = 0;
  let excessFacilities = 0;
  let overdueFacilities = 0;

  const overdueList: string[] = [];
  const districtStats = new Map<string, { province: string; facilities: number; critical: number; low: number; excess: number }>();

  for (const f of facilities) {
    const items = invByFac.get(f.id) || [];
    const st = deriveFacilityMapStatus(f, items);
    const dStat = districtStats.get(f.district) || { province: f.province, facilities: 0, critical: 0, low: 0, excess: 0 };
    dStat.facilities += 1;

    if (f.lastReportAt && daysSinceDate(f.lastReportAt) <= REPORT_OVERDUE_DAYS && items.length > 0) reporting += 1;
    else {
      overdueFacilities += 1;
      overdueList.push(`${f.name} (${f.code}, ${f.district}, lastReport: ${f.lastReportAt ? f.lastReportAt.slice(0, 10) : 'NEVER'})`);
    }

    if (st === FacilityMapStatus.CRITICAL) {
      criticalFacilities += 1;
      dStat.critical += 1;
    } else if (st === FacilityMapStatus.LOW) {
      lowFacilities += 1;
      dStat.low += 1;
    } else if (st === FacilityMapStatus.EXCESS) {
      excessFacilities += 1;
      dStat.excess += 1;
    } else if (st === FacilityMapStatus.ADEQUATE) {
      adequateFacilities += 1;
    }
    districtStats.set(f.district, dStat);
  }

  const criticalItemsList: string[] = [];
  const lowItemsList: string[] = [];
  const excessItemsList: string[] = [];
  const expiredItemsList: string[] = [];
  const expiringSoonList: string[] = [];

  for (const rec of inventory) {
    const st = classifyStockStatus(rec.quantity, rec.criticalThreshold, rec.minThreshold, rec.maxThreshold, rec.expiryDate);
    const dLeft = daysUntilDate(rec.expiryDate);
    const line = `${rec.medicineName} [${rec.medicineCode || ''}] @ ${rec.facilityName} (${rec.district}): qty=${rec.quantity} ${rec.unit || 'units'}, crit=${rec.criticalThreshold}, min=${rec.minThreshold}, max=${rec.maxThreshold}, exp=${rec.expiryDate}${rec.batchNumber ? `, batch=${rec.batchNumber}` : ''}${rec.isSimulated ? ' [SIMULATED]' : ''}`;

    if (st === StockStatus.EXPIRED) expiredItemsList.push(line);
    else if (st === StockStatus.CRITICAL_SHORTAGE) criticalItemsList.push(line);
    else if (st === StockStatus.LOW_STOCK) lowItemsList.push(line);
    else if (st === StockStatus.EXCESS) excessItemsList.push(line);

    if (dLeft >= 0 && dLeft <= EXPIRING_SOON_DAYS) {
      expiringSoonList.push(`${line} (${dLeft}d remaining)`);
    }
  }

  const openAlerts = alerts.filter((a) => a.status === AlertStatus.OPEN);
  const pendingRecs = recommendations.filter((r) => r.status === 'PENDING');
  const containsSimulated = facilities.some((f) => f.isSimulated) || inventory.some((i) => i.isSimulated);

  const lines = [
    `Dataset Flag: ${containsSimulated ? 'CONTAINS SIMULATED DEMONSTRATION RECORDS' : 'VERIFIED WORKSPACE RECORDS'}`,
    `Generated Snapshot Time: ${new Date().toISOString()}`,
    `Totals: ${facilities.length} facilities (${reporting} reporting, ${overdueFacilities} overdue/no-report), ${medicines.length} catalogued medicines, ${inventory.length} inventory lots, ${openAlerts.length} open alerts, ${recommendations.length} total recommendations (${pendingRecs.length} pending).`,
    `Facility Status Breakdown: Critical=${criticalFacilities}, Low=${lowFacilities}, Adequate=${adequateFacilities}, Excess=${excessFacilities}, Overdue/NoReport=${overdueFacilities}.`,
    '',
    'District Summary:',
    ...Array.from(districtStats.entries()).map(
      ([district, s]) => `- ${district} (${s.province}): ${s.facilities} facilities | Critical=${s.critical} | Low=${s.low} | Excess=${s.excess}`
    ),
    '',
    `Critical Shortage & Stock-Out Items (${criticalItemsList.length}):`,
    ...(criticalItemsList.length ? criticalItemsList.map((l) => `- ${l}`) : ['- None']),
    '',
    `Expired Batches — DO NOT REDISTRIBUTE (${expiredItemsList.length}):`,
    ...(expiredItemsList.length ? expiredItemsList.map((l) => `- ${l}`) : ['- None']),
    '',
    `Low Stock Items (${lowItemsList.length}):`,
    ...(lowItemsList.length ? lowItemsList.slice(0, 30).map((l) => `- ${l}`) : ['- None']),
    '',
    `Excess Stock Items (${excessItemsList.length}):`,
    ...(excessItemsList.length ? excessItemsList.slice(0, 30).map((l) => `- ${l}`) : ['- None']),
    '',
    `Expiring Within ${EXPIRING_SOON_DAYS} Days (${expiringSoonList.length}):`,
    ...(expiringSoonList.length ? expiringSoonList.map((l) => `- ${l}`) : ['- None']),
    '',
    `Facilities Overdue / No Recent Report (${overdueList.length}):`,
    ...(overdueList.length ? overdueList.map((l) => `- ${l}`) : ['- None']),
    '',
    `Redistribution Recommendations (${recommendations.length}):`,
    ...(recommendations.length
      ? recommendations.slice(0, 25).map(
          (r) =>
            `- [${r.status}] ${r.priority}: ${r.recommendedQty} ${r.unit || 'units'} of ${r.medicineName} from ${r.sourceFacilityName} (${r.sourceDistrict}) -> ${r.targetFacilityName} (${r.targetDistrict}), dist=${r.distanceKm}km, donorReserve=${r.sourceReserveQty}, donorExp=${r.sourceExpiryDate}`
        )
      : ['- None']),
    '',
    `Open Alerts (${openAlerts.length}, showing up to 20):`,
    ...(openAlerts.length
      ? openAlerts.slice(0, 20).map((a) => `- [${a.severity}] ${a.title} @ ${a.facilityName} (${a.district}): ${a.message}`)
      : ['- None']),
  ];

  return {
    summaryText: lines.join('\n').slice(0, 46000),
    metrics: {
      facilities: facilities.length,
      reporting,
      criticalFacilities,
      lowFacilities,
      adequateFacilities,
      excessFacilities,
      overdueFacilities,
      criticalItems: criticalItemsList.length,
      excessItems: excessItemsList.length,
      expiredItems: expiredItemsList.length,
      expiringSoonItems: expiringSoonList.length,
      openAlerts: openAlerts.length,
      pendingRecs: pendingRecs.length,
      containsSimulated,
    },
  };
}

export async function fetchLisaStatus(): Promise<LisaStatus> {
  try {
    const res = await fetch('/api/lisa/status');
    if (!res.ok) {
      return { configured: false, model: 'gemini-helium', assistant: 'LISA' };
    }
    return (await res.json()) as LisaStatus;
  } catch {
    return { configured: false, model: 'gemini-helium', assistant: 'LISA' };
  }
}

export async function sendLisaMessage(params: {
  message: string;
  history: LisaChatTurn[];
  contextSummary: string;
  activeView?: string;
  focusEntity?: string;
  userRole?: string;
  userName?: string;
  containsSimulated?: boolean;
}): Promise<{ reply: string; model: string; timestamp: string }> {
  const res = await fetch('/api/lisa/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const data = (await res.json().catch(() => ({}))) as {
    reply?: string;
    model?: string;
    timestamp?: string;
    error?: string;
  };

  if (!res.ok || !data.reply) {
    throw new Error(data.error || `LISA request failed with status ${res.status}.`);
  }

  return {
    reply: data.reply,
    model: data.model || 'gemini-helium',
    timestamp: data.timestamp || new Date().toISOString(),
  };
}
