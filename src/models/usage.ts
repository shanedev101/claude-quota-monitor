/**
 * Data models for Claude Quota Monitor usage tracking.
 *
 * Author: shanedev101
 *
 * Defines TypeScript interfaces representing parsed log entries, token usage breakdown,
 * and aggregated usage stats for Session (5hr) and Weekly (7 day) rolling windows.
 */

/** Token usage breakdown for a single model. */
export interface ModelTokenUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadInputTokens: number;
  cacheCreationInputTokens: number;
}

export interface UsageInfo {
  /** Percentage of rolling 5-hour session quota used (0–100). null if API call failed. */
  sessionPercent: number | null;
  /** Percentage of weekly quota used (0–100). null if API call failed. */
  weeklyPercent: number | null;
  /** Total output tokens used in current rolling 5-hour session window. */
  sessionTokens: number;
  /** Total output tokens used this week. */
  weeklyTokens: number;
  /** Per-model breakdown for session. */
  sessionModels: ModelTokenUsage[];
  /** When this data was last computed. */
  updatedAt: Date;
  /** Currently selected model in Claude settings. */
  activeModel?: string;
  /** Estimated time remaining in ms until oldest session entry ages out. */
  sessionResetMs?: number;
  /** Estimated time remaining in ms until oldest weekly entry ages out. */
  weeklyResetMs?: number;
  /** Whether the last call to the Anthropic usage API returned 200. False on 429/other errors. */
  apiOk: boolean;
}

/** A single parsed message from a Claude JSONL session log. */
export interface SessionLogEntry {
  type: string;
  message?: {
    role: string;
    content?: unknown;
    usage?: {
      input_tokens?: number;
      output_tokens?: number;
      cache_read_input_tokens?: number;
      cache_creation_input_tokens?: number;
    };
    model?: string;
  };
  costUSD?: number;
  duration?: number;
  timestamp?: string;
  uuid?: string;
}

export interface ClaudeCredentials {
  claudeAiOauth: {
    accessToken: string;
    refreshToken: string;
    expiresAt: number;
  };
}

export interface ClaudeUsageLimit {
  utilization: number;
  resets_at: string;
}

export interface ClaudeApiUsageResponse {
  five_hour?: ClaudeUsageLimit;
  seven_day?: ClaudeUsageLimit;
  seven_day_opus?: ClaudeUsageLimit;
}
