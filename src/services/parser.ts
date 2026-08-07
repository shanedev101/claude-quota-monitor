/**
 * Parser for Claude Code JSONL session log files.
 *
 * Author: shanedev101
 *
 * Claude Code stores session transcripts as JSONL files in:
 *   ~/.claude/projects/<project-path>/<session-id>.jsonl
 *
 * Each line is a JSON object. We process assistant entries that contain
 * token usage data and model info to calculate the estimated offline utilization.
 */

import * as fs from 'fs';
import * as readline from 'readline';
import { ModelTokenUsage } from '../models/usage.js';

/** Aggregated usage result from parsing session logs. */
export interface ParsedUsage {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCacheReadTokens: number;
  totalCacheWriteTokens: number;
  modelBreakdown: Map<string, ModelTokenUsage>;
  oldestEntryTimestamp?: Date;
}

/** Create an empty ParsedUsage. */
function emptyUsage(): ParsedUsage {
  return {
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCacheReadTokens: 0,
    totalCacheWriteTokens: 0,
    modelBreakdown: new Map(),
  };
}

/**
 * Parse a single JSONL session file, accumulating token usage.
 *
 * @param filePath Path to the .jsonl file.
 * @param since Only count entries after this timestamp (inclusive). Null = no filter.
 * @param existing Existing ParsedUsage to accumulate into. Null = create new.
 */
export async function parseSessionLog(
  filePath: string,
  since: Date | null = null,
  existing: ParsedUsage | null = null
): Promise<ParsedUsage> {
  const result = existing ?? emptyUsage();

  const stream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  // Track seen message IDs to avoid double-counting.
  // Claude logs can have multiple entries for the same message (streaming chunks).
  const seenMessages = new Set<string>();

  for await (const line of rl) {
    if (!line.trim()) {
      continue;
    }

    try {
      const entry = JSON.parse(line);

      // Only process assistant messages with usage data
      if (entry.type !== 'assistant') {
        continue;
      }

      const message = entry.message;
      if (!message?.usage) {
        continue;
      }

      // Check timestamp filter
      let entryDate: Date | null = null;
      if (entry.timestamp) {
        entryDate = new Date(entry.timestamp);
        if (since && entryDate < since) {
          continue;
        }
      }

      // Track oldest entry date
      if (entryDate) {
        if (!result.oldestEntryTimestamp || entryDate < result.oldestEntryTimestamp) {
          result.oldestEntryTimestamp = entryDate;
        }
      }

      // Deduplicate by message ID - only count the entry with the most tokens
      // (the final complete message, not intermediate streaming chunks)
      const msgId = message.id;
      if (msgId && seenMessages.has(msgId)) {
        continue;
      }
      if (msgId) {
        seenMessages.add(msgId);
      }

      const usage = message.usage;
      const model = message.model || 'unknown';

      const inputTokens = usage.input_tokens || 0;
      const outputTokens = usage.output_tokens || 0;
      const cacheReadTokens = usage.cache_read_input_tokens || 0;
      const cacheWriteTokens = usage.cache_creation_input_tokens || 0;

      // Accumulate totals
      result.totalInputTokens += inputTokens;
      result.totalOutputTokens += outputTokens;
      result.totalCacheReadTokens += cacheReadTokens;
      result.totalCacheWriteTokens += cacheWriteTokens;

      // Per-model breakdown
      const existingModel = result.modelBreakdown.get(model);
      if (existingModel) {
        existingModel.inputTokens += inputTokens;
        existingModel.outputTokens += outputTokens;
        existingModel.cacheReadInputTokens += cacheReadTokens;
        existingModel.cacheCreationInputTokens += cacheWriteTokens;
      } else {
        result.modelBreakdown.set(model, {
          model,
          inputTokens,
          outputTokens,
          cacheReadInputTokens: cacheReadTokens,
          cacheCreationInputTokens: cacheWriteTokens,
        });
      }
    } catch {
      // Skip malformed lines
      continue;
    }
  }

  return result;
}

/**
 * Find all JSONL session log files across all projects.
 *
 * @returns Array of absolute paths to .jsonl files.
 */
export function findSessionLogs(claudeDir: string): string[] {
  const projectsDir = `${claudeDir}/projects`;
  const logFiles: string[] = [];

  try {
    if (!fs.existsSync(projectsDir)) {
      return logFiles;
    }

    const projects = fs.readdirSync(projectsDir);
    for (const project of projects) {
      const projectPath = `${projectsDir}/${project}`;
      try {
        const stat = fs.statSync(projectPath);
        if (!stat.isDirectory()) {
          continue;
        }

        const files = fs.readdirSync(projectPath);
        for (const file of files) {
          if (file.endsWith('.jsonl')) {
            logFiles.push(`${projectPath}/${file}`);
          }
        }
      } catch {
        // Skip unreadable project directories
        continue;
      }
    }
  } catch {
    // ~/.claude/projects doesn't exist
  }

  return logFiles;
}

/**
 * Filter log files to only those modified within a time range.
 * This is a quick pre-filter to avoid parsing old files.
 */
export function filterRecentLogs(logFiles: string[], since: Date): string[] {
  return logFiles.filter((file) => {
    try {
      const stat = fs.statSync(file);
      // If the file was last modified after 'since', it might contain relevant entries
      return stat.mtime >= since;
    } catch {
      return false;
    }
  });
}
