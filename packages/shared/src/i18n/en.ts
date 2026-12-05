export const en = {
  brand: {
    name: 'Kobji Dubiye',
    nativeName: 'কব্জি ডুবিয়ে',
    tagline: 'Home-cooked meals, daily tiffins & event catering in New Town',
  },
  common: {
    loading: 'Loading...',
    retry: 'Retry',
    status: 'Status',
  },
  health: {
    checking: 'Checking API health...',
    connected: 'API Connected',
    unreachable: 'API Unreachable',
  },
} as const;

export type TranslationDictionary = typeof en;
