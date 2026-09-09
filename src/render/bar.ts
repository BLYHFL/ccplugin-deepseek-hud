// ── ANSI color helpers ────────────────────────────────────────────

export const COLOR = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  gray: "\x1b[90m",
  brightYellow: "\x1b[93m",
  brightRed: "\x1b[91m",
  brightCyan: "\x1b[96m",
  brightGreen: "\x1b[92m",
} as const;

const FULL = "█";
const EMPTY = "░";
const BAR_WIDTH = 10;

/** Pick a color for the context percentage text */
function ctxTextColor(pct: number): string {
  if (pct >= 85) return COLOR.brightRed;
  if (pct >= 70) return COLOR.brightYellow;
  return COLOR.green;
}

/** Pick a color for the context bar blocks */
function ctxBarColor(pct: number): string {
  if (pct >= 85) return COLOR.red;
  if (pct >= 70) return COLOR.yellow;
  return COLOR.green;
}

/**
 * Render a progress bar with label.
 *
 * ```
 * Context ██████░░░░ 45%
 * ```
 */
export function renderContextBar(percent: number | null): string {
  if (percent == null) {
    return `${COLOR.gray}▬▬▬▬▬▬▬▬▬▬ N/A${COLOR.reset}`;
  }

  const pct = Math.min(100, Math.max(0, percent));
  const filled = Math.round((pct / 100) * BAR_WIDTH);
  const empty = BAR_WIDTH - filled;

  const barColor = ctxBarColor(pct);
  const txtColor = ctxTextColor(pct);

  const bar = `${barColor}${FULL.repeat(filled)}${EMPTY.repeat(empty)}${COLOR.reset}`;
  const label = `${txtColor}${pct}%${COLOR.reset}`;

  return `${bar} ${label}`;
}

/** Pick a color for a quota usage percentage (used harder → hotter color) */
function quotaTextColor(pct: number): string {
  if (pct >= 85) return COLOR.brightRed;
  if (pct >= 70) return COLOR.brightYellow;
  return COLOR.green;
}

/**
 * Render one quota segment: `5h: 1% ⓘ4h56m`
 * (matches cc-switch's coding-plan display style)
 */
export function renderQuotaWindow(
  label: string,
  percentage: number | null,
  resetInMs: number | null,
): string {
  if (percentage == null) return "";
  const pct = Math.min(100, Math.max(0, Math.round(percentage)));
  const color = quotaTextColor(pct);
  const reset = resetInMs != null ? ` ${COLOR.gray}ⓘ${formatCountdown(resetInMs)}${COLOR.reset}` : "";
  return `${COLOR.dim}${label}:${COLOR.reset} ${color}${pct}%${COLOR.reset}${reset}`;
}

/** ms → "4h56m" / "23h8m" / "45m" / "<1m" */
export function formatCountdown(ms: number): string {
  if (ms <= 0) return "now";
  const totalMin = Math.floor(ms / 60_000);
  if (totalMin < 1) return "<1m";
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}m`;
}
