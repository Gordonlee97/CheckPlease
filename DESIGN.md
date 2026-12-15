---
name: CheckPlease
description: Split the bill, not the friendship.
colors:
  table: "#12110f"
  surface: "#1b1a17"
  field: "#151412"
  raised: "#262421"
  hover: "#302d29"
  border: "rgba(239, 233, 222, 0.1)"
  control: "#757064"
  text-primary: "#efe9de"
  text-secondary: "#b3ac9f"
  text-muted: "#979084"
  gold: "#d3ae57"
  gold-hover: "#dfbd6c"
  paper: "#f3eee2"
  ink: "#1d1912"
  danger: "#f08078"
  danger-hover: "#f5968f"
  warn: "#e8aa62"
  success: "#8fc79a"
  scrim: "rgba(8, 7, 6, 0.72)"
typography:
  display:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "32px"
    lineHeight: 1.15
  title:
    fontFamily: "Playfair Display, Georgia, serif"
    fontSize: "24px"
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "16px"
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "14px"
  caption:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "12px"
  button:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
  initials:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "11px"
rounded:
  control: "10px"
  card: "16px"
  sheet: "20px"
  full: "9999px"
components:
  button-primary:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0 20px"
  button-primary-hover:
    backgroundColor: "{colors.gold-hover}"
  button-secondary:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0 20px"
  button-quiet:
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.control}"
    height: "44px"
    padding: "0 12px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
  input:
    backgroundColor: "{colors.field}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.control}"
    height: "48px"
    padding: "0 12px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.card}"
    padding: "16px"
  chip:
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.full}"
    height: "44px"
    padding: "0 12px"
---

# Design System: CheckPlease

## Overview
**Creative North Star: "The Check on the Table"**

The check, read at a dark restaurant table. The screen is warm near-black, money sits in plain cards with its amounts lined up on the right, and gold marks the one thing to do next. It is used one-handed, at the table, often just before people leave.

**Key Characteristics:**
- Dark only; warm neutrals, never blue-grey or pure black.
- Gold for the current step and the main action.
- Money in rows: name on the left, amount on the right.
- Playfair for page and sheet titles, Inter for everything else.

## Colors
Warm, low-lit neutrals with a single gold accent. The source of truth is the `@theme` block in `src/app/globals.css`.

### Primary
- **Candle Gold** (gold): the main action, focus rings, progress, the current step.

### Neutral
- **Table** (table): the page background.
- **Surface, Field, Raised and Hover**: tonal steps for cards and sheets, inputs, secondary buttons and hover.
- **Control** (control): edges of anything tappable; it holds 3:1 against what is behind it.
- **Text** (text-primary, text-secondary, text-muted): content, supporting lines, hints.
- **Paper and Ink** (paper, ink): the toast, and text on gold.

### Status
- **Danger, Warn, Success**: deletion and errors, doubtful scan values, confirmation.
- **Scrim** (scrim): behind sheets and dialogs, with a 3px blur.

### Person colors
Eight hues in `src/lib/personColors.ts` identify people. They are markers and tints behind a name, never text color.

### Named Rules
**The Never Color Alone Rule.** A state shown in color also has a word, icon or border style.

## Typography
**Display Font:** Playfair Display (Georgia fallback). **Body Font:** Inter (system-ui fallback).

### Hierarchy
- **Display** (32px, 1.15): one per screen, the page title, balanced wrapping.
- **Title** (24px): sheet and dialog titles; 20px for the wordmark and card headings.
- **Body** (16px) and **Label** (14px): content and controls; buttons are medium weight, 15px at full size.
- **Caption** (12px): breakdowns and timestamps; 11px only for initials in the small person badge.

Amounts use tabular numerals. Inputs stay at 16px or more so iOS does not zoom.

## Layout
One column, `max-w-md` (28rem), centered, with 20px side padding. The main action sits in a sticky bar at the bottom that takes its own space and clears the safe area. Sheets and dialogs rise from the bottom. Spacing follows Tailwind's 4px scale.

## Elevation & Depth
Depth comes from tonal layering and hairline borders. Shadows appear only on things that float.

### Shadow Vocabulary
- **Sheet** (`0 24px 48px rgba(0,0,0,0.45)`): dialogs.
- **Drawer** (`0 -16px 48px rgba(0,0,0,0.45)`): bottom drawers.
- **Gold sheen** (`inset 0 1px 0 rgba(255,255,255,0.25)`): primary button.

## Shapes
Controls 10px, cards 16px, sheets 20px, chips and progress fully round.

## Components

### Buttons
Solid and thumb-sized. Primary is gold with ink text; secondary is raised with a control border; quiet is text only; danger is for deletion. Pressing scales to 0.98. Disabled is a solid raised surface, not faded opacity.

### Chips
Assignment toggles. Unpressed: control border and a person-color dot. Pressed: the person's color mixed into surface, plus a check mark.

### Cards
Surface fill, hairline border, 16px radius. A dashed control border means something is still to do.

### Inputs
Field fill, control border, 48px high. Invalid turns the border danger.

### Navigation
A five-segment progress bar in the split flow; a quiet Back button top left elsewhere.

### Signature: Person rows
One card, one row per person: color dot, name, item count and total. A row opens onto that person's share of each item, their own first and then shared ones, followed by items, tax and tip.

## Do's and Don'ts

### Do:
- **Do** use the theme tokens; add a color only in `@theme`.
- **Do** keep tap targets at least 44px high.
- **Do** end a dead end with what happened and a way home.
- **Do** honor `prefers-reduced-motion`.

### Don't:
- **Don't** add a second accent or a light theme.
- **Don't** imitate paper: no torn edges, dotted leaders or light panels.
- **Don't** nest cards.
- **Don't** fade a disabled control with opacity.
