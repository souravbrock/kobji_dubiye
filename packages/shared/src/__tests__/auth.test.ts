import { describe, expect, it } from 'vitest';
import { normalizeIndianPhone, sendSignupOtpSchema, strongPasswordSchema } from '../index';

describe('auth schemas', () => {
  it('normalizes valid Indian mobile numbers', () => {
    expect(normalizeIndianPhone('9876543210')).toBe('+919876543210');
    expect(normalizeIndianPhone('+91 98765-43210')).toBe('+919876543210');
    expect(normalizeIndianPhone('09876543210')).toBe('+919876543210');
    expect(normalizeIndianPhone('1234567890')).toBeNull();
  });

  it('rejects ADMIN self-registration', () => {
    const result = sendSignupOtpSchema.safeParse({
      fullName: 'Test Admin',
      email: 'admin@test.com',
      phone: '9876543210',
      role: 'ADMIN',
      address: {
        line1: 'Tower 1, Shukhobrishti',
        city: 'Kolkata',
        postalCode: '700135',
        latitude: 22.5744,
        longitude: 88.4904,
      },
    });
    expect(result.success).toBe(false);
  });

  it('enforces password strength rules', () => {
    expect(strongPasswordSchema.safeParse('weak').success).toBe(false);
    expect(strongPasswordSchema.safeParse('alllowercase1!').success).toBe(false);
    expect(strongPasswordSchema.safeParse('StrongPass1!').success).toBe(true);
  });
});
