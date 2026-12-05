import { z } from 'zod';
import { indianPhoneSchema, signupAddressSchema } from './auth';

export const AGENT_APPROVAL_FILTERS = [
  'ALL',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
] as const;

export const AGENT_EMPLOYMENT_TYPES = ['STAFF', 'THIRD_PARTY'] as const;
export const VEHICLE_TYPES = ['BICYCLE', 'BIKE', 'SCOOTER', 'CAR', 'VAN'] as const;

export const agentOnboardingSchema = z
  .object({
    govtIdName: z.string().trim().min(2, 'Name as per government ID is required').max(120),
    phone: indianPhoneSchema,
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    homeAddress: signupAddressSchema,
    profilePhotoUrl: z.string().trim().min(1, 'Profile photo is required'),
    govtIdUrl: z.string().trim().min(1, 'Government ID upload is required'),
    drivingLicenceNumber: z.string().trim().min(4, 'Driving licence number is required').max(40),
    drivingLicenceUrl: z.string().trim().min(1, 'Driving licence upload is required'),
    drivingLicenceExpiresAt: z.string().optional(),
    vehicleType: z.enum(VEHICLE_TYPES),
    registrationNumber: z.string().trim().min(2, 'Vehicle registration number is required').max(30),
    rcDocumentUrl: z.string().trim().min(1, 'RC upload is required'),
    insuranceDocumentUrl: z.string().trim().min(1, 'Insurance upload is required'),
    insuranceExpiresAt: z.string().optional(),
    emergencyContactName: z.string().trim().min(2, 'Emergency contact name is required').max(120),
    emergencyContactPhone: indianPhoneSchema,
    bankAccountNumber: z.string().trim().optional(),
    bankIfsc: z.string().trim().toUpperCase().optional(),
    upiId: z.string().trim().optional(),
  })
  .superRefine((val, ctx) => {
    const hasBank = Boolean(val.bankAccountNumber?.trim() && val.bankIfsc?.trim());
    const hasUpi = Boolean(val.upiId?.trim());
    if (!hasBank && !hasUpi) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['upiId'],
        message: 'Provide either bank account + IFSC or a UPI ID for payouts',
      });
    }
  });

export const agentDecisionSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT', 'SUSPEND', 'RESUME']),
    reason: z.string().trim().max(400).optional(),
    employmentType: z.enum(AGENT_EMPLOYMENT_TYPES).optional(),
    partnerCompanyName: z.string().trim().max(120).optional(),
  })
  .superRefine((val, ctx) => {
    if ((val.decision === 'REJECT' || val.decision === 'SUSPEND') && !val.reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'A reason is required when rejecting or suspending an agent',
      });
    }
  });

export const agentChangeRequestSchema = z.object({
  requestedChanges: z
    .record(z.unknown())
    .refine((obj) => Object.keys(obj).length > 0, 'At least one changed field is required'),
});

export const agentOnlineToggleSchema = z.object({
  isOnline: z.boolean(),
});

export type AgentOnboardingInput = z.infer<typeof agentOnboardingSchema>;
export type AgentDecisionInput = z.infer<typeof agentDecisionSchema>;
export type AgentChangeRequestInput = z.infer<typeof agentChangeRequestSchema>;
export type AgentOnlineToggleInput = z.infer<typeof agentOnlineToggleSchema>;
