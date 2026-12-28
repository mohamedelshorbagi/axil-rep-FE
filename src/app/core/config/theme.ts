import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { paletteFrom } from './branding';

/** Product default look (clinical teal, the prototype's colour). A company's own colour replaces it at start-up. */
export const DEFAULT_PRIMARY = '#0f766e';

const SURFACE_LIGHT = {
  0: '#ffffff', 50: '#f8fafc', 100: '#eef2f6', 200: '#e2e8f0', 300: '#cbd5e1', 400: '#94a3b8',
  500: '#64748b', 600: '#475569', 700: '#334155', 800: '#1e293b', 900: '#0f172a', 950: '#020617',
};
// the prototype's dark values
const SURFACE_DARK = {
  0: '#ffffff', 50: '#e7edf3', 100: '#dbe3ea', 200: '#c7d1db', 300: '#b3c0cc', 400: '#97a6b6',
  500: '#5e7185', 600: '#3a4856', 700: '#24313c', 800: '#18222b', 900: '#121a21', 950: '#0b1116',
};

// Aura's 500/600 status text is under 4.5:1 on the tinted message background and, in light mode, on white.
const messageText = (step: number) =>
  Object.fromEntries(
    Object.entries({ info: 'blue', success: 'green', warn: 'yellow', error: 'red' }).map(([name, hue]) => [name, { color: `{${hue}.${step}}` }]),
  );
const BUTTON_TEXT = { secondary: { color: '{surface.600}' }, danger: { color: '{red.700}' }, warn: { color: '{orange.800}' } };

/**
 * PrimeNG tokens. Sizes and durations point at the CSS tokens in styles/_tokens.scss, so plain elements and
 * PrimeNG components change together with density and motion.
 */
export const AppTheme = definePreset(Aura, {
  primitive: { borderRadius: { none: '0', xs: '4px', sm: '6px', md: '8px', lg: '12px', xl: '16px' } },
  semantic: {
    primary: paletteFrom(DEFAULT_PRIMARY),
    transitionDuration: 'var(--dur-fast)',
    disabledOpacity: '0.55',
    focusRing: { width: '2px', style: 'solid', color: '{primary.color}', offset: '2px' },
    formField: { paddingX: 'var(--field-px)', paddingY: 'var(--field-py)', borderRadius: '{border.radius.md}' },
    content: { borderRadius: '{border.radius.lg}' },
    overlay: {
      select: { borderRadius: '{border.radius.md}' },
      popover: { borderRadius: '{border.radius.lg}' },
      modal: { borderRadius: '{border.radius.xl}' },
    },
    colorScheme: {
      light: { surface: SURFACE_LIGHT, formField: { borderColor: 'var(--control-line)', hoverBorderColor: '{primary.color}' } },
      dark: { surface: SURFACE_DARK, formField: { borderColor: 'var(--control-line)', hoverBorderColor: '{primary.color}' } },
    },
  },
  components: {
    message: { colorScheme: { light: messageText(800), dark: messageText(300) } },
    button: { colorScheme: { light: { text: BUTTON_TEXT, outlined: BUTTON_TEXT } } },
  },
});
