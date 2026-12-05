import { z } from 'zod';
import { signupAddressSchema } from './auth';

export const addToCartSchema = z.object({
  thaliId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(0).max(20),
});

export const checkoutAdhocSchema = z.object({
  deliveryAddressId: z.string().uuid().optional(),
  address: signupAddressSchema.optional(),
  notes: z.string().trim().max(300).optional(),
});

export const markPaymentPaidSchema = z.object({
  upiReferenceNumber: z
    .string()
    .trim()
    .min(6, 'Enter a valid UPI reference / UTR number (at least 6 characters)')
    .max(60),
});

export const adminPaymentDecisionSchema = z
  .object({
    decision: z.enum(['VERIFY', 'REJECT', 'REFUND']),
    reason: z.string().trim().max(400).optional(),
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

export type AddToCartInput = z.infer<typeof addToCartSchema>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;
export type CheckoutAdhocInput = z.infer<typeof checkoutAdhocSchema>;
export type MarkPaymentPaidInput = z.infer<typeof markPaymentPaidSchema>;
export type AdminPaymentDecisionInput = z.infer<typeof adminPaymentDecisionSchema>;
