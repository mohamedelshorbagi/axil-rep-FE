import { updatePrimaryPalette } from '@primeuix/themes';

export type Palette = Record<string, string>;

const STEPS: [string, number][] = [
  ['50', 0.95], ['100', 0.9], ['200', 0.75], ['300', 0.6], ['400', 0.3],
  ['500', 0], ['600', -0.1], ['700', -0.25], ['800', -0.4], ['900', -0.55], ['950', -0.7],
];

function mix(hex: string, amount: number): string {
  // amount > 0 moves toward white, amount < 0 toward black
  const target = amount >= 0 ? 255 : 0;
  const k = Math.abs(amount);
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(c + (target - c) * k).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/** Builds the 50-950 shades PrimeNG needs from the company's single brand colour. */
export function paletteFrom(hex: string): Palette {
  return Object.fromEntries(STEPS.map(([name, amount]) => [name, mix(hex.toLowerCase(), amount)]));
}

/** Applies the brand colour to every PrimeNG component. Empty or invalid colours keep the default theme. */
export function applyBranding(primaryColor: string, companyName: string): void {
  if (/^#[0-9a-fA-F]{6}$/.test(primaryColor)) updatePrimaryPalette(paletteFrom(primaryColor));
  document.title = companyName;
}
