/**
 * Shared status line text builder for Claude Quota Monitor.
 *
 * Author: shanedev101
 *
 * Produces the same compact usage line for both the VSCode status bar
 * and the macOS menu bar (SwiftBar/xbar) plugin, so the two stay in sync.
 */

import { UsageInfo } from '../models/usage.js';
import { QuotaMonitorConfig } from '../models/config.js';

/** Helper to determine emoji icon based on percentage. */
export function getStatusIcon(percent: number | null, showColor: boolean): string {
  if (!showColor) {
    return '';
  }
  if (percent === null) {
    return '⚪️';
  }
  if (percent < 50) {
    return '🟢';
  }
  if (percent < 85) {
    return '🟠';
  }
  return '🔴';
}

/** Format seconds remaining until the next auto-refresh as mm:ss. */
export function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Build the compact status line, e.g:
 * 🤖 00:45 🟢 5h: 30% - 🟠 7d: 80%
 *
 * @param includeHealthIcon Whether to prefix the API-health icon (🤖/🟡).
 * Disabled for the SwiftBar/xbar plugin, which only needs the two colored
 * percentages.
 */
export function buildStatusLine(
  usage: UsageInfo,
  config: QuotaMonitorConfig,
  countdownSec: number | null,
  includeHealthIcon: boolean = true
): string {
  // Icon reflects API call health: robot on success, yellow dot on 429/other errors.
  const icon = includeHealthIcon && config.showIcon ? `${usage.apiOk ? '🤖' : '🟡'} ` : '';
  const countdown =
    config.showCountdown && countdownSec !== null ? `${formatCountdown(countdownSec)} ` : '';

  const sPct = usage.sessionPercent !== null ? `${usage.sessionPercent}%` : '?%';
  const wPct = usage.weeklyPercent !== null ? `${usage.weeklyPercent}%` : '?%';

  const sIcon = getStatusIcon(usage.sessionPercent, config.showColor);
  const wIcon = getStatusIcon(usage.weeklyPercent, config.showColor);

  const sPart = sIcon ? `${sIcon} 5h: ${sPct}` : `5h: ${sPct}`;
  const wPart = wIcon ? `${wIcon} 7d: ${wPct}` : `7d: ${wPct}`;

  return `${icon}${countdown}${sPart} - ${wPart}`;
}
