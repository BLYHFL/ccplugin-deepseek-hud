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
};

function getApiKeyFromEnv(): string | undefined {
  return process.env.DEEPSEEK_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN;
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
