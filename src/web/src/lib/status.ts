/**
 * Inspection verdict colours: one hue per verdict, used the same way in badges, table cells, chips and charts.
 * `fill` is for dots, bars and solid badges (white text on it is ≥4.5:1); `text` is for coloured words on white;
 * `bg` / `border` are the tinted surface of a chip or callout.
 * The same values are exposed to CSS as `--status-<name>[-text|-bg|-border]` in App.css; keep the two in step.
 * Every ramp uses the same OKLCH steps (base L 0.545, text L 0.47, bg L 0.972, border L 0.885), so verdicts read as
 * one family on the monochrome UI. Leakage sits darker and is the only verdict shown as a solid chip.
 * Canvas (ECharts) cannot resolve CSS variables, which is why the hex values live here too.
 */
export const STATUS = {
  ok: { fill: '#018557', text: '#046c46', bg: '#ebfaf1', border: '#bbe5cd' },
  ng: { fill: '#ad4f44', text: '#903d33', bg: '#fef3f1', border: '#fcccc5' },
  real: { fill: '#815baa', text: '#6a488e', bg: '#f8f3ff', border: '#e1d1f7' },
  overkill: { fill: '#9d6002', text: '#804e00', bg: '#fef4e9', border: '#f2d3b3' },
  leakage: { fill: '#8f1c34', text: '#82182e', bg: '#feeff0', border: '#f9c0c3' },
  na: { fill: '#6e7075', text: '#585b5f', bg: '#f3f4f6', border: '#d7d9dd' },
  info: { fill: '#497599', text: '#375f80', bg: '#eff7fe', border: '#c7dcef' },
} as const

export type StatusName = keyof typeof STATUS

/** Tinted chip: the verdict colour as words on its pale surface, with a matching hairline. */
export function statusChip(name: StatusName) {
  return { background: `var(--status-${name}-bg)`, color: `var(--status-${name}-text)`, border: `1px solid var(--status-${name}-border)` }
}

/** Solid badge, kept for the one state on a row that has to stand out (white on the verdict colour). */
export function statusSolid(name: StatusName) {
  return { background: `var(--status-${name})`, color: '#ffffff', border: `1px solid var(--status-${name})` }
}
