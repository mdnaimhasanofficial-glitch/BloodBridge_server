---
name: "BloodBridge Design System"
description: "Editorial healthcare design system for BloodBridge, pairing warm ivory surfaces, deep burgundy trust anchors, coral highlights, and deep teal supporting accents."
---

# BloodBridge Design System

## Overview

BloodBridge is a human-centered blood donation management platform built to connect donors, recipients, and hospital coordinators with clarity and calm urgency. The visual language is an **editorial healthcare aesthetic**—trustworthy, compassionate, modern, and accessible. Generous whitespace, warm ivory grounds, crisp pure-white elevated cards, and restrained typography create an atmosphere of clinical reliability without feeling cold or sterile.

### Do's and Don'ts

- **Do** use Primary Burgundy (`#8F2635`) for primary CTAs, active brand anchors, and blood-group focal badges.
- **Do** use Warm Ivory (`#FAF7F2`) as the primary page background and Pure White (`#FFFFFF`) for cards and elevated surfaces.
- **Do** use Deep Teal (`#176B68`) for supporting actions, verification trust indicators, and positive availability signals.
- **Do** use Secondary Coral (`#F07868`) sparingly for selected highlights, subtle warm accents, and illustration details.
- **Do** use `Plus Jakarta Sans` for headings and statistics (with `tabular-nums`) and `Inter` for body copy and form labels.
- **Don't** use glassmorphism (`backdrop-blur`), neon glows, excessive gradients, or decorative `01 / 02 / 03` badges.
- **Don't** overcrowd layouts or stack more than two container levels deep.
- **Don't** use generic medical cross logos or overly literal dripping blood graphics; use the bespoke BloodBridge drop-and-arch mark.

## Colors

The palette anchors trust in **Primary Burgundy** (`#8F2635`), warmth in **Secondary Coral** (`#F07868`), clinical calm in **Deep Teal** (`#176B68`), and editorial breathing room in **Warm Ivory** (`#FAF7F2`) and **Pure White** (`#FFFFFF`). Semantic status colors (`success`, `warning`, `danger`, `info`) communicate donation urgency and form validation states only.

```yaml
colors:
  primary: "#8F2635"
  on-primary: "#FFFFFF"
  primary-container: "#FFEDEC"
  on-primary-container: "#66031B"
  secondary: "#F07868"
  on-secondary: "#410000"
  secondary-container: "#FFEDEA"
  on-secondary-container: "#630F09"
  tertiary: "#176B68"
  on-tertiary: "#FFFFFF"
  tertiary-container: "#E6F4F3"
  on-tertiary-container: "#003735"
  surface: "#FFFFFF"
  on-surface: "#252B32"
  surface-ivory: "#FAF7F2"
  on-surface-ivory: "#252B32"
  surface-container: "#F3EFE8"
  on-surface-container: "#252B32"
  secondary-text: "#5C6066"
  outline: "#EAE4DD"
  outline-strong: "#D5CCC2"
  success: "#23845B"
  on-success: "#FFFFFF"
  success-container: "#E8F5EE"
  on-success-container: "#134E35"
  warning: "#D99A32"
  on-warning: "#252B32"
  warning-container: "#FDF5E6"
  on-warning-container: "#6B4708"
  danger: "#C53C4C"
  on-danger: "#FFFFFF"
  danger-container: "#FDECEE"
  on-danger-container: "#7A1824"
  info: "#3978B8"
  on-info: "#FFFFFF"
  info-container: "#EBF3FA"
  on-info-container: "#19436E"
```

## Typography

Headings and numerical statistics use **Plus Jakarta Sans** with tight tracking and medium-to-bold weights to convey editorial authority. Body copy, navigation, and form controls use **Inter** for crisp legibility across desktop and mobile viewports.

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 52px
    fontWeight: 700
    lineHeight: 60px
    letterSpacing: -1px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: 0px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  stat-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
  stat-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  body-lg:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.25px
```

## Layout & Spacing

The layout uses a responsive 12-column grid capped at `1280px` on desktop with `24px`–`32px` page margins, collapsing cleanly to single-column stacks on mobile (`390px`). All spacing adheres to a strict **8px** rhythm with a `4px` half-step for tight inline icon-text pairings.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section-sm: 48px
  section-lg: 80px
```

## Elevation & Depth

Hierarchy is established primarily through surface contrast—**Pure White** (`#FFFFFF`) cards resting on **Warm Ivory** (`#FAF7F2`) grounds—paired with crisp `1px` borders in `#EAE4DD`. Interactive cards use subtle, diffused warm-neutral shadows on hover rather than heavy drop shadows or frosted-glass blurs.

## Shapes

Corners are softly rounded to feel approachable and human. Cards use a `16px` radius (`rounded-card`), inputs and buttons use `12px` (`rounded-lg`), and blood-group badges and status tags use `8px` (`rounded-md`) or `9999px` (`rounded-full`) sparingly for key status pills.

```yaml
rounded:
  sm: 6px
  md: 8px
  lg: 12px
  card: 16px
  full: 9999px
```

## Motion & Micro-interaction

Transitions are calm, purposeful, and never distracting. Hover and focus states respond within `150ms` using `ease-out` on color, border, and subtle `translateY` transforms.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

Copy is warm, direct, and grounded in real healthcare logistics. Headlines use sentence or title case cleanly; buttons use action-oriented verb phrases ("Become a Donor", "Find Blood Donors", "View Details"). Dates use `MMM D, YYYY` (e.g., `Dec 18, 2026`), times use 12-hour format (`10:30 AM`), and all statistics use real, plausible community figures with `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
