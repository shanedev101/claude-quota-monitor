/**
 * Status Bar item management for Claude Quota Monitor.
 *
 * Author: shanedev101
 *
 * Creates, updates, and manages the lifecycle of the VSCode status bar item
 * displaying rolling session token percentages or API costs.
 */

import * as vscode from 'vscode';
import { UsageInfo } from '../models/usage.js';
import { QuotaMonitorConfig } from '../utils/config.js';
import { buildTooltip } from './tooltip.js';

let statusBarItem: vscode.StatusBarItem | null = null;

// Cached state so the 1s countdown tick can re-render the bar without
// waiting for (or triggering) a new usage fetch.
let lastUsage: UsageInfo | null = null;
let lastConfig: QuotaMonitorConfig | null = null;
let countdownSec: number | null = null;

/**
 * Create the status bar item. Call once during activation.
 */
export function createStatusBarItem(): vscode.StatusBarItem[] {
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'claudeQuotaMonitor.refresh';
  statusBarItem.name = 'Claude Quota Monitor';
  statusBarItem.show();

  return [statusBarItem];
}

/** Format seconds remaining until the next auto-refresh as mm:ss. */
function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Helper to determine emoji icon based on percentage.
 */
function getStatusIcon(percent: number | null, showColor: boolean): string {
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

/**
 * Update the status bar item with new usage data.
 */
export function updateStatusBar(usage: UsageInfo, config: QuotaMonitorConfig): void {
  lastUsage = usage;
  lastConfig = config;
  render();
}

/**
 * Update the countdown to the next auto-refresh (in seconds) and re-render.
 * Called every second so the timer ticks without re-fetching usage data.
 */
export function updateCountdown(seconds: number): void {
  countdownSec = seconds;
  render();
}

/**
 * Re-render the status bar text from the last known usage/config/countdown state.
 */
function render(): void {
  if (!statusBarItem || !lastUsage || !lastConfig) {
    return;
  }
  const usage = lastUsage;
  const config = lastConfig;

  // Icon before the model name reflects API call health: the robot icon on
  // success (200), a yellow dot when the last call failed (429/other error).
  const icon = config.showIcon ? `${usage.apiOk ? '🤖' : '🟡'} ` : '';
  const countdown =
    config.showCountdown && countdownSec !== null ? `${formatCountdown(countdownSec)} ` : '';
  const modelName = usage.activeModel || 'Claude';

  const sPct = usage.sessionPercent !== null ? `${usage.sessionPercent}%` : '?%';
  const wPct = usage.weeklyPercent !== null ? `${usage.weeklyPercent}%` : '?%';

  const sIcon = getStatusIcon(usage.sessionPercent, config.showColor);
  const wIcon = getStatusIcon(usage.weeklyPercent, config.showColor);

  // Format: 🤖 00:45 Sonnet - 🟢 Session: 30% | 🟠 Weekly: 80%
  const sPart = sIcon ? `${sIcon} Session: ${sPct}` : `Session: ${sPct}`;
  const wPart = wIcon ? `${wIcon} Weekly: ${wPct}` : `Weekly: ${wPct}`;

  statusBarItem.text = `${icon}${countdown}${modelName} - ${sPart} | ${wPart}`;
  statusBarItem.tooltip = buildTooltip(usage, config);

  statusBarItem.backgroundColor = undefined;
}

/**
 * Show a loading state while data is being fetched.
 */
export function showLoading(): void {
  if (statusBarItem) {
    statusBarItem.text = '$(loading~spin) Claude';
    statusBarItem.backgroundColor = undefined;
  }
}

/**
 * Show an error state.
 */
export function showError(message: string): void {
  if (statusBarItem) {
    statusBarItem.text = '🤖 ⚠';
    const md = new vscode.MarkdownString();
    md.isTrusted = true;
    md.supportThemeIcons = true;
    md.appendMarkdown(
      `**Claude Quota Monitor Error**\n\n${message}\n\n---\n\n$(refresh) [Retry](command:claudeQuotaMonitor.refresh) · $(output) [View API Logs](command:claudeQuotaMonitor.showOutputChannel)`
    );
    statusBarItem.tooltip = md;
  }
}

/**
 * Dispose the status bar item.
 */
export function disposeStatusBar(): void {
  if (statusBarItem) {
    statusBarItem.dispose();
    statusBarItem = null;
  }
  lastUsage = null;
  lastConfig = null;
  countdownSec = null;
}
