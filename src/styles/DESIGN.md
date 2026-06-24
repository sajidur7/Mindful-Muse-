# Mindful Muse — Design System (Seline + Duplet)

**Active implementation:** `src/styles/seline.css` + `src/styles/duplet-font.css`

## Core rules

| Token | Value | Usage |
|-------|-------|-------|
| Canvas | `#fafaf9` | Page background |
| Card | `#ffffff` | Elevated surfaces, 10px radius |
| Text primary | `#0c0a09` | Headlines, nav ink |
| Text secondary | `#78716c` | Body, captions |
| Border | `#e5e7eb` | Card/input hairlines |
| Accent | `#276ef1` | Primary blue — CTA, links, charts, icons |
| Highlight wash | `#276ef1` at 20% mix | Inline emphasis backgrounds |
| Font | **Duplet** | All UI and display text |

## Components

- **Primary CTA:** `#276ef1` pill, white text
- **Secondary CTA:** White fill, pearl border pill
- **Cards:** 10px radius, pearl border, no shadow (except hero preview)

## Aliases

`--cu-*` and Tailwind `cu-*` map to Seline tokens for all dashboard pages.
