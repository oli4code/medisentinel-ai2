import { Facility, UserProfile, UserRole } from '../types/medisentinel';

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.SUPER_ADMIN]: 'Super Admin',
  [UserRole.NATIONAL_ADMIN]: 'National Admin',
  [UserRole.DISTRICT_ADMIN]: 'District Admin',
  [UserRole.FACILITY_MANAGER]: 'Facility Manager',
  [UserRole.VIEWER]: 'Viewer',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  [UserRole.SUPER_ADMIN]: 'Complete platform management, user roles, and production/demo controls.',
  [UserRole.NATIONAL_ADMIN]: 'National monitoring, analytics, redistribution approvals, reports, and audit logs.',
  [UserRole.DISTRICT_ADMIN]: 'Monitor and manage facilities, inventory thresholds, and alerts in assigned district.',
  [UserRole.FACILITY_MANAGER]: 'Manage stock updates and transactions for their assigned facility.',
  [UserRole.VIEWER]: 'Read-only access to dashboards, map, facilities, inventory, and reports.',
};

export function canManageUsers(user: UserProfile | null): boolean {
  return user?.role === UserRole.SUPER_ADMIN;
}

export function canViewAuditLogs(user: UserProfile | null): boolean {
  return user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.NATIONAL_ADMIN;
}

export function canManageMedicines(user: UserProfile | null): boolean {
  return user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.NATIONAL_ADMIN;
}

export function canCreateFacility(user: UserProfile | null): boolean {
  return (
    user?.role === UserRole.SUPER_ADMIN ||
    user?.role === UserRole.NATIONAL_ADMIN ||
    user?.role === UserRole.DISTRICT_ADMIN
  );
}

export function canEditFacility(user: UserProfile | null, facility: Facility): boolean {
  if (!user) return false;
  if (user.role === UserRole.SUPER_ADMIN || user.role === UserRole.NATIONAL_ADMIN) return true;
  if (user.role === UserRole.DISTRICT_ADMIN) {
    return !user.assignedDistrict || user.assignedDistrict === facility.district;
  }
  return false;
}

export function canDeleteFacility(user: UserProfile | null, facility: Facility): boolean {
  if (!user) return false;
  if (user.role === UserRole.SUPER_ADMIN) return true;
  return user.role === UserRole.NATIONAL_ADMIN && facility.isSimulated;
}

export function canManageInventory(user: UserProfile | null, facilityId?: string, district?: string): boolean {
  if (!user) return false;
  if (user.role === UserRole.SUPER_ADMIN || user.role === UserRole.NATIONAL_ADMIN) return true;
  if (user.role === UserRole.DISTRICT_ADMIN) {
    return !district || !user.assignedDistrict || user.assignedDistrict === district;
  }
  if (user.role === UserRole.FACILITY_MANAGER) {
    return !facilityId || !user.assignedFacilityId || user.assignedFacilityId === facilityId;
  }
  return false;
}

export function canEditThresholds(user: UserProfile | null, district?: string): boolean {
  if (!user) return false;
  if (user.role === UserRole.SUPER_ADMIN || user.role === UserRole.NATIONAL_ADMIN) return true;
  if (user.role === UserRole.DISTRICT_ADMIN) {
    return !district || !user.assignedDistrict || user.assignedDistrict === district;
  }
  return false;
}

export function canGenerateRecommendations(user: UserProfile | null): boolean {
  return user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.NATIONAL_ADMIN;
}

export function canApproveRecommendations(user: UserProfile | null): boolean {
  return user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.NATIONAL_ADMIN;
}

export function canResolveAlert(user: UserProfile | null, district?: string): boolean {
  if (!user) return false;
  if (user.role === UserRole.SUPER_ADMIN || user.role === UserRole.NATIONAL_ADMIN) return true;
  if (user.role === UserRole.DISTRICT_ADMIN) {
    return !district || !user.assignedDistrict || user.assignedDistrict === district;
  }
  return false;
}

export function canExportReports(user: UserProfile | null): boolean {
  return (
    user?.role === UserRole.SUPER_ADMIN ||
    user?.role === UserRole.NATIONAL_ADMIN ||
    user?.role === UserRole.DISTRICT_ADMIN
  );
}

export function canManageDemoData(user: UserProfile | null): boolean {
  return user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.NATIONAL_ADMIN;
}
