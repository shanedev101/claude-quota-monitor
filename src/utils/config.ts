/**
 * Configuration utilities for Claude Quota Monitor.
 *
 * Author: shanedev101
 *
 * Reads extension properties from VS Code configuration and exposes
 * static token/model pricing rules.
 */

import * as vscode from 'vscode';

export interface QuotaMonitorConfig {
  refreshInterval: number;
  showIcon: boolean;
  showColor: boolean;
  showCountdown: boolean;
}

/** Read all Claude Quota Monitor configuration from VSCode settings. */
export function getConfig(): QuotaMonitorConfig {
  const config = vscode.workspace.getConfiguration('claudeQuotaMonitor');
  return {
    refreshInterval: config.get<number>('refreshInterval', 60),
    showIcon: config.get<boolean>('showIcon', true),
    showColor: config.get<boolean>('showColor', true),
    showCountdown: config.get<boolean>('showCountdown', true),
  };
}
