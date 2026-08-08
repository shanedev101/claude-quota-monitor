/**
 * Usage aggregator - main data retrieval and aggregation layer.
 *
 * Author: shanedev101
 *
 * Scans the local Claude Code session logs directory (`~/.claude/projects/`)
 * and aggregates token usage statistics using rolling 5-hour and 7-day windows.
 *
 * Part of `core/` - has no `vscode` import (directly or transitively), so
 * every platform CLI under `platforms/` can reuse this exact aggregation
 * logic outside the VSCode extension host, where the `vscode` module doesn't
 * exist. Callers must inject an API client (see `UsageApiClientLike`) - the
 * VSCode extension passes its `ClaudeApiClient` singleton (constructed in
 * `vscode/extension.ts`, which does import `vscode`), and each platform CLI
 * passes its own `UsageApiCore` instance.
 */

import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';
import { UsageInfo, ModelTokenUsage, ClaudeApiUsageResponse } from '../models/usage.js';
import { parseSessionLog, findSessionLogs, filterRecentLogs, ParsedUsage } from './logParser.js';

/**
 * Minimal shape `fetchUsage` needs from an API client. Both `ClaudeApiClient`
 * (VSCode-facing) and `UsageApiCore` (standalone, no `vscode` dep) satisfy this.
 */
export interface UsageApiClientLike {
  fetchUsageLimits(): Promise<ClaudeApiUsageResponse | null>;
  isLastFetchOk(): boolean;
}

/** Get the Claude config directory path. */
function getClaudeDir(): string {
  return `${os.homedir()}/.claude`;
}

/** Read the active model configured in ~/.claude/settings.json */
function getActiveModel(claudeDir: string): string {
  try {
    const settingsPath = path.join(claudeDir, 'settings.json');
    if (fs.existsSync(settingsPath)) {
      const content = fs.readFileSync(settingsPath, 'utf-8');
      const parsed = JSON.parse(content);
      if (parsed.model) {
        const rawModel = String(parsed.model).toLowerCase();
        if (rawModel.includes('opus')) {
          return 'Opus';
        }
        if (rawModel.includes('haiku')) {
          return 'Haiku';
        }
        if (rawModel.includes('fable')) {
          return 'Fable';
        }
        if (rawModel.includes('sonnet')) {
          return 'Sonnet';
        }
        return parsed.model.replace(/^claude-/, '').split('[')[0];
      }
    }
  } catch {
    // Ignore error and fallback
  }
  return 'Sonnet';
}

/** Get the start of rolling 5-hour window. */
function getStartOf5HoursAgo(): Date {
  const now = new Date();
  return new Date(now.getTime() - 5 * 60 * 60 * 1000);
}

/** Get the start of rolling 7-day window. */
function getStartOf7DaysAgo(): Date {
  const now = new Date();
  return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
}

/** Convert model breakdown Map to array. */
function modelsToArray(map: Map<string, ModelTokenUsage>): ModelTokenUsage[] {
  return Array.from(map.values()).sort((a, b) => b.outputTokens - a.outputTokens);
}

/**
 * Fetch current usage by parsing local session logs.
 *
 * This scans all JSONL files in ~/.claude/projects/ and aggregates
 * token usage for the current day and current week.
 */
export async function fetchUsage(client: UsageApiClientLike): Promise<UsageInfo> {
  const claudeDir = getClaudeDir();
  const start5h = getStartOf5HoursAgo();
  const start7d = getStartOf7DaysAgo();

  // Discover all log files
  const allLogs = findSessionLogs(claudeDir);

  // Pre-filter: only parse files modified since start of rolling 7 days
  const recentLogs = filterRecentLogs(allLogs, start7d);

  // Parse session usage (rolling 5 hours)
  let sessionUsage: ParsedUsage = {
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCacheReadTokens: 0,
    totalCacheWriteTokens: 0,
    modelBreakdown: new Map(),
  };

  let weeklyUsage: ParsedUsage = {
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCacheReadTokens: 0,
    totalCacheWriteTokens: 0,
    modelBreakdown: new Map(),
  };

  for (const logFile of recentLogs) {
    try {
      // Parse for session data (rolling 5 hours)
      sessionUsage = await parseSessionLog(logFile, start5h, sessionUsage);
      // Parse for weekly data (rolling 7 days)
      weeklyUsage = await parseSessionLog(logFile, start7d, weeklyUsage);
    } catch (err) {
      console.error(`[Claude Quota Monitor] Error parsing ${logFile}:`, err);
    }
  }

  // Total tokens (output tokens are the primary cost driver and usage metric)
  const sessionTotalTokens = sessionUsage.totalOutputTokens;
  const weeklyTotalTokens = weeklyUsage.totalOutputTokens;

  const activeModel = getActiveModel(claudeDir);

  // Try to fetch from the official OAuth usage API
  const nowMs = Date.now();
  const apiLimits = await client.fetchUsageLimits();
  const apiOk = client.isLastFetchOk();

  let sessionPercent: number | null = null;
  let weeklyPercent: number | null = null;
  let sessionResetMs: number | undefined;
  let weeklyResetMs: number | undefined;

  if (apiLimits) {
    sessionPercent = apiLimits.five_hour?.utilization ?? null;
    weeklyPercent = apiLimits.seven_day?.utilization ?? null;

    if (apiLimits.five_hour?.resets_at) {
      const resetTime = new Date(apiLimits.five_hour.resets_at).getTime();
      sessionResetMs = Math.max(0, resetTime - nowMs);
    }

    if (apiLimits.seven_day?.resets_at) {
      const resetTime = new Date(apiLimits.seven_day.resets_at).getTime();
      weeklyResetMs = Math.max(0, resetTime - nowMs);
    }
  } else {
    // If API fails, we still provide the token counts from logs,
    // but we can't accurately provide reset timers or percentages.
    sessionResetMs = sessionUsage.oldestEntryTimestamp
      ? Math.max(0, sessionUsage.oldestEntryTimestamp.getTime() + 5 * 60 * 60 * 1000 - nowMs)
      : undefined;
    weeklyResetMs = weeklyUsage.oldestEntryTimestamp
      ? Math.max(0, weeklyUsage.oldestEntryTimestamp.getTime() + 7 * 24 * 60 * 60 * 1000 - nowMs)
      : undefined;
  }

  return {
    sessionPercent,
    weeklyPercent,
    sessionTokens: sessionTotalTokens,
    weeklyTokens: weeklyTotalTokens,
    sessionModels: modelsToArray(sessionUsage.modelBreakdown),
    updatedAt: new Date(),
    activeModel,
    sessionResetMs,
    weeklyResetMs,
    apiOk,
  };
}
