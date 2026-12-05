import { describe, expect, it } from 'vitest';
import { computePartyBiddingWindow, isPartyLockedAt, suggestPartyTransportMode } from '../index';

describe('party 7-day lock & bidding window across time zones', () => {
  it('locks at exactly 7 days and 6 days, and stays unlocked at 8 days (UTC & Asia/Kolkata)', () => {
    const nowUtc = new Date('2026-12-05T10:00:00.000Z');
    // Same instant expressed in Asia/Kolkata (+05:30): 2026-12-12T15:30:00+05:30 == 2026-12-12T10:00:00Z
    const exactly7DaysIst = new Date('2026-12-12T15:30:00+05:30');
    const sixDaysIst = new Date('2026-12-11T15:30:00+05:30');
    const eightDaysIst = new Date('2026-12-13T15:30:00+05:30');

    expect(isPartyLockedAt(exactly7DaysIst, nowUtc, 7)).toBe(true);
    expect(isPartyLockedAt(sixDaysIst, nowUtc, 7)).toBe(true);
    expect(isPartyLockedAt(eightDaysIst, nowUtc, 7)).toBe(false);

    // Bidding window: 24h when <= 7 days, 48h capped before 7-day lock when 8 days out
    const w7 = computePartyBiddingWindow(exactly7DaysIst, nowUtc, 7, 48, 24);
    expect(w7.isLockedImmediately).toBe(true);
    expect(w7.closesAt.getTime() - nowUtc.getTime()).toBe(24 * 3600 * 1000);

    const w8 = computePartyBiddingWindow(eightDaysIst, nowUtc, 7, 48, 24);
    expect(w8.isLockedImmediately).toBe(false);
    // 8 days out -> 7-day lock is 24h from now, so 48h window is capped at 24h (before lock)
    expect(w8.closesAt.getTime()).toBe(eightDaysIst.getTime() - 7 * 24 * 3600 * 1000);
  });

  it('suggests transport mode from guest count', () => {
    expect(suggestPartyTransportMode(20)).toBe('BIKE');
    expect(suggestPartyTransportMode(50)).toBe('CAR');
    expect(suggestPartyTransportMode(120)).toBe('VAN');
  });
});
