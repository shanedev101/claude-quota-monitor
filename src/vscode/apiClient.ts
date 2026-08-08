/**
 * Claude API Client for Quota Monitoring (VSCode-facing wrapper).
 *
 * Author: shanedev101
 *
 * Wraps `UsageApiCore` (the platform-agnostic OAuth/HTTP logic in `core/`)
 * with a VSCode output channel for logging. Kept separate so each platform
 * CLI under `platforms/` can reuse the core logic without pulling in `vscode`.
 */

import * as vscode from 'vscode';
import { ClaudeApiUsageResponse } from '../core/models/usage.js';
import { UsageApiCore } from '../core/services/usageApiCore.js';

export class ClaudeApiClient {
  private readonly core: UsageApiCore;
  private readonly outputChannel: vscode.OutputChannel;

  constructor() {
    this.outputChannel = vscode.window.createOutputChannel('Claude Quota Monitor');
    this.core = new UsageApiCore({
      log: (line) => {
        const ts = new Date().toLocaleTimeString(undefined, { hour12: false });
        this.outputChannel.appendLine(`[${ts}] ${line}`);
        console.log(`[Claude Quota Monitor] ${line}`);
      },
    });
  }

  public showLogs(): void {
    this.outputChannel.show();
  }

  /** Whether the most recent usage API call succeeded (200). False on 429/other errors. */
  public isLastFetchOk(): boolean {
    return this.core.isLastFetchOk();
  }

  /**
   * Fetch current usage utilization limits from Anthropic's OAuth usage API.
   * Falls back gracefully to null on error/offline/rate limit.
   */
  async fetchUsageLimits(): Promise<ClaudeApiUsageResponse | null> {
    return this.core.fetchUsageLimits();
  }
}
