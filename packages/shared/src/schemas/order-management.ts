import { z } from 'zod';

export const VENDOR_ORDER_FLOW = [
  'RECEIVED',
  'PREPARING',
  'PACKING',
  'PACKED',
  'READY_FOR_PICKUP',
] as const;

export const ADMIN_MONITORING_STATUSES = [
  'RECEIVED',
  'PREPARING',
  'PACKING',
  'PACKED',
  'READY_FOR_PICKUP',
  'AGENT_ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'UNABLE_TO_SERVE',
] as const;

export const VENDOR_ALLOWED_TRANSITIONS: Record<string, string[]> = {
  RECEIVED: ['PREPARING', 'REJECTED'],
  PREPARING: ['PACKING'],
  PACKING: ['PACKED'],
  PACKED: ['READY_FOR_PICKUP'],
};

const STATUS_RANK: Record<string, number> = {
  AWAITING_PAYMENT: 0,
  RECEIVED: 1,
  PREPARING: 2,
  PACKING: 3,
  PACKED: 4,
  READY_FOR_PICKUP: 5,
  AGENT_ASSIGNED: 6,
  PICKED_UP: 7,
  OUT_FOR_DELIVERY: 8,
  DELIVERED: 9,
  UNABLE_TO_SERVE: 10,
  CANCELLED: 11,
  REJECTED: 12,
};

export function isValidVendorOrderTransition(fromStatus: string, toStatus: string): boolean {
  const allowed = VENDOR_ALLOWED_TRANSITIONS[fromStatus] ?? [];
  return allowed.includes(toStatus);
}

export function isOrderStatusReversal(fromStatus: string, toStatus: string): boolean {
  const fromRank = STATUS_RANK[fromStatus] ?? 0;
  const toRank = STATUS_RANK[toStatus] ?? 0;
  return toRank < fromRank;
}

export const vendorOrderStatusUpdateSchema = z
  .object({
    toStatus: z.enum(['PREPARING', 'PACKING', 'PACKED', 'READY_FOR_PICKUP', 'REJECTED']),
    reason: z.string().trim().max(400).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.toStatus === 'REJECTED' && !val.reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'A reason is required when rejecting an order',
      });
    }
  });

export const adminOrderStatusUpdateSchema = z.object({
  toStatus: z.enum(ADMIN_MONITORING_STATUSES),
  reason: z.string().trim().max(400).optional(),
});

export type VendorOrderStatusUpdateInput = z.infer<typeof vendorOrderStatusUpdateSchema>;
export type AdminOrderStatusUpdateInput = z.infer<typeof adminOrderStatusUpdateSchema>;
