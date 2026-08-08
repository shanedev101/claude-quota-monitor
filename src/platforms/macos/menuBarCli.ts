/**
 * Standalone macOS menu bar CLI for Claude Quota Monitor.
 *
 * Author: shanedev101
 *
 * This is a SwiftBar/xbar plugin entry point. It runs as its own process on
 * every SwiftBar/xbar refresh tick, completely independent of the VSCode
 * extension: it reads Claude Code's OAuth credentials and calls the Anthropic
 * usage API directly, using the same `core/` logic the extension uses. That
 * means it keeps working even if VSCode is closed, or if VSCode itself is
 * running remotely (e.g. inside a devcontainer) where the extension host
 * can't reach the host machine's menu bar at all.
 *
 * Not part of the VSCode extension's activation path - only ever invoked as a
 * separate OS process by SwiftBar/xbar. See `installer.ts` for the code that
 * bundles and copies this file into the SwiftBar/xbar plugin folder.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { UsageApiCore } from '../../core/services/usageApiCore.js';
import { fetchUsage } from '../../core/services/usageAggregator.js';
import { buildStatusLine } from '../../core/format/statusLine.js';
import { formatTokens, formatTime } from '../../core/utils/formatting.js';
import { QuotaMonitorConfig } from '../../core/models/config.js';

const CLAUDE_DIR = path.join(os.homedir(), '.claude');
const CACHE_FILE = path.join(CLAUDE_DIR, 'quota-monitor-menubar-cache.json');
const LOG_FILE = path.join(CLAUDE_DIR, 'quota-monitor-menubar.log');

// Countdown/refresh-interval settings don't apply here (each invocation is a
// one-shot process); SwiftBar/xbar's own filename suffix controls cadence.
const DISPLAY_CONFIG: QuotaMonitorConfig = {
  refreshInterval: 30,
  showIcon: true,
  showColor: true,
  showCountdown: false,
  macMenuBarPluginFolder: '',
};

function log(line: string): void {
  try {
    fs.appendFileSync(LOG_FILE, `[${new Date().toISOString()}] ${line}\n`);
  } catch {
    // Best-effort logging only - never let a log failure break the plugin output.
  }
}

async function main(): Promise<void> {
  const core = new UsageApiCore({ log, cacheFilePath: CACHE_FILE });
  const usage = await fetchUsage(core);

  // No health icon (🤖/🟡) on the menu bar - just the two colored percentages.
  const title = buildStatusLine(usage, DISPLAY_CONFIG, null, false);
  const sPct = usage.sessionPercent !== null ? `${usage.sessionPercent}%` : '?%';
  const wPct = usage.weeklyPercent !== null ? `${usage.weeklyPercent}%` : '?%';

  const lines = [
    title,
    '---',
    `5h: ${sPct} - ${formatTokens(usage.sessionTokens)} tokens`,
    `7d: ${wPct} - ${formatTokens(usage.weeklyTokens)} tokens`,
    '---',
    `Last updated: ${formatTime(usage.updatedAt)}`,
    'Standalone - independent of VSCode',
    '---',
    `Refresh Now | refresh=true`,
    `View Logs | bash="/usr/bin/open" param1="${LOG_FILE}" terminal=false`,
  ];

  process.stdout.write(lines.join('\n') + '\n');
}

main().catch((err) => {
  log(`fatal: ${(err as Error).message}`);
  process.stdout.write(
    [
      '🟡 Claude: error',
      '---',
      'Check ~/.claude/quota-monitor-menubar.log for details',
      '---',
      'Refresh Now | refresh=true',
      `View Logs | bash="/usr/bin/open" param1="${LOG_FILE}" terminal=false`,
      '',
    ].join('\n')
  );
});
