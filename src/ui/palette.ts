import type { DeviceKind } from '../domain/types';
import type { UiKey } from '../i18n/types';

/**
 * Addable kinds, in the order the palette shows them (S6, S7, D1). Lives outside the
 * component module so Fast Refresh keeps working: a component module exports components only.
 */
export const PALETTE_KINDS: readonly DeviceKind[] = [
  'router',
  'switch',
  'laptop',
  'desktop',
  'phone',
  'repeater',
  // D86: the three devices of the house join the palette for the free lab too, after the
  // seven kinds that were already there, so the order a student already knows does not move.
  'tv',
  'console',
  'printer',
];

/** Drag payload used between the palette and the canvas. */
export const PALETTE_MIME = 'application/x-net-lab-kind';

/**
 * The line under each label of the palette (D45): what the device is for, in the words of the
 * artboard 05. The router has none while it can be added — the palette would be telling the
 * student what a router is before they need it — and says «Ya hay uno» once it cannot.
 */
export const PALETTE_ABOUT: Record<DeviceKind, UiKey | null> = {
  router: null,
  switch: 'palette.aboutSwitch',
  laptop: 'palette.aboutLaptop',
  desktop: 'palette.aboutDesktop',
  phone: 'palette.aboutPhone',
  repeater: 'palette.aboutRepeater',
  tv: 'palette.aboutTv',
  console: 'palette.aboutConsole',
  printer: 'palette.aboutPrinter',
  internet: null,
};
