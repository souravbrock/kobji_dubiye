import { z } from 'zod';

export const TICKET_STATUSES = [
  'YET_TO_RESOLVE',
  'IN_PROGRESS',
  'LOOKING_FOR_RESOURCES',
  'RESOLVED',
] as const;

export const TICKET_CATEGORIES = [
  'ORDER_ISSUE',
  'PAYMENT',
  'DELIVERY',
  'VENDOR_QUALITY',
  'NEW_DISH_REQUEST',
  'OTHER',
] as const;

export const createTicketSchema = z.object({
  subject: z.string().trim().min(3, 'Subject is required').max(150),
  category: z.enum(TICKET_CATEGORIES).default('OTHER'),
  message: z.string().trim().min(3, 'Description is required').max(2000),
  orderId: z.string().uuid().optional(),
  attachmentUrl: z.string().trim().optional(),
});

export const replyTicketSchema = z.object({
  message: z.string().trim().min(1, 'Reply cannot be empty').max(2000),
  attachmentUrl: z.string().trim().optional(),
  isInternalNote: z.boolean().default(false),
});

export const adminTicketStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES),
  note: z.string().trim().max(1000).optional(),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type ReplyTicketInput = z.infer<typeof replyTicketSchema>;
export type AdminTicketStatusInput = z.infer<typeof adminTicketStatusSchema>;
