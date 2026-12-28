import {
  AlertRecord,
  AlertSeverity,
  AlertStatus,
  AlertType,
  Facility,
  FacilityMapStatus,
  InventoryRecord,
  RecommendationPriority,
  RecommendationStatus,
  RedistributionRecommendation,
  StockStatus,
} from '../types/medisentinel';

export const REPORT_OVERDUE_DAYS = 14;
export const EXPIRING_SOON_DAYS = 60;
export const MIN_TRANSFER_SHELF_LIFE_DAYS = 30;

export function daysUntilDate(isoOrDate: string): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(isoOrDate);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export function daysSinceDate(iso?: string): number {
  if (!iso) return 9999;
  const now = Date.now();
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 9999;
  return Math.floor((now - then) / (1000 * 60 * 60 * 24));
}

/**
 * Automatically classifies medicine inventory status using configurable thresholds and expiry.
 */
export function classifyStockStatus(
  quantity: number,
  criticalThreshold: number,
  minThreshold: number,
  maxThreshold: number,
  expiryDate: string
): StockStatus {
  if (expiryDate && daysUntilDate(expiryDate) < 0) {
    return StockStatus.EXPIRED;
  }
  if (quantity <= criticalThreshold) {
    return StockStatus.CRITICAL_SHORTAGE;
  }
  if (quantity < minThreshold) {
    return StockStatus.LOW_STOCK;
  }
  if (quantity > maxThreshold) {
    return StockStatus.EXCESS;
  }
  return StockStatus.ADEQUATE;
}

export const STOCK_STATUS_META: Record<
  StockStatus,
  { label: string; color: string; bg: string; border: string }
> = {
  [StockStatus.CRITICAL_SHORTAGE]: {
    label: 'Critical Shortage',
    color: '#B91C1C',
    bg: '#FEF2F2',
    border: '#FECACA',
  },
  [StockStatus.LOW_STOCK]: {
    label: 'Low Stock',
    color: '#B45309',
    bg: '#FFFBEB',
    border: '#FDE68A',
  },
  [StockStatus.ADEQUATE]: {
    label: 'Adequate',
    color: '#15803D',
    bg: '#F0FDF4',
    border: '#BBF7D0',
  },
  [StockStatus.EXCESS]: {
    label: 'Excess Stock',
    color: '#0369A1',
    bg: '#F0F9FF',
    border: '#BAE6FD',
  },
  [StockStatus.EXPIRED]: {
    label: 'Expired',
    color: '#7F1D1D',
    bg: '#FEE2E2',
    border: '#FCA5A5',
  },
};

export const FACILITY_MAP_META: Record<
  FacilityMapStatus,
  { label: string; hex: string; desc: string }
> = {
  [FacilityMapStatus.CRITICAL]: {
    label: 'Critical Shortage',
    hex: '#DC2626',
    desc: 'Critical medicine shortage or stock-out',
  },
  [FacilityMapStatus.LOW]: {
    label: 'Low Stock',
    hex: '#EA580C',
    desc: 'One or more medicines below minimum threshold',
  },
  [FacilityMapStatus.ADEQUATE]: {
    label: 'Adequate Stock',
    hex: '#16A34A',
    desc: 'All monitored medicines within target range',
  },
  [FacilityMapStatus.EXCESS]: {
    label: 'Excess Inventory',
    hex: '#0284C7',
    desc: 'Surplus stock available for potential redistribution',
  },
  [FacilityMapStatus.NO_REPORT]: {
    label: 'No Recent Report',
    hex: '#64748B',
    desc: `No inventory report in the past ${REPORT_OVERDUE_DAYS} days`,
  },
};

/**
 * Determines the primary marker color/status of a facility on the Rwanda map.
 */
export function deriveFacilityMapStatus(
  facility: Facility,
  facilityInventory: InventoryRecord[]
): FacilityMapStatus {
  if (!facility.lastReportAt || daysSinceDate(facility.lastReportAt) > REPORT_OVERDUE_DAYS || facilityInventory.length === 0) {
    return FacilityMapStatus.NO_REPORT;
  }

  const statuses = facilityInventory.map((r) =>
    classifyStockStatus(r.quantity, r.criticalThreshold, r.minThreshold, r.maxThreshold, r.expiryDate)
  );

  if (statuses.includes(StockStatus.CRITICAL_SHORTAGE) || statuses.includes(StockStatus.EXPIRED)) {
    return FacilityMapStatus.CRITICAL;
  }
  if (statuses.includes(StockStatus.LOW_STOCK)) {
    return FacilityMapStatus.LOW;
  }
  if (statuses.includes(StockStatus.EXCESS)) {
    return FacilityMapStatus.EXCESS;
  }
  return FacilityMapStatus.ADEQUATE;
}

/**
 * Computes great-circle distance in kilometers between two GPS points.
 */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

/**
 * MediSentinel Intelligence Engine:
 * Analyzes non-expired excess stock and pairs it with critical/low-stock facilities
 * for the same medicine, strictly preserving donor operational reserve and shortest distance.
 * NEVER auto-transfers stock; always outputs PENDING proposals for human approval.
 */
export function generateRedistributionRecommendations(
  facilities: Facility[],
  inventory: InventoryRecord[],
  existingRecommendations: RedistributionRecommendation[],
  isSimulatedContext: boolean
): RedistributionRecommendation[] {
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const activeExistingKeys = new Set(
    existingRecommendations
      .filter((r) => r.status === RecommendationStatus.PENDING || r.status === RecommendationStatus.APPROVED)
      .map((r) => `${r.medicineId}::${r.sourceFacilityId}::${r.targetFacilityId}`)
  );

  // Group inventory by medicineId
  const byMedicine = new Map<string, InventoryRecord[]>();
  for (const rec of inventory) {
    const fac = facilityMap.get(rec.facilityId);
    if (!fac || fac.status !== 'ACTIVE') continue;
    const list = byMedicine.get(rec.medicineId) || [];
    list.push(rec);
    byMedicine.set(rec.medicineId, list);
  }

  const proposals: RedistributionRecommendation[] = [];
  const nowIso = new Date().toISOString();

  for (const [medicineId, records] of byMedicine.entries()) {
    // Eligible donors: EXCESS stock, NOT expired, at least MIN_TRANSFER_SHELF_LIFE_DAYS shelf life remaining
    const donors = records
      .map((rec) => {
        const status = classifyStockStatus(
          rec.quantity,
          rec.criticalThreshold,
          rec.minThreshold,
          rec.maxThreshold,
          rec.expiryDate
        );
        const daysLeft = daysUntilDate(rec.expiryDate);
        // Operational reserve: preserve at least maxThreshold (or at least 80% of max, never below minThreshold)
        const operationalReserve = Math.max(rec.minThreshold, Math.min(rec.maxThreshold, rec.maxThreshold));
        const surplus = Math.max(0, rec.quantity - operationalReserve);
        return { rec, status, daysLeft, operationalReserve, surplus };
      })
      .filter((d) => d.status === StockStatus.EXCESS && d.daysLeft >= MIN_TRANSFER_SHELF_LIFE_DAYS && d.surplus > 0)
      .sort((a, b) => b.surplus - a.surplus);

    // Eligible recipients: CRITICAL_SHORTAGE or LOW_STOCK
    const recipients = records
      .map((rec) => {
        const status = classifyStockStatus(
          rec.quantity,
          rec.criticalThreshold,
          rec.minThreshold,
          rec.maxThreshold,
          rec.expiryDate
        );
        const deficitToMin = Math.max(0, rec.minThreshold - rec.quantity);
        const targetComfortable = Math.min(rec.maxThreshold, Math.ceil(rec.minThreshold * 1.35));
        const deficitToComfort = Math.max(deficitToMin, targetComfortable - rec.quantity);
        return { rec, status, deficitToMin, deficitToComfort };
      })
      .filter((t) => t.status === StockStatus.CRITICAL_SHORTAGE || t.status === StockStatus.LOW_STOCK)
      .sort((a, b) => {
        if (a.status === StockStatus.CRITICAL_SHORTAGE && b.status !== StockStatus.CRITICAL_SHORTAGE) return -1;
        if (b.status === StockStatus.CRITICAL_SHORTAGE && a.status !== StockStatus.CRITICAL_SHORTAGE) return 1;
        return b.deficitToMin - a.deficitToMin;
      });

    for (const target of recipients) {
      const targetFac = facilityMap.get(target.rec.facilityId);
      if (!targetFac) continue;

      let remainingNeed = target.deficitToComfort;
      if (remainingNeed <= 0) continue;

      // Sort donors by proximity to this target facility (feasibility)
      const rankedDonors = [...donors]
        .filter((d) => d.rec.facilityId !== target.rec.facilityId && d.surplus > 0)
        .map((d) => {
          const sourceFac = facilityMap.get(d.rec.facilityId);
          const dist = sourceFac
            ? haversineKm(sourceFac.latitude, sourceFac.longitude, targetFac.latitude, targetFac.longitude)
            : 999;
          return { donor: d, sourceFac, dist };
        })
        .sort((a, b) => a.dist - b.dist);

      for (const candidate of rankedDonors) {
        if (remainingNeed <= 0) break;
        const { donor, sourceFac, dist } = candidate;
        if (!sourceFac || donor.surplus <= 0) continue;

        const key = `${medicineId}::${donor.rec.facilityId}::${target.rec.facilityId}`;
        if (activeExistingKeys.has(key)) continue;

        const transferQty = Math.min(donor.surplus, remainingNeed);
        if (transferQty <= 0) continue;

        donor.surplus -= transferQty;
        remainingNeed -= transferQty;

        const priority =
          target.rec.quantity === 0 || target.status === StockStatus.CRITICAL_SHORTAGE
            ? RecommendationPriority.CRITICAL
            : dist <= 45
            ? RecommendationPriority.HIGH
            : RecommendationPriority.MEDIUM;

        const medName = target.rec.medicineName || donor.rec.medicineName || 'Medicine';
        const unit = target.rec.unit || donor.rec.unit || 'units';

        const rationale = `${sourceFac.name} may redistribute up to ${transferQty} ${unit} of ${medName} to ${targetFac.name} (${dist} km), keeping its ${donor.operationalReserve} ${unit} operational reserve intact. Batch expires ${donor.rec.expiryDate}. Subject to authorization and transport feasibility checks.`;

        proposals.push({
          id: makeSafeId('rec'),
          medicineId,
          medicineCode: target.rec.medicineCode || donor.rec.medicineCode,
          medicineName: medName,
          unit,
          sourceFacilityId: sourceFac.id,
          sourceFacilityName: sourceFac.name,
          sourceDistrict: sourceFac.district,
          sourceProvince: sourceFac.province,
          sourceAvailableQty: donor.rec.quantity,
          sourceMaxThreshold: donor.rec.maxThreshold,
          sourceReserveQty: donor.operationalReserve,
          sourceExpiryDate: donor.rec.expiryDate,
          targetFacilityId: targetFac.id,
          targetFacilityName: targetFac.name,
          targetDistrict: targetFac.district,
          targetProvince: targetFac.province,
          targetAvailableQty: target.rec.quantity,
          targetMinThreshold: target.rec.minThreshold,
          targetCriticalThreshold: target.rec.criticalThreshold,
          recommendedQty: transferQty,
          distanceKm: dist,
          priority,
          rationale,
          status: RecommendationStatus.PENDING,
          createdAt: nowIso,
          updatedAt: nowIso,
          isSimulated: isSimulatedContext || sourceFac.isSimulated || targetFac.isSimulated,
        });

        activeExistingKeys.add(key);
        break;
      }
    }
  }

  return proposals;
}

/**
 * Generates automated alerts from current facilities, inventory, and pending recommendations.
 * Deduplicates against existing OPEN alerts so rerunning sync stays clean.
 */
export function scanForNewAlerts(
  facilities: Facility[],
  inventory: InventoryRecord[],
  recommendations: RedistributionRecommendation[],
  existingAlerts: AlertRecord[]
): AlertRecord[] {
  const facilityMap = new Map(facilities.map((f) => [f.id, f]));
  const openKeys = new Set(
    existingAlerts
      .filter((a) => a.status === AlertStatus.OPEN)
      .map((a) => `${a.type}::${a.facilityId}::${a.medicineId || ''}::${a.recommendationId || ''}`)
  );

  const created: AlertRecord[] = [];
  const nowIso = new Date().toISOString();

  for (const rec of inventory) {
    const fac = facilityMap.get(rec.facilityId);
    if (!fac) continue;
    const status = classifyStockStatus(rec.quantity, rec.criticalThreshold, rec.minThreshold, rec.maxThreshold, rec.expiryDate);
    const daysLeft = daysUntilDate(rec.expiryDate);
    const medName = rec.medicineName || 'Unknown Medicine';

    if (status === StockStatus.EXPIRED) {
      const k = `${AlertType.EXPIRED}::${fac.id}::${rec.medicineId}::`;
      if (!openKeys.has(k)) {
        created.push({
          id: makeSafeId('alt'),
          type: AlertType.EXPIRED,
          severity: AlertSeverity.CRITICAL,
          title: `Expired batch: ${medName}`,
          message: `${rec.quantity} ${rec.unit || 'units'} of ${medName} (Batch ${rec.batchNumber || 'N/A'}) at ${fac.name} expired on ${rec.expiryDate}. Quarantine immediately and exclude from redistribution.`,
          facilityId: fac.id,
          facilityName: fac.name,
          province: fac.province,
          district: fac.district,
          medicineId: rec.medicineId,
          medicineName: medName,
          inventoryId: rec.id,
          status: AlertStatus.OPEN,
          createdAt: nowIso,
          isSimulated: rec.isSimulated,
        });
        openKeys.add(k);
      }
    } else if (rec.quantity === 0) {
      const k = `${AlertType.STOCK_OUT}::${fac.id}::${rec.medicineId}::`;
      if (!openKeys.has(k)) {
        created.push({
          id: makeSafeId('alt'),
          type: AlertType.STOCK_OUT,
          severity: AlertSeverity.CRITICAL,
          title: `Stock-out: ${medName}`,
          message: `${fac.name} (${fac.district}) reports 0 ${rec.unit || 'units'} of ${medName} available. Minimum required level is ${rec.minThreshold}.`,
          facilityId: fac.id,
          facilityName: fac.name,
          province: fac.province,
          district: fac.district,
          medicineId: rec.medicineId,
          medicineName: medName,
          inventoryId: rec.id,
          status: AlertStatus.OPEN,
          createdAt: nowIso,
          isSimulated: rec.isSimulated,
        });
        openKeys.add(k);
      }
    } else if (status === StockStatus.CRITICAL_SHORTAGE) {
      const k = `${AlertType.CRITICAL_SHORTAGE}::${fac.id}::${rec.medicineId}::`;
      if (!openKeys.has(k)) {
        created.push({
          id: makeSafeId('alt'),
          type: AlertType.CRITICAL_SHORTAGE,
          severity: AlertSeverity.CRITICAL,
          title: `Critical shortage: ${medName}`,
          message: `${fac.name} has ${rec.quantity} ${rec.unit || 'units'} of ${medName}, below the critical threshold of ${rec.criticalThreshold}.`,
          facilityId: fac.id,
          facilityName: fac.name,
          province: fac.province,
          district: fac.district,
          medicineId: rec.medicineId,
          medicineName: medName,
          inventoryId: rec.id,
          status: AlertStatus.OPEN,
          createdAt: nowIso,
          isSimulated: rec.isSimulated,
        });
        openKeys.add(k);
      }
    } else if (status === StockStatus.EXCESS) {
      const k = `${AlertType.EXCESS_STOCK}::${fac.id}::${rec.medicineId}::`;
      if (!openKeys.has(k)) {
        created.push({
          id: makeSafeId('alt'),
          type: AlertType.EXCESS_STOCK,
          severity: AlertSeverity.MEDIUM,
          title: `Excess stock: ${medName}`,
          message: `${fac.name} holds ${rec.quantity} ${rec.unit || 'units'} of ${medName}, exceeding max threshold of ${rec.maxThreshold}. Review for redistribution.`,
          facilityId: fac.id,
          facilityName: fac.name,
          province: fac.province,
          district: fac.district,
          medicineId: rec.medicineId,
          medicineName: medName,
          inventoryId: rec.id,
          status: AlertStatus.OPEN,
          createdAt: nowIso,
          isSimulated: rec.isSimulated,
        });
        openKeys.add(k);
      }
    }

    if (daysLeft >= 0 && daysLeft <= EXPIRING_SOON_DAYS) {
      const k = `${AlertType.EXPIRING_SOON}::${fac.id}::${rec.medicineId}::`;
      if (!openKeys.has(k)) {
        created.push({
          id: makeSafeId('alt'),
          type: AlertType.EXPIRING_SOON,
          severity: daysLeft <= 30 ? AlertSeverity.HIGH : AlertSeverity.MEDIUM,
          title: `Expiring in ${daysLeft} days: ${medName}`,
          message: `${rec.quantity} ${rec.unit || 'units'} of ${medName} (Batch ${rec.batchNumber || 'N/A'}) at ${fac.name} expires on ${rec.expiryDate}.`,
          facilityId: fac.id,
          facilityName: fac.name,
          province: fac.province,
          district: fac.district,
          medicineId: rec.medicineId,
          medicineName: medName,
          inventoryId: rec.id,
          status: AlertStatus.OPEN,
          createdAt: nowIso,
          isSimulated: rec.isSimulated,
        });
        openKeys.add(k);
      }
    }
  }

  for (const fac of facilities) {
    if (fac.status !== 'ACTIVE') continue;
    const overdue = daysSinceDate(fac.lastReportAt);
    if (overdue > REPORT_OVERDUE_DAYS) {
      const k = `${AlertType.OVERDUE_REPORT}::${fac.id}::::`;
      if (!openKeys.has(k)) {
        created.push({
          id: makeSafeId('alt'),
          type: AlertType.OVERDUE_REPORT,
          severity: AlertSeverity.LOW,
          title: `Overdue inventory report`,
          message: `${fac.name} (${fac.district}) has not submitted an inventory report for ${overdue > 365 ? 'over a year' : `${overdue} days`}.`,
          facilityId: fac.id,
          facilityName: fac.name,
          province: fac.province,
          district: fac.district,
          status: AlertStatus.OPEN,
          createdAt: nowIso,
          isSimulated: fac.isSimulated,
        });
        openKeys.add(k);
      }
    }
  }

  for (const r of recommendations) {
    if (r.status !== RecommendationStatus.PENDING) continue;
    const k = `${AlertType.REDISTRIBUTION_PENDING}::${r.targetFacilityId}::${r.medicineId}::${r.id}`;
    if (!openKeys.has(k)) {
      created.push({
        id: makeSafeId('alt'),
        type: AlertType.REDISTRIBUTION_PENDING,
        severity: r.priority === RecommendationPriority.CRITICAL ? AlertSeverity.HIGH : AlertSeverity.MEDIUM,
        title: `Redistribution approval pending`,
        message: `Proposal to transfer ${r.recommendedQty} ${r.unit || 'units'} of ${r.medicineName} from ${r.sourceFacilityName} to ${r.targetFacilityName} awaits review.`,
        facilityId: r.targetFacilityId,
        facilityName: r.targetFacilityName,
        province: r.targetProvince,
        district: r.targetDistrict,
        medicineId: r.medicineId,
        medicineName: r.medicineName,
        recommendationId: r.id,
        status: AlertStatus.OPEN,
        createdAt: nowIso,
        isSimulated: r.isSimulated,
      });
      openKeys.add(k);
    }
  }

  return created;
}
