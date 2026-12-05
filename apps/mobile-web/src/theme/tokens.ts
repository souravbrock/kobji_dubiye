export const colors = {
  // Brand
  primary: '#A63A1E', // Terracotta Red (Clay Handi)
  primaryDark: '#7F2912',
  primaryLight: '#FDECE7',
  secondary: '#D97706', // Turmeric Gold
  secondaryLight: '#FEF3C7',

  // Surfaces
  background: '#FFF8F1', // Warm Rice Cream
  surface: '#FFFFFF',
  surfaceMuted: '#FAF4EE',
  border: '#EADFD5',
  borderStrong: '#D6C8BC',

  // Text
  textPrimary: '#2B1B12',
  textSecondary: '#5B463B',
  textMuted: '#7A6559',
  textInverse: '#FFFFFF',

  // Semantic
  success: '#027A48',
  successBg: '#ECFDF3',
  warning: '#B54708',
  warningBg: '#FEF0C7',
  danger: '#B42318',
  dangerBg: '#FEF3F2',
  info: '#175CD3',
  infoBg: '#EFF8FF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 6,
  md: 10,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  fontFamily: {
    sans: "'Noto Sans Bengali', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    bengali: "'Noto Sans Bengali', system-ui, sans-serif",
  },
  size: {
    xs: 12,
    sm: 13,
    md: 15,
    lg: 18,
    xl: 22,
    xxl: 28,
  },
} as const;

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export function getStatusTone(status: string): BadgeTone {
  const normalized = status.toUpperCase();
  if (
    [
      'APPROVED',
      'VERIFIED',
      'DELIVERED',
      'ACTIVE',
      'PAID',
      'RESOLVED',
      'AWARDED',
      'ONLINE',
    ].includes(normalized)
  ) {
    return 'success';
  }
  if (
    [
      'PENDING',
      'AWAITING_PAYMENT',
      'MARKED_PAID',
      'PREPARING',
      'PACKING',
      'OPEN',
      'YET_TO_RESOLVE',
    ].includes(normalized)
  ) {
    return 'warning';
  }
  if (
    [
      'REJECTED',
      'SUSPENDED',
      'CANCELLED',
      'EXPIRED',
      'UNABLE_TO_SERVE',
      'UNABLE_TO_DELIVER',
      'NO_BIDS',
    ].includes(normalized)
  ) {
    return 'danger';
  }
  return 'info';
}
