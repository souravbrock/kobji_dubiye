import { z } from 'zod';
import { indianPhoneSchema, signupAddressSchema } from './auth';

export const VENDOR_APPROVAL_FILTERS = [
  'ALL',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'PAUSED',
] as const;

export const operatingHoursSchema = z.object({
  breakfast: z.string().trim().optional(),
  lunch: z.string().trim().optional(),
  dinner: z.string().trim().optional(),
});

export const vendorOnboardingSchema = z
  .object({
    businessName: z.string().trim().min(2, 'Business or kitchen name is required').max(120),
    isBusiness: z.boolean().default(false),
    govtIdName: z.string().trim().min(2, 'Name as per government ID is required').max(120),
    contactPhone: indianPhoneSchema,
    contactEmail: z.string().trim().email('Valid contact email is required').toLowerCase(),
    pickupAddress: signupAddressSchema,
    fssaiNumber: z
      .string()
      .trim()
      .regex(/^\d{14}$/, 'FSSAI licence number must be 14 digits'),
    fssaiCertificateUrl: z.string().trim().min(1, 'FSSAI certificate upload is required'),
    authorizedPersonName: z.string().trim().max(120).optional(),
    authorizedPersonPhone: z.string().trim().optional(),
    authorizedPersonEmail: z.string().trim().email().toLowerCase().optional().or(z.literal('')),
    bankAccountNumber: z.string().trim().min(8, 'Valid bank account number is required').max(24),
    bankIfsc: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid 11-character IFSC code'),
    bankAccountName: z.string().trim().min(2, 'Bank account holder name is required').max(120),
    operatingHours: operatingHoursSchema,
    serviceRadiusMeters: z.coerce.number().int().min(500).max(25000).default(3000),
  })
  .superRefine((val, ctx) => {
    if (val.isBusiness) {
      if (!val.authorizedPersonName?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['authorizedPersonName'],
          message: 'Authorised person name is required for a business',
        });
      }
      if (!val.authorizedPersonPhone?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['authorizedPersonPhone'],
          message: 'Authorised person phone is required for a business',
        });
      }
      if (!val.authorizedPersonEmail?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['authorizedPersonEmail'],
          message: 'Authorised person email is required for a business',
        });
      }
    }
  });

export const vendorChangeRequestSchema = z.object({
  requestedChanges: z
    .record(z.unknown())
    .refine((obj) => Object.keys(obj).length > 0, 'At least one changed field is required'),
});

export const vendorDecisionSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT', 'PAUSE', 'RESUME']),
    reason: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.decision === 'REJECT' && !val.reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'A rejection reason is required',
      });
    }
  });

export const changeRequestDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reviewNote: z.string().trim().max(500).optional(),
});

export const updateSystemConfigSchema = z.object({
  businessUpiId: z.string().trim().min(3).max(100).optional(),
  platformMarginPercent: z.coerce.number().min(0).max(50).optional(),
  dailyDeliveryFeePaise: z.coerce.number().int().min(0).max(100000).optional(),
  adhocDeliveryFeePaise: z.coerce.number().int().min(0).max(100000).optional(),
  dailyCutoffHours: z.coerce.number().int().min(1).max(72).optional(),
  partyLockDays: z.coerce.number().int().min(1).max(30).optional(),
  partyBiddingWindowHours: z.coerce.number().int().min(1).max(168).optional(),
  partyShortBiddingHours: z.coerce.number().int().min(1).max(72).optional(),
  partyPaymentWindowHours: z.coerce.number().int().min(1).max(72).optional(),
  autoDispatchEnabled: z.boolean().optional(),
});

export type VendorOnboardingInput = z.infer<typeof vendorOnboardingSchema>;
export type VendorChangeRequestInput = z.infer<typeof vendorChangeRequestSchema>;
export type VendorDecisionInput = z.infer<typeof vendorDecisionSchema>;
export type ChangeRequestDecisionInput = z.infer<typeof changeRequestDecisionSchema>;
export type UpdateSystemConfigInput = z.infer<typeof updateSystemConfigSchema>;
