---
name: Horizon
description: Local project manager that works alongside Claude Code. Compact, card-based, near-black, with an orange-to-red highlight and one horizon of light.
colors:
  background: "#0A090B"
  card: "#111013"
  muted: "#19171B"
  border: "#232025"
  border-strong: "#322D34"
  foreground: "#FFF6EA"
  muted-foreground: "#A0979A"
  subtle: "#867D81"
  on-sunset: "#FFFFFF"
  core: "#FFF6EA"
  gold: "#FFC174"
  ember: "#E16235"
  crimson: "#A12032"
  wine: "#7A1240"
  sunset-start: "#C2511D"
  sunset-mid: "#B8421F"
  sunset-end: "#9C2D1D"
  sunset-card-start: "#B04819"
  sunset-card-end: "#761F1A"
typography:
  page-title:
    fontFamily: "Geist, Prompt, ui-sans-serif, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: "28px"
    letterSpacing: "-0.02em"
  stat-number:
    fontFamily: "Geist, Prompt, ui-sans-serif, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 500
    lineHeight: "30px"
    letterSpacing: "-0.02em"
  card-title:
    fontFamily: "Geist, Prompt, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: "18px"
  body:
    fontFamily: "Geist, Prompt, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "20px"
  meta:
    fontFamily: "Geist, Prompt, ui-sans-serif, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "16px"
  caption:
    fontFamily: "Geist, Prompt, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: "14px"
  data:
    fontFamily: "Geist Mono, Prompt, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: "16px"
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.sunset-start}"
    textColor: "{colors.on-sunset}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 12px"
  button-outline:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.sm}"
    height: "32px"
    padding: "0 12px"
  button-outline-hover:
    backgroundColor: "{colors.muted}"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.lg}"
    padding: "16px"
  card-highlight:
    backgroundColor: "{colors.sunset-card-start}"
    textColor: "{colors.on-sunset}"
    rounded: "{rounded.lg}"
    padding: "16px"
  list-row:
    backgroundColor: "{colors.muted}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
  nav-item:
    textColor: "{colors.muted-foreground}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
  nav-item-active:
    backgroundColor: "{colors.muted}"
    textColor: "{colors.foreground}"
---

# Design System: Horizon

> Reference build: [design/dashboard-v4.html](design/dashboard-v4.html) (the chosen Dashboard, 2026-12-03).
> Earlier versions are kept for reference only: [v1](design/dashboard.html) (spacious), [v2](design/dashboard-v2.html) (first compact one), [v3](design/dashboard-v3.html) (v2 with stat cards).

## Overview

**Creative North Star: "One horizon of light"**

Horizon is a working tool that one person opens many times a day, next to VS Code and Claude. It's **compact and card-based**: a near-black ground, flat cards one step lighter, 1px borders, warm off-white text, and a lot of information on one screen. Colour is rare and always means something. An **orange-to-red highlight** is used sparingly, for the main action on a screen. The **horizon line**, the milestone progress bar, carries the logo's True Eclipse light.

The shell is a standard desktop layout: a custom title bar, a sidebar, a sticky page bar, and a scrolling 12-column grid of cards. The brand shows up in type, palette, the highlight and the horizon line. It never takes over the layout or the controls.

**Key Characteristics:**
- Near-black warm ground (`#0A090B`); flat cards (`#111013`) with 1px borders and 12px corners. No glass, no blur.
- Compact density: 13px body, 12px gaps between cards, 16px card padding.
- At most one orange-to-red highlight card and one orange-to-red primary button per screen, with white text. A screen may have neither (the Dashboard has none since v4).
- The True Eclipse gradient (wine → crimson → ember → gold → core) appears only on the horizon progress line and as the fill under Claude's chart line.
- Ember means "Claude / live / urgent"; gold means "in progress"; each project has a palette colour for its folder icon.
- Geist for all UI text (user's choice after comparing options), with **Prompt** as the Thai fallback; Geist Mono only for data.

## Colors

### Primary
- **Sunset (orange → red):** the highlight. Card: `sunset-card-start` → `#A63B1C` → `#922B1C` → `sunset-card-end` at 100°. Button: `sunset-start` → `sunset-mid` → `sunset-end` at 90°. White text (`on-sunset`) on both; every stop passes 4.5:1 with white.
- **Ember** (`ember`): Claude (chart line, "Claude" labels, activity), the live pulse, high priority, focus rings.
- **Gold** (`gold`): in-progress task status.

### Secondary
- **Crimson** (`crimson`), **Wine** (`wine`), **Core** (`core`), **Gold**, **Ember**: project identity colours (folder icons, dots, the small stripe on folder cards). Crimson also marks destructive actions (window close hover).

### Neutral
- `background`: app ground. `card`: every card. `muted`: hover, selected nav, list-row pills, icon tiles.
- `border` for card outlines and dividers; `border-strong` for tracks, meters, icon-tile outlines.
- `foreground` primary text; `muted-foreground` secondary; `subtle` tertiary/meta (≥4.5:1 on `background`).

### Named Rules
**The One Highlight Rule.** Each screen has at most one sunset card and one sunset button. Everything else stays neutral, so the highlight always marks the single most important thing.

**The Horizon Light Rule.** The eclipse gradient is for the horizon progress line and the fill under Claude's chart line only. It never goes on text, card backgrounds or borders.

**The Meaning-Only Color Rule.** Ember and gold always carry state. A project's colour appears only on its folder icon, dot or stripe.

## Typography

**Font:** Geist (400 / 500 / 600) for everything; titles use the same font as the body. **Data:** Geist Mono for file paths, dates, task IDs, commit messages and keyboard hints. Counts and percentages use `tabular-nums`.

**Thai fallback: Prompt** (400 / 500 / 600). Geist has no Thai letters, so every font stack lists Prompt right after Geist / Geist Mono: `'Geist', 'Prompt', sans-serif`. English and numbers stay in Geist; only Thai characters use Prompt. Without it, Windows falls back to Tahoma, which doesn't match. In the app, include the Prompt font files with the app so Thai works offline.

### Hierarchy
- `page-title` 22px/600: the greeting or a page header, one per page.
- `stat-number` 26px/500: the big % on the focus card and the milestone card.
- `card-title` 13px/600: every card's heading ("Tasks completed", "Your projects").
- `body` 13px: rows, list items, buttons.
- `meta` 12px: secondary lines, tab labels.
- `caption` 11px: captions under numbers, timestamps, axis labels, table headers.
- `data` 11px mono: dates, paths, IDs.

### Named Rules
**The No-Eyebrow Rule.** Headings stand alone. Never put a small label above a heading; context goes inline after it ("Next up · Roadmap list view").

## Layout

- **Window:** 32px custom title bar (drag region, Windows controls right) → 220px sidebar + main column.
- **Main column:** 48px sticky page bar (breadcrumb left; New task / Add project right), then content with 24px side padding, max width 1640px, left-aligned. It fits laptop screens (1366) and stretches on 1920+.
- **Dashboard grid** (12 columns, 12px gaps):
  1. Greeting + "You left off in …" line.
  2. Focus project card (4 cols) + chart card (8 cols); stacked below 1180px. (v4 removed the row of 4 stat cards.)
  3. "Your projects" card with 4 folder cards (2 per row below 1280px).
  4. Recent activity (8 cols) + Due soon (4 cols).
- **Spacing:** 4 / 8 / 12 / 16 / 24. Card padding 16px; gaps inside cards 6–12px.
- **Nesting:** cards may hold list-row pills and folder cards (the user chose this card-in-card look). Never go deeper than two levels.

## Elevation & Depth

Flat. Depth comes from surface steps (`background` → `card` → `muted`) and 1px borders, not shadows. Folder cards sit on `background` inside a `card` so they read as a different level. The only light effects are the horizon line's tip flare and the chart's eclipse fill. Floating panels (menus, popovers) may use one soft neutral shadow: `0 12px 32px rgba(0,0,0,.5)`.

## Shapes

- `rounded.xs` 4px: keyboard hints, segmented-tab inner buttons.
- `rounded.sm` 6px: buttons, nav items, inputs, list-row pills.
- `rounded.md` 8px: icon tiles, sidebar workspace button, Claude Code status card.
- `rounded.lg` 12px: cards, the highlight card, folder cards.
- `rounded.full`: status dots, the live pulse, small badges (`+38%`, "Live").
- Status glyphs are 14px circles: hollow for todo, half-filled gold for in progress, filled grey for done.

## Components

### Buttons
- **Primary (sunset):** 32px high, horizontal orange → red gradient, white 13px/500 text, optional leading 16px icon. Hover is slightly brighter. Use it once per screen, e.g. "Work on this in VS Code".
- **Outline:** 1px `border`, transparent fill, `muted` on hover. Secondary actions (Open, New task, Add project).
- **Ghost:** no border, `muted-foreground` text that turns `foreground` on a `muted` hover. Tertiary actions (the "Claude" button on folder cards).

### Stat card
Not on the Dashboard since v4; kept here in case another page needs one. A `card` split in two: on the left a label (13px muted), a `stat-number`, and an optional small badge or coloured note, with a caption underneath. On the right, a 76px column behind a 1px divider holding a 40px icon tile (`muted` fill, `border-strong` outline, 20px icon). The **highlight** variant uses the sunset-card gradient, white text, and white/15% for the badge, divider and icon tile.

### Focus project card
Folder icon tile, project name, milestone · due · days left, and a "Live" pill when Claude is working. Then the `stat-number` %, "9 of 21 tasks", the **horizon line**, date labels, and "About N tasks behind/ahead of pace". Then two list-row pills (the task Claude is on, the next task), then Open (outline) + Work on this in VS Code (outline too, since v3).

### Horizon line (signature)
- 1px `border-strong` track; 3px fill in the eclipse gradient up to % done.
- A 7px core dot at the tip with a horizontal flare (radial core → gold → ember).
- A dashed `muted-foreground` notch at today's position in the milestone timeline.
- **One 6px tick per week** of the milestone (not per task; that was too dense). Weeks already passed are brighter (core at 40%).
- Mono labels under it: start date, "today" under the notch, due date.
- The fill grows in once on page load (1.1s, expo-out). With reduced motion it renders static.

### Chart (Tasks completed)
- A card with title, caption ("129 tasks across all projects in 13 weeks"), a legend (Claude solid line, You dashed line) and a range button.
- **Lines:** straight segments between weekly points with slightly rounded corners (7px radius). Claude is a 2px `ember` line; You is a 1.5px `muted-foreground` line dashed 4/4.
- **Fill:** only under Claude's line, a vertical eclipse ramp: gold 30% → ember 38% → crimson 32% → wine 18% → transparent.
- **Axes:** y gridlines in `border` at 0/4/8/12 with mono 11px labels; x labels every other week in 11px `subtle`. The last point is labelled "This wk".
- **Hover:** a dotted vertical guide, ringed dots on both lines, and a small tooltip ("Week of Oct 20 · Claude 7 · You 4"). When not hovering it shows this week.

### Project folder card
Sits on `background` inside the "Your projects" card. A folder drawing (inline SVG, `muted` fills, `border-strong` outlines) with a short stripe in the project's colour. To its right: the name (13px/600), a description and type (Code / Uni / Creative), and "Claude live" or the last active time. Then the milestone with a 3px neutral meter and %, and two buttons: Open (outline) and Claude (ghost).

### List-row pills
Rows in Recent activity, Due soon and the focus card are `muted` pills (6px radius, 8px × 10px padding) with 6px gaps, not hairline-divided rows. Recent activity uses a 4-column grid (what happened · project · by · when) with a caption-size header aligned to the pill padding. Due soon rows lead with a date block (mono month above a 13px/600 day; ember when urgent).

### Navigation (sidebar)
- A workspace button at the top (logo, "Horizon", mono version).
- Search with a `Ctrl K` hint.
- Dashboard / My tasks / Activity. The active item has a `muted` fill and a 1px border.
- **Projects:** a coloured folder icon (project colour, 25% fill), the name, and an open-task count, a live pulse, or "Paused". Then "Add project".
- At the bottom, a Claude Code status card (connected · hooks on in N projects) and Settings.

### Segmented tabs
A 1px-bordered group; the selected tab has a `muted` fill. Counts sit inside the tab in `subtle`.

### Live pulse
An 8px ember dot with one expanding ring (2s loop). It appears only where a Claude session is running.

## Do's and Don'ts

### Do:
- Do keep the ground near-black and the cards flat, with 1px borders and 12px corners.
- Do keep the screen compact: 13px body, 12px gaps, 16px card padding.
- Do use at most one sunset highlight card and one sunset button per screen, with white text.
- Do keep the eclipse gradient for the horizon line and the chart fill under Claude's line.
- Do give every colour a job: ember = Claude/live/urgent, gold = in progress, palette colours = project identity.
- Do use Geist for everything and Geist Mono only for data, with Prompt as the Thai fallback in every font stack.
- Do theme browser defaults: selection, scrollbars, focus rings.

### Don't:
- Don't use glass, blur, backdrop-filter or glowing shadows (the horizon tip flare is the one exception).
- Don't put gradients on text, and don't use coloured side stripes on cards or rows.
- Don't add a second highlight card or primary button to a screen.
- Don't draw a tick per task on the horizon line. Weekly ticks only.
- Don't nest cards more than two levels deep.
- Don't put eyebrow labels above headings.
