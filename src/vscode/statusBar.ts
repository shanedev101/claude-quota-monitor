/**
 * Status Bar item management for Claude Quota Monitor.
 *
 * Author: shanedev101
 *
 * Creates, updates, and manages the lifecycle of the VSCode status bar item
 * displaying rolling session token percentages or API costs.
 */

import * as vscode from 'vscode';
import { UsageInfo } from '../core/models/usage.js';
import { QuotaMonitorConfig } from '../core/models/config.js';
import { buildStatusLine } from '../core/format/statusLine.js';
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

  statusBarItem.text = buildStatusLine(usage, config, countdownSec);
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
