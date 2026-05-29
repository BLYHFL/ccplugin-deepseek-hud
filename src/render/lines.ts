import { COLOR, renderContextBar } from "./bar.js";
import type { StdinData, BalanceResponse } from "../types.js";
import { getModelName, getDirectory, getContextPercent } from "../stdin.js";
import { formatBalance } from "../balance.js";
import { getConfig } from "../config.js";

const SEP = ` ${COLOR.gray}│${COLOR.reset} `;

// ── Line 1: model + directory ────────────────────────────────────

export function line1(data: StdinData): string {
  const cfg = getConfig();
  const dir = getDirectory(data.cwd, cfg.pathLevels ?? 2);

  const parts: string[] = [];

  if (cfg.showModel !== false) {
    const model = getModelName(data);
    parts.push(`${COLOR.bold}[${model}]${COLOR.reset}`);
  }

  parts.push(`${COLOR.brightCyan}${dir}${COLOR.reset}`);

  return parts.join(SEP);
}

// ── Line 2: context bar + balance ─────────────────────────────────

export function line2(
  data: StdinData,
  balance: BalanceResponse | null,
): string {
  const cfg = getConfig();
  const ctxPct = getContextPercent(data);

  const parts: string[] = [];

  // Context bar
  const ctxLabel = `${COLOR.dim}ctx${COLOR.reset}`;
  parts.push(`${ctxLabel} ${renderContextBar(ctxPct)}`);

  // Balance
  if (cfg.showBalance !== false) {
    const bal = formatBalance(balance);
    const useColor =
      balance?.is_available && bal !== "N/A" ? COLOR.green : COLOR.gray;
    const balLabel = `${COLOR.dim}bal${COLOR.reset}`;
    parts.push(`${balLabel} ${useColor}${bal}${COLOR.reset}`);
  }

  return parts.join(SEP);
}
