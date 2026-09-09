#!/usr/bin/env node

/**
 * deepseek-hud — Claude Code statusline plugin
 *
 * Reads JSON from stdin (sent by Claude Code every ~300ms),
 * fetches DeepSeek API balance only during active conversation,
 * and writes a 2-line HUD statusline to stdout.
 *
 * Line 1: [Model]  │  directory
 * Line 2: ctx ██████░░░░ 45%  │  bal ¥40.36
 */

import { createInterface } from "node:readline";
import { appendFileSync } from "node:fs";
import { parseStdin, hasContextActivity } from "./stdin.js";
import { prefetchBalance, getCachedBalance } from "./balance.js";
import { prefetchQuota, getCachedQuota } from "./zhipu.js";
import { renderStatusline } from "./render/index.js";
import { getProvider } from "./config.js";

const DEBUG = process.env.DEEPSEEK_HUD_DEBUG === "1";
const LOG = "/tmp/deepseek-hud.log";

function log(msg: string) {
  if (!DEBUG) return;
  try {
    appendFileSync(LOG, `[${new Date().toISOString()}] ${msg}\n`);
  } catch {}
}

log(`START pid=${process.pid}`);
log(`ENV DEEPSEEK_API_KEY=${process.env.DEEPSEEK_API_KEY ? "SET" : "MISSING"}`);
log(`ENV ANTHROPIC_AUTH_TOKEN=${process.env.ANTHROPIC_AUTH_TOKEN ? "SET" : "MISSING"}`);

// Kick off balance/quota init: use file caches if available, fetch once otherwise.
// Does NOT block — returns immediately if a cache exists.
const isGlm = getProvider() === "glm";
const initBalance = isGlm ? Promise.resolve() : prefetchBalance();
const initQuota = isGlm ? prefetchQuota() : Promise.resolve();

const rl = createInterface({ input: process.stdin, terminal: false });

let pendingRenders = 0;
let stdinClosed = false;

function tryExit() {
  if (stdinClosed && pendingRenders === 0) {
    log("EXIT");
    process.exit(0);
  }
}

rl.on("line", (raw: string) => {
  const trimmed = raw.trim();
  if (!trimmed) return;

  log(`STDIN len=${trimmed.length} preview=${trimmed.slice(0, 200)}`);

  const data = parseStdin(trimmed);
  if (!data) {
    log("PARSE FAILED");
    return;
  }

  log(`PARSED model=${JSON.stringify(data.model)} cwd=${data.cwd}`);

  pendingRenders++;

  const render = async () => {
    try {
      // Wait for initial cache restoration (file cache or first fetch)
      await Promise.all([initBalance, initQuota]);

      // Detect if there's an active conversation (context_window has token usage)
      const ctxActive = hasContextActivity(data);
      log(`CTX_ACTIVE=${ctxActive} ctx=${JSON.stringify(data.context_window)}`);

      // Pass raw stdin + activity flag so balance/quota only refresh during active chat
      const balance = isGlm ? null : getCachedBalance(trimmed, ctxActive);
      const quota = isGlm ? getCachedQuota(trimmed, ctxActive) : null;
      log(`BALANCE cached=${!!balance} QUOTA success=${quota?.success}`);

      const output = renderStatusline(data, balance, quota);
      process.stdout.write(output + "\n");
    } catch (err) {
      log(`RENDER ERROR: ${(err as Error).message}`);
    } finally {
      pendingRenders--;
      tryExit();
    }
  };

  render();
});

rl.on("close", () => {
  log("STDIN CLOSED");
  stdinClosed = true;
  tryExit();
});
