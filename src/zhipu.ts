import type { ZhipuQuotaResponse, ZhipuQuotaLimit } from "./types.js";
import { getConfig, getGlmApiKey, getProvider } from "./config.js";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CACHE_FILE = join(homedir(), ".claude", "plugins", "deepseek-hud", ".quota-cache.json");

let cachedQuota: ZhipuQuotaResponse | null = null;
let lastFetchTime = 0;
let lastAttemptTime = 0;
let fetchInFlight: Promise<void> | null = null;

// Track stdin to detect active conversation (same scheme as balance.ts)
let lastStdinHash = "";
let activeSince = 0;
let wasActive = false;

function readFileCache(): ZhipuQuotaResponse | null {
  try {
    if (existsSync(CACHE_FILE)) {
      const raw = readFileSync(CACHE_FILE, "utf-8");
      const data = JSON.parse(raw);
      // Quota windows roll over within hours — keep file cache for 10 minutes
      if (data._ts && Date.now() - data._ts < 10 * 60 * 1000) {
        delete data._ts;
        return data as ZhipuQuotaResponse;
      }
    }
  } catch {}
  return null;
}

function writeFileCache(quota: ZhipuQuotaResponse): void {
  try {
    const dir = join(homedir(), ".claude", "plugins", "deepseek-hud");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(CACHE_FILE, JSON.stringify({ ...quota, _ts: Date.now() }));
  } catch {}
}

const fileCache = readFileCache();
if (fileCache && fileCache.success) {
  cachedQuota = fileCache;
  lastFetchTime = Date.now();
}

/**
 * Fetch coding-plan quota from Zhipu's monitoring endpoint.
 * Mirrors what cc-switch does: Authorization carries the raw API key
 * (no "Bearer" prefix).
 */
async function doFetch(): Promise<void> {
  try {
    const { quotaApiBase } = getConfig();
    const apiKey = getGlmApiKey();
    if (!apiKey) {
      console.error("[deepseek-hud] No GLM API key found. Set glmApiKey or ANTHROPIC_AUTH_TOKEN.");
      return;
    }

    const url = `${quotaApiBase ?? "https://open.bigmodel.cn"}/api/monitor/usage/quota/limit`;
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: apiKey,
        "Accept-Language": "en-US,en",
      },
    });

    if (res.ok) {
      const fresh = (await res.json()) as ZhipuQuotaResponse;
      if (fresh.success && fresh.data?.limits?.length) {
        cachedQuota = fresh;
        lastFetchTime = Date.now();
        writeFileCache(fresh);
      } else {
        console.error(`[deepseek-hud] Quota API error: ${fresh.msg ?? "unknown"}`);
      }
    } else {
      console.error(`[deepseek-hud] Quota API returned ${res.status}: ${res.statusText}`);
    }
  } catch (err) {
    console.error("[deepseek-hud] Quota fetch failed:", (err as Error).message);
  } finally {
    lastAttemptTime = Date.now();
    fetchInFlight = null;
  }
}

function fetchQuota(): Promise<void> {
  if (fetchInFlight) return fetchInFlight;
  fetchInFlight = doFetch();
  return fetchInFlight;
}

/** Called on startup — file cache if available, otherwise one blocking fetch. */
export async function prefetchQuota(): Promise<void> {
  if (getProvider() !== "glm") return;
  if (cachedQuota && cachedQuota.success) return;
  await fetchQuota();
}

/**
 * Called on every stdin line. Refresh only while a conversation is active,
 * with its own TTL (quota changes faster than balance).
 */
export function getCachedQuota(stdinRaw: string, ctxHasData: boolean): ZhipuQuotaResponse | null {
  if (getProvider() !== "glm") return null;

  const now = Date.now();

  if (stdinRaw !== lastStdinHash) {
    if (!wasActive) {
      activeSince = now;
      wasActive = true;
    }
  }
  if (wasActive && now - activeSince > 10_000) {
    wasActive = false;
  }
  lastStdinHash = stdinRaw;

  const isConversationActive = ctxHasData && wasActive;

  const { quotaCacheTtl } = getConfig();
  const ttlMs = (quotaCacheTtl ?? 120) * 1000;

  const isStale = cachedQuota && now - lastFetchTime > ttlMs;
  const shouldRetry = !cachedQuota && now - lastAttemptTime > ttlMs;

  if (isConversationActive && (isStale || shouldRetry)) {
    fetchQuota();
  }
  if (!cachedQuota && !isConversationActive && now - lastAttemptTime > 5 * 60 * 1000) {
    fetchQuota();
  }

  return cachedQuota;
}

/** unit:3 = 5-hour rolling window, unit:6 = 7-day window */
export function findWindow(quota: ZhipuQuotaResponse | null, unit: number): ZhipuQuotaLimit | null {
  if (!quota?.success || !quota.data?.limits?.length) return null;
  return quota.data.limits.find((l) => l.unit === unit) ?? null;
}
