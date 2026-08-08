/**
 * Configuration reader for Claude Quota Monitor.
 *
 * Author: shanedev101
 *
 * Reads extension settings from VSCode's configuration API. See
 * `core/models/config.ts` for the platform-agnostic `QuotaMonitorConfig` shape.
 */

import * as vscode from 'vscode';
import { QuotaMonitorConfig } from '../core/models/config.js';

export { QuotaMonitorConfig };

/** Read all Claude Quota Monitor configuration from VSCode settings. */
export function getConfig(): QuotaMonitorConfig {
  const config = vscode.workspace.getConfiguration('claudeQuotaMonitor');
  return {
    refreshInterval: config.get<number>('refreshInterval', 60),
    showIcon: config.get<boolean>('showIcon', true),
    showColor: config.get<boolean>('showColor', true),
    showCountdown: config.get<boolean>('showCountdown', true),
    macMenuBarPluginFolder: config.get<string>('macMenuBar.pluginFolder', ''),
  };
}
