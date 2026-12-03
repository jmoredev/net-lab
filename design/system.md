# Net-Lab design system

Synced read-only from `src/styles.css` (`:root` and component rules). Only values found in the source are recorded.

## Colors

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--bg` | `#f6f7f9` | App background, canvas frame | `src/styles.css` |
| `--surface` | `#ffffff` | Panels, cards, buttons, canvas paper | `src/styles.css` |
| `--border` | `#d7dbe2` | Borders, separators | `src/styles.css` |
| `--text` | `#1b1f26` | Body text | `src/styles.css` |
| `--text-muted` | `#5b6472` | Labels, hints, secondary text | `src/styles.css` |
| `--accent` | `#1f6feb` | Focus ring, hover border, selection, quiz | `src/styles.css` |
| `--state-online` | `#1a7f37` | "Con salida a Internet", met goal | `src/styles.css` |
| `--state-offline` | `#c62828` | "Sin salida a Internet", errors, pending goal | `src/styles.css` |
| `--level-easy` | `#1a7f37` | Difficulty badge «Fácil» | `src/styles.css` |
| `--level-medium` | `#b45309` | Difficulty badge «Medio» | `src/styles.css` |
| `--level-hard` | `#c62828` | Difficulty badge «Difícil» | `src/styles.css` |

Tints are derived with `color-mix(in srgb, <token> N%, var(--surface))` (e.g. the quiz card uses accent 7% background and accent 30% border). Source: `src/styles.css` `.quiz`.

## Typography

| Token | Value | Source |
| --- | --- | --- |
| `font-family` | `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` | `src/styles.css` `:root` |
| `font-family (mono)` | `ui-monospace, SFMono-Regular, Menlo, monospace` | `src/styles.css` |
| `font-size (base)` | `16px` | `src/styles.css` `:root` |
| `line-height` | `1.45` | `src/styles.css` `:root` |

Sizes in use: 0.75rem (section eyebrows, uppercase), 0.8125rem (hints, field labels), 0.875rem, 0.9375rem (panel rows), 1rem, 1.0625rem–1.125rem (titles), 12px/13px (canvas captions), 9px (port labels).

## Spacing and radius

| Token | Value | Source |
| --- | --- | --- |
| `--space` | `8px` | `src/styles.css` |
| `--radius` | `10px` | `src/styles.css` |

Other radii in use: 2px, 6px, 8px (buttons), 999px (pills/badges).

## Shadows

No shadow tokens. Elevation is expressed with borders and the native `<dialog>` backdrop.

## Components

- **Button** (`.button`): padding 8px 12px, `--surface` background, 1px `--border`, radius 8px; hover → `--accent` border; disabled → opacity .5; focus-visible → 2px `--accent` outline, offset 2px.
- **Palette item**: icon (`DeviceGlyph`) + text label, full-width button.
- **Device on canvas**: rounded square card, glyph centered, ports as circles on the edges, caption "name · IP" under it; selected → `--accent` ring.
- **Quiz card** (`.quiz`): accent 7% tint background, accent 30% border, lettered options A/B/C/D as buttons.
- **Difficulty badge**: pill with word + level colour border/text.
- **Panel section**: uppercase 0.75rem eyebrow title, rows label/value.
