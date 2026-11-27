# Walk-Away web · design system

Product truth lives in the root `README.md` (what Walk-Away does, the safety model, accounts and keys). This file records the visual system of `web/` as built.

## World

Safe-condition signage (the ISO 7010 family). The green exit sign is the product's own metaphor: Walk-Away is the sign you check before you leave the desk. The landing page opens on one full-width signal-green sign; the product's 1.5 s hold is an exit door's push bar under the lens.

- **Green means safe, covered, go.** Primary actions, completed steps, active states, the covered push bar.
- **Red means unsafe or destructive.** "It can't", Disconnect, Remove, errors. Never decoration.
- **The lens stays a device.** A black display with green type on an ink bezel; it is the only dark object on the wall.

## Tokens (`src/style.css` `:root`)

| Token | Value | Use |
|---|---|---|
| `--wall` | `#eef1ed` | page ground (cool, not cream) |
| `--plate` | `#ffffff` | panels, notice, board |
| `--ink` | `#0f1712` | text, heavy borders, bezel |
| `--ink-2` / `--mute` | `#3c4a42` / `#5d6b63` | secondary text |
| `--rule` / `--rule-strong` | `#d3dad4` / `#b7c2ba` | dividers, idle borders |
| `--go` / `--go-deep` / `--go-tint` | `#0a7440` / `#075a31` / `#e1efe6` | safe / go |
| `--stop` / `--stop-tint` | `#b3141f` / `#f8e4e5` | prohibition / danger |
| `--lens-bg` / `--lens-ink` | `#020503` / `#46f08a` | the glasses display, code input |

## Type

- **Barlow Condensed** 600–800, uppercase: headlines, section legends, buttons, labels. Sign lettering.
- **Barlow** 400–700: body and UI text. Tabular numerals on.
- **JetBrains Mono**: only data (the lens, link codes, addresses, `code`).

## Components

- **Sign** (`.sign`): edge-to-edge green band, pictogram plate (white 4px frame), condensed headline, white CTA plate, bottom strip of safety legends.
- **Pictogram** (`PICTO` in `main.ts`, `public/favicon.svg`): authored SVG, a figure leaving through a doorway, white on green.
- **Push bar** (`.pushbar`): joined under the lens mount, dark bar with end mounts; fills green via the `--p` custom property (set through CSSOM, which the CSP allows) in sync with the lens hold bar; stays green when covered.
- **Notice** (`.notice`): one white plate, 3px ink border, two columns: safe tick tile "can", prohibition circle "can't", footer line.
- **Route** (`.route`): setup as wayfinding, a line with numbered green nodes (no eyebrow labels).
- **Steps** (`.steps`): wizard progress as five bars: green done, ink current, rule pending.
- **Panel / board** (`.panel`, `.board`): white plates with ink borders; the dashboard is one directory board, a row per thing (label · state · action).
- **Buttons**: `.btn` green solid, `.btn.line` ink outline, `.btn.danger` red outline, `.link` underlined text.

## Rules

- No eyebrows or kickers above headings; no equal icon-card grids; no glow or neon halos; no gradients.
- Inline `style=` attributes are not allowed (CSP `style-src 'self'`); state goes through classes or CSSOM custom properties.
- Focus ring: 3px `--go` outline, 3px offset. Selection: green with white text.
- Reduced motion: transitions off.
