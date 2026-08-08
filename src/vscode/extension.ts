/**
 * Claude Quota Monitor - VSCode Extension
 *
 * Author: shanedev101
 *
 * Main entry point of the VS Code extension. Manages the lifecycle of
 * the status bar item, registers user commands, and handles configuration updates.
 *
 * Status bar format:
 *   🤖 $5.20 | $18.40  (cost mode, default)
 *   🤖 32% | 18%       (percentage mode, when planTokenLimit is set)
 */

import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { fetchUsage } from '../core/services/usageAggregator.js';
import { ClaudeApiClient } from './apiClient.js';
import { getConfig } from './config.js';
import {
  createStatusBarItem,
  updateStatusBar,
  updateCountdown,
  showLoading,
  showError,
  disposeStatusBar,
} from './statusBar.js';
import { installPluginScript } from '../platforms/macos/installer.js';
import { installTrayScript } from '../platforms/windows/installer.js';

const apiClient = new ClaudeApiClient();

let refreshTimer: NodeJS.Timeout | undefined;
let countdownTimer: NodeJS.Timeout | undefined;
let nextRefreshAt = 0;
let isRefreshing = false;

/**
 * Refresh usage data and update the status bar.
 */
async function refreshUsage(): Promise<void> {
  // Prevent overlapping refreshes
  if (isRefreshing) {
    return;
  }
  isRefreshing = true;

  try {
    showLoading();
    const config = getConfig();
    const usage = await fetchUsage(apiClient);
    updateStatusBar(usage, config);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[Claude Quota Monitor] Refresh error:', message);
    showError(message);
  } finally {
    isRefreshing = false;
  }
}

/**
 * Start the auto-refresh cycle with randomized jitter.
 */
function startAutoRefresh(): void {
  stopAutoRefresh();
  scheduleNextRefresh();
  startCountdownTimer();
}

/**
 * Schedule the next refresh dynamically with random jitter.
 * Wait time varies by -10% to +15% of configuration interval
 * to avoid request synchronization and keep traffic natural.
 */
function scheduleNextRefresh(): void {
  const config = getConfig();
  const baseIntervalMs = config.refreshInterval * 1000;

  // Add random jitter between +5% and +20% to avoid hitting the 60s rate limit
  const minJitter = 0.05;
  const maxJitter = 0.2;
  const jitterPercent = minJitter + Math.random() * (maxJitter - minJitter);
  const intervalMs = Math.round(baseIntervalMs * (1 + jitterPercent));

  console.log(
    `[Claude Quota Monitor] Next refresh scheduled in ${(intervalMs / 1000).toFixed(1)}s (jitter: ${(jitterPercent * 100).toFixed(1)}%)`
  );

  nextRefreshAt = Date.now() + intervalMs;

  refreshTimer = setTimeout(async () => {
    await refreshUsage();
    scheduleNextRefresh();
  }, intervalMs);
}

/**
 * Stop the auto-refresh cycle.
 */
function stopAutoRefresh(): void {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = undefined;
  }
  stopCountdownTimer();
}

/**
 * Tick the status bar countdown every second based on `nextRefreshAt`,
 * independent of the actual refresh timer so it stays smooth even if a
 * refresh takes a moment to complete.
 */
function startCountdownTimer(): void {
  stopCountdownTimer();
  countdownTimer = setInterval(() => {
    const remainingSec = Math.max(0, Math.round((nextRefreshAt - Date.now()) / 1000));
    updateCountdown(remainingSec);
  }, 1000);
}

/**
 * Stop the countdown tick.
 */
function stopCountdownTimer(): void {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = undefined;
  }
}

/**
 * Show detailed usage in a notification with model breakdown.
 */
async function showDetails(): Promise<void> {
  try {
    const usage = await fetchUsage(apiClient);

    let message: string;
    const sPct = usage.sessionPercent !== null ? `${usage.sessionPercent}%` : '?%';
    const wPct = usage.weeklyPercent !== null ? `${usage.weeklyPercent}%` : '?%';
    message = `Claude Usage - Session (5hr): ${sPct} | Weekly (7 day): ${wPct}`;

    // Add model breakdown
    if (usage.sessionModels.length > 0) {
      const models = usage.sessionModels
        .map((m) => {
          const name = m.model.replace(/^claude-/, '');
          const tokens =
            m.outputTokens >= 1000
              ? `${(m.outputTokens / 1000).toFixed(0)}K`
              : String(m.outputTokens);
          return `${name}: ${tokens} tokens`;
        })
        .join(' · ');
      message += `\n\nModels in session: ${models}`;
    }

    vscode.window.showInformationMessage(message);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Claude Quota Monitor: ${msg}`);
  }
}

/**
 * Prompt for (or reuse) a SwiftBar/xbar plugin folder and install the
 * standalone menu bar CLI into it. The installed script fetches usage
 * directly from Anthropic's API on its own - it does not depend on this
 * extension or VSCode running at all afterwards.
 */
async function installMacMenuBarPlugin(context: vscode.ExtensionContext): Promise<void> {
  if (process.platform !== 'darwin') {
    vscode.window.showWarningMessage(
      'Claude Quota Monitor: the macOS menu bar plugin is only available on macOS.'
    );
    return;
  }

  const config = getConfig();
  let pluginFolder = config.macMenuBarPluginFolder;
  if (!pluginFolder || !fs.existsSync(pluginFolder)) {
    const picked = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: 'Select SwiftBar/xbar Plugin Folder',
      title: 'Select your SwiftBar or xbar plugin folder',
    });
    if (!picked || picked.length === 0) {
      return;
    }
    pluginFolder = picked[0].fsPath;
  }

  const compiledCliPath = path.join(
    context.extensionPath,
    'out',
    'platforms',
    'macos',
    'menuBarCli.bundle.js'
  );

  try {
    const scriptPath = installPluginScript(pluginFolder, compiledCliPath);

    const vsConfig = vscode.workspace.getConfiguration('claudeQuotaMonitor');
    await vsConfig.update(
      'macMenuBar.pluginFolder',
      pluginFolder,
      vscode.ConfigurationTarget.Global
    );

    vscode.window.showInformationMessage(
      `Claude Quota Monitor: standalone plugin installed at ${scriptPath}. It reads Claude Code credentials and calls the Anthropic API directly, independent of VSCode. If you don't have SwiftBar or xbar yet, install one (e.g. "brew install --cask swiftbar") and point it at this plugin folder.`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Claude Quota Monitor: failed to install plugin: ${msg}`);
  }
}

/**
 * Install and auto-start the Windows tray script. It reads Claude Code
 * credentials and calls the Anthropic API directly (PowerShell + .NET only,
 * no Node.js dependency) - it keeps running independently of VSCode once
 * launched, and auto-starts again on every login.
 */
async function installWindowsTrayPlugin(): Promise<void> {
  if (process.platform !== 'win32') {
    vscode.window.showWarningMessage(
      'Claude Quota Monitor: the Windows tray plugin is only available on Windows.'
    );
    return;
  }

  try {
    const scriptPath = installTrayScript();
    vscode.window.showInformationMessage(
      `Claude Quota Monitor: tray icon installed and started (${scriptPath}). It will auto-start on login. Right-click the tray icon to refresh or exit it.`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Claude Quota Monitor: failed to install tray icon: ${msg}`);
  }
}

/**
 * Extension activation.
 */
export function activate(context: vscode.ExtensionContext): void {
  console.log('[Claude Quota Monitor] Activating...');

  // Create status bar items
  const barItems = createStatusBarItem();
  context.subscriptions.push(...barItems);

  // Register commands
  context.subscriptions.push(
    vscode.commands.registerCommand('claudeQuotaMonitor.refresh', refreshUsage),
    vscode.commands.registerCommand('claudeQuotaMonitor.showDetails', showDetails),
    vscode.commands.registerCommand('claudeQuotaMonitor.showOutputChannel', () => {
      apiClient.showLogs();
    }),
    vscode.commands.registerCommand('claudeQuotaMonitor.installMacMenuBarPlugin', () =>
      installMacMenuBarPlugin(context)
    ),
    vscode.commands.registerCommand(
      'claudeQuotaMonitor.installWindowsTrayPlugin',
      installWindowsTrayPlugin
    )
  );

  // Listen for config changes to restart the timer
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('claudeQuotaMonitor')) {
        startAutoRefresh();
        refreshUsage();
      }
    })
  );

  // Initial fetch + start auto-refresh
  refreshUsage();
  startAutoRefresh();

  console.log('[Claude Quota Monitor] Activated successfully');
}

/**
 * Extension deactivation.
 */
export function deactivate(): void {
  stopAutoRefresh();
  disposeStatusBar();
  console.log('[Claude Quota Monitor] Deactivated');
}
