/**
 * Display configuration shape shared across every surface (VSCode status
 * bar, tooltip, tree view, and the standalone macOS/Windows menu bar CLIs).
 *
 * Author: shanedev101
 *
 * Kept separate from `vscode/config.ts` (which reads these values from
 * VSCode settings) so standalone CLIs can build their own config object
 * without importing `vscode` even at the type level.
 */

export interface QuotaMonitorConfig {
  refreshInterval: number;
  showIcon: boolean;
  showColor: boolean;
  showCountdown: boolean;
  macMenuBarPluginFolder: string;
}
