import type { BalanceResponse } from "./types.js";
import { getConfig, getProvider } from "./config.js";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CACHE_FILE = join(homedir(), ".claude", "plugins", "deepseek-hud", ".balance-cache.json");

let cachedBalance: BalanceResponse | null = null;
let lastFetchTime = 0;
let lastAttemptTime = 0;
let fetchInFlight: Promise<void> | null = null;

// Track stdin to detect active conversation
let lastStdinHash = "";
let activeSince = 0; // timestamp when conversation became active
let wasActive = false;

function readFileCache(): BalanceResponse | null {
  try {
    if (existsSync(CACHE_FILE)) {
      const raw = readFileSync(CACHE_FILE, "utf-8");
      const data = JSON.parse(raw);
      // File cache valid for 2 hours — long enough to span sessions
      if (data._ts && Date.now() - data._ts < 2 * 60 * 60 * 1000) {
        delete data._ts;
        return data as BalanceResponse;
      }
    }
  } catch {}
  return null;
}

function writeFileCache(balance: BalanceResponse): void {
  try {
    const dir = join(homedir(), ".claude", "plugins", "deepseek-hud");
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(CACHE_FILE, JSON.stringify({ ...balance, _ts: Date.now() }));
  } catch {}
}

// Restore from file cache on startup
const fileCache = readFileCache();
if (fileCache && fileCache.is_available) {
  cachedBalance = fileCache;
  lastFetchTime = Date.now();
}

/**
 * Fetch balance from DeepSeek API.
 */
async function doFetch(): Promise<void> {
  try {
    if (getProvider() === "glm") return; // GLM coding plan — no DeepSeek balance to query
    const { apiKey, balanceApiBase } = getConfig();
    if (!apiKey) {
      console.error("[deepseek-hud] No API key found. Set DEEPSEEK_API_KEY or ANTHROPIC_AUTH_TOKEN.");
      return;
    }

    const url = `${balanceApiBase ?? "https://api.deepseek.com"}/user/balance`;
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
    });

    if (res.ok) {
      const fresh = (await res.json()) as BalanceResponse;
      cachedBalance = fresh;
      lastFetchTime = Date.now();
      writeFileCache(fresh);
    } else {
      console.error(`[deepseek-hud] Balance API returned ${res.status}: ${res.statusText}`);
    }
  } catch (err) {
    console.error("[deepseek-hud] Balance fetch failed:", (err as Error).message);
  } finally {
    lastAttemptTime = Date.now();
    fetchInFlight = null;
  }
}

function fetchBalance(): Promise<void> {
  if (fetchInFlight) return fetchInFlight;
  fetchInFlight = doFetch();
  return fetchInFlight;
}

/**
 * Called by index.ts on startup BEFORE stdin processing begins.
 * If we already have a cached balance (file or memory), resolve immediately.
 * Otherwise, fetch once so the HUD shows a real balance from the first render.
 */
export async function prefetchBalance(): Promise<void> {
  if (cachedBalance && cachedBalance.is_available) {
    // Already have valid balance from file cache — no need to fetch
    return;
  }
  // No valid cache — fetch now so the HUD shows a real number from line 1
  await fetchBalance();
}

/**
 * Called by index.ts on every stdin line.
 *
 * `ctxHasData` is true when context_window has actual token usage.
 *
 * Refresh strategy:
 * - During active conversation: refresh when cache is stale (default TTL 60s)
 * - When idle: don't refresh (rely on the balance we already have from startup)
 * - After failure: retry after 5 min idle, or on next active conversation
 */
export function getCachedBalance(stdinRaw: string, ctxHasData: boolean): BalanceResponse | null {
  const now = Date.now();

  // ── Activity detection ──────────────────────────────────────────
  const currentHash = stdinRaw;

  if (currentHash !== lastStdinHash) {
    if (!wasActive) {
      activeSince = now;
      wasActive = true;
    }
  }

  // After 10 seconds of no stdin changes, consider idle
  if (wasActive && now - activeSince > 10_000) {
    wasActive = false;
  }

  lastStdinHash = currentHash;

  // ── Refresh decision ────────────────────────────────────────────
  const isConversationActive = ctxHasData && wasActive;

  const { balanceCacheTtl } = getConfig();
  const ttlMs = (balanceCacheTtl ?? 60) * 1000;

  const isStale = cachedBalance && now - lastFetchTime > ttlMs;
  const shouldRetry = !cachedBalance && now - lastAttemptTime > ttlMs;

  if (isConversationActive && (isStale || shouldRetry)) {
    fetchBalance();
  }

  // Retry after failure even when idle, at a much longer interval (5 min)
  if (!cachedBalance && !isConversationActive && now - lastAttemptTime > 5 * 60 * 1000) {
    fetchBalance();
  }

  return cachedBalance;
}

/** Format balance to a short display string */
export function formatBalance(balance: BalanceResponse | null): string {
  if (
    !balance ||
    !balance.is_available ||
    !balance.balance_infos?.length
  ) {
    return "N/A";
  }

  const info = balance.balance_infos[0];
  const amount = parseFloat(info.total_balance);
  const prefix = info.currency === "CNY" ? "¥" : "$";

  return amount >= 1
    ? `${prefix}${amount.toFixed(2)}`
    : `${prefix}${amount.toFixed(2)}`;
}
