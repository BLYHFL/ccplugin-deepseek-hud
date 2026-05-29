import type { StdinData } from "./types.js";
import { resolveModelName, parseContextFromModelName } from "./config.js";

/** Parse a single JSON line from Claude Code stdin */
export function parseStdin(raw: string): StdinData | null {
  try {
    const data = JSON.parse(raw);
    return {
      cwd: data.cwd,
      model: data.model,
      context_window: data.context_window,
    };
  } catch {
    return null;
  }
}

/** Get model display name from stdin data, with env/settings fallback */
export function getModelName(data: StdinData): string {
  const fromStdin = data.model?.display_name || data.model?.id;
  if (fromStdin) {
    // Strip context suffix [1m]/[256k] — shown separately in the HUD
    return fromStdin.replace(/\[\d+(?:\.\d+)?[km]\]/i, "").trim();
  }
  return resolveModelName();
}

/** Format context window size to human-readable: 65536→64K, 1048576→1M */
export function formatContextSize(tokens: number | undefined): string | null {
  if (!tokens || tokens <= 0) return null;
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return m === Math.floor(m) ? `${m}M` : `${m.toFixed(1)}M`;
  }
  if (tokens >= 1_000) {
    const k = tokens / 1_000;
    return `${Math.round(k)}K`;
  }
  return `${tokens}`;
}

/** Extract last N directory levels from a path */
export function getDirectory(cwd: string | undefined, levels = 2): string {
  if (!cwd) return "~";
  const parts = cwd.replace(/\/$/, "").split("/").filter(Boolean);
  return parts.slice(-levels).join("/") || parts[parts.length - 1] || "/";
}

/**
 * Detect whether there's an active conversation based on context_window data.
 * Returns true if context_window has token usage (Claude is processing),
 * false if idle or no data available.
 */
export function hasContextActivity(data: StdinData): boolean {
  const ctx = data.context_window;
  if (!ctx) return false;

  // Native percentage present → conversation is active
  if (ctx.used_percentage != null && ctx.used_percentage > 0) return true;

  // Raw token counts present → conversation is active
  const usage = ctx.current_usage;
  if (usage) {
    const total =
      (usage.input_tokens ?? 0) +
      (usage.cache_creation_input_tokens ?? 0) +
      (usage.cache_read_input_tokens ?? 0);
    if (total > 0) return true;
  }

  return false;
}

/**
 * Get context window usage as a percentage (0-100).
 * Prefers the native `used_percentage` field from Claude Code (v2.1.6+).
 * Falls back to manual token calculation.
 */
export function getContextPercent(data: StdinData): number | null {
  // Native percentage (most accurate)
  if (
    data.context_window?.used_percentage != null &&
    data.context_window.used_percentage >= 0
  ) {
    return Math.round(data.context_window.used_percentage);
  }

  // Fallback: compute from raw token counts
  const usage = data.context_window?.current_usage;
  const maxSize = data.context_window?.context_window_size;
  if (usage && maxSize && maxSize > 0) {
    const total =
      (usage.input_tokens ?? 0) +
      (usage.cache_creation_input_tokens ?? 0) +
      (usage.cache_read_input_tokens ?? 0);
    return Math.min(100, Math.round((total / maxSize) * 100));
  }

  return null;
}
