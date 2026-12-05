import { z } from 'zod';

export const SELF_REGISTER_ROLES = ['CUSTOMER', 'VENDOR', 'DELIVERY_AGENT'] as const;
export type SelfRegisterRole = (typeof SELF_REGISTER_ROLES)[number];

export const ACCOUNT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED', 'PAUSED'] as const;
export type AccountStatusType = (typeof ACCOUNT_STATUSES)[number];

/**
 * Normalizes Indian phone numbers to +91XXXXXXXXXX.
 * Accepts 10-digit numbers starting with 6-9, 0XXXXXXXXXX, 91XXXXXXXXXX, or +91XXXXXXXXXX.
 */
export function normalizeIndianPhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  const match = /^(?:\+91|91|0)?([6-9]\d{9})$/.exec(cleaned);
  if (!match?.[1]) {
    return null;
  }
  return `+91${match[1]}`;
}

export const indianPhoneSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const normalized = normalizeIndianPhone(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid 10-digit Indian mobile number (starting with 6-9)',
      });
      return z.NEVER;
    }
    return normalized;
  });

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((val) => /[A-Z]/.test(val), 'Password must include at least one uppercase letter')
  .refine((val) => /[a-z]/.test(val), 'Password must include at least one lowercase letter')
  .refine((val) => /\d/.test(val), 'Password must include at least one digit')
  .refine(
    (val) => /[^A-Za-z0-9]/.test(val),
    'Password must include at least one special character',
  );

export const signupAddressSchema = z.object({
  label: z.string().trim().min(1).max(60).default('Home'),
  line1: z.string().trim().min(5, 'Address line 1 is required').max(200),
  line2: z.string().trim().max(200).optional(),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2, 'City is required').max(80),
  postalCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a valid 6-digit Indian PIN code'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const sendSignupOtpSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  phone: indianPhoneSchema,
  role: z.enum(SELF_REGISTER_ROLES, {
    errorMap: () => ({ message: 'Role must be Customer, Vendor, or Delivery Agent' }),
  }),
  address: signupAddressSchema,
});

export const verifySignupOtpSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export const setPasswordSchema = z.object({
  setupToken: z.string().min(10, 'Setup token is required'),
  password: strongPasswordSchema,
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  newPassword: strongPasswordSchema,
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(10, 'Refresh token is required'),
});

export type SendSignupOtpInput = z.infer<typeof sendSignupOtpSchema>;
export type VerifySignupOtpInput = z.infer<typeof verifySignupOtpSchema>;
export type SetPasswordInput = z.infer<typeof setPasswordSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;

export interface AuthUserSummary {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'CUSTOMER' | 'VENDOR' | 'DELIVERY_AGENT' | 'ADMIN';
  status: AccountStatusType;
  statusReason: string | null;
  isEmailVerified: boolean;
  timezone: string;
}

export interface AuthTokenResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUserSummary;
}
