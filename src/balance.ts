import type { BalanceResponse } from "./types.js";
import { getConfig } from "./config.js";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CACHE_FILE = join(homedir(), ".claude", "plugins", "deepseek-hud", ".balance-cache.json");

let cachedBalance: BalanceResponse | null = null;
let lastFetchTime = 0;
let lastAttemptTime = 0;
let fetchInFlight = false;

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

// Restore from file cache on startup — NO API call
const fileCache = readFileCache();
if (fileCache && fileCache.is_available) {
  cachedBalance = fileCache;
  lastFetchTime = Date.now(); // treat as "just fetched" so we don't immediately refresh
}

/**
 * Fetch balance from DeepSeek API.
 * Only called during active conversation when cache is stale.
 */
async function fetchBalance(): Promise<void> {
  if (fetchInFlight) return;
  fetchInFlight = true;

  try {
    const { apiKey, balanceApiBase } = getConfig();
    if (!apiKey) {
      console.error("[deepseek-hud] No API key found.");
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
    fetchInFlight = false;
  }
}

/**
 * Called by index.ts on every stdin line.
 * `stdinRaw` is the trimmed raw JSON string — we compare hashes to detect activity.
 * `ctxHasData` is true when context_window has actual token usage (conversation is active).
 *
 * Balance is ONLY refreshed when:
 * 1. There is a conversation actively consuming tokens (ctxHasData === true), AND
 * 2. The stdin data is changing over time (not idle/completely static), AND
 * 3. The cached balance is older than the configured TTL.
 *
 * In all other cases (idle, no conversation, fresh cache) we return the cached value
 * without making any API call.
 */
export function getCachedBalance(stdinRaw: string, ctxHasData: boolean): BalanceResponse | null {
  const now = Date.now();

  // ── Activity detection ──────────────────────────────────────────
  // Hash the stdin so we can tell if Claude is doing something or just sitting idle.
  const currentHash = stdinRaw;

  if (currentHash !== lastStdinHash) {
    // Stdin changed — something is happening (user typed, Claude responded, etc.)
    if (!wasActive) {
      activeSince = now;
      wasActive = true;
    }
  } else {
    // Stdin unchanged for one cycle — not conclusive, could just be a slow update.
    // We require context data as a stronger signal (see below).
  }

  // After 10 seconds of no stdin changes, consider idle
  if (wasActive && now - activeSince > 10_000) {
    wasActive = false;
  }

  lastStdinHash = currentHash;

  // ── Refresh decision ────────────────────────────────────────────
  // Only refresh if conversation is actually active (tokens being consumed)
  // AND stdin is changing (not idle).
  const isConversationActive = ctxHasData && wasActive;

  const { balanceCacheTtl } = getConfig();
  const ttlMs = (balanceCacheTtl ?? 120) * 1000;

  const isStale = cachedBalance && now - lastFetchTime > ttlMs;
  const shouldRetry = !cachedBalance && now - lastAttemptTime > ttlMs;

  if (isConversationActive && (isStale || shouldRetry)) {
    fetchBalance().catch(() => {});
  }

  // Also retry after failure, even when idle, but at a much longer interval (15 min)
  if (!cachedBalance && !isConversationActive && now - lastAttemptTime > 15 * 60 * 1000) {
    fetchBalance().catch(() => {});
  }

  return cachedBalance;
}

/**
 * No API call on startup. Ever.
 * - If file cache exists → use it immediately, returns resolved promise.
 * - If no cache → returns resolved promise, balance shows N/A until
 *   the first active conversation triggers a refresh.
 */
export function prefetchBalance(): Promise<void> {
  // Never fetch on startup. Balance will be fetched on first active conversation.
  return Promise.resolve();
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
