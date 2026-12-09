import type { ReactNode } from 'react';
import type { DeviceKind } from '../../domain/types';

export interface DeviceGlyphProps {
  kind: DeviceKind;
  /** Rendered size in pixels; the icon is square and draws with `currentColor` (S8). */
  size?: number;
}

const DRAWINGS: Record<DeviceKind, ReactNode> = {
  router: (
    <>
      <rect x="2.5" y="9.5" width="19" height="8.5" rx="2" />
      <path d="M7 9.5V5.5M17 9.5V5.5" />
      <path d="M6.5 14.2h1.6M10.2 14.2h1.6M13.9 14.2h1.6" />
      <path d="M7 4.2v1.3M17 4.2v1.3" />
    </>
  ),
  switch: (
    <>
      <rect x="2.5" y="9" width="19" height="7.5" rx="1.5" />
      <path d="M6 13.2h1.8M9.6 13.2H11.4M13.2 13.2h1.8M16.8 13.2h1.8" />
      <path d="M6.9 10.6h.01M17.1 10.6h.01" />
    </>
  ),
  laptop: (
    <>
      <rect x="4.5" y="4.5" width="15" height="10.5" rx="1.5" />
      <path d="M2.5 18.5h19l-1.8-3.5H4.3z" />
    </>
  ),
  desktop: (
    <>
      <rect x="2.5" y="4.5" width="19" height="11" rx="1.5" />
      <path d="M9 19.5h6M12 15.5v4" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M10.6 5.2h2.8" />
      <path d="M11.2 18.6h1.6" />
    </>
  ),
  // D86: a flat screen on its pedestal, told apart from the desktop by the foot instead of
  // the thin stand, so the two read differently at 26 px.
  tv: (
    <>
      <rect x="2.5" y="4" width="19" height="11.5" rx="1.5" />
      <path d="M8 20.5h8l-1.3-3.5H9.3z" />
    </>
  ),
  // D86: the gamepad of the console, with its cross and its two buttons.
  console: (
    <>
      <rect x="2.5" y="7" width="19" height="10" rx="5" />
      <path d="M8.4 10.2v3.6M6.6 12h3.6" />
      <circle cx="16.4" cy="11.2" r="1" />
      <circle cx="18.6" cy="13.4" r="1" />
    </>
  ),
  // D86: a printer — the sheet going in, the body with its light and the sheet coming out.
  printer: (
    <>
      <rect x="3.5" y="9" width="17" height="7.5" rx="1.5" />
      <path d="M7 9V4.5h10V9" />
      <rect x="7" y="13.5" width="10" height="6" rx="1" />
      <path d="M16.9 11.6h.01" />
    </>
  ),
  internet: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <ellipse cx="12" cy="12" rx="4.2" ry="9" />
    </>
  ),
  // D67: the plug-in repeater of the classroom — a box with its two prongs, the LEDs of the
  // front and the waves it repeats — drawn with the same stroke as every other icon.
  repeater: (
    <>
      <rect x="6" y="8.4" width="11.5" height="11.1" rx="2.5" />
      <path d="M9.4 8.4V5M14.1 8.4V5" />
      <path d="M9.1 16.4h1.5M13 16.4h1.5" />
      <path d="M18.7 10.8a4.6 4.6 0 0 1 0 6.4" />
      <path d="M21 8.6a7.8 7.8 0 0 1 0 10.8" />
    </>
  ),
};

/** Inline SVG icon per device kind; no external assets, no images to download (S8). */
export function DeviceGlyph({ kind, size = 40 }: DeviceGlyphProps) {
  return (
    <svg
      className="glyph"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {DRAWINGS[kind]}
    </svg>
  );
}
