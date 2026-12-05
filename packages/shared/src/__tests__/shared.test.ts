import { describe, expect, it } from 'vitest';
import {
  CURRENCY_CODE,
  DEFAULT_DAILY_DELIVERY_FEE_INR,
  DEFAULT_PLATFORM_MARGIN_PERCENT,
  DEFAULT_TIMEZONE,
  USER_ROLES,
  en,
  healthResponseSchema,
  serviceZoneSchema,
} from '../index';

describe('@kobji/shared', () => {
  it('exposes platform defaults', () => {
    expect(USER_ROLES).toEqual(['CUSTOMER', 'VENDOR', 'DELIVERY_AGENT', 'ADMIN']);
    expect(DEFAULT_TIMEZONE).toBe('Asia/Kolkata');
    expect(CURRENCY_CODE).toBe('INR');
    expect(DEFAULT_PLATFORM_MARGIN_PERCENT).toBe(10);
    expect(DEFAULT_DAILY_DELIVERY_FEE_INR).toBe(15);
  });

  it('validates health response schema', () => {
    const parsed = healthResponseSchema.parse({
      status: 'ok',
      service: 'api',
      timestamp: new Date().toISOString(),
      timezone: DEFAULT_TIMEZONE,
    });
    expect(parsed.status).toBe('ok');
  });

  it('validates radius-based service zone schema', () => {
    const zone = serviceZoneSchema.parse({
      name: 'Shukhobrishti, New Town, Kolkata',
      type: 'RADIUS',
      centerLat: 22.5744,
      centerLng: 88.4904,
      radiusMeters: 3000,
      isActive: true,
    });
    expect(zone.type).toBe('RADIUS');
    expect(zone.radiusMeters).toBe(3000);
  });

  it('provides English-first i18n keys', () => {
    expect(en.brand.name).toBe('Kobji Dubiye');
    expect(en.brand.nativeName).toBe('কব্জি ডুবিয়ে');
  });
});
