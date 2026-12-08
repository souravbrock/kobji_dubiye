export const colors = {
  // Brand
  primary: '#D1381F', // Sindoor Red (Buttons, logo)
  primaryDark: '#A82814',
  primaryLight: '#FDECE9',
  secondary: '#F2A900', // Haldi Gold (Highlights, badges)
  secondaryLight: '#FEF4D6',

  // Surfaces
  background: '#FFF8EC', // Cream (Backgrounds)
  surface: '#FFFFFF',
  surfaceMuted: '#FDF3E3',
  border: '#EADFD5',
  borderStrong: '#D6C8BC',

  // Text
  textPrimary: '#2A1D14', // Kajal (Text, dark mode)
  textSecondary: '#6B5547', // Clay (Secondary text)
  textMuted: '#6B5547', // Clay
  textInverse: '#FFFFFF',

  // Semantic
  success: '#2F7D4B', // Banana-leaf Green (Success, vendor accent)
  successBg: '#EAF5EE',
  warning: '#9A6700',
  warningBg: '#FEF4D6',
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
    heading: "'Baloo Da 2', 'Hind Siliguri', system-ui, -apple-system, sans-serif",
    sans: "'Hind Siliguri', system-ui, -apple-system, sans-serif",
    bengali: "'Hind Siliguri', system-ui, sans-serif",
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
