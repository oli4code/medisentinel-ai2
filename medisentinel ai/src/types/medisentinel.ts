export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  CODE_MIN: 2,
  CODE_MAX: 40,
  NAME_MIN: 2,
  NAME_MAX: 160,
  PROVINCE_MAX: 80,
  DISTRICT_MAX: 80,
  SECTOR_MAX: 80,
  ADDRESS_MAX: 240,
  PHONE_MAX: 40,
  EMAIL_MAX: 180,
  CONTACT_MAX: 120,
  REASON_MAX: 300,
  NOTE_MAX: 400,
  DETAILS_MAX: 600,
  CODE_PATTERN: /^[A-Z0-9_-]+$/,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
} as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'ol1vierunitrix@gmail.com';

export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  NATIONAL_ADMIN = 'NATIONAL_ADMIN',
  DISTRICT_ADMIN = 'DISTRICT_ADMIN',
  FACILITY_MANAGER = 'FACILITY_MANAGER',
  VIEWER = 'VIEWER',
}

export enum FacilityCategory {
  HOSPITAL = 'Hospital',
  HEALTH_CENTRE = 'Health Centre',
  CLINIC = 'Clinic',
  PHARMACY = 'Pharmacy',
}

export enum FacilityStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export enum StockStatus {
  CRITICAL_SHORTAGE = 'CRITICAL_SHORTAGE',
  LOW_STOCK = 'LOW_STOCK',
  ADEQUATE = 'ADEQUATE',
  EXCESS = 'EXCESS',
  EXPIRED = 'EXPIRED',
}

export enum FacilityMapStatus {
  CRITICAL = 'CRITICAL',
  LOW = 'LOW',
  ADEQUATE = 'ADEQUATE',
  EXCESS = 'EXCESS',
  NO_REPORT = 'NO_REPORT',
}

export enum TransactionType {
  INITIAL = 'INITIAL',
  INCOMING = 'INCOMING',
  OUTGOING = 'OUTGOING',
  ADJUSTMENT = 'ADJUSTMENT',
  REDISTRIBUTION_IN = 'REDISTRIBUTION_IN',
  REDISTRIBUTION_OUT = 'REDISTRIBUTION_OUT',
}

export enum AlertType {
  CRITICAL_SHORTAGE = 'CRITICAL_SHORTAGE',
  STOCK_OUT = 'STOCK_OUT',
  EXCESS_STOCK = 'EXCESS_STOCK',
  EXPIRING_SOON = 'EXPIRING_SOON',
  EXPIRED = 'EXPIRED',
  OVERDUE_REPORT = 'OVERDUE_REPORT',
  REDISTRIBUTION_PENDING = 'REDISTRIBUTION_PENDING',
}

export enum AlertSeverity {
  CRITICAL = 'CRITICAL',
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export enum AlertStatus {
  OPEN = 'OPEN',
  RESOLVED = 'RESOLVED',
}

export enum RecommendationStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  COMPLETED = 'COMPLETED',
}

export enum RecommendationPriority {
  CRITICAL = 'CRITICAL',
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  assignedProvince?: string;
  assignedDistrict?: string;
  assignedFacilityId?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Facility {
  id: string;
  code: string;
  name: string;
  category: FacilityCategory;
  province: string;
  district: string;
  sector: string;
  address?: string;
  latitude: number;
  longitude: number;
  phone?: string;
  email?: string;
  contactName?: string;
  status: FacilityStatus;
  lastReportAt?: string;
  isSimulated: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface Medicine {
  id: string;
  code: string;
  name: string;
  genericName?: string;
  category: string;
  unit: string;
  defaultCriticalThreshold: number;
  defaultMinThreshold: number;
  defaultMaxThreshold: number;
  isEssential: boolean;
  isSimulated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryRecord {
  id: string;
  facilityId: string;
  facilityName?: string;
  province?: string;
  district?: string;
  medicineId: string;
  medicineCode?: string;
  medicineName?: string;
  category?: string;
  unit?: string;
  quantity: number;
  criticalThreshold: number;
  minThreshold: number;
  maxThreshold: number;
  expiryDate: string;
  batchNumber?: string;
  stockStatus: StockStatus;
  lastUpdatedAt: string;
  updatedBy: string;
  updatedByName?: string;
  isSimulated: boolean;
}

export interface InventoryTransaction {
  id: string;
  inventoryId: string;
  facilityId: string;
  facilityName?: string;
  medicineId: string;
  medicineCode?: string;
  medicineName?: string;
  type: TransactionType;
  previousQuantity: number;
  delta: number;
  newQuantity: number;
  reason: string;
  referenceCode?: string;
  performedBy: string;
  performedByName?: string;
  timestamp: string;
  isSimulated: boolean;
}

export interface AlertRecord {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  facilityId: string;
  facilityName?: string;
  province?: string;
  district?: string;
  medicineId?: string;
  medicineName?: string;
  inventoryId?: string;
  recommendationId?: string;
  status: AlertStatus;
  resolvedBy?: string;
  resolvedByName?: string;
  resolvedAt?: string;
  createdAt: string;
  isSimulated: boolean;
}

export interface RedistributionRecommendation {
  id: string;
  medicineId: string;
  medicineCode?: string;
  medicineName?: string;
  unit?: string;
  sourceFacilityId: string;
  sourceFacilityName?: string;
  sourceDistrict?: string;
  sourceProvince?: string;
  sourceAvailableQty?: number;
  sourceMaxThreshold?: number;
  sourceReserveQty?: number;
  sourceExpiryDate?: string;
  targetFacilityId: string;
  targetFacilityName?: string;
  targetDistrict?: string;
  targetProvince?: string;
  targetAvailableQty?: number;
  targetMinThreshold?: number;
  targetCriticalThreshold?: number;
  recommendedQty: number;
  distanceKm: number;
  priority: RecommendationPriority;
  rationale: string;
  status: RecommendationStatus;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
  isSimulated: boolean;
}

export interface RecommendationApproval {
  id: string;
  recommendationId: string;
  action: 'APPROVED' | 'REJECTED' | 'COMPLETED';
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  note?: string;
  approvedQty?: number;
  timestamp: string;
  isSimulated: boolean;
}

export interface ReportRecord {
  id: string;
  title: string;
  reportType: string;
  dateRangeStart?: string;
  dateRangeEnd?: string;
  provinceFilter?: string;
  districtFilter?: string;
  format: 'PDF' | 'CSV';
  generatedBy: string;
  generatedByName?: string;
  recordCount: number;
  summaryText?: string;
  createdAt: string;
  isSimulated: boolean;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  entityName?: string;
  details: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
  isSimulated: boolean;
}

export type AppRoute =
  | 'home'
  | 'dashboard'
  | 'map'
  | 'facilities'
  | 'inventory'
  | 'intelligence'
  | 'lisa'
  | 'alerts'
  | 'reports'
  | 'admin'
  | 'settings';
