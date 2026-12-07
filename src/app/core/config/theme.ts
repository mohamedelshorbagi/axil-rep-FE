import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { paletteFrom } from './branding';

/** Product default look (clinical teal). A company's own colour from the backend replaces it at start-up. */
export const DEFAULT_PRIMARY = '#0f766e';

export const AppTheme = definePreset(Aura, {
  primitive: { borderRadius: { none: '0', xs: '4px', sm: '6px', md: '9px', lg: '12px', xl: '14px' } },
  semantic: { primary: paletteFrom(DEFAULT_PRIMARY) },
});
