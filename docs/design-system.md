# Design system

**Direction:** timeless enterprise OS — Linear / Notion / Stripe / Apple HIG. Calm, minimal,
typography-led. No glow, no neon.

## Tokens (`src/index.css`)

Colour, mapped into Tailwind as semantic names:

| Token            | Tailwind class base | Use                                  |
| ---------------- | ------------------- | ------------------------------------ |
| `--canvas`       | `bg-canvas`         | App background                       |
| `--surface`      | `bg-surface`        | Cards / sheets                       |
| `--surface-2`    | `bg-surface-2`      | Subtle fills, hovers                 |
| `--line`         | `border-line`       | Hairlines                            |
| `--pine`         | `bg-pine`, `text-*` | Brand + primary                      |
| `--gold`         | —                   | Mark only                            |
| `--text/2/3`     | `text-ink/muted/faint` | Text hierarchy                    |
| `--ok/warn/bad`  | `text-ok` etc.      | Success / caution / problem (sparing)|

Themes swap these under `[data-theme="dark"]`; components never hard-code hex.

## Type

- **Inter** for everything; **JetBrains Mono** only for real data (timestamps, %, IDs,
  confidence tags).
- `.answer` — the page headline, 30px → 40px across breakpoints.
- `.eyebrow` — small uppercase label above the headline.

## Components (`src/components/ui`)

`Button` (primary / ghost / link) · `Pill` (health, quiet or emphasised) · `Chip`
(confidence) · `Card` · `Segmented` (tabs) · `Sheet` (bottom sheet → desktop panel) ·
`Toast` · `Skeleton` · `EmptyState` · `ErrorBoundary` · `TrendChart`.

### Charts

`TrendChart` is a thin single line with an optional faint dashed comparison — Apple-Health
register. It supports a decision and never dominates. Colour follows health tone or an
explicit `color`.

## State = dot + label + colour

Health and status are never colour alone (accessibility). A `Pill` renders a dot + word;
rows use a small coloured dot. Meets WCAG AA; respects reduced motion and OS text scaling.


## Interaction rules

- **Hover on rows** is a background tint (`bg-surface-2`) on a rounded, negatively-margined
  row — never a layout shift. Anything that moves on hover reads as unfinished.
- **Status wording** lives in one place (`ui/StatusLabel`), so "Reliable" never becomes
  "TRUSTED" on another screen. Sentence case, never shouted.
- **Back navigation** uses `ui/BackLink` at the top of every sub-page, labelled with the
  parent's name rather than the word "Back", so the person knows where they are returning to.
- **Route loading** renders `ui/PageSkeleton`, shaped like a page header, so transitions do
  not jump.
- **The quick action** (mobile FAB) only appears where it has an object to act on — a role
  page. A floating button with no context is worse than no button.
