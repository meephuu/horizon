---
version: 1
slug: "design-dashboard-html"
primary_target: "design/dashboard.html"
related_targets: []
---

# Dashboard surface brief

Scope: `design/dashboard.html`, the Horizon Dashboard (home), a static mockup to port to React + shadcn/ui. Mode: Operate.

Audience/job: the author, opening Horizon between coding sessions to (1) jump back into the last project and (2) see all projects at once. Both carry equal weight ("mix of 1, 2"). Laptop (1366–1536) and desktop (1920+) widths.

Content: synthetic sample projects, tasks and activity (no real data yet).

Constraints: SPEC.md section 5.2; PRODUCT.md brand commitments; desktop-only.

Unresolved: whether the summary line replaces the spec's 4-stat row for good (proposed here).

## Direction contract

THESIS: the Dashboard is a horizon line, the distance between where a project is and where its milestone ends. It refuses the category default of a KPI-card row over same-size project tiles.

OWN-WORLD: near-black ground (#0A090B), flat surfaces one step lighter, 1px warm-grey hairlines, text in core #FFF6EA. Project identity uses palette dots (gold, ember, crimson, wine, core). The True Eclipse gradient appears only on the horizon progress line and the one primary action. Geist UI face, Geist Mono only for paths and dates. No glass, no blur, no glow except at the horizon tip.

STORY: on opening, the user sees which project they were in, how far its milestone has come, and the exact next task, and can start Claude on it in one click. Below that, every project sits as one scannable row; due dates and recent Claude/user activity sit to the side.

FIRST VIEWPORT: 232px sidebar (logo, Dashboard, project list with color dots and a live pulse, Add project, Settings). The main column opens with a greeting, the date and one summary sentence. Then a full-width Continue band: project name, milestone, due date, and a wide horizon line with a glowing core at the progress point, then the next task row with "Work on this with Claude" (gradient) and "Open project". Below: a Projects table (about 2/3 width) beside Due soon and Recent activity (about 1/3).

FORM: brief pinned whole; the signature move is the horizon progress line, echoing the logo's line cut through the eclipse. seed: none (pinned). Pinned words: "i dont want the glassy design that much i like it to be minimal, just a some important thing on page to be gradient" / "in dark theme let use almost black bg" / True Eclipse palette in idea/design-idea/palette.png.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
