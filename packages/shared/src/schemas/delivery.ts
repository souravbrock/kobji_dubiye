import { z } from 'zod';

export const DELIVERY_ALLOWED_TRANSITIONS: Record<string, string[]> = {
  OFFERED: ['ACCEPTED', 'REJECTED'],
  ACCEPTED: ['REACHED_PICKUP'],
  REACHED_PICKUP: ['PICKED_UP'],
  PICKED_UP: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['REACHED_DESTINATION'],
  REACHED_DESTINATION: ['DELIVERED', 'UNABLE_TO_DELIVER'],
};

export const UNABLE_TO_DELIVER_REASONS = [
  'CUSTOMER_UNREACHABLE',
  'WRONG_ADDRESS',
  'CUSTOMER_REFUSED',
  'OTHER',
] as const;

export function isValidDeliveryTransition(fromStatus: string, toStatus: string): boolean {
  const allowed = DELIVERY_ALLOWED_TRANSITIONS[fromStatus] ?? [];
  return allowed.includes(toStatus);
}

export function maskPhoneNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `••••••${digits.slice(-4)}`;
}

export const assignAgentSchema = z.object({
  agentId: z.string().uuid(),
  distanceKm: z.coerce.number().min(0).max(200).default(2),
  allowMultiple: z.boolean().default(false),
});

export const respondAssignmentSchema = z
  .object({
    decision: z.enum(['ACCEPT', 'REJECT']),
    rejectReason: z.string().trim().max(300).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.decision === 'REJECT' && !val.rejectReason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectReason'],
        message: 'A reason is required when rejecting a delivery assignment',
      });
    }
  });

export const advanceDeliverySchema = z
  .object({
    toStatus: z.enum([
      'REACHED_PICKUP',
      'PICKED_UP',
      'OUT_FOR_DELIVERY',
      'REACHED_DESTINATION',
      'DELIVERED',
      'UNABLE_TO_DELIVER',
    ]),
    verificationCode: z.string().trim().optional(),
    packedOrderPhotoUrl: z.string().trim().optional(),
    unableReason: z.enum(UNABLE_TO_DELIVER_REASONS).optional(),
    unableNote: z.string().trim().max(400).optional(),
    unablePhotoUrl: z.string().trim().optional(),
  })
  .superRefine((val, ctx) => {
    if (
      (val.toStatus === 'PICKED_UP' || val.toStatus === 'DELIVERED') &&
      !val.verificationCode?.trim()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['verificationCode'],
        message: 'Verification code is required for this step',
      });
    }
    if (val.toStatus === 'UNABLE_TO_DELIVER' && !val.unableReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['unableReason'],
        message: 'A reason is required when unable to deliver',
      });
    }
  });

export const locationPingSchema = z.object({
  assignmentId: z.string().uuid().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().min(0).max(5000).optional(),
});

export type AssignAgentInput = z.infer<typeof assignAgentSchema>;
export type RespondAssignmentInput = z.infer<typeof respondAssignmentSchema>;
export type AdvanceDeliveryInput = z.infer<typeof advanceDeliverySchema>;
export type LocationPingInput = z.infer<typeof locationPingSchema>;
