import type { StdinData, BalanceResponse, ZhipuQuotaResponse } from "../types.js";
import { line1, line2 } from "./lines.js";

/**
 * Render the full 2-line HUD statusline.
 *
 * Line 1: [Model]  │  directory
 * Line 2: ctx ██████░░░░ 45%  │  bal ¥40.36          (DeepSeek)
 * Line 2: ctx ██████░░░░ 45%  │  5h: 1% ⓘ4h56m │ 7d: 29% ⓘ23h8m  (GLM)
 */
export function renderStatusline(
  data: StdinData,
  balance: BalanceResponse | null,
  quota: ZhipuQuotaResponse | null = null,
): string {
  const l1 = line1(data);
  const l2 = line2(data, balance, quota);
  return `${l1}\n${l2}`;
}
