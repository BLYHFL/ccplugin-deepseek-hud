import { COLOR, renderContextBar, renderQuotaWindow } from "./bar.js";
import type { StdinData, BalanceResponse, ZhipuQuotaResponse } from "../types.js";
import { getModelName, getDirectory, getContextPercent, formatContextSize } from "../stdin.js";
import { formatBalance } from "../balance.js";
import { findWindow } from "../zhipu.js";
import { getConfig, getProvider, resolveRawModelName, parseContextFromModelName } from "../config.js";

const SEP = ` ${COLOR.gray}│${COLOR.reset} `;

// ── Line 1: model + directory ────────────────────────────────────

export function line1(data: StdinData): string {
  const cfg = getConfig();
  const dir = getDirectory(data.cwd, cfg.pathLevels ?? 2);

  const parts: string[] = [];

  if (cfg.showModel !== false) {
    const model = getModelName(data); // cascades: stdin → env → settings → config → "?"
    parts.push(`${COLOR.bold}[${model}]${COLOR.reset}`);
  }

  parts.push(`${COLOR.brightCyan}${dir}${COLOR.reset}`);

  return parts.join(SEP);
}

// ── Line 2: context bar + balance ─────────────────────────────────

export function line2(
  data: StdinData,
  balance: BalanceResponse | null,
  quota: ZhipuQuotaResponse | null = null,
): string {
  const cfg = getConfig();
  const ctxPct = getContextPercent(data);

  // Context size: prefer stdin, fall back to parsing model name [1m]/[256k]
  const stdinSize = data.context_window?.context_window_size;
  const rawModel = resolveRawModelName();
  const fromModel = parseContextFromModelName(rawModel);
  const ctxTokens = stdinSize || fromModel || undefined;
  const ctxSize = formatContextSize(ctxTokens);

  const parts: string[] = [];

  // Context bar with size
  const ctxLabel = `${COLOR.dim}ctx${COLOR.reset}`;
  const barStr = renderContextBar(ctxPct);
  const sizeStr = ctxSize ? ` ${COLOR.dim}${ctxSize}${COLOR.reset}` : "";
  parts.push(`${ctxLabel} ${barStr}${sizeStr}`);

  // GLM coding-plan quota (5h / 7d windows), cc-switch style
  if (cfg.showQuota !== false && getProvider() === "glm") {
    const now = Date.now();
    const five = findWindow(quota, 3);
    const seven = findWindow(quota, 6);
    const fiveStr = renderQuotaWindow(
      "5h",
      five ? five.percentage : null,
      five ? five.nextResetTime - now : null,
    );
    const sevenStr = renderQuotaWindow(
      "7d",
      seven ? seven.percentage : null,
      seven ? seven.nextResetTime - now : null,
    );
    if (fiveStr) parts.push(fiveStr);
    if (sevenStr) parts.push(sevenStr);
  }

  // Balance (DeepSeek only — GLM coding plans don't expose a pay-as-you-go balance)
  if (cfg.showBalance !== false && getProvider() !== "glm") {
    const bal = formatBalance(balance);
    const useColor =
      balance?.is_available && bal !== "N/A" ? COLOR.green : COLOR.gray;
    const balLabel = `${COLOR.dim}bal${COLOR.reset}`;
    parts.push(`${balLabel} ${useColor}${bal}${COLOR.reset}`);
  }

  return parts.join(SEP);
}
