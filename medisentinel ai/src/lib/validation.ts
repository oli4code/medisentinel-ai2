import { z } from 'zod';
import { BLUEPRINT_LIMITS, FacilityCategory, FacilityStatus } from '../types/medisentinel';

export const facilitySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(BLUEPRINT_LIMITS.CODE_MIN, 'Facility code must be at least 2 characters')
    .max(BLUEPRINT_LIMITS.CODE_MAX, 'Facility code is too long')
    .regex(BLUEPRINT_LIMITS.CODE_PATTERN, 'Use uppercase letters, numbers, hyphens, or underscores only'),
  name: z
    .string()
    .trim()
    .min(BLUEPRINT_LIMITS.NAME_MIN, 'Facility name is required')
    .max(BLUEPRINT_LIMITS.NAME_MAX),
  category: z.nativeEnum(FacilityCategory),
  province: z.string().trim().min(2).max(BLUEPRINT_LIMITS.PROVINCE_MAX),
  district: z.string().trim().min(2).max(BLUEPRINT_LIMITS.DISTRICT_MAX),
  sector: z.string().trim().min(1, 'Sector is required').max(BLUEPRINT_LIMITS.SECTOR_MAX),
  address: z.string().trim().max(BLUEPRINT_LIMITS.ADDRESS_MAX).optional().or(z.literal('')),
  latitude: z.coerce.number().min(-3.5, 'Latitude must be near Rwanda (-3.5 to -0.5)').max(-0.5, 'Latitude must be near Rwanda (-3.5 to -0.5)'),
  longitude: z.coerce.number().min(28.0, 'Longitude must be near Rwanda (28.0 to 31.5)').max(31.5, 'Longitude must be near Rwanda (28.0 to 31.5)'),
  phone: z.string().trim().max(BLUEPRINT_LIMITS.PHONE_MAX).optional().or(z.literal('')),
  email: z.string().trim().email('Enter a valid email address').max(BLUEPRINT_LIMITS.EMAIL_MAX).optional().or(z.literal('')),
  contactName: z.string().trim().max(BLUEPRINT_LIMITS.CONTACT_MAX).optional().or(z.literal('')),
  status: z.nativeEnum(FacilityStatus),
});

export const medicineSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(BLUEPRINT_LIMITS.CODE_MIN)
      .max(BLUEPRINT_LIMITS.CODE_MAX)
      .regex(BLUEPRINT_LIMITS.CODE_PATTERN, 'Use uppercase letters, numbers, hyphens, or underscores'),
    name: z.string().trim().min(2, 'Medicine name is required').max(BLUEPRINT_LIMITS.NAME_MAX),
    genericName: z.string().trim().max(BLUEPRINT_LIMITS.NAME_MAX).optional().or(z.literal('')),
    category: z.string().trim().min(2).max(80),
    unit: z.string().trim().min(1, 'Unit is required').max(40),
    defaultCriticalThreshold: z.coerce.number().min(0),
    defaultMinThreshold: z.coerce.number().min(0),
    defaultMaxThreshold: z.coerce.number().min(1),
    isEssential: z.boolean().default(true),
  })
  .refine((d) => d.defaultMinThreshold >= d.defaultCriticalThreshold, {
    message: 'Minimum threshold must be greater than or equal to critical threshold',
    path: ['defaultMinThreshold'],
  })
  .refine((d) => d.defaultMaxThreshold >= d.defaultMinThreshold, {
    message: 'Maximum threshold must be greater than or equal to minimum threshold',
    path: ['defaultMaxThreshold'],
  });

export const inventoryCreateSchema = z
  .object({
    facilityId: z.string().trim().min(1, 'Select a facility').max(BLUEPRINT_LIMITS.ID_MAX),
    medicineId: z.string().trim().min(1, 'Select a medicine').max(BLUEPRINT_LIMITS.ID_MAX),
    quantity: z.coerce.number().min(0, 'Quantity cannot be negative'),
    criticalThreshold: z.coerce.number().min(0),
    minThreshold: z.coerce.number().min(0),
    maxThreshold: z.coerce.number().min(1),
    expiryDate: z.string().trim().min(8, 'Expiry date is required').max(32),
    batchNumber: z.string().trim().max(64).optional().or(z.literal('')),
  })
  .refine((d) => d.minThreshold >= d.criticalThreshold, {
    message: 'Minimum threshold must be >= critical threshold',
    path: ['minThreshold'],
  })
  .refine((d) => d.maxThreshold >= d.minThreshold, {
    message: 'Maximum threshold must be >= minimum threshold',
    path: ['maxThreshold'],
  });

export const stockMovementSchema = z.object({
  mode: z.enum(['INCOMING', 'OUTGOING', 'ADJUSTMENT']),
  amount: z.coerce.number().min(0, 'Amount must be 0 or greater'),
  reason: z.string().trim().min(3, 'Provide a reason for the audit log').max(BLUEPRINT_LIMITS.REASON_MAX),
  referenceCode: z.string().trim().max(80).optional().or(z.literal('')),
  expiryDate: z.string().trim().max(32).optional(),
  batchNumber: z.string().trim().max(64).optional(),
});
