import type { StdinData, BalanceResponse } from "../types.js";
import { line1, line2 } from "./lines.js";

/**
 * Render the full 2-line HUD statusline.
 *
 * Line 1: [Model]  │  directory
 * Line 2: ctx ██████░░░░ 45%  │  bal ¥40.36
 */
export function renderStatusline(
  data: StdinData,
  balance: BalanceResponse | null,
): string {
  const l1 = line1(data);
  const l2 = line2(data, balance);
  return `${l1}\n${l2}`;
}
