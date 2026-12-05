/**
 * CAMPUS FUEL — Stitch Earthy Luxury + Liquid Glass Colour System
 * Strict 5-colour palette + White (#FFFFFF) for map clarity & glass highlights.
 *
 * SINGLE SOURCE OF TRUTH for colour. Every screen and component must consume
 * these tokens — no hardcoded hex or rgba colour literals anywhere else in
 * apps/mobile (the map style spec below is the one exception, and it only
 * references the tokens defined here).
 *
 * BANNED: electric lime, neon green, bright green, cyan, blue, purple, pink,
 * unrelated gradients. Never use green for selection or success — use icons,
 * text labels and contrast instead.
 */
export const Colors = {
  // Brand — the only five brand colours.
  espresso: '#291C0E',
  mocha: '#6E473B',
  taupe: '#A78D78',
  warmGrey: '#BEB5A9',
  cream: '#E1D4C2',
  white: '#FFFFFF',

  // Dark surfaces (Espresso family).
  darkSurfaceContainer: '#211A15',
  darkSurfaceContainerLow: '#17130F',
  // Light surfaces.
  lightSurfaceLow: '#F7F3ED',

  // Glass surfaces (Espresso/Mocha translucency + Cream/White reflections).
  glassDark: 'rgba(41, 28, 14, 0.84)',
  glassCapsule: 'rgba(167, 141, 120, 0.92)',
  glassBorderLight: 'rgba(255, 255, 255, 0.22)',
  glassBorderCream: 'rgba(225, 212, 194, 0.25)',
  glassBorderStrong: 'rgba(255, 255, 255, 0.38)',
  glassBorderWhite: 'rgba(255, 255, 255, 0.4)',
  sheenWhite: 'rgba(255, 255, 255, 0.06)',

  // Borders & dividers — Taupe family (light, subtle).
  borderTaupeSoft: 'rgba(167, 141, 120, 0.25)',
  borderTaupeFaint: 'rgba(167, 141, 120, 0.3)',
  borderTaupe: 'rgba(167, 141, 120, 0.4)',
  borderTaupeStrong: 'rgba(167, 141, 120, 0.5)',
  // Borders & dividers — Mocha family (dark, on dark surfaces).
  borderMochaSoft: 'rgba(110, 71, 59, 0.3)',
  borderMochaLight: 'rgba(110, 71, 59, 0.35)',
  borderMocha: 'rgba(110, 71, 59, 0.4)',
  borderMochaMid: 'rgba(110, 71, 59, 0.45)',
  borderMochaStrong: 'rgba(110, 71, 59, 0.5)',
  // Soft overlay tints.
  overlayTaupe: 'rgba(167, 141, 120, 0.35)',
  // Modal backdrop: darkSurfaceContainerLow (#17130F) at 0.78 alpha.
  overlayDark: 'rgba(23, 19, 15, 0.78)',
} as const;

/**
 * Semantic schemes. Light scheme: Cream background, Espresso text.
 * Dark scheme: Espresso background, Cream text. Both use only the five
 * brand colours — no additional accents.
 */
export const lightScheme = {
  background: Colors.cream,
  surface: Colors.white,
  card: Colors.cream,
  text: Colors.espresso,
  mutedText: Colors.mocha,
  border: Colors.warmGrey,
  primary: Colors.espresso,
  onPrimary: Colors.cream,
  secondary: Colors.mocha,
  onSecondary: Colors.cream,
  selected: Colors.taupe,
  onSelected: Colors.espresso,
} as const;

export const darkScheme = {
  background: Colors.espresso,
  surface: Colors.darkSurfaceContainer,
  surfaceLow: Colors.darkSurfaceContainerLow,
  card: Colors.darkSurfaceContainer,
  text: Colors.cream,
  mutedText: Colors.taupe,
  border: Colors.mocha,
  primary: Colors.cream,
  onPrimary: Colors.espresso,
  secondary: Colors.mocha,
  onSecondary: Colors.cream,
  selected: Colors.taupe,
  onSelected: Colors.espresso,
} as const;

/**
 * Campus map style spec (Stitch 03_home_map_booking / 08_order_tracking).
 * Bright white & cream map — never dark brown overall.
 * Roads Cream, secondary roads Warm Grey, labels Espresso,
 * pins Espresso with white outline, selected pin Mocha, route Mocha,
 * current location Espresso centre with Taupe outer halo.
 */
export const mapStyle = {
  background: Colors.white,
  ground: Colors.cream,
  road: Colors.cream,
  secondaryRoad: Colors.warmGrey,
  label: Colors.espresso,
  pin: Colors.espresso,
  pinSelected: Colors.mocha,
  route: Colors.mocha,
  currentCore: Colors.espresso,
  currentHalo: Colors.taupe,
} as const;

export const PRODUCTION_URL = 'https://campusfuel.app';
export const PRODUCTION_DOWNLOAD_URL = (
  process.env.EXPO_PUBLIC_PRODUCTION_URL || 'https://campusfuel.app/download'
).replace(/\/$/, '');

export function formatPaise(paise: number): string {
  const rupees = paise / 100;
  return `₹${rupees % 1 === 0 ? rupees.toFixed(0) : rupees.toFixed(2)}`;
}
