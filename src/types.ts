/**
 * Raw data from Claude Code stdin JSON payload.
 * Only the fields we need for the HUD.
 */
export interface StdinData {
  cwd?: string;
  model?: {
    id?: string;
    display_name?: string;
  };
  context_window?: {
    context_window_size?: number;
    current_usage?: {
      input_tokens?: number;
      output_tokens?: number;
      cache_creation_input_tokens?: number;
      cache_read_input_tokens?: number;
    } | null;
    used_percentage?: number | null;
    remaining_percentage?: number | null;
  } | null;
}

/** Single balance entry from DeepSeek API */
export interface BalanceInfo {
  currency: string;
  total_balance: string;
  granted_balance: string;
  topped_up_balance: string;
}

/** DeepSeek /user/balance response */
export interface BalanceResponse {
  is_available: boolean;
  balance_infos: BalanceInfo[];
}

/** User-facing HUD configuration */
export interface HudConfig {
  apiKey?: string;
  /** How often to refresh balance (seconds), default 60 */
  balanceCacheTtl?: number;
  /** Directory path depth (1-3), default 2 */
  pathLevels?: number;
  /** Show model name bracket, default true */
  showModel?: boolean;
  /** Show balance info, default true */
  showBalance?: boolean;
  /** Balance API base URL, default https://api.deepseek.com */
  balanceApiBase?: string;
  /** Override model name when stdin doesn't provide one */
  modelName?: string;
}
