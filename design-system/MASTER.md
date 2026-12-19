# GluSync Design System (`MASTER.md`)

**Generated with:** UI/UX Pro Max (`search.py --design-system -p "GluSync" --density 7 --variance 4`)  
**Product Direction:** Modern healthcare SaaS blood glucose tracker — clean minimalism, subtle depth, accessible light & dark modes, restrained motion.  

---

## 1. Semantic Color Tokens (WCAG 2.2 AA Contrast)

### Light Theme (`:root` / `html.light`)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--color-background` | `#F8FAFC` | Application canvas |
| `--color-surface` | `#FFFFFF` | Cards, panels, modals, sidebar |
| `--color-surface-elevated` | `#F1F5F9` | Nested panels, subtle hover surfaces |
| `--color-primary` | `#0F766E` | Primary buttons (with `#FFFFFF` text ≥ 5.4:1), active links |
| `--color-primary-hover` | `#115E59` | Primary hover state |
| `--color-accent` | `#0D9488` | Secondary accents, icons |
| `--color-mint-soft` | `#CCFBF1` | Badge / active pill tint |
| `--color-text` | `#0F172A` | Primary headings & body text |
| `--color-muted` | `#475569` | Secondary labels & metadata |
| `--color-border` | `#E2E8F0` | Card & input borders |
| `--color-error` | `#B91C1C` | Validation & error text |
| `--color-error-bg` | `#FEF2F2` | Error surface |
| `--color-success` | `#15803D` | Success status |
| `--color-success-bg` | `#F0FDF4` | Success surface |

### Dark Theme (`html.dark`)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--color-background` | `#0B1220` | Application canvas |
| `--color-surface` | `#111827` | Cards, panels, modals, sidebar |
| `--color-surface-elevated` | `#1E293B` | Elevated panels, inputs, hover surfaces |
| `--color-primary` | `#0F766E` | Primary solid buttons with `#FFFFFF` text (≥ 5.4:1) |
| `--color-primary-hover` | `#0D9488` | Primary hover state |
| `--color-accent` | `#2DD4BF` | High-contrast teal accents & active icons on dark surfaces |
| `--color-mint-soft` | `rgba(45, 212, 191, 0.16)` | Active pill tint |
| `--color-text` | `#F1F5F9` | Primary headings & body text |
| `--color-muted` | `#94A3B8` | Secondary labels & metadata |
| `--color-border` | `#334155` | Card & input borders |
| `--color-error` | `#FCA5A5` | Error text on dark surface |
| `--color-error-bg` | `rgba(185, 28, 28, 0.18)` | Error surface |
| `--color-success` | `#86EFAC` | Success text on dark surface |
| `--color-success-bg` | `rgba(21, 128, 61, 0.18)` | Success surface |

---

## 2. Typography & Spacing

- **Font Family:** `'Inter Variable', 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` (self-hosted via `@fontsource-variable/inter`, zero external font CDN calls).
- **Typography Scale:**
  - **Main Page Headings (`h1`):** `clamp(1.75rem, 2.5vw, 2.25rem)` (28–36px), weight `700`, tight tracking (`-0.02em`).
  - **Section Headings (`h2`, `h3`):** `1.25rem–1.5rem` (20–24px), weight `650–700`, tracking (`-0.015em`).
  - **Card Headings:** `0.875rem–1rem` (14–16px), weight `600`.
  - **Body Text:** `0.875rem–1rem` (14–16px), weight `400–500`.
  - **Buttons & Navigation Labels:** weight `600` (buttons) / `500–600` (nav labels).
  - **Dashboard Metrics:** `clamp(1.875rem, 3vw, 2.5rem)` (30–40px), weight `700`, `.tabular-nums`.
- **Tabular Numerals:** `.tabular-nums` (`font-variant-numeric: tabular-nums`) on all glucose values, counts, and averages.
- **Density:** Standard `7/10` (`16px`–`24px` card padding, `16px` grid gaps, `44px` minimum touch targets).

---

## 3. Motion & Animation Tokens (`motion/react`)

- **Primary Library:** `motion` (`motion/react`), wrapped globally in `<MotionConfig reducedMotion="user">`.
- **Timing Tokens:**
  - **Micro-interactions (hover/press/icon):** `0.15s` (120–180ms), `easeOut`.
  - **Standard transitions (modals, toasts, drawers, tabs, progress bars):** `0.24s` (200–300ms), `[0.22, 1, 0.36, 1]`.
  - **Page entrances:** `0.34s` (300–450ms), `[0.22, 1, 0.36, 1]`.
  - **Stagger delays:** `0.05s` (40–70ms) per item.
- **GPU-Friendly Properties:** Prefer `transform` (`translateY`, `scaleX`, `scale`) and `opacity` only; avoid layout-shifting animations.

---

## 4. React & UX Guardrails (from UI/UX Pro Max)

1. **Split Contexts by Concern:** Keep `ThemeProvider` separate from `AuthProvider` and `NotificationProvider`.
2. **Focus & Contrast:** `2px solid var(--color-focus)` with `outline-offset: 2px` on `:focus-visible`; minimum `4.5:1` contrast for normal text.
3. **Neutral Medical Data:** Never use color to classify glucose readings as medically safe or dangerous; decorative ECG waveform is `aria-hidden="true"` and non-diagnostic.
4. **Reduced Motion:** Respect `prefers-reduced-motion: reduce` in both CSS and `<MotionConfig reducedMotion="user">`.
5. **Anti-Patterns Avoided:** No neon colors, no purple/pink AI gradients, no emoji icons (use `lucide-react` SVGs), no decorative clutter, no bouncing/3D tilt/parallax.
