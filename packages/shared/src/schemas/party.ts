import { z } from 'zod';
import { signupAddressSchema } from './auth';
import { TRANSPORT_MODES } from './service-zone-extra';

export const PARTY_SECTIONS = ['STARTER', 'MAIN_COURSE', 'DESSERT'] as const;
export type PartySectionType = (typeof PARTY_SECTIONS)[number];

/**
 * Returns true when `now` is at or within `lockDays` (default 7) before `eventAt` in UTC.
 */
export function isPartyLockedAt(eventAt: Date, now: Date = new Date(), lockDays = 7): boolean {
  const lockThresholdMs = eventAt.getTime() - lockDays * 24 * 60 * 60 * 1000;
  return now.getTime() >= lockThresholdMs;
}

/**
 * Computes bidding window [opensAt, closesAt] in UTC.
 * - Default window: 48h (or 24h if event is <= 7 days away).
 * - Always closes before the 7-day event lock (or before eventAt if already <= 7 days away).
 */
export function computePartyBiddingWindow(
  eventAt: Date,
  now: Date = new Date(),
  lockDays = 7,
  defaultHours = 48,
  shortHours = 24,
): { opensAt: Date; closesAt: Date; isLockedImmediately: boolean } {
  const isLockedImmediately = isPartyLockedAt(eventAt, now, lockDays);
  const windowHours = isLockedImmediately ? shortHours : defaultHours;
  const rawCloseMs = now.getTime() + windowHours * 60 * 60 * 1000;
  const hardCapMs = isLockedImmediately
    ? eventAt.getTime()
    : eventAt.getTime() - lockDays * 24 * 60 * 60 * 1000;
  const closesAt = new Date(Math.min(rawCloseMs, hardCapMs));
  return { opensAt: now, closesAt, isLockedImmediately };
}

export function suggestPartyTransportMode(guestCount: number): 'BIKE' | 'CAR' | 'VAN' {
  if (guestCount <= 25) return 'BIKE';
  if (guestCount <= 75) return 'CAR';
  return 'VAN';
}

export const partyItemInputSchema = z.object({
  sectionType: z.enum(PARTY_SECTIONS),
  catalogDishId: z.string().uuid(),
});

export const createPartyEventSchema = z
  .object({
    eventName: z.string().trim().min(2, 'Event name is required').max(120),
    eventAt: z.string().datetime({ message: 'Valid ISO UTC event date/time is required' }),
    guestCount: z.coerce.number().int().min(5, 'Minimum 5 guests').max(2000),
    deliveryAddressId: z.string().uuid().optional(),
    address: signupAddressSchema.optional(),
    deliveryLat: z.number().min(-90).max(90),
    deliveryLng: z.number().min(-180).max(180),
    items: z.array(partyItemInputSchema).min(1, 'Add at least one dish'),
  })
  .superRefine((val, ctx) => {
    const seen = new Set<string>();
    for (const item of val.items) {
      const key = `${item.sectionType}:${item.catalogDishId}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['items'],
          message: 'Cannot add the same item twice in a section',
        });
        break;
      }
      seen.add(key);
    }
  });

export const editPartyEventSchema = createPartyEventSchema;

export const placePartyBidSchema = z.object({
  perGuestVendorPaise: z.coerce.number().int().min(100, 'Bid must be at least ₹1').max(5000000),
});

export const adminPartyBoundsSchema = z.object({
  minPerGuestPaise: z.coerce.number().int().min(100).optional(),
  maxPerGuestPaise: z.coerce.number().int().min(100).optional(),
  assignedMode: z.enum(TRANSPORT_MODES).optional(),
});

export type CreatePartyEventInput = z.infer<typeof createPartyEventSchema>;
export type EditPartyEventInput = z.infer<typeof editPartyEventSchema>;
export type PlacePartyBidInput = z.infer<typeof placePartyBidSchema>;
export type AdminPartyBoundsInput = z.infer<typeof adminPartyBoundsSchema>;
