---
version: 1
slug: "src-web-src-app-tsx"
primary_target: "src/web/src/App.tsx"
related_targets: ["src/web/src/App.css"]
---

# AutoVerify console shell + all tabs

Scope: whole authenticated console (shell, 17 tabs via shared tokens/components) plus login. Mode: Operate. Audience: QA/process engineers at office desktops, long dense sessions. Constraints: no web fonts, fixed verdict colours, keep all behaviour and copy.

## Direction contract

THESIS: The console is an inspection room: ink-on-white surfaces with no hue of their own, so the only colour on any screen is a verdict; it refuses the category default of a navy sidebar plus Tailwind blue.

OWN-WORLD: Material 3 grammar in monochrome. Neutrals = stainless steel (cool grey, hue ~262, low chroma); surfaces = white stepped by M3 surface-container levels; primary = ink (#0c0f16) for filled buttons, focus, tab ink and avatar; nav pill and tonal buttons on neutral-90; AV mark = ink square with white letters; sign-in = dark graphite inspection room with a steel wafer map whose flagged dies wear verdict colours. Yellow/amber is not a brand colour (user decision 2026-12-08).

STORY: Engineers land on a quiet workspace, see leakage and alerts first, move between sections without losing place, and every switch reads as passing through an airlock, not a page reload.

FIRST VIEWPORT: Left: 264px M3 navigation drawer on surface-container-low, AV mark in ink, four destinations with pill indicator and leakage badge. Top: page title (22px) with section description beneath, user chip right. Below: primary tabs with sliding ink. Content on surface; primary actions top-right of each panel.

FORM: Inspection Room (was Yellow Room; recoloured monochrome at user request), position 6 of 7 on the grounded list, seed key 5d3388ba (degraded roll, no challengers). Signature interaction: airlock shared-axis page transitions via View Transitions; nav pill and tab ink morph between items.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
