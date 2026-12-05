/**
 * Expo template colour module — restyled to the CAMPUS FUEL earthy luxury
 * palette. All values come from the single source of truth in
 * src/theme/colors.ts; no other brand accent colours are used here.
 * Used by components/Themed.tsx (rendered by app/+not-found.tsx).
 */
import { Colors as Brand } from '../src/theme/colors';

export default {
  light: {
    text: Brand.espresso,
    background: Brand.cream,
    tint: Brand.mocha,
    tabIconDefault: Brand.warmGrey,
    tabIconSelected: Brand.mocha,
  },
  dark: {
    text: Brand.cream,
    background: Brand.espresso,
    tint: Brand.taupe,
    tabIconDefault: Brand.warmGrey,
    tabIconSelected: Brand.taupe,
  },
};
