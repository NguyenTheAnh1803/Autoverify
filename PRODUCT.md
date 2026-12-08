# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

QA and process engineers working at office desktops and laptops. They spend long sessions in dense tables, SPC charts, defect thumbnails and classifier rules, deciding whether AOI (automated optical inspection) verdicts are overkill (false NG) or leakage (escaped real defects). Confirmed by the user, 2026-12-08.

## Product Purpose

AutoVerify is an operational verification console for AOI defect inspection. It imports ID lists, runs verification scans against production databases, reconciles operator (OP) review decisions, and lets engineers investigate overkill and leakage with feature trends, SPC early warnings, and an AI verification server. Success: engineers find and contain leakage fast and cut overkill without raising escape risk.

## Positioning

Combines rule-based classifier scripts, deep-learning verdicts and operator decisions in one hybrid decision cascade, with zero-leakage safety checks before any rule change ships.

## Operating Context

- Sections: Dashboard (live KPIs and alerts); Operations (Overkill Operations, OP Reconciliation, Leakage Operations, Scan Executions, Verification History); Products & Analysis (Products & Defects, Overkill Analysis, Feature Trends); Configuration & Data (Classifier Rules & Scripts, Connections & Sources, AI Verification, Query Profiles, Object Storage, Audit & Health).
- Hash routing `#/<section>/<tab>`; opened tabs stay mounted so filters and data survive switching.
- Data comes from MariaDB, SeaweedFS object storage (defect images) and a Master AI server.

## Capabilities and Constraints

- React 19 + Vite + TypeScript, ECharts for charts, TanStack Table. No UI component library.
- The deployed UI must not download web fonts (system font stack only).
- Verdict vocabulary is fixed and colour-coded: OK, NG, Real, Overkill, Leakage, N/A, Info (CSS tokens mirrored in `src/web/src/lib/status.ts` for charts).
- Interface language is English.

## Brand Commitments

- Name: AutoVerify, "AV" monogram.
- Design system: Material 3 chosen by the user as the foundation (tonal surfaces, navigation rail/drawer, state layers, motion system), customised to AutoVerify rather than default M3 purple.
- Colour: monochrome (ink black and white on cool steel greys). The user rejected yellow/amber as a brand colour on 2026-12-08 and wants the UI to read as strict and precise; verdict colours are the only hues.

## Evidence on Hand

Live data only through the running API; no screenshots, customers or benchmarks exist in the repo. Do not fabricate metrics.

## Product Principles

1. Leakage is never hidden: escape risk is the loudest signal on any screen.
2. Density serves expertise: show more data per screen, not more chrome.
3. State survives navigation: switching pages never loses work.
4. Every verdict colour means the same thing everywhere.

## Accessibility & Inclusion

Keyboard-operable tabs (WAI-ARIA), skip link, visible focus rings, 12px text floor, 4.5:1 contrast for text; reduced-motion path for all motion.
