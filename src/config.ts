import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { HudConfig } from "./types.js";

const CONFIG_PATH = join(
  homedir(),
  ".claude",
  "plugins",
  "deepseek-hud",
  "config.json",
);

const DEFAULTS: HudConfig = {
  balanceCacheTtl: 60,
  pathLevels: 2,
  showModel: true,
  showBalance: true,
  balanceApiBase: "https://api.deepseek.com",
  showQuota: true,
  quotaCacheTtl: 120,
  quotaApiBase: "https://open.bigmodel.cn",
};

function getApiKeyFromEnv(): string | undefined {
  return process.env.DEEPSEEK_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN;
}

/**
 * Detect which provider the current session is talking to.
 * Priority: config.json `provider` → ANTHROPIC_BASE_URL → default "deepseek".
 * GLM routing (cc-switch / Zhipu coding plan) points ANTHROPIC_BASE_URL at
 * open.bigmodel.cn or api.z.ai.
 */
export function getProvider(): "deepseek" | "glm" {
  const cfg = loadFileConfig();
  if (cfg.provider === "glm" || cfg.provider === "deepseek") return cfg.provider;

  const base = process.env.ANTHROPIC_BASE_URL ?? "";
  if (/bigmodel\.cn|z\.ai/i.test(base)) return "glm";
  return "deepseek";
}

/** GLM API key: config override → ANTHROPIC_AUTH_TOKEN (Zhipu's Anthropic-compat endpoint uses it) */
export function getGlmApiKey(): string | undefined {
  return loadFileConfig().glmApiKey ?? process.env.ANTHROPIC_AUTH_TOKEN;
}

function loadFileConfig(): Partial<HudConfig> {
  try {
    if (existsSync(CONFIG_PATH)) {
      return JSON.parse(readFileSync(CONFIG_PATH, "utf-8"));
    }
  } catch {
    /* ignore bad config files */
  }
  return {};
}

export function getConfig(): HudConfig & { apiKey: string | undefined } {
  const fileConfig = loadFileConfig();
  return {
    ...DEFAULTS,
    ...fileConfig,
    apiKey: fileConfig.apiKey ?? getApiKeyFromEnv(),
  };
}

// ── Model name resolution ──────────────────────────────────────────

/**
 * Strip context-window suffix from model name.
 * "deepseek-v4-pro[1m]" → "deepseek-v4-pro"
 * "opus[1m]" → "opus"
 * "deepseek-chat[256k]" → "deepseek-chat"
 * "claude-sonnet-4-6" → "claude-sonnet-4-6" (no change)
 */
function stripContextSuffix(name: string): string {
  return name.replace(/\[\d+(?:\.\d+)?[km]\]/i, "").trim();
}

/**
 * Resolve model display name from environment / settings, with priority:
 * 1. config.json `modelName` override
 * 2. ANTHROPIC_MODEL env var (e.g., "deepseek-v4-pro[1m]")
 * 3. ~/.claude/settings.json `model` field
 * 4. ~/.claude/settings.json `env.ANTHROPIC_MODEL`
 * 5. stdin data (handled in getModelName in stdin.ts)
 * 6. "?"
 *
 * Context suffix [1m]/[256k] is stripped — shown separately in the HUD.
 */
export function resolveModelName(): string {
  // 1. Config override
  const cfg = getConfig();
  if (cfg.modelName) return stripContextSuffix(cfg.modelName);

  // 2. ANTHROPIC_MODEL env var (set by ccswitch / Claude Code)
  const envModel = process.env.ANTHROPIC_MODEL;
  if (envModel) return stripContextSuffix(envModel);

  // 3 & 4. Claude Code settings.json
  try {
    const settingsPath = join(homedir(), ".claude", "settings.json");
    if (existsSync(settingsPath)) {
      const settings = JSON.parse(readFileSync(settingsPath, "utf-8"));
      if (settings.model && typeof settings.model === "string") {
        return stripContextSuffix(settings.model);
      }
      if (settings.env?.ANTHROPIC_MODEL && typeof settings.env.ANTHROPIC_MODEL === "string") {
        return stripContextSuffix(settings.env.ANTHROPIC_MODEL);
      }
    }
  } catch {
    /* ignore */
  }

  return "?";
}

/**
 * Resolve the raw model name WITH context suffix, for parsing context size.
 * "deepseek-v4-pro[1m]" — the [1m] tells us the context window is 1M tokens.
 */
export function resolveRawModelName(): string {
  const cfg = getConfig();
  if (cfg.modelName) return cfg.modelName;
  const envModel = process.env.ANTHROPIC_MODEL;
  if (envModel) return envModel;
  try {
    const settingsPath = join(homedir(), ".claude", "settings.json");
    if (existsSync(settingsPath)) {
      const settings = JSON.parse(readFileSync(settingsPath, "utf-8"));
      if (settings.model && typeof settings.model === "string") return settings.model;
      if (settings.env?.ANTHROPIC_MODEL && typeof settings.env.ANTHROPIC_MODEL === "string") {
        return settings.env.ANTHROPIC_MODEL;
      }
    }
  } catch { /* ignore */ }
  return "?";
}

// ── Context window size ────────────────────────────────────────────

/**
 * Extract context window size from model name suffix like [1m], [256k].
 * Returns token count, e.g. 1048576 for "[1m]", 262144 for "[256k]".
 */
export function parseContextFromModelName(modelName: string): number | null {
  const match = modelName.match(/\[(\d+(?:\.\d+)?)([km])\]/i);
  if (!match) return null;

  const num = parseFloat(match[1]);
  const unit = match[2].toLowerCase();

  if (unit === "m") return Math.round(num * 1_000_000);
  if (unit === "k") return Math.round(num * 1_000);
  return null;
}
