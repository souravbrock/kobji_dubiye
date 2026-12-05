export const USER_ROLES = ['CUSTOMER', 'VENDOR', 'DELIVERY_AGENT', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const CURRENCY_CODE = 'INR';
export const DEFAULT_PLATFORM_MARGIN_PERCENT = 10;
export const DEFAULT_DAILY_DELIVERY_FEE_INR = 15;
