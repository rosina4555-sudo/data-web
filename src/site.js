/**
 * Site identity — everything brandable lives here so renaming is one file.
 */
export const SITE = {
  name: 'DataPadi',
  tagline: 'Buy mobile data bundles in seconds',
  heroTitle: 'Data for every moment, delivered instantly',
  heroSub:
    'MTN, AirtelTigo & Telecel bundles for every budget. Pay with mobile money or card and get connected in seconds.',
  supportEmail: 'support@datapadi.com',
  supportPhone: '+233 55 637 3440',
  copyright: '© 2026 DataPadi · Instant data bundles in Ghana',
  networksServed: 'MTN · AirtelTigo · Telecel',
  /** Portfolio credit shown in the public footers. */
  builtBy: {
    name: 'Comfibo',
    url: 'https://comfibo.onrender.com',
  },
}

/** Per-network accent (cap / chip colours) — fallback gradient used otherwise. */
export const NETWORK_COLORS = {
  MTN: 'from-amber-300 to-yellow-500 text-amber-950',
  AIRTELTIGO: 'from-blue-500 to-indigo-600',
  AT: 'from-blue-500 to-indigo-600',
  TELECEL: 'from-red-500 to-rose-700',
  EXPRESS: 'from-amber-500 to-orange-600',
  DEFAULT: 'from-brand to-accent',
}

/**
 * Per-network "Buy" button — a deeper shade of the same card cap colour so the
 * top of every card and its purchase button always match (as MTN's gold does).
 */
export const NETWORK_BTN = {
  MTN: { grad: 'from-amber-400 to-amber-600', glow: 'rgba(217, 119, 6, 0.55)' },
  AIRTELTIGO: { grad: 'from-blue-600 to-indigo-800', glow: 'rgba(37, 99, 235, 0.5)' },
  AT: { grad: 'from-blue-600 to-indigo-800', glow: 'rgba(37, 99, 235, 0.5)' },
  TELECEL: { grad: 'from-red-600 to-rose-800', glow: 'rgba(220, 38, 38, 0.5)' },
  EXPRESS: { grad: 'from-amber-500 to-orange-700', glow: 'rgba(245, 158, 11, 0.55)' },
  DEFAULT: { grad: 'from-accent to-accent-dark', glow: 'rgba(245, 166, 35, 0.6)' },
}

/** Solid header background for the per-network bundle listing page. */
export const NETWORK_HEADER = {
  MTN: 'bg-gradient-to-br from-[#ffd400] via-[#ffc400] to-[#ffab00]',
  AIRTELTIGO: 'bg-gradient-to-br from-[#2f6bff] to-[#0a2cc4]',
  AT: 'bg-gradient-to-br from-[#2f6bff] to-[#0a2cc4]',
  TELECEL: 'bg-gradient-to-br from-[#ff3b5f] to-[#c0001c]',
  EXPRESS: 'bg-gradient-to-br from-[#f59e0b] to-[#c2410c]',
  DEFAULT: 'bg-gradient-to-br from-brand to-brand-dark',
}

/** Short display label used on logo tiles and header titles. */
export const NETWORK_SHORT = {
  MTN: 'MTN',
  AIRTELTIGO: 'Tigo',
  AT: 'AT',
  TELECEL: 'Telecel',
  EXPRESS: 'MTN EXPRESS',
  DEFAULT: 'Data',
}